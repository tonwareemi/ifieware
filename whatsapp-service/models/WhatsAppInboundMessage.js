import mongoose from "mongoose";

// A message received from a WhatsApp user through Baileys. messageId is the
// Baileys message key id and is unique, so reconnect/retry replays collapse
// into one record.
const whatsappInboundMessageSchema = new mongoose.Schema(
  {
    messageId: { type: String, required: true, unique: true, index: true },
    chatId: { type: String, default: null, index: true },
    from: { type: String, default: null, index: true },
    senderName: { type: String, default: null },
    type: { type: String, default: null },
    text: { type: String, default: "" },
    // Normalized Baileys message content, preserving media/interactive data.
    message: { type: mongoose.Schema.Types.Mixed, default: {} },
    timestampUnix: { type: Number, default: null },
    timestamp: { type: Date, default: null },
    receivedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model(
  "WhatsAppInboundMessage",
  whatsappInboundMessageSchema
);
