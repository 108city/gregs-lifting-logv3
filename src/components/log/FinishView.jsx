import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import confetti from "canvas-confetti";

const SENT = { sending: "Sending…", sent: "Saved", failed: "Couldn't reach it" };

/** Shown once a workout is finished: what was lifted, and any records. */
export default function FinishView({ workout, summary, dayName, sent, onRetry, onClose, onReview }) {
  const { volume, sets, minutes, records, versusLast } = summary;
  const closeBtn = useRef(null);
  useEffect(() => {
    closeBtn.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (records.length) {
      try { confetti({ particleCount: 110, spread: 75, origin: { y: 0.45 }, zIndex: 80, disableForReducedMotion: true, colors: ["#ffffff", "#6ee7b7", "#34d399", "#fbbf24"] }); } catch { /* decoration only */ }
    }
    return () => { document.body.style.overflow = overflow; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stats = [[volume.toLocaleString("en-GB"), "kg lifted"], [sets, sets === 1 ? "set" : "sets"]];
  if (minutes) stats.push([minutes, minutes === 1 ? "minute" : "minutes"]);
  const when = new Date(workout.date + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long" });

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Workout finished"
      className="fixed inset-0 z-[65] overflow-y-auto bg-zinc-950 text-zinc-50">
      <div className="mx-auto flex min-h-full max-w-2xl flex-col px-5 pb-[calc(1.25rem+var(--safe-bottom))] pt-[calc(3.5rem+var(--safe-top))]"
        style={{ background: "linear-gradient(180deg,#10b981 0,#047857 340px,#09090b 620px)" }}>
        <div className="text-[15px] text-emerald-50">{dayName}, {when}</div>
        <h1 className="mt-1 text-5xl font-extrabold tracking-tight">LET'S GO!</h1>
        <dl className="my-8 grid grid-cols-3 gap-3">
          {stats.map(([value, label]) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="text-sm text-emerald-50">{label}</dt>
              <dd className="text-[28px] font-bold leading-tight tracking-tight tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        {records.length > 0 && (
          <div className="mb-3 rounded-2xl bg-zinc-950/90 p-4">
            <div className="text-sm font-semibold text-emerald-300">{records.length === 1 ? "New record" : `${records.length} new records`}</div>
            {records.map((r) => (
              <div key={r.name} className="mt-2">
                <div className="text-xl font-semibold leading-snug">{r.name} {r.kg} kg × {r.reps}</div>
                <div className="text-sm text-zinc-400">Your best was {r.before} kg</div>
              </div>
            ))}
          </div>
        )}

        <div className="rounded-2xl bg-zinc-950/90 px-4 py-2 text-[15px]">
          {versusLast != null && (
            <div className="flex justify-between gap-3 py-2">
              <span>Compared with last {dayName}</span>
              <span className={`shrink-0 tabular-nums ${versusLast > 0 ? "text-emerald-300" : "text-zinc-400"}`}>
                {versusLast > 0 ? "+" : ""}{versusLast.toLocaleString("en-GB")} kg
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-3 py-2" aria-live="polite">
            <span>BodyOS</span>
            <span className={sent === "failed" ? "text-amber-300" : "text-zinc-400"}>
              {SENT[sent]}
              {sent === "failed" && <button type="button" onClick={onRetry} className="ml-3 font-semibold text-zinc-50 underline">Try again</button>}
            </span>
          </div>
        </div>

        <div className="mt-auto pt-8">
          <button ref={closeBtn} type="button" onClick={onClose} className="block w-full rounded-2xl bg-emerald-500 py-4 text-base font-semibold text-zinc-950 hover:bg-emerald-400">Done</button>
          <button type="button" onClick={onReview} className="block w-full py-3.5 text-sm font-medium text-zinc-400">See full workout</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
