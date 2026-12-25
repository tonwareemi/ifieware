import express from "express";
import mongoose from "mongoose";
import Appointment from "../models/Appointment.js";
import Client from "../models/Client.js";
import Settings, {
  DEFAULT_PAYOUT,
  DEFAULT_SETTINGS,
} from "../models/Settings.js";
import User from "../models/User.js";
import { requireAdminAuth } from "../middleware/adminAuth.js";
import {
  calculateRefundAmount,
  getSettingsFor,
  refundAppointment,
  retryAppointmentPayout,
} from "../services/paymentFlow.js";
import { normalizeServices, toPlain } from "../utils.js";
import { getEmailConfigError, sendEmail } from "../services/email.js";
import {
  applyTemplate,
  buildEmailDocument,
  buildEmailText,
  htmlToText,
  isValidEmail,
  normalizeRecipients,
  sanitizeEmailHtml,
} from "../services/adminEmail.js";

const adminRouter = express.Router();
adminRouter.use(requireAdminAuth);

const PAID_STATUSES = ["paid", "refund_pending", "refunded"];
const PAYMENT_STATUSES = [
  "not_required",
  "pending",
  "paid",
  "failed",
  "refund_pending",
  "refunded",
  "cancelled",
];
const PAYOUT_STATUSES = ["not_started", "pending", "completed", "failed"];
const REFUND_STATUSES = ["none", "pending", "processed", "failed"];
const DAY_NAMES = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];
const RANGE_DAYS = { "7d": 7, "30d": 30, "90d": 90, "12m": 365 };

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;
const escapeRegex = (value) =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isObjectId = (value) => mongoose.Types.ObjectId.isValid(String(value || ""));

function startOfUTCDay(date) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
}

function parseDateInput(value, endOfDay = false) {
  if (!value) return null;
  const raw = String(value).trim();
  let date;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    date = new Date(`${raw}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`);
  } else {
    date = new Date(raw);
  }
  if (Number.isNaN(date.getTime())) {
    throw new Error("Invalid date filter.");
  }
  return date;
}

function resolveRange(query) {
  const now = new Date();
  const rangeKey = String(query.range || "30d");
  const days = RANGE_DAYS[rangeKey] || 30;

  const parsedTo = parseDateInput(query.to, true);
  const parsedFrom = parseDateInput(query.from, false);
  const to = parsedTo || now;

  let from;
  if (parsedFrom) {
    from = parsedFrom;
  } else {
    from = startOfUTCDay(
      new Date(to.getTime() - (days - 1) * 24 * 60 * 60 * 1000)
    );
  }

  if (from.getTime() > to.getTime()) {
    throw new Error("The start date must be before the end date.");
  }

  const duration = to.getTime() - from.getTime();
  const previousTo = new Date(from.getTime() - 1);
  const previousFrom = new Date(previousTo.getTime() - duration);

  let granularity = String(query.granularity || "");
  if (granularity !== "day" && granularity !== "month") {
    granularity = duration > 120 * 24 * 60 * 60 * 1000 ? "month" : "day";
  }

  return { from, to, granularity, previousFrom, previousTo };
}

// Aggregation expression that marks any payment whose money is being returned
// (pending or completed refund).
const REFUNDED_EXPR = {
  $or: [
    { $eq: ["$payment.status", "refund_pending"] },
    { $eq: ["$payment.status", "refunded"] },
    {
      $in: [
        { $ifNull: ["$payment.refundStatus", "none"] },
        ["pending", "processed"],
      ],
    },
  ],
};

// Paystack transaction and transfer fees are not returned on a refund.
const REFUND_AMOUNT_EXPR = {
  $max: [
    0,
    {
      $subtract: [
        {
          $subtract: [
            { $ifNull: ["$payment.amount", 0] },
            { $ifNull: ["$payment.transferFee", 0] },
          ],
        },
        { $ifNull: ["$payment.paystackFee", 0] },
      ],
    },
  ],
};

const EFFECTIVE_PAID_EXPR = {
  $and: [
    { $in: ["$payment.status", PAID_STATUSES] },
    { $eq: ["$_refunded", false] },
  ],
};

function paymentMatchForRange(from, to) {
  return {
    "payment.paidAt": { $gte: from, $lte: to },
    "payment.status": { $in: PAID_STATUSES },
  };
}

