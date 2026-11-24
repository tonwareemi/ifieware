import express from "express";
import Settings, { DEFAULT_SETTINGS } from "../models/Settings.js";
import { toPlain } from "../utils.js";

const settingsRouter = express.Router();

settingsRouter.get("/:userId", async (req, res) => {
  const { userId } = req.params;
  try {
    let settings = await Settings.findOne({ userId });
    if (!settings) {
      settings = await Settings.create({ userId, ...DEFAULT_SETTINGS });
      return res.status(200).json({ userId, ...DEFAULT_SETTINGS });
    }
    res.status(200).json(toPlain(settings));
  } catch (error) {
    console.error("Error fetching settings:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

settingsRouter.put("/:userId", async (req, res) => {
  const { userId } = req.params;
  const { notifications, availability, payments } = req.body;
  try {
    let current = await Settings.findOne({ userId });
    if (!current) {
      current = await Settings.create({ userId, ...DEFAULT_SETTINGS });
    }
    const updated = {
      notifications: notifications
        ? { ...current.notifications, ...notifications }
        : current.notifications,
      availability: availability
        ? { ...current.availability, ...availability }
        : current.availability,
      payments: payments
        ? { ...current.payments?.toObject?.(), ...current.payments, ...payments }
        : current.payments,
    };
    await Settings.updateOne({ userId }, updated);
    res.status(200).json({ ...toPlain(current), ...updated });
  } catch (error) {
    console.error("Error updating settings:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default settingsRouter;
