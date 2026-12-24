import crypto from "crypto";
import Appointment from "../models/Appointment.js";
import Settings, {
  DEFAULT_PAYOUT,
  DEFAULT_SETTINGS,
} from "../models/Settings.js";
import User from "../models/User.js";
import { sendEmail } from "./email.js";
import { buildPaymentCodeEmail } from "./emailTemplates.js";
import { sendWhatsAppMessage } from "./whatsappClient.js";
import { resolveAppointmentPhone } from "./contacts.js";
import {
  getPlatformSecretKey,
  initiatePaystackTransfer,
  refundPaystackTransaction,
} from "./payment.js";

export const PLATFORM_FEE_PERCENT = 0.015;
export const MAX_CODE_ATTEMPTS = 5;
export const CODE_VALID_AFTER_APPOINTMENT_MS = 60 * 60 * 1000;

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export async function getSettingsFor(userId) {
  let settings = await Settings.findOne({ userId });
  if (!settings) {
    settings = await Settings.create({
      userId,
      ...DEFAULT_SETTINGS,
      payout: { ...DEFAULT_PAYOUT },
    });
    return settings;
  }

  // Normalize legacy payment settings (e.g. old provider credentials/currency)
  // to the central platform Paystack model.
  let needsSave = false;
  if (
    settings.minNoticeDays === undefined ||
    settings.minNoticeDays === null ||
    !Number.isFinite(Number(settings.minNoticeDays)) ||
    Number(settings.minNoticeDays) < 0
  ) {
    settings.minNoticeDays = 2;
    needsSave = true;
  }
  if (!settings.payout) {
    settings.payout = { ...DEFAULT_PAYOUT };
    needsSave = true;
  }
  if (!settings.payments) {
    settings.payments = {
      enabled: false,
      amount: 0,
      currency: "NGN",
      providers: [{ type: "paystack", enabled: true, sandbox: true }],
    };
    needsSave = true;
  } else {
    if (settings.payments.currency !== "NGN") {
      settings.payments.currency = "NGN";
      needsSave = true;
    }
    const providers = settings.payments.providers || [];
    const needsProviderReset =
      providers.length !== 1 ||
      providers[0]?.type !== "paystack" ||
      providers[0]?.enabled !== true ||
      Object.prototype.hasOwnProperty.call(
        providers[0]?.toObject?.() || providers[0] || {},
        "secretKey"
      );
    if (needsProviderReset) {
      settings.payments.providers = [
        { type: "paystack", enabled: true, sandbox: true },
      ];
      needsSave = true;
    }
  }
  if (needsSave) await settings.save();
  return settings;
}

// ─── Fee calculation ─────────────────────────────────────────────────────────
// Client pays:
//   base amount + Paystack transaction fee + Paystack transfer fee.
// The 1.5% platform fee is deducted from the vendor's payout:
//   vendor payout = base amount − 1.5% platform fee.
//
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

export function calculatePaystackTransactionFee(chargeAmount) {
  const amount = Math.max(0, Number(chargeAmount) || 0);
  if (amount <= 0) return 0;
  const flat =
    amount < PAYSTACK_LOCAL_FLAT_FEE_THRESHOLD ? 0 : PAYSTACK_LOCAL_FLAT_FEE;
  return round2(
    Math.min(PAYSTACK_LOCAL_FEE_CAP, amount * PAYSTACK_LOCAL_RATE + flat)
  );
}

export function calculatePaystackTransferFee(amount) {
  const value = Math.max(0, Number(amount) || 0);
  if (value <= 0) return 0;
  let fee = value <= 5000 ? 10 : value <= 50000 ? 25 : 50;
  if (value >= PAYSTACK_TRANSFER_STAMP_DUTY_THRESHOLD) {
    fee += PAYSTACK_TRANSFER_STAMP_DUTY;
  }
  return round2(fee);
}

