import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildWhatsAppReminderMessage,
  getDueReminderWindows,
} from "./reminders.js";

function dateParts(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function makeAppointment(start, overrides = {}) {
  return {
    id: "appt-1",
    title: "Haircut",
    date: dateParts(start),
    time: `${String(start.getHours()).padStart(2, "0")}:${String(
      start.getMinutes()
    ).padStart(2, "0")}`,
    duration: 30,
    client: "Ada",
    email: "ada@example.com",
    phone: "2348012345678",
    type: "in-person",
    status: "scheduled",
    notes: "Bring your booking code",
    reminder24hSentAt: null,
    reminder24hWhatsAppSentAt: null,
    reminder1hSentAt: null,
    ...overrides,
  };
}

function keys(windows) {
  return windows.map((window) => window.key);
}

test("selects the 24h reminder between 1 and 24 hours before the appointment", () => {
  const start = new Date(2026, 11, 24, 10, 0, 0);
  const appt = makeAppointment(start);

  assert.deepEqual(
    keys(getDueReminderWindows(appt, new Date(start.getTime() - 25 * 3600000))),
    []
  );
  assert.deepEqual(
    keys(getDueReminderWindows(appt, new Date(start.getTime() - 23 * 3600000))),
    ["24h"]
  );
  assert.deepEqual(
    keys(getDueReminderWindows(appt, new Date(start.getTime() - 2 * 3600000))),
    ["24h"]
  );
});

test("selects only the 1h reminder for the last hour and never both at once", () => {
  const start = new Date(2026, 11, 24, 10, 0, 0);
  const appt = makeAppointment(start);

  assert.deepEqual(
    keys(getDueReminderWindows(appt, new Date(start.getTime() - 59 * 60000))),
    ["1h"]
  );
  assert.deepEqual(
    keys(getDueReminderWindows(appt, new Date(start.getTime() - 5 * 60000))),
    ["1h"]
  );
  assert.deepEqual(
    keys(getDueReminderWindows(appt, new Date(start.getTime() + 60000))),
    []
  );
});

test("skips reminders already sent, cancelled appointments, and other statuses", () => {
  const start = new Date(2026, 11, 24, 10, 0, 0);
  const dayBefore = new Date(start.getTime() - 23 * 3600000);
  const hourBefore = new Date(start.getTime() - 45 * 60000);

  assert.deepEqual(
    keys(
      getDueReminderWindows(
        makeAppointment(start, { reminder24hWhatsAppSentAt: new Date() }),
        dayBefore
      )
    ),
    []
  );
  assert.deepEqual(
    keys(
      getDueReminderWindows(
        makeAppointment(start, { reminder1hSentAt: new Date() }),
        hourBefore
      )
    ),
    []
  );
  assert.deepEqual(
    keys(
      getDueReminderWindows(
        makeAppointment(start, { status: "cancelled" }),
        dayBefore
      )
    ),
    []
  );
  assert.deepEqual(
    keys(
      getDueReminderWindows(
        makeAppointment(start, { status: "completed" }),
        dayBefore
      )
    ),
    []
  );
  assert.deepEqual(
    keys(getDueReminderWindows(makeAppointment(start, { date: "invalid" }), dayBefore)),
    []
  );
});

test("formats WhatsApp reminder messages for 24h and 1h windows", () => {
  const start = new Date(2026, 11, 24, 10, 0, 0);
  const appt = makeAppointment(start);

  const dayMessage = buildWhatsAppReminderMessage(appt, "24h");
  assert.match(dayMessage, /Hi Ada,/);
  assert.match(dayMessage, /"Haircut" is coming up within 24 hours/);
  assert.match(dayMessage, /10:00 \(30 minutes\)/);
  assert.match(dayMessage, /In person/);
  assert.match(dayMessage, /Bring your booking code/);

  const hourMessage = buildWhatsAppReminderMessage(appt, "1h");
  assert.match(hourMessage, /starts within the next hour\./);
  assert.doesNotMatch(hourMessage, /within 24 hours/);
});
