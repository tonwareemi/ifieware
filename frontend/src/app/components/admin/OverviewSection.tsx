import { useCallback, useEffect, useState } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarRange,
  Info,
  RefreshCw,
  TrendingUp,
  Users,
} from "lucide-react";
import { adminApi } from "../../lib/adminAuth";
import type { AdminOverview } from "./types";
import {
  Badge,
  Card,
  EmptyState,
  Spinner,
  compactMoney,
  formatDate,
  formatDateTime,
  money,
  paymentStatusMeta,
} from "./ui";

const PRESETS = [
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "90d", label: "90 days" },
  { id: "12m", label: "12 months" },
];

function Delta({
  current,
  previous,
  label = "vs previous period",
}: {
  current: number;
  previous: number;
  label?: string;
}) {
  if (!previous) {
    return (
      <span className="text-[11px] text-muted-foreground">
        {current > 0 ? "No previous-period baseline" : "No activity yet"}
      </span>
    );
  }
  const change = ((current - previous) / Math.abs(previous)) * 100;
  const up = change >= 0;
  return (
    <span
      className={`inline-flex items-center gap-1 text-[11px] font-semibold ${up ? "text-[#3f7a57]" : "text-[#b4553f]"}`}
    >
      {up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      {Math.abs(change).toFixed(1)}% <span className="font-normal text-muted-foreground">{label}</span>
    </span>
  );
}

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-border bg-card px-3.5 py-3 text-xs shadow-xl">
      <div className="mb-2 font-semibold text-foreground">{label}</div>
      <div className="space-y-1.5">
        {payload.map((entry: any) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-6">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color || entry.fill }}
              />
              {entry.name}
            </span>
            <span className="font-semibold tabular-nums text-foreground">
              {money(entry.value)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function OverviewSection() {
  const [rangeKey, setRangeKey] = useState("30d");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (rangeKey === "custom") {
        if (customFrom) params.set("from", customFrom);
        if (customTo) params.set("to", customTo);
        if (!customFrom && !customTo) params.set("range", "30d");
      } else {
        params.set("range", rangeKey);
      }
      const result = await adminApi<AdminOverview>(`/overview?${params.toString()}`);
      setData(result);
    } catch (err: any) {
      setError(err?.message || "Could not load platform overview.");
    } finally {
      setLoading(false);
    }
  }, [rangeKey, customFrom, customTo, tick]);

  useEffect(() => {
    load();
  }, [load]);

  const summary = data?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-[#98ae79]" />
            Platform overview
          </div>
          <h1 className="font-display text-[2rem] font-normal leading-tight tracking-[-0.015em] text-foreground sm:text-[2.5rem]">
            Payments, profit & growth
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
            Net profit is platform fees earned minus Paystack transfer fees.
            Paystack transaction fees are paid by clients and are not deducted
            from platform profit. Refunds reduce the period in which the payment
            was collected.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex flex-wrap rounded-xl border border-border bg-card p-1">
            {PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setRangeKey(preset.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  rangeKey === preset.id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
                }`}
              >
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setRangeKey("custom")}
              className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                rangeKey === "custom"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
              }`}
            >
              <CalendarRange className="h-3.5 w-3.5" /> Custom
            </button>
          </div>
          <button
            type="button"
            onClick={() => setTick((value) => value + 1)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>
      </div>

      {rangeKey === "custom" && (
        <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              From
            </label>
            <input
              type="date"
              value={customFrom}
              onChange={(event) => setCustomFrom(event.target.value)}
              className="w-full rounded-lg border border-border bg-input-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
            />
          </div>
          <div className="flex-1">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              To
            </label>
            <input
              type="date"
              value={customTo}
              onChange={(event) => setCustomTo(event.target.value)}
              className="w-full rounded-lg border border-border bg-input-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
            />
          </div>
          <div className="text-xs text-muted-foreground sm:pb-2">
            Leave both empty for the last 30 days.
          </div>
        </Card>
      )}

      {error && (
        <Card className="border-[#f0c9bc] bg-[#fbeae4] p-4 text-sm text-[#8f4130]">{error}</Card>
      )}

      {loading && !data ? (
        <div className="flex items-center justify-center gap-2 py-24 text-sm text-muted-foreground">
          <Spinner /> Calculating platform performance…
        </div>
      ) : !data || !summary ? (
        <Card>
          <EmptyState
            icon={<TrendingUp className="h-5 w-5" />}
            title="No overview data yet"
            hint="Once vendors start collecting payments, profit and payout metrics will appear here."
          />
        </Card>
      ) : (
        <>
          {/* Hero metrics */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="relative overflow-hidden rounded-2xl bg-primary p-5 text-primary-foreground shadow-[0_24px_60px_-32px_rgba(35,76,59,0.7)] sm:col-span-2 xl:col-span-1">
              <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full border border-white/10" />
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#b9cda8]">
                  Net profit
                </span>
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-[#d9e4cf]">
                  {summary.profitMarginPercent.toFixed(2)}% margin
                </span>
              </div>
              <div className="mt-4 font-display text-[2.5rem] font-normal leading-none tracking-[-0.02em] text-[#fffef7]">
                {money(summary.netProfit)}
              </div>
              <div className="mt-4">
                <Delta current={summary.netProfit} previous={data.previous.netProfit} />
              </div>
            </div>

            <Card className="p-5">
              <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Net collected
              </div>
              <div className="mt-3 text-[1.65rem] font-semibold tracking-[-0.02em] text-foreground">
                {money(summary.netCollected)}
              </div>
              <div className="mt-3">
                <Delta current={summary.netCollected} previous={data.previous.netCollected} />
              </div>
              <div className="mt-3 text-[11px] text-muted-foreground">
                {summary.grossCollected > 0
                  ? `${money(summary.refundedAmount)} refunded out of ${money(summary.grossCollected)} collected`
                  : "No successful charges in this period"}
              </div>
            </Card>

            <Card className="p-5">
              <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Platform fees earned
              </div>
              <div className="mt-3 text-[1.65rem] font-semibold tracking-[-0.02em] text-foreground">
                {money(summary.platformFees)}
              </div>
              <div className="mt-3">
                <Delta current={summary.platformFees} previous={data.previous.platformFees} />
              </div>
              <div className="mt-3 text-[11px] text-muted-foreground">
                {summary.effectivePaidCount} paid booking{summary.effectivePaidCount === 1 ? "" : "s"} ·{" "}
                {summary.refundCount} refund{summary.refundCount === 1 ? "" : "s"}
              </div>
            </Card>

            <Card className="p-5">
              <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Held for vendors
              </div>
              <div className="mt-3 text-[1.65rem] font-semibold tracking-[-0.02em] text-foreground">
                {money(summary.vendorPayoutHeld)}
              </div>
              <div className="mt-3 text-[11px] text-muted-foreground">
                {money(summary.vendorPayoutCompleted)} paid out ·{" "}
                {summary.pendingPayoutCount} transfer{summary.pendingPayoutCount === 1 ? "" : "s"} pending
              </div>
              {summary.failedPayoutCount > 0 && (
                <div className="mt-2">
                  <Badge tone="red">
                    {summary.failedPayoutCount} payout{summary.failedPayoutCount === 1 ? "" : "s"} failed
                  </Badge>
                </div>
              )}
            </Card>
          </div>

          {/* Chart + profit breakdown */}
          <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
            <Card className="p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-[1.45rem] font-normal text-foreground">
                    Collections & profit
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Net collected against profit earned in each{" "}
                    {data.range.granularity === "month" ? "month" : "day"}.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#3f6b52]" /> Net collected
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-sm bg-[#d3b28a]" /> Net profit
                  </span>
                </div>
              </div>
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={data.series} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="collectedFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#3f6b52" stopOpacity={0.28} />
                        <stop offset="100%" stopColor="#3f6b52" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#e3e7da" />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 11, fill: "#7b8674" }}
                      minTickGap={24}
                    />
                    <YAxis
                      yAxisId="left"
                      tickLine={false}
                      axisLine={false}
                      width={58}
                      tick={{ fontSize: 10, fill: "#7b8674" }}
                      tickFormatter={(value) => compactMoney(value)}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tickLine={false}
                      axisLine={false}
                      width={48}
                      tick={{ fontSize: 10, fill: "#a08a67" }}
                      tickFormatter={(value) => compactMoney(value)}
                    />
                    <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(233, 239, 223, 0.45)" }} />
                    <Legend
                      wrapperStyle={{ fontSize: 11, color: "#7b8674", paddingTop: 8 }}
                    />
                    <Area
                      yAxisId="left"
                      type="monotone"
                      dataKey="netCollected"
                      name="Net collected"
                      stroke="#3f6b52"
                      strokeWidth={2}
                      fill="url(#collectedFill)"
                    />
                    <Bar
                      yAxisId="right"
                      dataKey="netProfit"
                      name="Net profit"
                      fill="#d3b28a"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={18}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-5 sm:p-6">
              <h2 className="font-display text-[1.45rem] font-normal text-foreground">
                Profit calculation
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Every line comes from the fee breakdown stored on each payment.
              </p>
              <div className="mt-5 space-y-1 text-sm">
                <div className="flex items-center justify-between gap-4 py-1.5">
                  <span className="text-muted-foreground">Gross collected</span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {money(summary.grossCollected)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-1.5">
                  <span className="text-muted-foreground">Refunds & pending refunds</span>
                  <span className="font-semibold tabular-nums text-[#b4553f]">
                    − {money(summary.refundedAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 border-t border-border/70 py-2.5">
                  <span className="font-semibold text-foreground">Net collected</span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {money(summary.netCollected)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-1.5">
                  <span className="text-muted-foreground">Vendor payout obligation</span>
                  <span className="font-semibold tabular-nums text-[#b4553f]">
                    − {money(summary.vendorPayoutObligation)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 border-t border-border/70 py-2.5">
                  <span className="font-semibold text-foreground">Platform fees earned (1.5%)</span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {money(summary.grossProfit)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-1.5">
                  <span className="text-muted-foreground">
                    Paystack transfer fee
                    <span className="mt-0.5 block text-[10px] text-muted-foreground/80">
                      Transaction {money(summary.paystackFees)} paid by clients · not deducted
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums text-[#b4553f]">
                    − {money(summary.transferFees)}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-4 rounded-xl bg-secondary/70 px-3.5 py-3.5">
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-primary">
                    <TrendingUp className="h-4 w-4" /> Net profit
                  </span>
                  <span className="font-display text-[1.65rem] font-normal leading-none text-primary">
                    {money(summary.netProfit)}
                  </span>
                </div>
              </div>
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-border/70 bg-muted/50 px-3 py-2.5 text-[11px] leading-5 text-muted-foreground">
                <Info className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                <span>
                  Net profit subtracts only Paystack transfer fees from the
                  platform fee earned. Paystack transaction fees are paid by
                  clients and are not deducted. Costs shown come from the stored
                  payment breakdown. Refunds are applied against the collection
                  period.
                </span>
              </div>
            </Card>
          </div>

          {/* Top vendors + recent payments */}
          <div className="grid gap-4 xl:grid-cols-[1.1fr_1.4fr]">
            <Card className="overflow-hidden">
              <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-5 sm:px-6">
                <div>
                  <h2 className="font-display text-[1.4rem] font-normal text-foreground">
                    Top vendors by profit
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Platform fees minus Paystack transfer fees per vendor in this period.
                  </p>
                </div>
                <Badge tone="green">
                  <Users className="h-3 w-3" /> {data.platform.vendors} vendors
                </Badge>
              </div>
              {data.topVendors.length === 0 ? (
                <EmptyState title="No vendor earnings yet" hint="Paid bookings will rank vendors here." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-sm">
                    <thead>
                      <tr className="border-y border-border/70 bg-muted/40 text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                        <th className="px-5 py-2.5 font-semibold sm:px-6">Vendor</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Paid</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Net volume</th>
                        <th className="px-5 py-2.5 text-right font-semibold sm:px-6">Site profit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {data.topVendors.map((vendor) => (
                        <tr key={vendor.userId} className="transition-colors hover:bg-secondary/25">
                          <td className="px-5 py-3 sm:px-6">
                            <div className="font-semibold text-foreground">{vendor.username}</div>
                            <div className="text-xs text-muted-foreground">{vendor.email || vendor.userId}</div>
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-muted-foreground">
                            {vendor.paidCount}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-foreground">
                            {money(vendor.netVolume)}
                          </td>
                          <td className="px-5 py-3 text-right font-semibold tabular-nums text-primary sm:px-6">
                            {money(vendor.netProfit)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card className="overflow-hidden">
              <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-5 sm:px-6">
                <div>
                  <h2 className="font-display text-[1.4rem] font-normal text-foreground">
                    Latest payment activity
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Most recently updated transactions across the platform.
                  </p>
                </div>
                <Badge tone="neutral">
                  {data.platform.clients} clients · {data.platform.appointments} bookings
                </Badge>
              </div>
              {data.recentPayments.length === 0 ? (
                <EmptyState title="No payment activity yet" hint="Checkout attempts and paid bookings will show up here." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead>
                      <tr className="border-y border-border/70 bg-muted/40 text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                        <th className="px-5 py-2.5 font-semibold sm:px-6">Booking</th>
                        <th className="px-3 py-2.5 font-semibold">Vendor</th>
                        <th className="px-3 py-2.5 font-semibold">Status</th>
                        <th className="px-5 py-2.5 text-right font-semibold sm:px-6">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {data.recentPayments.map((record) => {
                        const meta = paymentStatusMeta(record.payment.status);
                        return (
                          <tr key={record._id} className="transition-colors hover:bg-secondary/25">
                            <td className="px-5 py-3 sm:px-6">
                              <div className="max-w-[190px] truncate font-semibold text-foreground">
                                {record.title}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {record.client} · {formatDate(record.payment.paidAt || record.createdAt)}
                              </div>
                            </td>
                            <td className="px-3 py-3 text-xs text-muted-foreground">
                              <div className="max-w-[130px] truncate font-medium text-foreground">
                                {record.vendor.username}
                              </div>
                              <div className="max-w-[130px] truncate">{record.vendor.email}</div>
                            </td>
                            <td className="px-3 py-3">
                              <Badge tone={meta.tone}>{meta.label}</Badge>
                            </td>
                            <td className="px-5 py-3 text-right font-semibold tabular-nums text-foreground sm:px-6">
                              {money(record.payment.amount)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-muted-foreground">
            <span>
              Showing {formatDateTime(data.range.from)} – {formatDateTime(data.range.to)}
            </span>
            <span>All amounts in Nigerian Naira (₦), stored from Paystack NGN payments.</span>
          </div>
        </>
      )}
    </div>
  );
}
