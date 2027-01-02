// The rules behind logging a workout and reading progress from it. No React and
// no storage, so tests/workout.test.js can pin them down.
import { addDays } from "./dates.js";

export const genId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);

const norm = (s) => String(s || "").toLowerCase().trim();
const clamp = (v, max) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0;
};
const sameExercise = (entry, { exerciseId, name }) =>
  (exerciseId != null && entry?.exerciseId === exerciseId) || (!!name && norm(entry?.exerciseName) === norm(name));
const topKg = (sets) => (sets || []).reduce((m, s) => Math.max(m, Number(s?.kg) || 0), 0);
const didReps = (s) => Number(s?.reps) > 0;
const finished = (w) => !!w?.date && w.completed !== false;

/** "Superset: EZ Bar Pushdown" → "EZ Bar Pushdown" */
export const shortName = (name) => String(name || "").replace(/^superset:\s*/i, "");

/* ───────────── Starting a workout ───────────── */

/** The most recent finished session of an exercise before `date`, any program. */
export function lastEntry(log, exercise, date) {
  let best = null;
  for (const w of log || []) {
    if (!finished(w) || w.date >= date || (best && w.date <= best.date)) continue;
    const entry = (w.entries || []).find((e) => sameExercise(e, exercise) && (e.sets || []).some(didReps));
    if (entry) best = { date: w.date, sets: entry.sets };
  }
  return best;
}

/** "6–8 reps · Start at 67.5 kg." → 67.5 */
export function startWeight(note) {
  const m = String(note || "").match(/start at\s+(\d+(?:[.,]\d+)?)\s*kg/i);
  return m ? Number(m[1].replace(",", ".")) : null;
}

/**
 * The editable state for one program day on one date: what's already saved for
 * it, or a fresh session pre-filled from last time. Each set carries `done`.
 */
export function seedWorkout(db, program, day, date) {
  const log = db?.log || [];
  const existing = log.find((w) => w.date === date && w.programId === program.id && w.dayId === day.id) || null;
  const previous = log
    .filter((w) => finished(w) && w.programId === program.id && w.dayId === day.id && w.date < date)
    .sort((a, b) => b.date.localeCompare(a.date))[0];

  const fresh = (item) => {
    const prev = previous?.entries?.find((e) => e.exerciseId === item.exerciseId);
    const fallback = prev ? null : startWeight(item.note) ??
      (topKg(lastEntry(log, { exerciseId: item.exerciseId, name: item.name }, date)?.sets) || null);
    const count = Math.max(1, Math.min(100, parseInt(item.sets, 10) || 1));
    return {
      id: genId(),
      exerciseId: item.exerciseId,
      exerciseName: item.name,
      rating: null,
      sets: Array.from({ length: count }, (_, i) => {
        const kg = prev ? (prev.sets?.[i] ?? prev.sets?.at(-1))?.kg : fallback;
        return { reps: String(parseInt(item.reps, 10) || 0), kg: kg != null ? String(kg) : "", done: false };
      }),
    };
  };

  const items = day.items || [];
  if (!existing) return { sessionId: null, entries: items.map(fresh) };

  // Skipped sets aren't saved with a finished workout, so offer them again.
  const left = [...(existing.entries || [])];
  const restore = (e, blank) => {
    const sets = (e.sets || []).map((s) => ({
      reps: String(s.reps ?? ""), kg: String(s.kg ?? ""),
      done: existing.completed !== false || s.done === true,
    }));
    return {
      id: genId(), exerciseId: e.exerciseId, exerciseName: e.exerciseName, rating: e.rating ?? null,
      sets: [...sets, ...(blank?.sets.slice(sets.length) || [])],
    };
  };
  const entries = items.map((item) => {
    const i = left.findIndex((e) => e.exerciseId === item.exerciseId);
    return i < 0 ? fresh(item) : restore(left.splice(i, 1)[0], fresh(item));
  });
  return { sessionId: existing.id, entries: [...entries, ...left.map((e) => restore(e))] };
}

/** Group entries into cards: one exercise, or the exercises of a superset. */
export function groupEntries(entries, items = []) {
  const groups = [];
  for (const entry of entries) {
    const item = items.find((it) => it.exerciseId === entry.exerciseId) || null;
    const superset = item?.supersetGroupId || null;
    const open = groups.at(-1);
    if (superset && open?.superset === superset) open.members.push({ entry, item });
    else groups.push({ key: entry.id, superset, members: [{ entry, item }] });
  }
  return groups.map((g) => ({ ...g, rest: Number(g.members[0].item?.rest) || 0, steps: steps(g.members) }));
}

