import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { buildServer } from "../mcp/server.js";
import { createMemoryStore } from "../mcp/store.js";
import { toInbodyPayload } from "../src/lib/inbodyWebhook.js";
import { amsterdamDate, knownTimes, timesForSave } from "../src/lib/sessionTimes.js";

const OLD_ID = "mv66z4ap82on24a"; // first autosaved 2026-10-13T04:39:35Z
const OLD_END = "2026-10-13T05:28:44.000Z";
const JAN = new Date("2027-01-02T12:13:12Z");

const seed = (workout) => ({
  exercises: [{ id: "e1", name: "Bench", category: "Chest" }],
  programs: [{ id: "p1", name: "Block", days: [{ id: "d1", name: "Upper 1", items: [] }] }],
  activeProgramId: "p1",
  log: workout ? [workout] : [],
});
const old = (extra) => ({
  id: OLD_ID, date: "2026-10-13", programId: "p1", dayId: "d1", completed: true,
  entries: [{ exerciseId: "e1", exerciseName: "Bench", sets: [{ reps: 8, kg: 60 }] }], ...extra,
});

async function logWorkout(data, args) {
  const store = createMemoryStore(data);
  const pushed = [];
  const server = buildServer({
    store,
    pushWorkout: async (w) => { pushed.push(toInbodyPayload(w, { dayName: "Upper 1" })); return { pushed: true }; },
  });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1" });
  await Promise.all([server.connect(a), client.connect(b)]);
  const res = await client.callTool({ name: "log_workout", arguments: {
    day: "Upper 1", entries: [{ exercise: "Bench", sets: [{ reps: 8, kg: 62.5 }] }], ...args,
  } });
  await client.close();
  assert.ok(!res.isError, res.content?.[0]?.text);
  return { payload: pushed[0], saved: (await store.read()).log[0] };
}

test("log_workout over an old workout pushes its original times", async () => {
  const { payload, saved } = await logWorkout(seed(old({ endedAt: OLD_END })), { id: OLD_ID, date: "2026-10-13" });
  assert.equal(payload.date, "2026-10-13");
  assert.equal(payload.started_at.slice(0, 19), "2026-10-13T04:39:35");
  assert.equal(payload.ended_at, OLD_END);
  assert.equal(saved.endedAt, OLD_END);
  assert.equal(payload.sets[0].weight_kg, 62.5);
});

test("an old workout whose end was overwritten sends its date and no times", async () => {
  const { payload, saved } = await logWorkout(seed(old({ endedAt: JAN.toISOString() })), { id: OLD_ID, date: "2026-10-13" });
  assert.equal(payload.date, "2026-10-13");
  assert.ok(!("started_at" in payload) && !("ended_at" in payload));
  assert.ok(!("endedAt" in saved));
});

test("a new workout for a past date sends its date and no times", async () => {
  const { payload } = await logWorkout(seed(), { date: "2026-10-13" });
  assert.equal(payload.date, "2026-10-13");
  assert.ok(!("started_at" in payload));
});

test("a new workout today ends now", async () => {
  const today = amsterdamDate(new Date());
  const { payload } = await logWorkout(seed(), { date: today });
  assert.equal(payload.date, today);
  assert.ok(Math.abs(Date.now() - new Date(payload.ended_at)) < 5000);
  assert.ok(!("started_at" in payload), "the logging time is not a start time");
});

test("autosaving or re-ending a finished workout keeps its end", () => {
  const existing = { endedAt: OLD_END };
  for (const ending of [false, true]) {
    assert.equal(timesForSave({ id: OLD_ID, date: "2026-10-13", existing, ending, now: JAN }).endedAt, OLD_END);
  }
});

test("a session that runs past midnight keeps its end", () => {
  const t = knownTimes({ date: "2026-10-13", startedAt: "2026-10-13T21:30:00Z", endedAt: "2026-10-13T22:30:00Z" });
  assert.equal(t.endedAt, "2026-10-13T22:30:00.000Z");
});

test("dates are Amsterdam dates, not UTC", () => {
  assert.equal(amsterdamDate(new Date("2026-10-13T22:30:00Z")), "2026-10-14");
});
