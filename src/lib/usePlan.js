import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { authFetch } from "./authFetch.js";
import { localIso, addDays } from "./dates.js";

const PLAN_FETCH_URL = "/api/plan-upcoming";
const CACHE_KEY = "lifting-log:plan-cache";
const REFETCH_ON_FOCUS_MIN_AGE_MS = 60_000; // don't refetch on focus more than once a minute

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.data) return null;
    return parsed; // { data, cachedAt }
  } catch {
    return null;
  }
}

function writeCache(data) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ data, cachedAt: Date.now() }));
  } catch {
    /* quota or disabled — fine */
  }
}

/**
 * The dated plan: BodyOS's schedule plus local overrides, kept in a cache so it
 * shows at once and offline. Used by the Schedule tab and the Log tab's Today.
 */
export function usePlan(db, setDb) {
  // Hydrate from localStorage cache immediately so the tab feels instant.
  const [state, setState] = useState(() => {
    const cached = readCache();
    if (cached?.data) {
      return { loading: false, refreshing: false, error: null, data: cached.data };
    }
    return { loading: true, refreshing: false, error: null, data: null };
  });
  const lastFetchedAtRef = useRef(readCache()?.cachedAt || 0);

  const loadPlan = useCallback(async ({ background = false } = {}) => {
    setState((s) => ({
      ...s,
      // Only show the full skeleton if we have nothing to display.
      loading: !background && !s.data,
      refreshing: !!s.data || background,
      error: null,
    }));
    try {
      // Fetch 4 weeks back (so streak can walk through history) and ~4 months
      // ahead (so the whole active plan, and any future blocks, are returned —
      // a 14-day window was clipping multi-week plans).
      const today = localIso();
      const qs = new URLSearchParams({ from: addDays(today, -28), to: addDays(today, 120) });
      const res = await authFetch(`${PLAN_FETCH_URL}?${qs.toString()}`, {
        signal: AbortSignal.timeout(15_000),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        // Surface the upstream message when the proxy includes one (proxy
        // returns { error, message } on caught exceptions). Falls back to
        // the generic error or status code.
        const detail = [json?.error, json?.message].filter(Boolean).join(" — ");
        throw new Error(detail || `HTTP ${res.status}`);
      }
      // Never replace a good cached plan with something that isn't one.
      if (!Array.isArray(json?.workouts)) throw new Error("unexpected reply from the plan service");
      writeCache(json);
      lastFetchedAtRef.current = Date.now();
      setState({ loading: false, refreshing: false, error: null, data: json });
    } catch (e) {
      setState((s) => ({
        ...s,
        loading: false,
        refreshing: false,
        // Keep showing stale data on error — don't blow away the cache.
        error: e?.message || String(e),
      }));
    }
  }, []);

  // First load: kick a fetch. If we hydrated from cache, this runs as a
  // background refresh (no skeleton); otherwise as the initial load.
  useEffect(() => {
    loadPlan({ background: !!state.data });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadPlan]);

  // Refetch when the tab becomes visible again, but throttle — if we
  // refetched less than a minute ago, skip. Plan data changes maybe once a day.
  useEffect(() => {
    function onVis() {
      if (document.hidden) return;
      if (Date.now() - lastFetchedAtRef.current < REFETCH_ON_FOCUS_MIN_AGE_MS) return;
      loadPlan({ background: true });
    }
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [loadPlan]);

  const data = state.data;
  const todayIso = localIso();

  // Full chronological list (past + today + future) — needed for streak.
  // Merges locally-managed db.schedule entries with BodyOS workouts.
  // Local entries WIN on date conflicts — the lifting log is the source of
  // truth for the user's schedule; BodyOS is treated as fallback for dates
  // the user hasn't explicitly scheduled locally.
  const workouts = useMemo(() => {
    const localByDate = new Map();
    for (const e of (db?.schedule || [])) {
      if (!e?.date) continue;
      localByDate.set(e.date, {
        id: e.id,
        scheduled_date: e.date,
        name: e.name || "Workout",
        focus: null,
        summary: e.notes || null,
        plan: { type: e.type || "other", notes: e.notes || null },
        // Carry an explicit status if the entry has one (e.g. "missed"),
        // otherwise it's a normal planned day.
        status: e.status || "planned",
        completed_at: null,
        _source: "local",
        _type: e.type || "other",
        _blockName: e.blockName || null,
      });
    }
    const fromBodyOS = Array.isArray(data?.workouts) ? data.workouts : [];
    const merged = [...localByDate.values()];
    for (const w of fromBodyOS) {
      if (!localByDate.has(w.scheduled_date)) {
        merged.push({ ...w, _source: "bodyos", _type: w.plan?.type || "other" });
      }
    }
    return merged.sort(
      (a, b) => (a.scheduled_date || "").localeCompare(b.scheduled_date || "")
    );
  }, [data, db?.schedule]);

  const localTicks = db?.planTicks || {};
  const isLocallyTicked = (w) => !!localTicks[w?.id];
  const isCompletedEffective = (w) => w?.status === "completed" || isLocallyTicked(w);

  const toggleTick = (workout) => {
    if (!workout?.id) return;
    const id = workout.id;
    const wasLocallyTicked = !!localTicks[id];
    const wasCompletedUpstream = workout.status === "completed";

    // Compute the new local-tick state and apply optimistically.
    const nextTicks = { ...localTicks };
    const willTick = !wasLocallyTicked && !wasCompletedUpstream;
    if (wasLocallyTicked) {
      delete nextTicks[id];
    } else if (willTick) {
      nextTicks[id] = { tickedAt: new Date().toISOString() };
      try {
        confetti({
          particleCount: 90,
          spread: 65,
          origin: { y: 0.7 },
          colors: ["#059669", "#10b981", "#34d399", "#6ee7b7"],
          ticks: 200,
        });
      } catch { /* ignore */ }
    } else {
      // Already completed upstream, not locally ticked — no-op.
      return;
    }
    setDb((cur) => ({ ...cur, planTicks: nextTicks }));

    // Try to mirror to BodyOS in the background. On failure, revert the
    // local tick state so the UI doesn't claim ✓ that BodyOS doesn't know about.
    const isLocalOnlyEntry = workout._source === "local";
    if (isLocalOnlyEntry) {
      // Local-only entries (from db.schedule, no BodyOS counterpart) don't
      // sync — there's nothing to update on the BodyOS side.
      return;
    }
    const action = wasLocallyTicked ? "untick" : "complete";
    authFetch("/api/plan-tick", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        external_id: id,
        action,
        ...(action === "complete" ? { completed_at: nextTicks[id]?.tickedAt } : {}),
      }),
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout
        ? AbortSignal.timeout(10_000)
        : undefined,
    })
      .then(async (res) => {
        if (!res.ok) {
          const text = await res.text().catch(() => "");
          throw new Error(`HTTP ${res.status} ${text.slice(0, 200)}`);
        }
      })
      .catch((e) => {
        console.warn("[plan-tick] sync failed; reverting local tick", e);
        // Revert the optimistic update.
        setDb((cur) => {
          const cur_ticks = cur?.planTicks || {};
          const rolled = { ...cur_ticks };
          if (wasLocallyTicked) {
            rolled[id] = { tickedAt: new Date().toISOString() };
          } else {
            delete rolled[id];
          }
          return { ...cur, planTicks: rolled };
        });
      });
  };

  return { state, loadPlan, data, todayIso, workouts, localTicks, isCompletedEffective, toggleTick };
}
