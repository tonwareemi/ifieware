import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  LogOut,
  RefreshCw,
  Ticket,
  UserRound,
  X,
} from "lucide-react";
import type { User as FirebaseUser } from "firebase/auth";
import { toast } from "sonner";
import auth from "../../firebase";
import type { ClientAppointment, ClientProfile } from "../types";
import { BrandMark, Wordmark } from "../components/Brand";
import { GoogleSignInButton } from "../components/GoogleSignInButton";
import {
  clientFetch,
  isGoogleUser,
  signOutClient,
  subscribeToAuth,
  syncClientWithBackend,
} from "../lib/clientAuth";
import { formatMoney } from "../lib/utils";
import { formatTime } from "../lib/calendar";
import { calculatePlatformNet } from "../lib/fees";

function refundAmountFor(payment: ClientAppointment["payment"]) {
  const stored = Number(payment?.refundAmount) || 0;
  if (stored > 0) return stored;
  return Math.max(
    0,
    (Number(payment?.amount) || 0) -
      (Number(payment?.transferFee) || 0) -
      (Number(payment?.paystackFee) || 0),
  );
}

function paymentStatusLabel(appt: ClientAppointment) {
  if (appt.status === "cancelled") {
    if (appt.payment?.status === "refunded") return "Refunded";
    if (appt.payment?.status === "refund_pending" || appt.payment?.refundStatus === "pending")
      return "Refund pending";
    if (appt.payment?.refundStatus === "failed") return "Refund failed";
    return "Cancelled";
  }
  const status = appt.payment?.status;
  if (status === "paid") return appt.payment?.codeRedeemedAt ? "Verified" : "Paid";
  if (status === "pending") return "Awaiting payment";
  if (status === "failed") return "Payment failed";
  if (status === "refund_pending") return "Refund pending";
  if (status === "refunded") return "Refunded";
  if (status === "not_required" || !status) return "No payment required";
  return status;
}

