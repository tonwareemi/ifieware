import express from "express";
import Appointment from "../models/Appointment.js";
import Settings from "../models/Settings.js";
import {
  createPaystackTransferRecipient,
  createPaymentForAppointment,
  getPlatformSecretKey,
  isPlatformPaystackConfigured,
  listPaystackBanks,
  resolvePaystackAccount,
  sanitizePublicPayments,
  validatePaystackSignature,
  verifyPaystackTransaction,
} from "../services/payment.js";
import {
  calculateFeeBreakdown,
  decryptCode,
  getSettingsFor,
  handleRefundWebhook,
  handleTransferWebhook,
  markAppointmentFailedByReference,
  markAppointmentPaidByReference,
} from "../services/paymentFlow.js";
import {
  optionalClientAuth,
  requireClientAuth,
} from "../middleware/clientAuth.js";
import { normalizeServices, toPlain, toPlainArray } from "../utils.js";

const paymentsRouter = express.Router();

let banksCache = { banks: [], expiresAt: 0 };

// Build the chargeable cart from the owner's catalog. Client-supplied prices
// are never trusted: only the service id and quantity are used.
function buildCart(catalog, requestedItems) {
  if (!Array.isArray(requestedItems)) return [];
  const merged = new Map();
  for (const raw of requestedItems) {
    const id = String(raw?.id ?? "").trim();
    const name = String(raw?.name ?? "").trim().toLowerCase();
    const service =
      (id && catalog.find((item) => item.id === id)) ||
      (name &&
        catalog.find((item) => item.name.toLowerCase() === name)) ||
      null;
    if (!service) continue;

    const quantity = Math.min(
      99,
      Math.max(1, Math.floor(Number(raw?.quantity) || 0))
    );
    const existing = merged.get(service.id);
    merged.set(service.id, {
      id: service.id,
      name: service.name,
      price: service.price,
      quantity: (existing?.quantity || 0) + quantity,
    });
  }
  return [...merged.values()];
}

function summariseCart(items) {
  if (!items.length) return "";
  if (items.length === 1) {
    return items[0].quantity > 1
      ? `${items[0].name} ×${items[0].quantity}`
      : items[0].name;
  }
  const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
  return `${items[0].name} + ${totalQuantity - items[0].quantity} more`;
}

