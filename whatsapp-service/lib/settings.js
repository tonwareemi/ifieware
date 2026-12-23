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

export function normalizeSettings(settings) {
  if (!settings || typeof settings !== "object") return DEFAULT_SETTINGS;
  const notifications = {
    ...DEFAULT_SETTINGS.notifications,
    ...(settings.notifications || {}),
  };
  const payments = {
    ...DEFAULT_SETTINGS.payments,
    ...(settings.payments || {}),
    providers: settings.payments?.providers ?? DEFAULT_SETTINGS.payments.providers,
  };
  const payout = { ...DEFAULT_SETTINGS.payout, ...(settings.payout || {}) };
  const availability = {
    ...DEFAULT_SETTINGS.availability,
    ...(settings.availability || {}),
  };

  return {
    ...DEFAULT_SETTINGS,
    ...settings,
    notifications,
    payments,
    payout,
    availability,
    services: settings.services ?? DEFAULT_SETTINGS.services,
  };
}