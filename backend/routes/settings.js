import express from "express";
import Settings, { DEFAULT_SETTINGS } from "../models/Settings.js";
import { normalizeServices, toPlain } from "../utils.js";
import { DEFAULT_PAYOUT } from "../models/Settings.js";

const settingsRouter = express.Router();

function normalizeNoticeDays(value) {
  const days = Number(value);
  if (!Number.isFinite(days) || !Number.isInteger(days) || days < 0 || days > 365) {
    return null;
  }
  return days;
}

function noticeDaysOrDefault(value) {
  if (value === undefined || value === null || value === "") return 2;
  const days = Number(value);
  if (!Number.isFinite(days)) return 2;
  return Math.max(0, Math.min(365, Math.floor(days)));
}

settingsRouter.get("/:userId", async (req, res) => {
  const { userId } = req.params;
  try {
    let settings = await Settings.findOne({ userId });
    if (!settings) {
      settings = await Settings.create({
        userId,
        ...DEFAULT_SETTINGS,
        payout: { ...DEFAULT_PAYOUT },
      });
    }
    const plain = toPlain(settings);
    res.status(200).json({
      ...plain,
      minNoticeDays: noticeDaysOrDefault(plain.minNoticeDays),
      services: normalizeServices(settings.services),
      payments: plain.payments
        ? {
            ...plain.payments,
            currency: "NGN",
            providers: [{ type: "paystack", enabled: true, sandbox: true }],
          }
        : plain.payments,
      payout: { ...DEFAULT_PAYOUT, ...(plain.payout || {}) },
    });
  } catch (error) {
    console.error("Error fetching settings:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

settingsRouter.put("/:userId", async (req, res) => {
  const { userId } = req.params;
  const {
    notifications,
    availability,
    payments,
    bookingMode,
    services,
    minNoticeDays,
  } = req.body || {};
  try {
    let current = await Settings.findOne({ userId });
    if (!current) {
      current = await Settings.create({
        userId,
        ...DEFAULT_SETTINGS,
        payout: { ...DEFAULT_PAYOUT },
      });
    }

    if (bookingMode === "meeting" || bookingMode === "booking") {
      current.bookingMode = bookingMode;
    }
    if (minNoticeDays !== undefined) {
      const days = normalizeNoticeDays(minNoticeDays);
      if (days === null) {
        return res.status(400).json({
          error: "Days ahead must be a whole number between 0 and 365.",
        });
      }
      current.minNoticeDays = days;
    }
    if (Array.isArray(services)) {
      current.services = normalizeServices(services);
    }
    if (notifications) {
      current.notifications = {
        ...(current.notifications?.toObject?.() || {}),
        ...notifications,
      };
    }
    if (availability) {
      current.availability = {
        ...(current.availability?.toObject?.() || {}),
        ...availability,
      };
    }
    if (payments) {
      current.payments = {
        enabled: !!payments.enabled,
        amount: Math.max(0, Number(payments.amount) || 0),
        currency: "NGN",
        providers: [{ type: "paystack", enabled: true, sandbox: true }],
      };
    } else if (current.payments) {
      // Always persist the central Paystack/NGN shape so legacy provider
      // documents remain valid when other settings are updated.
      current.payments.currency = "NGN";
      current.payments.providers = [
        { type: "paystack", enabled: true, sandbox: true },
      ];
    }
    if (!current.payout) {
      current.payout = { ...DEFAULT_PAYOUT };
    }

    await current.save();
    const plain = toPlain(current);
    res.status(200).json({
      ...plain,
      minNoticeDays: noticeDaysOrDefault(plain.minNoticeDays),
      services: normalizeServices(current.services),
      payments: plain.payments
        ? {
            ...plain.payments,
            currency: "NGN",
            providers: [{ type: "paystack", enabled: true, sandbox: true }],
          }
        : plain.payments,
      payout: { ...DEFAULT_PAYOUT, ...(plain.payout || {}) },
    });
  } catch (error) {
    console.error("Error updating settings:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default settingsRouter;