/** Sets in the order they're done; a superset alternates between exercises. */
function steps(members) {
  const out = [];
  const rounds = Math.max(0, ...members.map((m) => m.entry.sets.length));
  for (let i = 0; i < rounds; i++) {
    const round = members.filter((m) => m.entry.sets[i]);
    round.forEach((m, n) => out.push({ ...m, index: i, set: m.entry.sets[i], endsRound: n === round.length - 1 }));
  }
  return out;
}

export const isGroupDone = (g) => g.steps.length > 0 && g.steps.every((s) => s.set.done);

/* ───────────── Editing sets ───────────── */

/** Small jumps for light lifts, 2.5 kg for the rest. */
export function stepKg(value, direction) {
  const kg = Number(value) || 0;
  const step = (direction > 0 ? kg < 12 : kg <= 12) ? 1 : 2.5;
  return String(Math.max(0, Math.round((kg + direction * step) * 100) / 100));
}

/** Change one set. Later sets still to do that had the same value follow it. */
export function editSet(entries, entryId, index, field, value) {
  return entries.map((e) => {
    if (e.id !== entryId) return e;
    const before = e.sets[index][field];
    return {
      ...e,
      sets: e.sets.map((s, i) =>
        i === index || (i > index && !s.done && !e.sets[index].done && s[field] === before) ? { ...s, [field]: value } : s
      ),
    };
  });
}

export const markSet = (entries, entryId, index, done) =>
  entries.map((e) => (e.id !== entryId ? e : { ...e, sets: e.sets.map((s, i) => (i === index ? { ...s, done } : s)) }));

export const markAll = (entries) => entries.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, done: true })) }));

export function countSets(entries) {
  const sets = entries.flatMap((e) => e.sets);
  return { total: sets.length, done: sets.filter((s) => s.done).length };
}

/** Entries as stored. A finished workout holds only the sets that were ticked. */
export function toSavedEntries(entries, completed) {
  return entries
    .map((e) => ({
      exerciseId: e.exerciseId,
      exerciseName: e.exerciseName,
      rating: e.rating ?? null,
      sets: e.sets
        .filter((s) => !completed || s.done)
        .map((s) => ({
          reps: Math.floor(clamp(s.reps, 10000)), kg: clamp(s.kg, 100000),
          ...(!completed && s.done ? { done: true } : {}),
        })),
    }))
    .filter((e) => e.sets.length > 0);
}

/* ───────────── Results ───────────── */

export const workoutVolume = (w) =>
  Math.round((w?.entries || []).flatMap((e) => e.sets || []).reduce((t, s) => t + (Number(s.reps) || 0) * (Number(s.kg) || 0), 0));
export const workoutSets = (w) => (w?.entries || []).reduce((n, e) => n + (e.sets || []).length, 0);

/** Exercises logged as assistance, where a heavier number is an easier set. */
export function assistedIds(programs) {
  const ids = new Set();
  for (const p of programs || []) for (const d of p.days || []) for (const it of d.items || []) {
    if (/\bassist/i.test(it.note || "")) ids.add(it.exerciseId);
  }
  return ids;
}

/** What to show when a workout ends. */
export function summarize(workout, db) {
  const earlier = (db?.log || []).filter((w) => finished(w) && w.id !== workout.id && w.date <= workout.date);
  const assisted = assistedIds(db?.programs);
  const records = [];
  for (const e of workout.entries) {
    const kg = topKg(e.sets.filter(didReps));
    if (!kg || assisted.has(e.exerciseId)) continue;
    let before = 0;
    for (const w of earlier) for (const x of w.entries || []) {
      if (sameExercise(x, { exerciseId: e.exerciseId, name: e.exerciseName })) before = Math.max(before, topKg((x.sets || []).filter(didReps)));
    }
    if (before > 0 && kg > before) {
      records.push({ name: shortName(e.exerciseName), kg, before, reps: Math.max(...e.sets.filter((s) => s.kg === kg).map((s) => s.reps)) });
    }
  }
  const previous = earlier
    .filter((w) => w.programId === workout.programId && w.dayId === workout.dayId && w.date < workout.date)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const ms = new Date(workout.endedAt) - new Date(workout.startedAt);
  const volume = workoutVolume(workout);
  return {
    volume,
    sets: workoutSets(workout),
    minutes: ms > 0 ? Math.max(1, Math.round(ms / 60000)) : null,
    records,
    versusLast: previous ? volume - workoutVolume(previous) : null,
  };
}

