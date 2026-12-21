import type { PaymentProvider, PaymentProviderType } from "../types";

export const PAYMENT_PROVIDER_META: Record<
  PaymentProviderType,
  { label: string; sub: string }
> = {
  paystack: {
    label: "Paystack",
    sub: "Secure card, bank transfer & USSD checkout — NGN",
  },
};

export function emptyProvider(type: PaymentProviderType): PaymentProvider {
  return { type, enabled: true, sandbox: true };
}

export const DEFAULT_CURRENCY = "NGN";
export const PLATFORM_FEE_PERCENT = 0.015;
export const DEFAULT_MIN_NOTICE_DAYS = 2;

export function normalizeMinNoticeDays(
  value: unknown,
  fallback = DEFAULT_MIN_NOTICE_DAYS,
) {
  if (value === undefined || value === null || value === "") return fallback;
  const days = Number(value);
  if (!Number.isFinite(days)) return fallback;
  return Math.max(0, Math.min(365, Math.floor(days)));
}