function addDaysToDateString(dateStr, days) {
  const date = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function sanitizeVendorAppointment(appt) {
  const obj = toPlain(appt);
  if (obj?.payment) {
    delete obj.payment.codeHash;
    delete obj.payment.codeEncrypted;
  }
  return obj;
}

// Public-safe payment config for the client booking page (no secrets).
paymentsRouter.get("/config/:userId", async (req, res) => {
  const { userId } = req.params;
  try {
    const settings = await getSettingsFor(userId);
    res.status(200).json(sanitizePublicPayments(settings));
  } catch (error) {
    console.error("Error fetching payment config:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Paystack bank list for vendor payout setup.
paymentsRouter.get("/banks", async (_req, res) => {
  try {
    if (!isPlatformPaystackConfigured()) {
      return res.status(503).json({
        error:
          "Paystack is not configured on the server. Ask the platform owner to set PAYSTACK_SECRET_KEY.",
      });
    }
    if (banksCache.expiresAt > Date.now() && banksCache.banks.length) {
      return res.status(200).json(banksCache.banks);
    }
    const banks = await listPaystackBanks(getPlatformSecretKey());
    const simplified = (Array.isArray(banks) ? banks : [])
      .map((b) => ({ code: String(b.code), name: String(b.name) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    banksCache = {
      banks: simplified,
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
    };
    res.status(200).json(simplified);
  } catch (error) {
    console.error("Error fetching Paystack banks:", error.message);
    res.status(502).json({ error: error.message || "Could not load banks" });
  }
});

// Vendor saves payout bank account. Backend resolves the account name and
// creates a Paystack transfer recipient on the central platform account.
paymentsRouter.put("/payout/:userId", async (req, res) => {
  const { userId } = req.params;
  const { bankCode, bankName, accountNumber } = req.body || {};
  const cleanAccount = String(accountNumber || "").replace(/\s+/g, "");
  if (!bankCode || !/^\d{10}$/.test(cleanAccount)) {
    return res.status(400).json({
      error: "Select a bank and enter a valid 10-digit account number.",
    });
  }
  if (!isPlatformPaystackConfigured()) {
    return res.status(503).json({
      error:
        "Paystack is not configured on the server. Ask the platform owner to set PAYSTACK_SECRET_KEY.",
    });
  }
  try {
    const secretKey = getPlatformSecretKey();
    const settings = await getSettingsFor(userId);
    // Reuse an existing recipient when bank/account details did not change.
    if (
      settings.payout?.recipientCode &&
      settings.payout.bankCode === String(bankCode) &&
      settings.payout.accountNumber === cleanAccount
    ) {
      return res.status(200).json({
        payout: settings.payout,
        alreadyVerified: true,
      });
    }

    const resolved = await resolvePaystackAccount({
      secretKey,
      accountNumber: cleanAccount,
      bankCode,
    });
    const accountName = String(resolved?.account_name || "").trim();
    if (!accountName) {
      return res.status(400).json({
        error: "Paystack could not resolve that account number.",
      });
    }
    const recipient = await createPaystackTransferRecipient({
      secretKey,
      name: accountName,
      accountNumber: cleanAccount,
      bankCode,
    });
    if (!recipient?.recipient_code) {
      return res.status(502).json({
        error: "Paystack did not return a transfer recipient code.",
      });
    }

    settings.payout = {
      bankCode: String(bankCode),
      bankName: String(bankName || resolved?.bank_name || ""),
      accountNumber: cleanAccount,
      accountName,
      recipientCode: recipient.recipient_code,
      verifiedAt: new Date(),
    };
    await settings.save();
    res.status(200).json({ payout: settings.payout });
  } catch (error) {
    console.error("Payout setup error:", error.message);
    res.status(400).json({ error: error.message || "Could not verify bank account" });
  }
});

// Creates the appointment and initiates payment in one step.
// Requires a signed-in Google client account.
paymentsRouter.post("/checkout", requireClientAuth, async (req, res) => {
  const {
    title,
    date,
    time,
    duration,
    phone,
    type,
    color,
    notes,
    items: requestedItems,
    userId,
  } = req.body || {};
  if (!title || !date || !time || !duration || !type || !color || !userId) {
    return res.status(400).json({
      success: false,
      message: "All required fields must be provided",
    });
  }
  const clientName = req.client.name || req.client.email;
  const clientEmail = req.client.email;
  if (!clientName || !clientEmail) {
    return res.status(400).json({
      success: false,
      message: "Your Google account needs a name and email address.",
    });
  }

  try {
    const settings = await getSettingsFor(userId);
    const noticeValue = Number(settings.minNoticeDays);
    const noticeDays = Number.isFinite(noticeValue)
      ? Math.max(0, Math.min(365, Math.floor(noticeValue)))
      : 2;
    const earliestDate = addDaysToDateString(
      new Date().toISOString().slice(0, 10),
      noticeDays
    );
    if (
      earliestDate &&
      /^\d{4}-\d{2}-\d{2}$/.test(String(date)) &&
      String(date) < earliestDate
    ) {
      return res.status(400).json({
        success: false,
        message: `Bookings must be made at least ${noticeDays} day${noticeDays === 1 ? "" : "s"} ahead. Please choose a later date.`,
      });
    }

    const existing = await Appointment.findOne({
      userId,
      date,
      time,
      status: { $ne: "cancelled" },
    });
    if (existing) {
      return res
        .status(409)
        .json({ success: false, message: "Time slot not available" });
    }

    const payConfig = sanitizePublicPayments(settings);
    const bookingMode = settings.bookingMode || "booking";
    const catalog = normalizeServices(settings.services);

    // In Booking mode with a configured service menu, clients book from the
    // catalog and pay for the services in their cart.
    const cartItems =
      bookingMode === "booking" ? buildCart(catalog, requestedItems) : [];

    if (bookingMode === "booking" && catalog.length > 0 && !cartItems.length) {
      return res.status(400).json({
        success: false,
        message: "Select at least one service",
      });
    }

    const servicesTotal =
      Math.round(
        cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100
      ) / 100;
    const baseAmount =
      cartItems.length > 0 ? servicesTotal : Number(payConfig.amount) || 0;
    const paymentRequired = payConfig.enabled && baseAmount > 0;
    const breakdown = paymentRequired
      ? calculateFeeBreakdown(baseAmount)
      : {
          baseAmount: 0,
          platformFee: 0,
          platformFeePercent: 0.015,
          paystackFee: 0,
          transferFee: 0,
          clientTotal: 0,
          vendorPayout: 0,
        };

    if (paymentRequired && !payConfig.platformConfigured) {
      return res.status(503).json({
        success: false,
        message:
          "Payments are not configured by the vendor yet. Please try again later or contact the vendor.",
      });
    }

    const resolvedTitle = cartItems.length ? summariseCart(cartItems) : title;
    const currency = "NGN";

    const id = Date.now().toString();
    const appt = await Appointment.create({
      id,
      clientId: req.client.id,
      title: resolvedTitle,
      date,
      time,
      duration,
      client: clientName,
      email: clientEmail,
      phone: phone || req.client.phone || "",
      type,
      color,
      notes: notes || "",
      services: cartItems,
      userId,
      status: "scheduled",
      payment: {
        status: paymentRequired ? "pending" : "not_required",
        provider: null,
        amount: breakdown.clientTotal,
        currency,
        baseAmount: breakdown.baseAmount,
        platformFee: breakdown.platformFee,
        platformFeePercent: breakdown.platformFeePercent,
        paystackFee: breakdown.paystackFee,
        transferFee: breakdown.transferFee,
        vendorPayout: breakdown.vendorPayout,
        reference: null,
        checkoutUrl: null,
      },
    });

    const allAppts = await Appointment.find({ userId }).sort({ createdAt: 1 });

    if (!paymentRequired) {
      return res.status(201).json({
        appointments: allAppts.map(sanitizeVendorAppointment),
        appointmentId: id,
        paymentRequired: false,
        paymentStatus: "not_required",
        amount: 0,
        currency,
        breakdown,
        services: cartItems,
      });
    }

    try {
      const frontendOrigin =
        req.get("origin") ||
        process.env.FRONTEND_URL ||
        "http://localhost:5173";
      const callbackUrl = `${frontendOrigin.replace(/\/$/, "")}/book/${userId}?appt=${encodeURIComponent(id)}`;
      const result = await createPaymentForAppointment({
        appt: toPlain(appt),
        settings: toPlain(settings),
        amount: breakdown.clientTotal,
        items: cartItems,
        callbackUrl,
      });
      appt.payment.provider = result.provider;
      appt.payment.reference = result.reference;
      appt.payment.checkoutUrl = result.checkoutUrl;
      await appt.save();

      return res.status(201).json({
        appointments: (
          await Appointment.find({ userId }).sort({ createdAt: 1 })
        ).map(sanitizeVendorAppointment),
        appointmentId: id,
        paymentRequired: true,
        paymentStatus: "pending",
        provider: result.provider,
        reference: result.reference,
        checkoutUrl: result.checkoutUrl,
        amount: breakdown.clientTotal,
        currency,
        breakdown,
        services: cartItems,
      });
    } catch (payError) {
      console.error("Payment initiation failed:", payError);
      appt.payment.status = "failed";
      appt.status = "cancelled";
      await appt.save();
      return res.status(502).json({
        success: false,
        appointmentId: id,
        message:
          "Appointment saved but payment could not be started: " +
          payError.message,
      });
    }
  } catch (e) {
    console.error("Error during checkout:", e);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Status polling for the client page after redirecting back from checkout.
paymentsRouter.get(
  "/status/:userId/:appointmentId",
  optionalClientAuth,
  async (req, res) => {
    const { userId, appointmentId } = req.params;
    try {
      let appt = await Appointment.findOne({ userId, id: appointmentId });
      if (!appt) return res.status(404).json({ error: "Appointment not found" });

      // If the webhook hasn't arrived yet, verify the transaction directly
      // with Paystack so the booking page can confirm payment while polling.
      if (
        appt.payment?.status === "pending" &&
        appt.payment?.provider === "paystack" &&
        appt.payment?.reference &&
        isPlatformPaystackConfigured()
      ) {
        try {
          const verified = await verifyPaystackTransaction(
            getPlatformSecretKey(),
            String(appt.payment.reference)
          );
          if (verified?.status === "success") {
            await markAppointmentPaidByReference(
              String(appt.payment.reference),
              verified
            );
            appt = await Appointment.findById(appt._id);
          } else if (verified?.status === "failed") {
            await markAppointmentFailedByReference(
              String(appt.payment.reference)
            );
            appt = await Appointment.findById(appt._id);
          }
        } catch (verifyError) {
          console.warn("Paystack verification failed:", verifyError.message);
        }
      }

      const ownerUid =
        req.clientClaims?.user_id || req.clientClaims?.sub || null;
      const isOwner = !!ownerUid && appt.clientId === ownerUid;
      const p = appt.payment || {};

      res.status(200).json({
        id: appt.id,
        status: appt.status,
        paymentStatus: p.status || "not_required",
        provider: p.provider || null,
        checkoutUrl: p.checkoutUrl || null,
        amount: p.amount || 0,
        currency: p.currency || "NGN",
        breakdown: {
          baseAmount: p.baseAmount || 0,
          platformFee: p.platformFee || 0,
          platformFeePercent: p.platformFeePercent ?? 0.015,
          paystackFee: p.paystackFee || 0,
          transferFee: p.transferFee || 0,
          clientTotal: p.amount || 0,
          vendorPayout: p.vendorPayout || 0,
        },
        payoutStatus: p.payoutStatus || "not_started",
        refundStatus: p.refundStatus || "none",
        refundAmount: p.refundAmount || 0,
        code:
          isOwner && p.codeEncrypted ? decryptCode(p.codeEncrypted) : null,
        codeIssuedAt: p.codeIssuedAt || null,
        codeExpiresAt: p.codeExpiresAt || null,
        codeRedeemedAt: p.codeRedeemedAt || null,
        refundedAt: p.refundedAt || null,
        title: appt.title,
        date: appt.date,
        time: appt.time,
        duration: appt.duration,
        client: appt.client,
        email: appt.email,
        type: appt.type,
        notes: appt.notes || "",
        services: toPlain(appt).services || [],
      });
    } catch (error) {
      console.error("Error fetching payment status:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  }
);

// ─── Webhooks ────────────────────────────────────────────────────────────────

// Central Paystack webhook — set this URL in your Paystack dashboard:
// https://<your-api-host>/payments/webhook/paystack
paymentsRouter.post(
  ["/webhook/paystack", "/webhook/paystack/:userId"],
  async (req, res) => {
    const signature = req.get("x-paystack-signature");
    const secretKey = getPlatformSecretKey();
    try {
      if (
        !secretKey ||
        !validatePaystackSignature(req.rawBody, signature, secretKey)
      ) {
        return res.status(400).send("Invalid signature");
      }

      const event = req.body || {};
      const eventName = String(event.event || "");
      const data = event.data || {};

      if (eventName === "charge.success" && data.status === "success") {
        const result = await markAppointmentPaidByReference(
          String(data.reference || ""),
          data
        );
        console.log(
          `Paystack charge.success for ${data.reference}: appointment ${result?.appt?.id || "not found"}`
        );
      } else if (
        eventName === "charge.failed" ||
        (eventName.startsWith("charge.") && data.status === "failed")
      ) {
        await markAppointmentFailedByReference(String(data.reference || ""));
        console.log(`Paystack charge failed for ${data.reference}`);
      } else if (eventName.startsWith("transfer.")) {
        const appt = await handleTransferWebhook(data, eventName);
        if (appt) {
          console.log(
            `Paystack ${eventName} for payout ${data.reference}: ${appt.payment.payoutStatus}`
          );
        }
      } else if (eventName.startsWith("refund.")) {
        const appt = await handleRefundWebhook(data, eventName);
        if (appt) {
          console.log(
            `Paystack ${eventName}: refund ${appt.payment.refundStatus}`
          );
        }
      }

      res.status(200).json({ received: true });
    } catch (error) {
      console.error("Paystack webhook error:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  }
);

// Keep a small export for tests that want to inspect appointment output.
export { sanitizeVendorAppointment };

export default paymentsRouter;
