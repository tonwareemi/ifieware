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
export const PLATFORM_FEE_PERCENT = 0.03;
