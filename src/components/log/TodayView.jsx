import React, { useMemo, useState } from "react";
import { usePlan } from "@/lib/usePlan";
import { addDays } from "@/lib/dates";
import { dayForPlan, nextDay, seedWorkout, groupEntries, countSets, shortName, workoutSets, workoutVolume } from "@/lib/workout";

const longDate = (iso) =>
  new Date(iso + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
const primary = "block w-full rounded-2xl bg-emerald-500 py-4 text-base font-semibold text-zinc-950 transition hover:bg-emerald-400 active:scale-[0.99]";
const quiet = "block w-full py-3 text-sm font-medium text-zinc-400 transition hover:text-zinc-200";
const card = "rounded-2xl border border-zinc-800 bg-zinc-900/60";

/** The Log tab before a workout starts: what today holds, and one button. */
export default function TodayView({ db, setDb, program, onStart }) {
  const { state, workouts, todayIso: today, isCompletedEffective, toggleTick } = usePlan(db, setDb);
  const [choosing, setChoosing] = useState(false);

  const planned = workouts.find((w) => w.scheduled_date === today) || null;
  const plannedDay = dayForPlan(planned, program.days);
  const isLift = !planned || planned._type === "lift" || !!plannedDay;
  const day = plannedDay || nextDay(program, db.log);
  const upcoming = useMemo(() => {
    const w = workouts.find((x) => x.scheduled_date > today && dayForPlan(x, program.days));
    return w && { date: w.scheduled_date, day: dayForPlan(w, program.days) };
  }, [workouts, today, program]);

  const log = db.log || [];
  const doneToday = log.filter((w) => w.date === today && w.completed !== false && w.entries?.length);
  const ticked = (w) => (w.entries || []).some((e) => (e.sets || []).some((s) => s.done));
  const unfinished = log
    .filter((w) => w.completed === false && w.programId === program.id && w.date >= addDays(today, -7) && w.date <= today && ticked(w))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const dayOf = (w) => program.days?.find((d) => d.id === w.dayId) || null;
  const nameOf = (w) =>
    (db.programs || []).find((p) => p.id === w.programId)?.days?.find((d) => d.id === w.dayId)?.name || "Workout";

  const plannedDone = !!planned && isCompletedEffective(planned);
  const liftDone = isLift && !!day && doneToday.some((w) => w.dayId === day.id);

  return (
    <div className="space-y-4">
      {unfinished && dayOf(unfinished) && (
        <button type="button" onClick={() => onStart(dayOf(unfinished), unfinished.date)}
          className="flex w-full items-center justify-between rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3.5 text-left">
          <span>
            <span className="block font-semibold text-amber-200">{nameOf(unfinished)} isn't finished</span>
            <span className="text-sm text-zinc-400">{unfinished.date === today ? "Started today" : longDate(unfinished.date)}</span>
          </span>
          <span className="font-semibold text-amber-200">Continue</span>
        </button>
      )}

      <div>
        <div className="text-[15px] text-zinc-400">{longDate(today)}</div>
        <h1 className="mt-0.5 text-3xl font-bold leading-tight tracking-tight text-zinc-50">
          {isLift ? day?.name || "No training days yet" : planned.name}
        </h1>
        {isLift && planned && planned.name !== day?.name && <div className="mt-1 text-zinc-400">{planned.name}</div>}
        {isLift && !planned && day && (
          <div className="mt-1 text-zinc-400">
            {state.loading ? "Checking your plan…" : state.error && !state.data ? "Couldn't load your plan." : "Nothing planned today."}
            {!state.loading && ` This is next in ${program.name}.`}
          </div>
        )}
      </div>

      {doneToday.map((w) => (
        <div key={w.id} className={`${card} flex items-center justify-between gap-3 border-emerald-500/30 px-4 py-3.5`}>
          <div>
            <div className="font-semibold text-emerald-300">✓ {nameOf(w)} done</div>
            <div className="text-sm tabular-nums text-zinc-400">{workoutSets(w)} sets, {workoutVolume(w).toLocaleString("en-GB")} kg</div>
          </div>
          {dayOf(w) && <button type="button" onClick={() => onStart(dayOf(w), today)} className="px-2 py-2 text-sm font-semibold text-zinc-300">Edit</button>}
        </div>
      ))}

      {isLift ? (
        day && !liftDone && (
          <>
            {planned?.summary && <p className="text-[15px] leading-relaxed text-zinc-400">{planned.summary}</p>}
            {!(unfinished?.date === today && unfinished.dayId === day.id) && (
              <button type="button" className={primary} onClick={() => onStart(day)}>Start workout</button>
            )}
          </>
        )
      ) : (
        <>
          {planned.summary && <p className={`${card} p-4 text-[15px] leading-relaxed text-zinc-300`}>{planned.summary}</p>}
          {plannedDone
            ? <div className={`${card} border-emerald-500/30 px-4 py-3.5 font-semibold text-emerald-300`}>✓ Done</div>
            : planned._type !== "rest" && planned.status !== "missed" && (
              <button type="button" className={primary} onClick={() => toggleTick(planned)}>
                {planned._type === "run" ? "Mark run done" : "Mark as done"}
              </button>
            )}
        </>
      )}

      <button type="button" className={`${quiet} !mt-1`} aria-expanded={choosing} onClick={() => setChoosing((v) => !v)}>
        {choosing ? "Close" : isLift ? "Do a different day" : "Log a lift anyway"}
      </button>
      {choosing && <DayPicker program={program} today={today} onStart={onStart} />}

      {isLift && day && !liftDone && <Preview db={db} program={program} day={day} date={today} />}

      {!isLift && upcoming && (
        <section>
          <h2 className="mb-2 text-sm text-zinc-500">Next lift</h2>
          <div className={`${card} p-4`}>
            <div className="font-semibold text-zinc-100">{upcoming.day.name}</div>
            <div className="text-sm text-zinc-400">{longDate(upcoming.date)}, {upcoming.day.items?.length || 0} exercises</div>
          </div>
        </section>
      )}

      <Week workouts={workouts} today={today} isDone={(w) => isCompletedEffective(w) || (w === planned && !!plannedDay && liftDone)} />
    </div>
  );
}

function DayPicker({ program, today, onStart }) {
  const [date, setDate] = useState(today);
  return (
    <div className={`${card} p-4`}>
      <label className="flex items-center justify-between gap-3 text-sm text-zinc-400">
        Date
        <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value || today)}
          className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-base text-zinc-100 outline-none focus:border-emerald-500" />
      </label>
      <div className="mt-3">
        {(program.days || []).map((d) => (
          <button key={d.id} type="button" onClick={() => onStart(d, date)}
            className="flex w-full items-center justify-between border-t border-zinc-800 py-3.5 text-left">
            <span className="font-medium text-zinc-100">{d.name}</span>
            <span className="text-sm text-zinc-500">{d.items?.length || 0} exercises</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Preview({ db, program, day, date }) {
  const { entries } = useMemo(() => seedWorkout(db, program, day, date), [db, program, day, date]);
  if (!entries.length) return <p className="text-sm text-zinc-500">Add exercises to this day in the Program tab.</p>;
  return (
    <section>
      <h2 className="mb-2 text-sm text-zinc-500">{entries.length} exercises, {countSets(entries).total} sets</h2>
      <div className={`${card} px-4 py-2`}>
        {groupEntries(entries, day.items).map((g) => (
          <div key={g.key} className="flex justify-between gap-4 py-2 text-[15px]">
            <span className="text-zinc-100">{g.members.map((m) => shortName(m.entry.exerciseName)).join(" + ")}</span>
            <span className="shrink-0 tabular-nums text-zinc-400">
              {g.members.length > 1
                ? `${g.members[0].entry.sets.length} rounds`
                : `${g.members[0].entry.sets.length} × ${g.members[0].entry.sets[0].reps}${g.members[0].entry.sets[0].kg ? `, ${g.members[0].entry.sets[0].kg} kg` : ""}`}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function Week({ workouts, today, isDone }) {
  const monday = addDays(today, -((new Date(today + "T12:00:00").getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const byDate = new Map(workouts.map((w) => [w.scheduled_date, w]));
  if (!days.some((d) => byDate.has(d))) return null;
  return (
    <section>
      <h2 className="mb-2 text-sm text-zinc-500">This week</h2>
      <ol className="flex justify-between">
        {days.map((iso) => {
          const w = byDate.get(iso);
          const done = !!w && isDone(w);
          const tone = done ? "bg-emerald-500 text-zinc-950"
            : w?._type === "lift" ? "bg-emerald-500/15 text-emerald-300"
            : "bg-zinc-800/80 text-zinc-400";
          return (
            <li key={iso} className={`flex-1 text-center text-xs ${iso === today ? "font-semibold text-zinc-50" : "text-zinc-500"}`}
              aria-label={`${longDate(iso)}: ${w ? w.name : "nothing planned"}${done ? ", done" : ""}`}>
              {new Date(iso + "T12:00:00").toLocaleDateString("en-GB", { weekday: "narrow" })}
              <span className={`mx-auto mt-1.5 grid h-9 w-9 place-items-center rounded-full text-[11px] font-semibold ${tone} ${iso === today ? "ring-2 ring-emerald-400 ring-offset-2 ring-offset-zinc-950" : ""}`}>
                {done ? "✓" : shortLabel(w)}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** "Full Body A" → A, a 5 km run → 5k, rest → – */
function shortLabel(w) {
  if (!w) return "";
  if (w._type === "rest") return "–";
  if (w._type === "run" && w.plan?.distance_km) return `${Math.round(w.plan.distance_km)}k`;
  const words = String(w.plan?.lift || w.name || "").trim().split(/\s+/);
  return w._type === "lift" && words.at(-1).length <= 2 ? words.at(-1) : words[0].charAt(0).toUpperCase();
}
