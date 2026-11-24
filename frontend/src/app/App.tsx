import { useState, useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Calendar,
  CalendarCheck,
  Clock,
  Users,
  Plus,
  ChevronLeft,
  ChevronRight,
  Settings,
  BarChart2,
  Bell,
  Search,
  Globe,
  X,
  Check,
  RefreshCw,
  ExternalLink,
  Trash2,
  Edit3,
  Menu,
  AlertCircle,
  Mail,
  Video,
  Phone,
  LogOut,
  CheckCircle2,
  Loader2,
  Link2,
  Unlink,
  // Filter,
  // MoreHorizontal,
  // ChevronDown,
  User,
  Zap,
  // ArrowUpRight,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

type AppointmentType = "video" | "phone" | "in-person";
type SyncStatus = "connected" | "syncing" | "disconnected" | "error";
type View = "month" | "week" | "day";
type Section =
  | "dashboard"
  | "calendar"
  | "appointments"
  | "clients"
  | "settings";

interface Appointment {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  duration: number; // minutes
  client: string;
  email: string;
  type: AppointmentType;
  googleSynced: boolean;
  color: string;
  notes?: string;
  payment?: {
    status: "not_required" | "pending" | "paid" | "failed";
    provider?: string | null;
    amount?: number;
    currency?: string;
    reference?: string | null;
    checkoutUrl?: string | null;
  };
}

export type PaymentProviderType = "2checkout";

interface PaymentProvider {
  type: PaymentProviderType;
  enabled: boolean;
  merchantCode?: string;
  secretKey?: string;
  sandbox?: boolean;
}

interface PaymentSettings {
  enabled: boolean;
  amount: number;
  currency: string;
  providers: PaymentProvider[];
}

// Public-safe payment config returned by /payments/config/:userId
interface PublicPaymentConfig {
  enabled: boolean;
  amount: number;
  currency: string;
  providers: { type: PaymentProviderType; configured: boolean }[];
}

interface NotificationSettings {
  emailReminders: boolean;
  reminder24h: boolean;
  whatsappNotifications: boolean;
}

interface DayAvailability {
  enabled: boolean;
  start: string;
  end: string;
}

interface UserSettings {
  notifications: NotificationSettings;
  availability: Record<string, DayAvailability>;
  payments?: PaymentSettings;
}

const PAYMENT_PROVIDER_META: Record<
  PaymentProviderType,
  { label: string; sub: string }
> = {
  "2checkout": {
    label: "2Checkout (Verifone)",
    sub: "Hosted checkout — clients pay by card",
  },
};

function emptyProvider(type: PaymentProviderType): PaymentProvider {
  return { type, enabled: false, merchantCode: "", secretKey: "", sandbox: true };
}

const API = (path: string) => `${import.meta.env.VITE_API_URL}${path}`;

// ─── Sample Data ──────────────────────────────────────────────────────────────

const today = new Date();
const fmt = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
};

const SAMPLE_APPOINTMENTS: Appointment[] = [
  {
    id: "1",
    title: "Strategy Consultation",
    date: fmt(addDays(today, 1)),
    time: "09:00",
    duration: 60,
    client: "Sarah Chen",
    email: "sarah.chen@acme.com",
    type: "video",
    googleSynced: true,
    color: "#4f46e5",
    notes: "Review Q3 OKRs and roadmap planning",
  },
  // {
  //   id: "2",
  //   title: "Product Demo",
  //   date: fmt(addDays(today, 2)),
  //   time: "14:00",
  //   duration: 45,
  //   client: "Marcus Rivera",
  //   email: "m.rivera@startup.io",
  //   type: "video",
  //   googleSynced: true,
  //   color: "#06b6d4",
  // },
  // {
  //   id: "3",
  //   title: "Onboarding Call",
  //   date: fmt(addDays(today, 3)),
  //   time: "11:00",
  //   duration: 30,
  //   client: "Priya Sharma",
  //   email: "priya@techco.dev",
  //   type: "phone",
  //   googleSynced: false,
  //   color: "#10b981",
  //   notes: "New enterprise client — welcome call",
  // },
  // {
  //   id: "4",
  //   title: "Design Review",
  //   date: fmt(today),
  //   time: "16:00",
  //   duration: 60,
  //   client: "James Okafor",
  //   email: "james@design.studio",
  //   type: "in-person",
  //   googleSynced: true,
  //   color: "#f59e0b",
  // },
  // {
  //   id: "5",
  //   title: "Sales Check-in",
  //   date: fmt(addDays(today, 5)),
  //   time: "10:30",
  //   duration: 30,
  //   client: "Elena Vasquez",
  //   email: "e.vasquez@corp.com",
  //   type: "phone",
  //   googleSynced: true,
  //   color: "#e11d48",
  // },
  // {
  //   id: "6",
  //   title: "Technical Workshop",
  //   date: fmt(addDays(today, 7)),
  //   time: "13:00",
  //   duration: 120,
  //   client: "Dev Team — Nexus",
  //   email: "team@nexus.dev",
  //   type: "video",
  //   googleSynced: false,
  //   color: "#8b5cf6",
  // },
  // {
  //   id: "7",
  //   title: "Monthly Review",
  //   date: fmt(addDays(today, -2)),
  //   time: "09:30",
  //   duration: 45,
  //   client: "Aiko Tanaka",
  //   email: "aiko@enterprises.jp",
  //   type: "video",
  //   googleSynced: true,
  //   color: "#4f46e5",
  // },
];

const TYPE_ICON: Record<AppointmentType, typeof Video> = {
  video: Video,
  phone: Phone,
  "in-person": User,
};

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const HOURS = Array.from({ length: 14 }, (_, i) => i + 7); // 7am–8pm

// ─── Availability Utilities ───────────────────────────────────────────────────

const SLOT_DURATION = 60; // minutes per bookable slot
const DAY_KEYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

function allSlots(daySettings?: DayAvailability): string[] {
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

function slotIsBusy(
  dateStr: string,
  slotTime: string,
  appointments: Appointment[],
): boolean {
  const slotStart = timeToMinutes(slotTime);
  const slotEnd = slotStart + SLOT_DURATION;
  return appointments.some((a) => {
    if (a.date !== dateStr) return false;
    const aStart = timeToMinutes(a.time);
    const aEnd = aStart + a.duration;
    return aStart < slotEnd && aEnd > slotStart;
  });
}

function getFreeSlots(dateStr: string, appointments: Appointment[], daySettings?: DayAvailability): string[] {
  return allSlots(daySettings).filter((s) => !slotIsBusy(dateStr, s, appointments));
}

function isDayAvailable(dateStr: string, appointments: Appointment[], daySettings?: DayAvailability): boolean {
  if (daySettings && !daySettings.enabled) return false;
  if (dateStr < fmt(today)) return false;
  return getFreeSlots(dateStr, appointments, daySettings).length > 0;
}

// ─── Utilities ────────────────────────────────────────────────────────────────

function getCalendarDays(year: number, month: number) {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const days: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) days.push(null);
  for (let i = 1; i <= daysInMonth; i++) days.push(i);
  while (days.length % 7 !== 0) days.push(null);
  return days;
}

function getWeekDays(baseDate: Date) {
  const d = new Date(baseDate);
  d.setDate(d.getDate() - d.getDay());
  return Array.from({ length: 7 }, (_, i) => addDays(d, i));
}

function formatTime(time: string) {
  const [h, m] = time.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${ampm}`;
}

function timeToMinutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

// ─── Components ───────────────────────────────────────────────────────────────

function Avatar({
  name,
  size = "sm",
}: {
  name: string;
  size?: "sm" | "md" | "lg";
}) {
  const initials = name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("");
  const colors = [
    "#4f46e5",
    "#06b6d4",
    "#10b981",
    "#f59e0b",
    "#e11d48",
    "#8b5cf6",
  ];
  const idx = name.charCodeAt(0) % colors.length;
  const sz =
    size === "sm"
      ? "w-8 h-8 text-xs"
      : size === "md"
        ? "w-10 h-10 text-sm"
        : "w-12 h-12 text-base";
  return (
    <div
      className={`${sz} rounded-full flex items-center justify-center font-semibold text-white flex-shrink-0`}
      style={{ backgroundColor: colors[idx] }}
    >
      {initials}
    </div>
  );
}

function TypeBadge({ type }: { type: AppointmentType }) {
  const Icon = TYPE_ICON[type];
  const styles: Record<AppointmentType, string> = {
    video: "bg-indigo-50 text-indigo-600",
    phone: "bg-emerald-50 text-emerald-600",
    "in-person": "bg-amber-50 text-amber-600",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${styles[type]}`}
    >
      <Icon className="w-3 h-3" />
      {type === "in-person"
        ? "In Person"
        : type.charAt(0).toUpperCase() + type.slice(1)}
    </span>
  );
}

