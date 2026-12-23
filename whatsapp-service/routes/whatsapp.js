import crypto from "node:crypto";
import express from "express";
import {
  connectWhatsApp,
  getWhatsAppStatus,
  sendWhatsAppJidMessage,
  sendWhatsAppMessage,
  waitForWhatsAppConnection,
} from "../services/whatsapp.js";
import { processDueWhatsAppReminders } from "../services/reminders.js";

const whatsappRouter = express.Router();

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function extractToken(req) {
  const header = req.get("authorization") || "";
  if (header.toLowerCase().startsWith("bearer ")) {
    return header.slice(7).trim();
  }
  const value =
    req.get("x-service-token") ||
    req.get("x-whatsapp-link-token") ||
    req.query.token ||
    "";
  return typeof value === "string" ? value : "";
}

function requireServiceToken(req, res, next) {
  const expected = process.env.WHATSAPP_SERVICE_TOKEN;
  if (!expected) {
    return res.status(503).json({
      error: "WHATSAPP_SERVICE_TOKEN is not configured on the server",
    });
  }
  if (!safeEqual(expected, extractToken(req))) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

// Internal API used by the main backend to send WhatsApp messages.
whatsappRouter.post("/send", requireServiceToken, async (req, res) => {
  const { to, chatId, message, timeoutMs } = req.body || {};
  if (typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ sent: false, error: "message is required" });
  }
  if (!to && !chatId) {
    return res
      .status(400)
      .json({ sent: false, error: "to or chatId is required" });
  }

  const numericTimeout = Number(timeoutMs);
  const waitMs =
    Number.isFinite(numericTimeout) && numericTimeout > 0
      ? Math.min(numericTimeout, 60000)
      : 10000;

  try {
    const result = chatId
      ? await sendWhatsAppJidMessage(String(chatId), message, waitMs)
      : await sendWhatsAppMessage(String(to), message, waitMs);
    return res.json(result);
  } catch (error) {
    return res.status(500).json({ sent: false, error: error.message });
  }
});

whatsappRouter.get("/status", requireServiceToken, (req, res) => {
  return res.json({ status: "ok", ...getWhatsAppStatus() });
});

// Runs the 24-hour and 1-hour appointment reminder sweep immediately. Useful
// for a manual run, a Render cron job, or testing.
whatsappRouter.post("/reminders/run", requireServiceToken, async (req, res) => {
  if (!getWhatsAppStatus().connected) {
    return res.status(503).json({
      error: "WhatsApp is not connected yet — wait for the QR code to be scanned",
    });
  }
  try {
    const result = await processDueWhatsAppReminders(new Date());
    return res.json({ status: "ok", ...result });
  } catch (error) {
    console.error("Manual WhatsApp reminder sweep failed:", error);
    return res.status(500).json({ error: error.message });
  }
});

// Triggers the Baileys connection and keeps the request open briefly so the QR
// code logged to the service logs has time to be scanned.
whatsappRouter.get("/link", requireServiceToken, async (req, res) => {
  const requestedWait = Number(req.query.waitMs);
  const waitMs =
    Number.isFinite(requestedWait) && requestedWait > 0
      ? Math.min(requestedWait, 120000)
      : 55000;

  if (getWhatsAppStatus().connected) {
    return res.json({
      status: "connected",
      message: "WhatsApp is already linked and connected.",
      ...getWhatsAppStatus(),
    });
  }

  const connection = await connectWhatsApp();
  if (!connection.ok) {
    return res.status(500).json({ error: connection.error });
  }

  if (getWhatsAppStatus().connected) {
    return res.json({
      status: "connected",
      message: "WhatsApp linked successfully.",
      ...getWhatsAppStatus(),
    });
  }

  const result = await waitForWhatsAppConnection(waitMs);
  return res.json({
    status: result.connected ? "connected" : "timeout",
    qrPrintedToLogs: result.qrGenerated,
    message: result.connected
      ? "WhatsApp linked successfully."
      : "QR code printed to the service logs. Scan it with WhatsApp > Linked devices before it expires, or call this endpoint again.",
    ...getWhatsAppStatus(),
  });
});

export default whatsappRouter;
