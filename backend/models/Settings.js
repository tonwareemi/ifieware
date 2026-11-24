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
    type: "2checkout",
    enabled: false,
    merchantCode: "",
    secretKey: "",
    sandbox: true,
  },
];

export const DEFAULT_SETTINGS = {
  notifications: {
    emailReminders: true,
    reminder24h: true,
    whatsappNotifications: false,
  },
  payments: {
    enabled: false,
    amount: 0,
    currency: "USD",
    providers: DEFAULT_PAYMENT_PROVIDERS,
  },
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
    type: { type: String, enum: ["2checkout"], required: true },
    enabled: { type: Boolean, default: false },
    merchantCode: { type: String, default: "" },
    secretKey: { type: String, default: "" },
    sandbox: { type: Boolean, default: true },
  },
  { _id: false }
);

const settingsSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true },
    notifications: {
      emailReminders: { type: Boolean, default: true },
      reminder24h: { type: Boolean, default: true },
      whatsappNotifications: { type: Boolean, default: false },
    },
    payments: {
      enabled: { type: Boolean, default: false },
      amount: { type: Number, default: 0, min: 0 },
      currency: { type: String, default: "USD" },
      providers: {
        type: [providerSchema],
        default: () => DEFAULT_PAYMENT_PROVIDERS.map((p) => ({ ...p })),
        validate: (v) => v.length <= 20,
      },
    },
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
