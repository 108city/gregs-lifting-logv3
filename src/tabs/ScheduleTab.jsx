import React, { useMemo, useState } from "react";
import { computeStreak, computeLongestStreak } from "@/lib/planMapping";
import { usePlan } from "@/lib/usePlan";
import { addDays } from "@/lib/dates";

/**
 * Simple, single-line-per-day schedule.
 *
 * Sources of "completed":
 *   1. BodyOS reports `status: "completed"` — happens automatically when the
 *      user ends a lift workout (the webhook does a date-match on the server).
 *   2. Local tick (db.planTicks[planWorkoutId]) — user tapped the circle.
 *      Used for non-lift days (runs/HIIT/rest) since BodyOS doesn't accept
 *      manual completion writes today. Local-only; stays in this app.
 */
export default function ScheduleTab({ db, setDb }) {
  const { state, loadPlan, data, todayIso, workouts, localTicks, isCompletedEffective, toggleTick } = usePlan(db, setDb);

  // "Show past" toggle — by default we only render today + future, but the
  // user can opt in to see the past 14 days so they can tick anything they
  // forgot to log.
  const [showPast, setShowPast] = useState(false);
  const pastWindowStart = useMemo(() => addDays(todayIso, -14), [todayIso]);

  // Visible list — today + future, plus optionally the last 14 days.
  const displayWorkouts = useMemo(() => {
    const minDate = showPast ? pastWindowStart : todayIso;
    return workouts.filter((w) => !w.scheduled_date || w.scheduled_date >= minDate);
  }, [workouts, todayIso, pastWindowStart, showPast]);

  // Count of un-ticked past days within the past-14-day window — surfaces
  // catch-up work in the toggle button label.
  const pastUntickedCount = useMemo(() => {
    return workouts.filter(
      (w) =>
        w.scheduled_date &&
        w.scheduled_date < todayIso &&
        w.scheduled_date >= pastWindowStart &&
        !isCompletedEffective(w)
    ).length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workouts, todayIso, pastWindowStart, JSON.stringify(localTicks)]);

  const { streak, longestStreak } = useMemo(() => {
    // Stitch local ticks into the workouts list so manual ticks count as completed.
    const stitched = workouts.map((w) =>
      isCompletedEffective(w) ? { ...w, status: "completed" } : w
    );
    return {
      streak: computeStreak(stitched),
      longestStreak: computeLongestStreak(stitched),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workouts, JSON.stringify(localTicks)]);

  const activePlan = data?.active_plan;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-2xl border border-zinc-800 bg-gradient-to-br from-zinc-900 to-zinc-900/40 p-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <div className="text-[11px] uppercase tracking-widest text-emerald-400/80 font-semibold">
              Active plan
            </div>
            <div className="text-base font-semibold text-zinc-100 mt-0.5 truncate">
              {activePlan?.name || "No active plan"}
            </div>
            {activePlan?.focus && (
              <div className="text-[11px] text-zinc-400 mt-0.5 line-clamp-2">{activePlan.focus}</div>
            )}
          </div>
          <div className="shrink-0">
            <StreakBadge streak={streak} longestStreak={longestStreak} />
          </div>
        </div>
      </div>

      {/* List */}
      {state.error && state.data && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.05] px-3 py-2 text-[11px] text-amber-300/90 flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
          Showing cached data — refresh failed: {state.error}
        </div>
      )}

      {/* Past-days toggle */}
      <div className="flex items-center justify-center">
        <button
          type="button"
          onClick={() => setShowPast((v) => !v)}
          className={`text-[11px] uppercase tracking-wider px-3 py-1.5 rounded-full border transition flex items-center gap-2 ${
            showPast
              ? "bg-zinc-800 text-zinc-200 border-zinc-700"
              : "bg-zinc-900/60 text-zinc-400 border-zinc-800 hover:text-zinc-200 hover:border-zinc-700"
          }`}
        >
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={showPast ? "rotate-180 transition-transform" : "transition-transform"}>
            <polyline points="6 9 12 15 18 9" />
          </svg>
          {showPast ? "Hide past days" : "Show past days"}
          {!showPast && pastUntickedCount > 0 && (
            <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/40 text-[11px] tabular-nums font-semibold">
              {pastUntickedCount} unlogged
            </span>
          )}
        </button>
      </div>

      {state.loading && displayWorkouts.length === 0 ? (
        <SkeletonRows />
      ) : state.error && !state.data && displayWorkouts.length === 0 ? (
        <ErrorCard message={state.error} onRetry={() => loadPlan()} />
      ) : displayWorkouts.length === 0 ? (
        <EmptyState
          icon="📅"
          title="Nothing scheduled"
          message="Ask Claude (via BodyOS) to build you a plan — it'll show up here."
        />
      ) : (
        <ul className="rounded-2xl border border-zinc-800 bg-zinc-900/60 divide-y divide-zinc-800/80 overflow-hidden">
          {displayWorkouts.map((w) => (
            <ScheduleRow
              key={w.id || `${w.scheduled_date}-${w.name}`}
              workout={w}
              todayIso={todayIso}
              isTicked={isCompletedEffective(w)}
              tickedByBodyOS={w.status === "completed"}
              onToggle={() => toggleTick(w)}
            />
          ))}
        </ul>
      )}

      <p className="text-[11px] text-zinc-600 leading-relaxed pt-1 text-center">
        A planned lift ticks itself when you finish it in the Log tab.
      </p>
    </div>
  );
}

