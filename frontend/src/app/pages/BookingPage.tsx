import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertCircle,
  CalendarCheck,
  CheckCircle2,
  ExternalLink,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Check,
  Plus,
  Clock,
  Calendar,
  Minus,
  Copy,
  UserRound,
} from "lucide-react";
import type { User as FirebaseUser } from "firebase/auth";
import { DAY_NAMES, MONTH_NAMES } from "../data/sampleAppointments";
import type {
  Appointment,
  AppointmentType,
  BookedService,
  BookingMode,
  DayAvailability,
  PublicPaymentConfig,
  PaymentBreakdown,
  PaymentProviderType,
  UserSettings,
} from "../types";
import { BrandMark, Wordmark } from "../components/Brand";
import { TypeBadge, TYPE_ICON } from "../components/TypeBadge";
import { PAYMENT_PROVIDER_META, normalizeMinNoticeDays } from "../lib/constants";
import { API } from "../lib/api";
import { formatMoney, normalizeServiceList } from "../lib/utils";
import { calculateFeeBreakdown, calculatePlatformNet } from "../lib/fees";
import auth from "../../firebase";
import {
  clientFetch,
  isGoogleUser,
  subscribeToAuth,
  syncClientWithBackend,
} from "../lib/clientAuth";
import { GoogleSignInButton } from "../components/GoogleSignInButton";
import {
  DAY_KEYS,
  SLOT_DURATION,
  fmt,
  formatTime,
  getCalendarDays,
  getFreeSlots,
  isDayAvailable,
  today,
} from "../lib/calendar";

type BookingStep = "calendar" | "slots" | "form" | "payment" | "confirm";

