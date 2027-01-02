import React, { useCallback, useEffect, useRef, useState } from "react";
import PlateCalculator from "@/components/PlateCalculator";
import { useDialog } from "@/components/Dialog";
import { timesForSave } from "@/lib/sessionTimes";
import { localIso } from "@/lib/dates";
import {
  genId, seedWorkout, groupEntries, isGroupDone, editSet, markSet, markAll, countSets,
  stepKg, toSavedEntries, lastEntry, shortName,
} from "@/lib/workout";

const AUTOSAVE_MS = 800;
const RATINGS = [["easy", "Easy"], ["moderate", "Mod"], ["hard", "Hard"]];
const RATING_ON = {
  easy: "border-emerald-500/60 bg-emerald-500/15 text-emerald-300",
  moderate: "border-amber-500/60 bg-amber-500/15 text-amber-300",
  hard: "border-red-500/60 bg-red-500/15 text-red-300",
};
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const describe = (s) => `${s.kg === "" ? "–" : s.kg} kg × ${s.reps || 0}`;

/** A workout in progress: one exercise open, one set active, the rest folded. */
export default function SessionView({ db, setDb, program, day, date, startedAt, startRest, onLeave, onFinish }) {
  const { confirm } = useDialog();
  const [seed] = useState(() => seedWorkout(db, program, day, date));
  const [entries, setEntries] = useState(seed.entries);
  const [openKey, setOpenKey] = useState(null); // a card opened by hand
  const [editing, setEditing] = useState(null); // { entryId, index } of a set tapped to change
  const [showPlates, setShowPlates] = useState(false);

  /* ── Saving ── */
  const dbRef = useRef(db);
  dbRef.current = db;
  const idRef = useRef(seed.sessionId);
  const entriesRef = useRef(entries);
  const unsaved = useRef(false);
  const timer = useRef(null);

  // Build the log entry and store it. Returns it, or null if there's nothing to keep.
  const save = useCallback((ending = false) => {
    clearTimeout(timer.current);
    unsaved.current = false;
    const log = dbRef.current.log || [];
    const existing = log.find((w) => (idRef.current ? w.id === idRef.current : w.date === date && w.programId === program.id && w.dayId === day.id));
    const completed = ending || existing?.completed === true;
    const saved = toSavedEntries(entriesRef.current, completed);
    const worthKeeping = saved.some((e) => e.sets.some((s) => completed || s.done || s.kg > 0));
    if (!worthKeeping) return null;
    const id = existing?.id || idRef.current || genId();
    idRef.current = id;
    const workout = {
      id, date, programId: program.id, dayId: day.id, completed,
      ...timesForSave({
        id, date, ending,
        existing: { startedAt: existing?.startedAt || (existing?.completed ? undefined : startedAt), endedAt: existing?.endedAt },
      }),
      entries: saved,
    };
    setDb((cur) => {
      const l = cur.log || [];
      return { ...cur, log: l.some((w) => w.id === id) ? l.map((w) => (w.id === id ? workout : w)) : [...l, workout] };
    });
    return workout;
  }, [date, day.id, program.id, setDb, startedAt]);

  const change = (next) => {
    entriesRef.current = next;
    setEntries(next);
    unsaved.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(save, AUTOSAVE_MS);
  };

  // Don't lose the last tap when switching tab or locking the phone.
  useEffect(() => {
    const flush = () => { if (unsaved.current) save(); };
    const onHide = () => { if (document.hidden) flush(); };
    document.addEventListener("visibilitychange", onHide);
    return () => { document.removeEventListener("visibilitychange", onHide); flush(); };
  }, [save]);

  /* ── What's open ── */
  const groups = groupEntries(entries, day.items);
  const { total, done } = countSets(entries);
  const open = groups.find((g) => g.key === openKey) || groups.find((g) => !isGroupDone(g)) || null;
  const active = open && (
    open.steps.find((s) => editing && s.entry.id === editing.entryId && s.index === editing.index) ||
    open.steps.find((s) => !s.set.done)
  );

  const openCard = useRef(null);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    openCard.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start",
    });
  }, [open?.key]);

  const finishSet = (step) => {
    const wasDone = step.set.done;
    const next = markSet(entriesRef.current, step.entry.id, step.index, true);
    change(next);
    setEditing(null);
    const group = groupEntries(next, day.items).find((g) => g.key === open.key);
    if (isGroupDone(group)) setOpenKey(null);
    const left = countSets(next);
    if (!wasDone && step.endsRound && left.done < left.total && open.rest > 0) {
      startRest(open.rest, open.members.map((m) => shortName(m.entry.exerciseName)).join(" + "));
    }
  };

  const rate = (entryId, rating) =>
    change(entriesRef.current.map((e) => (e.id === entryId ? { ...e, rating: e.rating === rating ? null : rating } : e)));

  const finish = async () => {
    const left = total - done;
    if (left > 0) {
      const ok = await confirm({
        title: `${left} ${left === 1 ? "set isn't" : "sets aren't"} ticked`,
        message: "Only ticked sets are saved. Finish without the rest?",
        confirmLabel: "Finish anyway",
        cancelLabel: "Go back",
      });
      if (!ok) return;
    }
    const workout = save(true);
    if (workout) onFinish(workout);
  };

  return (
    <div>
      <div className="sticky top-[calc(3.5rem+var(--safe-top))] z-20 -mx-4 -mt-4 bg-zinc-950 px-4 pb-3 pt-3">
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={onLeave} className="-ml-2 px-2 py-1.5 text-sm font-medium text-zinc-400 hover:text-zinc-100">‹ Today</button>
          <h1 className="truncate font-semibold text-zinc-50">{day.name}</h1>
          <span className="shrink-0 text-sm tabular-nums text-zinc-400">{done} of {total}</span>
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-label="Sets done" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
          <div className="h-full bg-emerald-500 transition-[width] duration-300" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
        </div>
        {date !== localIso() && (
          <div className="mt-2 text-sm text-amber-300">
            Logging for {new Date(date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
          </div>
        )}
      </div>

      {groups.map((g) => g === open ? (
        <div key={g.key} ref={openCard} className="my-3 scroll-mt-60 rounded-2xl border border-emerald-500/30 bg-zinc-900/60 p-3.5">
          <div className="flex items-baseline justify-between gap-3 px-1">
            <h2 className="text-lg font-semibold leading-snug text-zinc-50">{title(g)}</h2>
            {g.rest > 0 && <span className="shrink-0 text-sm tabular-nums text-zinc-500">Rest {clock(g.rest)}</span>}
          </div>
          {g.members.map(({ entry, item }) => item?.note && (
            <p key={entry.id} className="mt-0.5 px-1 text-sm leading-snug text-zinc-400">
              {g.members.length > 1 && <span className="text-zinc-300">{shortName(entry.exerciseName)}: </span>}{item.note}
            </p>
          ))}
          <div className="mt-2">
            {g.steps.map((s) => s === active ? (
              <ActiveSet
                key={`${s.entry.id}:${s.index}`}
                step={s}
                superset={g.members.length > 1}
                last={lastTime(db.log, s, date)}
                onChange={(field, value) => change(editSet(entriesRef.current, s.entry.id, s.index, field, value))}
                onDone={() => finishSet(s)}
                onUntick={s.set.done ? () => { change(markSet(entriesRef.current, s.entry.id, s.index, false)); setEditing(null); } : null}
              />
            ) : (
              <button key={`${s.entry.id}:${s.index}`} type="button"
                onClick={() => setEditing({ entryId: s.entry.id, index: s.index })}
                aria-label={`${shortName(s.entry.exerciseName)}, set ${s.index + 1}, ${describe(s.set)}${s.set.done ? ", done" : ""}. Edit`}
                className="flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-left text-[17px]">
                <span className="w-5 text-sm tabular-nums text-zinc-500">{s.index + 1}</span>
                <span className={`flex-1 tabular-nums ${s.set.done ? "text-zinc-100" : "text-zinc-500"}`}>
                  {describe(s.set)}
                  {g.members.length > 1 && <span className="ml-2 text-sm text-zinc-500">{shortName(s.entry.exerciseName)}</span>}
                </span>
                <Check on={s.set.done} />
              </button>
            ))}
          </div>
          {isGroupDone(g) && g.members.map(({ entry }) => <Rating key={entry.id} entry={entry} named={g.members.length > 1} onRate={rate} />)}
        </div>
      ) : (
        <div key={g.key} className="border-b border-zinc-800/70">
          <button type="button" onClick={() => { setOpenKey(g.key); setEditing(null); }} className="flex w-full items-center gap-3 px-1 py-3.5 text-left">
            <Check on={isGroupDone(g)} />
            <span className="min-w-0 flex-1">
              <span className={`block ${isGroupDone(g) ? "text-zinc-400" : "text-zinc-100"}`}>{title(g)}</span>
              <span className="block text-sm tabular-nums text-zinc-500">{foldedLine(g)}</span>
            </span>
          </button>
          {isGroupDone(g) && g.members.filter((m) => !m.entry.rating).map(({ entry }) => (
            <Rating key={entry.id} entry={entry} named={g.members.length > 1} onRate={rate} />
          ))}
        </div>
      ))}

      <div className="space-y-1 pb-28 pt-6">
        <button type="button" onClick={finish} disabled={done === 0}
          className={`block w-full rounded-2xl py-4 text-base font-semibold transition active:scale-[0.99] disabled:opacity-40 ${
            done === total ? "bg-emerald-500 text-zinc-950 hover:bg-emerald-400" : "bg-zinc-800 text-zinc-100 hover:bg-zinc-700"}`}>
          Finish workout
        </button>
        <div className="flex justify-center gap-6">
          {done < total && (
            <button type="button" onClick={() => change(markAll(entriesRef.current))} className="py-3 text-sm font-medium text-zinc-400 hover:text-zinc-100">Tick every set</button>
          )}
          <button type="button" onClick={() => setShowPlates(true)} className="py-3 text-sm font-medium text-zinc-400 hover:text-zinc-100">Plate calculator</button>
        </div>
      </div>
      {showPlates && <PlateCalculator onClose={() => setShowPlates(false)} />}
    </div>
  );
}

const title = (g) => g.members.map((m) => shortName(m.entry.exerciseName)).join(" + ");

function foldedLine(g) {
  if (g.members.length > 1) return `Superset, ${g.members[0].entry.sets.length} rounds`;
  const { sets, rating } = g.members[0].entry;
  const done = sets.filter((s) => s.done);
  if (!done.length) return `${sets.length} × ${sets[0].reps}${sets[0].kg !== "" ? `, ${sets[0].kg} kg` : ""}`;
  const list = done.map((s) => `${s.kg || 0}×${s.reps}`).join(", ");
  if (done.length < sets.length) return `${list}, ${sets.length - done.length} to go`;
  return rating ? `${list}, ${RATINGS.find(([k]) => k === rating)?.[1].toLowerCase()}` : list;
}

/** The same set from the last time this exercise was trained. */
function lastTime(log, step, date) {
  const last = lastEntry(log, { exerciseId: step.entry.exerciseId, name: step.entry.exerciseName }, date);
  const set = last && (last.sets[step.index] || last.sets.at(-1));
  return set ? `${set.kg} kg × ${set.reps}` : null;
}

function Check({ on }) {
  return (
    <span aria-hidden="true" className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 text-sm font-bold ${on ? "border-emerald-500 bg-emerald-500 text-zinc-950" : "border-zinc-700"}`}>
      {on ? "✓" : ""}
    </span>
  );
}

function ActiveSet({ step, superset, last, onChange, onDone, onUntick }) {
  const { entry, item, index, set } = step;
  const name = shortName(entry.exerciseName);
  return (
    <div className="my-1.5 rounded-2xl bg-emerald-500/10 p-3">
      <div className="mb-3 flex justify-between gap-3 text-sm text-zinc-400">
        <span>{superset ? `Round ${index + 1}, ${name}` : `Set ${index + 1}`}</span>
        {last && <span className="shrink-0 tabular-nums">Last time {last}</span>}
      </div>
      <Stepper label={`${name}, set ${index + 1}, weight in kilograms`} unit="kg" value={set.kg} inputMode="decimal" step="any"
        onStep={(d) => onChange("kg", stepKg(set.kg, d))} onType={(v) => onChange("kg", v)} />
      <Stepper label={`${name}, set ${index + 1}, reps`} unit={item?.perSide ? "reps each side" : "reps"} value={set.reps} inputMode="numeric" step="1"
        onStep={(d) => onChange("reps", String(Math.max(0, (parseInt(set.reps, 10) || 0) + d)))} onType={(v) => onChange("reps", v)} />
      <button type="button" onClick={onDone} className="block w-full rounded-xl bg-emerald-500 py-4 text-base font-semibold text-zinc-950 transition hover:bg-emerald-400 active:scale-[0.99]">
        {set.done ? "Save" : "Done"}
      </button>
      {onUntick && <button type="button" onClick={onUntick} className="block w-full pb-1 pt-3 text-sm font-medium text-zinc-400">Untick this set</button>}
    </div>
  );
}

function Stepper({ label, unit, value, inputMode, step, onStep, onType }) {
  const btn = "h-14 w-14 shrink-0 select-none rounded-2xl bg-zinc-800 text-2xl font-medium text-zinc-50 transition active:bg-zinc-700";
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <button type="button" className={btn} onClick={() => onStep(-1)} aria-label={`Less: ${label}`}>−</button>
      <label className="min-w-0 flex-1 text-center">
        <input aria-label={label} type="number" min={0} step={step} inputMode={inputMode} value={value} placeholder="0"
          onFocus={(e) => e.target.select()} onChange={(e) => onType(e.target.value)}
          className="w-full rounded-lg bg-transparent text-center text-3xl font-semibold leading-none tracking-tight tabular-nums text-zinc-50 outline-none placeholder:text-zinc-600 focus:bg-zinc-950/60" />
        <span className="text-xs text-zinc-400">{unit}</span>
      </label>
      <button type="button" className={btn} onClick={() => onStep(1)} aria-label={`More: ${label}`}>+</button>
    </div>
  );
}

function Rating({ entry, named, onRate }) {
  const name = shortName(entry.exerciseName);
  return (
    <div className="flex flex-wrap items-center gap-2 pb-3 pl-11 pr-1" role="group" aria-label={`How did ${name} feel?`}>
      {named && <span className="w-full text-sm text-zinc-400">{name}</span>}
      {RATINGS.map(([key, text]) => (
        <button key={key} type="button" aria-pressed={entry.rating === key} onClick={() => onRate(entry.id, key)}
          className={`rounded-full border px-4 py-2 text-sm font-medium transition ${entry.rating === key ? RATING_ON[key] : "border-zinc-700 text-zinc-300 hover:border-zinc-500"}`}>
          {text}
        </button>
      ))}
    </div>
  );
}
