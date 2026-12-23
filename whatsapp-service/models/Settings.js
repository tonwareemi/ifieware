import mongoose from "mongoose";

const daySchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: false },
    start: { type: String, default: "09:00" },
    end: { type: String, default: "17:00" },
  },
  { _id: false }
);

export const DEFAULT_PAYMENT_PROVIDERS = [
  {
    type: "paystack",
    enabled: true,
    sandbox: true,
  },
];

export const DEFAULT_PAYOUT = {
  bankCode: "",
  bankName: "",
  accountNumber: "",
  accountName: "",
  recipientCode: "",
  verifiedAt: null,
};

export const DEFAULT_SETTINGS = {
  bookingMode: "booking",
  minNoticeDays: 2,
  services: [],
  notifications: {
    emailReminders: true,
    reminder24h: true,
    whatsappNotifications: true,
  },
  payments: {
    enabled: false,
    amount: 0,
    currency: "NGN",
    providers: DEFAULT_PAYMENT_PROVIDERS,
  },
  payout: DEFAULT_PAYOUT,
  availability: {
    monday: { enabled: true, start: "09:00", end: "17:00" },
    tuesday: { enabled: true, start: "09:00", end: "17:00" },
    wednesday: { enabled: true, start: "09:00", end: "17:00" },
    thursday: { enabled: true, start: "09:00", end: "17:00" },
    friday: { enabled: true, start: "09:00", end: "17:00" },
    saturday: { enabled: false, start: "09:00", end: "17:00" },
    sunday: { enabled: false, start: "09:00", end: "17:00" },
  },
};

const providerSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["paystack"], required: true },
    enabled: { type: Boolean, default: true },
    sandbox: { type: Boolean, default: true },
  },
  { _id: false }
);

const payoutSchema = new mongoose.Schema(
  {
    bankCode: { type: String, default: "" },
    bankName: { type: String, default: "" },
    accountNumber: { type: String, default: "" },
    accountName: { type: String, default: "" },
    recipientCode: { type: String, default: "" },
    verifiedAt: { type: Date, default: null },
  },
  { _id: false }
);

const settingsSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true },
    bookingMode: {
      type: String,
      enum: ["meeting", "booking"],
      default: "booking",
    },
    // Minimum number of days before an appointment that a client may book.
    minNoticeDays: { type: Number, default: 2, min: 0, max: 365 },
    services: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
      validate: (v) => v.length <= 12,
    },
    notifications: {
      emailReminders: { type: Boolean, default: true },
      reminder24h: { type: Boolean, default: true },
      whatsappNotifications: { type: Boolean, default: true },
    },
    payments: {
      enabled: { type: Boolean, default: false },
      amount: { type: Number, default: 0, min: 0 },
      currency: { type: String, default: "NGN" },
      providers: {
        type: [providerSchema],
        default: () => DEFAULT_PAYMENT_PROVIDERS.map((p) => ({ ...p })),
        validate: (v) => v.length <= 20,
      },
    },
    payout: { type: payoutSchema, default: () => ({ ...DEFAULT_PAYOUT }) },
    availability: {
      monday: { type: daySchema, default: () => ({}) },
      tuesday: { type: daySchema, default: () => ({}) },
      wednesday: { type: daySchema, default: () => ({}) },
      thursday: { type: daySchema, default: () => ({}) },
      friday: { type: daySchema, default: () => ({}) },
      saturday: { type: daySchema, default: () => ({}) },
      sunday: { type: daySchema, default: () => ({}) },
    },
  },
  { timestamps: true }
);

export default mongoose.model("Settings", settingsSchema);