export function calculateFeeBreakdown(inputAmount) {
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

  // Gross the Paystack transaction fee up so the client covers the fee
  // charged on the total amount. The client is not charged the platform fee.
  let paystackFee = calculatePaystackTransactionFee(
    baseAmount + transferFee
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

// ─── Verification code encryption/hash helpers ───────────────────────────────

function getCodeKey() {
  const source =
    process.env.CODE_ENCRYPTION_KEY ||
    process.env.PAYSTACK_SECRET_KEY ||
    "ifieware-local-code-key";
  return crypto.createHash("sha256").update(String(source)).digest();
}

export function encryptCode(code) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getCodeKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(String(code), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}.${tag.toString("base64")}.${encrypted.toString("base64")}`;
}

export function decryptCode(payload) {
  if (!payload) return "";
  try {
    const [ivB64, tagB64, dataB64] = String(payload).split(".");
    if (!ivB64 || !tagB64 || !dataB64) return "";
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      getCodeKey(),
      Buffer.from(ivB64, "base64")
    );
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    return Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return "";
  }
}

export function hashCode(code) {
  return crypto
    .createHmac("sha256", getCodeKey())
    .update(String(code || "").trim())
    .digest("hex");
}

function matchesCodeHash(code, storedHash) {
  if (!code || !storedHash) return false;
  const expected = Buffer.from(hashCode(code), "hex");
  const received = Buffer.from(String(storedHash), "hex");
  return (
    expected.length === received.length &&
    crypto.timingSafeEqual(expected, received)
  );
}

function generateClientCode() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, "0");
}

async function generateUniqueClientCode() {
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const candidate = generateClientCode();
    const duplicate = await Appointment.exists({
      "payment.codeHash": hashCode(candidate),
    });
    if (!duplicate) return candidate;
  }
  return generateClientCode();
}

export function appointmentStartDate(appt) {
  return new Date(`${appt.date}T${appt.time}:00`);
}

export function computeCodeExpiry(appt) {
  return new Date(
    appointmentStartDate(appt).getTime() + CODE_VALID_AFTER_APPOINTMENT_MS
  );
}

// ─── Code delivery ───────────────────────────────────────────────────────────

async function deliverCodeToClient(appt, code) {
  const expiry = appt.payment?.codeExpiresAt
    ? new Date(appt.payment.codeExpiresAt)
    : computeCodeExpiry(appt);
  const expiryLabel = expiry.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  const { subject, text, html } = buildPaymentCodeEmail(appt, code);

  const phone = await resolveAppointmentPhone(appt);
  const whatsappPromise = phone
    ? sendWhatsAppMessage(
        phone,
        `Your booking code for ${appt.title} is ${code}. Give it to your vendor at your appointment. Valid until ${expiryLabel}.`
      ).catch((err) => ({
        sent: false,
        error: err?.message || "WhatsApp service request failed",
      }))
    : Promise.resolve({ sent: false, skipped: "no phone number provided" });

  // Await both channels before returning. On serverless hosts (Vercel) the
  // function can freeze as soon as the HTTP response is sent, so a
  // fire-and-forget WhatsApp request may never reach the WhatsApp service.
  const [emailResult, whatsappResult] = await Promise.all([
    sendEmail({ to: appt.email, subject, text, html }),
    whatsappPromise,
  ]);

  if (!emailResult.sent) {
    console.warn(`Booking code email not sent for ${appt.id}:`, emailResult.error);
  }
  if (phone && !whatsappResult?.sent) {
    console.warn(
      `Booking code WhatsApp not sent for ${appt.id}:`,
      whatsappResult?.error || "Unknown error"
    );
  }
}

async function notifyVendor(appt, subject, message) {
  try {
    const settings = await getSettingsFor(appt.userId);
    const vendor = await User.findOne({ id: appt.userId });
    if (!vendor) return;
    const notifications = settings?.notifications || DEFAULT_SETTINGS.notifications;
    const tasks = [];
    if (notifications.emailReminders && vendor.email) {
      tasks.push(
        sendEmail({
          to: vendor.email,
          subject,
          text: message,
          html: `<p>${message.replace(/\n/g, "<br />")}</p>`,
        }).then((result) => {
          if (!result.sent) {
            console.warn("Vendor email notification failed:", result.error);
          }
        })
      );
    }
    if (notifications.whatsappNotifications && vendor.phoneNumber) {
      tasks.push(
        sendWhatsAppMessage(vendor.phoneNumber, message).then((result) => {
          if (!result.sent) {
            console.warn(
              "Vendor WhatsApp notification failed:",
              result.error || "Unknown error"
            );
          }
        })
      );
    }
    const settled = await Promise.allSettled(tasks);
    for (const outcome of settled) {
      if (outcome.status === "rejected") {
        console.warn("Vendor notification failed:", outcome.reason?.message || outcome.reason);
      }
    }
  } catch (error) {
    console.warn("Vendor notification error:", error.message);
  }
}

// ─── Mark paid + issue code ─────────────────────────────────────────────────

function extractPaystackTransactionFee(transaction) {
  if (!transaction || typeof transaction !== "object") return null;
  const raw = Number(transaction.fees);
  if (!Number.isFinite(raw) || raw < 0) return null;
  // Paystack returns transaction amounts and fees in kobo.
  return round2(raw / 100);
}

export async function markAppointmentPaidByReference(
  reference,
  paystackTransaction = null
) {
  if (!reference) return null;
  const appt = await Appointment.findOne({ "payment.reference": reference });
  if (!appt) return null;
  const actualPaystackFee = extractPaystackTransactionFee(paystackTransaction);

  if (appt.status === "cancelled") {
    // Payment arrived after cancellation (e.g. abandoned checkout completed
    // late). Refund it instead of issuing a code.
    try {
      await refundAppointment(appt, "Appointment was cancelled before payment completed");
    } catch (error) {
      console.warn("Refund after late payment failed:", error.message);
    }
    return { appt, code: null };
  }

  if (
    ["paid", "refund_pending", "refunded"].includes(appt.payment?.status) &&
    appt.payment?.codeEncrypted
  ) {
    if (
      actualPaystackFee !== null &&
      appt.payment.paystackFee !== actualPaystackFee
    ) {
      appt.payment.paystackFee = actualPaystackFee;
      await appt.save();
    }
    return {
      appt,
      code: decryptCode(appt.payment.codeEncrypted),
      alreadyProcessed: true,
    };
  }

  const code = await generateUniqueClientCode();
  const issuedAt = new Date();
  const codeExpiresAt = computeCodeExpiry(appt);
  const update = {
    "payment.status": "paid",
    "payment.paidAt": appt.payment?.paidAt || issuedAt,
    "payment.codeHash": hashCode(code),
    "payment.codeEncrypted": encryptCode(code),
    "payment.codeIssuedAt": issuedAt,
    "payment.codeExpiresAt": codeExpiresAt,
    "payment.codeAttempts": 0,
    "payment.refundFailureReason": null,
  };
  if (actualPaystackFee !== null) {
    update["payment.paystackFee"] = actualPaystackFee;
  }

  const updated = await Appointment.findOneAndUpdate(
    {
      _id: appt._id,
      "payment.status": { $in: ["pending", "failed", "not_required"] },
      "payment.codeHash": null,
    },
    { $set: update },
    { new: true }
  );

  if (!updated) {
    const fresh = await Appointment.findById(appt._id);
    return {
      appt: fresh,
      code: decryptCode(fresh?.payment?.codeEncrypted),
      alreadyProcessed: true,
    };
  }

  await deliverCodeToClient(updated, code);
  return { appt: updated, code, alreadyProcessed: false };
}

export async function markAppointmentFailedByReference(reference) {
  if (!reference) return null;
  const appt = await Appointment.findOne({
    "payment.reference": reference,
    "payment.status": "pending",
  });
  if (!appt) return null;
  appt.payment.status = "failed";
  // A failed payment must release the slot, just like an unpaid cancellation.
  appt.status = "cancelled";
  await appt.save();
  return appt;
}

// ─── Payouts — vendor enters client code ────────────────────────────────────

async function startPayout(appt, settings) {
  const payout = settings?.payout;
  if (!payout?.recipientCode) {
    throw new Error(
      "Add and verify your payout bank account in Settings before verifying codes."
    );
  }
  const secretKey = getPlatformSecretKey();
  if (!secretKey) {
    throw new Error("Paystack is not configured on the server.");
  }
  const reference = `payout_${appt.id}_${Date.now()}`;
  const amount = Number(appt.payment.vendorPayout || appt.payment.baseAmount || 0);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Vendor payout amount is invalid.");
  }

  appt.payment.payoutRecipientCode = payout.recipientCode;
  appt.payment.payoutReference = reference;
  appt.payment.payoutFailureReason = null;
  appt.payment.payoutStatus = "pending";
  await appt.save();

  try {
    const transfer = await initiatePaystackTransfer({
      secretKey,
      amount,
      recipient: payout.recipientCode,
      reference,
      reason: `Appointment payout: ${appt.title}`,
    });
    appt.payment.payoutTransferCode = transfer?.transfer_code || null;
    const transferStatus = String(transfer?.status || "").toLowerCase();
    if (transferStatus === "success" || transferStatus === "completed") {
      appt.payment.payoutStatus = "completed";
      appt.payment.payoutCompletedAt = new Date();
    } else if (transferStatus === "failed" || transferStatus === "reversed") {
      appt.payment.payoutStatus = "failed";
      appt.payment.payoutFailureReason =
        transfer?.failure_message || transfer?.reason || "Transfer failed";
    } else {
      appt.payment.payoutStatus = "pending";
    }
    await appt.save();
    return { transfer, appt };
  } catch (error) {
    appt.payment.payoutStatus = "failed";
    appt.payment.payoutFailureReason = error.message;
    await appt.save();
    throw error;
  }
}

export async function verifyAppointmentCode(appt, rawCode) {
  const code = String(rawCode || "").trim();
  const p = appt.payment || {};

  if (appt.status === "cancelled") {
    return { ok: false, status: 400, message: "This appointment was cancelled." };
  }
  if (p.codeRedeemedAt) {
    return {
      ok: false,
      status: 409,
      message: "This code has already been verified.",
      appt,
    };
  }
  if (p.status === "refunded" || p.status === "refund_pending") {
    return {
      ok: false,
      status: 400,
      message: "This appointment has been refunded and the code is no longer valid.",
      appt,
    };
  }
  if (p.status !== "paid" || !p.codeHash) {
    return {
      ok: false,
      status: 400,
      message: "This appointment has not been paid yet, so there is no code to verify.",
      appt,
    };
  }
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, status: 400, message: "Enter the 6-digit client code.", appt };
  }
  if ((p.codeAttempts || 0) >= MAX_CODE_ATTEMPTS) {
    return {
      ok: false,
      status: 429,
      message: "Too many incorrect attempts. Please contact support.",
      appt,
    };
  }

  const expiresAt = p.codeExpiresAt
    ? new Date(p.codeExpiresAt)
    : computeCodeExpiry(appt);
  if (Date.now() > expiresAt.getTime()) {
    return {
      ok: false,
      status: 400,
      message: "This verification code has expired.",
      appt,
    };
  }

  if (!matchesCodeHash(code, p.codeHash)) {
    appt.payment.codeAttempts = (p.codeAttempts || 0) + 1;
    await appt.save();
    const remaining = Math.max(0, MAX_CODE_ATTEMPTS - appt.payment.codeAttempts);
    return {
      ok: false,
      status: 400,
      message:
        remaining > 0
          ? `Incorrect code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
          : "Too many incorrect attempts. Please contact support.",
      attemptsRemaining: remaining,
      appt,
    };
  }

  const settings = await getSettingsFor(appt.userId);
  if (!settings?.payout?.recipientCode) {
    return {
      ok: false,
      status: 400,
      message:
        "Add and verify your payout bank account in Settings before verifying codes.",
      appt,
    };
  }

  const redeemed = await Appointment.findOneAndUpdate(
    {
      _id: appt._id,
      "payment.status": "paid",
      "payment.codeRedeemedAt": null,
    },
    {
      $set: {
        "payment.codeRedeemedAt": new Date(),
        "payment.payoutStatus": "pending",
        "payment.payoutRecipientCode": settings.payout.recipientCode,
        "payment.payoutFailureReason": null,
      },
    },
    { new: true }
  );
  if (!redeemed) {
    return {
      ok: false,
      status: 409,
      message: "This code has already been verified.",
      appt,
    };
  }

  try {
    const result = await startPayout(redeemed, settings);
    const completed = result.appt.payment.payoutStatus === "completed";
    return {
      ok: true,
      status: 200,
      appt: result.appt,
      payoutStatus: result.appt.payment.payoutStatus,
      message: completed
        ? "Code verified and vendor payout completed."
        : "Code verified. Vendor payout is being processed.",
    };
  } catch (error) {
    return {
      ok: true,
      status: 200,
      appt: redeemed,
      payoutStatus: "failed",
      message: `Code verified, but the payout could not be started: ${error.message}`,
    };
  }
}

