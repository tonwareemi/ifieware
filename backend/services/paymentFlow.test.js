import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import {
  calculateFeeBreakdown,
  calculateRefundAmount,
  refundAppointment,
} from "./paymentFlow.js";

const originalFetch = globalThis.fetch;
const originalSecret = process.env.PAYSTACK_SECRET_KEY;

beforeEach(() => {
  process.env.PAYSTACK_SECRET_KEY = "sk_test_refund";
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalSecret === undefined) delete process.env.PAYSTACK_SECRET_KEY;
  else process.env.PAYSTACK_SECRET_KEY = originalSecret;
});

function makeAppointment(payment) {
  let saves = 0;
  return {
    id: "appt_refund_1",
    userId: "vendor_1",
    title: "Consultation",
    client: "Ada",
    date: "2026-12-23",
    time: "10:00",
    status: "scheduled",
    payment: {
      status: "paid",
      reference: "ifw_ref_1",
      currency: "NGN",
      refundStatus: "none",
      ...payment,
    },
    async save() {
      saves += 1;
    },
    get saves() {
      return saves;
    },
  };
}

function mockPaystackRefund(responder) {
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({
      url: String(url),
      method: options?.method,
      body: JSON.parse(options?.body || "{}"),
      authorization: options?.headers?.Authorization,
    });
    return responder(requests.length);
  };
  return requests;
}

test("refund amount excludes Paystack transaction and transfer fees", () => {
  const breakdown = calculateFeeBreakdown(100000);
  const refund = calculateRefundAmount({
    amount: breakdown.clientTotal,
    transferFee: breakdown.transferFee,
    paystackFee: breakdown.paystackFee,
  });

  assert.ok(breakdown.transferFee > 0);
  assert.ok(breakdown.paystackFee > 0);
  assert.equal(
    refund,
    Math.round(
      (breakdown.clientTotal -
        breakdown.transferFee -
        breakdown.paystackFee) *
        100
    ) / 100
  );
  assert.equal(refund, breakdown.baseAmount);
  assert.ok(refund < breakdown.baseAmount + breakdown.paystackFee);
});

test("refund amount is the full amount when no transfer fee was charged", () => {
  assert.equal(calculateRefundAmount({ amount: 2500, transferFee: 0 }), 2500);
  assert.equal(calculateRefundAmount({ amount: 2500 }), 2500);
});

test("refund amount never goes below zero", () => {
  assert.equal(calculateRefundAmount({ amount: 100, transferFee: 150 }), 0);
  assert.equal(calculateRefundAmount({ amount: 0, transferFee: 50 }), 0);
  assert.equal(calculateRefundAmount(), 0);
});

test("refundAppointment sends Paystack the amount without Paystack fees", async () => {
  const breakdown = calculateFeeBreakdown(100000);
  const appt = makeAppointment({
    ...breakdown,
    amount: breakdown.clientTotal,
  });
  const notifyCalls = [];

  const requests = mockPaystackRefund(async () => ({
    ok: true,
    json: async () => ({
      status: true,
      data: { id: 9001, status: "processed", reference: "refund_ref_1" },
    }),
  }));

  const result = await refundAppointment(appt, "Client cancelled", {
    notify: async (...args) => notifyCalls.push(args),
  });

  assert.equal(requests.length, 1);
  assert.match(requests[0].url, /\/refund$/);
  assert.equal(requests[0].method, "POST");
  assert.equal(requests[0].authorization, "Bearer sk_test_refund");
  assert.equal(requests[0].body.transaction, "ifw_ref_1");

  const expectedRefund = breakdown.baseAmount;
  assert.equal(requests[0].body.amount, Math.round(expectedRefund * 100));
  assert.equal(
    requests[0].body.amount,
    Math.round(
      (breakdown.clientTotal -
        breakdown.transferFee -
        breakdown.paystackFee) *
        100
    )
  );
  assert.notEqual(
    requests[0].body.amount,
    Math.round((breakdown.baseAmount + breakdown.paystackFee) * 100)
  );
  assert.notEqual(
    requests[0].body.amount,
    Math.round(breakdown.clientTotal * 100)
  );

  assert.equal(appt.payment.refundAmount, expectedRefund);
  assert.equal(appt.payment.refundStatus, "processed");
  assert.equal(appt.payment.status, "refunded");
  assert.equal(appt.payment.refundReference, "9001");
  assert.ok(appt.payment.refundedAt instanceof Date);
  assert.equal(appt.status, "cancelled");
  assert.equal(appt.saves, 1);

  assert.equal(notifyCalls.length, 1);
  assert.match(notifyCalls[0][2], new RegExp(`NGN ${expectedRefund.toFixed(2)}`));
  assert.equal(result.alreadyRefunded, undefined);
  assert.equal(result.refund.status, "processed");
});

test("pending Paystack refunds keep the net refund amount and status", async () => {
  const appt = makeAppointment({
    amount: 10850,
    transferFee: 150,
    paystackFee: 200,
  });

  mockPaystackRefund(async () => ({
    ok: true,
    json: async () => ({ status: true, data: { id: 9002, status: "pending" } }),
  }));

  await refundAppointment(appt, "Client cancelled", { notify: async () => {} });

  assert.equal(appt.payment.refundAmount, 10500);
  assert.equal(appt.payment.refundStatus, "pending");
  assert.equal(appt.payment.status, "refund_pending");
  assert.equal(appt.status, "cancelled");
  assert.equal(appt.saves, 1);
});

test("failed Paystack refunds reset refundAmount and keep payment retryable", async () => {
  const appt = makeAppointment({
    amount: 10850,
    transferFee: 150,
    paystackFee: 200,
  });

  mockPaystackRefund(async () => ({
    ok: false,
    json: async () => ({ status: false, message: "Insufficient balance" }),
  }));

  await assert.rejects(
    () => refundAppointment(appt, "Client cancelled", { notify: async () => {} }),
    /Insufficient balance/
  );

  assert.equal(appt.payment.refundAmount, 0);
  assert.equal(appt.payment.refundStatus, "failed");
  assert.equal(
    appt.payment.refundFailureReason,
    "Paystack request failed: Insufficient balance"
  );
  assert.equal(appt.payment.status, "paid");
  assert.equal(appt.status, "cancelled");
  assert.equal(appt.saves, 1);
});
