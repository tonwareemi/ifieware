import type { PaymentBreakdown } from "../types";

export const PLATFORM_FEE_PERCENT = 0.03;

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

function estimatePaystackTransactionFee(chargeAmount: number) {
  const amount = Math.max(0, Number(chargeAmount) || 0);
  const raw = amount <= 2500 ? amount * 0.015 : amount * 0.015 + 100;
  return round2(Math.min(2000, raw));
}

function estimatePaystackTransferFee(amount: number) {
  const value = Number(amount) || 0;
  if (value <= 5000) return 10;
  if (value <= 50000) return 25;
  return 50;
}

// Keep in sync with backend/services/paymentFlow.js calculateFeeBreakdown.
export function calculateFeeBreakdown(inputAmount: number): PaymentBreakdown {
  const baseAmount = Math.max(0, round2(inputAmount));
  if (baseAmount <= 0) {
    return {
      baseAmount: 0,
      platformFee: 0,
      platformFeePercent: PLATFORM_FEE_PERCENT,
      paystackFee: 0,
      transferFee: 0,
      clientTotal: 0,
      vendorPayout: 0,
    };
  }
  const platformFee = round2(baseAmount * PLATFORM_FEE_PERCENT);
  const transferFee = estimatePaystackTransferFee(baseAmount);

  let paystackFee = estimatePaystackTransactionFee(
    baseAmount + platformFee + transferFee,
  );
  for (let i = 0; i < 5; i += 1) {
    const total = round2(
      baseAmount + platformFee + paystackFee + transferFee,
    );
    const next = estimatePaystackTransactionFee(total);
    if (next === paystackFee) break;
    paystackFee = next;
  }
  const clientTotal = round2(
    baseAmount + platformFee + paystackFee + transferFee,
  );
  return {
    baseAmount,
    platformFee,
    platformFeePercent: PLATFORM_FEE_PERCENT,
    paystackFee,
    transferFee,
    clientTotal,
    vendorPayout: baseAmount,
  };
}
