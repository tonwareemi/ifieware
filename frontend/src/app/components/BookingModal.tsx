import { useState } from "react";
import { Check, Loader2, Trash2, X } from "lucide-react";
import type { Appointment, AppointmentType } from "../types";
import { fmt, today } from "../lib/calendar";

export interface ModalProps {
  date: Date | null;
  editing: Appointment | null;
  onClose: () => void;
  onSave?: (appt: Appointment) => void;
  onDelete?: (id: string) => void;
  onUpdate?: (appt: Appointment) => void;
}

export function BookingModal({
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
    phone: editing?.phone ?? "",
    type: editing?.type ?? ("video" as AppointmentType),
    notes: editing?.notes ?? "",
    color: editing?.color ?? "#3f6b52",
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
    "#3f6b52",
    "#5f8070",
    "#5f7a4c",
    "#a9743d",
    "#9c5a44",
    "#75628c",
    "#8d5f74",
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        className="relative bg-card rounded-t-2xl sm:rounded-2xl shadow-2xl w-full sm:max-w-lg border border-border overflow-hidden"
        style={{ fontFamily: "'DM Sans', sans-serif" }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div>
            <h2 className="font-display text-[1.5rem] font-normal leading-tight text-foreground">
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
              Client Phone{" "}
              <span className="normal-case font-normal">(optional)</span>
            </label>
            <input
              type="tel"
              className="w-full mt-1.5 px-3 py-2.5 rounded-lg border border-border bg-input-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition"
              placeholder="+234 801 234 5678"
              value={form.phone}
              onChange={(e) => field("phone", e.target.value)}
            />
            <p className="text-[11px] text-muted-foreground mt-1.5">
              Used to send reminders and the booking code on WhatsApp.
            </p>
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
                    borderColor: form.color === c ? "#234c3b" : "transparent",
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
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-[#b4553f] hover:bg-[#fbeee8] transition-colors"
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

