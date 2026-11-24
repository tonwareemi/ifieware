import crypto from "crypto";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function timestamp() {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

function hmacSha256Hex(key, data) {
  return crypto.createHmac("sha256", key).update(data).digest("hex");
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
  if (!payments || !payments.enabled || !(Number(payments.amount) > 0)) {
    return { enabled: false, amount: 0, currency: "", providers: [] };
  }
  const providers = (payments.providers || [])
    .filter((p) => p.enabled && p.type === "2checkout")
    .map((p) => ({
      type: "2checkout",
      configured: !!(p.merchantCode && p.secretKey),
    }))
    .filter((p) => p.configured);
  return {
    enabled: providers.length > 0,
    amount: Number(payments.amount),
    currency: payments.currency || "USD",
    providers,
  };
}

// ─── 2Checkout / Verifone (REST API v6, hosted checkout session) ─────────────

async function createTwoCheckoutPayment({ appt, provider, settings }) {
  const { merchantCode, secretKey, sandbox } = provider;
  if (!merchantCode || !secretKey) {
    throw new Error("2Checkout is not fully configured (merchant code / secret key missing)");
  }
  // REST API v6 lives on api.2checkout.com; test orders are controlled from
  // your 2Checkout account (or by enabling test mode there) rather than a
  // separate API base.
  const apiBase = sandbox ? "https://sandbox.2checkout.com" : "https://api.2checkout.com";

  const dateTime = timestamp();
  const hash = hmacSha256Hex(secretKey, `${merchantCode}:${dateTime}`);
  const authHeader = `${merchantCode}:${dateTime}:${hash}`;

  const orderPayload = {
    Country: "US",
    Currency: settings.payments.currency || "USD",
    Language: "en",
    CustomerIP: "127.0.0.1",
    Source: "Scheduly",
    LocalTime: dateTime,
    BillingDetails: {
      FirstName: (appt.client || "Client").split(" ")[0],
      LastName: (appt.client || "").split(" ").slice(1).join(" ") || "-",
      Email: appt.email,
      CountryCode: "US",
    },
    Items: [
      {
        Name: appt.title,
        Description: `Appointment on ${appt.date} at ${appt.time}`,
        Quantity: 1,
        IsDynamic: true,
        Tangible: false,
        PriceType: "GROSS",
        Price: { Type: "GROSS", Value: Number(settings.payments.amount), Currency: settings.payments.currency || "USD" },
      },
    ],
    PaymentMethod: { PaymentMethod: "CC" },
  };

  const orderRes = await fetch(`${apiBase}/rest/6.0/orders`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-Avangate-Authentication": authHeader,
    },
    body: JSON.stringify(orderPayload),
  });
  const orderData = await orderRes.json();
  if (!orderRes.ok) {
    throw new Error(
      `2Checkout order failed: ${orderData?.message || orderData?.error || orderRes.status}`
    );
  }

  const refNo = orderData.RefNo;
  const sessionRes = await fetch(`${apiBase}/rest/6.0/sessions/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-Avangate-Authentication": authHeader,
    },
    body: JSON.stringify({ OrderReference: refNo, Currency: settings.payments.currency || "USD" }),
  });
  const sessionData = await sessionRes.json();
  if (!sessionRes.ok) {
    throw new Error(
      `2Checkout session failed: ${sessionData?.message || sessionData?.error || sessionRes.status}`
    );
  }

  const checkoutUrl =
    `${sessionData.CheckoutUrlRoot}?${sessionData.CheckoutUrlParams}` +
    `${sessionData.CheckoutUrlParams ? "&" : ""}signature=${sessionData.CheckoutUrlSign}`;

  return { reference: String(refNo), checkoutUrl };
}

// ─── Entry point ─────────────────────────────────────────────────────────────

export async function createPaymentForAppointment({ appt, providerType, settings }) {
  const provider = getProvider(settings, providerType || "2checkout");
  if (!provider || provider.type !== "2checkout") {
    throw new Error("2Checkout is not configured");
  }
  const result = await createTwoCheckoutPayment({ appt, provider, settings });
  return {
    provider: "2checkout",
    reference: result.reference,
    checkoutUrl: result.checkoutUrl || null,
  };
}

// ─── 2Checkout IPN signature validation ──────────────────────────────────────

export function validateTwoCheckoutIpn(body, secretKey) {
  // Per 2Checkout docs: HASH = MD5 of every received field value concatenated
  // in the order received + the secret key, compared against the HASH field.
  const receivedHash = body.HASH || body.hash;
  if (!receivedHash) return false;
  const concat =
    Object.keys(body)
      .filter((k) => k.toUpperCase() !== "HASH")
      .sort()
      .map((k) => body[k])
      .join("") + secretKey;
  const expected = crypto.createHash("md5").update(concat).digest("hex");
  return expected.toLowerCase() === String(receivedHash).toLowerCase();
}
