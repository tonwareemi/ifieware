import mongoose from "mongoose";

// A message sent from a WhatsApp user to a business phone number.
// messageId is the WhatsApp message ID (wamid) and is unique, so retries and
// duplicate webhook deliveries collapse into one record.
const whatsappInboundMessageSchema = new mongoose.Schema(
  {
    messageId: { type: String, required: true, unique: true, index: true },
    wabaId: { type: String, default: null },
    phoneNumberId: { type: String, default: null, index: true },
    displayPhoneNumber: { type: String, default: null },
    // Phone number is omitted for users who only expose a username; always
    // identify users by the BSUID (fromUserId) when available.
    from: { type: String, default: null },
    fromUserId: { type: String, default: null, index: true },
    fromParentUserId: { type: String, default: null },
    contactName: { type: String, default: null },
    contactUsername: { type: String, default: null },
    type: { type: String, default: null },
    text: { type: String, default: null },
    // Full incoming message object, preserving media/interactive payloads.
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
