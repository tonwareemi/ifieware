import "./env.js";
import app from "./app.js";
import { connectDatabase, disconnectDatabase } from "./db.js";
import {
  connectWhatsApp,
  setIncomingMessageHandler,
} from "./services/whatsapp.js";
import { handleIncomingBaileysMessages } from "./services/whatsappInbound.js";
import { startReminderScheduler } from "./services/reminders.js";
import { getCareNotifyNumber } from "./services/whatsappAssistant.js";

await connectDatabase();
const careNotifyNumber = getCareNotifyNumber();
if (careNotifyNumber) {
  console.log(
    `WhatsApp team escalations will be sent to ***${careNotifyNumber.slice(-4)}`
  );
} else {
  console.warn(
    "WHATSAPP_CARE_NOTIFY_NUMBER is not configured or invalid on the WhatsApp service; team escalations will NOT be sent."
  );
}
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
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
