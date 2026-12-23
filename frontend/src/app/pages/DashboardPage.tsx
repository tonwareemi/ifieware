import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  Calendar,
  CalendarCheck,
  Clock,
  Users,
  Plus,
  Minus,
  ChevronLeft,
  ChevronRight,
  Settings,
  BarChart2,
  Bell,
  Search,
  Globe,
  X,
  Check,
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
  User,
  HelpCircle,
  CheckCheck,
  BellRing,
  Sparkles,
  Link2,
  CalendarDays,
} from "lucide-react";
import type {
  Appointment,
  AppointmentType,
  DayAvailability,
  NotificationSettings,
  Section,
  Service,
  UserSettings,
  View,
  BookingMode,
} from "../types";
import { BrandMark, Wordmark } from "../components/Brand";
import { Avatar } from "../components/Avatar";
import { TypeBadge, TYPE_ICON } from "../components/TypeBadge";
import { BookingModal } from "../components/BookingModal";
import { MonthCalendar } from "../components/calendars/MonthCalendar";
import { WeekCalendar } from "../components/calendars/WeekCalendar";
import { DayCalendar } from "../components/calendars/DayCalendar";
import { PaymentSettingsCard } from "../components/PaymentSettingsCard";
import { PayoutSettingsCard } from "../components/PayoutSettingsCard";
import { UpcomingPanel } from "../components/UpcomingPanel";
import { StatsBar } from "../components/StatsBar";
import { ApptDetailPanel } from "../components/ApptDetailPanel";
import { ToastContainer } from "../components/ToastContainer";
import { AppTour, type TourStep } from "../components/AppTour";
import LegacyRedirect from "../App";
import { API } from "../lib/api";
import { normalizeServiceList } from "../lib/utils";
import {
  DEFAULT_MIN_NOTICE_DAYS,
  normalizeMinNoticeDays,
} from "../lib/constants";
import { addDays, fmt, formatTime, getWeekDays, today } from "../lib/calendar";
import {
  HOURS,
  MONTH_NAMES,
  SAMPLE_APPOINTMENTS,
} from "../data/sampleAppointments";

type NotificationKind = "today" | "reminder" | "upcoming" | "payment";

interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  description: string;
  appointmentId?: string;
}

