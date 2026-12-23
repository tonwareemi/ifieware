import "dotenv/config";
import app from "../app.js";
import { connectDatabase } from "../db.js";

let initPromise = null;

async function initialize() {
  if (!initPromise) {
    initPromise = connectDatabase().catch((error) => {
      initPromise = null;
      throw error;
    });
  }
  return initPromise;
}

export default async function handler(req, res) {
  try {
    await initialize();
    return app(req, res);
  } catch (error) {
    console.error("Server initialization error:", error.message);
    if (!res.headersSent) {
      res.status(500).json({ error: "Internal server error" });
    }
  }
}
