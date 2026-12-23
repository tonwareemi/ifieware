import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowDownToLine,
  CheckCircle2,
  CreditCard,
  Eye,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Undo2,
} from "lucide-react";
import { adminApi, jsonRequest } from "../../lib/adminAuth";
import type { AdminPayment, PaymentsResponse } from "./types";
import {
  Badge,
  Card,
  EmptyState,
  Modal,
  Pagination,
  Spinner,
  formatDate,
  formatDateTime,
  inputClass,
  labelClass,
  money,
  paymentStatusMeta,
  payoutStatusMeta,
  refundStatusMeta,
} from "./ui";

function DetailRow({
  label,
  value,
  strong = false,
  tone = "",
  hint,
}: {
  label: string;
  value: React.ReactNode;
  strong?: boolean;
  tone?: string;
  hint?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5">
      <div>
        <div className={`text-xs ${strong ? "font-semibold text-foreground" : "text-muted-foreground"}`}>
          {label}
        </div>
        {hint && <div className="mt-0.5 text-[10px] text-muted-foreground/80">{hint}</div>}
      </div>
      <div
        className={`whitespace-nowrap text-right text-xs tabular-nums ${
          strong ? "font-semibold text-foreground" : "text-foreground"
        } ${tone}`}
      >
        {value}
      </div>
    </div>
  );
}

