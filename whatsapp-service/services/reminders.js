import { prisma } from "../lib/prisma.js";
import { DEFAULT_SETTINGS, normalizeSettings } from "../lib/settings.js";
import { getWhatsAppStatus, sendWhatsAppMessage } from "./whatsapp.js";
import { resolveAppointmentPhone } from "./contacts.js";
import { appointmentStartDate } from "./cancellationRules.js";

export const REMINDER_24H_LEAD_MS = 24 * 60 * 60 * 1000;
export const REMINDER_1H_LEAD_MS = 60 * 60 * 1000;
export const DEFAULT_REMINDER_SWEEP_MS = 60 * 1000;

export const REMINDER_WINDOWS = [
  {
    key: "24h",
    leadMs: REMINDER_24H_LEAD_MS,
    // reminder24hSentAt tracks the main backend's 24-hour email reminder;
    // WhatsApp 24-hour reminders use their own field so the two services do
    // not suppress each other.
    sentAtField: "reminder24hWhatsAppSentAt",
    label: "24 hours",
  },
  {
    key: "1h",
    leadMs: REMINDER_1H_LEAD_MS,
    sentAtField: "reminder1hSentAt",
    label: "1 hour",
  },
];

let reminderTimer = null;
let reminderInitialTimer = null;
let reminderRunInProgress = false;

function toDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDateLabel(dateStr) {
  if (!dateStr) return "";
  const date = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(date.getTime())) return String(dateStr);
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatType(type) {
  const labels = {
    video: "Video call",
    phone: "Phone call",
    "in-person": "In person",
  };
  return labels[type] || String(type || "");
}

export function buildWhatsAppReminderMessage(appt, windowKey) {
  const dateLabel = formatDateLabel(appt.date);
  const when =
    windowKey === "1h"
      ? "starts within the next hour"
      : "is coming up within 24 hours";
  const lines = [
    `Hi ${appt.client},`,
    "",
    `Reminder: your appointment "${appt.title}" ${when}.`,
    `Date: ${dateLabel}`,
    `Time: ${appt.time} (${appt.duration} minutes)`,
    `Format: ${formatType(appt.type)}`,
  ];
  const notes = String(appt.notes || "").trim();
  if (notes) lines.push(`Notes: ${notes}`);
  lines.push(
    "",
    "If you have already paid, keep your 6-digit verification code handy for your vendor at your appointment.",
    "",
    "We look forward to seeing you!"
  );
  return lines.join("\n");
}

// Returns the reminder windows due for an appointment at `now`. The 24-hour
// window stops at 1 hour before the appointment so a server that was offline
// does not send both reminders back-to-back; only the 1-hour reminder is sent.
export function getDueReminderWindows(appt, now = new Date()) {
  if (!appt || appt.status !== "scheduled") return [];
  const start = appointmentStartDate(appt);
  if (Number.isNaN(start.getTime())) return [];
  const remaining = start.getTime() - now.getTime();
  if (remaining <= 0) return [];

  const due = [];
  if (
    remaining <= REMINDER_24H_LEAD_MS &&
    remaining > REMINDER_1H_LEAD_MS &&
    !appt.reminder24hWhatsAppSentAt
  ) {
    due.push(REMINDER_WINDOWS[0]);
  }
  if (remaining <= REMINDER_1H_LEAD_MS && !appt.reminder1hSentAt) {
    due.push(REMINDER_WINDOWS[1]);
  }
  return due;
}