function summaryPipeline(match) {
  return [
    { $match: match },
    {
      $addFields: {
        _refunded: REFUNDED_EXPR,
        // Payment lists can include pending/failed/cancelled records. Only
        // successfully charged payments count towards money totals.
        _charged: { $in: ["$payment.status", PAID_STATUSES] },
      },
    },
    {
      $group: {
        _id: null,
        charges: { $sum: { $cond: ["$_charged", 1, 0] } },
        refundCount: {
          $sum: {
            $cond: [{ $and: ["$_charged", "$_refunded"] }, 1, 0],
          },
        },
        effectivePaidCount: {
          $sum: { $cond: [EFFECTIVE_PAID_EXPR, 1, 0] },
        },
        pendingPayoutCount: {
          $sum: {
            $cond: [
              {
                $and: [
                  EFFECTIVE_PAID_EXPR,
                  {
                    $eq: [
                      { $ifNull: ["$payment.payoutStatus", "not_started"] },
                      "pending",
                    ],
                  },
                ],
              },
              1,
              0,
            ],
          },
        },
        failedPayoutCount: {
          $sum: {
            $cond: [
              {
                $and: [
                  EFFECTIVE_PAID_EXPR,
                  { $eq: ["$payment.payoutStatus", "failed"] },
                ],
              },
              1,
              0,
            ],
          },
        },
        grossCollected: {
          $sum: {
            $cond: [
              "$_charged",
              { $ifNull: ["$payment.amount", 0] },
              0,
            ],
          },
        },
        refundedAmount: {
          $sum: {
            $cond: [
              { $and: ["$_charged", "$_refunded"] },
              REFUND_AMOUNT_EXPR,
              0,
            ],
          },
        },
        platformFees: {
          $sum: {
            $cond: [
              EFFECTIVE_PAID_EXPR,
              { $ifNull: ["$payment.platformFee", 0] },
              0,
            ],
          },
        },
        paystackFees: {
          $sum: {
            $cond: [
              EFFECTIVE_PAID_EXPR,
              { $ifNull: ["$payment.paystackFee", 0] },
              0,
            ],
          },
        },
        transferFees: {
          $sum: {
            $cond: [
              EFFECTIVE_PAID_EXPR,
              { $ifNull: ["$payment.transferFee", 0] },
              0,
            ],
          },
        },
        vendorPayoutObligation: {
          $sum: {
            $cond: [
              EFFECTIVE_PAID_EXPR,
              { $ifNull: ["$payment.vendorPayout", 0] },
              0,
            ],
          },
        },
        vendorPayoutCompleted: {
          $sum: {
            $cond: [
              {
                $and: [
                  EFFECTIVE_PAID_EXPR,
                  { $eq: ["$payment.payoutStatus", "completed"] },
                ],
              },
              { $ifNull: ["$payment.vendorPayout", 0] },
              0,
            ],
          },
        },
        vendorPayoutPending: {
          $sum: {
            $cond: [
              {
                $and: [
                  EFFECTIVE_PAID_EXPR,
                  { $eq: ["$payment.payoutStatus", "pending"] },
                ],
              },
              { $ifNull: ["$payment.vendorPayout", 0] },
              0,
            ],
          },
        },
        vendorPayoutFailed: {
          $sum: {
            $cond: [
              {
                $and: [
                  EFFECTIVE_PAID_EXPR,
                  { $eq: ["$payment.payoutStatus", "failed"] },
                ],
              },
              { $ifNull: ["$payment.vendorPayout", 0] },
              0,
            ],
          },
        },
      },
    },
  ];
}

function emptySummary() {
  return finalizeSummary({});
}

function finalizeSummary(row = {}) {
  const grossCollected = round2(row.grossCollected);
  const refundedAmount = round2(row.refundedAmount);
  const netCollected = round2(grossCollected - refundedAmount);
  const platformFees = round2(row.platformFees);
  const paystackFees = round2(row.paystackFees);
  const transferFees = round2(row.transferFees);
  // Paystack transaction fees are paid by the client and are not deducted
  // from the platform's earnings. Only the transfer fee is deducted.
  const estimatedProcessingCosts = transferFees;
  const grossProfit = platformFees;
  const netProfit = round2(grossProfit - estimatedProcessingCosts);
  const vendorPayoutObligation = round2(row.vendorPayoutObligation);
  const vendorPayoutCompleted = round2(row.vendorPayoutCompleted);
  const vendorPayoutPending = round2(row.vendorPayoutPending);
  const vendorPayoutFailed = round2(row.vendorPayoutFailed);
  const vendorPayoutHeld = round2(
    vendorPayoutObligation - vendorPayoutCompleted
  );

  return {
    charges: row.charges || 0,
    refundCount: row.refundCount || 0,
    effectivePaidCount: row.effectivePaidCount || 0,
    pendingPayoutCount: row.pendingPayoutCount || 0,
    failedPayoutCount: row.failedPayoutCount || 0,
    grossCollected,
    refundedAmount,
    netCollected,
    platformFees,
    paystackFees,
    transferFees,
    estimatedProcessingCosts,
    grossProfit,
    netProfit,
    profitMarginPercent:
      netCollected > 0 ? round2((netProfit / netCollected) * 100) : 0,
    vendorPayoutObligation,
    vendorPayoutCompleted,
    vendorPayoutPending,
    vendorPayoutFailed,
    vendorPayoutHeld,
  };
}

async function getSummary(match) {
  const rows = await Appointment.aggregate(summaryPipeline(match));
  return finalizeSummary(rows[0] || {});
}

function bucketMeta(date, granularity) {
  if (granularity === "month") {
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
    return {
      key,
      label: date.toLocaleDateString("en-US", {
        month: "short",
        year: "2-digit",
        timeZone: "UTC",
      }),
    };
  }
  const key = date.toISOString().slice(0, 10);
  return {
    key,
    label: date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }),
  };
}

function buildBuckets(from, to, granularity) {
  const buckets = [];
  const limit = 400;
  const cursor =
    granularity === "month"
      ? new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1))
      : startOfUTCDay(from);

  while (cursor.getTime() <= to.getTime() && buckets.length < limit) {
    buckets.push(bucketMeta(new Date(cursor), granularity));
    if (granularity === "month") {
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    } else {
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }
  return buckets;
}

