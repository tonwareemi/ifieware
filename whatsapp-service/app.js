import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import whatsappRouter from "./routes/whatsapp.js";
import { getWhatsAppStatus } from "./services/whatsapp.js";

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

const DATABASE_STATES = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

app.get("/health", (_req, res) => {
  const databaseState = DATABASE_STATES[mongoose.connection.readyState] || "unknown";
  const whatsapp = getWhatsAppStatus();
  res.json({
    status: "ok",
    service: "whatsapp-service",
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    checks: {
      database: databaseState === "connected",
      whatsapp: whatsapp.connected,
    },
    database: {
      state: databaseState,
      connected: databaseState === "connected",
    },
    whatsapp: {
      connected: whatsapp.connected,
      socketActive: whatsapp.socketActive,
      authStorage: whatsapp.authStorage,
    },
  });
});

app.use("/", whatsappRouter);

app.use((err, _req, res, _next) => {
  console.error("Unhandled WhatsApp service error:", err);
  res.status(500).json({ error: "Internal server error" });
});

export default app;
