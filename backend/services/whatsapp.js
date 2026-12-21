import {
  makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} from "@whiskeysockets/baileys";
import pino from "pino";
import qrcode from "qrcode-terminal";

const AUTH_DIR = process.env.WA_AUTH_DIR || "./wa_auth";

let sock = null;
let connecting = null;
let connected = false;

// Converts common phone formats (e.g. "+234 801…", "0801…", "234801…")
// into the international digits required for a WhatsApp JID.
export function normalizePhoneNumber(phone) {
  let digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0")) {
    // Nigerian local format: 08012345678 -> 2348012345678.
    digits = digits.length === 11 ? `234${digits.slice(1)}` : digits.slice(1);
  }
  return digits;
}

function toJid(phone) {
  return `${normalizePhoneNumber(phone)}@s.whatsapp.net`;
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
    printQRInTerminal: true,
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
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
      console.log(
        `WhatsApp disconnected (${statusCode || "unknown"})` +
          (shouldReconnect ? " — reconnecting in 5s" : " — scan QR again to relink")
      );
      sock = null;
      if (shouldReconnect) {
        setTimeout(() => {
          getSocket().catch((err) =>
            console.warn("WhatsApp reconnect failed:", err.message)
          );
        }, 5000);
      }
    } else if (connection === "open") {
      connected = true;
      console.log("WhatsApp connected");
    }
  });

  return socket;
}

async function getSocket() {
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

export async function sendWhatsAppMessage(phone, message, timeoutMs = 10000) {
  if (!phone) {
    return { sent: false, error: "No phone number provided" };
  }
  const digits = normalizePhoneNumber(phone);
  if (digits.length < 8 || digits.length > 15) {
    return { sent: false, error: "Invalid phone number" };
  }
  try {
    const client = await getSocket();
    const opened = await waitForConnection(timeoutMs);
    if (!opened) {
      return {
        sent: false,
        error: "WhatsApp not connected — scan the QR code printed in the server terminal",
      };
    }
    await client.sendMessage(toJid(digits), { text: message });
    return { sent: true };
  } catch (error) {
    console.error("WhatsApp send error:", error);
    return { sent: false, error: error.message };
  }
}
