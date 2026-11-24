import express from "express";
import { google } from "googleapis";
import GoogleToken from "../models/GoogleToken.js";
import Appointment from "../models/Appointment.js";

const googleRouter = express.Router();

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "";
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || "";
const REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI || "http://localhost:3000/google/callback";

const SCOPES = ["https://www.googleapis.com/auth/calendar"];

function getOAuth2Client() {
  return new google.auth.OAuth2(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, REDIRECT_URI);
}

googleRouter.get("/auth", (_req, res) => {
  if (!GOOGLE_CLIENT_ID) {
    return res.status(400).json({ error: "Google Calendar not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env" });
  }
  const oauth2Client = getOAuth2Client();
  const url = oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: SCOPES,
    prompt: "consent",
  });
  res.json({ url });
});

googleRouter.get("/callback", async (req, res) => {
  const { code, state } = req.query;
  if (!code) {
    return res.status(400).json({ error: "Missing authorization code" });
  }
  try {
    const oauth2Client = getOAuth2Client();
    const { tokens } = await oauth2Client.getToken(code);
    const ticket = await oauth2Client.verifyIdToken({ idToken: tokens.id_token, audience: GOOGLE_CLIENT_ID });
    const payload = ticket.getPayload();
    const userId = state || payload?.sub || "default";
    await GoogleToken.findOneAndUpdate(
      { userId },
      { userId, tokens },
      { upsert: true, new: true }
    );
    res.redirect(`http://localhost:5173/dashboard?google=connected`);
  } catch (error) {
    console.error("OAuth callback error:", error);
    res.redirect(`http://localhost:5173/dashboard?google=error`);
  }
});

googleRouter.get("/:userId/status", async (req, res) => {
  const { userId } = req.params;
  try {
    const tokenDoc = await GoogleToken.findOne({ userId });
    if (!tokenDoc) {
      return res.json({ connected: false });
    }
    const parsed = tokenDoc.tokens;
    const oauth2Client = getOAuth2Client();
    oauth2Client.setCredentials(parsed);
    try {
      const calendar = google.calendar({ version: "v3", auth: oauth2Client });
      const calendarList = await calendar.calendarList.list({ maxResults: 1 });
      const primary = calendarList.data.items?.[0];
      return res.json({
        connected: true,
        email: primary?.summary || "Google Calendar",
        lastSynced: parsed.lastSynced || null,
      });
    } catch {
      return res.json({ connected: false });
    }
  } catch (error) {
    console.error("Status check error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

googleRouter.post("/:userId/sync", async (req, res) => {
  const { userId } = req.params;
  try {
    const tokenDoc = await GoogleToken.findOne({ userId });
    if (!tokenDoc) {
      return res.status(400).json({ error: "Google Calendar not connected" });
    }
    const parsed = tokenDoc.tokens;
    const oauth2Client = getOAuth2Client();
    oauth2Client.setCredentials(parsed);

    if (parsed.expiry_date && parsed.expiry_date < Date.now()) {
      const { credentials } = await oauth2Client.refreshAccessToken();
      parsed.expiry_date = credentials.expiry_date;
      parsed.access_token = credentials.access_token;
      parsed.refresh_token = credentials.refresh_token || parsed.refresh_token;
      await GoogleToken.updateOne({ userId }, { tokens: parsed });
      oauth2Client.setCredentials(parsed);
    }

    const calendar = google.calendar({ version: "v3", auth: oauth2Client });
    const appointments = await Appointment.find({ userId });
    if (!appointments.length) {
      return res.json({ synced: 0, message: "No appointments to sync" });
    }
    let synced = 0;
    for (const appt of appointments) {
      if (appt.googleSynced && appt.googleEventId) continue;
      const startTime = `${appt.date}T${appt.time}:00`;
      const startDate = new Date(startTime);
      const endDate = new Date(startDate.getTime() + (appt.duration || 60) * 60000);
      const event = {
        summary: appt.title,
        description: appt.notes || "",
        start: { dateTime: startDate.toISOString(), timeZone: "UTC" },
        end: { dateTime: endDate.toISOString(), timeZone: "UTC" },
        attendees: appt.email ? [{ email: appt.email, displayName: appt.client }] : [],
      };
      try {
        const created = await calendar.events.insert({
          calendarId: "primary",
          requestBody: event,
        });
        await Appointment.updateOne(
          { userId, id: appt.id },
          { googleEventId: created.data.id, googleSynced: true }
        );
        synced++;
      } catch (e) {
        console.error(`Failed to sync appointment ${appt.id}:`, e);
      }
    }
    parsed.lastSynced = new Date().toISOString();
    await GoogleToken.updateOne({ userId }, { tokens: parsed });
    res.json({ synced, total: appointments.length, message: `Synced ${synced} of ${appointments.length} appointments` });
  } catch (error) {
    console.error("Sync error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

googleRouter.post("/:userId/disconnect", async (req, res) => {
  const { userId } = req.params;
  try {
    await GoogleToken.deleteOne({ userId });
    res.json({ success: true, message: "Google Calendar disconnected" });
  } catch (error) {
    console.error("Disconnect error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default googleRouter;
