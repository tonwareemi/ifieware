import mongoose from "mongoose";
import Appointment from "./models/Appointment.js";

let connectionPromise = null;

mongoose.connection.on("error", (err) =>
  console.error("WhatsApp service MongoDB error:", err)
);
mongoose.connection.on("disconnected", () => {
  connectionPromise = null;
});

// Before WhatsApp reminders had their own field, reminder24hSentAt meant a
// 24-hour reminder had already gone out (email + WhatsApp). Treat those older
// appointments as already having their 24-hour WhatsApp reminder sent so the
// new sweep does not duplicate it.
async function migrateLegacyReminderState() {
  try {
    const result = await Appointment.updateMany(
      {
        reminder24hSentAt: { $ne: null },
        reminder24hWhatsAppSentAt: { $exists: false },
      },
      [{ $set: { reminder24hWhatsAppSentAt: "$reminder24hSentAt" } }]
    );
    if (result.modifiedCount > 0) {
      console.log(
        `Migrated WhatsApp reminder state for ${result.modifiedCount} appointment(s)`
      );
    }
  } catch (error) {
    console.warn("WhatsApp reminder state migration skipped:", error.message);
  }
}

export async function connectDatabase() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!connectionPromise) {
    const mongoUri =
      process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/ifieware";
    connectionPromise = mongoose
      .connect(mongoUri)
      .then(async () => {
        console.log("WhatsApp service connected to MongoDB");
        await migrateLegacyReminderState();
        return mongoose.connection;
      })
      .catch((error) => {
        connectionPromise = null;
        throw error;
      });
  }
  return connectionPromise;
}
