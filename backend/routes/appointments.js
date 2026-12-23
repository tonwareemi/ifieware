import express from "express";
import Appointment from "../models/Appointment.js";
import Settings, { DEFAULT_SETTINGS } from "../models/Settings.js";
import { sendEmail } from "../services/email.js";
import { buildReminderEmail } from "../services/emailTemplates.js";
import { sendWhatsAppMessage } from "../services/whatsappClient.js";
import { resolveAppointmentPhone } from "../services/contacts.js";
import { toPlain, toPlainArray, sanitizeVendorAppointment, sanitizeVendorAppointments } from "../utils.js";
import {
  appointmentStartDate,
  retryAppointmentPayout,
  verifyAppointmentCode,
} from "../services/paymentFlow.js";
import { REMINDER_LEAD_MS, REMINDER_1H_LEAD_MS } from "../services/reminders.js";

const apptRouter = express.Router();

apptRouter.post("/add", async (req, res) => {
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
    userId,
  } = req.body;
  if (!title || !date || !time || !duration || !client || !email || !type || !color || !userId) {
    return res.status(400).json({
      success: false,
      message: "All required fields must be provided",
    });
  }

  try {
    const id = Date.now().toString();

    const existing = await Appointment.findOne({
      userId,
      date,
      time,
      status: { $ne: "cancelled" },
    });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Time slot not available",
      });
    }

    await Appointment.create({
      id,
      title,
      date,
      time,
      duration,
      client,
      email,
      phone: phone || "",
      type,
      color,
      notes: notes || "",
      userId,
    });

    const allAppts = await Appointment.find({ userId }).sort({ createdAt: 1 });
    res.status(201).json(sanitizeVendorAppointments(allAppts));
  } catch (e) {
    console.error("Error adding appointment:", e);
    res.status(500).json({ error: "Internal server error" });
  }
});

//get all appointments for a user

