import {
  makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} from "@whiskeysockets/baileys";
import { rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pino from "pino";
import qrcode from "qrcode-terminal";
import { normalizePhoneNumber, toWhatsAppJid } from "./whatsappPhone.js";
import { useMongoAuthState } from "./whatsappAuthState.js";

const SERVICE_ROOT = fileURLToPath(new URL("..", import.meta.url));
const rawAuthDir = process.env.WA_AUTH_DIR || "wa_auth";
const AUTH_DIR = path.isAbsolute(rawAuthDir)
  ? rawAuthDir
  : path.resolve(SERVICE_ROOT, rawAuthDir);
const AUTH_STORAGE = String(
  process.env.WHATSAPP_AUTH_STORAGE || "auto"
).toLowerCase();

let sock = null;
let connecting = null;
let connected = false;
let incomingHandler = null;
let reconnectTimer = null;
let authResetPromise = null;
let lastQrAt = null;
let lastQr = null;
let lastDisconnectCode = null;
let connectedAt = null;
const connectionWaiters = new Set();

// Render disks are ephemeral unless a persistent disk is attached, so on
// Render credentials go to MongoDB. Locally the existing wa_auth folder
// session is preserved.
function shouldUseMongoAuth() {
  if (AUTH_STORAGE === "mongo") return true;
  if (AUTH_STORAGE === "file") return false;
  return Boolean(process.env.RENDER || process.env.VERCEL);
}

async function loadAuthState() {
  if (shouldUseMongoAuth()) {
    return useMongoAuthState();
  }
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  return {
    state,
    saveCreds,
    clear: () => rm(AUTH_DIR, { recursive: true, force: true }),
  };
}

// The AI customer-care module registers its inbound message handler here so
// the Baileys socket stays independent of the assistant module.
export function setIncomingMessageHandler(handler) {
  incomingHandler = typeof handler === "function" ? handler : null;
}

function logQr(qr) {
  lastQr = qr;
  lastQrAt = new Date().toISOString();
  qrcode.generate(qr, { small: true }, (output) => {
    console.log(
      `\n[WhatsApp] Scan this QR code with WhatsApp > Linked devices (${lastQrAt}):\n${output}\n[WhatsApp] QR code ready.`
    );
  });
}

function resolveConnectionWaiters(result) {
  for (const waiter of [...connectionWaiters]) {
    clearTimeout(waiter.timer);
    connectionWaiters.delete(waiter);
    waiter.resolve(result);
  }
}

export function getWhatsAppStatus() {
  return {
    connected,
    socketActive: Boolean(sock || connecting),
    lastDisconnectCode,
    qrPending: !connected && Boolean(lastQr),
    qrGeneratedAt: lastQrAt,
    connectedAt,
    authStorage: shouldUseMongoAuth() ? "mongodb" : "file",
  };
}

// Returns the current QR payload for the browser link page. The raw QR string
// is only exposed through the token-protected /link/qr endpoint.
export function getWhatsAppQrState() {
  return {
    connected,
    qr: connected ? null : lastQr,
    qrGeneratedAt: lastQrAt,
  };
}

export function waitForWhatsAppConnection(timeoutMs = 55000) {
  if (connected) {
    return Promise.resolve({
      connected: true,
      qrGenerated: Boolean(lastQrAt),
      timeout: false,
    });
  }
  return new Promise((resolve) => {
    const waiter = {
      resolve,
      timer: setTimeout(() => {
        connectionWaiters.delete(waiter);
        resolve({
          connected,
          qrGenerated: Boolean(lastQrAt),
          timeout: !connected,
        });
      }, timeoutMs),
    };
    connectionWaiters.add(waiter);
  });
}

function resetAuthState(clearAuth) {
  if (!authResetPromise) {
    authResetPromise = Promise.resolve()
      .then(() =>
        typeof clearAuth === "function"
          ? clearAuth()
          : rm(AUTH_DIR, { recursive: true, force: true })
      )
      .then(() => {
        console.log(
          "Cleared invalid WhatsApp session — a new QR code will appear shortly."
        );
      })
      .catch((error) => {
        console.error("Could not clear WhatsApp auth state:", error.message);
      })
      .finally(() => {
        authResetPromise = null;
      });
  }
  return authResetPromise;
}

async function createSocket() {
  const auth = await loadAuthState();
  let version;
  try {
    ({ version } = await fetchLatestBaileysVersion());
  } catch {
    version = undefined;
  }
  const socket = makeWASocket({
    version,
    auth: auth.state,
    printQRInTerminal: false,
    logger: pino({ level: "warn" }),
    // These post-login queries (props/blocklist/privacy) are optional and can
    // time out on cloud hosts without affecting messaging. Skipping them avoids
    // repeated "unexpected error in 'init queries': Timed Out" errors.
    fireInitQueries: false,
  });
  sock = socket;
  socket.ev.on("creds.update", auth.saveCreds);

  socket.ev.on("connection.update", (update) => {
    const { connection, lastDisconnect, qr } = update;
    if (qr) {
      logQr(qr);
    }
    if (connection === "close") {
      connected = false;
      connectedAt = null;
      lastQr = null;
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      lastDisconnectCode = statusCode || null;
      const isLoggedOut = statusCode === DisconnectReason.loggedOut;
      if (sock === socket) sock = null;

      if (isLoggedOut) {
        console.log(
          "WhatsApp session logged out (401) — clearing saved session and generating a new QR code..."
        );
        resetAuthState(auth.clear);
      } else {
        console.log(
          `WhatsApp disconnected (${statusCode || "unknown"}) — reconnecting in 5s`
        );
      }

      // On 401 the saved credentials are invalid, so resetAuthState clears
      // them and the reconnect creates a clean socket that emits a fresh QR.
      scheduleReconnect(isLoggedOut ? 1000 : 5000);
    } else if (connection === "open") {
      connected = true;
      connectedAt = new Date().toISOString();
      lastQr = null;
      lastDisconnectCode = null;
      console.log("WhatsApp connected");
      resolveConnectionWaiters({
        connected: true,
        qrGenerated: Boolean(lastQrAt),
        timeout: false,
      });
    }
  });

  // Baileys emits "notify" for newly received messages and "append" for
  // history sync. Only handle new direct messages; the AI assistant module
  // filters out groups, status broadcasts, and the account's own messages.
  socket.ev.on("messages.upsert", (event) => {
    if (event?.type !== "notify") return;
    if (!incomingHandler) return;
    Promise.resolve()
      .then(() => incomingHandler(event.messages || []))
      .catch((error) =>
        console.error("WhatsApp inbound message handler error:", error)
      );
  });

  return socket;
}

function scheduleReconnect(delayMs) {
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    getSocket().catch((err) =>
      console.warn("WhatsApp reconnect failed:", err.message)
    );
  }, delayMs);
}

