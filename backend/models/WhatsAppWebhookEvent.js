import mongoose from "mongoose";

// One document per change object received in a webhook POST. The unique
// eventKey lets retried deliveries be recognised and skipped.
const whatsappWebhookEventSchema = new mongoose.Schema(
  {
    eventKey: { type: String, required: true, unique: true, index: true },
    object: { type: String, default: "whatsapp_business_account" },
    wabaId: { type: String, default: null },
    field: { type: String, default: null },
    phoneNumberId: { type: String, default: null },
    payload: { type: mongoose.Schema.Types.Mixed, default: {} },
    processingStatus: {
      type: String,
      enum: ["received", "processed", "failed"],
      default: "received",
    },
    processedAt: { type: Date, default: null },
    error: { type: String, default: null },
    receivedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model(
  "WhatsAppWebhookEvent",
  whatsappWebhookEventSchema
);
