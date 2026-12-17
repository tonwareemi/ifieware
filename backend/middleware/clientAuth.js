import Client from "../models/Client.js";
import { verifyFirebaseIdToken } from "../services/firebaseAuth.js";

function extractBearer(req) {
  const header = req.get("authorization") || "";
  if (!header.toLowerCase().startsWith("bearer ")) return "";
  return header.slice(7).trim();
}

export async function requireClientAuth(req, res, next) {
  const token = extractBearer(req);
  if (!token) {
    return res.status(401).json({
      error: "Sign in with Google to continue.",
      code: "CLIENT_AUTH_REQUIRED",
    });
  }
  try {
    const claims = await verifyFirebaseIdToken(token);
    const uid = claims.user_id || claims.sub;
    const update = {
      email: claims.email || "",
      name: claims.name || claims.email?.split("@")[0] || "Client",
      picture: claims.picture || "",
    };
    if (claims.phone_number) update.phone = claims.phone_number;
    const client = await Client.findOneAndUpdate(
      { id: uid },
      {
        $set: update,
        $setOnInsert: { id: uid, phone: claims.phone_number || "" },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    req.client = client;
    req.clientClaims = claims;
    next();
  } catch (error) {
    return res.status(401).json({
      error: "Your sign-in session expired. Please sign in with Google again.",
      code: "CLIENT_AUTH_INVALID",
      detail: error.message,
    });
  }
}

export async function optionalClientAuth(req, _res, next) {
  const token = extractBearer(req);
  if (!token) return next();
  try {
    const claims = await verifyFirebaseIdToken(token);
    req.clientClaims = claims;
  } catch {
    // Ignore invalid optional tokens.
  }
  next();
}
