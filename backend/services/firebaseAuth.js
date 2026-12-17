import crypto from "crypto";

const PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.VITE_FIREBASE_PROJECT_ID ||
  "saas-6127b";

const GOOGLE_CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

let certCache = { certs: {}, expiresAt: 0 };

function decodeJsonPart(part) {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
}

async function getGoogleCerts() {
  if (certCache.expiresAt > Date.now() && Object.keys(certCache.certs).length) {
    return certCache.certs;
  }
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error("Could not fetch Google signing certificates");
  }
  const certs = await res.json();
  const cacheControl = res.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 60 * 60 * 1000;
  certCache = { certs, expiresAt: Date.now() + maxAgeMs };
  return certs;
}

/**
 * Verify a Firebase client ID token using Google's public secure-token
 * certificates. Returns the decoded token claims when valid.
 */
export async function verifyFirebaseIdToken(idToken) {
  if (!idToken || typeof idToken !== "string") {
    throw new Error("Missing ID token");
  }
  const parts = idToken.split(".");
  if (parts.length !== 3) throw new Error("Malformed ID token");
  const [encodedHeader, encodedPayload, encodedSignature] = parts;

  let header;
  let payload;
  try {
    header = decodeJsonPart(encodedHeader);
    payload = decodeJsonPart(encodedPayload);
  } catch {
    throw new Error("Malformed ID token");
  }

  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Unsupported token algorithm");
  }

  const certs = await getGoogleCerts();
  const cert = certs[header.kid];
  if (!cert) throw new Error("Unknown token signing key");

  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(`${encodedHeader}.${encodedPayload}`);
  verifier.end();
  const signature = Buffer.from(encodedSignature, "base64url");
  if (!verifier.verify(cert, signature)) {
    throw new Error("Invalid token signature");
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${PROJECT_ID}`;
  if (payload.aud !== PROJECT_ID) throw new Error("Invalid token audience");
  if (payload.iss !== expectedIssuer) throw new Error("Invalid token issuer");
  if (!payload.sub || typeof payload.sub !== "string") {
    throw new Error("Invalid token subject");
  }
  if (typeof payload.exp !== "number" || payload.exp <= nowSeconds) {
    throw new Error("Token has expired");
  }
  if (typeof payload.iat !== "number" || payload.iat > nowSeconds + 60) {
    throw new Error("Token issued in the future");
  }
  if (payload.auth_time && payload.auth_time > nowSeconds + 60) {
    throw new Error("Invalid auth time");
  }

  return payload;
}
