import {
  makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} from "@whiskeysockets/baileys";
import { rm } from "node:fs/promises";
import pino from "pino";
import qrcode from "qrcode-terminal";
import { normalizePhoneNumber, toWhatsAppJid } from "./whatsappPhone.js";

const AUTH_DIR = process.env.WA_AUTH_DIR || "./wa_auth";

let sock = null;
let connecting = null;
let connected = false;
let incomingHandler = null;
let reconnectTimer = null;
let authResetPromise = null;

// The AI customer-care module registers its inbound message handler here so
// the Baileys socket stays independent of the assistant module.
export function setIncomingMessageHandler(handler) {
  incomingHandler = typeof handler === "function" ? handler : null;
}

async function createSocket() {
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  let version;
  try {
    ({ version } = await fetchLatestBaileysVersion());
  } catch {
    version = undefined;
  }
  const socket = makeWASocket({
    version,
    auth: state,
    printQRInTerminal: false,
    logger: pino({ level: "warn" }),
  });
  sock = socket;
  socket.ev.on("creds.update", saveCreds);

  socket.ev.on("connection.update", (update) => {
    const { connection, lastDisconnect, qr } = update;
    if (qr) {
      console.log("WhatsApp QR code — scan with your phone:");
      qrcode.generate(qr, { small: true });
    }
    if (connection === "close") {
      connected = false;
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const isLoggedOut = statusCode === DisconnectReason.loggedOut;
      if (sock === socket) sock = null;

      if (isLoggedOut) {
        console.log(
          "WhatsApp session logged out (401) — clearing saved session and generating a new QR code..."
        );
        resetAuthState();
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
      console.log("WhatsApp connected");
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

function resetAuthState() {
  if (!authResetPromise) {
    authResetPromise = rm(AUTH_DIR, { recursive: true, force: true })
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
    await getSocket();
  } catch (error) {
    console.error("WhatsApp connection error:", error.message);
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
          "WhatsApp not connected — scan the QR code printed in the server terminal",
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
