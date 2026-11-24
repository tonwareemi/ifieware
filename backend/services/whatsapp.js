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
let connected = false;

function toJid(phone) {
  const digits = String(phone).replace(/\D/g, "");
  const withoutZero = digits.startsWith("0") ? digits.slice(1) : digits;
  return `${withoutZero}@s.whatsapp.net`;
}

async function getSocket() {
  if (sock) return sock;
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  let version;
  try {
    ({ version } = await fetchLatestBaileysVersion());
  } catch {
    version = undefined;
  }
  sock = makeWASocket({
    version,
    auth: state,
    printQRInTerminal: true,
    logger: pino({ level: "warn" }),
  });
  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", (update) => {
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
      if (shouldReconnect) {
        setTimeout(() => {
          sock = null;
          getSocket();
        }, 5000);
      }
    } else if (connection === "open") {
      connected = true;
      console.log("WhatsApp connected");
    }
  });

  return sock;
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
  try {
    const client = await getSocket();
    const opened = await waitForConnection(timeoutMs);
    if (!opened) {
      return {
        sent: false,
        error: "WhatsApp not connected — scan the QR code printed in the server terminal",
      };
    }
    await client.sendMessage(toJid(phone), { text: message });
    return { sent: true };
  } catch (error) {
    console.error("WhatsApp send error:", error);
    return { sent: false, error: error.message };
  }
}
