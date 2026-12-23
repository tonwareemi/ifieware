import "dotenv/config";
import app from "./app.js";
import { connectDatabase } from "./db.js";
import {
  connectWhatsApp,
  setIncomingMessageHandler,
} from "./services/whatsapp.js";
import { handleIncomingBaileysMessages } from "./services/whatsappInbound.js";
import { startReminderScheduler } from "./services/reminders.js";

await connectDatabase();
setIncomingMessageHandler(handleIncomingBaileysMessages);

const PORT = process.env.PORT || 4000;
const server = app.listen(PORT, () => {
  console.log(`WhatsApp service running on http://localhost:${PORT}`);
  connectWhatsApp();
  startReminderScheduler();
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    console.log(`Received ${signal}, shutting down WhatsApp service...`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