// Sweeps scheduled appointments and sends the 24-hour and 1-hour WhatsApp
// reminders. Each window is atomically claimed on the appointment before
// sending so restarts or overlapping sweeps cannot send duplicates.
export async function processDueWhatsAppReminders(now = new Date()) {
  const horizon24h = new Date(now.getTime() + REMINDER_24H_LEAD_MS);
  const horizon1h = new Date(now.getTime() + REMINDER_1H_LEAD_MS);
  const dateKeys = [
    ...new Set([
      toDateString(now),
      toDateString(horizon24h),
      toDateString(horizon1h),
    ]),
  ];

  const candidates = await prisma.appointment.findMany({
    where: {
      status: "scheduled",
      date: { in: dateKeys },
      OR: [
        { reminder24hWhatsAppSentAt: null },
        { reminder1hSentAt: null },
      ],
    },
  });

  const result = { sent: 0, sent24h: 0, sent1h: 0, checked: candidates.length };
  if (!candidates.length) return result;

  const userIds = [...new Set(candidates.map((appt) => appt.userId))];
  const settingsList = await prisma.settings.findMany({
    where: { userId: { in: userIds } },
  });
  const settingsByUser = new Map(
    settingsList.map((settings) => [settings.userId, normalizeSettings(settings)]),
  );

  for (const appt of candidates) {
    const settings = settingsByUser.get(appt.userId);
    const notifications = settings?.notifications || DEFAULT_SETTINGS.notifications;

    // Both reminder windows respect the vendor's reminder toggle, and WhatsApp
    // sending additionally respects the WhatsApp notifications toggle.
    if (!notifications.reminder24h) continue;
    if (notifications.whatsappNotifications === false) continue;

    const dueWindows = getDueReminderWindows(appt, now);
    if (!dueWindows.length) continue;

    const phone = await resolveAppointmentPhone(appt);
    if (!phone) continue;

    for (const window of dueWindows) {
      const claimedAt = new Date();
      const claimed = await prisma.appointment.updateMany({
        where: {
          id: appt.id,
          status: "scheduled",
          [window.sentAtField]: null,
        },
        data: { [window.sentAtField]: claimedAt },
      });
      if (claimed.count !== 1) continue;

      const message = buildWhatsAppReminderMessage(appt, window.key);
      const sendResult = await sendWhatsAppMessage(phone, message);
      if (sendResult.sent) {
        result.sent += 1;
        if (window.key === "24h") result.sent24h += 1;
        else result.sent1h += 1;
        console.log(
          `Sent ${window.label} WhatsApp reminder for appointment ${appt.id}`
        );
      } else {
        console.warn(
          `${window.label} WhatsApp reminder not sent for ${appt.id}:`,
          sendResult.error
        );
        // Release the claim so a later sweep can retry.
        await prisma.appointment.updateMany({
          where: { id: appt.id, [window.sentAtField]: claimedAt },
          data: { [window.sentAtField]: null },
        });
      }
    }
  }

  return result;
}

export async function runReminderSweep() {
  if (reminderRunInProgress) return null;
  if (!getWhatsAppStatus().connected) {
    return null;
  }
  reminderRunInProgress = true;
  try {
    const result = await processDueWhatsAppReminders(new Date());
    if (result.sent > 0) {
      console.log(
        `Sent ${result.sent} WhatsApp reminder(s): ${result.sent24h} at 24h, ${result.sent1h} at 1h`
      );
    }
    return result;
  } catch (error) {
    console.error("WhatsApp reminder sweep failed:", error.message);
    return null;
  } finally {
    reminderRunInProgress = false;
  }
}

// Starts the periodic reminder sweep used by the long-running Render service.
export function startReminderScheduler({
  intervalMs = Number(process.env.WHATSAPP_REMINDER_SWEEP_MS) ||
    DEFAULT_REMINDER_SWEEP_MS,
  initialDelayMs = 10000,
} = {}) {
  if (reminderTimer) return reminderTimer;
  if (process.env.WHATSAPP_REMINDERS_ENABLED === "false") {
    console.log("WhatsApp appointment reminders are disabled");
    return null;
  }
  reminderInitialTimer = setTimeout(() => {
    runReminderSweep();
  }, initialDelayMs);
  if (typeof reminderInitialTimer.unref === "function") {
    reminderInitialTimer.unref();
  }
  reminderTimer = setInterval(() => {
    runReminderSweep();
  }, intervalMs);
  if (typeof reminderTimer.unref === "function") reminderTimer.unref();
  console.log(
    `WhatsApp appointment reminder sweep running every ${Math.round(
      intervalMs / 1000
    )}s (24h and 1h before appointments)`
  );
  return reminderTimer;
}

export function stopReminderScheduler() {
  if (reminderInitialTimer) {
    clearTimeout(reminderInitialTimer);
    reminderInitialTimer = null;
  }
  if (reminderTimer) {
    clearInterval(reminderTimer);
    reminderTimer = null;
  }
}
