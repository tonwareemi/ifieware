import express from "express";
import cors from "cors";
import whatsappRouter from "./routes/whatsapp.js";
import { getWhatsAppStatus } from "./services/whatsapp.js";
import { isDatabaseConnected } from "./db.js";

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_req, res) => {
  const databaseConnected = isDatabaseConnected();
  const whatsapp = getWhatsAppStatus();
  res.json({
    status: "ok",
    service: "whatsapp-service",
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    checks: {
      database: databaseConnected,
      whatsapp: whatsapp.connected,
    },
    database: {
      state: databaseConnected ? "connected" : "disconnected",
      connected: databaseConnected,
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