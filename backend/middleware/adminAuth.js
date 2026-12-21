import { verifyFirebaseIdToken } from "../services/firebaseAuth.js";

function extractBearer(req) {
  const header = req.get("authorization") || "";
  if (!header.toLowerCase().startsWith("bearer ")) return "";
  return header.slice(7).trim();
}

function parseList(value) {
  return String(value || "")
    .split(/[\s,;]+/)
    .map((item) =>
      item
        .trim()
        // Accept values copied as arrays (e.g. "[a@example.com, b@example.com]")
        // or quoted strings from environment dashboards.
        .replace(/^[\[\]"']+/, "")
        .replace(/[\[\]"']+$/, "")
        .trim()
    )
    .filter(Boolean);
}

// Admin access is granted only to identities explicitly listed in the server
// environment. Email matching is case-insensitive; UID matching is exact.
export function getAdminConfig() {
  const emails = new Set(
    parseList(process.env.ADMIN_EMAILS || process.env.ADMIN_EMAIL).map((email) =>
      email.toLowerCase()
    )
  );
  const uids = new Set(
    parseList(process.env.ADMIN_UIDS || process.env.ADMIN_UID)
  );
  return { emails, uids };
}

export function isAdminClaims(claims) {
  if (!claims) return false;
  const { emails, uids } = getAdminConfig();
  const email = String(claims.email || "").trim().toLowerCase();
  const uid = String(claims.user_id || claims.sub || "").trim();
  return (!!email && emails.has(email)) || (!!uid && uids.has(uid));
}

export function hasConfiguredAdmins() {
  const { emails, uids } = getAdminConfig();
  return emails.size > 0 || uids.size > 0;
}

export async function requireAdminAuth(req, res, next) {
  const token = extractBearer(req);
  if (!token) {
    return res.status(401).json({
      error: "Sign in with an admin account to continue.",
      code: "ADMIN_AUTH_REQUIRED",
    });
  }

  let claims;
  try {
    claims = await verifyFirebaseIdToken(token);
  } catch {
    return res.status(401).json({
      error: "Your sign-in session expired. Please sign in again.",
      code: "ADMIN_AUTH_INVALID",
    });
  }

  if (!isAdminClaims(claims)) {
    return res.status(403).json({
      error: hasConfiguredAdmins()
        ? "This account does not have admin access."
        : "No admin accounts are configured on the server yet.",
      code: "ADMIN_FORBIDDEN",
    });
  }

  const uid = String(claims.user_id || claims.sub || "");
  req.admin = {
    uid,
    email: String(claims.email || ""),
    name: String(claims.name || ""),
    picture: String(claims.picture || ""),
  };
  next();
}
