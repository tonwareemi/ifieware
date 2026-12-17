import { Phone, User, Video } from "lucide-react";
import type { AppointmentType } from "../types";

export const TYPE_ICON: Record<AppointmentType, typeof Video> = {
  video: Video,
  phone: Phone,
  "in-person": User,
};

export function TypeBadge({ type }: { type: AppointmentType }) {
  const Icon = TYPE_ICON[type];
  const styles: Record<AppointmentType, string> = {
    video: "bg-secondary text-primary",
    phone: "bg-[#edf3e4] text-[#4d6b3f]",
    "in-person": "bg-[#fbf1e3] text-[#a9743d]",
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

