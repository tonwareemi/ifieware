import { Plus } from "lucide-react";
import type { Appointment } from "../types";
import { Avatar } from "./Avatar";
import { TYPE_ICON } from "./TypeBadge";
import { addDays, fmt, formatTime, today } from "../lib/calendar";

export function UpcomingPanel({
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
          style={{ fontFamily: "'DM Sans', sans-serif" }}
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
                <div className="flex items-center gap-1.5 text-sm font-medium text-foreground truncate">
                  <span className={a.status === "cancelled" ? "line-through opacity-60" : ""}>
                    {a.title}
                  </span>
                  {a.status === "cancelled" && (
                    <span className="inline-flex items-center rounded-full bg-[#fbeee8] px-1.5 py-0.5 text-[9px] font-semibold text-[#b4553f]">
                      Cancelled
                    </span>
                  )}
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

