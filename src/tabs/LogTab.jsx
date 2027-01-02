import React, { useEffect, useState } from "react";
import TodayView from "@/components/log/TodayView";
import SessionView from "@/components/log/SessionView";
import FinishView from "@/components/log/FinishView";
import { buildExerciseIndex } from "@/lib/inbodyWebhook";
import { pushToInbody } from "@/lib/inbodyPush";
import { summarize } from "@/lib/workout";
import { localIso } from "@/lib/dates";

// The open workout survives tab switches and reloads, until it's left or finished.
const SESSION_KEY = "lifting-log:session";
const readSession = () => {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY)) || null; } catch { return null; }
};

export default function LogTab({ db, setDb, startRest = () => {}, skipRest = () => {} }) {
  const program = (db.programs || []).find((p) => p.id === db.activeProgramId) || db.programs?.[0] || null;
  const [session, setSession] = useState(readSession);
  const [finish, setFinish] = useState(null); // { workout, summary, dayName, sent }

  useEffect(() => {
    try {
      if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else localStorage.removeItem(SESSION_KEY);
    } catch { /* storage full or disabled */ }
  }, [session]);

  const day = session && program?.id === session.programId
    ? program.days?.find((d) => d.id === session.dayId) || null
    : null;
  // A session left open on another day is a draft by now; start from Today.
  const open = !!day && (session.date === localIso() || session.opened === localIso());

  const start = (d, date = localIso()) => {
    setSession({ programId: program.id, dayId: d.id, date, opened: localIso(), startedAt: new Date().toISOString() });
    window.scrollTo(0, 0);
  };

  const send = (workout, dayName) => {
    setFinish((f) => f && { ...f, sent: "sending" });
    pushToInbody(workout, {
      exercisesById: buildExerciseIndex(db.exercises),
      programName: program?.name || null,
      dayName,
    }).then((ok) => setFinish((f) => (f?.workout.id === workout.id ? { ...f, sent: ok ? "sent" : "failed" } : f)));
  };

  const finished = (workout) => {
    skipRest();
    setFinish({ workout, summary: summarize(workout, db), dayName: day.name, sent: "sending" });
    send(workout, day.name);
    setSession(null);
    window.scrollTo(0, 0);
  };

  if (!program) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-800 px-6 py-12 text-center">
        <div className="font-semibold text-zinc-200">No active program</div>
        <p className="mt-1 text-sm text-zinc-400">Create one in the Program tab and set it as active.</p>
      </div>
    );
  }

  return (
    <>
      {open ? (
        <SessionView
          key={`${session.programId}:${session.dayId}:${session.date}`}
          db={db}
          setDb={setDb}
          program={program}
          day={day}
          date={session.date}
          startedAt={session.startedAt}
          startRest={startRest}
          onLeave={() => setSession(null)}
          onFinish={finished}
        />
      ) : (
        <TodayView db={db} setDb={setDb} program={program} onStart={start} />
      )}
      {finish && (
        <FinishView
          {...finish}
          onRetry={() => send(finish.workout, finish.dayName)}
          onClose={() => setFinish(null)}
          onReview={() => {
            const d = program.days.find((x) => x.id === finish.workout.dayId);
            setFinish(null);
            if (d) start(d, finish.workout.date);
          }}
        />
      )}
    </>
  );
}
