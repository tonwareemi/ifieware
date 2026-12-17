import type { Appointment } from "../../types";
import { DAY_NAMES } from "../../data/sampleAppointments";
import { fmt, getCalendarDays, today } from "../../lib/calendar";

export function MonthCalendar({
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