export async function retryAppointmentPayout(appt) {
  const p = appt.payment || {};
  if (p.status !== "paid") {
    return { ok: false, status: 400, message: "This appointment is not paid.", appt };
  }
  if (!p.codeRedeemedAt) {
    return { ok: false, status: 400, message: "Verify the client code first.", appt };
  }
  if (p.payoutStatus === "completed") {
    return { ok: false, status: 409, message: "Payout already completed.", appt };
  }
  if (p.payoutStatus === "pending") {
    return {
      ok: false,
      status: 409,
      message: "Payout is already pending confirmation from Paystack.",
      appt,
    };
  }
  if (p.payoutStatus !== "failed") {
    return { ok: false, status: 400, message: "Payout has not been started.", appt };
  }
  const settings = await getSettingsFor(appt.userId);
  try {
    const result = await startPayout(appt, settings);
    return {
      ok: true,
      status: 200,
      appt: result.appt,
      payoutStatus: result.appt.payment.payoutStatus,
      message:
        result.appt.payment.payoutStatus === "completed"
          ? "Payout completed."
          : "Payout retry submitted.",
    };
  } catch (error) {
    return {
      ok: false,
      status: 502,
      message: `Payout retry failed: ${error.message}`,
      appt,
    };
  }
}

export async function handleTransferWebhook(data, eventName) {
  const reference = data?.reference ? String(data.reference) : "";
  const transferCode = data?.transfer_code ? String(data.transfer_code) : "";
  if (!reference && !transferCode) return null;

  const query = [];
  if (reference) query.push({ "payment.payoutReference": reference });
  if (transferCode) query.push({ "payment.payoutTransferCode": transferCode });
  const appt = await Appointment.findOne({ $or: query });
  if (!appt) return null;

  const status = String(data.status || "").toLowerCase();
  if (eventName === "transfer.success" || status === "success") {
    appt.payment.payoutStatus = "completed";
    appt.payment.payoutCompletedAt = new Date();
    appt.payment.payoutFailureReason = null;
  } else if (eventName === "transfer.failed" || status === "failed") {
    appt.payment.payoutStatus = "failed";
    appt.payment.payoutFailureReason =
      data.failure_message || data.reason || "Paystack transfer failed";
  } else if (eventName === "transfer.reversed" || status === "reversed") {
    appt.payment.payoutStatus = "failed";
    appt.payment.payoutFailureReason = "Transfer was reversed by Paystack";
  } else {
    return appt;
  }
  await appt.save();
  return appt;
}

