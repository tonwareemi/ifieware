import { Phone, User, Video } from "lucide-react";
import type { Appointment, AppointmentType } from "../types";
import { addDays, fmt, today } from "../lib/calendar";

// ─── Sample Data ──────────────────────────────────────────────────────────────

export const SAMPLE_APPOINTMENTS: Appointment[] = [
  {
    id: "1",
    title: "Strategy Consultation",
    date: fmt(addDays(today, 1)),
    time: "09:00",
    duration: 60,
    client: "Sarah Chen",
    email: "sarah.chen@acme.com",
    type: "video",
    color: "#3f6b52",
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
  //   color: "#5f8070",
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
  //   color: "#5f7a4c",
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
  //   color: "#a9743d",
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
  //   color: "#9c5a44",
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
  //   color: "#75628c",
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
  //   color: "#3f6b52",
  // },
];

export const TYPE_ICON: Record<AppointmentType, typeof Video> = {
  video: Video,
  phone: Phone,
  "in-person": User,
};

export const MONTH_NAMES = [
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
export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const HOURS = Array.from({ length: 14 }, (_, i) => i + 7); // 7am–8pm