function PaymentDetail({
  record,
  onClose,
  onChanged,
}: {
  record: AdminPayment | null;
  onClose: () => void;
  onChanged: (record?: AdminPayment) => void;
}) {
  const [confirmAction, setConfirmAction] = useState<"refund" | "retry" | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setConfirmAction(null);
    setReason("");
    setBusy(false);
  }, [record?._id]);

  if (!record) return null;
  const p = record.payment;
  const paymentMeta = paymentStatusMeta(p.status);
  const payoutMeta = payoutStatusMeta(p.payoutStatus);
  const refundMeta = refundStatusMeta(p.refundStatus);
  const refunded = ["pending", "processed"].includes(p.refundStatus);
  const refundAmount =
    p.refundAmount > 0
      ? p.refundAmount
      : Math.max(
          0,
          (p.amount || 0) - (p.transferFee || 0) - (p.paystackFee || 0),
        );
  const canRefund =
    p.status === "paid" &&
    !refunded &&
    !!p.reference &&
    refundAmount > 0;
  const canRetryPayout =
    p.status === "paid" && p.payoutStatus === "failed";

  const runAction = async () => {
    if (!confirmAction || busy) return;
    setBusy(true);
    try {
      const data = await adminApi(
        `/payments/${record._id}/${confirmAction === "refund" ? "refund" : "retry-payout"}`,
        jsonRequest("POST", confirmAction === "refund" ? { reason } : {}),
      );
      toast.success(
        data.message ||
          (confirmAction === "refund" ? "Refund initiated." : "Payout retry submitted."),
      );
      setConfirmAction(null);
      setReason("");
      onChanged(data.payment as AdminPayment | undefined);
    } catch (err: any) {
      toast.error(err?.message || "The payment action failed.");
      if (err?.payload?.payment) {
        onChanged(err.payload.payment as AdminPayment);
      } else {
        onChanged();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!record}
      onClose={onClose}
      size="lg"
      title={record.title}
      subtitle={
        <span className="flex flex-wrap items-center gap-2">
          <span>{record.client}</span>
          <span className="text-muted-foreground/50">·</span>
          <span>{record.date} at {record.time}</span>
          <span className="text-muted-foreground/50">·</span>
          <span className="font-mono text-[10px]">{record.id}</span>
        </span>
      }
    >
      <div className="space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap gap-2">
          <Badge tone={paymentMeta.tone}>Payment: {paymentMeta.label}</Badge>
          <Badge tone={payoutMeta.tone}>Payout: {payoutMeta.label}</Badge>
          <Badge tone={refundMeta.tone}>Refund: {refundMeta.label}</Badge>
          {record.appointmentStatus === "cancelled" && <Badge tone="neutral">Appointment cancelled</Badge>}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-border/70 bg-muted/25 p-4">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Vendor
            </h3>
            <div className="mt-2 text-sm font-semibold text-foreground">
              {record.vendor.username}
            </div>
            <div className="mt-0.5 break-all text-xs text-muted-foreground">
              {record.vendor.email || record.vendor.id}
            </div>
            <div className="mt-2 font-mono text-[10px] text-muted-foreground">
              {record.vendor.id}
            </div>
          </div>
          <div className="rounded-xl border border-border/70 bg-muted/25 p-4">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Client
            </h3>
            <div className="mt-2 text-sm font-semibold text-foreground">{record.client}</div>
            <div className="mt-0.5 break-all text-xs text-muted-foreground">{record.email}</div>
            {record.phone && (
              <div className="mt-0.5 text-xs text-muted-foreground">{record.phone}</div>
            )}
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-border/70 p-4">
            <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Payment breakdown
            </h3>
            <DetailRow label="Client paid" value={money(p.amount, p.currency)} strong />
            <div className="my-1.5 border-t border-dashed border-border/70" />
            <DetailRow label="Vendor base amount" value={money(p.baseAmount, p.currency)} />
            <DetailRow
              label="Platform fee (from vendor)"
              value={`${money(p.platformFee, p.currency)} (${(Number(p.platformFeePercent || 0) * 100).toFixed(1)}%)`}
              tone="text-primary"
              hint="Deducted from vendor payout"
            />
            <DetailRow
              label="Paystack transaction fee"
              value={money(p.paystackFee, p.currency)}
              hint="Paystack cost"
            />
            <DetailRow
              label="Paystack transfer fee"
              value={money(p.transferFee, p.currency)}
              hint="Paystack cost"
            />
            <div className="my-1.5 border-t border-dashed border-border/70" />
            <DetailRow label="Vendor payout" value={money(p.vendorPayout, p.currency)} strong />
          </div>

          <div className="space-y-4">
            <div className="rounded-xl border border-border/70 p-4">
              <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Transaction
              </h3>
              <DetailRow label="Reference" value={<span className="font-mono text-[10px]">{p.reference || "—"}</span>} />
              <DetailRow label="Provider" value={p.provider || "—"} />
              <DetailRow label="Created" value={formatDateTime(record.createdAt)} />
              <DetailRow label="Paid at" value={formatDateTime(p.paidAt)} />
            </div>

            <div className="rounded-xl border border-border/70 p-4">
              <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Payout & refund status
              </h3>
              <DetailRow label="Payout status" value={payoutMeta.label} />
              <DetailRow label="Payout reference" value={<span className="font-mono text-[10px]">{p.payoutReference || "—"}</span>} />
              <DetailRow label="Payout completed" value={formatDateTime(p.payoutCompletedAt)} />
              <DetailRow label="Refund status" value={refundMeta.label} />
              <DetailRow
                label="Refund reference"
                value={<span className="font-mono text-[10px]">{p.refundReference || "—"}</span>}
              />
              <DetailRow label="Refunded at" value={formatDateTime(p.refundedAt)} />
              <DetailRow
                label="Code redeemed"
                value={p.codeRedeemedAt ? formatDateTime(p.codeRedeemedAt) : "Not yet"}
              />
              {p.payoutFailureReason && (
                <div className="mt-2 rounded-lg border border-[#f0c9bc] bg-[#fbeae4] px-3 py-2 text-[11px] leading-5 text-[#8f4130]">
                  Payout issue: {p.payoutFailureReason}
                </div>
              )}
              {p.refundFailureReason && (
                <div className="mt-2 rounded-lg border border-[#f0c9bc] bg-[#fbeae4] px-3 py-2 text-[11px] leading-5 text-[#8f4130]">
                  Refund issue: {p.refundFailureReason}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-muted/30 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <CreditCard className="h-4 w-4 text-primary" /> Admin payment actions
              </h3>
              <p className="mt-1 max-w-xl text-[11px] leading-5 text-muted-foreground">
                Refunds are sent through Paystack for the collected amount
                excluding Paystack transaction and transfer fees. Payout
                retries re-initiate the vendor transfer after a failed payout.
                Actions are processed immediately and cannot be undone here.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {canRetryPayout && (
                <button
                  type="button"
                  onClick={() => setConfirmAction("retry")}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#f0d9ab] bg-[#fbf1dd] px-3 py-2 text-xs font-semibold text-[#8a5a1b] transition-colors hover:bg-[#f7e7c7] disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Retry payout
                </button>
              )}
              {canRefund && (
                <button
                  type="button"
                  onClick={() => setConfirmAction("refund")}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#f0c9bc] bg-[#fbeae4] px-3 py-2 text-xs font-semibold text-[#9a4330] transition-colors hover:bg-[#f7ddd4] disabled:opacity-50"
                >
                  <Undo2 className="h-3.5 w-3.5" /> {p.refundStatus === "failed" ? "Retry refund" : "Refund payment"}
                </button>
              )}
              {!canRefund && !canRetryPayout && (
                <span className="rounded-lg border border-border bg-card px-3 py-2 text-[11px] text-muted-foreground">
                  No admin action available for this status.
                </span>
              )}
            </div>
          </div>

          {confirmAction && (
            <div className="mt-4 rounded-xl border border-border bg-card p-4">
              {confirmAction === "refund" ? (
                <>
                  <div className="flex items-start gap-2.5 text-xs leading-5 text-foreground">
                    <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#b4553f]" />
                    <span>
                      Refund <strong>{money(refundAmount, p.currency)}</strong> to{" "}
                      <strong>{record.client}</strong>? The appointment will be cancelled
                      and the Paystack refund webhook will finalize the status.
                    </span>
                  </div>
                  <div className="mt-3">
                    <label className={labelClass}>Internal reason (optional)</label>
                    <input
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      className={inputClass}
                      placeholder="e.g. Client requested cancellation"
                      maxLength={200}
                    />
                  </div>
                </>
              ) : (
                <div className="flex items-start gap-2.5 text-xs leading-5 text-foreground">
                  <ShieldAlert className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#94601d]" />
                  <span>
                    Retry the <strong>{money(p.vendorPayout, p.currency)}</strong> payout to{" "}
                    <strong>{record.vendor.username}</strong> using the vendor&rsquo;s verified
                    payout recipient?
                  </span>
                </div>
              )}
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  disabled={busy}
                  className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={runAction}
                  disabled={busy}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-50 ${
                    confirmAction === "refund"
                      ? "bg-[#b4553f] hover:bg-[#9f4733]"
                      : "bg-primary hover:bg-primary/90"
                  }`}
                >
                  {busy ? (
                    <Spinner className="h-3.5 w-3.5" />
                  ) : confirmAction === "refund" ? (
                    <ArrowDownToLine className="h-3.5 w-3.5" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5" />
                  )}
                  {busy
                    ? "Processing…"
                    : confirmAction === "refund"
                      ? "Confirm refund"
                      : "Confirm payout retry"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

export default function PaymentsSection() {
  const [q, setQ] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [status, setStatus] = useState("");
  const [payoutStatus, setPayoutStatus] = useState("");
  const [refundStatus, setRefundStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState<PaymentsResponse | null>(null);
  const [selected, setSelected] = useState<AdminPayment | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setAppliedQ(q.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [q]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), limit: "25" });
      if (appliedQ) params.set("q", appliedQ);
      if (status) params.set("status", status);
      if (payoutStatus) params.set("payoutStatus", payoutStatus);
      if (refundStatus) params.set("refundStatus", refundStatus);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      const result = await adminApi<PaymentsResponse>(`/payments?${params.toString()}`);
      setData(result);
      setSelected((current) =>
        current ? result.items.find((item) => item._id === current._id) || current : current,
      );
    } catch (err: any) {
      setError(err?.message || "Could not load payments.");
    } finally {
      setLoading(false);
    }
  }, [page, appliedQ, status, payoutStatus, refundStatus, from, to, tick]);

  useEffect(() => {
    load();
  }, [load]);

  const resetFilters = () => {
    setQ("");
    setAppliedQ("");
    setStatus("");
    setPayoutStatus("");
    setRefundStatus("");
    setFrom("");
    setTo("");
    setPage(1);
  };

  const hasFilters = !!(q || status || payoutStatus || refundStatus || from || to);
  const summary = data?.summary;

  const onActionChanged = (record?: AdminPayment) => {
    if (record) setSelected(record);
    setTick((value) => value + 1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-[#98ae79]" />
            Payment oversight
          </div>
          <h1 className="font-display text-[2rem] font-normal leading-tight tracking-[-0.015em] text-foreground sm:text-[2.5rem]">
            Every transaction, refund and payout
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
            Follow the full Paystack lifecycle. Filter by status or date, inspect
            each fee breakdown, and issue refunds or retry failed payouts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setTick((value) => value + 1)}
          className="inline-flex items-center justify-center gap-1.5 self-start rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground lg:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: "Gross collected",
              value: money(summary.grossCollected),
              hint: `${summary.charges} charge${summary.charges === 1 ? "" : "s"} · filtered`,
            },
            {
              label: "Refunded / pending",
              value: money(summary.refundedAmount),
              hint: `${summary.refundCount} refund${summary.refundCount === 1 ? "" : "s"}`,
            },
            {
              label: "Site profit",
              value: money(summary.netProfit),
              hint: `${money(summary.platformFees)} fees − ${money(summary.transferFees)} transfer`,
              accent: true,
            },
            {
              label: "Held for vendors",
              value: money(summary.vendorPayoutHeld),
              hint: `${money(summary.vendorPayoutCompleted)} paid out`,
            },
          ].map((item) => (
            <Card
              key={item.label}
              className={`p-4 ${item.accent ? "border-primary/25 bg-secondary/45" : ""}`}
            >
              <div className="text-[10px] font-semibold uppercase tracking-[0.11em] text-muted-foreground">
                {item.label}
              </div>
              <div className={`mt-1.5 text-xl font-semibold tabular-nums tracking-[-0.015em] ${item.accent ? "text-primary" : "text-foreground"}`}>
                {item.value}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">{item.hint}</div>
            </Card>
          ))}
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="space-y-3 border-b border-border/70 p-4 sm:px-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                value={q}
                onChange={(event) => setQ(event.target.value)}
                placeholder="Search booking, client, vendor, email or Paystack reference…"
                className={`${inputClass} pl-9`}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value);
                  setPage(1);
                }}
                className={`${inputClass} w-auto`}
                aria-label="Payment status"
              >
                <option value="">All payment statuses</option>
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
                <option value="refund_pending">Refund pending</option>
                <option value="refunded">Refunded</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <select
                value={payoutStatus}
                onChange={(event) => {
                  setPayoutStatus(event.target.value);
                  setPage(1);
                }}
                className={`${inputClass} w-auto`}
                aria-label="Payout status"
              >
                <option value="">All payout statuses</option>
                <option value="not_started">Not started</option>
                <option value="pending">Pending</option>
                <option value="completed">Paid out</option>
                <option value="failed">Failed</option>
              </select>
              <select
                value={refundStatus}
                onChange={(event) => {
                  setRefundStatus(event.target.value);
                  setPage(1);
                }}
                className={`${inputClass} w-auto`}
                aria-label="Refund status"
              >
                <option value="">All refund statuses</option>
                <option value="none">No refund</option>
                <option value="pending">Refund pending</option>
                <option value="processed">Refunded</option>
                <option value="failed">Refund failed</option>
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="whitespace-nowrap">Created from</span>
              <input
                type="date"
                value={from}
                onChange={(event) => {
                  setFrom(event.target.value);
                  setPage(1);
                }}
                className={`${inputClass} w-auto`}
              />
              <span className="whitespace-nowrap">to</span>
              <input
                type="date"
                value={to}
                onChange={(event) => {
                  setTo(event.target.value);
                  setPage(1);
                }}
                className={`${inputClass} w-auto`}
              />
            </div>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="self-start rounded-lg px-2.5 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:ml-auto sm:self-auto"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="border-b border-[#f0c9bc] bg-[#fbeae4] px-5 py-3 text-xs text-[#8f4130]">
            {error}
          </div>
        )}

        {loading && !data ? (
          <div className="flex items-center justify-center gap-2 py-20 text-sm text-muted-foreground">
            <Spinner /> Loading payment ledger…
          </div>
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon={<CreditCard className="h-5 w-5" />}
            title="No transactions match these filters"
            hint={hasFilters ? "Reset or adjust the filters to see more payments." : "Payment attempts from checkout will appear here."}
          />
        ) : (
          <div className="relative overflow-x-auto">
            {loading && (
              <div className="absolute right-4 top-3 z-10 flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[10px] font-semibold text-muted-foreground shadow-sm">
                <Spinner className="h-3 w-3" /> Updating
              </div>
            )}
            <table className={`w-full min-w-[1120px] text-left text-sm ${loading ? "opacity-60" : ""}`}>
              <thead>
                <tr className="border-b border-border/70 bg-muted/30 text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                  <th className="px-5 py-3 font-semibold">Transaction</th>
                  <th className="px-3 py-3 font-semibold">Client</th>
                  <th className="px-3 py-3 font-semibold">Date</th>
                  <th className="px-3 py-3 font-semibold">Payment</th>
                  <th className="px-3 py-3 text-right font-semibold">Breakdown</th>
                  <th className="px-3 py-3 font-semibold">Payout</th>
                  <th className="px-3 py-3 font-semibold">Refund</th>
                  <th className="px-5 py-3 text-right font-semibold">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {data.items.map((record) => {
                  const p = record.payment;
                  const paymentMeta = paymentStatusMeta(p.status);
                  const payoutMeta = payoutStatusMeta(p.payoutStatus);
                  const refundMeta = refundStatusMeta(p.refundStatus);
                  return (
                    <tr
                      key={record._id}
                      className="cursor-pointer transition-colors hover:bg-secondary/25"
                      onClick={() => setSelected(record)}
                    >
                      <td className="px-5 py-3.5">
                        <div className="max-w-[200px] truncate font-semibold text-foreground">
                          {record.title}
                        </div>
                        <div className="max-w-[200px] truncate text-xs text-muted-foreground">
                          {record.vendor.username}
                        </div>
                        <div className="mt-0.5 max-w-[200px] truncate font-mono text-[10px] text-muted-foreground/80">
                          {p.reference || `ID ${record.id}`}
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="max-w-[150px] truncate font-medium text-foreground">{record.client}</div>
                        <div className="max-w-[150px] truncate text-xs text-muted-foreground">{record.email}</div>
                      </td>
                      <td className="px-3 py-3.5 text-xs text-muted-foreground">
                        <div className="font-medium text-foreground">
                          {formatDate(p.paidAt || record.createdAt)}
                        </div>
                        <div>{record.date} · {record.time}</div>
                      </td>
                      <td className="px-3 py-3.5">
                        <Badge tone={paymentMeta.tone}>{paymentMeta.label}</Badge>
                        <div className="mt-1.5 font-semibold tabular-nums text-foreground">
                          {money(p.amount, p.currency)}
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-right text-xs tabular-nums">
                        <div className="text-foreground">
                          Vendor <span className="font-semibold">{money(p.vendorPayout, p.currency)}</span>
                        </div>
                        <div className="text-primary">
                          Site fee <span className="font-semibold">{money(p.platformFee, p.currency)}</span>
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          Paystack {money(p.paystackFee + p.transferFee, p.currency)}
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <Badge tone={payoutMeta.tone}>{payoutMeta.label}</Badge>
                      </td>
                      <td className="px-3 py-3.5">
                        <Badge tone={refundMeta.tone}>{refundMeta.label}</Badge>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelected(record);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-secondary"
                        >
                          <Eye className="h-3 w-3" /> Details
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {data && !error && (
          <Pagination
            page={data.meta.page}
            pages={data.meta.pages}
            total={data.meta.total}
            onPage={(next) => setPage(next)}
          />
        )}
      </Card>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-1 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5 text-[#3f7a57]" /> Paid & payout completed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <CreditCard className="h-3.5 w-3.5" /> Paystack transaction fees are paid by clients, not deducted from platform profit
        </span>
        <span>Date filter applies to when the payment record was created.</span>
      </div>

      <PaymentDetail
        record={selected}
        onClose={() => setSelected(null)}
        onChanged={onActionChanged}
      />
    </div>
  );
}
