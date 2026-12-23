import mongoose from "mongoose";
import Settings from "./models/Settings.js";

let connectionPromise = null;

mongoose.connection.on("error", (err) => console.error("MongoDB error:", err));
mongoose.connection.on("disconnected", () => {
  connectionPromise = null;
});

// Migrate any legacy per-vendor payment provider credentials to the single
// platform Paystack model (secrets live only in server env).
async function migratePaymentSettings() {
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
      }
    );
    if (result.modifiedCount > 0) {
      console.log(
        `Normalized payment settings for ${result.modifiedCount} vendor(s)`
      );
    }
  } catch (error) {
    console.warn("Payment settings migration skipped:", error.message);
  }
}

// Connects (or reuses) the MongoDB connection. Safe for serverless cold
// starts because the connection promise is cached per process.
export async function connectDatabase() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!connectionPromise) {
    const mongoUri =
      process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/ifieware";
    connectionPromise = mongoose
      .connect(mongoUri)
      .then(async () => {
        console.log("Connected to MongoDB");
        await migratePaymentSettings();
        return mongoose.connection;
      })
      .catch((error) => {
        connectionPromise = null;
        throw error;
      });
  }
  return connectionPromise;
}
