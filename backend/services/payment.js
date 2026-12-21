import crypto from "crypto";

const PAYSTACK_BASE_URL = "https://api.paystack.co";

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function getPlatformSecretKey() {
  return String(process.env.PAYSTACK_SECRET_KEY || "").trim();
}

export function isPlatformPaystackConfigured() {
  return !!getPlatformSecretKey();
}

export function getProvider(settings, type) {
  const providers = settings?.payments?.providers || [];
  return (
    providers.find((p) => p.type === type && p.enabled !== false) ||
    providers.find((p) => p.type === type) ||
    null
  );
}

// Public-safe config for the client booking page: no secrets leave the server.
export function sanitizePublicPayments(settings) {
  const payments = settings?.payments;
  const platformConfigured = isPlatformPaystackConfigured();
  const base = {
    platformConfigured,
    feePercent: 0.015,
    currency: "NGN",
    providers: [{ type: "paystack", configured: platformConfigured }],
  };
  if (!payments || !payments.enabled) {
    return { ...base, enabled: false, amount: 0 };
  }
  return {
    ...base,
    enabled: true,
    amount: Number(payments.amount) || 0,
  };
}

async function paystackRequest(secretKey, path, options = {}) {
  if (!secretKey) {
    throw new Error("Paystack is not configured (PAYSTACK_SECRET_KEY missing)");
  }
  const res = await fetch(`${PAYSTACK_BASE_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(options.headers || {}),
    },
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok || data?.status === false) {
    throw new Error(
      `Paystack request failed: ${data?.message || data?.error || res.status}`
    );
  }
  return data?.data;
}

// ─── Paystack Transaction API ─────────────────────────────────────────────────

export async function initializePaystackTransaction({
  secretKey,
  email,
  amount,
  reference,
  callbackUrl,
  metadata,
}) {
  const payload = {
    email,
    // Paystack expects the amount in the lowest currency subunit (kobo for NGN).
    amount: Math.max(1, Math.round(Number(amount) * 100)),
    currency: "NGN",
    reference,
    metadata: metadata || {},
  };
  if (callbackUrl) payload.callback_url = callbackUrl;

  return paystackRequest(secretKey, "/transaction/initialize", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function verifyPaystackTransaction(secretKey, reference) {
  return paystackRequest(
    secretKey,
    `/transaction/verify/${encodeURIComponent(reference)}`,
    { method: "GET" }
  );
}

// ─── Refunds, transfers and payout accounts ───────────────────────────────────

export async function refundPaystackTransaction({
  secretKey,
  transaction,
  amount,
}) {
  const payload = { transaction };
  if (amount != null) payload.amount = Math.round(Number(amount) * 100);
  return paystackRequest(secretKey, "/refund", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function listPaystackBanks(secretKey) {
  return paystackRequest(secretKey, "/bank?country=nigeria&currency=NGN", {
    method: "GET",
  });
}

export async function resolvePaystackAccount({
  secretKey,
  accountNumber,
  bankCode,
}) {
  const query = new URLSearchParams({
    account_number: String(accountNumber),
    bank_code: String(bankCode),
  });
  return paystackRequest(secretKey, `/bank/resolve?${query.toString()}`, {
    method: "GET",
  });
}

export async function createPaystackTransferRecipient({
  secretKey,
  name,
  accountNumber,
  bankCode,
}) {
  return paystackRequest(secretKey, "/transferrecipient", {
    method: "POST",
    body: JSON.stringify({
      type: "nuban",
      name,
      account_number: String(accountNumber),
      bank_code: String(bankCode),
      currency: "NGN",
    }),
  });
}

export async function initiatePaystackTransfer({
  secretKey,
  amount,
  recipient,
  reference,
  reason,
}) {
  return paystackRequest(secretKey, "/transfer", {
    method: "POST",
    body: JSON.stringify({
      source: "balance",
      amount: Math.max(1, Math.round(Number(amount) * 100)),
      recipient,
      reference,
      reason: reason || "Appointment payout",
      currency: "NGN",
    }),
  });
}

// ─── Entry point ─────────────────────────────────────────────────────────────

export async function createPaymentForAppointment({
  appt,
  settings,
  amount,
  items,
  callbackUrl,
}) {
  const secretKey = getPlatformSecretKey();
  if (!secretKey) {
    throw new Error(
      "Paystack is not configured. Set PAYSTACK_SECRET_KEY on the server."
    );
  }

  const value = Number(amount ?? settings?.payments?.amount ?? 0);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error("Payment amount must be greater than 0");
  }

  const reference = `ifw_${String(appt.id || Date.now())}_${crypto
    .randomBytes(4)
    .toString("hex")}`;
  const metadata = {
    appointmentId: appt.id,
    userId: appt.userId,
    clientId: appt.clientId || null,
    client: appt.client,
    title: appt.title,
    baseAmount: appt.payment?.baseAmount ?? value,
    platformFee: appt.payment?.platformFee ?? 0,
    clientTotal: value,
    services: Array.isArray(items)
      ? items.map((item) => ({
          id: item.id,
          name: item.name,
          quantity: item.quantity,
        }))
      : [],
  };

  const transaction = await initializePaystackTransaction({
    secretKey,
    email: appt.email,
    amount: value,
    reference,
    callbackUrl,
    metadata,
  });

  if (!transaction?.authorization_url) {
    throw new Error("Paystack did not return a checkout URL");
  }

  return {
    provider: "paystack",
    reference: transaction.reference || reference,
    checkoutUrl: transaction.authorization_url,
  };
}

// ─── Paystack webhook signature validation ────────────────────────────────────

export function validatePaystackSignature(rawBody, signature, secretKey) {
  if (!rawBody || !signature || !secretKey) return false;
  const expected = crypto
    .createHmac("sha512", secretKey)
    .update(rawBody)
    .digest("hex");
  const received = String(signature);
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
