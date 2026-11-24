import express from "express";
import Appointment from "../models/Appointment.js";
import Settings, { DEFAULT_SETTINGS } from "../models/Settings.js";
import {
  createPaymentForAppointment,
  getProvider,
  sanitizePublicPayments,
  validateTwoCheckoutIpn,
} from "../services/payment.js";
import { toPlain, toPlainArray } from "../utils.js";

const paymentsRouter = express.Router();

async function getSettings(userId) {
  let settings = await Settings.findOne({ userId });
  if (!settings) settings = await Settings.create({ userId, ...DEFAULT_SETTINGS });
  return settings;
}

// Public-safe payment config for the client booking page (no secrets).
paymentsRouter.get("/config/:userId", async (req, res) => {
  const { userId } = req.params;
  try {
    const settings = await getSettings(userId);
    res.status(200).json(sanitizePublicPayments(settings));
  } catch (error) {
    console.error("Error fetching payment config:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Creates the appointment and initiates payment in one step.
// If payments are switched off, behaves like a plain booking.
paymentsRouter.post("/checkout", async (req, res) => {
  const {
    title,
    date,
    time,
    duration,
    client,
    email,
    phone,
    type,
    color,
    notes,
    provider: requestedProvider,
    userId,
  } = req.body;
  if (!title || !date || !time || !duration || !client || !email || !type || !color || !userId) {
    return res.status(400).json({ success: false, message: "All required fields must be provided" });
  }

  try {
    const existing = await Appointment.findOne({ userId, date, time });
    if (existing) {
      return res.status(409).json({ success: false, message: "Time slot not available" });
    }

    const settings = await getSettings(userId);
    const payConfig = sanitizePublicPayments(settings);
    const paymentRequired = payConfig.enabled && Number(payConfig.amount) > 0;

    const id = Date.now().toString();
    let providerType = null;

    if (paymentRequired) {
      const available = payConfig.providers.map((p) => p.type);
      providerType =
        requestedProvider && available.includes(requestedProvider)
          ? requestedProvider
          : available[0];
      if (!providerType) {
        return res.status(400).json({
          success: false,
          message: "Payment is required but no payment method is configured",
        });
      }
    }

    const appt = await Appointment.create({
      id,
      title,
      date,
      time,
      duration,
      client,
      email,
      phone: phone || "",
      type,
      googleSynced: false,
      color,
      notes: notes || "",
      userId,
      payment: {
        status: paymentRequired ? "pending" : "not_required",
        provider: null,
        amount: paymentRequired ? Number(payConfig.amount) : 0,
        currency: paymentRequired ? payConfig.currency : "",
        reference: null,
        checkoutUrl: null,
      },
    });

    const allAppts = await Appointment.find({ userId }).sort({ createdAt: 1 });

    if (!paymentRequired) {
      return res.status(201).json({
        appointments: toPlainArray(allAppts),
        appointmentId: id,
        paymentRequired: false,
        paymentStatus: "not_required",
      });
    }

    try {
      const result = await createPaymentForAppointment({
        appt: toPlain(appt),
        providerType,
        settings: toPlain(settings),
      });
      appt.payment.provider = result.provider;
      appt.payment.reference = result.reference;
      appt.payment.checkoutUrl = result.checkoutUrl;
      await appt.save();

      return res.status(201).json({
        appointments: toPlainArray(await Appointment.find({ userId }).sort({ createdAt: 1 })),
        appointmentId: id,
        paymentRequired: true,
        paymentStatus: "pending",
        provider: result.provider,
        reference: result.reference,
        checkoutUrl: result.checkoutUrl,
        amount: Number(payConfig.amount),
        currency: payConfig.currency,
      });
    } catch (payError) {
      console.error("Payment initiation failed:", payError);
      appt.payment.status = "failed";
      await appt.save();
      return res.status(502).json({
        success: false,
        appointmentId: id,
        message:
          "Appointment saved but payment could not be started: " + payError.message,
      });
    }
  } catch (e) {
    console.error("Error during checkout:", e);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Status polling for the client page after redirecting back from checkout.
paymentsRouter.get("/status/:userId/:appointmentId", async (req, res) => {
  const { userId, appointmentId } = req.params;
  try {
    const appt = await Appointment.findOne({ userId, id: appointmentId });
    if (!appt) return res.status(404).json({ error: "Appointment not found" });
    res.status(200).json({
      id: appt.id,
      paymentStatus: appt.payment?.status || "not_required",
      provider: appt.payment?.provider || null,
      checkoutUrl: appt.payment?.checkoutUrl || null,
      amount: appt.payment?.amount || 0,
      currency: appt.payment?.currency || "",
    });
  } catch (error) {
    console.error("Error fetching payment status:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── Webhooks ────────────────────────────────────────────────────────────────

// 2Checkout IPN — set this URL as the IPN webhook in your 2Checkout dashboard.
paymentsRouter.post("/webhook/2checkout/:userId", async (req, res) => {
  const { userId } = req.params;
  try {
    const settings = await getSettings(userId);
    const provider = getProvider(settings, "2checkout");
    if (!provider || !validateTwoCheckoutIpn(req.body, provider.secretKey)) {
      return res.status(400).send("Invalid HASH");
    }

    const refNo = req.body.REFNO || req.body.refno || "";
    const saleStatus = (req.body.SALESTATUS || "").toUpperCase();
    const status = saleStatus === "COMPLETE" ? "paid" : "pending";

    const updated = await Appointment.updateMany(
      { userId, "payment.reference": String(refNo) },
      { $set: { "payment.status": status } }
    );
    console.log(
      `2Checkout IPN for ${refNo}: ${saleStatus} (${updated.modifiedCount} appointment(s) updated)`
    );
    res.status(200).end();
  } catch (error) {
    console.error("2Checkout webhook error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default paymentsRouter;