async function getSeries(from, to, granularity) {
  const rows = await Appointment.aggregate([
    { $match: paymentMatchForRange(from, to) },
    { $addFields: { _refunded: REFUNDED_EXPR } },
    {
      $group: {
        _id: {
          $dateToString: {
            format: granularity === "month" ? "%Y-%m" : "%Y-%m-%d",
            date: "$payment.paidAt",
            timezone: "UTC",
          },
        },
        grossCollected: { $sum: { $ifNull: ["$payment.amount", 0] } },
        refundedAmount: {
          $sum: {
            $cond: ["$_refunded", REFUND_AMOUNT_EXPR, 0],
          },
        },
        platformFees: {
          $sum: {
            $cond: [
              EFFECTIVE_PAID_EXPR,
              { $ifNull: ["$payment.platformFee", 0] },
              0,
            ],
          },
        },
        paystackFees: {
          $sum: {
            $cond: [
              EFFECTIVE_PAID_EXPR,
              { $ifNull: ["$payment.paystackFee", 0] },
              0,
            ],
          },
        },
        transferFees: {
          $sum: {
            $cond: [
              EFFECTIVE_PAID_EXPR,
              { $ifNull: ["$payment.transferFee", 0] },
              0,
            ],
          },
        },
        paymentCount: { $sum: 1 },
        refundCount: { $sum: { $cond: ["$_refunded", 1, 0] } },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  const byKey = new Map(rows.map((row) => [row._id, row]));
  return buildBuckets(from, to, granularity).map(({ key, label }) => {
    const row = byKey.get(key) || {};
    const grossCollected = round2(row.grossCollected);
    const refundedAmount = round2(row.refundedAmount);
    const platformFees = round2(row.platformFees);
    const paystackFees = round2(row.paystackFees);
    const transferFees = round2(row.transferFees);
    const estimatedProcessingCosts = transferFees;
    return {
      bucket: key,
      label,
      grossCollected,
      refundedAmount,
      netCollected: round2(grossCollected - refundedAmount),
      platformFees,
      paystackFees,
      transferFees,
      estimatedProcessingCosts,
      netProfit: round2(platformFees - estimatedProcessingCosts),
      paymentCount: row.paymentCount || 0,
      refundCount: row.refundCount || 0,
    };
  });
}

function serializeAdminPayment(appt, vendor) {
  const obj =
    typeof appt?.toObject === "function" ? appt.toObject() : appt || {};
  const p = obj.payment || {};
  return {
    _id: String(obj._id || ""),
    id: obj.id || "",
    title: obj.title || "",
    date: obj.date || "",
    time: obj.time || "",
    duration: obj.duration || 0,
    client: obj.client || "",
    email: obj.email || "",
    phone: obj.phone || "",
    appointmentStatus: obj.status || "scheduled",
    vendor: vendor
      ? {
          id: vendor.id,
          username: vendor.username || "Vendor",
          email: vendor.email || "",
        }
      : {
          id: obj.userId || "",
          username: "Unknown vendor",
          email: "",
        },
    payment: {
      status: p.status || "not_required",
      provider: p.provider || null,
      amount: round2(p.amount),
      currency: p.currency || "NGN",
      baseAmount: round2(p.baseAmount),
      platformFee: round2(p.platformFee),
      platformFeePercent: p.platformFeePercent ?? 0.015,
      paystackFee: round2(p.paystackFee),
      transferFee: round2(p.transferFee),
      vendorPayout: round2(p.vendorPayout),
      reference: p.reference || null,
      paidAt: p.paidAt || null,
      payoutStatus: p.payoutStatus || "not_started",
      payoutReference: p.payoutReference || null,
      payoutCompletedAt: p.payoutCompletedAt || null,
      payoutFailureReason: p.payoutFailureReason || null,
      refundStatus: p.refundStatus || "none",
      refundReference: p.refundReference || null,
      refundAmount: round2(p.refundAmount),
      refundedAt: p.refundedAt || null,
      refundFailureReason: p.refundFailureReason || null,
      codeIssuedAt: p.codeIssuedAt || null,
      codeExpiresAt: p.codeExpiresAt || null,
      codeRedeemedAt: p.codeRedeemedAt || null,
    },
    createdAt: obj.createdAt || null,
    updatedAt: obj.updatedAt || null,
  };
}

async function vendorsForAppointments(appts) {
  const ids = [...new Set(appts.map((a) => a.userId).filter(Boolean))];
  if (!ids.length) return new Map();
  const users = await User.find({ id: { $in: ids } }).lean();
  return new Map(users.map((u) => [u.id, u]));
}

function normalizeNoticeDays(value) {
  if (value === undefined || value === null || value === "") return 2;
  const days = Number(value);
  if (!Number.isFinite(days) || days < 0) return 2;
  return Math.min(365, Math.floor(days));
}

function serializeSettings(settings) {
  const plain = toPlain(settings) || {};
  const payments = plain.payments || {};
  return {
    bookingMode: plain.bookingMode || "booking",
    minNoticeDays: normalizeNoticeDays(plain.minNoticeDays),
    services: normalizeServices(settings?.services || plain.services),
    notifications: {
      ...DEFAULT_SETTINGS.notifications,
      ...(plain.notifications || {}),
    },
    availability: {
      ...DEFAULT_SETTINGS.availability,
      ...(plain.availability || {}),
    },
    payments: {
      enabled: !!payments.enabled,
      amount: Number(payments.amount) || 0,
      currency: "NGN",
      providers: [{ type: "paystack", enabled: true, sandbox: true }],
    },
    payout: { ...DEFAULT_PAYOUT, ...(plain.payout || {}) },
  };
}

function regexFilter(q) {
  return new RegExp(escapeRegex(q), "i");
}

function isValidTime(value) {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

// ─── Admin identity ──────────────────────────────────────────────────────────

adminRouter.get("/me", (req, res) => {
  res.status(200).json({ admin: req.admin });
});

// ─── Overview & profit analytics ─────────────────────────────────────────────

adminRouter.get("/overview", async (req, res) => {
  try {
    const range = resolveRange(req.query || {});
    const previousRange = {
      from: range.previousFrom,
      to: range.previousTo,
    };

    const [
      summary,
      previous,
      series,
      topVendorRows,
      recentAppointments,
      vendorsCount,
      clientsCount,
      appointmentsCount,
    ] = await Promise.all([
      getSummary(paymentMatchForRange(range.from, range.to)),
      getSummary(paymentMatchForRange(previousRange.from, previousRange.to)),
      getSeries(range.from, range.to, range.granularity),
      Appointment.aggregate([
        { $match: paymentMatchForRange(range.from, range.to) },
        { $addFields: { _refunded: REFUNDED_EXPR } },
        {
          $group: {
            _id: "$userId",
            netVolume: {
              $sum: {
                $cond: [
                  EFFECTIVE_PAID_EXPR,
                  { $ifNull: ["$payment.amount", 0] },
                  0,
                ],
              },
            },
            platformFees: {
              $sum: {
                $cond: [
                  EFFECTIVE_PAID_EXPR,
                  { $ifNull: ["$payment.platformFee", 0] },
                  0,
                ],
              },
            },
            paystackFees: {
              $sum: {
                $cond: [
                  EFFECTIVE_PAID_EXPR,
                  { $ifNull: ["$payment.paystackFee", 0] },
                  0,
                ],
              },
            },
            transferFees: {
              $sum: {
                $cond: [
                  EFFECTIVE_PAID_EXPR,
                  { $ifNull: ["$payment.transferFee", 0] },
                  0,
                ],
              },
            },
            refundedAmount: {
              $sum: {
                $cond: ["$_refunded", REFUND_AMOUNT_EXPR, 0],
              },
            },
            paidCount: { $sum: { $cond: [EFFECTIVE_PAID_EXPR, 1, 0] } },
            refundCount: { $sum: { $cond: ["$_refunded", 1, 0] } },
          },
        },
        {
          $addFields: {
            netProfit: {
              $subtract: ["$platformFees", "$transferFees"],
            },
          },
        },
        { $sort: { netProfit: -1, platformFees: -1 } },
        { $limit: 10 },
      ]),
      Appointment.find({ "payment.status": { $ne: "not_required" } })
        .sort({ updatedAt: -1 })
        .limit(8)
        .lean(),
      User.countDocuments({}),
      Client.countDocuments({}),
      Appointment.countDocuments({}),
    ]);

    const topVendorIds = topVendorRows.map((row) => row._id);
    const [topVendorUsers, recentVendorMap] = await Promise.all([
      topVendorIds.length
        ? User.find({ id: { $in: topVendorIds } }).lean()
        : [],
      vendorsForAppointments(recentAppointments),
    ]);
    const topVendorMap = new Map(topVendorUsers.map((u) => [u.id, u]));

    res.status(200).json({
      range: {
        from: range.from,
        to: range.to,
        granularity: range.granularity,
        previousFrom: range.previousFrom,
        previousTo: range.previousTo,
      },
      summary,
      previous,
      series,
      topVendors: topVendorRows.map((row) => {
        const vendor = topVendorMap.get(row._id);
        return {
          userId: row._id,
          username: vendor?.username || "Unknown vendor",
          email: vendor?.email || "",
          netVolume: round2(row.netVolume),
          platformFees: round2(row.platformFees),
          netProfit: round2(row.netProfit),
          refundedAmount: round2(row.refundedAmount),
          paidCount: row.paidCount || 0,
          refundCount: row.refundCount || 0,
        };
      }),
      recentPayments: recentAppointments.map((appt) =>
        serializeAdminPayment(appt, recentVendorMap.get(appt.userId))
      ),
      platform: {
        vendors: vendorsCount,
        clients: clientsCount,
        appointments: appointmentsCount,
      },
    });
  } catch (error) {
    if (error.message && error.message.startsWith("The start date")) {
      return res.status(400).json({ error: error.message });
    }
    if (error.message === "Invalid date filter.") {
      return res.status(400).json({ error: error.message });
    }
    console.error("Admin overview error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── User management: vendors ────────────────────────────────────────────────

async function vendorStats(userId) {
  const [summary, appointments, recent, clients] = await Promise.all([
    getSummary({ userId }),
    Appointment.countDocuments({ userId }),
    Appointment.find({ userId }).sort({ date: -1, time: -1 }).limit(8).lean(),
    Appointment.distinct("email", { userId }),
  ]);
  const recentVendor = await User.findOne({ id: userId }).lean();
  return {
    stats: {
      ...summary,
      appointments,
      clients: clients.filter(Boolean).length,
    },
    recentAppointments: recent.map((appt) =>
      serializeAdminPayment(appt, recentVendor || { id: userId })
    ),
  };
}

adminRouter.get("/users", async (req, res) => {
  try {
    const role = req.query.role === "client" ? "client" : "vendor";
    const q = String(req.query.q || "").trim();
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
    const skip = (page - 1) * limit;

    if (role === "client") {
      const filter = {};
      if (q) {
        const rx = regexFilter(q);
        filter.$or = [{ name: rx }, { email: rx }, { phone: rx }, { id: rx }];
      }
      const [clients, total] = await Promise.all([
        Client.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        Client.countDocuments(filter),
      ]);

      const clientIds = clients.map((c) => c.id);
      const emails = clients.map((c) => c.email).filter(Boolean);
      const appts = clientIds.length
        ? await Appointment.find({
            $or: [
              { clientId: { $in: clientIds } },
              ...(emails.length ? [{ email: { $in: emails } }] : []),
            ],
          })
            .select("clientId email date time payment.status payment.amount payment.refundStatus")
            .lean()
        : [];

      const byId = new Map();
      const byEmail = new Map();
      for (const appt of appts) {
        const refunded =
          ["refund_pending", "refunded"].includes(appt.payment?.status) ||
          ["pending", "processed"].includes(appt.payment?.refundStatus);
        const effectivePaid = appt.payment?.status === "paid" && !refunded;
        const apply = (key, map) => {
          if (!key) return;
          const row = map.get(key) || {
            appointments: 0,
            paidCount: 0,
            totalSpent: 0,
            lastAppointment: null,
          };
          row.appointments += 1;
          if (effectivePaid) {
            row.paidCount += 1;
            row.totalSpent = round2(row.totalSpent + (Number(appt.payment?.amount) || 0));
          }
          const stamp = `${appt.date || ""}T${appt.time || "00:00"}`;
          if (!row.lastAppointment || stamp > row.lastAppointment) {
            row.lastAppointment = stamp;
          }
          map.set(key, row);
        };
        if (appt.clientId) apply(appt.clientId, byId);
        apply(String(appt.email || "").toLowerCase(), byEmail);
      }

      return res.status(200).json({
        role,
        items: clients.map((client) => {
          const stat =
            byId.get(client.id) ||
            byEmail.get(String(client.email || "").toLowerCase()) || {
              appointments: 0,
              paidCount: 0,
              totalSpent: 0,
              lastAppointment: null,
            };
          return {
            id: client.id,
            name: client.name || "",
            email: client.email || "",
            phone: client.phone || "",
            picture: client.picture || "",
            createdAt: client.createdAt || null,
            updatedAt: client.updatedAt || null,
            stats: {
              appointments: stat.appointments,
              paidCount: stat.paidCount,
              totalSpent: round2(stat.totalSpent),
              lastAppointment: stat.lastAppointment || null,
            },
          };
        }),
        meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
      });
    }

    const filter = {};
    if (q) {
      const rx = regexFilter(q);
      filter.$or = [{ username: rx }, { email: rx }, { phoneNumber: rx }, { id: rx }];
    }
    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      User.countDocuments(filter),
    ]);
    const ids = users.map((u) => u.id);
    const [statsRows, settingsDocs] = await Promise.all([
      ids.length
        ? Appointment.aggregate([
            { $match: { userId: { $in: ids } } },
            { $addFields: { _refunded: REFUNDED_EXPR } },
            {
              $group: {
                _id: "$userId",
                appointments: { $sum: 1 },
                paidCount: { $sum: { $cond: [EFFECTIVE_PAID_EXPR, 1, 0] } },
                netVolume: {
                  $sum: {
                    $cond: [
                      EFFECTIVE_PAID_EXPR,
                      { $ifNull: ["$payment.amount", 0] },
                      0,
                    ],
                  },
                },
                platformFees: {
                  $sum: {
                    $cond: [
                      EFFECTIVE_PAID_EXPR,
                      { $ifNull: ["$payment.platformFee", 0] },
                      0,
                    ],
                  },
                },
                paystackFees: {
                  $sum: {
                    $cond: [
                      EFFECTIVE_PAID_EXPR,
                      { $ifNull: ["$payment.paystackFee", 0] },
                      0,
                    ],
                  },
                },
                transferFees: {
                  $sum: {
                    $cond: [
                      EFFECTIVE_PAID_EXPR,
                      { $ifNull: ["$payment.transferFee", 0] },
                      0,
                    ],
                  },
                },
                pendingPayouts: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          EFFECTIVE_PAID_EXPR,
                          {
                            $ne: [
                              { $ifNull: ["$payment.payoutStatus", "not_started"] },
                              "completed",
                            ],
                          },
                        ],
                      },
                      { $ifNull: ["$payment.vendorPayout", 0] },
                      0,
                    ],
                  },
                },
              },
            },
          ])
        : [],
      ids.length ? Settings.find({ userId: { $in: ids } }).lean() : [],
    ]);
    const statsMap = new Map(statsRows.map((row) => [row._id, row]));
    const settingsMap = new Map(settingsDocs.map((doc) => [doc.userId, doc]));

    res.status(200).json({
      role,
      items: users.map((user) => {
        const stat = statsMap.get(user.id) || {};
        const settings = serializeSettings(settingsMap.get(user.id));
        return {
          id: user.id,
          username: user.username || "",
          email: user.email || "",
          phoneNumber: user.phoneNumber || "",
          createdAt: user.createdAt || null,
          updatedAt: user.updatedAt || null,
          settingsSummary: {
            bookingMode: settings.bookingMode,
            servicesCount: settings.services.length,
            paymentsEnabled: settings.payments.enabled,
            paymentAmount: settings.payments.amount,
            payoutVerified: !!settings.payout.recipientCode,
            payoutBankName: settings.payout.bankName || "",
          },
          stats: {
            appointments: stat.appointments || 0,
            paidCount: stat.paidCount || 0,
            netVolume: round2(stat.netVolume),
            platformFees: round2(stat.platformFees),
            netProfit: round2(
              (Number(stat.platformFees) || 0) -
                (Number(stat.transferFees) || 0)
            ),
            pendingPayouts: round2(stat.pendingPayouts),
          },
        };
      }),
      meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
    });
  } catch (error) {
    console.error("Admin users list error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

adminRouter.get("/vendors/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const user = await User.findOne({ id }).lean();
    if (!user) return res.status(404).json({ error: "Vendor not found" });
    const [settings, detail] = await Promise.all([
      getSettingsFor(id),
      vendorStats(id),
    ]);
    res.status(200).json({
      vendor: {
        id: user.id,
        username: user.username || "",
        email: user.email || "",
        phoneNumber: user.phoneNumber || "",
        createdAt: user.createdAt || null,
        updatedAt: user.updatedAt || null,
      },
      settings: serializeSettings(settings),
      ...detail,
    });
  } catch (error) {
    console.error("Admin vendor detail error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

adminRouter.patch("/vendors/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const user = await User.findOne({ id });
    if (!user) return res.status(404).json({ error: "Vendor not found" });
    const { username, email, phoneNumber } = req.body || {};

    if (username !== undefined) {
      const clean = String(username).trim();
      if (!clean) return res.status(400).json({ error: "Name cannot be empty." });
      user.username = clean.slice(0, 80);
    }
    if (email !== undefined) {
      const clean = String(email).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
        return res.status(400).json({ error: "Enter a valid email address." });
      }
      user.email = clean;
    }
    if (phoneNumber !== undefined) {
      user.phoneNumber = String(phoneNumber).trim().slice(0, 40);
    }
    await user.save();
    res.status(200).json({
      vendor: {
        id: user.id,
        username: user.username,
        email: user.email,
        phoneNumber: user.phoneNumber,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    });
  } catch (error) {
    console.error("Admin vendor update error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

adminRouter.put("/vendors/:id/settings", async (req, res) => {
  try {
    const { id } = req.params;
    const user = await User.findOne({ id }).lean();
    if (!user) return res.status(404).json({ error: "Vendor not found" });
    const current = await getSettingsFor(id);
    const body = req.body || {};

    if (body.bookingMode !== undefined) {
      if (!["meeting", "booking"].includes(body.bookingMode)) {
        return res.status(400).json({ error: "Invalid booking mode." });
      }
      current.bookingMode = body.bookingMode;
    }

    if (body.minNoticeDays !== undefined) {
      const days = Number(body.minNoticeDays);
      if (
        !Number.isFinite(days) ||
        !Number.isInteger(days) ||
        days < 0 ||
        days > 365
      ) {
        return res.status(400).json({
          error: "Days ahead must be a whole number between 0 and 365.",
        });
      }
      current.minNoticeDays = days;
    }

    if (body.services !== undefined) {
      if (!Array.isArray(body.services)) {
        return res.status(400).json({ error: "Services must be a list." });
      }
      if (body.services.length > 12) {
        return res.status(400).json({ error: "A vendor can have at most 12 services." });
      }
      current.services = normalizeServices(body.services);
    }

    if (body.notifications !== undefined) {
      if (typeof body.notifications !== "object" || body.notifications === null) {
        return res.status(400).json({ error: "Notifications must be an object." });
      }
      const next = {
        ...DEFAULT_SETTINGS.notifications,
        ...(current.notifications?.toObject?.() || current.notifications || {}),
      };
      for (const key of ["emailReminders", "reminder24h", "whatsappNotifications"]) {
        if (body.notifications[key] !== undefined) {
          next[key] = !!body.notifications[key];
        }
      }
      current.notifications = next;
    }

    if (body.availability !== undefined) {
      if (typeof body.availability !== "object" || body.availability === null) {
        return res.status(400).json({ error: "Availability must be an object." });
      }
      const existing =
        current.availability?.toObject?.() || current.availability || {};
      for (const day of DAY_NAMES) {
        if (body.availability[day] === undefined) continue;
        const patch = body.availability[day] || {};
        const base = {
          ...(DEFAULT_SETTINGS.availability[day] || {}),
          ...(existing[day] || {}),
        };
        if (patch.enabled !== undefined) base.enabled = !!patch.enabled;
        if (patch.start !== undefined) {
          if (!isValidTime(patch.start)) {
            return res.status(400).json({ error: `Invalid start time for ${day}.` });
          }
          base.start = patch.start;
        }
        if (patch.end !== undefined) {
          if (!isValidTime(patch.end)) {
            return res.status(400).json({ error: `Invalid end time for ${day}.` });
          }
          base.end = patch.end;
        }
        existing[day] = base;
      }
      current.availability = existing;
    }

    if (body.payments !== undefined) {
      if (typeof body.payments !== "object" || body.payments === null) {
        return res.status(400).json({ error: "Payments must be an object." });
      }
      const next = {
        enabled: !!current.payments?.enabled,
        amount: Number(current.payments?.amount) || 0,
        currency: "NGN",
        providers: [{ type: "paystack", enabled: true, sandbox: true }],
      };
      if (body.payments.enabled !== undefined) {
        next.enabled = !!body.payments.enabled;
      }
      if (body.payments.amount !== undefined) {
        const amount = Number(body.payments.amount);
        if (!Number.isFinite(amount) || amount < 0) {
          return res.status(400).json({ error: "Payment amount must be 0 or more." });
        }
        next.amount = round2(amount);
      }
      current.payments = next;
    } else if (current.payments) {
      current.payments.currency = "NGN";
      current.payments.providers = [
        { type: "paystack", enabled: true, sandbox: true },
      ];
    }

    let payoutVerificationReset = false;
    if (body.payout !== undefined) {
      if (typeof body.payout !== "object" || body.payout === null) {
        return res.status(400).json({ error: "Payout must be an object." });
      }
      const previous = {
        ...DEFAULT_PAYOUT,
        ...(current.payout?.toObject?.() || current.payout || {}),
      };
      const next = { ...previous };
      for (const key of ["bankCode", "bankName", "accountNumber", "accountName"]) {
        if (body.payout[key] !== undefined) {
          next[key] = String(body.payout[key] ?? "").trim().slice(0, 120);
        }
      }
      const changed = ["bankCode", "bankName", "accountNumber", "accountName"].some(
        (key) => next[key] !== previous[key]
      );
      if (changed) {
        next.recipientCode = "";
        next.verifiedAt = null;
        payoutVerificationReset = true;
      }
      current.payout = next;
    }
    if (!current.payout) current.payout = { ...DEFAULT_PAYOUT };

    await current.save();
    res.status(200).json({
      settings: serializeSettings(current),
      payoutVerificationReset,
    });
  } catch (error) {
    console.error("Admin vendor settings update error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── User management: clients ────────────────────────────────────────────────

adminRouter.patch("/clients/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const client = await Client.findOne({ id });
    if (!client) return res.status(404).json({ error: "Client not found" });
    const { name, email, phone, picture } = req.body || {};
    const previousEmail = client.email;
    let nameChanged = false;
    let emailChanged = false;
    let phoneChanged = false;

    if (name !== undefined) {
      const clean = String(name).trim();
      if (!clean) return res.status(400).json({ error: "Name cannot be empty." });
      const next = clean.slice(0, 100);
      nameChanged = next !== client.name;
      client.name = next;
    }
    if (email !== undefined) {
      const clean = String(email).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
        return res.status(400).json({ error: "Enter a valid email address." });
      }
      emailChanged = clean !== client.email;
      client.email = clean;
    }
    if (phone !== undefined) {
      const next = String(phone).trim().slice(0, 40);
      phoneChanged = next !== client.phone;
      client.phone = next;
    }
    if (picture !== undefined) {
      client.picture = String(picture).trim().slice(0, 500);
    }
    await client.save();

    // Keep the denormalized client details on linked appointments in sync so
    // booking notifications and the client's appointment history use the
    // admin-updated name, email and phone.
    if (nameChanged || emailChanged || phoneChanged) {
      const set = {};
      if (nameChanged) set.client = client.name;
      if (emailChanged) set.email = client.email;
      if (phoneChanged) set.phone = client.phone;
      const linked = [{ clientId: id }];
      if (previousEmail) linked.push({ email: previousEmail });
      await Appointment.updateMany({ $or: linked }, { $set: set });
    }

    res.status(200).json({
      client: {
        id: client.id,
        name: client.name,
        email: client.email,
        phone: client.phone,
        picture: client.picture,
        createdAt: client.createdAt,
        updatedAt: client.updatedAt,
      },
    });
  } catch (error) {
    console.error("Admin client update error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── Payment oversight ───────────────────────────────────────────────────────

adminRouter.get("/payments", async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();
    const status = String(req.query.status || "").trim();
    const payoutStatus = String(req.query.payoutStatus || "").trim();
    const refundStatus = String(req.query.refundStatus || "").trim();
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
    const skip = (page - 1) * limit;

    const clauses = [];
    if (status) {
      if (!PAYMENT_STATUSES.includes(status)) {
        return res.status(400).json({ error: "Invalid payment status." });
      }
      clauses.push({ "payment.status": status });
    } else {
      clauses.push({ "payment.status": { $ne: "not_required" } });
    }
    if (payoutStatus) {
      if (!PAYOUT_STATUSES.includes(payoutStatus)) {
        return res.status(400).json({ error: "Invalid payout status." });
      }
      clauses.push({ "payment.payoutStatus": payoutStatus });
    }
    if (refundStatus) {
      if (!REFUND_STATUSES.includes(refundStatus)) {
        return res.status(400).json({ error: "Invalid refund status." });
      }
      clauses.push({ "payment.refundStatus": refundStatus });
    }

    const from = parseDateInput(req.query.from, false);
    const to = parseDateInput(req.query.to, true);
    if (from || to) {
      const created = {};
      if (from) created.$gte = from;
      if (to) created.$lte = to;
      clauses.push({ createdAt: created });
    }
    if (q) {
      const rx = regexFilter(q);
      const matchingVendors = await User.find({
        $or: [{ username: rx }, { email: rx }, { phoneNumber: rx }, { id: rx }],
      })
        .select("id")
        .lean();
      const vendorIds = matchingVendors.map((v) => v.id);
      const searchOr = [
        { title: rx },
        { client: rx },
        { email: rx },
        { phone: rx },
        { id: rx },
        { "payment.reference": rx },
        { "payment.payoutReference": rx },
        { "payment.refundReference": rx },
      ];
      if (vendorIds.length) searchOr.push({ userId: { $in: vendorIds } });
      clauses.push({ $or: searchOr });
    }

    const match =
      clauses.length === 1 ? clauses[0] : { $and: clauses };

    const [docs, total, summaryRows] = await Promise.all([
      Appointment.find(match)
        .sort({ "payment.paidAt": -1, updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Appointment.countDocuments(match),
      Appointment.aggregate(summaryPipeline(match)),
    ]);
    const vendorMap = await vendorsForAppointments(docs);

    res.status(200).json({
      items: docs.map((appt) =>
        serializeAdminPayment(appt, vendorMap.get(appt.userId))
      ),
      summary: finalizeSummary(summaryRows[0] || {}),
      meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
    });
  } catch (error) {
    if (error.message === "Invalid date filter.") {
      return res.status(400).json({ error: error.message });
    }
    console.error("Admin payments list error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

adminRouter.post("/payments/:recordId/refund", async (req, res) => {
  try {
    const { recordId } = req.params;
    if (!isObjectId(recordId)) {
      return res.status(400).json({ error: "Invalid payment record." });
    }
    const appt = await Appointment.findById(recordId);
    if (!appt) return res.status(404).json({ error: "Payment record not found." });
    const p = appt.payment || {};

    if (p.status !== "paid") {
      return res.status(400).json({
        error: "Only a paid transaction can be refunded.",
      });
    }
    if (p.refundStatus === "pending" || p.refundStatus === "processed") {
      return res.status(409).json({ error: "A refund has already been initiated." });
    }
    if (!p.reference || !(calculateRefundAmount(p) > 0)) {
      return res.status(400).json({
        error: "This payment has no refundable Paystack transaction.",
      });
    }

    const reason = String(req.body?.reason || "").trim().slice(0, 200);
    try {
      const result = await refundAppointment(
        appt,
        reason || "Refunded by platform admin"
      );
      const vendor = await User.findOne({ id: result.appt.userId }).lean();
      return res.status(200).json({
        success: true,
        message: "Refund initiated with Paystack.",
        payment: serializeAdminPayment(result.appt, vendor),
      });
    } catch (error) {
      const fresh = await Appointment.findById(recordId).lean();
      const vendor = fresh
        ? await User.findOne({ id: fresh.userId }).lean()
        : null;
      return res.status(502).json({
        error: `Refund failed: ${error.message}`,
        payment: fresh ? serializeAdminPayment(fresh, vendor) : undefined,
      });
    }
  } catch (error) {
    console.error("Admin refund error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

adminRouter.post("/payments/:recordId/retry-payout", async (req, res) => {
  try {
    const { recordId } = req.params;
    if (!isObjectId(recordId)) {
      return res.status(400).json({ error: "Invalid payment record." });
    }
    const appt = await Appointment.findById(recordId);
    if (!appt) return res.status(404).json({ error: "Payment record not found." });
    const result = await retryAppointmentPayout(appt);
    const fresh = await Appointment.findById(recordId).lean();
    const vendor = await User.findOne({ id: appt.userId }).lean();
    return res.status(result.ok ? 200 : result.status || 400).json({
      success: result.ok,
      error: result.ok ? undefined : result.message,
      message: result.message,
      payment: fresh ? serializeAdminPayment(fresh, vendor) : undefined,
    });
  } catch (error) {
    console.error("Admin retry payout error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── Custom emails ───────────────────────────────────────────────────────────

const MAX_EMAIL_RECIPIENTS = 500;
const EMAIL_CONCURRENCY = 5;

function validDistinctEmails(emails) {
  return new Set(
    (emails || [])
      .map((email) => String(email || "").trim())
      .filter((email) => isValidEmail(email))
      .map((email) => email.toLowerCase())
  );
}

async function runWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;
  const runners = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (nextIndex < items.length) {
        const index = nextIndex;
        nextIndex += 1;
        results[index] = await worker(items[index], index);
      }
    }
  );
  await Promise.all(runners);
  return results;
}

adminRouter.get("/emails/recipients", async (req, res) => {
  try {
    const role = req.query.role === "client" ? "client" : "vendor";
    const q = String(req.query.q || "").trim();
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
    const skip = (page - 1) * limit;
    const rx = q ? regexFilter(q) : null;

    const [vendorEmails, clientEmails] = await Promise.all([
      User.distinct("email"),
      Client.distinct("email"),
    ]);
    const vendorSet = validDistinctEmails(vendorEmails);
    const clientSet = validDistinctEmails(clientEmails);
    const allSet = new Set([...vendorSet, ...clientSet]);

    if (role === "client") {
      const filter = {};
      if (rx) filter.$or = [{ name: rx }, { email: rx }, { phone: rx }, { id: rx }];
      const [clients, total] = await Promise.all([
        Client.find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        Client.countDocuments(filter),
      ]);
      return res.status(200).json({
        role,
        items: clients.map((client) => ({
          id: client.id,
          role: "client",
          name: client.name || "",
          email: client.email || "",
        })),
        counts: {
          all: allSet.size,
          vendors: vendorSet.size,
          clients: clientSet.size,
        },
        meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
      });
    }

    const filter = {};
    if (rx) {
      filter.$or = [{ username: rx }, { email: rx }, { phoneNumber: rx }, { id: rx }];
    }
    const [users, total] = await Promise.all([
      User.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ]);
    res.status(200).json({
      role,
      items: users.map((user) => ({
        id: user.id,
        role: "vendor",
        name: user.username || "",
        email: user.email || "",
      })),
      counts: {
        all: allSet.size,
        vendors: vendorSet.size,
        clients: clientSet.size,
      },
      meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
    });
  } catch (error) {
    console.error("Admin email recipients error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

adminRouter.post("/emails/send", async (req, res) => {
  try {
    const configError = getEmailConfigError();
    if (configError) {
      return res.status(503).json({ error: configError });
    }

    const body = req.body || {};
    const recipientType = ["all", "vendors", "clients", "selected"].includes(
      body.recipientType
    )
      ? body.recipientType
      : "";
    if (!recipientType) {
      return res.status(400).json({ error: "Choose who should receive this email." });
    }

    const subject = String(body.subject || "")
      .replace(/[\r\n]+/g, " ")
      .trim();
    if (!subject) {
      return res.status(400).json({ error: "Add a subject line." });
    }
    if (subject.length > 200) {
      return res.status(400).json({ error: "Subject line cannot exceed 200 characters." });
    }

    const rawHtml = String(body.html || "").trim();
    if (!rawHtml) {
      return res.status(400).json({ error: "Write a message before sending." });
    }
    if (rawHtml.length > 100000) {
      return res.status(400).json({ error: "The email body is too large." });
    }
    const cleanHtml = sanitizeEmailHtml(rawHtml);
    if (!htmlToText(cleanHtml)) {
      return res.status(400).json({ error: "Write a message before sending." });
    }

    let rows = [];
    if (recipientType === "selected") {
      const selected = [
        ...new Set(
          (Array.isArray(body.selectedEmails) ? body.selectedEmails : [])
            .map((email) => String(email || "").trim())
            .filter((email) => isValidEmail(email))
        ),
      ];
      if (!selected.length) {
        return res
          .status(400)
          .json({ error: "Select at least one recipient with a valid email address." });
      }
      if (selected.length > MAX_EMAIL_RECIPIENTS) {
        return res.status(400).json({
          error: `You can send to at most ${MAX_EMAIL_RECIPIENTS} recipients at once.`,
        });
      }
      const [users, clients] = await Promise.all([
        User.find({ email: { $in: selected } }).select("username email").lean(),
        Client.find({ email: { $in: selected } }).select("name email").lean(),
      ]);
      rows = [
        ...users.map((user) => ({
          email: user.email,
          name: user.username || "",
          role: "vendor",
        })),
        ...clients.map((client) => ({
          email: client.email,
          name: client.name || "",
          role: "client",
        })),
      ];
    } else if (recipientType === "vendors") {
      const users = await User.find({}).select("username email").lean();
      rows = users.map((user) => ({
        email: user.email,
        name: user.username || "",
        role: "vendor",
      }));
    } else if (recipientType === "clients") {
      const clients = await Client.find({}).select("name email").lean();
      rows = clients.map((client) => ({
        email: client.email,
        name: client.name || "",
        role: "client",
      }));
    } else {
      const [users, clients] = await Promise.all([
        User.find({}).select("username email").lean(),
        Client.find({}).select("name email").lean(),
      ]);
      rows = [
        ...users.map((user) => ({
          email: user.email,
          name: user.username || "",
          role: "vendor",
        })),
        ...clients.map((client) => ({
          email: client.email,
          name: client.name || "",
          role: "client",
        })),
      ];
    }

    const recipients = normalizeRecipients(rows);
    if (!recipients.length) {
      return res
        .status(400)
        .json({ error: "No matching user accounts found for these recipients." });
    }
    if (recipients.length > MAX_EMAIL_RECIPIENTS) {
      return res.status(400).json({
        error: `This audience has ${recipients.length} recipients. The limit is ${MAX_EMAIL_RECIPIENTS} per send; narrow the audience or select specific users.`,
      });
    }

    const results = await runWithConcurrency(
      recipients,
      EMAIL_CONCURRENCY,
      async (recipient) => {
        const personalSubject = applyTemplate(subject, recipient);
        const personalHtml = applyTemplate(cleanHtml, recipient, {
          htmlEscape: true,
        });
        const result = await sendEmail({
          to: recipient.email,
          subject: personalSubject,
          text: buildEmailText(personalHtml),
          html: buildEmailDocument(personalHtml, recipient),
        });
        return {
          email: recipient.email,
          sent: !!result.sent,
          error: result.sent ? "" : result.error || "Could not send email.",
        };
      }
    );

    const failures = results.filter((result) => !result.sent);
    res.status(200).json({
      total: recipients.length,
      sent: recipients.length - failures.length,
      failed: failures.length,
      failures: failures.slice(0, 50),
    });
  } catch (error) {
    console.error("Admin email send error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Exported for focused analytics tests.
export {
  finalizeSummary,
  getSeries,
  paymentMatchForRange,
  resolveRange,
  summaryPipeline,
};

export default adminRouter;
