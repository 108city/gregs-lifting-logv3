import test from "node:test";
import assert from "node:assert/strict";
import { monthRecap, previousMonth, recapMonths, weighsAs } from "../src/lib/recap.js";

const w = (date, kg, extra) => ({
  id: "w" + date, date, completed: true,
  entries: [{ exerciseId: "b", exerciseName: "Bench", sets: [{ kg, reps: 8 }, { kg, reps: 8 }] }], ...extra,
});
const db = {
  exercises: [{ id: "b", name: "Bench", category: "Chest" }],
  log: [
    w("2026-10-13", 70), w("2026-11-02", 72.5), w("2026-11-09", 70), w("2026-11-16", 75), w("2026-11-18", 75),
    w("2026-11-20", 200, { completed: false }), w("2026-12-08", 65),
  ],
};

test("the recap is for last month, across a new year", () => {
  assert.equal(previousMonth("2027-01-02"), "2026-12");
  assert.equal(previousMonth("2026-12-31"), "2026-11");
});

test("only months with finished workouts have a recap", () => {
  assert.deepEqual(recapMonths([...db.log, w("2027-01-04", 60, { completed: false })]), ["2026-12", "2026-11", "2026-10"]);
  assert.equal(monthRecap(db, "2026-09"), null);
});

test("a month adds up, ignores drafts and compares with the month before", () => {
  const r = monthRecap(db, "2026-11");
  assert.equal(r.workouts, 4);
  assert.equal(r.sets, 8);
  assert.equal(r.volume, 16 * (72.5 + 70 + 75 + 75));
  assert.deepEqual(r.versus, { workouts: 3, volume: 4680 - 1120 });
  assert.deepEqual(r.muscles, [{ name: "Chest", sets: 8 }]);
  assert.deepEqual(r.weekday, { value: "Monday", count: 3 });
});

test("records are measured against everything before the month", () => {
  assert.deepEqual(monthRecap(db, "2026-11").records, [{ name: "Bench", kg: 75, reps: 8, gain: 5 }]);
  assert.deepEqual(monthRecap(db, "2026-12").records, []);
  assert.deepEqual(monthRecap(db, "2026-10").records, [], "a first-ever session is not a record");
});

test("only completed runs and classes from that month count", () => {
  const p = (scheduled_date, type, status, distance_km) => ({ scheduled_date, status, plan: { type, distance_km } });
  const r = monthRecap(db, "2026-11", [
    p("2026-11-09", "run", "completed", 10), p("2026-11-14", "run", "missed", 14), p("2026-11-10", "run", "completed", 10),
    p("2026-11-17", "cardio", "completed"), p("2026-11-18", "lift", "completed"), p("2026-10-31", "run", "completed", 10),
  ]);
  assert.deepEqual([r.runs, r.runKm, r.classes], [2, 20, 1]);
});

test("weights are compared with something familiar", () => {
  assert.equal(weighsAs(11000), "about 2 elephants");
  assert.equal(weighsAs(12500), "about 1 double-decker bus");
  assert.equal(weighsAs(20), null);
});
