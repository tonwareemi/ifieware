import "dotenv/config";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import userRouter from "./routes/user.js";
import apptRouter from "./routes/appointments.js";
import settingsRouter from "./routes/settings.js";
import paymentsRouter from "./routes/payments.js";
import clientsRouter from "./routes/clients.js";
import adminRouter from "./routes/admin.js";
import { processExpiredAppointments } from "./services/paymentFlow.js";
import { processDueReminders } from "./services/reminders.js";
import {
  connectWhatsApp,
  setIncomingMessageHandler,
} from "./services/whatsapp.js";
import { handleIncomingBaileysMessages } from "./services/whatsappInbound.js";
import Settings from "./models/Settings.js";

const mongoUri =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/ifieware";
await mongoose.connect(mongoUri);
mongoose.connection.on("error", (err) => console.error("MongoDB error:", err));
console.log("Connected to MongoDB");

// Migrate any legacy per-vendor payment provider credentials to the single
// platform Paystack model (secrets live only in server env).
try {
  const result = await Settings.updateMany(
    {},
    {
      $set: {
        "payments.currency": "NGN",
        "payments.providers": [
          { type: "paystack", enabled: true, sandbox: true },
        ],
      },
    },
  );
  if (result.modifiedCount > 0) {
    console.log(
      `Normalized payment settings for ${result.modifiedCount} vendor(s)`,
    );
  }
} catch (error) {
  console.warn("Payment settings migration skipped:", error.message);
}

const app = express();
app.use(cors());
app.use(
  express.json({
    // Keep the raw request body so the Paystack webhook signature can be
    // verified.
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.use("/api/users", userRouter);
app.use("/api/appointments", apptRouter);
app.use("/api/settings", settingsRouter);
app.use("/api/payments", paymentsRouter);
app.use("/api/clients", clientsRouter);
app.use("/api/admin", adminRouter);

app.use((err, _req, res, _next) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ error: "Internal server error" });
});

// Automatically refund paid appointments whose verification code was not
// redeemed within 1 hour after the appointment time.
const EXPIRY_SWEEP_MS = 60 * 1000;
async function runExpirySweep() {
  try {
    const count = await processExpiredAppointments(new Date());
    if (count > 0) console.log(`Auto-refunded ${count} expired appointment(s)`);
  } catch (error) {
    console.error("Expiry sweep failed:", error.message);
  }
}
setTimeout(runExpirySweep, 5000);
setInterval(runExpirySweep, EXPIRY_SWEEP_MS);

// Automatically email/Send a reminder 24 hours before upcoming appointments.
const REMINDER_SWEEP_MS = 60 * 1000;
async function runReminderSweep() {
  try {
    const count = await processDueReminders(new Date());
    if (count > 0) console.log(`Sent ${count} appointment reminder(s)`);
  } catch (error) {
    console.error("Reminder sweep failed:", error.message);
  }
}
setTimeout(runReminderSweep, 7000);
setInterval(runReminderSweep, REMINDER_SWEEP_MS);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  setIncomingMessageHandler(handleIncomingBaileysMessages);
  connectWhatsApp();
});
