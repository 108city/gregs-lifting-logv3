// Browser-side push of a completed workout to BodyOS, via the same-origin
// proxy (/api/inbody-push) so the bearer token never reaches the client.
import { authFetch } from "./authFetch.js";
import { toInbodyPayload } from "./inbodyWebhook.js";

const PROXY_URL = "/api/inbody-push";

/**
 * Fire-and-forget push. Never throws, never blocks the caller.
 * Call this after the workout has been written to Firestore.
 */
export function pushToInbody(workout, ctx = {}) {
  // Belt-and-braces: only push completed workouts.
  if (!workout || workout.completed === false) return;

  const payload = toInbodyPayload(workout, ctx);

  // Don't await; consumer expects fire-and-forget.
  authFetch(PROXY_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    // 15s upper bound — never freeze the UI on a slow webhook.
    signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout
      ? AbortSignal.timeout(15_000)
      : undefined,
  })
    .then((res) => {
      if (!res.ok) {
        return res.text().then((body) => {
          console.warn("[inbody-webhook]", res.status, body);
        });
      }
    })
    .catch((e) => {
      console.warn("[inbody-webhook] push failed", e?.message || e);
    });
}

