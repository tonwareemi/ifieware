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
import { usePostgresAuthState } from "./whatsappAuthState.js";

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
let linkedIdentity = identityFromMe(null);
const connectionWaiters = new Set();

function parseJid(jid) {
  const raw = String(jid || "").trim();
  const at = raw.indexOf("@");
  if (at <= 0) return null;
  const server = raw.slice(at + 1);
  const user = raw
    .slice(0, at)
    .split(":")[0]
    .split("_")[0];
  return user ? { user, server, raw } : null;
}

function normalizeLidJid(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (/^\d+$/.test(raw)) return `${raw}@lid`;
  const parsed = parseJid(raw);
  if (!parsed || parsed.server !== "lid") return "";
  return `${parsed.user}@lid`;
}

function identityFromMe(me) {
  const rawId = typeof me?.id === "string" ? me.id : "";
  const rawLid = normalizeLidJid(me?.lid);
  let ownNumber = "";
  const parsed = parseJid(rawId);
  if (parsed?.server === "s.whatsapp.net") {
    const digits = normalizePhoneNumber(parsed.user);
    if (digits.length >= 8 && digits.length <= 15) ownNumber = digits;
  }
  return { rawId, rawLid, ownNumber };
}

function updateLinkedIdentity(me) {
  linkedIdentity = identityFromMe(me);
}

function maskJid(jid) {
  const parsed = parseJid(jid);
  if (!parsed) return "***";
  if (parsed.server === "lid") return `lid:***${parsed.user.slice(-4)}`;
  if (parsed.server === "s.whatsapp.net") return `***${parsed.user.slice(-4)}`;
  return `***@${parsed.server}`;
}

function maskNumber(number) {
  const digits = String(number || "").replace(/\D/g, "");
  return digits.length > 4 ? `***${digits.slice(-4)}` : "***";
}

function describeSendError(error) {
  const statusCode =
    error?.output?.statusCode ?? error?.statusCode ?? undefined;
  const data =
    typeof error?.data === "number"
      ? error.data
      : typeof error?.data?.code === "number"
        ? error.data.code
        : undefined;
  return {
    error: error?.message || String(error),
    ...(statusCode ? { statusCode } : {}),
    ...(data ? { data } : {}),
  };
}

// Render disks are ephemeral unless a persistent disk is attached, so on
// Render credentials go to PostgreSQL. Locally the existing wa_auth folder
// session is preserved.
function shouldUsePostgresAuth() {
  if (AUTH_STORAGE === "postgres") return true;
  if (AUTH_STORAGE === "file") return false;
  if (AUTH_STORAGE === "mongo") {
    console.warn(
      "WHATSAPP_AUTH_STORAGE=mongo is no longer supported; using PostgreSQL."
    );
    return true;
  }
  return Boolean(process.env.RENDER || process.env.VERCEL);
}

async function loadAuthState() {
  if (shouldUsePostgresAuth()) {
    return usePostgresAuthState();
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
    authStorage: shouldUsePostgresAuth() ? "postgres" : "file",
    linkedNumber: linkedIdentity.ownNumber
      ? maskNumber(linkedIdentity.ownNumber)
      : null,
    linkedHasLid: Boolean(linkedIdentity.rawLid),
  };
}

