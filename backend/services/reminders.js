import Appointment from "../models/Appointment.js";
import Settings, { DEFAULT_SETTINGS } from "../models/Settings.js";
import { sendEmail } from "./email.js";
import { buildReminderEmail } from "./emailTemplates.js";
import { sendWhatsAppMessage } from "./whatsapp.js";
import { resolveAppointmentPhone } from "./contacts.js";
import { appointmentStartDate } from "./paymentFlow.js";

export const REMINDER_LEAD_MS = 24 * 60 * 60 * 1000;

function toDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Sends the once-per-appointment 24-hour reminder to clients whose vendor has
// reminders enabled. Each appointment is atomically claimed before sending so
// concurrent sweeps or restarts never send the same reminder twice.
export async function processDueReminders(now = new Date()) {
  const horizon = new Date(now.getTime() + REMINDER_LEAD_MS);
  const dateKeys = [...new Set([toDateString(now), toDateString(horizon)])];

  const candidates = await Appointment.find({
    status: "scheduled",
    reminder24hSentAt: null,
    date: { $in: dateKeys },
  });
  if (!candidates.length) return 0;

  const due = candidates.filter((appt) => {
    const start = appointmentStartDate(appt);
    if (Number.isNaN(start.getTime())) return false;
    const remaining = start.getTime() - now.getTime();
    return remaining > 0 && remaining <= REMINDER_LEAD_MS;
  });
  if (!due.length) return 0;

  const userIds = [...new Set(due.map((appt) => appt.userId))];
  const settingsList = await Settings.find({ userId: { $in: userIds } });
  const settingsByUser = new Map(settingsList.map((s) => [s.userId, s]));

  let sentCount = 0;

  for (const appt of due) {
    const settings = settingsByUser.get(appt.userId);
    const notifications =
      settings?.notifications || DEFAULT_SETTINGS.notifications;

    if (!notifications.reminder24h) continue;

    const wantsEmail =
      notifications.emailReminders !== false && !!String(appt.email || "").trim();
    // WhatsApp is used automatically when a phone number is available. The
    // setting can still explicitly disable WhatsApp notifications.
    const phone = await resolveAppointmentPhone(appt);
    const wantsWhatsApp =
      notifications.whatsappNotifications !== false && !!phone;
    if (!wantsEmail && !wantsWhatsApp) continue;

    const claimedAt = new Date();
    const claimed = await Appointment.findOneAndUpdate(
      {
        _id: appt._id,
        status: "scheduled",
        reminder24hSentAt: null,
      },
      { $set: { reminder24hSentAt: claimedAt } },
      { new: true }
    );
    if (!claimed) continue;

    const { subject, text, html } = buildReminderEmail(claimed);
    let delivered = false;

    if (wantsEmail) {
      const emailResult = await sendEmail({
        to: claimed.email,
        subject,
        text,
        html,
      });
      if (emailResult.sent) {
        delivered = true;
      } else {
        console.warn(
          `24h reminder email not sent for ${claimed.id}:`,
          emailResult.error
        );
      }
    }

    if (wantsWhatsApp) {
      const whatsappResult = await sendWhatsAppMessage(phone, text);
      if (whatsappResult.sent) {
        delivered = true;
      } else {
        console.warn(
          `24h reminder WhatsApp not sent for ${claimed.id}:`,
          whatsappResult.error
        );
      }
    }

    if (delivered) {
      sentCount += 1;
    } else {
      // Nothing went out; release the claim so a later sweep can retry.
      await Appointment.updateOne(
        { _id: claimed._id, reminder24hSentAt: claimedAt },
        { $set: { reminder24hSentAt: null } }
      );
    }
  }

  return sentCount;
}