export default function ClientAccountPage() {
  const [user, setUser] = useState<FirebaseUser | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<ClientProfile | null>(null);
  const [appointments, setAppointments] = useState<ClientAppointment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [cancelTarget, setCancelTarget] = useState<ClientAppointment | null>(
    null,
  );
  const [cancelling, setCancelling] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [profileRes, apptsRes] = await Promise.all([
        clientFetch("/clients/me"),
        clientFetch("/clients/me/appointments"),
      ]);
      if (profileRes.ok) setProfile(await profileRes.json());
      const data = await apptsRes.json();
      if (!apptsRes.ok) {
        throw new Error(data.error || "Could not load your appointments.");
      }
      setAppointments(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err.message || "Could not load your appointments.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToAuth((firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (isGoogleUser(firebaseUser)) {
        syncClientWithBackend()
          .then(() => loadAppointments())
          .catch((err) => {
            setError(err.message || "Could not load your account.");
            setLoading(false);
          });
      } else {
        setAppointments([]);
        setProfile(null);
      }
    });
    return unsubscribe;
  }, [loadAppointments]);

  const handleSignOut = async () => {
    await signOutClient();
    toast.success("Signed out");
  };

  const copyCode = async (appt: ClientAppointment) => {
    const code = appt.payment?.code;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(appt.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      /* clipboard unavailable */
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget || cancelling) return;
    setCancelling(true);
    try {
      const res = await clientFetch(
        `/clients/me/appointments/${cancelTarget.id}/cancel`,
        { method: "POST" },
      );
      const data = await res.json();
      if (!res.ok) {
        if (data.appointment) {
          setAppointments((prev) =>
            prev.map((a) =>
              a.id === data.appointment.id ? data.appointment : a,
            ),
          );
        }
        toast.error(data.error || "Could not cancel appointment.");
        return;
      }
      setAppointments((prev) =>
        prev.map((a) => (a.id === data.appointment.id ? data.appointment : a)),
      );
      if (
        data.refundFailed ||
        data.appointment?.payment?.refundStatus === "failed"
      ) {
        toast.error(
          data.message ||
            "Appointment cancelled, but the refund could not be started. Please retry the refund.",
        );
      } else {
        toast.success(data.message || "Appointment cancelled");
      }
      setCancelTarget(null);
    } catch (err: any) {
      toast.error(err?.message || "Could not cancel appointment.");
    } finally {
      setCancelling(false);
    }
  };

  const handleRetryRefund = async (appt: ClientAppointment) => {
    if (retryingId) return;
    setRetryingId(appt.id);
    try {
      const res = await clientFetch(
        `/clients/me/appointments/${appt.id}/refund`,
        { method: "POST" },
      );
      const data = await res.json();
      if (data.appointment) {
        setAppointments((prev) =>
          prev.map((a) =>
            a.id === data.appointment.id ? data.appointment : a,
          ),
        );
      }
      if (!res.ok) {
        toast.error(data.error || "Could not start refund.");
        return;
      }
      toast.success(data.message || "Refund initiated");
    } catch (err: any) {
      toast.error(err?.message || "Could not start refund.");
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <div
      className="min-h-screen app-canvas flex flex-col"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      <header className="bg-card border-b border-border px-4 sm:px-6 py-4 flex items-center gap-3">
        <Link to="/" className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center p-1.5 text-primary-foreground">
            <BrandMark className="h-full w-full" />
          </div>
          <Wordmark className="text-base text-foreground" />
        </Link>
        <div className="flex-1" />
        {isGoogleUser(user) && (
          <div className="flex items-center gap-2">
            {(profile?.name || user?.displayName) && (
              <span className="hidden sm:inline text-xs font-medium text-muted-foreground">
                {profile?.name || user?.displayName}
              </span>
            )}
            <button
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        )}
      </header>

      <main className="flex-1 px-4 sm:px-6 py-8 sm:py-10">
        <div className="max-w-3xl mx-auto">
          {!authReady ? (
            <div className="flex justify-center py-20">
              <Loader2 className="w-6 h-6 text-primary animate-spin" />
            </div>
          ) : !isGoogleUser(user) ? (
            <div className="bg-card rounded-2xl border border-border p-8 max-w-md mx-auto text-center shadow-sm">
              <div className="w-14 h-14 rounded-full bg-secondary flex items-center justify-center mx-auto mb-5">
                <UserRound className="w-6 h-6 text-primary" />
              </div>
              <h1 className="font-display text-[1.85rem] font-normal leading-tight text-foreground">
                My appointments
              </h1>
              <p className="text-sm text-muted-foreground mt-2 mb-6 leading-6">
                Sign in with Google to see your saved verification codes,
                appointment details, and cancel bookings.
              </p>
              <GoogleSignInButton label="Sign in with Google" />
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-6">
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
                    Your account
                  </p>
                  <h1 className="mt-2 font-display text-[2rem] font-normal leading-tight text-foreground">
                    My appointments
                  </h1>
                  <p className="text-sm text-muted-foreground mt-1">
                    {profile?.email || user?.email}
                  </p>
                </div>
                <button
                  onClick={loadAppointments}
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-border text-xs font-semibold text-foreground hover:bg-secondary transition-colors disabled:opacity-60 self-start sm:self-auto"
                >
                  {loading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  Refresh
                </button>
              </div>

              {error && (
                <div className="mb-4 flex items-start gap-2 rounded-xl border border-[#e8c9bd] bg-[#fbeee8] px-3 py-2.5 text-xs leading-5 text-[#8d3f2c]">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {loading && appointments.length === 0 ? (
                <div className="flex justify-center py-20">
                  <Loader2 className="w-6 h-6 text-primary animate-spin" />
                </div>
              ) : appointments.length === 0 ? (
                <div className="bg-card rounded-2xl border border-border p-10 text-center">
                  <Calendar className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                  <p className="text-sm font-medium text-muted-foreground">
                    You have no appointments yet.
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Book through a vendor&apos;s booking link and it will appear
                    here.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {appointments.map((appt) => {
                    const payment = appt.payment || {
                      status: "not_required" as const,
                    };
                    const currency = payment.currency || "NGN";
                    const statusLabel = paymentStatusLabel(appt);
                    const dateObj = new Date(appt.date + "T00:00:00");
                    const isCancelled = appt.status === "cancelled";
                    const canRetryRefund =
                      isCancelled &&
                      payment.status === "paid" &&
                      payment.refundStatus === "failed";
                    return (
                      <div
                        key={appt.id}
                        className="bg-card rounded-2xl border border-border overflow-hidden"
                      >
                        <div
                          className="h-1.5 w-full"
                          style={{ backgroundColor: appt.color || "#3f6b52" }}
                        />
                        <div className="p-5 sm:p-6">
                          <div className="flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-4">
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h2 className="font-display text-[1.35rem] leading-tight text-foreground">
                                  {appt.title}
                                </h2>
                                <span
                                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                    isCancelled
                                      ? "bg-[#fbeee8] text-[#b4553f]"
                                      : payment.status === "paid"
                                        ? "bg-[#edf3e4] text-[#4d6b3f]"
                                        : "bg-muted text-muted-foreground"
                                  }`}
                                >
                                  {statusLabel}
                                </span>
                              </div>
                              <p className="text-xs text-muted-foreground mt-1">
                                with {appt.vendor?.name || "Vendor"}
                                {appt.vendor?.email
                                  ? ` · ${appt.vendor.email}`
                                  : ""}
                              </p>

                              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div className="rounded-xl bg-muted/50 p-3">
                                  <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                                    <Calendar className="w-3 h-3" /> Date
                                  </div>
                                  <div className="text-sm font-semibold text-foreground mt-0.5">
                                    {dateObj.toLocaleDateString("en-US", {
                                      weekday: "short",
                                      month: "long",
                                      day: "numeric",
                                      year: "numeric",
                                    })}
                                  </div>
                                </div>
                                <div className="rounded-xl bg-muted/50 p-3">
                                  <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                                    <Clock className="w-3 h-3" /> Time
                                  </div>
                                  <div className="text-sm font-semibold text-foreground mt-0.5">
                                    {formatTime(appt.time)} · {appt.duration} min
                                  </div>
                                </div>
                              </div>

                              {appt.services && appt.services.length > 0 && (
                                <div className="mt-3 rounded-xl bg-muted/40 p-3 space-y-1.5">
                                  {appt.services.map((service) => (
                                    <div
                                      key={service.id}
                                      className="flex items-baseline justify-between gap-3 text-xs"
                                    >
                                      <span className="text-foreground">
                                        {service.name}{" "}
                                        <span className="text-muted-foreground">
                                          × {service.quantity}
                                        </span>
                                      </span>
                                      <span className="text-foreground font-medium">
                                        {formatMoney(
                                          service.price * service.quantity,
                                          currency,
                                        )}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>

                            {payment.code && (
                              <div
                                className={`w-full sm:w-56 flex-shrink-0 rounded-2xl border p-4 text-center ${
                                  payment.codeState === "active"
                                    ? "border-primary/30 bg-secondary/40"
                                    : "border-border bg-muted/30"
                                }`}
                              >
                                <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                  <Ticket className="w-3.5 h-3.5" />
                                  Verification code
                                </div>
                                <div
                                  className={`mt-1.5 font-display text-[1.85rem] tracking-[0.22em] ${
                                    payment.codeState === "active"
                                      ? "text-foreground"
                                      : "text-muted-foreground line-through"
                                  }`}
                                >
                                  {payment.code}
                                </div>
                                <div className="mt-1 text-[11px] font-medium">
                                  {payment.codeState === "active" ? (
                                    <span className="text-[#4d6b3f]">
                                      Active · valid until{" "}
                                      {payment.codeExpiresAt
                                        ? new Date(
                                            payment.codeExpiresAt,
                                          ).toLocaleString("en-US", {
                                            month: "short",
                                            day: "numeric",
                                            hour: "numeric",
                                            minute: "2-digit",
                                          })
                                        : "1 hour after appointment"}
                                    </span>
                                  ) : payment.codeState === "redeemed" ? (
                                    <span className="text-[#4d6b3f] inline-flex items-center gap-1">
                                      <CheckCircle2 className="w-3 h-3" />
                                      Redeemed by vendor
                                    </span>
                                  ) : (
                                    <span className="text-[#b4553f]">
                                      Expired / refunded
                                    </span>
                                  )}
                                </div>
                                {payment.codeState === "active" && (
                                  <button
                                    type="button"
                                    onClick={() => copyCode(appt)}
                                    className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-primary/70 transition-colors"
                                  >
                                    {copiedId === appt.id ? (
                                      <Check className="w-3.5 h-3.5" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                    {copiedId === appt.id
                                      ? "Copied!"
                                      : "Copy code"}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {payment.status !== "not_required" && (
                            <div className="mt-4 rounded-xl border border-border p-3.5">
                              <div className="flex items-center justify-between mb-2">
                                <span className="text-xs font-semibold text-foreground">
                                  Payment
                                </span>
                                <span className="text-xs font-semibold text-foreground">
                                  {formatMoney(payment.amount || 0, currency)}
                                </span>
                              </div>
                              <div className="space-y-1.5 text-xs">
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">
                                    Booking amount
                                  </span>
                                  <span className="text-foreground">
                                    {formatMoney(
                                      payment.baseAmount || 0,
                                      currency,
                                    )}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">
                                    Paystack fees
                                  </span>
                                  <span className="text-foreground">
                                    {formatMoney(
                                      (payment.paystackFee || 0) +
                                        (payment.transferFee || 0),
                                      currency,
                                    )}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">
                                    Platform net after transfer fee
                                  </span>
                                  <span className="text-foreground">
                                    {formatMoney(
                                      calculatePlatformNet(payment),
                                      currency,
                                    )}
                                  </span>
                                </div>
                              </div>
                              {payment.status === "refund_pending" && (
                                <p className="mt-2.5 pt-2.5 border-t border-border/60 text-[11px] text-muted-foreground">
                                  Your refund has been initiated with Paystack
                                  and is being processed.
                                </p>
                              )}
                              {payment.status === "refunded" && (
                                <p className="mt-2.5 pt-2.5 border-t border-border/60 text-[11px] text-[#4d6b3f] font-medium inline-flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Refund completed
                                  {payment.refundedAt
                                    ? ` on ${new Date(payment.refundedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
                                    : ""}
                                </p>
                              )}
                              {payment.status === "paid" &&
                                payment.codeRedeemedAt &&
                                payment.payoutStatus === "completed" && (
                                  <p className="mt-2.5 pt-2.5 border-t border-border/60 text-[11px] text-[#4d6b3f]">
                                    Vendor payout completed.
                                  </p>
                                )}
                            </div>
                          )}

                          {payment.refundStatus === "failed" &&
                            payment.refundFailureReason && (
                              <p className="mt-2 text-[11px] text-[#b4553f]">
                                Refund issue: {payment.refundFailureReason}
                              </p>
                            )}

                          <div className="mt-4 flex flex-wrap items-center gap-2">
                            {!isCancelled ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setCancelTarget(appt)}
                                  disabled={!appt.canCancel}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#e8c9bd] text-xs font-semibold text-[#b4553f] hover:bg-[#fbeee8] transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  Cancel appointment
                                </button>
                                {!appt.canCancel && appt.cancelReason && (
                                  <span className="text-[11px] text-muted-foreground">
                                    {appt.cancelReason}
                                  </span>
                                )}
                              </>
                            ) : (
                              <>
                                <span className="text-[11px] text-muted-foreground">
                                  {payment.status === "refund_pending"
                                    ? "Cancelled · refund pending"
                                    : payment.status === "refunded"
                                      ? "Cancelled · refund completed"
                                      : "This appointment was cancelled."}
                                </span>
                                {canRetryRefund && (
                                  <button
                                    type="button"
                                    onClick={() => handleRetryRefund(appt)}
                                    disabled={retryingId === appt.id}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-semibold text-foreground hover:bg-secondary transition-colors disabled:opacity-60"
                                  >
                                    {retryingId === appt.id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <RefreshCw className="w-3.5 h-3.5" />
                                    )}
                                    Retry refund
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => !cancelling && setCancelTarget(null)}
          />
          <div className="relative bg-card rounded-2xl border border-border shadow-2xl w-full max-w-md p-6">
            <h2 className="font-display text-[1.5rem] leading-tight text-foreground">
              Cancel this appointment?
            </h2>
            <p className="text-sm text-muted-foreground mt-2 leading-6">
              {cancelTarget.payment?.status === "paid"
                ? `Your verification code will stop working and a refund of ${formatMoney(
                    refundAmountFor(cancelTarget.payment),
                    cancelTarget.payment.currency || "NGN",
                  )} will be initiated with Paystack. No vendor payout will be sent.`
                : "The appointment will be cancelled and the time slot released. No payment was taken."}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                disabled={cancelling}
                className="px-3.5 py-2 rounded-lg border border-border text-xs font-semibold text-muted-foreground hover:bg-secondary transition-colors disabled:opacity-60"
              >
                Keep appointment
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                disabled={cancelling}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#b4553f] text-white text-xs font-semibold hover:bg-[#9e4735] transition-colors disabled:opacity-60"
              >
                {cancelling && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {cancelling ? "Cancelling…" : "Cancel appointment"}
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="pb-6 text-center text-[11px] text-muted-foreground">
        <span className="font-semibold text-foreground/70">ifieware</span> · A
        calmer way to schedule
      </footer>
    </div>
  );
}
