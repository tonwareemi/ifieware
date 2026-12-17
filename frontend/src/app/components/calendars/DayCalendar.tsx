import type { Appointment } from "../../types";
import { HOURS } from "../../data/sampleAppointments";
import { TYPE_ICON } from "../TypeBadge";
import { fmt, formatTime, timeToMinutes } from "../../lib/calendar";

export function DayCalendar({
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
            style={{ fontFamily: "'DM Sans', sans-serif" }}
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

