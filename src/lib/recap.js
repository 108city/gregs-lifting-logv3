// The numbers behind the monthly recap. Pure, so tests/recap.test.js can check them.
import { assistedIds, shortName, topSets, workoutSets, workoutVolume } from "./workout.js";
import { knownTimes } from "./sessionTimes.js";

/** "2027-01-02" → "2026-12" */
export function previousMonth(iso) {
  const [y, m] = iso.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

const inMonth = (log, month) =>
  (log || []).filter((w) => w?.completed !== false && w?.date?.startsWith(month) && w.entries?.some((e) => e.sets?.length));

/** Months with at least one finished workout, newest first. */
export const recapMonths = (log) =>
  [...new Set((log || []).filter((w) => w?.date).map((w) => w.date.slice(0, 7)))]
    .filter((m) => inMonth(log, m).length)
    .sort()
    .reverse();

const THINGS = [
  [130000, "blue whale"], [12500, "double-decker bus", "double-decker buses"], [5500, "elephant"],
  [1300, "small car"], [450, "grand piano"], [80, "washing machine"],
];
/** 11,000 → "about 2 elephants" */
export function weighsAs(kg) {
  const [weight, one, many = `${one}s`] = THINGS.find(([w]) => kg >= w * 0.9) || [];
  if (!weight) return null;
  const n = Math.round(kg / weight);
  return `about ${n} ${n === 1 ? one : many}`;
}

const mostCommon = (values) => {
  const counts = new Map();
  for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
  const ranked = [...counts].sort((a, b) => b[1] - a[1]);
  return ranked.length && ranked[0][1] > (ranked[1]?.[1] || 0) ? { value: ranked[0][0], count: ranked[0][1] } : null;
};

/**
 * Everything the recap shows for a month ("2026-11"), or null with no workouts.
 * `plan` is the month's BodyOS plan days, for runs and classes that were done.
 */
export function monthRecap(db, month, plan = []) {
  const workouts = inMonth(db?.log, month);
  if (!workouts.length) return null;
  const volume = (list) => list.reduce((t, w) => t + workoutVolume(w), 0);
  const before = inMonth(db.log, previousMonth(`${month}-01`));

  const categories = new Map((db.exercises || []).flatMap((e) => [[e.id, e.category], [e.name?.toLowerCase(), e.category]]));
  const assisted = assistedIds(db.programs);
  const lifts = new Map(), muscles = new Map();
  for (const w of workouts) for (const e of w.entries) {
    const name = shortName(e.exerciseName);
    const lift = lifts.get(name) || { name, sets: 0, volume: 0 };
    lift.sets += e.sets.length;
    lift.volume += workoutVolume({ entries: [e] });
    if (!assisted.has(e.exerciseId)) lifts.set(name, lift);
    const muscle = categories.get(e.exerciseId) || categories.get(e.exerciseName?.toLowerCase());
    if (muscle && muscle !== "Other") muscles.set(muscle, (muscles.get(muscle) || 0) + e.sets.length);
  }

  const records = [];
  let heaviest = null;
  for (const x of topSets(db.log)) {
    if (assisted.has(x.exerciseId)) continue;
    const here = x.points.filter((p) => p.date.startsWith(month)).sort((a, b) => b.kg - a.kg)[0];
    if (!here) continue;
    const name = shortName(x.name);
    if (!heaviest || here.kg > heaviest.kg) heaviest = { name, kg: here.kg, reps: here.reps };
    const best = Math.max(0, ...x.points.filter((p) => p.date < `${month}-01`).map((p) => p.kg));
    if (best && here.kg > best) records.push({ name, kg: here.kg, reps: here.reps, gain: Math.round((here.kg - best) * 100) / 100 });
  }
  records.sort((a, b) => b.gain / (b.kg - b.gain) - a.gain / (a.kg - a.gain));

  const times = workouts.map(knownTimes);
  const minutes = times.map((t) => (t.startedAt && t.endedAt ? Math.round((new Date(t.endedAt) - new Date(t.startedAt)) / 60000) : null));
  const hours = times.map((t) => t.startedAt || t.endedAt).filter(Boolean).map((t) => new Date(t).getHours());

  const done = (plan || []).filter((p) => p?.scheduled_date?.startsWith(month) && p.status === "completed");
  const runs = done.filter((p) => p.plan?.type === "run");
  const classes = done.filter((p) => ["hiit", "class", "pilates", "padel", "cardio"].includes(p.plan?.type));

  return {
    month,
    workouts: workouts.length,
    sets: workouts.reduce((n, w) => n + workoutSets(w), 0),
    volume: volume(workouts),
    weighsAs: weighsAs(volume(workouts)),
    versus: before.length ? { workouts: workouts.length - before.length, volume: volume(workouts) - volume(before) } : null,
    minutes: minutes.every((m) => m > 0) ? minutes.reduce((a, b) => a + b, 0) : null,
    topLifts: [...lifts.values()].sort((a, b) => b.volume - a.volume).slice(0, 5),
    muscles: [...muscles].map(([name, sets]) => ({ name, sets })).sort((a, b) => b.sets - a.sets),
    records,
    heaviest,
    weekday: workouts.length >= 4 ? mostCommon(workouts.map((w) => new Date(w.date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long" }))) : null,
    timeOfDay: workouts.length >= 4 ? mostCommon(hours.map((h) => (h < 12 ? "morning" : h < 17 ? "afternoon" : "evening"))) : null,
    runs: runs.length,
    runKm: Math.round(runs.reduce((t, r) => t + (Number(r.plan?.distance_km) || 0), 0)),
    classes: classes.length,
  };
}
