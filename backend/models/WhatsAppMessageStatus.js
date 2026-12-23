import mongoose from "mongoose";

const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    timestamp: { type: Date, default: null },
    timestampUnix: { type: Number, default: null },
    statusErrors: { type: [mongoose.Schema.Types.Mixed], default: undefined },
  },
  { _id: false }
);

// Delivery status progression for a message sent by the business.
//
// Meta documents that statuses can arrive out of order and that each group
// message participant has their own progression sharing one message id. The
// compound (messageId, participantKey) key keeps those progressions separate.
const whatsappMessageStatusSchema = new mongoose.Schema(
  {
    messageId: { type: String, required: true, index: true },
    participantKey: { type: String, default: "" },
    wabaId: { type: String, default: null },
    phoneNumberId: { type: String, default: null },
    displayPhoneNumber: { type: String, default: null },
    status: {
      type: String,
      enum: ["sent", "delivered", "read", "played", "failed"],
      required: true,
    },
    statusRank: { type: Number, default: null },
    statusTimestamp: { type: Date, default: null },
    timestampUnix: { type: Number, default: null },
    recipientId: { type: String, default: null },
    recipientUserId: { type: String, default: null },
    recipientParentUserId: { type: String, default: null },
    recipientType: { type: String, default: null },
    recipientParticipantId: { type: String, default: null },
    recipientParticipantUserId: { type: String, default: null },
    contactName: { type: String, default: null },
    contactUsername: { type: String, default: null },
    conversation: { type: mongoose.Schema.Types.Mixed, default: null },
    pricing: { type: mongoose.Schema.Types.Mixed, default: null },
    statusErrors: { type: [mongoose.Schema.Types.Mixed], default: [] },
    bizOpaqueCallbackData: { type: String, default: null },
    history: { type: [statusHistorySchema], default: [] },
  },
  { timestamps: true }
);

whatsappMessageStatusSchema.index(
  { messageId: 1, participantKey: 1 },
  { unique: true }
);

export default mongoose.model(
  "WhatsAppMessageStatus",
  whatsappMessageStatusSchema
);
