import type { Appointment } from "../../types";
import { DAY_NAMES, HOURS } from "../../data/sampleAppointments";
import { fmt, formatTime, getWeekDays, timeToMinutes, today } from "../../lib/calendar";

export function WeekCalendar({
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

