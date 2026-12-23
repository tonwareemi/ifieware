import "dotenv/config";
import app from "./app.js";
import { connectDatabase } from "./db.js";
import { processExpiredAppointments } from "./services/paymentFlow.js";
import { processDueReminders } from "./services/reminders.js";

await connectDatabase();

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

// Automatically email clients 24 hours before upcoming appointments. WhatsApp
// reminders are sent by the separate whatsapp-service.
const REMINDER_SWEEP_MS = 60 * 1000;
async function runReminderSweep() {
  try {
    const count = await processDueReminders(new Date());
    if (count > 0) console.log(`Sent ${count} appointment email reminder(s)`);
  } catch (error) {
    console.error("Reminder sweep failed:", error.message);
  }
}
setTimeout(runReminderSweep, 7000);
setInterval(runReminderSweep, REMINDER_SWEEP_MS);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