// ─── Refunds ─────────────────────────────────────────────────────────────────

// Paystack transaction and transfer fees are not taken by the platform, so
// they are not returned to the client when a payment is refunded. Refunding
// the remaining amount leaves the client with the booking amount back.
export function calculateRefundAmount(payment = {}) {
  const amount = round2(payment.amount);
  if (amount <= 0) return 0;
  const transferFee = Math.max(0, round2(payment.transferFee));
  const paystackFee = Math.max(0, round2(payment.paystackFee));
  return Math.max(0, round2(amount - transferFee - paystackFee));
}

export async function refundAppointment(
  appt,
  reason = "Booking refund",
  { notify = notifyVendor } = {}
) {
  const p = appt.payment || {};
  if (p.refundStatus === "pending" || p.refundStatus === "processed") {
    return { appt, alreadyRefunded: true };
  }
  if (!p.reference) {
    throw new Error("No Paystack transaction reference is available to refund.");
  }
  const secretKey = getPlatformSecretKey();
  if (!secretKey) {
    throw new Error("Paystack is not configured on the server.");
  }
  const amount = calculateRefundAmount(p);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Invalid refund amount.");
  }

  try {
    const refund = await refundPaystackTransaction({
      secretKey,
      transaction: p.reference,
      amount,
    });
    const refundStatusRaw = String(refund?.status || "").toLowerCase();
    const processed =
      refundStatusRaw === "processed" || refundStatusRaw === "success";
    p.refundReference =
      refund?.id != null
        ? String(refund.id)
        : String(refund?.reference || p.reference);
    p.refundStatus = processed ? "processed" : "pending";
    p.refundAmount = amount;
    p.refundFailureReason = null;
    if (processed) {
      p.status = "refunded";
      p.refundedAt = new Date();
    } else {
      p.status = "refund_pending";
    }
    appt.status = "cancelled";
    await appt.save();
    await notify(
      appt,
      "Appointment cancelled & refund initiated",
      `Appointment "${appt.title}" with ${appt.client} on ${appt.date} at ${appt.time} was cancelled. Reason: ${reason}. A refund of ${p.currency || "NGN"} ${amount.toFixed(2)} has been initiated for the client.`
    );
    return { appt, refund };
  } catch (error) {
    p.refundStatus = "failed";
    p.refundAmount = 0;
    p.refundFailureReason = error.message;
    // Keep the appointment cancelled and the payment marked paid so the
    // refund can be retried from the client account or the expiry sweep.
    p.status = "paid";
    appt.status = "cancelled";
    await appt.save();
    throw error;
  }
}

