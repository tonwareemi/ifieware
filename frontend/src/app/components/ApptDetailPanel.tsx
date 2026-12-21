import { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Edit3,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import type { Appointment, PaymentStatus, PayoutStatus } from "../types";
import { Avatar } from "./Avatar";
import { TypeBadge } from "./TypeBadge";
import { formatMoney } from "../lib/utils";
import { API } from "../lib/api";
import { formatTime } from "../lib/calendar";
import { calculatePlatformNet } from "../lib/fees";

const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  not_required: "No payment required",
  pending: "Awaiting client payment",
  paid: "Paid",
  failed: "Payment failed",
  refund_pending: "Refund pending",
  refunded: "Refunded",
  cancelled: "Cancelled",
};

const PAYOUT_STATUS_LABEL: Record<PayoutStatus, string> = {
  not_started: "Not started",
  pending: "Payout pending",
  completed: "Payout completed",
  failed: "Payout failed",
};

export function ApptDetailPanel({
  appt,
  onClose,
  onEdit,
  onDelete,
  onSendReminder,
  onUpdated,
}: {
  appt: Appointment;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onSendReminder: () => void;
  onUpdated?: (appt: Appointment) => void;
}) {
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [sendError, setSendError] = useState("");
  const [current, setCurrent] = useState<Appointment>(appt);
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    setCurrent(appt);
    setCode("");
    setActionMessage("");
    setActionError("");
    setSendError("");
    setSent(false);
    // Only reset when switching to a different appointment; parent updates
    // for the same appointment should not clear action feedback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appt.id]);

  // Refresh details (payment/payout/cancelled status) when background polling
  // supplies an updated copy of the same appointment.
  useEffect(() => {
    setCurrent(appt);
  }, [appt]);

  const user = JSON.parse(localStorage.getItem("userScheduly") || "null");
  const payment = current.payment;
  const currency = payment?.currency || "NGN";
  const requiresPayment = payment && payment.status !== "not_required";
  const isCancelled = current.status === "cancelled";
  const paymentStatusLabel = payment
    ? isCancelled &&
      payment.refundStatus === "failed" &&
      payment.status === "paid"
      ? "Cancelled · refund failed"
      : PAYMENT_STATUS_LABEL[payment.status] || payment.status
    : "";
  const updateAppointment = (updated?: Appointment) => {
    if (!updated) return;
    setCurrent(updated);
    if (onUpdated) onUpdated(updated);
  };

  const handleSend = async () => {
    if (!user?.id) return;
    setSending(true);
    setSendError("");
    try {
      const res = await fetch(API(`/appointments/${user.id}/${current.id}/remind`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        setSendError(
          data.message || data.error || "Could not send reminder. Try again.",
        );
        setSending(false);
        return;
      }
      setSent(true);
      onSendReminder();
    } catch (err) {
      console.error("Send reminder error:", err);
      setSendError("Could not send reminder. Check your connection and try again.");
    }
    setSending(false);
  };

  const handleVerifyCode = async () => {
    if (!user?.id || verifying) return;
    setActionError("");
    setActionMessage("");
    if (!/^\d{6}$/.test(code.trim())) {
      setActionError("Enter the 6-digit client code.");
      return;
    }
    setVerifying(true);
    try {
      const res = await fetch(
        API(`/appointments/${user.id}/${current.id}/verify-code`),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: code.trim() }),
        },
      );
      const data = await res.json();
      if (data.appointment) updateAppointment(data.appointment);
      if (!res.ok || !data.success) {
        setActionError(data.message || data.error || "Could not verify code.");
        return;
      }
      setCode("");
      if (data.payoutStatus === "failed") {
        setActionError(data.message || "Code verified, but the payout failed.");
      } else {
        setActionMessage(data.message || "Code verified.");
      }
    } catch (err: any) {
      setActionError(err?.message || "Could not verify code. Try again.");
    } finally {
      setVerifying(false);
    }
  };

  const handleRetryPayout = async () => {
    if (!user?.id || retrying) return;
    setActionError("");
    setActionMessage("");
    setRetrying(true);
    try {
      const res = await fetch(
        API(`/appointments/${user.id}/${current.id}/retry-payout`),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        },
      );
      const data = await res.json();
      if (data.appointment) updateAppointment(data.appointment);
      if (!res.ok || !data.success) {
        setActionError(data.message || data.error || "Could not retry payout.");
        return;
      }
      setActionMessage(data.message || "Payout retry submitted.");
    } catch (err: any) {
      setActionError(err?.message || "Could not retry payout.");
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        className="relative bg-card rounded-2xl shadow-2xl w-full max-w-md border border-border overflow-hidden max-h-[92vh] overflow-y-auto"
        style={{ fontFamily: "'DM Sans', sans-serif" }}
      >
        <div className="h-1.5 w-full" style={{ backgroundColor: current.color }} />
        <div className="p-6">
          <div className="flex items-start justify-between mb-5">
            <div>
              <h2 className="font-display text-[1.55rem] font-normal leading-tight text-foreground">
                {current.title}
              </h2>
              <TypeBadge type={current.type} />
              {current.status === "cancelled" && (
                <span className="ml-2 inline-flex items-center rounded-full bg-[#fbeee8] px-2 py-0.5 text-[11px] font-semibold text-[#b4553f]">
                  Cancelled
                </span>
              )}
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-3 mb-6">
            <div className="flex items-center gap-3">
              <Avatar name={current.client} size="md" />
              <div>
                <div className="text-sm font-semibold text-foreground">
                  {current.client}
                </div>
                <div className="text-xs text-muted-foreground">
                  {current.email}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="bg-muted/50 rounded-xl p-3">
                <div className="text-xs text-muted-foreground mb-1">Date</div>
                <div className="text-sm font-semibold text-foreground">
                  {new Date(current.date + "T00:00:00").toLocaleDateString(
                    "en-US",
                    { month: "long", day: "numeric", year: "numeric" },
                  )}
                </div>
              </div>
              <div className="bg-muted/50 rounded-xl p-3">
                <div className="text-xs text-muted-foreground mb-1">Time</div>
                <div className="text-sm font-semibold text-foreground">
                  {formatTime(current.time)} · {current.duration} min
                </div>
              </div>
            </div>

            {current.services && current.services.length > 0 && (
              <div className="bg-muted/50 rounded-xl p-3">
                <div className="text-xs text-muted-foreground mb-1">
                  Services
                </div>
                <div className="space-y-1">
                  {current.services.map((service) => (
                    <div
                      key={service.id}
                      className="flex items-baseline justify-between gap-3 text-sm"
                    >
                      <span className="text-foreground">
                        {service.name}{" "}
                        <span className="text-muted-foreground">
                          × {service.quantity}
                        </span>
                      </span>
                      <span className="font-medium text-foreground">
                        {formatMoney(service.price * service.quantity, currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {current.notes && (
              <div className="bg-muted/50 rounded-xl p-3">
                <div className="text-xs text-muted-foreground mb-1">Notes</div>
                <div className="text-sm text-foreground">{current.notes}</div>
              </div>
            )}

            {requiresPayment && payment && (
              <div className="rounded-xl border border-border p-3.5">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-foreground">
                    Payment
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      payment.status === "paid"
                        ? "bg-[#edf3e4] text-[#4d6b3f]"
                        : payment.status === "refunded"
                          ? "bg-[#edf3e4] text-[#4d6b3f]"
                          : payment.status === "failed" ||
                              payment.status === "refund_pending"
                            ? "bg-[#fbeee8] text-[#b4553f]"
                            : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {paymentStatusLabel}
                  </span>
                </div>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Base amount</span>
                    <span className="text-foreground">
                      {formatMoney(payment.baseAmount || 0, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Platform fee (1.5%, deducted from payout)
                    </span>
                    <span className="text-foreground">
                      − {formatMoney(payment.platformFee || 0, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Paystack transaction fee
                    </span>
                    <span className="text-foreground">
                      {formatMoney(payment.paystackFee || 0, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Paystack transfer fee
                    </span>
                    <span className="text-foreground">
                      {formatMoney(payment.transferFee || 0, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Platform net after Paystack fees
                    </span>
                    <span className="text-foreground">
                      {formatMoney(calculatePlatformNet(payment), currency)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-border/60 font-semibold text-sm">
                    <span className="text-foreground">Client paid</span>
                    <span className="text-foreground">
                      {formatMoney(payment.amount || 0, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Vendor payout</span>
                    <span className="font-semibold text-foreground">
                      {formatMoney(payment.vendorPayout || 0, currency)}
                    </span>
                  </div>
                </div>

                {payment.status === "paid" && !isCancelled && (
                  <div className="mt-3 pt-3 border-t border-border/60">
                    {!payment.codeRedeemedAt ? (
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground mb-2">
                          <KeyRound className="w-3.5 h-3.5 text-primary" />
                          Enter client verification code
                        </div>
                        <p className="text-[11px] text-muted-foreground mb-2 leading-5">
                          Ask the client for the 6-digit code from their email
                          or account. Verifying it automatically sends your{" "}
                          {formatMoney(payment.vendorPayout || 0, currency)}{" "}
                          payout. Code expires 1 hour after the appointment
                          time.
                        </p>
                        <div className="flex gap-2">
                          <input
                            value={code}
                            onChange={(e) =>
                              setCode(
                                e.target.value
                                  .replace(/[^\d]/g, "")
                                  .slice(0, 6),
                              )
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleVerifyCode();
                            }}
                            inputMode="numeric"
                            placeholder="123456"
                            className="flex-1 px-3 py-2 rounded-lg border border-border bg-input-background text-foreground text-sm font-semibold tracking-[0.25em] focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                          />
                          <button
                            type="button"
                            onClick={handleVerifyCode}
                            disabled={verifying || code.length !== 6}
                            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                          >
                            {verifying ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <ShieldCheck className="w-3.5 h-3.5" />
                            )}
                            Verify
                          </button>
                        </div>
                        {payment.codeExpiresAt && (
                          <p className="text-[11px] text-muted-foreground mt-1.5">
                            Valid until{" "}
                            {new Date(payment.codeExpiresAt).toLocaleString(
                              "en-US",
                              {
                                month: "short",
                                day: "numeric",
                                hour: "numeric",
                                minute: "2-digit",
                              },
                            )}
                          </p>
                        )}
                        {(payment.codeAttempts || 0) > 0 && (
                          <p className="text-[11px] text-[#b4553f] mt-1">
                            {payment.codeAttempts} failed attempt
                            {payment.codeAttempts === 1 ? "" : "s"}.
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#4d6b3f]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Client code verified
                          {payment.codeRedeemedAt && (
                            <span className="font-normal text-muted-foreground">
                              ·{" "}
                              {new Date(
                                payment.codeRedeemedAt,
                              ).toLocaleString("en-US", {
                                month: "short",
                                day: "numeric",
                                hour: "numeric",
                                minute: "2-digit",
                              })}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">Payout</span>
                          <span
                            className={`font-semibold ${
                              payment.payoutStatus === "completed"
                                ? "text-[#4d6b3f]"
                                : payment.payoutStatus === "failed"
                                  ? "text-[#b4553f]"
                                  : "text-[#a9743d]"
                            }`}
                          >
                            {PAYOUT_STATUS_LABEL[
                              payment.payoutStatus || "not_started"
                            ] || payment.payoutStatus}
                          </span>
                        </div>
                        {payment.payoutFailureReason && (
                          <p className="text-[11px] text-[#b4553f]">
                            {payment.payoutFailureReason}
                          </p>
                        )}
                        {payment.payoutStatus === "failed" && (
                          <button
                            type="button"
                            onClick={handleRetryPayout}
                            disabled={retrying}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-semibold text-foreground hover:bg-secondary transition-colors disabled:opacity-60"
                          >
                            {retrying ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3.5 h-3.5" />
                            )}
                            Retry payout
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {(payment.status === "refund_pending" ||
                  payment.status === "refunded") && (
                  <div className="mt-3 pt-3 border-t border-border/60 text-[11px] text-muted-foreground">
                    {payment.status === "refund_pending"
                      ? "Refund has been initiated with Paystack and is awaiting confirmation."
                      : `Refunded${payment.refundedAt ? ` on ${new Date(payment.refundedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : ""}. No vendor payout was sent.`}
                  </div>
                )}
                {payment.refundStatus === "failed" &&
                  payment.refundFailureReason && (
                    <p className="mt-2 text-[11px] text-[#b4553f]">
                      Refund issue: {payment.refundFailureReason}
                    </p>
                  )}
              </div>
            )}

            {(actionMessage || actionError) && (
              <div
                className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-5 ${
                  actionError
                    ? "border-[#e8c9bd] bg-[#fbeee8] text-[#8d3f2c]"
                    : "border-[#cfdcc3] bg-[#edf3e4] text-[#4d6b3f]"
                }`}
              >
                {actionError ? (
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                ) : (
                  <Check className="w-4 h-4 flex-shrink-0 mt-0.5" />
                )}
                <span>{actionError || actionMessage}</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleSend}
              disabled={sending || sent}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-secondary text-secondary-foreground text-xs font-semibold hover:bg-secondary/70 transition-colors disabled:opacity-60"
            >
              {sending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : sent ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Mail className="w-3.5 h-3.5" />
              )}
              {sent ? "Sent!" : "Send Reminder"}
            </button>
            <button
              onClick={onEdit}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-secondary text-secondary-foreground text-xs font-semibold hover:bg-secondary/70 transition-colors"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit
            </button>
            <button
              onClick={onDelete}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#b4553f] hover:bg-[#fbeee8] transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Cancel
            </button>
          </div>
          {sendError && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#e8c9bd] bg-[#fbeee8] px-3 py-2.5 text-xs leading-5 text-[#8d3f2c]">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{sendError}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
