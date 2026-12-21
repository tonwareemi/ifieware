import type { Appointment, DayAvailability } from "../types";
import { DEFAULT_MIN_NOTICE_DAYS } from "./constants";

export const today = new Date();
export const fmt = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (d: Date, n: number) => {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
};

// ─── Availability Utilities ───────────────────────────────────────────────────

export const SLOT_DURATION = 60; // minutes per bookable slot
export const DAY_KEYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export function allSlots(daySettings?: DayAvailability): string[] {
  const start = daySettings ? timeToMinutes(daySettings.start) : 9 * 60;
  const end = daySettings ? timeToMinutes(daySettings.end) : 17 * 60;
  const slots: string[] = [];
  for (let m = start; m + SLOT_DURATION <= end; m += SLOT_DURATION) {
    slots.push(
      `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`,
    );
  }
  return slots;
}

export function slotIsBusy(
  dateStr: string,
  slotTime: string,
  appointments: Appointment[],
): boolean {
  const slotStart = timeToMinutes(slotTime);
  const slotEnd = slotStart + SLOT_DURATION;
  return appointments.some((a) => {
    if (a.status === "cancelled") return false;
    if (a.date !== dateStr) return false;
    const aStart = timeToMinutes(a.time);
    const aEnd = aStart + a.duration;
    return aStart < slotEnd && aEnd > slotStart;
  });
}

export function getFreeSlots(dateStr: string, appointments: Appointment[], daySettings?: DayAvailability): string[] {
  return allSlots(daySettings).filter((s) => !slotIsBusy(dateStr, s, appointments));
}

export function addDaysToDateString(dateStr: string, days: number) {
  const date = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return dateStr;
  date.setUTCDate(date.getUTCDate() + Math.floor(Number(days) || 0));
  return date.toISOString().slice(0, 10);
}

export function earliestBookingDate(
  minNoticeDays = DEFAULT_MIN_NOTICE_DAYS,
) {
  const days = Math.max(0, Math.floor(Number(minNoticeDays) || 0));
  return addDaysToDateString(fmt(new Date()), days);
}

export function isDayAvailable(
  dateStr: string,
  appointments: Appointment[],
  daySettings?: DayAvailability,
  minNoticeDays = DEFAULT_MIN_NOTICE_DAYS,
): boolean {
  if (daySettings && !daySettings.enabled) return false;
  if (dateStr < earliestBookingDate(minNoticeDays)) return false;
  return getFreeSlots(dateStr, appointments, daySettings).length > 0;
}


export function getCalendarDays(year: number, month: number) {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const days: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) days.push(null);
  for (let i = 1; i <= daysInMonth; i++) days.push(i);
  while (days.length % 7 !== 0) days.push(null);
  return days;
}

export function getWeekDays(baseDate: Date) {
  const d = new Date(baseDate);
  d.setDate(d.getDate() - d.getDay());
  return Array.from({ length: 7 }, (_, i) => addDays(d, i));
}

export function formatTime(time: string) {
  const [h, m] = time.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${ampm}`;
}

export function timeToMinutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