async function getSocket() {
  if (authResetPromise) await authResetPromise;
  if (sock) return sock;
  if (!connecting) {
    connecting = createSocket().finally(() => {
      connecting = null;
    });
  }
  return connecting;
}

function waitForConnection(timeoutMs) {
  return new Promise((resolve) => {
    const start = Date.now();
    const poll = () => {
      if (connected) return resolve(true);
      if (Date.now() - start > timeoutMs) return resolve(false);
      setTimeout(poll, 500);
    };
    poll();
  });
}

// Connects the linked-device socket (printing a QR code if no valid session is
// saved) so incoming WhatsApp messages reach the AI customer-care assistant.
export async function connectWhatsApp() {
  try {
    const socket = await getSocket();
    return { ok: true, socket };
  } catch (error) {
    console.error("WhatsApp connection error:", error.message);
    return { ok: false, error: error.message };
  }
}

export async function sendWhatsAppJidMessage(jid, message, timeoutMs = 10000) {
  if (!jid || typeof jid !== "string") {
    return { sent: false, error: "No WhatsApp chat ID provided" };
  }
  if (!message) {
    return { sent: false, error: "No message provided" };
  }
  try {
    const client = await getSocket();
    const opened = await waitForConnection(timeoutMs);
    if (!opened) {
      return {
        sent: false,
        error:
          "WhatsApp not connected — scan the QR code printed in the service logs",
      };
    }
    const sent = await client.sendMessage(jid, { text: String(message) });
    return { sent: true, messageId: sent?.key?.id || null };
  } catch (error) {
    console.error("WhatsApp send error:", error);
    return { sent: false, error: error.message };
  }
}

export async function sendWhatsAppMessage(phone, message, timeoutMs = 10000) {
  if (!phone) {
    return { sent: false, error: "No phone number provided" };
  }
  const digits = normalizePhoneNumber(phone);
  if (digits.length < 8 || digits.length > 15) {
    return { sent: false, error: "Invalid phone number" };
  }
  return sendWhatsAppJidMessage(toWhatsAppJid(digits), message, timeoutMs);
}
