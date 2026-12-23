import express from "express";
import cors from "cors";
import userRouter from "./routes/user.js";
import apptRouter from "./routes/appointments.js";
import settingsRouter from "./routes/settings.js";
import paymentsRouter from "./routes/payments.js";
import clientsRouter from "./routes/clients.js";
import adminRouter from "./routes/admin.js";

const app = express();
app.use(cors());
app.use(
  express.json({
    // Keep the raw request body so the Paystack webhook signature can be
    // verified.
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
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

export default app;
