import type { PaymentBreakdown } from "../types";

export const PLATFORM_FEE_PERCENT = 0.015;

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export function calculatePlatformNet(fees: {
  platformFee?: number | null;
  transferFee?: number | null;
}) {
  // Paystack transaction fees are paid by the client and are not deducted
  // from the platform's earnings.
  return round2(
    (Number(fees.platformFee) || 0) - (Number(fees.transferFee) || 0),
  );
}

// Paystack Nigeria published pricing (checked December 2026):
// - Local transactions: 1.5% + ₦100, with the ₦100 waived under ₦2,500,
//   capped at ₦2,000.
//   https://support.paystack.com/en/articles/2130306
// - Transfers: ₦10 up to ₦5,000; ₦25 for ₦5,001–₦50,000; ₦50 above
//   ₦50,000; plus ₦50 stamp duty for transfers of ₦10,000 and above.
//   https://support.paystack.com/en/articles/2130370

const PAYSTACK_LOCAL_RATE = 0.015;
const PAYSTACK_LOCAL_FLAT_FEE = 100;
const PAYSTACK_LOCAL_FLAT_FEE_THRESHOLD = 2500;
const PAYSTACK_LOCAL_FEE_CAP = 2000;
const PAYSTACK_TRANSFER_STAMP_DUTY = 50;
const PAYSTACK_TRANSFER_STAMP_DUTY_THRESHOLD = 10000;

export function calculatePaystackTransactionFee(chargeAmount: number) {
  const amount = Math.max(0, Number(chargeAmount) || 0);
  if (amount <= 0) return 0;
  const flat =
    amount < PAYSTACK_LOCAL_FLAT_FEE_THRESHOLD ? 0 : PAYSTACK_LOCAL_FLAT_FEE;
  return round2(
    Math.min(PAYSTACK_LOCAL_FEE_CAP, amount * PAYSTACK_LOCAL_RATE + flat),
  );
}

export function calculatePaystackTransferFee(amount: number) {
  const value = Math.max(0, Number(amount) || 0);
  if (value <= 0) return 0;
  let fee = value <= 5000 ? 10 : value <= 50000 ? 25 : 50;
  if (value >= PAYSTACK_TRANSFER_STAMP_DUTY_THRESHOLD) {
    fee += PAYSTACK_TRANSFER_STAMP_DUTY;
  }
  return round2(fee);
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
  const vendorPayout = round2(baseAmount - platformFee);
  const transferFee = calculatePaystackTransferFee(vendorPayout);

  let paystackFee = calculatePaystackTransactionFee(
    baseAmount + transferFee,
  );
  for (let i = 0; i < 5; i += 1) {
    const total = round2(baseAmount + paystackFee + transferFee);
    const next = calculatePaystackTransactionFee(total);
    if (next === paystackFee) break;
    paystackFee = next;
  }
  const clientTotal = round2(baseAmount + paystackFee + transferFee);
  return {
    baseAmount,
    platformFee,
    platformFeePercent: PLATFORM_FEE_PERCENT,
    paystackFee,
    transferFee,
    clientTotal,
    vendorPayout,
  };
}