apptRouter.get("/:userId", async (req, res) => {
  const { userId } = req.params;
  try {
    const appts = await Appointment.find({ userId }).sort({ createdAt: 1 });
    if (!appts.length) {
      return res
        .status(404)
        .json({ error: "No appointments found for this user" });
    }
    res.status(200).json(sanitizeVendorAppointments(appts));
  } catch (error) {
    console.error("Error fetching appointments from MongoDB:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

apptRouter.get("/:userId/:apptId", async (req, res) => {
  const { userId, apptId } = req.params;
  try {
    const appt = await Appointment.findOne({ userId, id: apptId });
    if (!appt) {
      return res
        .status(404)
        .json({ error: "No appointments found for this user" });
    }
    res.status(200).json(sanitizeVendorAppointment(appt));
  } catch (error) {
    console.error("Error fetching appointment from MongoDB:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

//update appointment for a user

apptRouter.post("/:userId/:apptId", async (req, res) => {
  const { userId, apptId } = req.params;
  try {
    const appt = await Appointment.findOne({ userId, id: apptId });
    if (!appt) {
      return res
        .status(404)
        .json({ error: "No appointments found for this user" });
    }

    // Only editable appointment fields are accepted from the vendor.
    // Payment, verification code, payout/refund and client linkage fields
    // must never be overwritten by the edit modal.
    const editable = [
      "title",
      "date",
      "time",
      "duration",
      "client",
      "email",
      "phone",
      "type",
      "color",
      "notes",
    ];
    for (const key of editable) {
      if (req.body?.[key] !== undefined) appt[key] = req.body[key];
    }
    await appt.save();

    const allAppts = await Appointment.find({ userId }).sort({ createdAt: 1 });
    res.status(200).json({
      success: true,
      message: "Appointment updated successfully",
      data: sanitizeVendorAppointments(allAppts),
    });
  } catch (error) {
    console.error("Error updating appointment in MongoDB:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Vendor enters the 6-digit client code shown in the appointment details.
// A valid code triggers an automatic Paystack payout to the vendor.
apptRouter.post("/:userId/:apptId/verify-code", async (req, res) => {
  const { userId, apptId } = req.params;
  const { code } = req.body || {};
  try {
    const appt = await Appointment.findOne({ userId, id: apptId });
    if (!appt) {
      return res.status(404).json({ error: "Appointment not found" });
    }
    const result = await verifyAppointmentCode(appt, code);
    const payload = {
      success: result.ok,
      message: result.message,
      payoutStatus: result.payoutStatus || result.appt?.payment?.payoutStatus,
      attemptsRemaining: result.attemptsRemaining,
      appointment: result.appt
        ? sanitizeVendorAppointment(result.appt)
        : undefined,
    };
    return res.status(result.ok ? 200 : result.status || 400).json(payload);
  } catch (error) {
    console.error("Error verifying client code:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

apptRouter.post("/:userId/:apptId/retry-payout", async (req, res) => {
  const { userId, apptId } = req.params;
  try {
    const appt = await Appointment.findOne({ userId, id: apptId });
    if (!appt) {
      return res.status(404).json({ error: "Appointment not found" });
    }
    const result = await retryAppointmentPayout(appt);
    return res.status(result.ok ? 200 : result.status || 400).json({
      success: result.ok,
      message: result.message,
      payoutStatus: result.payoutStatus || result.appt?.payment?.payoutStatus,
      appointment: result.appt
        ? sanitizeVendorAppointment(result.appt)
        : undefined,
    });
  } catch (error) {
    console.error("Error retrying payout:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

apptRouter.delete("/:userId/:apptId", async (req, res) => {
  const { userId, apptId } = req.params;
  try {
    const appt = await Appointment.findOne({ userId, id: apptId });
    if (!appt) {
      return res.status(404).json({ error: "No appointments found" });
    }
    await Appointment.deleteOne({ userId, id: apptId });
    const allAppts = await Appointment.find({ userId }).sort({ createdAt: 1 });
    res.status(200).json(sanitizeVendorAppointments(allAppts));
  } catch (e) {
    console.error(e.message);
    res.status(500).json({ error: "Internal server error" });
  }
});

apptRouter.post("/:userId/:apptId/remind", async (req, res) => {
  const { userId, apptId } = req.params;
  try {
    const appt = await Appointment.findOne({ userId, id: apptId });
    if (!appt) {
      return res.status(404).json({ error: "Appointment not found" });
    }

    const settings = await Settings.findOne({ userId });
    const notifications = settings?.notifications || DEFAULT_SETTINGS.notifications;

    const { subject, text, html } = buildReminderEmail(appt);

    const results = {};

    if (notifications.emailReminders !== false && String(appt.email || "").trim()) {
      results.email = await sendEmail({ to: appt.email, subject, text, html });
    } else {
      results.email = { sent: false, skipped: "email reminders disabled in settings" };
    }

    const phone = await resolveAppointmentPhone(appt);
    if (notifications.whatsappNotifications !== false) {
      if (phone) {
        results.whatsapp = await sendWhatsAppMessage(phone, text);
      } else {
        results.whatsapp = { sent: false, skipped: "no phone number provided" };
      }
    } else {
      results.whatsapp = { sent: false, skipped: "whatsapp notifications disabled in settings" };
    }

    if (results.email?.sent || results.whatsapp?.sent) {
      // Avoid sending the automatic email / 24-hour / 1-hour reminders right
      // after a manual reminder. Each channel tracks its own sent state.
      const start = appointmentStartDate(appt);
      const now = Date.now();
      const remaining = start.getTime() - now;
      const updates = {};
      if (remaining > 0 && remaining <= REMINDER_LEAD_MS) {
        if (results.email?.sent && !appt.reminder24hSentAt) {
          updates.reminder24hSentAt = new Date(now);
        }
        if (results.whatsapp?.sent && !appt.reminder24hWhatsAppSentAt) {
          updates.reminder24hWhatsAppSentAt = new Date(now);
        }
      }
      if (
        remaining > 0 &&
        remaining <= REMINDER_1H_LEAD_MS &&
        !appt.reminder1hSentAt
      ) {
        updates.reminder1hSentAt = new Date(now);
      }
      if (Object.keys(updates).length) {
        await Appointment.updateOne({ _id: appt._id }, { $set: updates });
      }
    }

    const channels = [];
    if (results.email?.sent) channels.push(`email to ${appt.email}`);
    if (results.whatsapp?.sent) channels.push(`WhatsApp to ${phone}`);
    const success = channels.length > 0;
    let message;
    if (success) {
      message = `Reminder sent via ${channels.join(" and ")} for "${appt.title}"`;
    } else {
      const error =
        results.email?.error ||
        results.whatsapp?.error ||
        "No reminder channel is enabled or available.";
      message = `Reminder could not be sent: ${error}`;
    }
    console.log(message);
    res.status(200).json({ success, message, results });
  } catch (e) {
    console.error("Error sending reminder:", e);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default apptRouter;