function ScheduleRow({ workout, todayIso, isTicked, tickedByBodyOS, onToggle }) {
  const date = workout.scheduled_date;
  const isToday = date === todayIso;
  const isPast = date && date < todayIso;
  const type = inferType(workout);
  const dayLabel = formatDayLabel(date);
  const desc = describeWorkout(workout, type);
  const detail = describeDetail(workout, type);
  const isMissed = workout.status === "missed" && !isTicked;

  return (
    <li className={`flex items-center gap-3 px-4 py-3 transition ${isToday ? "bg-emerald-500/[0.04]" : ""}`}>
      <div className="w-16 shrink-0">
        <div className={`text-[11px] uppercase tracking-widest font-semibold ${isToday ? "text-emerald-300" : "text-zinc-500"}`}>
          {dayLabel.weekday}
        </div>
        <div className={`text-[11px] tabular-nums ${isToday ? "text-emerald-300/80" : "text-zinc-500"}`}>
          {dayLabel.dayMonth}
        </div>
      </div>

      <div className="flex-1 min-w-0">
        <div className={`text-sm leading-snug flex items-center gap-2 ${isTicked ? "text-zinc-500 line-through" : isMissed ? "text-zinc-500" : isPast ? "text-zinc-500" : "text-zinc-100"}`}>
          <span>{TYPE_ICON[type] || "·"}</span>
          <span className={isMissed ? "line-through" : ""}>{desc}</span>
          {isMissed && (
            <span className="text-[11px] uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-red-500/15 text-red-300 border border-red-500/40 font-semibold no-underline">
              Missed
            </span>
          )}
        </div>
        {detail && (
          <div className="text-[11px] text-zinc-500 leading-snug mt-0.5 pl-6 truncate">
            {detail}
          </div>
        )}
      </div>

      {isMissed ? (
        <span className="h-9 w-9 rounded-full flex items-center justify-center text-red-400/60" aria-label="Missed">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </span>
      ) : (
        <TickButton
          ticked={isTicked}
          disabled={tickedByBodyOS}
          onClick={onToggle}
          ariaLabel={isTicked ? "Untick" : "Mark done"}
        />
      )}
    </li>
  );
}

function TickButton({ ticked, disabled, onClick, ariaLabel }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      disabled={disabled}
      className={`h-9 w-9 rounded-full flex items-center justify-center transition border-2 ${
        ticked
          ? "bg-emerald-500 border-emerald-400 text-zinc-950 shadow-md shadow-emerald-900/40"
          : "bg-zinc-900 border-zinc-700 hover:border-emerald-500/60 hover:bg-zinc-800 text-transparent"
      } ${disabled ? "cursor-default" : "active:scale-95"}`}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="20 6 9 17 4 12" />
      </svg>
    </button>
  );
}

