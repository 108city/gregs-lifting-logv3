import test from "node:test";
import assert from "node:assert/strict";
import * as W from "../src/lib/workout.js";

const day = {
  id: "d1", name: "Full Body A", items: [
    { exerciseId: "sq", name: "Squat", sets: 3, reps: 8, rest: 150, note: "6–8 reps · Start at 65 kg. Stop 2-3 reps short." },
    { exerciseId: "be", name: "Bench", sets: 2, reps: 8, rest: 120 },
    { exerciseId: "cu", name: "Superset: Curl", sets: 2, reps: 12, rest: 60, supersetGroupId: "g" },
    { exerciseId: "pu", name: "Superset: Pushdown", sets: 2, reps: 12, rest: 60, supersetGroupId: "g" },
  ],
};
const program = { id: "p1", days: [day, { id: "d2", name: "Full Body B", items: [] }] };
const done = (id, date, entries, extra) => ({ id, date, programId: "old", dayId: "x", completed: true, entries, ...extra });
const e = (exerciseId, exerciseName, ...sets) => ({ exerciseId, exerciseName, sets: sets.map(([kg, reps]) => ({ kg, reps })) });
const db = (...log) => ({ programs: [program], log });
const D = "2027-01-04";

test("first session uses the program's starting weight, then the last weight lifted", () => {
  const s = W.seedWorkout(db(done("a", "2026-12-08", [e("sq", "Squat", [70, 8]), e("be", "Bench", [70, 8], [75, 8])])), program, day, D);
  assert.deepEqual(s.entries[0].sets.map((x) => x.kg), ["65", "65", "65"]);
  assert.equal(s.entries[1].sets[0].kg, "75");
  assert.ok(s.entries.every((x) => x.sets.every((y) => !y.done) && x.rating === null));
});

test("later sessions repeat last time's weights set by set", () => {
  const s = W.seedWorkout(db(done("a", "2026-12-30", [e("sq", "Squat", [67.5, 8], [70, 8])], { programId: "p1", dayId: "d1" })), program, day, D);
  assert.deepEqual(s.entries[0].sets.map((x) => x.kg), ["67.5", "70", "70"]);
});

test("a superset alternates and rests only after the round", () => {
  const groups = W.groupEntries(W.seedWorkout(db(), program, day, D).entries, day.items);
  assert.equal(groups.length, 3);
  assert.deepEqual(groups[2].steps.map((s) => [s.entry.exerciseId, s.index, s.endsRound]),
    [["cu", 0, false], ["pu", 0, true], ["cu", 1, false], ["pu", 1, true]]);
  assert.ok(groups[0].steps.every((s) => s.endsRound));
});

test("changing a weight carries to matching sets still to do, and no others", () => {
  let { entries } = W.seedWorkout(db(), program, day, D);
  const id = entries[0].id;
  entries = W.markSet(entries, id, 0, true);
  entries = W.editSet(entries, id, 1, "kg", "70");
  assert.deepEqual(entries[0].sets.map((s) => s.kg), ["65", "70", "70"]);
  entries = W.editSet(entries, id, 0, "kg", "60"); // correcting a done set
  assert.deepEqual(entries[0].sets.map((s) => s.kg), ["60", "70", "70"]);
});

test("a finished workout saves ticked sets only; a draft remembers its ticks", () => {
  let { entries } = W.seedWorkout(db(), program, day, D);
  entries = W.markSet(entries, entries[0].id, 0, true);
  assert.deepEqual(W.toSavedEntries(entries, true), [{ exerciseId: "sq", exerciseName: "Squat", rating: null, sets: [{ reps: 8, kg: 65 }] }]);
  const draft = { id: "w", date: D, programId: "p1", dayId: "d1", completed: false, entries: W.toSavedEntries(entries, false) };
  const back = W.seedWorkout(db(draft), program, day, D);
  assert.equal(back.sessionId, "w");
  assert.deepEqual(W.countSets(back.entries), { total: 9, done: 1 });
});

test("reopening a finished workout offers the skipped sets again", () => {
  const w = done("w", D, [e("sq", "Squat", [65, 8]), e("zz", "Extra", [10, 10])], { programId: "p1", dayId: "d1" });
  const s = W.seedWorkout(db(w), program, day, D);
  assert.deepEqual(s.entries[0].sets.map((x) => x.done), [true, false, false]);
  assert.equal(s.entries.at(-1).exerciseName, "Extra");
  assert.deepEqual(W.toSavedEntries(s.entries, true).map((x) => x.exerciseName), ["Squat", "Extra"]);
});

test("weight steps are 1 kg for light lifts and 2.5 kg otherwise", () => {
  assert.equal(W.stepKg("7", 1), "8");
  assert.equal(W.stepKg("67.5", 1), "70");
  assert.equal(W.stepKg("12", -1), "11");
  assert.equal(W.stepKg("", -1), "0");
});

test("summary: volume, minutes, records and change since last time", () => {
  const before = done("a", "2026-11-12", [e("be", "Bench", [72.5, 8])], { programId: "p1", dayId: "d1" });
  const now = done("b", "2026-11-18", [e("be", "Bench", [75, 8])], {
    programId: "p1", dayId: "d1", startedAt: "2026-11-18T05:59:16Z", endedAt: "2026-11-18T06:55:35Z",
  });
  assert.deepEqual(W.summarize(now, db(before, now)),
    { volume: 600, sets: 1, minutes: 56, records: [{ name: "Bench", kg: 75, before: 72.5, reps: 8 }], versusLast: 20 });
  assert.deepEqual(W.summarize(before, db(before, now)).records, []);
});

test("more assistance is never a record", () => {
  const p = { id: "p", days: [{ id: "d", items: [{ exerciseId: "pull", note: "Assisted. Start at 41 kg assistance" }] }] };
  const log = [done("a", "2026-11-01", [e("pull", "Pull-ups", [41, 8])]), done("b", "2026-11-02", [e("pull", "Pull-ups", [50, 8])])];
  assert.deepEqual(W.summarize(log[1], { programs: [p], log }).records, []);
  assert.deepEqual(W.recentRecords({ programs: [p], log }), []);
});

test("today's planned lift finds its program day by lift, then by name", () => {
  assert.equal(W.dayForPlan({ name: "InBody scan + Full Body A", plan: { type: "lift", lift: "Full Body A" } }, program.days).id, "d1");
  assert.equal(W.dayForPlan({ name: "InBody scan + Full Body B", plan: { type: "lift" } }, program.days).id, "d2");
  assert.equal(W.dayForPlan({ name: "Upper 1", plan: { type: "lift", lift: "Upper 1" } }, program.days), null);
  assert.equal(W.nextDay(program, [done("a", "2026-12-30", [], { programId: "p1", dayId: "d1" })]).id, "d2");
  assert.equal(W.nextDay(program, []).id, "d1");
});

test("trends and records ignore drafts and first-ever sessions", () => {
  const log = ["2026-11-01", "2026-11-10", "2026-11-20"].map((d, i) => done("t" + i, d, [e("be", "Bench", [65 + i * 5, 8])]));
  log.push({ ...done("x", "2026-12-01", [e("be", "Bench", [200, 1])]), completed: false });
  log.push(done("y", "2026-12-02", [e("sq", "Squat", [100, 5])]));
  const t = W.strengthTrends(db(...log), "2027-01-02");
  assert.deepEqual(t.map((x) => [x.name, x.kg, x.change]), [["Bench", 75, 10]]);
  assert.deepEqual(W.recentRecords(db(...log)).map((r) => [r.name, r.kg, r.date]), [["Bench", 75, "2026-11-20"]]);
});