export async function handleRefundWebhook(data, eventName) {
  const refundId = data?.id != null ? String(data.id) : "";
  const reference =
    data?.transaction?.reference ||
    data?.transaction_reference ||
    data?.reference ||
    "";
  const query = [];
  if (refundId) query.push({ "payment.refundReference": refundId });
  if (reference) query.push({ "payment.reference": String(reference) });
  if (!query.length) return null;
  const appt = await Appointment.findOne({ $or: query });
  if (!appt) return null;

  const status = String(data?.status || "").toLowerCase();
  if (eventName === "refund.processed" || status === "processed" || status === "success") {
    appt.payment.refundStatus = "processed";
    appt.payment.status = "refunded";
    const webhookAmount = Number(data?.amount);
    if (
      !(Number(appt.payment.refundAmount) > 0) &&
      Number.isFinite(webhookAmount) &&
      webhookAmount > 0
    ) {
      appt.payment.refundAmount = round2(webhookAmount / 100);
    }
    appt.payment.refundedAt = new Date();
    appt.payment.refundFailureReason = null;
    appt.status = "cancelled";
  } else if (eventName === "refund.failed" || status === "failed") {
    appt.payment.refundStatus = "failed";
    appt.payment.refundFailureReason =
      data?.reason || data?.message || "Refund failed";
    // Allow the client retry route and the expiry sweep to try again.
    if (
      appt.payment.status === "refund_pending" ||
      appt.payment.status === "refunded"
    ) {
      appt.payment.status = "paid";
    }
  } else {
    return appt;
  }
  await appt.save();
  return appt;
}

