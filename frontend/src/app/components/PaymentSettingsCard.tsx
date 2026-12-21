import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Check, CreditCard, Loader2 } from "lucide-react";
import type { BookingMode, PaymentSettings } from "../types";
import { DEFAULT_CURRENCY } from "../lib/constants";
import { calculateFeeBreakdown, calculatePlatformNet } from "../lib/fees";
import { API } from "../lib/api";
import { formatMoney } from "../lib/utils";

export function PaymentSettingsCard({
  userId,
  payments,
  bookingMode,
  onSave,
}: {
  userId: string;
  payments: PaymentSettings | undefined;
  bookingMode: BookingMode;
  onSave: (payments: PaymentSettings) => void | Promise<void>;
}) {
  const [enabled, setEnabled] = useState(payments?.enabled ?? false);
  const [amount, setAmount] = useState(String(payments?.amount ?? ""));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [platformConfigured, setPlatformConfigured] = useState<boolean | null>(
    null,
  );

  useEffect(() => {
    setEnabled(payments?.enabled ?? false);
    setAmount(payments?.amount ? String(payments.amount) : "");
  }, [payments?.enabled, payments?.amount]);

  useEffect(() => {
    if (!userId) return;
    fetch(API(`/payments/config/${userId}`))
      .then((r) => r.json())
      .then((data) => {
        if (!data.error) setPlatformConfigured(!!data.platformConfigured);
      })
      .catch(() => setPlatformConfigured(null));
  }, [userId]);

  const numericAmount = Math.max(0, Number(amount) || 0);
  const preview = useMemo(
    () => calculateFeeBreakdown(numericAmount),
    [numericAmount],
  );

  const handleSave = async () => {
    setError("");
    if (enabled && (!Number.isFinite(numericAmount) || numericAmount <= 0)) {
      setError("Enter an amount greater than 0 to enable payments.");
      return;
    }
    setSaving(true);
    try {
      await onSave({
        enabled,
        amount: Math.round(numericAmount * 100) / 100,
        currency: DEFAULT_CURRENCY,
        providers: [{ type: "paystack", enabled: true, sandbox: true }],
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e: any) {
      setError(e?.message || "Could not save payment settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-card rounded-2xl border border-border p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2
            className="text-base font-semibold text-foreground"
            style={{ fontFamily: "'DM Sans', sans-serif" }}
          >
            Payments
          </h2>
          <p className="text-xs text-muted-foreground mt-1 leading-5">
            {bookingMode === "meeting"
              ? "Clients pay for meetings before receiving their verification code."
              : "Clients pay for bookings before receiving their verification code."}
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold flex-shrink-0 ${
            platformConfigured
              ? "bg-[#edf3e4] text-[#4d6b3f]"
              : "bg-[#fbeee8] text-[#b4553f]"
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${platformConfigured ? "bg-[#5f8060]" : "bg-[#b4553f]"}`}
          />
          {platformConfigured == null
            ? "Checking Paystack…"
            : platformConfigured
              ? "Platform Paystack connected"
              : "Paystack key missing"}
        </span>
      </div>

      {platformConfigured === false && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#e8c9bd] bg-[#fbeee8] px-3 py-2.5 text-xs leading-5 text-[#8d3f2c]">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>
            Payments cannot be collected yet. The platform owner must set{" "}
            <code className="bg-white/50 px-1 rounded">PAYSTACK_SECRET_KEY</code>{" "}
            on the backend server.
          </span>
        </div>
      )}

      <div className="mt-5 flex items-center justify-between gap-4 py-3 px-4 border border-border rounded-xl">
        <div>
          <div className="text-sm font-medium text-foreground">
            Require payment for bookings
          </div>
          <div className="text-xs text-muted-foreground">
            Switch off to let clients book without paying
          </div>
        </div>
        <button
          type="button"
          onClick={() => setEnabled((v) => !v)}
          aria-pressed={enabled}
          className={`w-10 h-5 rounded-full transition-colors cursor-pointer flex-shrink-0 ${enabled ? "bg-primary" : "bg-switch-background"}`}
        >
          <div
            className={`w-4 h-4 rounded-full bg-white mt-0.5 shadow transition-transform ${enabled ? "translate-x-5 ml-0.5" : "translate-x-0.5"}`}
          />
        </button>
      </div>

      <div className="mt-4 max-w-xs">
        <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
          {bookingMode === "booking"
            ? "Default amount (Naira)"
            : "Meeting price (Naira)"}
        </label>
        <div className="flex items-center gap-2 mt-1.5 px-3 py-2 rounded-lg border border-border bg-input-background">
          <span className="text-sm font-semibold text-muted-foreground">₦</span>
          <input
            type="number"
            min={0}
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="flex-1 bg-transparent text-sm font-semibold text-foreground focus:outline-none"
          />
          <span className="text-[11px] font-semibold text-muted-foreground">
            NGN
          </span>
        </div>
        <p className="text-[11px] text-muted-foreground mt-2 leading-5">
          {bookingMode === "booking"
            ? "Used when a booking has no service list; service prices are set in your service list."
            : "This is the base amount clients pay to book a meeting."}{" "}
          Naira is the default and only payment currency.
        </p>
      </div>

      <div className="mt-4 rounded-xl border border-border bg-secondary/30 p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
          <CreditCard className="w-3.5 h-3.5 text-primary" />
          How payment splits
        </div>
        <div className="mt-3 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Base booking amount</span>
            <span className="font-medium text-foreground">
              {formatMoney(preview.baseAmount, DEFAULT_CURRENCY)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">
              Platform fee (1.5%, deducted from vendor)
            </span>
            <span className="font-medium text-foreground">
              − {formatMoney(preview.platformFee, DEFAULT_CURRENCY)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">
              Paystack transaction fee
            </span>
            <span className="font-medium text-foreground">
              + {formatMoney(preview.paystackFee, DEFAULT_CURRENCY)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">
              Paystack transfer fee
            </span>
            <span className="font-medium text-foreground">
              + {formatMoney(preview.transferFee, DEFAULT_CURRENCY)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">
              Platform net after Paystack fees
            </span>
            <span className="font-medium text-foreground">
              {formatMoney(calculatePlatformNet(preview), DEFAULT_CURRENCY)}
            </span>
          </div>
          <div className="pt-2 border-t border-border flex items-center justify-between text-sm font-semibold">
            <span className="text-foreground">Client pays</span>
            <span className="text-foreground">
              {formatMoney(preview.clientTotal, DEFAULT_CURRENCY)}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Vendor receives when code is verified</span>
            <span className="font-semibold text-foreground">
              {formatMoney(preview.vendorPayout, DEFAULT_CURRENCY)}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4 text-[11px] text-muted-foreground leading-relaxed space-y-1">
        <p>
          Client code: sent by email (and WhatsApp when a phone number is
          provided) after payment, valid until 1 hour after the appointment.
          Client can also view it in their account.
        </p>
        <p>
          Auto-refund: if the code is not verified within 1 hour after the
          appointment time (or the client cancels before it starts), Paystack
          refunds the client automatically and no vendor payout is sent.
        </p>
        <p>
          Paystack webhook URL:{" "}
          <code className="bg-muted px-1 rounded break-all">
            /api/payments/webhook/paystack
          </code>
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2 mt-3 text-xs text-[#b4553f]">
          <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors disabled:opacity-60"
        >
          {saving ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : saved ? (
            <Check className="w-3.5 h-3.5" />
          ) : null}
          {saving ? "Saving…" : saved ? "Saved!" : "Save payment settings"}
        </button>
      </div>
    </div>
  );
}
