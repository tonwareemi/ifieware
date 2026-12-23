import mongoose from "mongoose";

// Conversation log for the WhatsApp AI customer-care assistant. It keeps
// inbound messages, assistant replies, and owner escalation alerts so the
// assistant has short-term context and support has an audit trail.
const whatsappCareMessageSchema = new mongoose.Schema(
  {
    contactKey: { type: String, required: true, index: true },
    kind: {
      type: String,
      enum: ["inbound", "reply", "owner_alert"],
      required: true,
    },
    direction: { type: String, enum: ["in", "out"], required: true },
    chatId: { type: String, default: null },
    from: { type: String, default: null },
    to: { type: String, default: null },
    text: { type: String, default: "" },
    // Baileys message id for inbound messages and sent replies.
    // Sparse unique index prevents duplicate processing/logging.
    messageId: { type: String },
    replyToMessageId: { type: String, default: null, index: true },
    requiresAction: { type: Boolean, default: null },
    actionSummary: { type: String, default: null },
    actionPriority: {
      type: String,
      enum: ["low", "normal", "high"],
      default: null,
    },
    delivered: { type: Boolean, default: null },
    deliveryError: { type: String, default: null },
  },
  { timestamps: true }
);

whatsappCareMessageSchema.index({ messageId: 1 }, { unique: true, sparse: true });

export default mongoose.model("WhatsAppCareMessage", whatsappCareMessageSchema);
