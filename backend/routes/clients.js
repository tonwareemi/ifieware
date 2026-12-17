import express from "express";
import Appointment from "../models/Appointment.js";
import Client from "../models/Client.js";
import User from "../models/User.js";
import Settings, { DEFAULT_SETTINGS } from "../models/Settings.js";
import { requireClientAuth } from "../middleware/clientAuth.js";
import {
  cancelAppointmentByClient,
  canClientCancel,
  decryptCode,
  refundAppointment,
} from "../services/paymentFlow.js";
import { sendEmail } from "../services/email.js";
import { sendWhatsAppMessage } from "../services/whatsapp.js";
import { toPlain } from "../utils.js";

const clientsRouter = express.Router();

function serializeAppointmentForClient(appt, vendor) {
  const obj = toPlain(appt);
  const payment = obj.payment || {};
  const code = decryptCode(payment.codeEncrypted);
  delete payment.codeHash;
  delete payment.codeEncrypted;

  let codeState = null;
  if (payment.codeIssuedAt) {
    if (payment.codeRedeemedAt) codeState = "redeemed";
    else if (
      obj.status === "cancelled" ||
      payment.refundStatus === "pending" ||
      payment.refundStatus === "processed" ||
      (payment.codeExpiresAt && new Date(payment.codeExpiresAt) <= new Date())
    ) {
      codeState = "expired";
    } else {
      codeState = "active";
    }
  }

  const cancelCheck = canClientCancel(appt);
  return {
    ...obj,
    payment: {
      ...payment,
      code,
      codeState,
    },
    vendor: vendor
      ? { id: vendor.id, name: vendor.username || "Vendor", email: vendor.email || "" }
      : { id: obj.userId, name: "Vendor", email: "" },
    canCancel: cancelCheck.ok,
    cancelReason: cancelCheck.ok ? "" : cancelCheck.reason,
  };
}

async function vendorsForAppointments(appts) {
  const ids = [...new Set(appts.map((a) => a.userId))];
  if (!ids.length) return new Map();
  const users = await User.find({ id: { $in: ids } });
  return new Map(users.map((u) => [u.id, toPlain(u)]));
}

clientsRouter.post("/auth/google", async (req, res) => {
  const { idToken, phone } = req.body || {};
  if (!idToken) {
    return res.status(400).json({ error: "Missing Google ID token" });
  }
  try {
    const { verifyFirebaseIdToken } = await import("../services/firebaseAuth.js");
    const claims = await verifyFirebaseIdToken(idToken);
    const uid = claims.user_id || claims.sub;
    const update = {
      email: claims.email || "",
      name: claims.name || claims.email?.split("@")[0] || "Client",
      picture: claims.picture || "",
    };
    if (phone) update.phone = String(phone).trim();
    else if (claims.phone_number) update.phone = claims.phone_number;
    const client = await Client.findOneAndUpdate(
      { id: uid },
      {
        $set: update,
        $setOnInsert: { id: uid, phone: phone || claims.phone_number || "" },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    res.status(200).json(toPlain(client));
  } catch (error) {
    console.error("Google client auth error:", error.message);
    res.status(401).json({ error: "Could not verify your Google sign-in." });
  }
});

clientsRouter.get("/me", requireClientAuth, async (req, res) => {
  res.status(200).json(toPlain(req.client));
});

clientsRouter.get("/me/appointments", requireClientAuth, async (req, res) => {
  try {
    const appts = await Appointment.find({ clientId: req.client.id }).sort({
      date: 1,
      time: 1,
    });
    const vendors = await vendorsForAppointments(appts);
    res
      .status(200)
      .json(appts.map((a) => serializeAppointmentForClient(a, vendors.get(a.userId))));
  } catch (error) {
    console.error("Error loading client appointments:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

clientsRouter.post(
  "/me/appointments/:appointmentId/cancel",
  requireClientAuth,
  async (req, res) => {
    const { appointmentId } = req.params;
    let appt = null;
    try {
      appt = await Appointment.findOne({
        id: appointmentId,
        clientId: req.client.id,
      });
      if (!appt) {
        return res.status(404).json({ error: "Appointment not found" });
      }
      const result = await cancelAppointmentByClient(appt);
      if (!result.ok) {
        return res.status(result.status || 400).json({
          error: result.message,
          appointment: serializeAppointmentForClient(appt, null),
        });
      }
      const vendor = await User.findOne({ id: appt.userId });
      res.status(200).json({
        success: true,
        refundFailed: !!result.refundFailed,
        message: result.message,
        appointment: serializeAppointmentForClient(
          result.appt,
          vendor ? toPlain(vendor) : null
        ),
      });
    } catch (error) {
      console.error("Client cancel error:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  }
);

// Refund an appointment by id for the signed-in client when Paystack's refund
// confirmation webhook is delayed and the client wants to retry a failed refund.
clientsRouter.post(
  "/me/appointments/:appointmentId/refund",
  requireClientAuth,
  async (req, res) => {
    const { appointmentId } = req.params;
    try {
      const appt = await Appointment.findOne({
        id: appointmentId,
        clientId: req.client.id,
      });
      if (!appt) {
        return res.status(404).json({ error: "Appointment not found" });
      }
      if (appt.status !== "cancelled") {
        return res.status(400).json({ error: "This appointment is not cancelled." });
      }
      if (appt.payment?.refundStatus === "pending" || appt.payment?.refundStatus === "processed") {
        return res.status(409).json({ error: "A refund has already been initiated." });
      }
      if (appt.payment?.status !== "paid") {
        return res.status(400).json({ error: "This appointment has no paid amount to refund." });
      }
      const result = await refundAppointment(appt, "Client requested refund retry");
      const vendor = await User.findOne({ id: appt.userId });
      res.status(200).json({
        success: true,
        message: "Refund initiated.",
        appointment: serializeAppointmentForClient(
          result.appt,
          vendor ? toPlain(vendor) : null
        ),
      });
    } catch (error) {
      console.error("Client refund retry error:", error.message);
      const fresh = appt
        ? await Appointment.findById(appt._id).catch(() => null)
        : null;
      const vendor = fresh
        ? await User.findOne({ id: fresh.userId }).catch(() => null)
        : null;
      res.status(502).json({
        error: `Could not start refund: ${error.message}`,
        appointment: fresh
          ? serializeAppointmentForClient(
              fresh,
              vendor ? toPlain(vendor) : null
            )
          : undefined,
      });
    }
  }
);

export default clientsRouter;
