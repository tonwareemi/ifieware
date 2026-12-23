import mongoose from "mongoose";

const bookedServiceSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const paymentSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: [
        "not_required",
        "pending",
        "paid",
        "failed",
        "refund_pending",
        "refunded",
        "cancelled",
      ],
      default: "not_required",
    },
    provider: { type: String, default: null },
    // Total charged to the client (base + Paystack fees). The platform fee is
    // deducted from the vendor payout.
    amount: { type: Number, default: 0 },
    currency: { type: String, default: "NGN" },
    baseAmount: { type: Number, default: 0 },
    platformFee: { type: Number, default: 0 },
    platformFeePercent: { type: Number, default: 0.015 },
    paystackFee: { type: Number, default: 0 },
    transferFee: { type: Number, default: 0 },
    vendorPayout: { type: Number, default: 0 },
    reference: { type: String, default: null },
    checkoutUrl: { type: String, default: null },
    paidAt: { type: Date, default: null },
    payoutStatus: {
      type: String,
      enum: ["not_started", "pending", "completed", "failed"],
      default: "not_started",
    },
    payoutReference: { type: String, default: null },
    payoutTransferCode: { type: String, default: null },
    payoutRecipientCode: { type: String, default: null },
    payoutFailureReason: { type: String, default: null },
    payoutCompletedAt: { type: Date, default: null },
    refundStatus: {
      type: String,
      enum: ["none", "pending", "processed", "failed"],
      default: "none",
    },
    refundReference: { type: String, default: null },
    refundAmount: { type: Number, default: 0 },
    refundedAt: { type: Date, default: null },
    refundFailureReason: { type: String, default: null },
    codeHash: { type: String, default: null },
    codeEncrypted: { type: String, default: null },
    codeIssuedAt: { type: Date, default: null },
    codeExpiresAt: { type: Date, default: null },
    codeRedeemedAt: { type: Date, default: null },
    codeAttempts: { type: Number, default: 0 },
  },
  { _id: false }
);

const appointmentSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    clientId: { type: String, default: null, index: true },
    id: { type: String, required: true },
    title: { type: String, required: true },
    date: { type: String, required: true }, // YYYY-MM-DD
    time: { type: String, required: true }, // HH:MM
    duration: { type: Number, required: true }, // minutes
    client: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, default: "" },
    type: { type: String, required: true },
    color: { type: String, required: true },
    notes: { type: String, default: "" },
    status: {
      type: String,
      enum: ["scheduled", "cancelled", "completed"],
      default: "scheduled",
    },
    reminder24hSentAt: { type: Date, default: null },
    reminder24hWhatsAppSentAt: { type: Date, default: null },
    reminder1hSentAt: { type: Date, default: null },
    services: { type: [bookedServiceSchema], default: [] },
    payment: { type: paymentSchema, default: () => ({}) },
  },
  { timestamps: true }
);

export default mongoose.model("Appointment", appointmentSchema);