// ─── Client cancellation rules ───────────────────────────────────────────────

export function canClientCancel(appt, now = new Date()) {
  if (!appt) return { ok: false, reason: "Appointment not found." };
  if (appt.status === "cancelled") {
    return { ok: false, reason: "This appointment is already cancelled." };
  }
  const p = appt.payment || {};
  if (p.codeRedeemedAt || p.payoutStatus === "pending" || p.payoutStatus === "completed") {
    return {
      ok: false,
      reason: "The code has already been verified. Please contact the vendor.",
    };
  }
  if (p.refundStatus === "pending" || p.refundStatus === "processed") {
    return { ok: false, reason: "A refund has already been initiated." };
  }
  if (now.getTime() >= appointmentStartDate(appt).getTime()) {
    return {
      ok: false,
      reason:
        "Appointments can only be cancelled before their start time. If the vendor does not verify your code, you will be refunded automatically 1 hour after the appointment time.",
    };
  }
  return { ok: true };
}

export async function cancelAppointmentByClient(appt, now = new Date()) {
  const check = canClientCancel(appt, now);
  if (!check.ok) {
    return { ok: false, status: 400, message: check.reason, appt };
  }
  const p = appt.payment || {};
  if (p.status === "paid" && p.reference) {
    try {
      const result = await refundAppointment(appt, "Cancelled by client");
      return {
        ok: true,
        status: 200,
        appt: result.appt,
        message: "Appointment cancelled and refund initiated.",
      };
    } catch (error) {
      return {
        ok: true,
        status: 200,
        appt,
        refundFailed: true,
        message: `Appointment cancelled, but the refund could not be started: ${error.message}. You can retry the refund from your account.`,
      };
    }
  }

  appt.status = "cancelled";
  if (p.status === "pending") p.status = "cancelled";
  await appt.save();
  await notifyVendor(
    appt,
    "Appointment cancelled by client",
    `Appointment "${appt.title}" with ${appt.client} on ${appt.date} at ${appt.time} was cancelled by the client.`
  );
  return {
    ok: true,
    status: 200,
    appt,
    message: "Appointment cancelled.",
  };
}

// ─── Expired codes → automatic refund ────────────────────────────────────────

export async function processExpiredAppointments(now = new Date()) {
  const due = await Appointment.find({
    "payment.status": "paid",
    "payment.codeRedeemedAt": null,
    "payment.codeExpiresAt": { $lte: now },
    "payment.refundStatus": { $nin: ["pending", "processed"] },
  });
  let processed = 0;
  for (const appt of due) {
    try {
      await refundAppointment(
        appt,
        "Verification code expired 1 hour after the appointment time"
      );
      processed += 1;
    } catch (error) {
      console.error(
        `Auto-refund failed for appointment ${appt.id}:`,
        error.message
      );
    }
  }
  return processed;
}
