import { useEffect, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Loader2, X } from "lucide-react";

export const money = (value: number | undefined | null, currency = "NGN") =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

export const compactMoney = (value: number | undefined | null) => {
  const amount = Number(value) || 0;
  if (Math.abs(amount) >= 1_000_000) return `₦${(amount / 1_000_000).toFixed(1)}m`;
  if (Math.abs(amount) >= 1_000) return `₦${Math.round(amount / 1000)}k`;
  return `₦${Math.round(amount)}`;
};

export const formatDate = (value: string | null | undefined) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

export const formatDateTime = (value: string | null | undefined) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
};

export const inputClass =
  "w-full rounded-lg border border-border bg-input-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 transition";

export const labelClass =
  "mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground";

export type Tone = "green" | "amber" | "red" | "blue" | "neutral" | "violet";

export function paymentStatusMeta(status: string): { tone: Tone; label: string } {
  switch (status) {
    case "paid":
      return { tone: "green", label: "Paid" };
    case "pending":
      return { tone: "amber", label: "Pending" };
    case "failed":
      return { tone: "red", label: "Failed" };
    case "refund_pending":
      return { tone: "amber", label: "Refund pending" };
    case "refunded":
      return { tone: "violet", label: "Refunded" };
    case "cancelled":
      return { tone: "neutral", label: "Cancelled" };
    default:
      return { tone: "neutral", label: status.replace(/_/g, " ") };
  }
}

export function payoutStatusMeta(status: string): { tone: Tone; label: string } {
  switch (status) {
    case "completed":
      return { tone: "green", label: "Paid out" };
    case "pending":
      return { tone: "amber", label: "Pending" };
    case "failed":
      return { tone: "red", label: "Failed" };
    default:
      return { tone: "neutral", label: "Not started" };
  }
}

export function refundStatusMeta(status: string): { tone: Tone; label: string } {
  switch (status) {
    case "processed":
      return { tone: "violet", label: "Refunded" };
    case "pending":
      return { tone: "amber", label: "Refund pending" };
    case "failed":
      return { tone: "red", label: "Refund failed" };
    default:
      return { tone: "neutral", label: "None" };
  }
}

const TONES: Record<Tone, string> = {
  green: "bg-[#e9f2e3] text-[#356044] border-[#cddfc3]",
  amber: "bg-[#fbf1dd] text-[#94601d] border-[#f0d9ab]",
  red: "bg-[#fbeae4] text-[#a34a36] border-[#f0c9bc]",
  blue: "bg-[#e8f0f5] text-[#37617a] border-[#c6dae7]",
  violet: "bg-[#f0ebf7] text-[#5e487a] border-[#dacfe9]",
  neutral: "bg-[#f0f2e8] text-[#65705f] border-[#dfe4d5]",
};

export function Badge({
  tone = "neutral",
  children,
  className = "",
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return <Loader2 className={`${className} animate-spin`} />;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  size = "lg",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;
  const widths = {
    sm: "max-w-md",
    md: "max-w-xl",
    lg: "max-w-3xl",
    xl: "max-w-5xl",
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#12231c]/50 p-0 backdrop-blur-[3px] sm:items-center sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`flex max-h-[94vh] w-full ${widths[size]} flex-col overflow-hidden rounded-t-2xl border border-border bg-card shadow-[0_28px_90px_-24px_rgba(18,35,28,0.5)] sm:rounded-2xl`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border/80 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 className="font-display text-2xl font-normal leading-tight tracking-[-0.01em] text-foreground">
              {title}
            </h2>
            {subtitle && (
              <div className="mt-1 text-xs leading-5 text-muted-foreground">
                {subtitle}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function Pagination({
  page,
  pages,
  total,
  onPage,
}: {
  page: number;
  pages: number;
  total: number;
  onPage: (page: number) => void;
}) {
  if (total <= 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 px-4 py-3 text-xs text-muted-foreground">
      <span>
        Page {page} of {Math.max(1, pages)} · {total} record{total === 1 ? "" : "s"}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          className="flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 font-medium transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Prev
        </button>
        <button
          type="button"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
          className="flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 font-medium transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
        >
          Next <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-border bg-card shadow-[0_18px_50px_-42px_rgba(35,76,59,0.45)] ${className}`}
    >
      {children}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  hint,
}: {
  icon?: ReactNode;
  title: string;
  hint?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      {icon && (
        <div className="mb-1 flex h-10 w-10 items-center justify-center rounded-xl bg-secondary text-primary">
          {icon}
        </div>
      )}
      <div className="text-sm font-semibold text-foreground">{title}</div>
      {hint && <div className="max-w-sm text-xs leading-5 text-muted-foreground">{hint}</div>}
    </div>
  );
}
