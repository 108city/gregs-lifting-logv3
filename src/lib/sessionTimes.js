// When did a workout actually happen? Shared by the app, the MCP server and the
// BodyOS payload mapper.
//
// `workout.date` is always right. Clock times are only trusted when they fit
// that date: re-saving an October workout in January must never make it a
// January workout.

const TZ = "Europe/Amsterdam";
const MAX_SESSION_MS = 6 * 60 * 60 * 1000;

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
});

/** YYYY-MM-DD in Amsterdam for a Date. */
export const amsterdamDate = (d) => dayFormat.format(d);

function parse(v) {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Workout ids begin with a base-36 millisecond timestamp: the first autosave. */
function startFromId(id) {
  if (typeof id !== "string" || !/^[0-9a-z]{9,}$/.test(id)) return null;
  return parse(parseInt(id.slice(0, 8), 36));
}

/**
 * The stored times that fit the workout's date, as { startedAt, endedAt } ISO
 * strings or nulls. A session may end after midnight if it began on the date.
 */
export function knownTimes(workout) {
  const date = workout?.date;
  const start = [parse(workout?.startedAt), startFromId(workout?.id)]
    .find((d) => d && amsterdamDate(d) === date) || null;
  const end = parse(workout?.endedAt);
  const length = start && end ? end - start : null;
  const endFits = !!end && (
    amsterdamDate(end) === date || (length > 0 && length <= MAX_SESSION_MS)
  );
  const startFits = !!start && (!endFits || (length > 0 && length <= MAX_SESSION_MS));
  return {
    startedAt: startFits ? start.toISOString() : null,
    endedAt: endFits ? end.toISOString() : null,
  };
}

/**
 * Time fields to store when a workout is saved over `existing` (or is new).
 * Times already recorded are kept. `ending` stamps the end as now, but only
 * when now belongs to the workout's own date. Unknown times are left out.
 */
export function timesForSave({ id, date, existing = null, ending = false, now = new Date() }) {
  const kept = knownTimes({ id, date, startedAt: existing?.startedAt, endedAt: existing?.endedAt });
  const endedAt = kept.endedAt ||
    (ending ? knownTimes({ id, date, startedAt: kept.startedAt, endedAt: now }).endedAt : null);
  return {
    ...(kept.startedAt ? { startedAt: kept.startedAt } : {}),
    ...(endedAt ? { endedAt } : {}),
  };
}
