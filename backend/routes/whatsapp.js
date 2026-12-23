import express from "express";
import {
  processWhatsAppWebhook,
  validateWhatsAppSignature,
  verifyWebhookSubscription,
} from "../services/whatsappWebhook.js";

const whatsappRouter = express.Router();

// Meta webhook verification handshake (App Dashboard -> WhatsApp ->
// Configuration -> Callback URL / Verify token).
whatsappRouter.get("/webhook", (req, res) => {
  const result = verifyWebhookSubscription(
    {
      mode: req.query["hub.mode"],
      token: req.query["hub.verify_token"],
      challenge: req.query["hub.challenge"],
    },
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN
  );

  if (!result.ok) {
    return res.status(result.status).json({ error: result.error });
  }
  return res.status(200).type("text/plain").send(result.challenge);
});

// Meta webhook event delivery. Validate X-Hub-Signature-256 against the raw
// body, persist the events, then acknowledge with HTTP 200.
whatsappRouter.post("/webhook", async (req, res) => {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  if (!appSecret) {
    return res.status(503).json({
      error: "WhatsApp webhook is not configured on the server",
    });
  }

  const rawBody = req.rawBody;
  if (
    !Buffer.isBuffer(rawBody) ||
    !validateWhatsAppSignature(
      rawBody,
      req.get("x-hub-signature-256"),
      appSecret
    )
  ) {
    return res.status(401).json({ error: "Invalid webhook signature" });
  }

  try {
    const summary = await processWhatsAppWebhook(req.body);
    if (summary.inboundMessages || summary.statusUpdates) {
      console.log(
        `WhatsApp webhook: ${summary.inboundMessages} inbound message(s), ` +
          `${summary.statusUpdates} status update(s), ` +
          `${summary.duplicates} duplicate change(s)`
      );
    }
    return res.status(200).json({ received: true });
  } catch (error) {
    console.error("WhatsApp webhook error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default whatsappRouter;
