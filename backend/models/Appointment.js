import mongoose from "mongoose";

const appointmentSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    id: { type: String, required: true },
    title: { type: String, required: true },
    date: { type: String, required: true }, // YYYY-MM-DD
    time: { type: String, required: true }, // HH:MM
    duration: { type: Number, required: true }, // minutes
    client: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, default: "" },
    type: { type: String, required: true },
    googleSynced: { type: Boolean, default: false },
    color: { type: String, required: true },
    notes: { type: String, default: "" },
    googleEventId: { type: String, default: null },
    payment: {
      status: {
        type: String,
        enum: ["not_required", "pending", "paid", "failed"],
        default: "not_required",
      },
      provider: { type: String, default: null },
      amount: { type: Number, default: 0 },
      currency: { type: String, default: "" },
      reference: { type: String, default: null },
      checkoutUrl: { type: String, default: null },
    },
  },
  { timestamps: true }
);

export default mongoose.model("Appointment", appointmentSchema);
