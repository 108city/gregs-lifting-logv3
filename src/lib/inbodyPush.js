// Browser-side push of a completed workout to BodyOS, via the same-origin
// proxy (/api/inbody-push) so the bearer token never reaches the client.
import { authFetch } from "./authFetch.js";
import { toInbodyPayload } from "./inbodyWebhook.js";

const PROXY_URL = "/api/inbody-push";

/** Push a finished workout. Never throws; resolves to whether BodyOS took it. */
export function pushToInbody(workout, ctx = {}) {
  // Belt-and-braces: only push completed workouts.
  if (!workout || workout.completed === false) return Promise.resolve(false);

  const payload = toInbodyPayload(workout, ctx);

  return authFetch(PROXY_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    // 15s upper bound, so a slow webhook can't hang forever.
    signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout
      ? AbortSignal.timeout(15_000)
      : undefined,
  })
    .then(async (res) => {
      const body = await res.json().catch(() => ({}));
      if (res.ok && !body.skipped) return true;
      console.warn("[inbody-webhook]", res.status, body);
      return false;
    })
    .catch((e) => {
      console.warn("[inbody-webhook] push failed", e?.message || e);
      return false;
    });
}