export default function BookingPage() {
  const DEFAULT_CURRENCY = "NGN";
  const { userId: routeUserId } = useParams<{ userId?: string }>();
  const userId = routeUserId || "";
  const [step, setStep] = useState<BookingStep>("calendar");
  const [calDate, setCalDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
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
    breakdown?: PaymentBreakdown;
    services?: BookedService[];
  } | null>(null);
  const [paymentDone, setPaymentDone] = useState(false);
  const [clientCode, setClientCode] = useState("");
  const [codeCopied, setCodeCopied] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [clientUser, setClientUser] = useState<FirebaseUser | null>(
    auth.currentUser,
  );
  const [bookingError, setBookingError] = useState("");
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    type: "video" as AppointmentType,
    notes: "",
    service: "",
  });
  const [cart, setCart] = useState<Record<string, number>>({});

  const bookingMode: BookingMode = settings?.bookingMode ?? "booking";
  const minNoticeDays = normalizeMinNoticeDays(settings?.minNoticeDays);
  const requiresService = bookingMode === "booking";
  const serviceOptions = normalizeServiceList(settings?.services);
  const usesServiceMenu = requiresService && serviceOptions.length > 0;
  const currency =
    payConfig?.currency || settings?.payments?.currency || DEFAULT_CURRENCY;
  const cartLines = serviceOptions
    .map((service) => ({
      ...service,
      quantity: cart[service.id] ?? 0,
    }))
    .filter((service) => service.quantity > 0);
  const cartCount = cartLines.reduce(
    (sum, service) => sum + service.quantity,
    0,
  );
  const cartTotal =
    Math.round(
      cartLines.reduce(
        (sum, service) => sum + service.price * service.quantity,
        0,
      ) * 100,
    ) / 100;
  const confirmedServices: BookedService[] =
    cartLines.length > 0 ? cartLines : (pendingPayment?.services ?? []);
  const confirmedCount = confirmedServices.reduce(
    (sum, service) => sum + service.quantity,
    0,
  );
  const confirmedTotal =
    cartLines.length > 0 ? cartTotal : (pendingPayment?.amount ?? 0);
  const serviceIsValid =
    !requiresService ||
    (usesServiceMenu ? cartLines.length > 0 : form.service.trim().length > 0);
  const paymentAmount = usesServiceMenu
    ? cartTotal
    : Number(payConfig?.amount || 0);
  const willRequirePayment = !!payConfig?.enabled && paymentAmount > 0;
  const paymentBreakdown = calculateFeeBreakdown(paymentAmount);

  const field = (k: keyof typeof form, v: string) =>
    setForm((f) => ({ ...f, [k]: v }));

  const setServiceQuantity = (id: string, quantity: number) => {
    setCart((current) => {
      const next = { ...current };
      const safe = Math.max(0, Math.min(99, Math.floor(quantity)));
      if (safe === 0) delete next[id];
      else next[id] = safe;
      return next;
    });
  };

  useEffect(() => {
    const unsubscribe = subscribeToAuth((firebaseUser) => {
      setClientUser(firebaseUser);
      setAuthReady(true);
      if (isGoogleUser(firebaseUser) && firebaseUser) {
        setForm((current) => ({
          ...current,
          name: current.name || firebaseUser.displayName || "",
          email: current.email || firebaseUser.email || "",
          phone: current.phone || firebaseUser.phoneNumber || "",
        }));
        syncClientWithBackend()
          .then((client) => {
            if (client?.phone) {
              setForm((current) => ({
                ...current,
                phone: current.phone || client.phone,
              }));
            }
          })
          .catch((err) =>
            console.warn("Client sync failed:", err.message),
          );
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!userId) return;
    fetch(API(`/appointments/${userId}`))
      .then((r) => r.json())
      .then((data) => {
        if (!data.error) {
          setAppointments(
            Array.isArray(data)
              ? data.filter((appt: Appointment) => appt.status !== "cancelled")
              : [],
          );
        }
      })
      .catch(() => {});
    fetch(API(`/settings/${userId}`))
      .then((r) => r.json())
      .then((data) => {
        if (!data.error) setSettings(data);
      })
      .catch(() => {});
    fetch(API(`/payments/config/${userId}`))
      .then((r) => r.json())
      .then((data) => {
        if (!data.error) setPayConfig(data);
      })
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
    if (!userId || !authReady || !isGoogleUser(clientUser)) return;
    const searchParams = new URLSearchParams(window.location.search);
    const apptId = searchParams.get("appt");
    if (!apptId) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    setStep("payment");

    const poll = async () => {
      if (cancelled) return;
      try {
        const r = await clientFetch(`/payments/status/${userId}/${apptId}`);
        const d = await r.json();
        if (!d.error) {
          setPendingPayment({
            appointmentId: apptId,
            provider: d.provider,
            checkoutUrl: d.checkoutUrl,
            amount: d.amount || 0,
            currency: d.currency || "",
            breakdown: d.breakdown,
            services: Array.isArray(d.services) ? d.services : [],
          });
          if (d.date && d.time) {
            setSelectedDate(d.date);
            setSelectedSlot(d.time);
          }
          if (d.client) {
            setForm((current) => ({
              ...current,
              name: d.client || "",
              email: d.email || "",
              type: (d.type as AppointmentType) || "video",
              notes: d.notes || "",
              service: d.services?.length ? "" : d.title || "",
            }));
          }
          if (Array.isArray(d.services) && d.services.length > 0) {
            setCart(
              Object.fromEntries(
                d.services.map((service: BookedService) => [
                  String(service.id),
                  Math.max(1, Number(service.quantity) || 1),
                ]),
              ),
            );
          }
          if (d.status === "cancelled") {
            setAppointments((prev) => prev.filter((a) => a.id !== apptId));
            setBookingError(
              "This appointment was cancelled and is no longer active. Please choose another time.",
            );
            return;
          }
          if (d.paymentStatus === "paid") {
            setPaymentDone(true);
            if (d.code) setClientCode(d.code);
            setBookingError("");
            return; // stop polling; UI shows confirmation
          }
          if (
            d.paymentStatus === "refunded" ||
            d.paymentStatus === "refund_pending"
          ) {
            setAppointments((prev) => prev.filter((a) => a.id !== apptId));
            setBookingError(
              "This payment was refunded, so the appointment is no longer active. Please choose another time.",
            );
            return;
          }
          if (
            d.paymentStatus === "failed" ||
            d.paymentStatus === "cancelled"
          ) {
            setAppointments((prev) => prev.filter((a) => a.id !== apptId));
            setBookingError(
              "Payment was not completed. The appointment was cancelled and the time slot was released. Please choose another time and try again.",
            );
            return;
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
  }, [userId, authReady, clientUser]);

  const days = getCalendarDays(calDate.getFullYear(), calDate.getMonth());
  const todayStr = fmt(today);

  const getDaySettings = (dateStr: string): DayAvailability | undefined => {
    if (!settings?.availability) return undefined;
    const d = new Date(dateStr + "T00:00:00");
    return settings.availability[DAY_KEYS[d.getDay()]];
  };

  const handleDayClick = (day: number) => {
    const ds = `${calDate.getFullYear()}-${String(calDate.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (!isDayAvailable(ds, appointments, getDaySettings(ds), minNoticeDays))
      return;
    setSelectedDate(ds);
    setStep("slots");
  };

  const handleSlotClick = (slot: string) => {
    setSelectedSlot(slot);
    setStep("form");
  };

  const handleSubmit = async () => {
    const service = form.service.trim();
    if (
      !form.name ||
      !form.email ||
      !serviceIsValid ||
      !selectedDate ||
      !selectedSlot
    )
      return;
    setSubmitting(true);
    setBookingError("");
    setClientCode("");
    setCodeCopied(false);
    const bookedServices: BookedService[] = cartLines.map(
      ({ id, name, price, quantity }) => ({ id, name, price, quantity }),
    );
    const title =
      bookedServices.length > 0
        ? bookedServices.length === 1
          ? bookedServices[0].quantity > 1
            ? `${bookedServices[0].name} ×${bookedServices[0].quantity}`
            : bookedServices[0].name
          : `${bookedServices[0].name} + ${bookedServices.length - 1} more`
        : requiresService
          ? service
          : `Meeting with ${form.name}`;
    const appt: Appointment = {
      id: crypto.randomUUID(),
      title,
      date: selectedDate,
      time: selectedSlot,
      duration: SLOT_DURATION,
      client: form.name,
      email: form.email,
      type: form.type,
      notes: form.notes,
      color: "#3f6b52",
      services: bookedServices,
    };
    try {
      // Goes through /payments/checkout: creates the appointment and, when
      // payments are switched on in settings, initiates the charge.
      const res = await clientFetch("/payments/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: appt.title,
          date: appt.date,
          time: appt.time,
          duration: appt.duration,
          phone: form.phone.trim() || undefined,
          type: appt.type,
          notes: appt.notes,
          color: appt.color,
          items: bookedServices.length ? bookedServices : undefined,
          provider: selectedProvider || undefined,
          userId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        console.error("Booking failed:", data);
        setBookingError(
          data.message ||
            "That time is no longer available. Please choose another slot.",
        );
        setSubmitting(false);
        return;
      }
      setAppointments((prev) => [appt, ...prev]);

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
        breakdown: data.breakdown as PaymentBreakdown | undefined,
      };
      setPendingPayment(info);
      setStep("payment");

      if (info.checkoutUrl) {
        // Remember the appointment so we can resume polling when the
        // client returns from the hosted checkout page.
        history.replaceState(
          null,
          "",
          `/book/${userId}?appt=${info.appointmentId}`,
        );
        setTimeout(() => {
          window.location.href = info.checkoutUrl as string;
        }, 1500);
      }
    } catch (err) {
      console.error("Booking error:", err);
      setBookingError("Something went wrong. Please try again.");
    }
    setSubmitting(false);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen app-canvas flex items-center justify-center">
        <Loader2 className="w-6 h-6 text-primary animate-spin" />
      </div>
    );
  }

  if (!isGoogleUser(clientUser)) {
    return (
      <div
        className="min-h-screen app-canvas flex flex-col"
        style={{ fontFamily: "'DM Sans', sans-serif" }}
      >
        <header className="bg-card border-b border-border px-6 py-4 flex items-center gap-3">
          <Link to="/" className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center p-1.5 text-primary-foreground">
              <BrandMark className="h-full w-full" />
            </div>
            <Wordmark className="text-base text-foreground" />
          </Link>
          <div className="flex-1" />
          <Link
            to="/account"
            className="text-xs font-semibold text-primary hover:text-primary/70 transition-colors"
          >
            My appointments
          </Link>
        </header>
        <div className="flex-1 flex items-center justify-center px-4 py-10">
          <div className="bg-card rounded-2xl border border-border p-8 max-w-md w-full text-center shadow-sm">
            <div className="w-14 h-14 rounded-full bg-secondary flex items-center justify-center mx-auto mb-5">
              <UserRound className="w-6 h-6 text-primary" />
            </div>
            <h1 className="font-display text-[1.8rem] font-normal leading-tight text-foreground">
              Sign in to book
            </h1>
            <p className="text-sm text-muted-foreground mt-2 mb-6 leading-6">
              Use your Google account to pay for your appointment, receive your
              verification code, and manage or cancel your bookings later.
            </p>
            <GoogleSignInButton />
            <p className="text-[11px] text-muted-foreground mt-4 leading-5">
              Your saved codes and appointments will appear in your account.
            </p>
          </div>
        </div>
        <footer className="pb-6 text-center text-[11px] text-muted-foreground">
          <span className="font-semibold text-foreground/70">ifieware</span> · A
          calmer way to schedule
        </footer>
      </div>
    );
  }

  const copyClientCode = async () => {
    if (!clientCode) return;
    try {
      await navigator.clipboard.writeText(clientCode);
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  };

  const resetBookingFlow = () => {
    setStep("calendar");
    setSelectedDate(null);
    setSelectedSlot(null);
    setPendingPayment(null);
    setPaymentDone(false);
    setClientCode("");
    setCodeCopied(false);
    setBookingError("");
    setCart({});
    history.replaceState(null, "", `/book/${userId}`);
    setForm({
      name: clientUser?.displayName || "",
      email: clientUser?.email || "",
      phone: clientUser?.phoneNumber || "",
      type: "video",
      notes: "",
      service: "",
    });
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
      className="min-h-screen app-canvas flex flex-col"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      {/* Header */}
      <header className="bg-card border-b border-border px-6 py-4 flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center p-1.5 text-primary-foreground">
          <BrandMark className="h-full w-full" />
        </div>
        <Wordmark className="text-base text-foreground" />
        <div className="flex-1" />
        <span className="text-xs text-muted-foreground hidden sm:block">
          Book an appointment
        </span>
        <Link
          to="/account"
          className="text-xs font-semibold text-primary hover:text-primary/70 transition-colors"
        >
          My appointments
        </Link>
      </header>

      <div className="flex-1 flex items-start justify-center px-3 sm:px-4 py-6 sm:py-10">
        <div className="w-full max-w-2xl">
          {step !== "payment" && step !== "confirm" && (
            <div className="mb-8 max-w-md">
              <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
                Book a time
              </p>
              <h1 className="mt-3 font-display text-[2.35rem] leading-[1.05] tracking-[-0.01em] text-foreground">
                Find a time that works.
              </h1>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                Pick a day, choose a slot, and you’re moments away from a
                confirmed appointment.
              </p>
            </div>
          )}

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
                  <span className="font-display text-lg text-foreground">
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
                    const available = isDayAvailable(
                      ds,
                      appointments,
                      getDaySettings(ds),
                      minNoticeDays,
                    );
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

                <div className="px-4 pb-4 flex flex-wrap items-center gap-3 text-xs text-muted-foreground border-t border-border/50 pt-3">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-primary inline-block" />
                    Available
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-muted-foreground/30 inline-block" />
                    Unavailable
                  </span>
                  {minNoticeDays > 0 && (
                    <span className="ml-auto text-[11px]">
                      Book at least {minNoticeDays} day
                      {minNoticeDays === 1 ? "" : "s"} ahead
                    </span>
                  )}
                </div>
              </div>

              {/* Slots panel */}
              <div className="md:col-span-2">
                {step === "slots" && selectedDate && selectedDateObj ? (
                  <div className="bg-card rounded-2xl border border-border overflow-hidden h-full">
                    <div className="px-5 py-4 border-b border-border">
                      <h3 className="font-display text-[1.3rem] font-normal leading-tight text-foreground">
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
                  <h2 className="font-display text-[1.45rem] font-normal text-foreground">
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
                    readOnly
                    className="w-full mt-1.5 px-3 py-2.5 rounded-lg border border-border bg-input-background text-foreground text-sm focus:outline-none transition placeholder:text-muted-foreground/60 opacity-80"
                    placeholder="Jane Smith"
                    value={form.name}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Email
                  </label>
                  <input
                    type="email"
                    readOnly
                    className="w-full mt-1.5 px-3 py-2.5 rounded-lg border border-border bg-input-background text-foreground text-sm focus:outline-none transition placeholder:text-muted-foreground/60 opacity-80"
                    placeholder="jane@example.com"
                    value={form.email}
                  />
                  <p className="text-[11px] text-muted-foreground mt-1.5">
                    Your booking is linked to your Google account. Your code
                    will be sent to this email.
                  </p>
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Phone{" "}
                    <span className="normal-case font-normal">(optional)</span>
                  </label>
                  <input
                    type="tel"
                    className="w-full mt-1.5 px-3 py-2.5 rounded-lg border border-border bg-input-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition placeholder:text-muted-foreground/60"
                    placeholder="+234 801 234 5678"
                    value={form.phone}
                    onChange={(e) => field("phone", e.target.value)}
                  />
                  <p className="text-[11px] text-muted-foreground mt-1.5">
                    Add a phone number to also receive your code and reminders
                    on WhatsApp.
                  </p>
                </div>
                {requiresService && (
                  <div>
                    <div className="flex items-baseline justify-between gap-3">
                      <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                        {usesServiceMenu
                          ? "Choose services"
                          : "What are you booking?"}
                      </label>
                      {usesServiceMenu && cartCount > 0 && (
                        <span className="text-[11px] font-medium text-primary">
                          {cartCount} in cart
                        </span>
                      )}
                    </div>
                    {usesServiceMenu ? (
                      <>
                        <div className="mt-1.5 space-y-2">
                          {serviceOptions.map((service) => {
                            const quantity = cart[service.id] ?? 0;
                            return (
                              <div
                                key={service.id}
                                className={`rounded-xl border p-3 transition-all ${
                                  quantity > 0
                                    ? "border-primary bg-secondary/40"
                                    : "border-border"
                                }`}
                              >
                                <div className="flex items-center gap-3">
                                  <div className="min-w-0 flex-1">
                                    <p className="text-sm font-semibold text-foreground break-words">
                                      {service.name}
                                    </p>
                                    <p
                                      className={`mt-0.5 text-xs ${quantity > 0 ? "text-primary" : "text-muted-foreground"}`}
                                    >
                                      {formatMoney(service.price, currency)}
                                    </p>
                                  </div>
                                  {quantity === 0 ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setServiceQuantity(service.id, 1)
                                      }
                                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border text-xs font-semibold text-foreground hover:border-primary hover:text-primary transition-colors flex-shrink-0"
                                    >
                                      <Plus className="w-3 h-3" />
                                      Add
                                    </button>
                                  ) : (
                                    <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-1 flex-shrink-0">
                                      <button
                                        type="button"
                                        aria-label={`Remove one ${service.name}`}
                                        onClick={() =>
                                          setServiceQuantity(
                                            service.id,
                                            quantity - 1,
                                          )
                                        }
                                        className="w-6 h-6 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                                      >
                                        <Minus className="w-3 h-3" />
                                      </button>
                                      <span className="w-6 text-center text-xs font-semibold text-foreground">
                                        {quantity}
                                      </span>
                                      <button
                                        type="button"
                                        aria-label={`Add one ${service.name}`}
                                        onClick={() =>
                                          setServiceQuantity(
                                            service.id,
                                            quantity + 1,
                                          )
                                        }
                                        className="w-6 h-6 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                                      >
                                        <Plus className="w-3 h-3" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {cartLines.length > 0 ? (
                          <div className="mt-3 rounded-xl border border-border bg-muted/40 p-3.5">
                            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                              <span>Your cart</span>
                              <span>
                                {cartCount} {cartCount === 1 ? "item" : "items"}
                              </span>
                            </div>
                            <div className="mt-2 space-y-1.5">
                              {cartLines.map((line) => (
                                <div
                                  key={line.id}
                                  className="flex items-baseline justify-between gap-3 text-xs"
                                >
                                  <span className="text-foreground">
                                    {line.name}{" "}
                                    <span className="text-muted-foreground">
                                      × {line.quantity}
                                    </span>
                                  </span>
                                  <span className="font-medium text-foreground">
                                    {formatMoney(
                                      line.price * line.quantity,
                                      currency,
                                    )}
                                  </span>
                                </div>
                              ))}
                            </div>
                            <div className="mt-2.5 pt-2.5 border-t border-border flex items-center justify-between text-sm font-semibold">
                              <span className="text-foreground">Total</span>
                              <span className="text-foreground">
                                {formatMoney(cartTotal, currency)}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <p className="text-[11px] text-muted-foreground mt-2">
                            Add one or more services to continue.
                          </p>
                        )}
                      </>
                    ) : (
                      <input
                        className="w-full mt-1.5 px-3 py-2.5 rounded-lg border border-border bg-input-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition placeholder:text-muted-foreground/60"
                        placeholder="e.g. Portrait session, consultation, coaching"
                        value={form.service}
                        onChange={(e) => field("service", e.target.value)}
                      />
                    )}
                    <p className="text-[11px] text-muted-foreground mt-1.5">
                      {usesServiceMenu
                        ? "Add services to your cart. You can book more than one."
                        : "No services are listed yet — tell us what you need."}
                    </p>
                  </div>
                )}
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
                {willRequirePayment && payConfig && !payConfig.platformConfigured && (
                  <div className="mb-4 flex items-start gap-2 rounded-xl border border-[#e8c9bd] bg-[#fbeee8] px-3 py-2.5 text-xs leading-5 text-[#8d3f2c]">
                    <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>
                      Payments are not available right now. Please contact the
                      vendor or try again later.
                    </span>
                  </div>
                )}
                {willRequirePayment && payConfig && (
                  <div className="mb-4 rounded-xl border border-border bg-secondary/30 p-3.5">
                    <div className="flex items-center justify-between gap-3 text-xs font-semibold text-foreground mb-2">
                      <span>Payment breakdown</span>
                      <span className="text-primary">
                        {
                          PAYMENT_PROVIDER_META[
                            (payConfig.providers[0]?.type ||
                              "paystack") as PaymentProviderType
                          ]?.label
                        }
                      </span>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">
                          Booking amount
                        </span>
                        <span className="text-foreground">
                          {formatMoney(paymentBreakdown.baseAmount, currency)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">
                          Paystack transaction fee
                        </span>
                        <span className="text-foreground">
                          {formatMoney(paymentBreakdown.paystackFee, currency)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">
                          Paystack transfer fee
                        </span>
                        <span className="text-foreground">
                          {formatMoney(paymentBreakdown.transferFee, currency)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">
                          Platform net after Paystack fees
                        </span>
                        <span className="text-foreground">
                          {formatMoney(
                            calculatePlatformNet(paymentBreakdown),
                            currency,
                          )}
                        </span>
                      </div>
                      <div className="flex justify-between pt-2 mt-1 border-t border-border text-sm font-bold">
                        <span className="text-foreground">Total due now</span>
                        <span className="text-foreground">
                          {formatMoney(
                            paymentBreakdown.clientTotal,
                            currency,
                          )}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-2 leading-5">
                      You receive a 6-digit code after payment. Give it to the
                      vendor at your appointment; the vendor receives{" "}
                      {formatMoney(paymentBreakdown.vendorPayout, currency)}{" "}
                      after the 1.5% platform fee is deducted, once they verify it.
                    </p>
                  </div>
                )}
                {bookingError && (
                  <div className="mb-4 flex items-start gap-2 rounded-xl border border-[#e8c9bd] bg-[#fbeee8] px-3 py-2.5 text-xs leading-5 text-[#8d3f2c]">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>{bookingError}</span>
                  </div>
                )}
                <button
                  onClick={handleSubmit}
                  disabled={
                    submitting ||
                    !form.name ||
                    !form.email ||
                    !serviceIsValid ||
                    (willRequirePayment &&
                      payConfig?.platformConfigured === false)
                  }
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm shadow-primary/20"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CalendarCheck className="w-4 h-4" />
                  )}
                  {submitting
                    ? "Booking…"
                    : willRequirePayment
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
                  <div className="w-16 h-16 rounded-full bg-[#edf3e4] flex items-center justify-center mx-auto mb-5">
                    <CheckCircle2 className="w-8 h-8 text-[#5f8060]" />
                  </div>
                  <h2 className="font-display text-[1.9rem] font-normal leading-tight text-foreground mb-2">
                    Payment received!
                  </h2>
                  <p className="text-muted-foreground text-sm mb-5">
                    {formatMoney(
                      pendingPayment.amount,
                      pendingPayment.currency || currency,
                    )}{" "}
                    paid successfully.
                  </p>
                  {clientCode && (
                    <div className="mb-5 rounded-2xl border border-primary/30 bg-secondary/40 p-4">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Your client verification code
                      </div>
                      <div className="mt-1.5 font-display text-[2rem] tracking-[0.28em] text-foreground">
                        {clientCode}
                      </div>
                      <button
                        type="button"
                        onClick={copyClientCode}
                        className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-primary/70 transition-colors"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        {codeCopied ? "Copied!" : "Copy code"}
                      </button>
                      <p className="text-[11px] text-muted-foreground mt-2 leading-5">
                        Give this code to the vendor at your appointment. It is
                        also saved in your account.
                      </p>
                    </div>
                  )}
                  <button
                    onClick={() => setStep("confirm")}
                    className="px-6 py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-colors"
                  >
                    View booking
                  </button>
                </>
              ) : (
                <>
                  <div
                    className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-5 ${
                      bookingError
                        ? "bg-[#fbeee8]"
                        : "bg-secondary"
                    }`}
                  >
                    {bookingError ? (
                      <AlertCircle className="w-7 h-7 text-[#b4553f]" />
                    ) : (
                      <Loader2 className="w-7 h-7 text-primary animate-spin" />
                    )}
                  </div>
                  <h2 className="font-display text-[1.65rem] font-normal leading-tight text-foreground mb-1">
                    {bookingError
                      ? "Payment not completed"
                      : "Complete your payment"}
                  </h2>
                  {!bookingError && (() => {
                    const payBreakdown =
                      pendingPayment.breakdown || paymentBreakdown;
                    return (
                      <div className="mb-6 mt-4 rounded-xl border border-border bg-muted/40 p-4 text-left text-xs">
                        <div className="flex justify-between mb-1.5">
                          <span className="text-muted-foreground">
                            Booking amount
                          </span>
                          <span className="text-foreground">
                            {formatMoney(payBreakdown.baseAmount, currency)}
                          </span>
                        </div>
                        <div className="flex justify-between mb-1.5">
                          <span className="text-muted-foreground">
                            Paystack fees
                          </span>
                          <span className="text-foreground">
                            {formatMoney(
                              payBreakdown.paystackFee +
                                payBreakdown.transferFee,
                              currency,
                            )}
                          </span>
                        </div>
                        <div className="flex justify-between mb-1.5">
                          <span className="text-muted-foreground">
                            Platform net after Paystack fees
                          </span>
                          <span className="text-foreground">
                            {formatMoney(
                              calculatePlatformNet(payBreakdown),
                              currency,
                            )}
                          </span>
                        </div>
                        <div className="flex justify-between pt-2 mt-2 border-t border-border text-sm font-bold">
                          <span className="text-foreground">Total</span>
                          <span className="text-foreground">
                            {formatMoney(
                              payBreakdown.clientTotal ||
                                pendingPayment.amount,
                              pendingPayment.currency || currency,
                            )}
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                  {bookingError ? (
                    <>
                      <div className="mt-4 mb-5 flex items-start gap-2 rounded-xl border border-[#e8c9bd] bg-[#fbeee8] px-3 py-2.5 text-left text-xs leading-5 text-[#8d3f2c]">
                        <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                        <span>{bookingError}</span>
                      </div>
                      <button
                        type="button"
                        onClick={resetBookingFlow}
                        className="px-6 py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-colors"
                      >
                        Choose another time
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="text-muted-foreground text-sm mb-4 mt-4">
                        Pay with{" "}
                        {PAYMENT_PROVIDER_META[
                          pendingPayment.provider as PaymentProviderType
                        ]?.label ?? pendingPayment.provider}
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
                </>
              )}
            </div>
          )}

          {/* ── Step 4: Confirmation ── */}
          {step === "confirm" && selectedDateObj && selectedSlot && (
            <div className="bg-card rounded-2xl border border-border p-10 max-w-lg mx-auto text-center">
              <div className="w-16 h-16 rounded-full bg-[#edf3e4] flex items-center justify-center mx-auto mb-5">
                <CheckCircle2 className="w-8 h-8 text-[#5f8060]" />
              </div>
              <h2 className="font-display text-[1.9rem] font-normal leading-tight text-foreground mb-2">
                You&apos;re booked!
              </h2>
              <p className="text-muted-foreground text-sm mb-5">
                Your appointment is confirmed.{" "}
                {clientCode
                  ? "Your verification code has been sent to"
                  : "A confirmation has been sent to"}{" "}
                <strong className="text-foreground">{form.email}</strong>.
              </p>
              {clientCode && (
                <div className="mb-5 rounded-2xl border border-primary/30 bg-secondary/40 p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Your client verification code
                  </div>
                  <div className="mt-1.5 font-display text-[2.1rem] tracking-[0.28em] text-foreground">
                    {clientCode}
                  </div>
                  <div className="mt-2 flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={copyClientCode}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-primary/70 transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {codeCopied ? "Copied!" : "Copy code"}
                    </button>
                    <Link
                      to="/account"
                      className="text-xs font-semibold text-primary hover:text-primary/70 transition-colors"
                    >
                      View in My Account
                    </Link>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-2 leading-5">
                    Give this code to the vendor when you attend. It stays valid
                    until 1 hour after your appointment time. If it is not
                    verified, you are refunded automatically.
                  </p>
                </div>
              )}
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
                {confirmedServices.length > 0 ? (
                  <div className="pt-1 border-t border-border/60 space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Services</span>
                      <span className="font-semibold text-foreground">
                        {confirmedCount}{" "}
                        {confirmedCount === 1 ? "item" : "items"}
                      </span>
                    </div>
                    {confirmedServices.map((line) => (
                      <div
                        key={line.id}
                        className="flex items-baseline justify-between gap-3 text-sm pl-3"
                      >
                        <span className="text-foreground">
                          {line.name}{" "}
                          <span className="text-muted-foreground">
                            × {line.quantity}
                          </span>
                        </span>
                        <span className="font-medium text-foreground">
                          {formatMoney(line.price * line.quantity, currency)}
                        </span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between text-sm pt-1 border-t border-border/60">
                      <span className="text-muted-foreground">Total</span>
                      <span className="font-semibold text-foreground">
                        {formatMoney(confirmedTotal, currency)}
                      </span>
                    </div>
                  </div>
                ) : (
                  requiresService && (
                    <div className="flex items-center justify-between gap-4 text-sm">
                      <span className="text-muted-foreground">Service</span>
                      <span className="font-semibold text-foreground text-right">
                        {form.service}
                      </span>
                    </div>
                  )
                )}
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Name</span>
                  <span className="font-semibold text-foreground">
                    {form.name}
                  </span>
                </div>
                {(willRequirePayment || paymentDone) && (
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-muted-foreground">Payment</span>
                    {paymentDone ? (
                      <span className="flex items-center gap-1 font-semibold text-[#5f8060]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Paid ·{" "}
                        {formatMoney(
                          pendingPayment?.amount ?? paymentAmount,
                          pendingPayment?.currency || currency,
                        )}
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 font-medium text-[#b98a52]">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Pending
                      </span>
                    )}
                  </div>
                )}
              </div>
              <button
                onClick={resetBookingFlow}
                className="text-sm font-semibold text-primary hover:text-primary/70 transition-colors"
              >
                Book another appointment
              </button>
            </div>
          )}
        </div>
      </div>

      <footer className="pb-6 text-center text-[11px] text-muted-foreground">
        <span className="font-semibold text-foreground/70">ifieware</span> · A
        calmer way to schedule
      </footer>
    </div>
  );
}