function SyncBadge({ status }: { status: SyncStatus }) {
  const map: Record<
    SyncStatus,
    { cls: string; label: string; icon: React.ReactNode }
  > = {
    connected: {
      cls: "bg-emerald-50 text-emerald-600",
      label: "Synced",
      icon: <CheckCircle2 className="w-3 h-3" />,
    },
    syncing: {
      cls: "bg-indigo-50 text-indigo-600",
      label: "Syncing…",
      icon: <Loader2 className="w-3 h-3 animate-spin" />,
    },
    disconnected: {
      cls: "bg-slate-100 text-slate-500",
      label: "Not connected",
      icon: <Unlink className="w-3 h-3" />,
    },
    error: {
      cls: "bg-red-50 text-red-500",
      label: "Sync error",
      icon: <AlertCircle className="w-3 h-3" />,
    },
  };
  const { cls, label, icon } = map[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${cls}`}
    >
      {icon}
      {label}
    </span>
  );
}

// ─── Booking Modal ─────────────────────────────────────────────────────────────

interface ModalProps {
  date: Date | null;
  editing: Appointment | null;
  onClose: () => void;
  onSave?: (appt: Appointment) => void;
  onDelete?: (id: string) => void;
  onUpdate?: (appt: Appointment) => void;
}

function BookingModal({
  date,
  editing,
  onClose,
  onSave,
  onDelete,
  onUpdate
}: ModalProps) {
  const [form, setForm] = useState({
    title: editing?.title ?? "",
    date: editing?.date ?? (date ? fmt(date) : fmt(today)),
    time: editing?.time ?? "09:00",
    duration: editing?.duration ?? 30,
    client: editing?.client ?? "",
    email: editing?.email ?? "",
    type: editing?.type ?? ("video" as AppointmentType),
    notes: editing?.notes ?? "",
    color: editing?.color ?? "#4f46e5",
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const field = (k: keyof typeof form, v: string | number) =>
    setForm((f) => ({ ...f, [k]: v }));



  const handleUpdate = async () => {
    if (!form.title || !form.client || !form.email) return;
    setSaving(true);

    // Simulate backend POST
    // await new Promise((r) => setTimeout(r, 900));
    


    const appt: Appointment = {
      id: editing?.id || "null",
      googleSynced: false,
      ...form,
      duration: Number(form.duration),
    };
    setSaving(false);
    setSaved(true);
    // await new Promise((r) => setTimeout(r, 400));
    if(onUpdate)
    onUpdate(appt);
  };


  const handleSave = async () => {
    if (!form.title || !form.client || !form.email) return;
    setSaving(true);

    // Simulate backend POST
    // await new Promise((r) => setTimeout(r, 900));
    


    const appt: Appointment = {
      id: editing?.id ?? crypto.randomUUID(),
      googleSynced: false,
      ...form,
      duration: Number(form.duration),
    };
    setSaving(false);
    setSaved(true);
    // await new Promise((r) => setTimeout(r, 400));
    if(onSave)
    onSave(appt);
  };

  const colors = [
    "#4f46e5",
    "#06b6d4",
    "#10b981",
    "#f59e0b",
    "#e11d48",
    "#8b5cf6",
    "#ec4899",
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        className="relative bg-card rounded-t-2xl sm:rounded-2xl shadow-2xl w-full sm:max-w-lg border border-border overflow-hidden"
        style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div>
            <h2
              className="text-lg font-semibold text-foreground"
              style={{ fontFamily: "'Outfit', sans-serif" }}
            >
              {editing ? "Edit Appointment" : "New Appointment"}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {editing ? "Update booking details" : "Fill in the details below"}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-4 max-h-[70vh] overflow-y-auto">
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Title
            </label>
            <input
              className="w-full mt-1.5 px-3 py-2.5 rounded-lg border border-border bg-input-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition"
              placeholder="e.g. Strategy Consultation"
              value={form.title}
              onChange={(e) => field("title", e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                Date
              </label>
              <input
                type="date"
                className="w-full mt-1.5 px-3 py-2.5 rounded-lg border border-border bg-input-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition"
                value={form.date}
                onChange={(e) => field("date", e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                Time
              </label>
              <input
                type="time"
                className="w-full mt-1.5 px-3 py-2.5 rounded-lg border border-border bg-input-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition"
                value={form.time}
                onChange={(e) => field("time", e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                Duration (min)
              </label>
              <select
                className="w-full mt-1.5 px-3 py-2.5 rounded-lg border border-border bg-input-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition"
                value={form.duration}
                onChange={(e) => field("duration", e.target.value)}
              >
                {[15, 30, 45, 60, 90, 120].map((d) => (
                  <option key={d} value={d}>
                    {d} min
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                Type
              </label>
              <select
                className="w-full mt-1.5 px-3 py-2.5 rounded-lg border border-border bg-input-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition"
                value={form.type}
                onChange={(e) =>
                  field("type", e.target.value as AppointmentType)
                }
              >
                <option value="video">Video Call</option>
                <option value="phone">Phone Call</option>
                <option value="in-person">In Person</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Client Name
            </label>
            <input
              className="w-full mt-1.5 px-3 py-2.5 rounded-lg border border-border bg-input-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition"
              placeholder="Full name"
              value={form.client}
              onChange={(e) => field("client", e.target.value)}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Client Email
            </label>
            <input
              type="email"
              className="w-full mt-1.5 px-3 py-2.5 rounded-lg border border-border bg-input-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition"
              placeholder="client@example.com"
              value={form.email}
              onChange={(e) => field("email", e.target.value)}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Color Tag
            </label>
            <div className="flex gap-2 mt-2">
              {colors.map((c) => (
                <button
                  key={c}
                  className="w-6 h-6 rounded-full border-2 transition-transform hover:scale-110"
                  style={{
                    backgroundColor: c,
                    borderColor: form.color === c ? "#0f172a" : "transparent",
                  }}
                  onClick={() => field("color", c)}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Notes
            </label>
            <textarea
              className="w-full mt-1.5 px-3 py-2.5 rounded-lg border border-border bg-input-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition resize-none"
              rows={2}
              placeholder="Optional notes…"
              value={form.notes}
              onChange={(e) => field("notes", e.target.value)}
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-border bg-muted/30">
          <div className="flex gap-2">
            {editing && onDelete && (
              <button
                onClick={() => {
                  onDelete(editing.id);
                  onClose();
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-red-500 hover:bg-red-50 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-muted-foreground hover:bg-muted transition-colors"
            >
              Cancel
            </button>
            {!editing && onSave && (<button
              onClick={handleSave}
              disabled={saving || !form.title || !form.client || !form.email}
              className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : saved ? (
                <Check className="w-4 h-4" />
              ) : null}
              {saving ? "Saving…" : saved ? "Saved!" : "Save Appointment"}
            </button>)}
            {editing && onUpdate &&(<button
              onClick={handleUpdate}
              disabled={saving || !form.title || !form.client || !form.email}
              className="flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : saved ? (
                <Check className="w-4 h-4" />
              ) : null}
              {saving ? "Saving…" : saved ? "Saved!" : "update Appointment"}
            </button>)}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Month Calendar ────────────────────────────────────────────────────────────

function MonthCalendar({
  year,
  month,
  appointments,
  onDayClick,
  onApptClick,
}: {
  year: number;
  month: number;
  appointments: Appointment[];
  onDayClick: (date: Date) => void;
  onApptClick: (a: Appointment) => void;
}) {
  const days = getCalendarDays(year, month);
  const todayStr = fmt(today);

  return (
    <div className="bg-card rounded-2xl border border-border overflow-hidden">
      {/* Day headers */}
      <div className="grid grid-cols-7 border-b border-border">
        {DAY_NAMES.map((d) => (
          <div
            key={d}
            className="py-3 text-center text-xs font-semibold text-muted-foreground uppercase tracking-wider"
          >
            {d}
          </div>
        ))}
      </div>

      {/* Day cells */}
      <div className="grid grid-cols-7">
        {days.map((day, i) => {
          if (!day) {
            return (
              <div
                key={`null-${i}`}
                className="min-h-[110px] border-r border-b border-border/50 bg-muted/20"
              />
            );
          }
          const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const dayAppts = appointments.filter((a) => a.date === dateStr);
          const isToday = dateStr === todayStr;
          const isWeekend = i % 7 === 0 || i % 7 === 6;

          return (
            <div
              key={dateStr}
              className={`min-h-[60px] sm:min-h-[100px] border-r border-b border-border/50 p-1 sm:p-2 cursor-pointer transition-colors hover:bg-secondary/30 ${isWeekend ? "bg-muted/10" : ""}`}
              onClick={() => onDayClick(new Date(year, month, day))}
            >
              <div
                className={`w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center rounded-full text-xs sm:text-sm font-medium mb-0.5 sm:mb-1 ${isToday ? "bg-primary text-primary-foreground" : "text-foreground"}`}
              >
                {day}
              </div>
              {/* Appointment dots on mobile, chips on desktop */}
              <div className="sm:hidden flex flex-wrap gap-0.5 mt-0.5">
                {dayAppts.slice(0, 3).map((a) => (
                  <span
                    key={a.id}
                    className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                    style={{ backgroundColor: a.color }}
                  />
                ))}
              </div>
              <div className="hidden sm:block space-y-0.5">
                {dayAppts.slice(0, 3).map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium text-white truncate cursor-pointer hover:opacity-90 transition-opacity"
                    style={{ backgroundColor: a.color }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onApptClick(a);
                    }}
                    title={`${a.title} — ${a.client}`}
                  >
                    <span className="truncate">{a.title}</span>
                  </div>
                ))}
                {dayAppts.length > 3 && (
                  <div className="text-xs text-muted-foreground px-1.5">
                    +{dayAppts.length - 3} more
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Week Calendar ─────────────────────────────────────────────────────────────

function WeekCalendar({
  baseDate,
  appointments,
  onSlotClick,
  onApptClick,
}: {
  baseDate: Date;
  appointments: Appointment[];
  onSlotClick: (date: Date, hour: number) => void;
  onApptClick: (a: Appointment) => void;
}) {
  const weekDays = getWeekDays(baseDate);
  const todayStr = fmt(today);

  return (
    <div className="bg-card rounded-2xl border border-border overflow-hidden">
      {/* Horizontal scroll wrapper on mobile */}
      <div className="overflow-x-auto">
        <div style={{ minWidth: "560px" }}>
          {/* Header */}
          <div className="grid grid-cols-8 border-b border-border">
            <div className="py-3" />
            {weekDays.map((d) => {
              const ds = fmt(d);
              const isT = ds === todayStr;
              return (
                <div key={ds} className="py-3 text-center">
                  <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    {DAY_NAMES[d.getDay()]}
                  </div>
                  <div
                    className={`mx-auto mt-1 w-8 h-8 flex items-center justify-center rounded-full text-sm font-semibold ${isT ? "bg-primary text-primary-foreground" : "text-foreground"}`}
                  >
                    {d.getDate()}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Time grid */}
          <div className="overflow-y-auto max-h-[520px]">
            {HOURS.map((hour) => (
              <div
                key={hour}
                className="grid grid-cols-8 border-b border-border/40 min-h-[64px]"
              >
                <div className="py-2 px-3 text-xs text-muted-foreground font-medium text-right border-r border-border/40">
                  {hour === 12
                    ? "12 PM"
                    : hour > 12
                      ? `${hour - 12} PM`
                      : `${hour} AM`}
                </div>
                {weekDays.map((d) => {
                  const ds = fmt(d);
                  const slotAppts = appointments.filter((a) => {
                    if (a.date !== ds) return false;
                    const startMin = timeToMinutes(a.time);
                    return Math.floor(startMin / 60) === hour;
                  });
                  return (
                    <div
                      key={ds}
                      className="border-r border-border/40 p-0.5 cursor-pointer hover:bg-secondary/20 transition-colors relative"
                      onClick={() => onSlotClick(d, hour)}
                    >
                      {slotAppts.map((a) => (
                        <div
                          key={a.id}
                          className="absolute inset-x-0.5 top-0.5 z-10 rounded px-1.5 py-1 text-xs font-medium text-white leading-tight cursor-pointer hover:opacity-90 shadow-sm"
                          style={{
                            backgroundColor: a.color,
                            minHeight: `${(a.duration / 60) * 64 - 4}px`,
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onApptClick(a);
                          }}
                        >
                          <div className="font-semibold truncate">
                            {a.title}
                          </div>
                          <div className="opacity-80">{formatTime(a.time)}</div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        {/* end minWidth wrapper */}
      </div>
      {/* end overflow-x-auto */}
    </div>
  );
}

// ─── Day Calendar ──────────────────────────────────────────────────────────────

function DayCalendar({
  date,
  appointments,
  onSlotClick,
  onApptClick,
}: {
  date: Date;
  appointments: Appointment[];
  onSlotClick: (hour: number) => void;
  onApptClick: (a: Appointment) => void;
}) {
  const ds = fmt(date);
  const dayAppts = appointments.filter((a) => a.date === ds);

  return (
    <div className="bg-card rounded-2xl border border-border overflow-hidden">
      <div className="px-6 py-4 border-b border-border flex items-center justify-between">
        <div>
          <h3
            className="font-semibold text-foreground"
            style={{ fontFamily: "'Outfit', sans-serif" }}
          >
            {date.toLocaleDateString("en-US", {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            {dayAppts.length} appointment{dayAppts.length !== 1 ? "s" : ""}
          </p>
        </div>
      </div>
      <div className="overflow-y-auto max-h-[540px]">
        {HOURS.map((hour) => {
          const slotAppts = dayAppts.filter(
            (a) => Math.floor(timeToMinutes(a.time) / 60) === hour,
          );
          return (
            <div
              key={hour}
              className="flex gap-4 px-4 py-2 border-b border-border/40 min-h-[64px] hover:bg-secondary/20 cursor-pointer transition-colors"
              onClick={() => onSlotClick(hour)}
            >
              <div className="text-xs text-muted-foreground font-medium w-14 flex-shrink-0 pt-1 text-right">
                {hour === 12
                  ? "12 PM"
                  : hour > 12
                    ? `${hour - 12} PM`
                    : `${hour} AM`}
              </div>
              <div className="flex-1 space-y-1">
                {slotAppts.map((a) => {
                  const Icon = TYPE_ICON[a.type];
                  return (
                    <div
                      key={a.id}
                      className="flex items-start gap-3 p-3 rounded-xl text-white cursor-pointer hover:opacity-90 transition-opacity shadow-sm"
                      style={{ backgroundColor: a.color }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onApptClick(a);
                      }}
                    >
                      <Icon className="w-4 h-4 mt-0.5 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-sm">{a.title}</div>
                        <div className="text-xs opacity-80">
                          {a.client} · {formatTime(a.time)} · {a.duration} min
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Payment Settings Card ─────────────────────────────────────────────────────

function PaymentSettingsCard({
  payments,
  onSave,
}: {
  payments: PaymentSettings | undefined;
  onSave: (payments: PaymentSettings) => void;
}) {
  const providerTypes: PaymentProviderType[] = ["2checkout"];
  const [draft, setDraft] = useState<PaymentSettings>(() =>
    normalizePayments(payments),
  );
  const [savedFlash, setSavedFlash] = useState(false);

  useEffect(() => {
    setDraft(normalizePayments(payments));
  }, [payments?.enabled, payments?.amount, payments?.currency, payments?.providers.length]);

  function normalizePayments(src?: PaymentSettings): PaymentSettings {
    return {
      enabled: src?.enabled ?? false,
      amount: src?.amount ?? 0,
      currency: src?.currency ?? "USD",
      providers: providerTypes.map(
        (t) => src?.providers?.find((p) => p.type === t) ?? emptyProvider(t),
      ),
    };
  }

  const updateDraft = (patch: Partial<PaymentSettings>) =>
    setDraft((d) => ({ ...d, ...patch }));

  const updateProvider = (
    type: PaymentProviderType,
    patch: Partial<PaymentProvider>,
  ) =>
    setDraft((d) => ({
      ...d,
      providers: d.providers.map((p) => (p.type === type ? { ...p, ...patch } : p)),
    }));

  const handleSave = () => {
    onSave(draft);
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 2000);
  };

  const credInput =
    "w-full mt-1 px-2.5 py-1.5 rounded-lg border border-border bg-input-background text-foreground text-xs focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary transition";

  return (
    <div className="bg-card rounded-2xl border border-border p-6">
      <div className="flex items-center justify-between mb-1">
        <h2
          className="text-base font-semibold text-foreground"
          style={{ fontFamily: "'Outfit', sans-serif" }}
        >
          Payments
        </h2>
        <button
          onClick={handleSave}
          disabled={!draft.enabled}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {savedFlash ? <Check className="w-3.5 h-3.5" /> : null}
          {savedFlash ? "Saved!" : "Save"}
        </button>
      </div>
      <p className="text-xs text-muted-foreground mb-4">
        When enabled, clients must pay via 2Checkout during booking. Switch off
        to let clients book without paying.
      </p>

      {/* Master switch */}
      <div className="flex items-center justify-between py-3 border border-border rounded-xl px-4 mb-4">
        <div>
          <div className="text-sm font-medium text-foreground">
            Require payment for bookings
          </div>
          <div className="text-xs text-muted-foreground">
            Switch off to let clients book without paying
          </div>
        </div>
        <button
          onClick={() => updateDraft({ enabled: !draft.enabled })}
          className={`w-10 h-5 rounded-full transition-colors cursor-pointer flex-shrink-0 ${draft.enabled ? "bg-primary" : "bg-switch-background"}`}
        >
          <div
            className={`w-4 h-4 rounded-full bg-white mt-0.5 shadow transition-transform ${draft.enabled ? "translate-x-5 ml-0.5" : "translate-x-0.5"}`}
          />
        </button>
      </div>

      {draft.enabled && (
        <>
          {/* Amount & currency */}
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                Price per appointment
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={draft.amount}
                onChange={(e) =>
                  updateDraft({ amount: Number(e.target.value) || 0 })
                }
                className={credInput}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                Currency
              </label>
              <select
                value={draft.currency}
                onChange={(e) => updateDraft({ currency: e.target.value })}
                className={credInput}
              >
                {["USD", "EUR", "GBP", "CNY", "JPY"].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Provider */}
          <div className="space-y-3">
            {draft.providers.map((p) => {
              const meta = PAYMENT_PROVIDER_META[p.type];
              return (
                <div
                  key={p.type}
                  className={`rounded-xl border transition-colors ${p.enabled ? "border-primary/30" : "border-border"} p-4`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-medium text-foreground">
                        {meta.label}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {meta.sub}
                      </div>
                    </div>
                    <button
                      onClick={() => updateProvider(p.type, { enabled: !p.enabled })}
                      className={`w-10 h-5 rounded-full transition-colors cursor-pointer flex-shrink-0 ${p.enabled ? "bg-primary" : "bg-switch-background"}`}
                    >
                      <div
                        className={`w-4 h-4 rounded-full bg-white mt-0.5 shadow transition-transform ${p.enabled ? "translate-x-5 ml-0.5" : "translate-x-0.5"}`}
                      />
                    </button>
                  </div>

                  {p.enabled && (
                    <div className="mt-3 pt-3 border-t border-border/50 space-y-2">
                      <input
                        placeholder="Merchant code"
                        value={p.merchantCode || ""}
                        onChange={(e) =>
                          updateProvider(p.type, { merchantCode: e.target.value })
                        }
                        className={credInput}
                      />
                      <input
                        type="password"
                        placeholder="Secret key"
                        value={p.secretKey || ""}
                        onChange={(e) =>
                          updateProvider(p.type, { secretKey: e.target.value })
                        }
                        className={credInput}
                      />
                      <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!!p.sandbox}
                          onChange={(e) =>
                            updateProvider(p.type, { sandbox: e.target.checked })
                          }
                        />
                        Sandbox (test mode)
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <p className="text-[11px] text-muted-foreground mt-3 leading-relaxed">
            Credentials are stored with your account settings. Point your
            2Checkout IPN webhook to{" "}
            <code className="bg-muted px-1 rounded">
              /payments/webhook/2checkout/&lt;userId&gt;
            </code>{" "}
            so bookings are marked paid automatically.
          </p>
        </>
      )}
    </div>
  );
}

// ─── Google Sync Panel ─────────────────────────────────────────────────────────

function GoogleSyncPanel({
  status,
  onSync,
  onConnect,
  onDisconnect,
}: {
  status: SyncStatus;
  onSync: () => void;
  onConnect: () => void;
  onDisconnect: () => void;
}) {
  return (
    <div className="bg-card rounded-2xl border border-border p-5">
      <div className="flex items-center gap-3 mb-4">
        {/* Google G */}
        <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-white border border-border shadow-sm flex-shrink-0">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            <path
              d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.875 2.684-6.616z"
              fill="#4285F4"
            />
            <path
              d="M9 18c2.43 0 4.467-.806 5.956-2.18L12.048 13.56C11.24 14.1 10.211 14.42 9 14.42c-2.344 0-4.328-1.584-5.036-3.711H.957v2.332C2.438 15.983 5.482 18 9 18z"
              fill="#34A853"
            />
            <path
              d="M3.964 10.71c-.18-.54-.282-1.117-.282-1.71s.102-1.17.282-1.71V4.958H.957C.347 6.173 0 7.548 0 9s.348 2.827.957 4.042l3.007-2.332z"
              fill="#FBBC05"
            />
            <path
              d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"
              fill="#EA4335"
            />
          </svg>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Google Calendar
          </h3>
          <SyncBadge status={status} />
        </div>
      </div>

      {status === "disconnected" ? (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Connect your Google Calendar to automatically sync appointments and
            receive reminders.
          </p>
          <button
            onClick={onConnect}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors"
          >
            <Link2 className="w-4 h-4" />
            Connect Google Calendar
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Last synced</span>
            <span className="text-foreground font-medium">Just now</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Account</span>
            <span className="text-foreground font-medium">
              alex@company.com
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Auto-sync</span>
            <span className="text-emerald-500 font-medium">Enabled</span>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              onClick={onSync}
              disabled={status === "syncing"}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-border text-xs font-medium text-foreground hover:bg-secondary transition-colors disabled:opacity-50"
            >
              {status === "syncing" ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <RefreshCw className="w-3 h-3" />
              )}
              {status === "syncing" ? "Syncing…" : "Sync Now"}
            </button>
            <button
              onClick={onDisconnect}
              className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-border text-xs font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive hover:border-destructive/20 transition-colors"
            >
              <Unlink className="w-3 h-3" />
              Disconnect
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Upcoming Appointments ─────────────────────────────────────────────────────

function UpcomingPanel({
  appointments,
  onApptClick,
  onNew,
}: {
  appointments: Appointment[];
  onApptClick: (a: Appointment) => void;
  onNew: () => void;
}) {
  const upcoming = [...appointments]
    .filter((a) => a.date >= fmt(today))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
    .slice(0, 8);

  return (
    <div className="bg-card rounded-2xl border border-border overflow-hidden">
      <div className="flex items-center justify-between px-5 py-4 border-b border-border">
        <h3
          className="text-sm font-semibold text-foreground"
          style={{ fontFamily: "'Outfit', sans-serif" }}
        >
          Upcoming
        </h3>
        <button
          onClick={onNew}
          className="flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary/70 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          Add
        </button>
      </div>
      <div className="divide-y divide-border/50 max-h-[480px] overflow-y-auto">
        {upcoming.length === 0 && (
          <div className="py-10 text-center text-sm text-muted-foreground">
            No upcoming appointments
          </div>
        )}
        {upcoming.map((a) => {
          const Icon = TYPE_ICON[a.type];
          const dateObj = new Date(a.date + "T00:00:00");
          const isToday = a.date === fmt(today);
          const isTomorrow = a.date === fmt(addDays(today, 1));
          const label = isToday
            ? "Today"
            : isTomorrow
              ? "Tomorrow"
              : dateObj.toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                });

          return (
            <button
              key={a.id}
              className="w-full flex items-center gap-3 px-5 py-3 hover:bg-secondary/30 transition-colors text-left"
              onClick={() => onApptClick(a)}
            >
              <div
                className="w-1 h-10 rounded-full flex-shrink-0"
                style={{ backgroundColor: a.color }}
              />
              <Avatar name={a.client} size="sm" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-foreground truncate">
                  {a.title}
                </div>
                <div className="text-xs text-muted-foreground truncate">
                  {a.client}
                </div>
              </div>
              <div className="text-right flex-shrink-0">
                <div
                  className={`text-xs font-semibold ${isToday ? "text-primary" : "text-muted-foreground"}`}
                >
                  {label}
                </div>
                <div className="text-xs text-muted-foreground flex items-center gap-1 justify-end mt-0.5">
                  <Icon className="w-3 h-3" />
                  {formatTime(a.time)}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── Stats ─────────────────────────────────────────────────────────────────────

function StatsBar({ appointments }: { appointments: Appointment[] }) {
  const thisMonth = appointments.filter((a) =>
    a.date.startsWith(fmt(today).slice(0, 7)),
  );
  const todayAppts = appointments.filter((a) => a.date === fmt(today));
  const synced = appointments.filter((a) => a.googleSynced);
  const clients = new Set(appointments.map((a) => a.email)).size;

  const stats = [
    {
      label: "Today",
      value: todayAppts.length,
      sub: "appointments",
      icon: Clock,
      color: "text-primary",
      bg: "bg-indigo-50",
    },
    {
      label: "This Month",
      value: thisMonth.length,
      sub: "bookings",
      icon: Calendar,
      color: "text-cyan-600",
      bg: "bg-cyan-50",
    },
    {
      label: "Total Clients",
      value: clients,
      sub: "unique",
      icon: Users,
      color: "text-emerald-600",
      bg: "bg-emerald-50",
    },
    {
      label: "Synced",
      value: synced.length,
      sub: "with Google",
      icon: CheckCircle2,
      color: "text-violet-600",
      bg: "bg-violet-50",
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-4 sm:mb-6">
      {stats.map((s) => {
        const Icon = s.icon;
        return (
          <div
            key={s.label}
            className="bg-card rounded-2xl border border-border p-3 sm:p-5 flex items-center gap-3 sm:gap-4"
          >
            <div
              className={`w-9 h-9 sm:w-11 sm:h-11 rounded-xl ${s.bg} flex items-center justify-center flex-shrink-0`}
            >
              <Icon className={`w-4 h-4 sm:w-5 sm:h-5 ${s.color}`} />
            </div>
            <div>
              <div
                className="text-xl sm:text-2xl font-bold text-foreground"
                style={{ fontFamily: "'Outfit', sans-serif" }}
              >
                {s.value}
              </div>
              <div className="text-xs text-muted-foreground leading-tight">
                <span className="font-medium text-foreground">{s.label}</span>
                <span className="hidden sm:inline"> {s.sub}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── Appointment Detail ────────────────────────────────────────────────────────

function ApptDetailPanel({
  appt,
  onClose,
  onEdit,
  onDelete,
  onSendReminder,
}: {
  appt: Appointment;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onSendReminder: () => void;
}) {
  const Icon = TYPE_ICON[appt.type];
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSend = async () => {
    setSending(true);
    const user = JSON.parse(localStorage.getItem("userScheduly") || "null");
    try {
      await fetch(`${import.meta.env.VITE_API_URL}/appointments/${user?.id}/${appt.id}/remind`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
    } catch (err) {
      console.error("Send reminder error:", err);
    }
    setSending(false);
    setSent(true);
    onSendReminder();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        className="relative bg-card rounded-2xl shadow-2xl w-full max-w-md border border-border overflow-hidden"
        style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
      >
        <div className="h-1.5 w-full" style={{ backgroundColor: appt.color }} />
        <div className="p-6">
          <div className="flex items-start justify-between mb-5">
            <div>
              <h2
                className="text-xl font-bold text-foreground"
                style={{ fontFamily: "'Outfit', sans-serif" }}
              >
                {appt.title}
              </h2>
              <TypeBadge type={appt.type} />
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-3 mb-6">
            <div className="flex items-center gap-3">
              <Avatar name={appt.client} size="md" />
              <div>
                <div className="text-sm font-semibold text-foreground">
                  {appt.client}
                </div>
                <div className="text-xs text-muted-foreground">
                  {appt.email}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="bg-muted/50 rounded-xl p-3">
                <div className="text-xs text-muted-foreground mb-1">Date</div>
                <div className="text-sm font-semibold text-foreground">
                  {new Date(appt.date + "T00:00:00").toLocaleDateString(
                    "en-US",
                    { month: "long", day: "numeric", year: "numeric" },
                  )}
                </div>
              </div>
              <div className="bg-muted/50 rounded-xl p-3">
                <div className="text-xs text-muted-foreground mb-1">Time</div>
                <div className="text-sm font-semibold text-foreground">
                  {formatTime(appt.time)} · {appt.duration} min
                </div>
              </div>
            </div>

            {appt.notes && (
              <div className="bg-muted/50 rounded-xl p-3">
                <div className="text-xs text-muted-foreground mb-1">Notes</div>
                <div className="text-sm text-foreground">{appt.notes}</div>
              </div>
            )}

            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                Google Calendar
              </span>
              {appt.googleSynced ? (
                <span className="flex items-center gap-1 text-xs text-emerald-500 font-medium">
                  <CheckCircle2 className="w-3 h-3" />
                  Synced
                </span>
              ) : (
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <AlertCircle className="w-3 h-3" />
                  Not synced
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleSend}
              disabled={sending || sent}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-secondary text-secondary-foreground text-xs font-semibold hover:bg-secondary/70 transition-colors disabled:opacity-60"
            >
              {sending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : sent ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Mail className="w-3.5 h-3.5" />
              )}
              {sent ? "Sent!" : "Send Reminder"}
            </button>
            <button
              onClick={onEdit}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-secondary text-secondary-foreground text-xs font-semibold hover:bg-secondary/70 transition-colors"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit
            </button>
            <button
              onClick={onDelete}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-red-500 hover:bg-red-50 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Toast ─────────────────────────────────────────────────────────────────────

interface Toast {
  id: string;
  message: string;
  type: "success" | "error" | "info";
}

function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: Toast[];
  onDismiss: (id: string) => void;
}) {
  return (
    <div className="fixed bottom-20 sm:bottom-6 right-3 sm:right-6 z-[100] flex flex-col gap-2 pointer-events-none max-w-[calc(100vw-1.5rem)] sm:max-w-xs">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg border pointer-events-auto max-w-xs animate-in slide-in-from-right-4 ${
            t.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : t.type === "error"
                ? "bg-red-50 border-red-200 text-red-800"
                : "bg-card border-border text-foreground"
          }`}
        >
          {t.type === "success" && (
            <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
          )}
          {t.type === "error" && (
            <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
          )}
          {t.type === "info" && (
            <Bell className="w-4 h-4 text-primary flex-shrink-0" />
          )}
          <span className="text-sm font-medium flex-1">{t.message}</span>
          <button
            onClick={() => onDismiss(t.id)}
            className="text-current opacity-50 hover:opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

// ─── Client Booking Page ───────────────────────────────────────────────────────

type BookingStep = "calendar" | "slots" | "form" | "payment" | "confirm";

function ClientBookingPage({
  appointments: initialAppts,
  onBook,
  userId,
}: {
  appointments: Appointment[];
  onBook: (appt: Appointment) => void;
  userId: string;
}) {
  const [step, setStep] = useState<BookingStep>("calendar");
  const [calDate, setCalDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [appointments, setAppointments] = useState<Appointment[]>(initialAppts);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [payConfig, setPayConfig] = useState<PublicPaymentConfig | null>(null);
  const [selectedProvider, setSelectedProvider] =
    useState<PaymentProviderType | null>(null);
  const [pendingPayment, setPendingPayment] = useState<{
    appointmentId: string;
    provider?: string | null;
    checkoutUrl?: string | null;
    amount: number;
    currency: string;
  } | null>(null);
  const [paymentDone, setPaymentDone] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    type: "video" as AppointmentType,
    notes: "",
  });

  const field = (k: keyof typeof form, v: string) =>
    setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    if (!userId) return;
    fetch(API(`/appointments/${userId}`))
      .then((r) => r.json())
      .then((data) => { if (!data.error) setAppointments(data); })
      .catch(() => {});
    fetch(API(`/settings/${userId}`))
      .then((r) => r.json())
      .then((data) => { if (!data.error) setSettings(data); })
      .catch(() => {});
    fetch(API(`/payments/config/${userId}`))
      .then((r) => r.json())
      .then((data) => { if (!data.error) setPayConfig(data); })
      .catch(() => {});
  }, [userId]);

  // Auto-select the first available payment provider.
  useEffect(() => {
    if (!payConfig?.enabled) return setSelectedProvider(null);
    const first = payConfig.providers[0]?.type ?? null;
    setSelectedProvider((cur) =>
      cur && payConfig.providers.some((p) => p.type === cur) ? cur : first,
    );
  }, [payConfig]);

  // Resume payment when returning from the hosted checkout page
  // (booking link gains &appt=<id> after checkout initiation).
  useEffect(() => {
    if (!userId) return;
    const params = new URLSearchParams(window.location.search);
    const apptId = params.get("appt");
    if (!apptId || !params.get("book")) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    setStep("payment");

    const poll = async () => {
      if (cancelled) return;
      try {
        const r = await fetch(API(`/payments/status/${userId}/${apptId}`));
        const d = await r.json();
        if (!d.error) {
          setPendingPayment({
            appointmentId: apptId,
            provider: d.provider,
            checkoutUrl: d.checkoutUrl,
            amount: d.amount || 0,
            currency: d.currency || "",
          });
          if (d.paymentStatus === "paid") {
            setPaymentDone(true);
            return; // stop polling; UI shows confirmation
          }
        }
      } catch {
        /* keep polling */
      }
      timer = setTimeout(poll, 3000);
    };
    timer = setTimeout(poll, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [userId]);

  const days = getCalendarDays(calDate.getFullYear(), calDate.getMonth());
  const todayStr = fmt(today);

  const getDaySettings = (dateStr: string): DayAvailability | undefined => {
    if (!settings?.availability) return undefined;
    const d = new Date(dateStr + "T00:00:00");
    return settings.availability[DAY_KEYS[d.getDay()]];
  };

  const handleDayClick = (day: number) => {
    const ds = `${calDate.getFullYear()}-${String(calDate.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (!isDayAvailable(ds, appointments, getDaySettings(ds))) return;
    setSelectedDate(ds);
    setStep("slots");
  };

  const handleSlotClick = (slot: string) => {
    setSelectedSlot(slot);
    setStep("form");
  };

  const handleSubmit = async () => {
    if (!form.name || !form.email || !selectedDate || !selectedSlot) return;
    setSubmitting(true);
    const appt: Appointment = {
      id: crypto.randomUUID(),
      title: `Meeting with ${form.name}`,
      date: selectedDate,
      time: selectedSlot,
      duration: SLOT_DURATION,
      client: form.name,
      email: form.email,
      type: form.type,
      notes: form.notes,
      googleSynced: false,
      color: "#4f46e5",
    };
    try {
      // Goes through /payments/checkout: creates the appointment and, when
      // payments are switched on in settings, initiates the charge.
      const res = await fetch(API("/payments/checkout"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: appt.title,
          date: appt.date,
          time: appt.time,
          duration: appt.duration,
          client: appt.client,
          email: appt.email,
          type: appt.type,
          notes: appt.notes,
          color: appt.color,
          provider: selectedProvider || undefined,
          userId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        console.error("Booking failed:", data);
        setSubmitting(false);
        return;
      }
      onBook(appt);

      if (!data.paymentRequired) {
        setStep("confirm");
        setSubmitting(false);
        return;
      }

      const info = {
        appointmentId: data.appointmentId as string,
        provider: data.provider as string | null,
        checkoutUrl: (data.checkoutUrl ?? null) as string | null,
        amount: Number(data.amount || 0),
        currency: String(data.currency || ""),
      };
      setPendingPayment(info);
      setStep("payment");

      if (info.checkoutUrl) {
        // Remember the appointment so we can resume polling when the
        // client returns from the hosted checkout page.
        history.replaceState(
          null,
          "",
          `${window.location.pathname}?book=true&userId=${userId}&appt=${info.appointmentId}`,
        );
        setTimeout(() => {
          window.location.href = info.checkoutUrl as string;
        }, 1500);
      }
    } catch (err) {
      console.error("Booking error:", err);
    }
    setSubmitting(false);
  };

  const daySettings = selectedDate ? getDaySettings(selectedDate) : undefined;
  const freeSlots = selectedDate
    ? getFreeSlots(selectedDate, appointments, daySettings)
    : [];
  const selectedDateObj = selectedDate
    ? new Date(selectedDate + "T00:00:00")
    : null;

  return (
    <div
      className="min-h-screen bg-background flex flex-col"
      style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
    >
      {/* Header */}
      <header className="bg-card border-b border-border px-6 py-4 flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
          <Zap className="w-4 h-4 text-primary-foreground" />
        </div>
        <span
          className="text-base font-bold text-foreground"
          style={{ fontFamily: "'Outfit', sans-serif" }}
        >
          Scheduly
        </span>
        <div className="flex-1" />
        <span className="text-xs text-muted-foreground hidden sm:block">
          Book an appointment
        </span>
      </header>

      <div className="flex-1 flex items-start justify-center px-3 sm:px-4 py-6 sm:py-10">
        <div className="w-full max-w-2xl">
          {/* Progress steps */}
          <div className="flex items-center gap-2 mb-8">
            {(
              [
                "calendar",
                "slots",
                "form",
                ...(payConfig?.enabled ? (["payment"] as BookingStep[]) : []),
              ] as BookingStep[]
            ).map((s, i) => {
              const labels: Record<string, string> = {
                calendar: "Pick a date",
                slots: "Choose a time",
                form: "Your details",
                payment: "Payment",
              };
              const order = ["calendar", "slots", "form", "payment", "confirm"];
              const stepIdx = order.indexOf(step);
              const done = stepIdx > i;
              const active = stepIdx === i;
              return (
                <div key={s} className="flex items-center gap-2 flex-1">
                  <div
                    className={`flex items-center gap-2 ${i > 0 ? "flex-1" : ""}`}
                  >
                    {i > 0 && (
                      <div
                        className={`flex-1 h-px ${done || active ? "bg-primary" : "bg-border"}`}
                      />
                    )}
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 transition-colors ${done ? "bg-primary text-primary-foreground" : active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
                    >
                      {done ? <Check className="w-3.5 h-3.5" /> : i + 1}
                    </div>
                  </div>
                    <span
                      className={`text-xs font-medium hidden sm:block flex-shrink-0 ${active ? "text-primary" : done ? "text-foreground" : "text-muted-foreground"}`}
                    >
                      {labels[s]}
                    </span>
                </div>
              );
            })}
          </div>

          {/* ── Step 1: Calendar ── */}
          {(step === "calendar" || step === "slots") && (
            <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
              {/* Calendar */}
              <div className="md:col-span-3 bg-card rounded-2xl border border-border overflow-hidden">
                {/* Month nav */}
                <div className="flex items-center justify-between px-5 py-4 border-b border-border">
                  <button
                    onClick={() =>
                      setCalDate((d) => {
                        const n = new Date(d);
                        n.setMonth(n.getMonth() - 1);
                        return n;
                      })
                    }
                    className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span
                    className="text-sm font-semibold text-foreground"
                    style={{ fontFamily: "'Outfit', sans-serif" }}
                  >
                    {MONTH_NAMES[calDate.getMonth()]} {calDate.getFullYear()}
                  </span>
                  <button
                    onClick={() =>
                      setCalDate((d) => {
                        const n = new Date(d);
                        n.setMonth(n.getMonth() + 1);
                        return n;
                      })
                    }
                    className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Day headers */}
                <div className="grid grid-cols-7 border-b border-border/50">
                  {DAY_NAMES.map((d) => (
                    <div
                      key={d}
                      className="py-2 text-center text-xs font-semibold text-muted-foreground"
                    >
                      {d}
                    </div>
                  ))}
                </div>

                {/* Day cells */}
                <div className="grid grid-cols-7 p-2 gap-1">
                  {days.map((day, i) => {
                    if (!day) return <div key={`e-${i}`} />;
                    const ds = `${calDate.getFullYear()}-${String(calDate.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                    const available = isDayAvailable(ds, appointments, getDaySettings(ds));
                    const isToday = ds === todayStr;
                    const isSelected = ds === selectedDate;

                    return (
                      <button
                        key={ds}
                        disabled={!available}
                        onClick={() => handleDayClick(day)}
                        className={`
                          aspect-square w-full flex flex-col items-center justify-center rounded-xl text-sm font-medium transition-all
                          ${isSelected ? "bg-primary text-primary-foreground shadow-md shadow-primary/20" : ""}
                          ${!isSelected && available ? "hover:bg-secondary text-foreground cursor-pointer" : ""}
                          ${!available ? "text-muted-foreground/40 cursor-not-allowed" : ""}
                          ${isToday && !isSelected ? "ring-2 ring-primary ring-offset-1 text-primary font-bold" : ""}
                        `}
                      >
                        {day}
                        {available && !isSelected && (
                          <span className="w-1 h-1 rounded-full bg-primary mt-0.5 opacity-70" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="px-4 pb-4 flex items-center gap-3 text-xs text-muted-foreground border-t border-border/50 pt-3">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-primary inline-block" />
                    Available
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-muted-foreground/30 inline-block" />
                    Unavailable
                  </span>
                </div>
              </div>

              {/* Slots panel */}
              <div className="md:col-span-2">
                {step === "slots" && selectedDate && selectedDateObj ? (
                  <div className="bg-card rounded-2xl border border-border overflow-hidden h-full">
                    <div className="px-5 py-4 border-b border-border">
                      <h3
                        className="text-sm font-semibold text-foreground"
                        style={{ fontFamily: "'Outfit', sans-serif" }}
                      >
                        {selectedDateObj.toLocaleDateString("en-US", {
                          weekday: "long",
                          month: "long",
                          day: "numeric",
                        })}
                      </h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {freeSlots.length} slot
                        {freeSlots.length !== 1 ? "s" : ""} available
                      </p>
                    </div>
                    <div className="p-3 grid grid-cols-2 gap-2">
                      {freeSlots.map((slot) => (
                        <button
                          key={slot}
                          onClick={() => handleSlotClick(slot)}
                          className="py-2.5 px-3 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-primary hover:text-primary-foreground hover:border-primary transition-all hover:shadow-sm hover:shadow-primary/20"
                        >
                          {formatTime(slot)}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="bg-card rounded-2xl border border-border h-full flex flex-col items-center justify-center p-8 text-center">
                    <Calendar className="w-10 h-10 text-muted-foreground/30 mb-3" />
                    <p className="text-sm font-medium text-muted-foreground">
                      Select an available date to see open time slots
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── Step 2: Form ── */}
          {step === "form" && selectedDateObj && selectedSlot && (
            <div className="bg-card rounded-2xl border border-border overflow-hidden max-w-lg mx-auto">
              <div className="px-6 py-5 border-b border-border">
                <div className="flex items-center gap-3 mb-1">
                  <button
                    onClick={() => setStep("slots")}
                    className="p-1 rounded-lg hover:bg-muted text-muted-foreground transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <h2
                    className="text-lg font-bold text-foreground"
                    style={{ fontFamily: "'Outfit', sans-serif" }}
                  >
                    Your details
                  </h2>
                </div>
                <div className="ml-8 flex items-center gap-2 text-xs text-muted-foreground">
                  <CalendarCheck className="w-3.5 h-3.5 text-primary" />
                  <span className="font-medium text-foreground">
                    {selectedDateObj.toLocaleDateString("en-US", {
                      weekday: "short",
                      month: "long",
                      day: "numeric",
                    })}
                  </span>
                  <span>·</span>
                  <Clock className="w-3.5 h-3.5 text-primary" />
                  <span className="font-medium text-foreground">
                    {formatTime(selectedSlot)}
                  </span>
                  <span>·</span>
                  <span>{SLOT_DURATION} min</span>
                </div>
              </div>

              <div className="px-6 py-5 space-y-4">
                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Full Name
                  </label>
                  <input
                    className="w-full mt-1.5 px-3 py-2.5 rounded-lg border border-border bg-input-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition placeholder:text-muted-foreground/60"
                    placeholder="Jane Smith"
                    value={form.name}
                    onChange={(e) => field("name", e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Email
                  </label>
                  <input
                    type="email"
                    className="w-full mt-1.5 px-3 py-2.5 rounded-lg border border-border bg-input-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition placeholder:text-muted-foreground/60"
                    placeholder="jane@example.com"
                    value={form.email}
                    onChange={(e) => field("email", e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Meeting type
                  </label>
                  <div className="grid grid-cols-3 gap-2 mt-1.5">
                    {(["video", "phone", "in-person"] as AppointmentType[]).map(
                      (t) => {
                        const Icon = TYPE_ICON[t];
                        const labels = {
                          video: "Video",
                          phone: "Phone",
                          "in-person": "In Person",
                        };
                        return (
                          <button
                            key={t}
                            onClick={() => field("type", t)}
                            className={`flex flex-col items-center gap-1 py-2.5 rounded-xl border text-xs font-medium transition-all ${form.type === t ? "border-primary bg-secondary text-primary" : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground"}`}
                          >
                            <Icon className="w-4 h-4" />
                            {labels[t]}
                          </button>
                        );
                      },
                    )}
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Notes{" "}
                    <span className="normal-case font-normal">(optional)</span>
                  </label>
                  <textarea
                    className="w-full mt-1.5 px-3 py-2.5 rounded-lg border border-border bg-input-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition resize-none placeholder:text-muted-foreground/60"
                    rows={2}
                    placeholder="Anything we should know before the meeting?"
                    value={form.notes}
                    onChange={(e) => field("notes", e.target.value)}
                  />
                </div>
              </div>

              <div className="px-6 pb-6">
                {payConfig?.enabled && payConfig.providers.length > 0 && (
                  <div className="mb-4">
                    <div className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-muted/50 text-sm">
                      <span className="text-muted-foreground">
                        Total due ·{" "}
                        {
                          PAYMENT_PROVIDER_META[
                            payConfig.providers[0].type as PaymentProviderType
                          ]?.label
                        }
                      </span>
                      <span className="font-bold text-foreground">
                        {payConfig.currency} {Number(payConfig.amount).toFixed(2)}
                      </span>
                    </div>
                  </div>
                )}
                <button
                  onClick={handleSubmit}
                  disabled={submitting || !form.name || !form.email}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm shadow-primary/20"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CalendarCheck className="w-4 h-4" />
                  )}
                  {submitting
                    ? "Booking…"
                    : payConfig?.enabled
                      ? "Continue to Payment"
                      : "Confirm Appointment"}
                </button>
                <p className="text-xs text-muted-foreground text-center mt-3">
                  A confirmation will be sent to your email address.
                </p>
              </div>
            </div>
          )}

          {/* ── Step 3: Payment (skipped when payments are switched off) ── */}
          {step === "payment" && pendingPayment && (
            <div className="bg-card rounded-2xl border border-border p-10 max-w-lg mx-auto text-center">
              {paymentDone ? (
                <>
                  <div className="w-16 h-16 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-5">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500" />
                  </div>
                  <h2
                    className="text-2xl font-bold text-foreground mb-2"
                    style={{ fontFamily: "'Outfit', sans-serif" }}
                  >
                    Payment received!
                  </h2>
                  <p className="text-muted-foreground text-sm mb-6">
                    {pendingPayment.currency}{" "}
                    {pendingPayment.amount.toFixed(2)} paid successfully.
                  </p>
                  <button
                    onClick={() => setStep("confirm")}
                    className="px-6 py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-colors"
                  >
                    View booking
                  </button>
                </>
              ) : (
                <>
                  <div className="w-16 h-16 rounded-full bg-indigo-50 flex items-center justify-center mx-auto mb-5">
                    <Loader2 className="w-7 h-7 text-primary animate-spin" />
                  </div>
                  <h2
                    className="text-xl font-bold text-foreground mb-1"
                    style={{ fontFamily: "'Outfit', sans-serif" }}
                  >
                    Complete your payment
                  </h2>
                  <p className="text-muted-foreground text-sm mb-6">
                    {pendingPayment.currency}{" "}
                    <strong className="text-foreground">
                      {pendingPayment.amount.toFixed(2)}
                    </strong>{" "}
                    · {PAYMENT_PROVIDER_META[pendingPayment.provider as PaymentProviderType]?.label ?? pendingPayment.provider}
                  </p>

                  <a
                    href={pendingPayment.checkoutUrl || "#"}
                    className="inline-flex items-center gap-2 px-6 py-2.5 mb-5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-colors"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Open secure checkout
                  </a>

                  <p className="text-xs text-muted-foreground">
                    Waiting for payment confirmation — this page updates
                    automatically.
                  </p>
                </>
              )}
            </div>
          )}

          {/* ── Step 4: Confirmation ── */}
          {step === "confirm" && selectedDateObj && selectedSlot && (
            <div className="bg-card rounded-2xl border border-border p-10 max-w-lg mx-auto text-center">
              <div className="w-16 h-16 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-5">
                <CheckCircle2 className="w-8 h-8 text-emerald-500" />
              </div>
              <h2
                className="text-2xl font-bold text-foreground mb-2"
                style={{ fontFamily: "'Outfit', sans-serif" }}
              >
                You&apos;re booked!
              </h2>
              <p className="text-muted-foreground text-sm mb-6">
                Your appointment has been confirmed. A confirmation email has
                been sent to{" "}
                <strong className="text-foreground">{form.email}</strong>.
              </p>
              <div className="bg-muted/50 rounded-xl p-5 text-left space-y-3 mb-6">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Date</span>
                  <span className="font-semibold text-foreground">
                    {selectedDateObj.toLocaleDateString("en-US", {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                    })}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Time</span>
                  <span className="font-semibold text-foreground">
                    {formatTime(selectedSlot)} · {SLOT_DURATION} min
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Format</span>
                  <TypeBadge type={form.type} />
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Name</span>
                  <span className="font-semibold text-foreground">
                    {form.name}
                  </span>
                </div>
                {payConfig?.enabled && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Payment</span>
                    {paymentDone || step === "confirm" ? (
                      <span className="flex items-center gap-1 font-semibold text-emerald-500">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Paid · {payConfig.currency}{" "}
                        {Number(payConfig.amount).toFixed(2)}
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 font-medium text-amber-500">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Pending
                      </span>
                    )}
                  </div>
                )}
              </div>
              <button
                onClick={() => {
                  setStep("calendar");
                  setSelectedDate(null);
                  setSelectedSlot(null);
                  setPendingPayment(null);
                  setPaymentDone(false);
                  history.replaceState(
                    null,
                    "",
                    `${window.location.pathname}?book=true&userId=${userId}`,
                  );
                  setForm({ name: "", email: "", type: "video", notes: "" });
                }}
                className="text-sm font-semibold text-primary hover:text-primary/70 transition-colors"
              >
                Book another appointment
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Main App ──────────────────────────────────────────────────────────────────

export default function App() {
  const [appointments, setAppointments] =
    useState<Appointment[]>(SAMPLE_APPOINTMENTS);
  const user = JSON.parse(localStorage.getItem("userScheduly") || "null");

  const isClientView =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("book") === "true";

  const clientUserId = isClientView
    ? new URLSearchParams(window.location.search).get("userId") || ""
    : "";

  useEffect(() => {
    if (isClientView) return;
    if (!user?.id) return;
    fetch(`${import.meta.env.VITE_API_URL}/appointments/${user.id}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          return console.error("Error fetching appointments:", data.error);
        }
        setAppointments(data);
      })
      .catch((err) => {
        console.error("Error fetching appointments:", err);
      });
  }, [isClientView, user?.id]);

  if (isClientView) {
    return (
      <ClientBookingPage
        appointments={appointments}
        onBook={(appt) => setAppointments((prev) => [appt, ...prev])}
        userId={clientUserId}
      />
    );
  }

  return (
    <AdminApp user={user} appointments={appointments} setAppointments={setAppointments} />
  );
}

function AdminApp({
  appointments,
  setAppointments,
  user,
}: {
  appointments: Appointment[];
  setAppointments: React.Dispatch<React.SetStateAction<Appointment[]>>;
  user: Record<string, string> | null;
}) {
  const [view, setView] = useState<View>("month");
  const [section, setSection] = useState<Section>("calendar");
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [viewingAppt, setViewingAppt] = useState<Appointment | null>(null);
  const [editingAppt, setEditingAppt] = useState<Appointment | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("connected");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [linkCopied, setLinkCopied] = useState(false);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [availDraft, setAvailDraft] = useState<Record<string, DayAvailability> | null>(null);

  const fetchSettings = useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await fetch(API(`/settings/${user.id}`));
      const data = await res.json();
      setSettings(data);
      setAvailDraft(data.availability);
    } catch (e) {
      console.error("Error fetching settings:", e);
    }
  }, [user?.id]);

  useEffect(() => { fetchSettings() }, [fetchSettings]);

  useEffect(() => {
    if (settings?.availability) setAvailDraft(settings.availability);
  }, [settings?.availability]);

  const pushToast = useCallback(
    (message: string, type: Toast["type"] = "success") => {
      const id = crypto.randomUUID();
      setToasts((t) => [...t, { id, message, type }]);
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
    },
    [],
  );

  const dismissToast = useCallback(
    (id: string) => setToasts((t) => t.filter((x) => x.id !== id)),
    [],
  );

  const saveAvailability = useCallback(async () => {
    if (!user?.id || !availDraft) return;
    try {
      const res = await fetch(API(`/settings/${user.id}`), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ availability: availDraft }),
      });
      setSettings(await res.json());
      pushToast("Availability saved", "success");
    } catch (e) {
      console.error("Error saving availability:", e);
      pushToast("Failed to save availability", "error");
    }
  }, [user?.id, availDraft, pushToast]);

  const updateSettings = useCallback(async (patch: Partial<UserSettings>) => {
    if (!user?.id) return;
    try {
      const res = await fetch(API(`/settings/${user.id}`), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      setSettings(await res.json());
    } catch (e) {
      console.error("Error updating settings:", e);
    }
  }, [user?.id]);

  const copyBookingLink = useCallback(() => {
    const url = `${window.location.origin}${window.location.pathname}?book=true&userId=${user?.id || ""}`;
    navigator.clipboard.writeText(url).then(() => {
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    });
  }, [user?.id]);

  const handleSave = useCallback(
    async (appt: Appointment) => {
      const user = JSON.parse(localStorage.getItem("userScheduly") || "null");
      try {
        // appointments.forEach((a) => {
        //   if (a.date == appt.date && a.time == a.time) {
        //     return pushToast("Appointment time not available", "error"); // Skip if the appointment already exists
        //   }
        // });

        await fetch(`${import.meta.env.VITE_API_URL}/appointments/add`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            title: appt.title,
            date: appt.date, // YYYY-MM-DD
            time: appt.time, // HH:MM
            duration: appt.duration, // minutes
            client: appt.client,
            email: appt.email,
            type: appt.type,
            googleSynced: appt.googleSynced,
            color: appt.color,
            notes: appt.notes,
            userId: user.id,
          }),
        })
          .then((res) => res.json())
          .then((data) => {
            if (data.error) {
              return pushToast(
                "Error saving appointment: " + data.error,
                "error",
              );
            }
            setAppointments(data); // Update appointments with the response from the backend
          });
        pushToast("Appointment saved successfully", "success");

      setShowModal(false);
      setEditingAppt(null);
      setViewingAppt(null);
      } catch (e) {
        console.log("Error saving appointment:", e);
        pushToast("Error saving appointment", "error");
      }
    },
    [editingAppt, pushToast],
  );

  const handleDelete = useCallback(
    async (id: string) => {
     try{
       const user = JSON.parse(localStorage.getItem("userScheduly") || "null");
      const data = await fetch(`${import.meta.env.VITE_API_URL}/appointments/${user.id}/${id}`,{
        method: "DELETE",
        headers:{
          "Content-Type":"application/json"
        }
      })
      setAppointments(await data.json())
      
     }catch(e:any){
      console.error(e.message)
     }
     
      pushToast("Appointment cancelled", "info");
      setShowModal(false)
      setViewingAppt(null)
    },
    [pushToast,showModal],
  );

  const handleUpdate = useCallback(async(appt: Appointment)=>{
    // console.log("it is runing", appt)
    try{
    const user = JSON.parse(localStorage.getItem("userScheduly") || "null");
   const prom = await fetch(`${import.meta.env.VITE_API_URL}/appointments/${user.id}/${appt.id}`,
      {
        method: "POST",
         headers:{
          "Content-Type":"application/json"
        },
        body: JSON.stringify(appt)
      }
    )
    const data = await prom.json();
    console.log(data)
      setAppointments(data.data);
      pushToast("Appointment info updated", "info");
      setShowModal(false)
      setEditingAppt(null);
      setViewingAppt(null)

  }catch(error:any){
    console.error(error.message)
  }


  },[pushToast,showModal])

  const handleConnect = useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await fetch(API("/google/auth"));
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        pushToast(data.error || "Google Calendar not configured", "error");
      }
    } catch (e) {
      console.error("Connect error:", e);
      pushToast("Failed to connect Google Calendar", "error");
    }
  }, [user?.id, pushToast]);

  const handleSync = useCallback(async () => {
    if (!user?.id) return;
    setSyncStatus("syncing");
    pushToast("Syncing with Google Calendar…", "info");
    try {
      const res = await fetch(API(`/google/${user.id}/sync`), { method: "POST" });
      const data = await res.json();
      if (data.error) {
        pushToast(data.error, "error");
        setSyncStatus("error");
      } else {
        pushToast(`Synced ${data.synced} appointments`, "success");
        setSyncStatus("connected");
        const apptRes = await fetch(API(`/appointments/${user.id}`));
        const apptData = await apptRes.json();
        if (!apptData.error) setAppointments(apptData);
      }
    } catch (e) {
      console.error("Sync error:", e);
      pushToast("Sync failed", "error");
      setSyncStatus("error");
    }
  }, [user?.id, pushToast, setAppointments]);

  const handleDisconnect = useCallback(async () => {
    if (!user?.id) return;
    try {
      await fetch(API(`/google/${user.id}/disconnect`), { method: "POST" });
      setSyncStatus("disconnected");
      pushToast("Google Calendar disconnected", "info");
    } catch (e) {
      console.error("Disconnect error:", e);
      pushToast("Failed to disconnect", "error");
    }
  }, [user?.id, pushToast]);

  useEffect(() => {
    if (!user?.id) return;
    fetch(API(`/google/${user.id}/status`))
      .then((r) => r.json())
      .then((data) => setSyncStatus(data.connected ? "connected" : "disconnected"))
      .catch(() => setSyncStatus("disconnected"));
  }, [user?.id]);

  const navigate = (dir: number) => {
    setCurrentDate((d) => {
      const nd = new Date(d);
      if (view === "month") nd.setMonth(nd.getMonth() + dir);
      else if (view === "week") nd.setDate(nd.getDate() + dir * 7);
      else nd.setDate(nd.getDate() + dir);
      return nd;
    });
  };

  const navItems: { id: Section; label: string; icon: typeof Calendar }[] = [
    { id: "dashboard", label: "Dashboard", icon: BarChart2 },
    { id: "calendar", label: "Calendar", icon: Calendar },
    { id: "appointments", label: "Appointments", icon: Clock },
    { id: "clients", label: "Clients", icon: Users },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  const filtered = appointments.filter(
    (a) =>
      !searchQuery ||
      a.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.client.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const headerLabel = () => {
    if (view === "month")
      return `${MONTH_NAMES[currentDate.getMonth()]} ${currentDate.getFullYear()}`;
    if (view === "week") {
      const wk = getWeekDays(currentDate);
      return `${wk[0].toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${wk[6].toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
    }
    return currentDate.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  const [isLogin, setIsLogin] = useState(true);
  const refNavigate = useNavigate();

  useEffect(() => {
    const user = localStorage.getItem("userScheduly");
    if (user) {
      setIsLogin(true);
    } else {
      setIsLogin(false);
    }
    if (!isLogin) {
      refNavigate("/auth");
    }
  }, [isLogin]);

  return (
    <div
      className="flex h-screen bg-background overflow-hidden"
      style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
    >
      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar — fixed drawer on mobile, static panel on desktop */}
      <aside
        className={`
          fixed md:static inset-y-0 left-0 z-40 flex-shrink-0
          bg-card border-r border-border flex flex-col
          transition-all duration-300 overflow-hidden
          ${
            sidebarOpen
              ? "w-64 translate-x-0"
              : "-translate-x-full md:translate-x-0 md:w-16"
          }
        `}
      >
        {/* Logo */}
        <div className="flex items-center gap-3 px-4 h-16 border-b border-border flex-shrink-0">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
            <Zap className="w-4 h-4 text-primary-foreground" />
          </div>
          <span
            className={`text-base font-bold text-foreground transition-opacity ${sidebarOpen ? "opacity-100" : "opacity-0 md:hidden"}`}
            style={{ fontFamily: "'Outfit', sans-serif" }}
          >
            Scheduly
          </span>
          {/* Close button on mobile */}
          <button
            className="ml-auto p-1 rounded-lg hover:bg-muted text-muted-foreground md:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 py-4 overflow-y-auto">
          <div className="space-y-0.5 px-2">
            {navItems.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => {
                  setSection(id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  section === id
                    ? "bg-secondary text-primary"
                    : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
                }`}
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span className={sidebarOpen ? "block" : "hidden md:hidden"}>
                  {label}
                </span>
              </button>
            ))}
          </div>
        </nav>

        {/* Sync Status */}
        {sidebarOpen && (
          <div className="px-3 pb-3">
            <div className="bg-muted/60 rounded-xl p-3">
              <div className="flex items-center gap-2 mb-1">
                <div
                  className={`w-2 h-2 rounded-full flex-shrink-0 ${
                    syncStatus === "connected"
                      ? "bg-emerald-400"
                      : syncStatus === "syncing"
                        ? "bg-amber-400 animate-pulse"
                        : syncStatus === "error"
                          ? "bg-red-400"
                          : "bg-slate-300"
                  }`}
                />
                <span className="text-xs font-medium text-foreground">
                  Google Cal
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {syncStatus === "connected"
                  ? "Synced"
                  : syncStatus === "syncing"
                    ? "Syncing…"
                    : syncStatus === "error"
                      ? "Error"
                      : "Disconnected"}
              </p>
            </div>
          </div>
        )}

        {/* User */}
        <div className="flex items-center gap-3 px-4 py-3 border-t border-border flex-shrink-0">
          <Avatar name={user?.username || "User"} size="sm" />
          {sidebarOpen && (
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-foreground truncate">
                {user?.username || "User"}
              </div>
              <div className="text-xs text-muted-foreground truncate">
                {user?.email || ""}
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Topbar */}
        <header className="flex items-center gap-2 sm:gap-4 px-3 sm:px-6 h-14 sm:h-16 border-b border-border bg-card flex-shrink-0">
          <button
            onClick={() => setSidebarOpen((o) => !o)}
            className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground transition-colors flex-shrink-0"
          >
            <Menu className="w-4 h-4" />
          </button>

          {/* Logo on mobile (sidebar hidden) */}
          <span
            className="text-sm font-bold text-foreground md:hidden"
            style={{ fontFamily: "'Outfit', sans-serif" }}
          >
            Scheduly
          </span>

          {/* Search — hidden on very small screens */}
          <div className="relative hidden sm:block flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border border-border bg-muted/40 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition placeholder:text-muted-foreground"
              placeholder="Search appointments…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="flex-1" />

          {/* Sync — icon only on mobile */}
          <button
            onClick={handleSync}
            disabled={syncStatus === "syncing" || syncStatus === "disconnected"}
            className="flex items-center gap-1.5 p-2 sm:px-3 sm:py-2 rounded-lg border border-border text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors disabled:opacity-40"
          >
            {syncStatus === "syncing" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span className="hidden lg:inline">Sync</span>
          </button>

          <button className="relative p-2 rounded-lg hover:bg-muted text-muted-foreground transition-colors flex-shrink-0">
            <Bell className="w-4 h-4" />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-primary" />
          </button>

          {/* Booking link — hidden on mobile */}
          <button
            onClick={copyBookingLink}
            title="Copy client booking link"
            className={`hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-all ${linkCopied ? "border-emerald-300 bg-emerald-50 text-emerald-600" : "border-border text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
          >
            {linkCopied ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Globe className="w-3.5 h-3.5" />
            )}
            <span className="hidden lg:inline">
              {linkCopied ? "Copied!" : "Booking Link"}
            </span>
          </button>

          <button
            onClick={() => {
              setEditingAppt(null);
              setSelectedDate(today);
              setShowModal(true);
            }}
            className="flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs sm:text-sm font-semibold hover:bg-primary/90 transition-colors shadow-sm shadow-primary/20 flex-shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">New</span>
          </button>
        </header>

        {/* Mobile search bar */}
        <div className="sm:hidden px-3 pt-3 pb-0">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border border-border bg-card focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition placeholder:text-muted-foreground"
              placeholder="Search appointments…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto p-3 sm:p-6 pb-20 md:pb-6">
          {/* Dashboard */}
          {section === "dashboard" && (
            <div>
              <div className="mb-4 sm:mb-6">
                <h1
                  className="text-xl sm:text-2xl font-bold text-foreground"
                  style={{ fontFamily: "'Outfit', sans-serif" }}
                >
                  Good morning, {user?.username || "there"}
                </h1>
                <p className="text-muted-foreground text-sm mt-1">
                  {today.toLocaleDateString("en-US", {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                  })}
                </p>
              </div>

              <StatsBar appointments={appointments} />

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2">
                  <UpcomingPanel
                    appointments={filtered}
                    onApptClick={setViewingAppt}
                    onNew={() => {
                      setEditingAppt(null);
                      setSelectedDate(today);
                      setShowModal(true);
                    }}
                  />
                </div>
                <div>
                  <GoogleSyncPanel
                    status={syncStatus}
                    onSync={handleSync}
                    onConnect={handleConnect}
                    onDisconnect={handleDisconnect}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Calendar */}
          {section === "calendar" && (
            <div>
              {/* Calendar nav */}
              <div className="flex flex-wrap items-center gap-2 sm:gap-0 justify-between mb-4 sm:mb-5">
                <div className="flex items-center gap-2 sm:gap-3">
                  <h1
                    className="text-base sm:text-xl font-bold text-foreground truncate max-w-[160px] sm:max-w-none"
                    style={{ fontFamily: "'Outfit', sans-serif" }}
                  >
                    {headerLabel()}
                  </h1>
                  <div className="flex items-center gap-0.5 sm:gap-1">
                    <button
                      onClick={() => navigate(-1)}
                      className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setCurrentDate(new Date())}
                      className="px-2 sm:px-3 py-1 rounded-lg text-xs font-semibold text-primary hover:bg-secondary transition-colors"
                    >
                      Today
                    </button>
                    <button
                      onClick={() => navigate(1)}
                      className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground transition-colors"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex rounded-xl border border-border overflow-hidden bg-card">
                    {(["month", "week", "day"] as View[]).map((v) => (
                      <button
                        key={v}
                        onClick={() => setView(v)}
                        className={`px-2 sm:px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => {
                      setEditingAppt(null);
                      setSelectedDate(currentDate);
                      setShowModal(true);
                    }}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" /> Book
                  </button>
                </div>
              </div>

              {view === "month" && (
                <MonthCalendar
                  year={currentDate.getFullYear()}
                  month={currentDate.getMonth()}
                  appointments={filtered}
                  onDayClick={(d) => {
                    setSelectedDate(d);
                    setEditingAppt(null);
                    setShowModal(true);
                  }}
                  onApptClick={setViewingAppt}
                />
              )}
              {view === "week" && (
                <WeekCalendar
                  baseDate={currentDate}
                  appointments={filtered}
                  onSlotClick={(d, hour) => {
                    const t = `${String(hour).padStart(2, "0")}:00`;
                    setSelectedDate(d);
                    setEditingAppt(null);
                    setShowModal(true);
                  }}
                  onApptClick={setViewingAppt}
                />
              )}
              {view === "day" && (
                <DayCalendar
                  date={currentDate}
                  appointments={filtered}
                  onSlotClick={(hour) => {
                    setSelectedDate(currentDate);
                    setEditingAppt(null);
                    setShowModal(true);
                  }}
                  onApptClick={setViewingAppt}
                />
              )}
            </div>
          )}

          {/* Appointments List */}
          {section === "appointments" && (
            <div>
              <div className="flex items-center justify-between mb-5">
                <h1
                  className="text-xl font-bold text-foreground"
                  style={{ fontFamily: "'Outfit', sans-serif" }}
                >
                  All Appointments
                </h1>
                <button
                  onClick={() => {
                    setEditingAppt(null);
                    setSelectedDate(today);
                    setShowModal(true);
                  }}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors"
                >
                  <Plus className="w-4 h-4" /> New
                </button>
              </div>

              <div className="bg-card rounded-2xl border border-border overflow-hidden">
                <div className="divide-y divide-border/50">
                  {filtered
                    .sort((a, b) =>
                      (a.date + a.time).localeCompare(b.date + b.time),
                    )
                    .map((a) => {
                      const Icon = TYPE_ICON[a.type];
                      const isPast = a.date < fmt(today);
                      return (
                        <div
                          key={a.id}
                          className={`flex items-center gap-3 sm:gap-4 px-3 sm:px-6 py-3 sm:py-4 hover:bg-secondary/20 transition-colors cursor-pointer ${isPast ? "opacity-60" : ""}`}
                          onClick={() => setViewingAppt(a)}
                        >
                          <div
                            className="w-1 h-12 rounded-full flex-shrink-0"
                            style={{ backgroundColor: a.color }}
                          />
                          <Avatar name={a.client} size="md" />
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-semibold text-foreground">
                              {a.title}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {a.client} · {a.email}
                            </div>
                          </div>
                          <div className="hidden sm:flex items-center gap-2">
                            <TypeBadge type={a.type} />
                          </div>
                          <div className="text-right flex-shrink-0">
                            <div className="text-xs font-semibold text-foreground">
                              {new Date(
                                a.date + "T00:00:00",
                              ).toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                              })}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {formatTime(a.time)} · {a.duration}m
                            </div>
                          </div>
                          <div className="flex-shrink-0">
                            {a.googleSynced ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                            ) : (
                              <AlertCircle className="w-4 h-4 text-muted-foreground/40" />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  {filtered.length === 0 && (
                    <div className="py-16 text-center text-muted-foreground text-sm">
                      No appointments found
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Clients */}
          {section === "clients" && (
            <div>
              <h1
                className="text-xl font-bold text-foreground mb-5"
                style={{ fontFamily: "'Outfit', sans-serif" }}
              >
                Clients
              </h1>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {Array.from(
                  new Map(appointments.map((a) => [a.email, a])).values(),
                ).map((a) => {
                  const clientAppts = appointments.filter(
                    (x) => x.email === a.email,
                  );
                  const last = [...clientAppts].sort((x, y) =>
                    x.date + x.time > y.date + y.time ? -1 : 1,
                  )[0];
                  return (
                    <div
                      key={a.email}
                      className="bg-card rounded-2xl border border-border p-5 hover:shadow-sm transition-shadow"
                    >
                      <div className="flex items-center gap-3 mb-4">
                        <Avatar name={a.client} size="lg" />
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-foreground text-sm">
                            {a.client}
                          </div>
                          <div className="text-xs text-muted-foreground truncate">
                            {a.email}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">
                          {clientAppts.length} session
                          {clientAppts.length !== 1 ? "s" : ""}
                        </span>
                        <TypeBadge type={last.type} />
                      </div>
                      <div className="mt-3 pt-3 border-t border-border/50 text-xs text-muted-foreground">
                        Last:{" "}
                        {new Date(last.date + "T00:00:00").toLocaleDateString(
                          "en-US",
                          { month: "short", day: "numeric", year: "numeric" },
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Settings */}
          {section === "settings" && (
            <div className="max-w-2xl">
              <h1
                className="text-xl font-bold text-foreground mb-6"
                style={{ fontFamily: "'Outfit', sans-serif" }}
              >
                Settings
              </h1>

              <div className="space-y-4">
                {/* Google Calendar */}
                <div className="bg-card rounded-2xl border border-border p-6">
                  <h2
                    className="text-base font-semibold text-foreground mb-4"
                    style={{ fontFamily: "'Outfit', sans-serif" }}
                  >
                    Integrations
                  </h2>
                  <GoogleSyncPanel
                    status={syncStatus}
                    onSync={handleSync}
                    onConnect={handleConnect}
                    onDisconnect={handleDisconnect}
                  />
                </div>

                {/* Notifications */}
                <div className="bg-card rounded-2xl border border-border p-6">
                  <h2
                    className="text-base font-semibold text-foreground mb-4"
                    style={{ fontFamily: "'Outfit', sans-serif" }}
                  >
                    Notifications
                  </h2>
                  <div className="space-y-3">
                    {[
                      { key: "emailReminders", label: "Email reminders", sub: "Send confirmation emails to clients" },
                      { key: "reminder24h", label: "24h before reminder", sub: "Remind clients 24 hours in advance" },
                      { key: "whatsappNotifications", label: "Whatsapp notifications", sub: "Send SMS for upcoming appointments" },
                    ].map((item) => {
                      const enabled = settings?.notifications?.[item.key as keyof NotificationSettings] ?? false;
                      return (
                        <div key={item.key} className="flex items-center justify-between py-2">
                          <div>
                            <div className="text-sm font-medium text-foreground">{item.label}</div>
                            <div className="text-xs text-muted-foreground">{item.sub}</div>
                          </div>
                          <button
                            onClick={() => updateSettings({ notifications: { [item.key]: !enabled } as any })}
                            className={`w-10 h-5 rounded-full transition-colors cursor-pointer ${enabled ? "bg-primary" : "bg-switch-background"}`}
                          >
                            <div className={`w-4 h-4 rounded-full bg-white mt-0.5 shadow transition-transform ${enabled ? "translate-x-5 ml-0.5" : "translate-x-0.5"}`} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Payments */}
                <PaymentSettingsCard
                  payments={settings?.payments}
                  onSave={(p) => updateSettings({ payments: p })}
                />

                {/* Availability */}
                <div className="bg-card rounded-2xl border border-border p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2
                      className="text-base font-semibold text-foreground"
                      style={{ fontFamily: "'Outfit', sans-serif" }}
                    >
                      Availability
                    </h2>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setAvailDraft(settings?.availability || null)}
                        className="px-3 py-1.5 rounded-lg border border-border text-xs font-medium text-muted-foreground hover:bg-secondary transition-colors"
                      >
                        Reset
                      </button>
                      <button
                        onClick={saveAvailability}
                        className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((day) => {
                      const fallback = { enabled: day !== "saturday" && day !== "sunday", start: "09:00", end: "17:00" };
                      const daySettings = availDraft?.[day] ?? fallback;
                      return (
                        <div key={day} className={`flex items-center justify-between ${!daySettings.enabled ? "opacity-50" : ""}`}>
                          <span className="text-sm text-foreground w-24 capitalize">{day}</span>
                          {daySettings.enabled ? (
                            <div className="flex items-center gap-1 text-xs">
                              <input
                                type="text"
                                value={daySettings.start}
                                onChange={(e) => setAvailDraft((prev) => ({ ...prev, [day]: { ...daySettings, start: e.target.value } }))}
                                className="w-20 px-1 py-0.5 rounded border border-border bg-input-background text-foreground text-xs font-medium text-center focus:outline-none focus:ring-1 focus:ring-primary/30"
                                placeholder="09:00 am"
                              />
                              <span className="text-muted-foreground">–</span>
                              <input
                                type="text"
                                value={daySettings.end}
                                onChange={(e) => setAvailDraft((prev) => ({ ...prev, [day]: { ...daySettings, end: e.target.value } }))}
                                className="w-20 px-1 py-0.5 rounded border border-border bg-input-background text-foreground text-xs font-medium text-center focus:outline-none focus:ring-1 focus:ring-primary/30"
                                placeholder="05:00 pm"
                              />
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">Unavailable</span>
                          )}
                          <button
                            onClick={() => setAvailDraft((prev) => ({ ...prev, [day]: { ...daySettings, enabled: !daySettings.enabled } }))}
                            className={`w-8 h-4 rounded-full transition-colors cursor-pointer ${daySettings.enabled ? "bg-primary" : "bg-switch-background"}`}
                          >
                            <div className={`w-3.5 h-3.5 rounded-full bg-white mt-0.25 shadow transition-transform ${daySettings.enabled ? "translate-x-4" : "translate-x-0.5"}`} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div className="border-t border-slate-100 p-4 flex items-center justify-between bg-card">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={user?.username || "User"} size="md" />
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-semibold text-foreground truncate">
                      {user?.username || "User"}
                    </span>
                    <span className="text-xs text-muted-foreground truncate">
                      {user?.email || ""}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setIsLogin(false);
                    localStorage.removeItem("userScheduly");
                  }}
                  title="Log out"
                  className="p-2 text-muted-foreground hover:text-red-500 hover:bg-red-50 rounded-lg transition-all duration-200"
                >
                  <LogOut size={18} />
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Modals */}
      {showModal && (
        <BookingModal
          date={selectedDate}
          editing={editingAppt}
          onClose={() => {
            setShowModal(false);
            setEditingAppt(null);
          }}
          onSave={handleSave}
          onDelete={handleDelete}
          onUpdate={handleUpdate}
        />
      )}

      {viewingAppt && !showModal && (
        <ApptDetailPanel
          appt={viewingAppt}
          onClose={() => setViewingAppt(null)}
          onEdit={() => {
            setEditingAppt(viewingAppt);
            setViewingAppt(null);
            setShowModal(true);
          }}
          onDelete={() => handleDelete(viewingAppt.id)}
          onSendReminder={() =>
            pushToast(`Reminder sent to ${viewingAppt.client}`, "success")
          }
        />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* Mobile bottom nav */}
      <nav className="fixed bottom-0 inset-x-0 z-20 md:hidden bg-card border-t border-border flex">
        {navItems.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setSection(id)}
            className={`flex-1 flex flex-col items-center gap-0.5 py-2.5 text-[10px] font-medium transition-colors ${
              section === id ? "text-primary" : "text-muted-foreground"
            }`}
          >
            <Icon
              className={`w-5 h-5 ${section === id ? "text-primary" : ""}`}
            />
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