/* ───────────── Today ───────────── */

/** The program day a planned BodyOS lift refers to, or null. */
export function dayForPlan(planned, days = []) {
  const lift = norm(planned?.plan?.lift);
  const name = norm(planned?.name);
  return days.find((d) => lift && norm(d.name) === lift) ||
    (!lift && days.find((d) => norm(d.name) && ` ${name.replace(/[^a-z0-9]+/g, " ")} `.includes(` ${norm(d.name).replace(/[^a-z0-9]+/g, " ")} `))) ||
    null;
}

/** With nothing planned: the day after the last one trained in this program. */
export function nextDay(program, log) {
  const days = program?.days || [];
  const last = (log || [])
    .filter((w) => finished(w) && w.programId === program?.id)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const i = days.findIndex((d) => d.id === last?.dayId);
  return days[(i + 1) % (days.length || 1)] || null;
}

/* ───────────── Progress ───────────── */

/** One point per session date for each exercise: its heaviest set. */
export function topSets(log) {
  const byName = new Map();
  const sorted = (log || []).filter(finished).sort((a, b) => a.date.localeCompare(b.date));
  for (const w of sorted) for (const e of w.entries || []) {
    const sets = (e.sets || []).filter(didReps);
    const kg = topKg(sets);
    if (!kg) continue;
    const reps = Math.max(...sets.filter((s) => Number(s.kg) === kg).map((s) => Number(s.reps)));
    const key = norm(e.exerciseName);
    if (!byName.has(key)) byName.set(key, { name: e.exerciseName, exerciseId: e.exerciseId, points: [] });
    const x = byName.get(key);
    const same = x.points.at(-1)?.date === w.date ? x.points.at(-1) : null;
    if (!same) x.points.push({ date: w.date, kg, reps });
    else if (kg > same.kg) Object.assign(same, { kg, reps });
  }
  return [...byName.values()];
}

/** Heaviest regularly trained lifts over the last `days` days, with the change. */
export function strengthTrends(db, today, { days = 90, limit = 4 } = {}) {
  const from = addDays(today, -days);
  const assisted = assistedIds(db?.programs);
  return topSets(db?.log)
    .filter((x) => !assisted.has(x.exerciseId) && !/^superset:/i.test(x.name))
    .map((x) => ({ ...x, points: x.points.filter((p) => p.date >= from && p.date <= today) }))
    .filter((x) => x.points.length >= 3)
    .map((x) => ({ ...x, kg: x.points.at(-1).kg, change: Math.round((x.points.at(-1).kg - x.points[0].kg) * 100) / 100 }))
    .sort((a, b) => b.kg - a.kg)
    .slice(0, limit);
}

/** Each exercise's latest all-time best, newest first. First-ever sessions don't count. */
export function recentRecords(db, limit = 4) {
  const assisted = assistedIds(db?.programs);
  return topSets(db?.log)
    .filter((x) => !assisted.has(x.exerciseId))
    .map((x) => {
      let best = 0, record = null;
      for (const p of x.points) {
        if (best && p.kg > best) record = p;
        best = Math.max(best, p.kg);
      }
      return record && { name: shortName(x.name), ...record };
    })
    .filter(Boolean)
    .sort((a, b) => b.date.localeCompare(a.date) || b.kg - a.kg)
    .slice(0, limit);
}

/** Latest sessions of one exercise, newest first. */
export const exerciseHistory = (log, exercise, limit = 6) =>
  (log || [])
    .filter(finished)
    .map((w) => ({ date: w.date, sets: (w.entries || []).filter((e) => sameExercise(e, exercise)).flatMap((e) => e.sets || []).filter(didReps) }))
    .filter((x) => x.sets.length)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit);

/** Heaviest set of the latest session, by lower-case exercise name. */
export const latestTopSets = (log) => new Map(topSets(log).map((x) => [norm(x.name), x.points.at(-1)]));
