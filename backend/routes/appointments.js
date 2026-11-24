import express from "express";
import Appointment from "../models/Appointment.js";
import Settings, { DEFAULT_SETTINGS } from "../models/Settings.js";
import { sendEmail } from "../services/email.js";
import { sendWhatsAppMessage } from "../services/whatsapp.js";
import { toPlain, toPlainArray } from "../utils.js";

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
    googleSynced,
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

    const existing = await Appointment.findOne({ userId, date, time });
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
      googleSynced: googleSynced || false,
      color,
      notes: notes || "",
      userId,
    });

    const allAppts = await Appointment.find({ userId }).sort({ createdAt: 1 });
    res.status(201).json(toPlainArray(allAppts));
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
    res.status(200).json(toPlainArray(appts));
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
    res.status(200).json(toPlain(appt));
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

    await Appointment.updateOne({ userId, id: apptId }, { ...req.body, id: appt.id });

    const allAppts = await Appointment.find({ userId }).sort({ createdAt: 1 });
    res.status(200).json({
      success: true,
      message: "Appointment updated successfully",
      data: toPlainArray(allAppts),
    });
  } catch (error) {
    console.error("Error updating appointment in MongoDB:", error);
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
    res.status(200).json(toPlainArray(allAppts));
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

    const subject = `Reminder: ${appt.title}`;
    const text =
      `Hi ${appt.client},\n\n` +
      `This is a reminder about your upcoming appointment:\n\n` +
      `  • Title: ${appt.title}\n` +
      `  • Date: ${appt.date}\n` +
      `  • Time: ${appt.time}\n` +
      `  • Duration: ${appt.duration} minutes\n\n` +
      `We look forward to seeing you!`;
    const html =
      `<h2>Reminder: ${appt.title}</h2>` +
      `<p>Hi <strong>${appt.client}</strong>,</p>` +
      `<p>This is a reminder about your upcoming appointment:</p>` +
      `<ul>` +
      `<li><strong>Title:</strong> ${appt.title}</li>` +
      `<li><strong>Date:</strong> ${appt.date}</li>` +
      `<li><strong>Time:</strong> ${appt.time}</li>` +
      `<li><strong>Duration:</strong> ${appt.duration} minutes</li>` +
      `</ul><p>We look forward to seeing you!</p>`;

    const results = {};

    if (notifications.emailReminders) {
      results.email = await sendEmail({ to: appt.email, subject, text, html });
    } else {
      results.email = { sent: false, skipped: "email reminders disabled in settings" };
    }

    if (notifications.whatsappNotifications) {
      if (appt.phone) {
        results.whatsapp = await sendWhatsAppMessage(appt.phone, text);
      } else {
        results.whatsapp = { sent: false, error: "No phone number on this appointment" };
      }
    } else {
      results.whatsapp = { sent: false, skipped: "whatsapp notifications disabled in settings" };
    }

    const message =
      `Reminder sent to ${appt.email} for "${appt.title}"` +
      (results.whatsapp?.sent ? ` and to ${appt.phone} via WhatsApp` : "");
    console.log(message);
    res.status(200).json({ success: true, message, results });
  } catch (e) {
    console.error("Error sending reminder:", e);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default apptRouter;
