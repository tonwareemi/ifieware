import { Calendar, Clock, Users } from "lucide-react";
import type { Appointment } from "../types";
import { fmt, today } from "../lib/calendar";

export function StatsBar({ appointments }: { appointments: Appointment[] }) {
  const thisMonth = appointments.filter((a) =>
    a.date.startsWith(fmt(today).slice(0, 7)),
  );
  const todayAppts = appointments.filter((a) => a.date === fmt(today));
  const clients = new Set(appointments.map((a) => a.email)).size;

  const stats = [
    {
      label: "Today",
      value: todayAppts.length,
      sub: "appointments",
      icon: Clock,
      color: "text-primary",
      bg: "bg-secondary",
    },
    {
      label: "This Month",
      value: thisMonth.length,
      sub: "bookings",
      icon: Calendar,
      color: "text-[#5f8070]",
      bg: "bg-[#eaf0e8]",
    },
    {
      label: "Total Clients",
      value: clients,
      sub: "unique",
      icon: Users,
      color: "text-[#4d6b3f]",
      bg: "bg-[#edf3e4]",
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-4 sm:mb-6">
      {stats.map((s) => {
        const Icon = s.icon;
        return (
          <div
            key={s.label}
            className="bg-card rounded-2xl border border-border p-3 sm:p-5 flex items-center gap-3 sm:gap-4 shadow-[0_14px_34px_-30px_rgba(35,76,59,0.45)] transition-shadow hover:shadow-[0_18px_40px_-28px_rgba(35,76,59,0.35)]"
          >
            <div
              className={`w-9 h-9 sm:w-11 sm:h-11 rounded-xl ${s.bg} flex items-center justify-center flex-shrink-0`}
            >
              <Icon className={`w-4 h-4 sm:w-5 sm:h-5 ${s.color}`} />
            </div>
            <div>
              <div className="font-display text-2xl sm:text-[1.8rem] font-normal leading-none text-foreground">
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