export default function DashboardPage() {
  const [searchParams] = useSearchParams();
  const [appointments, setAppointments] =
    useState<Appointment[]>(SAMPLE_APPOINTMENTS);
  const user = JSON.parse(localStorage.getItem("userScheduly") || "null");

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    const loadAppointments = () => {
      fetch(API(`/appointments/${user.id}`))
        .then((res) => res.json())
        .then((data) => {
          if (cancelled) return;
          if (data.error) {
            return console.error("Error fetching appointments:", data.error);
          }
          setAppointments(data);
        })
        .catch((err) => {
          if (!cancelled) {
            console.error("Error fetching appointments:", err);
          }
        });
    };
    loadAppointments();
    // Keep the vendor dashboard updated when clients book or cancel.
    const timer = setInterval(loadAppointments, 15000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [user?.id]);

  if (searchParams.get("book") === "true") {
    return <LegacyRedirect />;
  }

  return (
    <AdminApp
      user={user}
      appointments={appointments}
      setAppointments={setAppointments}
    />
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
  const { section: sectionParam } = useParams<{ section?: string }>();
  const navigate = useNavigate();
  const validSections: Section[] = [
    "overview",
    "calendar",
    "appointments",
    "clients",
    "settings",
  ];
  const section: Section = validSections.includes(sectionParam as Section)
    ? (sectionParam as Section)
    : "calendar";
  const [currentDate, setCurrentDate] = useState(new Date());
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const isMeetingMode = (settings?.bookingMode ?? "booking") === "meeting";
  const isBookingMode = (settings?.bookingMode ?? "booking") === "booking";
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [viewingAppt, setViewingAppt] = useState<Appointment | null>(null);
  const [editingAppt, setEditingAppt] = useState<Appointment | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(
    () => typeof window !== "undefined" && window.innerWidth >= 768,
  );
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [linkCopied, setLinkCopied] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(
    () => {
      if (!user?.id) return [];
      try {
        const saved = localStorage.getItem(
          `ifieware-notifications-read-${user.id}`,
        );
        const parsed = saved ? JSON.parse(saved) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    },
  );
  const [tourOpen, setTourOpen] = useState(false);
  const notificationButtonRef = useRef<HTMLButtonElement>(null);
  const notificationPanelRef = useRef<HTMLDivElement>(null);

  const [availDraft, setAvailDraft] = useState<Record<
    string,
    DayAvailability
  > | null>(null);
  const [noticeDraft, setNoticeDraft] = useState(DEFAULT_MIN_NOTICE_DAYS);
  const [serviceDraft, setServiceDraft] = useState<Service[]>([]);
  const [newService, setNewService] = useState("");
  const [newServicePrice, setNewServicePrice] = useState("");

  const fetchSettings = useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await fetch(API(`/settings/${user.id}`));
      const data = await res.json();
      setSettings(data);
      setAvailDraft(data.availability);
      setNoticeDraft(normalizeMinNoticeDays(data.minNoticeDays));
    } catch (e) {
      console.error("Error fetching settings:", e);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  useEffect(() => {
    if (settings?.availability) setAvailDraft(settings.availability);
  }, [settings?.availability]);

  useEffect(() => {
    if (settings) {
      setNoticeDraft(normalizeMinNoticeDays(settings.minNoticeDays));
    }
  }, [settings?.minNoticeDays]);

  // Keep an open appointment detail in sync with refreshed/cancelled data.
  useEffect(() => {
    setViewingAppt((prev) => {
      if (!prev) return prev;
      const fresh = appointments.find((a) => a.id === prev.id);
      return fresh && fresh !== prev ? fresh : prev;
    });
  }, [appointments]);

  useEffect(() => {
    setServiceDraft(normalizeServiceList(settings?.services));
  }, [settings?.services]);

  const savedServices = normalizeServiceList(settings?.services);
  const DEFAULT_CURRENCY = "NGN";
  const settingsCurrency = settings?.payments?.currency || DEFAULT_CURRENCY;
  const servicesChanged =
    serviceDraft.length !== savedServices.length ||
    serviceDraft.some(
      (service, index) =>
        service.id !== savedServices[index]?.id ||
        service.name !== savedServices[index]?.name ||
        Number(service.price) !== Number(savedServices[index]?.price),
    );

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
        body: JSON.stringify({
          availability: availDraft,
          minNoticeDays: normalizeMinNoticeDays(noticeDraft),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to save availability");
      }
      setSettings(await res.json());
      pushToast("Availability saved", "success");
    } catch (e) {
      console.error("Error saving availability:", e);
      pushToast("Failed to save availability", "error");
    }
  }, [user?.id, availDraft, noticeDraft, pushToast]);

  const updateSettings = useCallback(
    async (patch: Partial<UserSettings>) => {
      if (!user?.id) return null;
      try {
        const res = await fetch(API(`/settings/${user.id}`), {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        const data = await res.json();
        setSettings(data);
        return data;
      } catch (e) {
        console.error("Error updating settings:", e);
        return null;
      }
    },
    [user?.id],
  );

  const changeBookingMode = useCallback(
    async (mode: BookingMode) => {
      if (!user?.id) return;
      setSettings((prev) => (prev ? { ...prev, bookingMode: mode } : prev));
      const saved = await updateSettings({ bookingMode: mode });
      if (!saved) {
        pushToast("Failed to update booking mode", "error");
        fetchSettings();
        return;
      }
      pushToast(
        `Booking mode set to ${mode === "booking" ? "Booking" : "Meeting"}`,
        "success",
      );
    },
    [user?.id, updateSettings, pushToast, fetchSettings],
  );

  const addServiceDraft = useCallback(() => {
    const name = newService.trim();
    if (!name) return;
    if (serviceDraft.length >= 12) {
      pushToast("You can add up to 12 services", "error");
      return;
    }
    if (
      serviceDraft.some(
        (service) => service.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      pushToast("That service is already listed", "error");
      return;
    }
    const rawPrice =
      newServicePrice.trim() === "" ? 0 : Number(newServicePrice);
    if (!Number.isFinite(rawPrice) || rawPrice < 0) {
      pushToast("Enter a valid price", "error");
      return;
    }
    setServiceDraft((draft) => [
      ...draft,
      {
        id: crypto.randomUUID(),
        name: name.slice(0, 80),
        price: Math.round(rawPrice * 100) / 100,
      },
    ]);
    setNewService("");
    setNewServicePrice("");
  }, [newService, newServicePrice, serviceDraft, pushToast]);

  const updateServiceDraft = useCallback(
    (id: string, patch: Partial<Pick<Service, "name" | "price">>) => {
      setServiceDraft((draft) =>
        draft.map((service) =>
          service.id === id ? { ...service, ...patch } : service,
        ),
      );
    },
    [],
  );

  const removeServiceDraft = useCallback((id: string) => {
    setServiceDraft((draft) => draft.filter((service) => service.id !== id));
  }, []);

  const saveServices = useCallback(async () => {
    if (!servicesChanged) return;
    const names = new Set<string>();
    for (const service of serviceDraft) {
      const name = service.name.trim();
      if (!name) {
        pushToast("Each service needs a name", "error");
        return;
      }
      const key = name.toLowerCase();
      if (names.has(key)) {
        pushToast("Service names must be unique", "error");
        return;
      }
      names.add(key);
      if (!Number.isFinite(service.price) || service.price < 0) {
        pushToast(`Enter a valid price for ${name}`, "error");
        return;
      }
    }
    const cleaned = serviceDraft.map((service) => ({
      ...service,
      name: service.name.trim(),
      price: Math.round(service.price * 100) / 100,
    }));
    const saved = await updateSettings({ services: cleaned });
    pushToast(
      saved ? "Services saved" : "Failed to save services",
      saved ? "success" : "error",
    );
  }, [serviceDraft, servicesChanged, updateSettings, pushToast]);

  const copyBookingLink = useCallback(() => {
    const url = `${window.location.origin}/book/${user?.id || ""}`;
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

        await fetch(API("/appointments/add"), {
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
      try {
        const user = JSON.parse(localStorage.getItem("userScheduly") || "null");
        const data = await fetch(
          API(`/appointments/${user.id}/${id}`),
          {
            method: "DELETE",
            headers: {
              "Content-Type": "application/json",
            },
          },
        );
        setAppointments(await data.json());
      } catch (e: any) {
        console.error(e.message);
      }

      pushToast("Appointment cancelled", "info");
      setShowModal(false);
      setViewingAppt(null);
    },
    [pushToast, showModal],
  );

  const handleUpdate = useCallback(
    async (appt: Appointment) => {
      // console.log("it is running", appt)
      try {
        const user = JSON.parse(localStorage.getItem("userScheduly") || "null");
        const prom = await fetch(
          API(`/appointments/${user.id}/${appt.id}`),
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify(appt),
          },
        );
        const data = await prom.json();
        console.log(data);
        setAppointments(data.data);
        pushToast("Appointment info updated", "info");
        setShowModal(false);
        setEditingAppt(null);
        setViewingAppt(null);
      } catch (error: any) {
        console.error(error.message);
      }
    },
    [pushToast, showModal],
  );

  const shiftCalendar = (dir: number) => {
    setCurrentDate((d) => {
      const nd = new Date(d);
      if (view === "month") nd.setMonth(nd.getMonth() + dir);
      else if (view === "week") nd.setDate(nd.getDate() + dir * 7);
      else nd.setDate(nd.getDate() + dir);
      return nd;
    });
  };

  const navItems: { id: Section; label: string; icon: typeof Calendar }[] = [
    { id: "overview", label: "Dashboard", icon: BarChart2 },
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

  const notifications = useMemo<AppNotification[]>(() => {
    const items: AppNotification[] = [];
    const seen = new Set<string>();
    const todayStr = fmt(today);
    const tomorrowStr = fmt(addDays(today, 1));
    const nextWeekStr = fmt(addDays(today, 7));

    const add = (item: AppNotification) => {
      if (seen.has(item.id)) return;
      seen.add(item.id);
      items.push(item);
    };

    const scheduled = [...appointments]
      .filter((a) => a.status !== "cancelled")
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

    for (const appt of scheduled) {
      const when = `${formatTime(appt.time)} · ${appt.duration} min`;
      if (appt.date === todayStr) {
        add({
          id: `today-${appt.id}`,
          kind: "today",
          title: `Today: ${appt.title}`,
          description: `${appt.client} at ${when}`,
          appointmentId: appt.id,
        });
      } else if (appt.date === tomorrowStr) {
        add({
          id: `tomorrow-${appt.id}`,
          kind: "reminder",
          title: `Tomorrow: ${appt.title}`,
          description: `${appt.client} at ${when}`,
          appointmentId: appt.id,
        });
      } else if (appt.date > todayStr && appt.date <= nextWeekStr) {
        add({
          id: `upcoming-${appt.id}`,
          kind: "upcoming",
          title: `Upcoming: ${appt.title}`,
          description: `${appt.client} · ${new Date(
            appt.date + "T00:00:00",
          ).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          })} at ${when}`,
          appointmentId: appt.id,
        });
      }

      if (
        appt.payment?.status === "paid" &&
        !appt.payment.codeRedeemedAt &&
        appt.date <= todayStr
      ) {
        add({
          id: `verify-${appt.id}`,
          kind: "payment",
          title: "Verify client code",
          description: `Confirm ${appt.client}'s code to release your payout for ${appt.title}.`,
          appointmentId: appt.id,
        });
      }
    }

    return items.slice(0, 10);
  }, [appointments]);

  const unreadCount = notifications.filter(
    (item) => !readNotificationIds.includes(item.id),
  ).length;

  const markNotificationsRead = useCallback(
    (ids: string[]) => {
      setReadNotificationIds((prev) => {
        const next = Array.from(new Set([...prev, ...ids])).slice(-200);
        if (user?.id) {
          try {
            localStorage.setItem(
              `ifieware-notifications-read-${user.id}`,
              JSON.stringify(next),
            );
          } catch {
            /* storage unavailable */
          }
        }
        return next;
      });
    },
    [user?.id],
  );

  const openNotification = useCallback(
    (notification: AppNotification) => {
      markNotificationsRead([notification.id]);
      setNotificationsOpen(false);
      if (!notification.appointmentId) return;
      const appt = appointments.find(
        (item) => item.id === notification.appointmentId,
      );
      if (appt) setViewingAppt(appt);
    },
    [appointments, markNotificationsRead],
  );

  const toggleNotificationSetting = useCallback(
    async (
      key: keyof NotificationSettings,
      label: string,
      enabled: boolean,
    ) => {
      const saved = await updateSettings({
        notifications: { [key]: !enabled } as NotificationSettings,
      });
      pushToast(
        saved
          ? `${label} ${enabled ? "disabled" : "enabled"}`
          : `Could not update ${label.toLowerCase()}`,
        saved ? "success" : "error",
      );
    },
    [updateSettings, pushToast],
  );

  useEffect(() => {
    if (!notificationsOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (notificationPanelRef.current?.contains(target)) return;
      if (notificationButtonRef.current?.contains(target)) return;
      setNotificationsOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setNotificationsOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [notificationsOpen]);

  const tourStorageKey = `ifieware-tour-seen-${user?.id || "guest"}`;

  useEffect(() => {
    if (!user?.id) return;
    try {
      if (localStorage.getItem(tourStorageKey)) return;
    } catch {
      return;
    }
    const timer = window.setTimeout(() => setTourOpen(true), 650);
    return () => window.clearTimeout(timer);
  }, [tourStorageKey, user?.id]);

  const closeTour = useCallback(() => {
    setTourOpen(false);
    try {
      localStorage.setItem(tourStorageKey, "1");
    } catch {
      /* storage unavailable */
    }
  }, [tourStorageKey]);

  const tourSteps = useMemo<TourStep[]>(
    () => [
      {
        title: "Welcome to ifieware",
        description:
          "Your bookings, availability, clients and payments live in one calm workspace. Here's a quick look around.",
        icon: <Sparkles className="h-5 w-5" />,
      },
      {
        title: "Your dashboard",
        description:
          "The Dashboard gives you a snapshot of key stats and your upcoming appointments at a glance.",
        icon: <BarChart2 className="h-5 w-5" />,
        target: "overview",
      },
      {
        title: "Plan on your calendar",
        description:
          "Use the Calendar to see bookings by month, week or day. Click any day or time slot to create an appointment.",
        icon: <Calendar className="h-5 w-5" />,
        target: "calendar",
      },
      {
        title: "Track appointments",
        description:
          "All Appointments lists every booking. Open one to edit it, send a reminder or verify a client's code to release your payout.",
        icon: <CalendarCheck className="h-5 w-5" />,
        target: "appointments",
      },
      {
        title: "Know your clients",
        description:
          "Clients collects everyone who has booked with you, along with their sessions and contact details.",
        icon: <Users className="h-5 w-5" />,
        target: "clients",
      },
      {
        title: "Share your booking link",
        description:
          "Copy your Booking Link and share it with clients. They pick a free time, choose services and pay on your page.",
        icon: <Link2 className="h-5 w-5" />,
        target: "booking-link",
      },
      {
        title: "Stay on top of notifications",
        description:
          "The bell shows alerts for today's and upcoming appointments. Manage email, reminder and WhatsApp notifications in Settings.",
        icon: <BellRing className="h-5 w-5" />,
        target: "notifications",
      },
      {
        title: "Make it yours",
        description:
          "Choose your booking mode, services, working hours, payments, payout details and notifications in Settings.",
        icon: <Settings className="h-5 w-5" />,
        target: "settings",
      },
      {
        title: "You're all set",
        description:
          "Start by sharing your booking link or adding an appointment. You can reopen this tour anytime from the help button.",
        icon: <Sparkles className="h-5 w-5" />,
      },
    ],
    [],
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

  useEffect(() => {
    if (!localStorage.getItem("userScheduly")) {
      navigate("/auth");
    }
  }, [navigate]);

  return (
    <div
      className="flex h-screen app-canvas overflow-hidden"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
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
          bg-sidebar border-r border-border flex flex-col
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
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center p-1.5 text-primary-foreground flex-shrink-0">
            <BrandMark className="h-full w-full" />
          </div>
          <Wordmark
            className={`text-base text-foreground transition-opacity ${sidebarOpen ? "opacity-100" : "opacity-0 md:hidden"}`}
          />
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
              <Link
                key={id}
                to={`/dashboard/${id}`}
                data-tour={id}
                onClick={() => setSidebarOpen(false)}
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
              </Link>
            ))}
            <div className="pt-2 mt-2 border-t border-border/60">
              <button
                type="button"
                data-tour="help"
                onClick={() => setTourOpen(true)}
                title="Take a tour"
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-muted-foreground hover:bg-secondary/50 hover:text-foreground transition-colors"
              >
                <HelpCircle className="w-4 h-4 flex-shrink-0" />
                <span className={sidebarOpen ? "block" : "hidden md:hidden"}>
                  Take a tour
                </span>
              </button>
            </div>
          </div>
        </nav>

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
          <Wordmark className="text-sm text-foreground md:hidden" />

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

          <button
            ref={notificationButtonRef}
            type="button"
            onClick={() => setNotificationsOpen((open) => !open)}
            aria-label={
              unreadCount > 0
                ? `Notifications (${unreadCount} unread)`
                : "Notifications"
            }
            aria-expanded={notificationsOpen}
            aria-haspopup="dialog"
            data-tour="notifications"
            className="relative p-2 rounded-lg hover:bg-muted text-muted-foreground transition-colors flex-shrink-0"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-primary text-primary-foreground text-[9px] font-bold flex items-center justify-center">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTourOpen(true)}
            title="Take a tour"
            aria-label="Take a tour"
            data-tour="help"
            className="p-2 rounded-lg hover:bg-muted text-muted-foreground transition-colors flex-shrink-0"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          {/* Booking link */}
          <button
            onClick={copyBookingLink}
            data-tour="booking-link"
            title="Copy client booking link"
            aria-label={
              linkCopied ? "Booking link copied" : "Copy client booking link"
            }
            className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg border text-xs font-semibold transition-all flex-shrink-0 ${linkCopied ? "border-[#cfdcc0] bg-[#edf3e4] text-[#4d6b3f]" : "border-border text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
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

        {/* Content */}
        <div className="flex-1 overflow-auto p-3 sm:p-6 pb-20 md:pb-6">
          {/* Dashboard */}
          {section === "overview" && (
            <div>
              <div className="mb-4 sm:mb-6">
                <h1 className="font-display text-[1.9rem] sm:text-[2.35rem] font-normal leading-tight tracking-[-0.01em] text-foreground">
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
          )}

          {/* Calendar */}
          {section === "calendar" && (
            <div>
              {/* Calendar nav */}
              <div className="flex flex-wrap items-center gap-2 sm:gap-0 justify-between mb-4 sm:mb-5">
                <div className="flex items-center gap-2 sm:gap-3">
                  <h1 className="font-display text-xl sm:text-[1.65rem] font-normal tracking-[-0.01em] text-foreground truncate max-w-[160px] sm:max-w-none">
                    {headerLabel()}
                  </h1>
                  <div className="flex items-center gap-0.5 sm:gap-1">
                    <button
                      onClick={() => shiftCalendar(-1)}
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
                      onClick={() => shiftCalendar(1)}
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
                <h1 className="font-display text-[1.9rem] font-normal tracking-[-0.01em] text-foreground">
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
                            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                              <span className={a.status === "cancelled" ? "line-through opacity-60" : ""}>
                                {a.title}
                              </span>
                              {a.status === "cancelled" && (
                                <span className="inline-flex items-center rounded-full bg-[#fbeee8] px-2 py-0.5 text-[10px] font-semibold text-[#b4553f]">
                                  Cancelled
                                </span>
                              )}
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
              <h1 className="font-display text-[1.9rem] font-normal tracking-[-0.01em] text-foreground mb-5">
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
              <h1 className="font-display text-[1.9rem] font-normal tracking-[-0.01em] text-foreground mb-6">
                Settings
              </h1>

              <div className="space-y-4">
                {/* Booking page */}
                <div className="bg-card rounded-2xl border border-border p-6">
                  <div className="mb-4">
                    <h2 className="font-display text-[1.35rem] font-normal text-foreground">
                      Booking page
                    </h2>
                    <p className="text-xs text-muted-foreground mt-1">
                      Choose what clients book when they use your link.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => changeBookingMode("meeting")}
                      aria-pressed={isMeetingMode}
                      className={`text-left p-4 rounded-xl border transition-all ${
                        isMeetingMode
                          ? "border-primary bg-secondary/60"
                          : "border-border hover:border-primary/40 hover:bg-secondary/20"
                      }`}
                    >
                      <span
                        className={`flex items-center gap-2 text-sm font-semibold ${isMeetingMode ? "text-primary" : "text-foreground"}`}
                      >
                        <CalendarCheck className="w-4 h-4" />
                        Meeting
                        {isMeetingMode && (
                          <Check className="w-3.5 h-3.5 ml-auto" />
                        )}
                      </span>
                      <span className="block text-xs text-muted-foreground mt-1.5 leading-5">
                        A standard meeting. No extra questions.
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => changeBookingMode("booking")}
                      aria-pressed={isBookingMode}
                      className={`text-left p-4 rounded-xl border transition-all ${
                        isBookingMode
                          ? "border-primary bg-secondary/60"
                          : "border-border hover:border-primary/40 hover:bg-secondary/20"
                      }`}
                    >
                      <span
                        className={`flex items-center gap-2 text-sm font-semibold ${isBookingMode ? "text-primary" : "text-foreground"}`}
                      >
                        <Edit3 className="w-4 h-4" />
                        Booking
                        {isBookingMode && (
                          <Check className="w-3.5 h-3.5 ml-auto" />
                        )}
                      </span>
                      <span className="block text-xs text-muted-foreground mt-1.5 leading-5">
                        Clients choose from the services you list.
                      </span>
                    </button>
                  </div>
                  <div>
                    {(settings?.bookingMode ?? "booking") === "booking" && (
                      <div className="mt-5 pt-5 border-t border-border">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="text-sm font-semibold text-foreground">
                              Available services
                            </h3>
                            <p className="text-xs text-muted-foreground mt-1">
                              Clients choose from this list when they book.
                            </p>
                          </div>
                          <button
                            onClick={saveServices}
                            disabled={!servicesChanged}
                            className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex-shrink-0"
                          >
                            Save list
                          </button>
                        </div>

                        <div className="mt-4 space-y-2">
                          {serviceDraft.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-xs text-muted-foreground">
                              No services yet. Add your first service below.
                            </div>
                          ) : (
                            serviceDraft.map((service) => (
                              <div
                                key={service.id}
                                className="flex flex-col sm:flex-row sm:items-center gap-2 px-3.5 py-2.5 rounded-xl bg-secondary/40 border border-border/60"
                              >
                                <input
                                  value={service.name}
                                  onChange={(e) =>
                                    updateServiceDraft(service.id, {
                                      name: e.target.value,
                                    })
                                  }
                                  maxLength={80}
                                  aria-label={`Service name`}
                                  className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-input-background border border-transparent text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary focus:bg-card transition"
                                />
                                <div className="flex items-center gap-2 flex-shrink-0">
                                  <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-input-background">
                                    <span className="text-[11px] font-semibold text-muted-foreground">
                                      {settingsCurrency}
                                    </span>
                                    <input
                                      type="number"
                                      min={0}
                                      step="0.01"
                                      value={
                                        Number.isFinite(service.price)
                                          ? service.price
                                          : 0
                                      }
                                      onChange={(e) =>
                                        updateServiceDraft(service.id, {
                                          price:
                                            e.target.value.trim() === ""
                                              ? 0
                                              : Math.max(
                                                  0,
                                                  Number(e.target.value) || 0,
                                                ),
                                        })
                                      }
                                      aria-label={`Price for ${service.name}`}
                                      className="w-20 bg-transparent text-sm font-semibold text-foreground focus:outline-none"
                                    />
                                  </div>
                                  <button
                                    onClick={() =>
                                      removeServiceDraft(service.id)
                                    }
                                    aria-label={`Remove ${service.name}`}
                                    className="p-1.5 rounded-lg text-muted-foreground hover:text-[#b4553f] hover:bg-[#fbeee8] transition-colors"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2 mt-3">
                          <input
                            value={newService}
                            onChange={(e) => setNewService(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                addServiceDraft();
                              }
                            }}
                            maxLength={80}
                            placeholder="e.g. Portrait session"
                            className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-border bg-input-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition placeholder:text-muted-foreground/60"
                          />
                          <div className="flex gap-2">
                            <div className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-border bg-input-background flex-shrink-0">
                              <span className="text-[11px] font-semibold text-muted-foreground">
                                {settingsCurrency}
                              </span>
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={newServicePrice}
                                onChange={(e) =>
                                  setNewServicePrice(e.target.value)
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    addServiceDraft();
                                  }
                                }}
                                placeholder="0.00"
                                aria-label="New service price"
                                className="w-20 bg-transparent text-sm font-semibold text-foreground placeholder:font-normal placeholder:text-muted-foreground/60 focus:outline-none"
                              />
                            </div>
                            <button
                              onClick={addServiceDraft}
                              disabled={
                                !newService.trim() || serviceDraft.length >= 12
                              }
                              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex-shrink-0"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Add
                            </button>
                          </div>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-2">
                          Up to 12 services, each with a price. Clients add
                          services to a cart and pay the total.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Notifications */}
                <div className="bg-card rounded-2xl border border-border p-6">
                  <h2 className="font-display text-[1.35rem] font-normal text-foreground mb-4">
                    Notifications
                  </h2>
                  <div className="space-y-3">
                    {[
                      {
                        key: "emailReminders",
                        label: "Email reminders",
                        sub: "Send confirmation emails to clients",
                      },
                      {
                        key: "reminder24h",
                        label: "Appointment reminders",
                        sub: "Remind clients 24 hours and 1 hour before",
                      },
                      {
                        key: "whatsappNotifications",
                        label: "WhatsApp notifications",
                        sub: "Send WhatsApp messages for upcoming appointments",
                      },
                    ].map((item) => {
                      const enabled =
                        settings?.notifications?.[
                          item.key as keyof NotificationSettings
                        ] ?? false;
                      return (
                        <div
                          key={item.key}
                          className="flex items-center justify-between py-2"
                        >
                          <div>
                            <div className="text-sm font-medium text-foreground">
                              {item.label}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {item.sub}
                            </div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            aria-label={`${item.label} ${enabled ? "on" : "off"}`}
                            onClick={() =>
                              toggleNotificationSetting(
                                item.key as keyof NotificationSettings,
                                item.label,
                                enabled,
                              )
                            }
                            className={`w-10 h-5 rounded-full transition-colors cursor-pointer ${enabled ? "bg-primary" : "bg-switch-background"}`}
                          >
                            <div
                              className={`w-4 h-4 rounded-full bg-white mt-0.5 shadow transition-transform ${enabled ? "translate-x-5 ml-0.5" : "translate-x-0.5"}`}
                            />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Payments */}
                <PaymentSettingsCard
                  userId={user?.id || ""}
                  payments={settings?.payments}
                  bookingMode={settings?.bookingMode ?? "booking"}
                  onSave={async (p) => {
                    const saved = await updateSettings({ payments: p });
                    if (!saved) throw new Error("Failed to save payment settings");
                  }}
                />

                {/* Payout bank account */}
                <PayoutSettingsCard
                  userId={user?.id || ""}
                  payout={settings?.payout}
                  onSaved={(payout) =>
                    setSettings((prev) =>
                      prev ? { ...prev, payout } : prev,
                    )
                  }
                />

                {/* Availability */}
                <div className="bg-card rounded-2xl border border-border p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="font-display text-[1.35rem] font-normal text-foreground">
                      Availability
                    </h2>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          setAvailDraft(settings?.availability || null);
                          setNoticeDraft(
                            normalizeMinNoticeDays(settings?.minNoticeDays),
                          );
                        }}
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
                  <div className="mb-4 rounded-xl border border-border bg-secondary/30 p-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium text-foreground">
                          Days ahead required
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5 leading-5">
                          Clients must book at least this many days in advance
                          so you can plan ahead. Default is 2 days; set 0 to
                          allow same-day bookings.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <input
                          type="number"
                          min={0}
                          max={365}
                          step={1}
                          value={noticeDraft}
                          onChange={(e) =>
                            setNoticeDraft(
                              normalizeMinNoticeDays(e.target.value, 0),
                            )
                          }
                          aria-label="Minimum days ahead required for bookings"
                          className="w-20 px-2 py-1.5 rounded-lg border border-border bg-input-background text-foreground text-sm font-semibold text-center focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition"
                        />
                        <span className="text-xs text-muted-foreground">
                          day{noticeDraft === 1 ? "" : "s"}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {[
                      "monday",
                      "tuesday",
                      "wednesday",
                      "thursday",
                      "friday",
                      "saturday",
                      "sunday",
                    ].map((day) => {
                      const fallback = {
                        enabled: day !== "saturday" && day !== "sunday",
                        start: "09:00",
                        end: "17:00",
                      };
                      const daySettings = availDraft?.[day] ?? fallback;
                      return (
                        <div
                          key={day}
                          className={`flex items-center justify-between ${!daySettings.enabled ? "opacity-50" : ""}`}
                        >
                          <span className="text-sm text-foreground w-24 capitalize">
                            {day}
                          </span>
                          {daySettings.enabled ? (
                            <div className="flex items-center gap-1 text-xs">
                              <input
                                type="text"
                                value={daySettings.start}
                                onChange={(e) =>
                                  setAvailDraft((prev) => ({
                                    ...prev,
                                    [day]: {
                                      ...daySettings,
                                      start: e.target.value,
                                    },
                                  }))
                                }
                                className="w-20 px-1 py-0.5 rounded border border-border bg-input-background text-foreground text-xs font-medium text-center focus:outline-none focus:ring-1 focus:ring-primary/30"
                                placeholder="09:00 am"
                              />
                              <span className="text-muted-foreground">–</span>
                              <input
                                type="text"
                                value={daySettings.end}
                                onChange={(e) =>
                                  setAvailDraft((prev) => ({
                                    ...prev,
                                    [day]: {
                                      ...daySettings,
                                      end: e.target.value,
                                    },
                                  }))
                                }
                                className="w-20 px-1 py-0.5 rounded border border-border bg-input-background text-foreground text-xs font-medium text-center focus:outline-none focus:ring-1 focus:ring-primary/30"
                                placeholder="05:00 pm"
                              />
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              Unavailable
                            </span>
                          )}
                          <button
                            onClick={() =>
                              setAvailDraft((prev) => ({
                                ...prev,
                                [day]: {
                                  ...daySettings,
                                  enabled: !daySettings.enabled,
                                },
                              }))
                            }
                            className={`w-8 h-4 rounded-full transition-colors cursor-pointer ${daySettings.enabled ? "bg-primary" : "bg-switch-background"}`}
                          >
                            <div
                              className={`w-3.5 h-3.5 rounded-full bg-white mt-0.25 shadow transition-transform ${daySettings.enabled ? "translate-x-4" : "translate-x-0.5"}`}
                            />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div className="border-t border-border p-4 flex items-center justify-between bg-card">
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
                    localStorage.removeItem("userScheduly");
                    navigate("/auth");
                  }}
                  title="Log out"
                  className="p-2 text-muted-foreground hover:text-[#b4553f] hover:bg-[#fbeee8] rounded-lg transition-all duration-200"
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
          onUpdated={(updated) => {
            setViewingAppt(updated);
            setAppointments((prev) =>
              prev.map((a) => (a.id === updated.id ? updated : a)),
            );
          }}
        />
      )}

      {notificationsOpen && (
        <div
          ref={notificationPanelRef}
          role="dialog"
          aria-label="Notifications"
          className="fixed top-[60px] sm:top-[68px] right-3 sm:right-6 z-50 w-[min(360px,calc(100vw-1.5rem))] bg-card rounded-2xl border border-border shadow-2xl overflow-hidden"
          style={{ fontFamily: "'DM Sans', sans-serif" }}
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border">
            <div className="flex items-center gap-2">
              <BellRing className="w-4 h-4 text-primary" />
              <span className="text-sm font-semibold text-foreground">
                Notifications
              </span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold text-primary">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  markNotificationsRead(notifications.map((item) => item.id))
                }
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground transition-colors"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-[min(420px,60vh)] overflow-y-auto divide-y divide-border/60">
            {notifications.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <Bell className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
                <div className="text-sm font-medium text-foreground">
                  You're all caught up
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  New booking alerts and reminders will appear here.
                </div>
              </div>
            ) : (
              notifications.map((notification) => {
                const unread = !readNotificationIds.includes(notification.id);
                const Icon =
                  notification.kind === "today"
                    ? CalendarCheck
                    : notification.kind === "payment"
                      ? CheckCircle2
                      : notification.kind === "reminder"
                        ? BellRing
                        : CalendarDays;
                const tone =
                  notification.kind === "today"
                    ? "bg-[#edf3e4] text-[#4d6b3f]"
                    : notification.kind === "payment"
                      ? "bg-[#f7ecdc] text-[#a9743d]"
                      : "bg-secondary text-primary";
                return (
                  <button
                    key={notification.id}
                    type="button"
                    onClick={() => openNotification(notification)}
                    className={`w-full text-left flex items-start gap-3 px-4 py-3 transition-colors hover:bg-secondary/30 ${
                      unread ? "bg-secondary/20" : ""
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg ${tone}`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="flex-1 min-w-0 block">
                      <span className="flex items-start justify-between gap-2">
                        <span
                          className={`block text-xs ${
                            unread
                              ? "font-semibold text-foreground"
                              : "font-medium text-foreground/80"
                          }`}
                        >
                          {notification.title}
                        </span>
                        {unread && (
                          <span className="mt-1 h-2 w-2 rounded-full bg-primary flex-shrink-0" />
                        )}
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-5 text-muted-foreground">
                        {notification.description}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {tourOpen && <AppTour steps={tourSteps} onClose={closeTour} />}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* Mobile bottom nav */}
      <nav className="fixed bottom-0 inset-x-0 z-20 md:hidden bg-card border-t border-border flex">
        {navItems.map(({ id, label, icon: Icon }) => (
          <Link
            key={id}
            to={`/dashboard/${id}`}
            data-tour={id}
            className={`flex-1 flex flex-col items-center gap-0.5 py-2.5 text-[10px] font-medium transition-colors ${
              section === id ? "text-primary" : "text-muted-foreground"
            }`}
          >
            <Icon
              className={`w-5 h-5 ${section === id ? "text-primary" : ""}`}
            />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
