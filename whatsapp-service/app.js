import express from "express";
import cors from "cors";
import whatsappRouter from "./routes/whatsapp.js";

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "whatsapp-service",
    timestamp: new Date().toISOString(),
  });
});

app.use("/", whatsappRouter);

app.use((err, _req, res, _next) => {
  console.error("Unhandled WhatsApp service error:", err);
  res.status(500).json({ error: "Internal server error" });
});

export default app;
