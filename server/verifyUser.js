// server/verifyUser.js
//
// Checks that a request to one of this app's /api routes comes from the
// signed-in owner: a valid Firebase ID token (Authorization: Bearer …) whose
// verified email matches LIFTING_ALLOWED_EMAIL.
//
// Until LIFTING_ALLOWED_EMAIL is set in the server environment the check is
// NOT enforced (requests pass, with a warning) so the app keeps working while
// sign-in is being rolled out. Set it to switch enforcement on.

import { createRemoteJWKSet, jwtVerify } from "jose";

const PROJECT_ID = "lifting-log-50bb9";
const JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")
);

/** Returns true if the request may proceed; otherwise it has already replied. */
export async function requireUser(req, res) {
  const allowed = (process.env.LIFTING_ALLOWED_EMAIL || "").trim().toLowerCase();
  if (!allowed) {
    console.warn("[auth] LIFTING_ALLOWED_EMAIL not set — endpoint is NOT protected");
    return true;
  }
  const header = req.headers?.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) {
    res.status(401).json({ error: "unauthorized", message: "Sign in required." });
    return false;
  }
  try {
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: `https://securetoken.google.com/${PROJECT_ID}`,
      audience: PROJECT_ID,
    });
    const email = String(payload.email || "").toLowerCase();
    if (payload.email_verified === true && email === allowed) return true;
    res.status(403).json({ error: "forbidden", message: "This account can't use this app." });
    return false;
  } catch {
    res.status(401).json({ error: "unauthorized", message: "Sign-in expired. Reopen the app." });
    return false;
  }
}