function StreakBadge({ streak, longestStreak = 0 }) {
  const best = Math.max(longestStreak || 0, streak || 0);
  const isRecord = streak > 0 && streak >= best;
  return (
    <div className="flex items-stretch gap-2">
      {/* Current streak block */}
      {streak > 0 ? (
        <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30">
          <span className="text-base leading-none">🔥</span>
          <div className="leading-tight">
            <div className="text-sm font-semibold text-emerald-300 tabular-nums">{streak}</div>
            <div className="text-[11px] uppercase tracking-widest text-emerald-400/80 font-semibold -mt-0.5">
              day streak
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center px-2.5 py-1.5 rounded-lg bg-zinc-900/60 border border-zinc-800 text-[11px] uppercase tracking-widest text-zinc-500">
          No streak
        </div>
      )}

      {/* Best / record block — beside the streak */}
      {best > 0 && (
        <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border ${
          isRecord
            ? "bg-amber-500/10 border-amber-500/40"
            : "bg-zinc-900/60 border-zinc-800"
        }`}>
          <span className="text-base leading-none">🏆</span>
          <div className="leading-tight">
            <div className={`text-sm font-semibold tabular-nums ${isRecord ? "text-amber-300" : "text-zinc-300"}`}>
              {best}
            </div>
            <div className={`text-[11px] uppercase tracking-widest font-semibold -mt-0.5 ${
              isRecord ? "text-amber-400/80" : "text-zinc-500"
            }`}>
              {isRecord ? "best ever" : "best · beat it"}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SkeletonRows() {
  return (
    <ul className="rounded-2xl border border-zinc-800 bg-zinc-900/60 divide-y divide-zinc-800/80 overflow-hidden">
      {[0, 1, 2, 3, 4].map((i) => (
        <li key={i} className="flex items-center gap-3 px-4 py-3 animate-pulse">
          <div className="w-16 shrink-0">
            <div className="h-2.5 w-10 bg-zinc-800 rounded mb-1" />
            <div className="h-2.5 w-12 bg-zinc-800/60 rounded" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="h-3 w-3/4 bg-zinc-800 rounded" />
          </div>
          <div className="h-9 w-9 rounded-full bg-zinc-800/60" />
        </li>
      ))}
    </ul>
  );
}

function ErrorCard({ message, onRetry }) {
  return (
    <div className="rounded-2xl border border-red-500/30 bg-red-500/[0.04] p-4">
      <div className="text-sm font-semibold text-red-300">Couldn't load your plan</div>
      <div className="text-xs text-zinc-400 mt-1 break-all">{message}</div>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 text-xs font-medium px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-200 border border-zinc-700 hover:bg-zinc-700 transition"
      >
        Try again
      </button>
    </div>
  );
}

function EmptyState({ icon, title, message }) {
  return (
    <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 px-6 py-12 text-center">
      <div className="text-4xl mb-3">{icon}</div>
      <div className="text-zinc-200 font-semibold mb-1">{title}</div>
      <div className="text-sm text-zinc-500 max-w-xs mx-auto">{message}</div>
    </div>
  );
}

/* ─────── helpers ─────── */

const TYPE_ICON = {
  lift: "🏋️",
  run:  "🏃",
  hiit: "⚡",
  rest: "😌",
  walk: "🚶",
  class: "🧘",
  other: "·",
};

function inferType(w) {
  const t = w?.plan?.type;
  if (["lift", "run", "hiit", "rest", "walk", "class"].includes(t)) return t;
  if (Array.isArray(w?.plan?.exercises) && w.plan.exercises.length > 0) return "lift";
  const n = (w?.name || "").toLowerCase();
  if (/run/.test(n)) return "run";
  if (/pilates|yoga|vinyasa|flow|align|mobility/.test(n)) return "class";
  if (/hiit|trib3/.test(n)) return "hiit";
  if (/walk/.test(n)) return "walk";
  if (/rest/.test(n)) return "rest";
  return "other";
}

function describeWorkout(w, type) {
  // The plan's own name is the most informative label ("Long run 18 km",
  // "Tempo run (2/6/2)", "Pilates Align") — prefer it, and only synthesise
  // one when a name is missing.
  if (w?.name) return w.name;
  if (type === "run") {
    const km = w?.plan?.distance_km;
    return km ? `Run ${km} km` : "Run";
  }
  if (type === "rest") return "Rest day";
  if (type === "hiit") return "HIIT class";
  if (type === "class") return "Class";
  if (type === "lift") return "Weights";
  return "Workout";
}

/** Secondary line: class time/location, HR cap, interval structure, notes. */
function describeDetail(w, type) {
  const p = w?.plan || {};
  const bits = [];
  if (type === "class") {
    if (p.time) bits.push(p.time);
    if (p.location) bits.push(p.location);
    if (bits.length) return bits.join(" · ");
  }
  if (p.structure) return p.structure;
  if (type === "run") {
    if (p.hr_cap) bits.push(`HR <${p.hr_cap}`);
    if (bits.length) return bits.join(" · ");
  }
  // Fall back to whatever summary/notes the entry carries.
  const s = w?.summary;
  return s && s.trim() ? s.trim() : null;
}

function formatDayLabel(iso) {
  if (!iso) return { weekday: "—", dayMonth: "" };
  const d = new Date(iso + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return { weekday: iso, dayMonth: "" };
  return {
    weekday: d.toLocaleDateString(undefined, { weekday: "short" }),
    dayMonth: d.toLocaleDateString(undefined, { day: "numeric", month: "short" }),
  };
}