export function isWhatsAppOwnNumber(phone) {
  const digits = normalizePhoneNumber(phone);
  return Boolean(
    digits && linkedIdentity.ownNumber && digits === linkedIdentity.ownNumber
  );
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
  updateLinkedIdentity(auth.state.creds?.me);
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
  socket.ev.on("creds.update", () => {
    updateLinkedIdentity(auth.state.creds?.me);
    return auth.saveCreds();
  });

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

async function getReadyClient(timeoutMs) {
  try {
    const client = await getSocket();
    const opened = await waitForConnection(timeoutMs);
    if (!opened) {
      return {
        error:
          "WhatsApp not connected — scan the QR code printed in the service logs",
      };
    }
    return { client };
  } catch (error) {
    return { error: error.message };
  }
}

async function attemptWhatsAppSend(client, jid, message, target, attempts) {
  const label = maskJid(jid);
  try {
    const sent = await client.sendMessage(jid, { text: String(message) });
    const attempt = {
      target,
      sent: true,
      messageId: sent?.key?.id || null,
    };
    attempts.push(attempt);
    return attempt;
  } catch (error) {
    const details = describeSendError(error);
    console.error(
      `WhatsApp send to ${target} (${label}) failed: ${details.error}`,
      {
        ...details,
        stack: error?.stack,
      }
    );
    attempts.push({ target, sent: false, ...details });
    return null;
  }
}

async function lookupWhatsAppRecipient(client, digits) {
  if (typeof client?.onWhatsApp !== "function") {
    return { checked: false, exists: null, lid: null };
  }
  try {
    const results = await client.onWhatsApp(`${digits}@s.whatsapp.net`);
    const item = Array.isArray(results) ? results[0] : null;
    if (!item) return { checked: true, exists: false, lid: null };
    const lid =
      normalizeLidJid(item.lid) ||
      normalizeLidJid(item.jid) ||
      "";
    return {
      checked: true,
      exists: item.exists !== false,
      lid: lid || null,
    };
  } catch (error) {
    const details = describeSendError(error);
    console.warn("WhatsApp recipient lookup failed:", details);
    return {
      checked: false,
      exists: null,
      lid: null,
      lookupError: details.error,
    };
  }
}

function getClientIdentity(client) {
  const me = client?.authState?.creds?.me || client?.user;
  if (me) return identityFromMe(me);
  return linkedIdentity;
}

export async function sendWhatsAppJidMessage(jid, message, timeoutMs = 10000) {
  if (!jid || typeof jid !== "string") {
    return { sent: false, error: "No WhatsApp chat ID provided" };
  }
  if (!message) {
    return { sent: false, error: "No message provided" };
  }
  const ready = await getReadyClient(timeoutMs);
  if (ready.error) return { sent: false, error: ready.error };

  const attempts = [];
  const sent = await attemptWhatsAppSend(
    ready.client,
    jid,
    message,
    "chat",
    attempts
  );
  if (sent) return { sent: true, messageId: sent.messageId, attempts };
  return {
    sent: false,
    error: attempts[attempts.length - 1]?.error || "Send failed",
    attempts,
  };
}

export async function sendWhatsAppMessage(phone, message, timeoutMs = 10000) {
  if (!phone) {
    return { sent: false, error: "No phone number provided" };
  }
  const digits = normalizePhoneNumber(phone);
  if (digits.length < 8 || digits.length > 15) {
    return { sent: false, error: "Invalid phone number" };
  }
  if (!message) {
    return { sent: false, error: "No message provided" };
  }
  const ready = await getReadyClient(timeoutMs);
  if (ready.error) return { sent: false, error: ready.error };

  const client = ready.client;
  const me = getClientIdentity(client);
  const isSelf = Boolean(me.ownNumber && me.ownNumber === digits);
  const attempts = [];
  const tried = new Set();
  let recipientLookup = { checked: false, exists: null, lid: null };

  const tryCandidate = async (target, jid) => {
    const key = String(jid || "").trim();
    if (!key || tried.has(key)) return null;
    tried.add(key);
    return attemptWhatsAppSend(client, key, message, target, attempts);
  };

  if (isSelf) {
    // Baileys 6.x normalizes the account device JID and the plain self JID to
    // the same USync user. Sending to both duplicates the entry and WhatsApp
    // rejects the query with "bad-request". Address our own device JID only.
    let sent = await tryCandidate("self", me.rawId);
    if (!sent && me.rawLid) {
      sent = await tryCandidate("self-lid", me.rawLid);
    }
    if (sent) {
      return {
        sent: true,
        messageId: sent.messageId,
        attempts,
        recipient: { isSelf: true },
      };
    }
  } else {
    let sent = await tryCandidate("phone", toWhatsAppJid(digits));
    if (sent) {
      return {
        sent: true,
        messageId: sent.messageId,
        attempts,
        recipient: { isSelf: false },
      };
    }

    // If the phone-number JID is rejected, resolve the LID WhatsApp uses for
    // the contact and retry there (some accounts only accept LID delivery).
    recipientLookup = await lookupWhatsAppRecipient(client, digits);
    if (recipientLookup.lid) {
      sent = await tryCandidate("lid", recipientLookup.lid);
      if (sent) {
        return {
          sent: true,
          messageId: sent.messageId,
          attempts,
          recipient: {
            isSelf: false,
            existsOnWhatsApp: recipientLookup.exists,
            usedLid: true,
          },
        };
      }
    }
  }

  const lastAttempt = attempts[attempts.length - 1];
  let error = lastAttempt?.error || "Send failed";
  if (recipientLookup.checked && recipientLookup.exists === false) {
    error = "not-on-whatsapp";
  }
  const recipient = {
    isSelf,
    ...(recipientLookup.checked
      ? { existsOnWhatsApp: recipientLookup.exists }
      : {}),
    ...(recipientLookup.lid ? { lidAvailable: true } : {}),
  };
  return {
    sent: false,
    error,
    attempts,
    recipient,
  };
}
