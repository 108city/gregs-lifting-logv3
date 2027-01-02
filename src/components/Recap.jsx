import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import confetti from "canvas-confetti";

const SLIDE_MS = 7000;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const count = (n, one, many = `${one}s`) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;
const monthName = (m, offset = 0) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(y, mo - 1 + offset, 1).toLocaleDateString("en-GB", { month: "long" });
};

/** A full-screen story of one month. Tap right or left to move, hold to pause. */
export default function Recap({ recap, onClose }) {
  const slides = useMemo(() => buildSlides(recap), [recap]);
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const heldSince = useRef(0);
  const nextBtn = useRef(null);
  const last = at === slides.length - 1;
  const go = (d) => setAt((i) => Math.max(0, Math.min(slides.length - 1, i + d)));

  useEffect(() => {
    nextBtn.current?.focus({ preventScroll: true });
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = overflow; window.removeEventListener("keydown", onKey); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const slide = slides[at];
  useEffect(() => {
    if (!slide.party || calm()) return;
    try { confetti({ particleCount: 120, spread: 80, origin: { y: 0.35 }, zIndex: 80, colors: ["#18181b", "#ffffff", "#10b981"] }); } catch { /* decoration only */ }
  }, [slide]);

  // Holding pauses; only a short tap moves on.
  const press = {
    onPointerDown: () => { heldSince.current = Date.now(); setPaused(true); },
    onPointerUp: () => setPaused(false),
    onPointerCancel: () => setPaused(false),
    onPointerLeave: () => setPaused(false),
    onContextMenu: (e) => e.preventDefault(),
  };
  const tap = (d) => (e) => { if (e.detail === 0 || Date.now() - heldSince.current < 350) go(d); };

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Your ${monthName(recap.month)} recap`}
      className="fixed inset-0 z-[60] select-none overflow-hidden transition-colors duration-500"
      style={{ background: slide.color, color: "#18181b" }}>
      <style>{`
        @keyframes rc-fill { from { transform: scaleX(0) } to { transform: scaleX(1) } }
        @keyframes rc-in { from { opacity: 0; transform: translateY(26px) } to { opacity: 1; transform: none } }
        @keyframes rc-turn { to { transform: rotate(360deg) } }
        @keyframes rc-grow { from { transform: scaleX(0) } to { transform: none } }
        .rc-fill { transform-origin: left; animation: rc-fill ${SLIDE_MS}ms linear forwards }
        .rc-in > * { animation: rc-in .55s cubic-bezier(.2,.8,.2,1) backwards }
        .rc-in > :nth-child(2) { animation-delay: .12s } .rc-in > :nth-child(3) { animation-delay: .24s } .rc-in > :nth-child(n+4) { animation-delay: .36s }
        .rc-turn { animation: rc-turn 60s linear infinite }
        .rc-grow { transform-origin: left; animation: rc-grow .8s .25s cubic-bezier(.2,.8,.2,1) backwards }
        @media (prefers-reduced-motion: reduce) { .rc-fill, .rc-in > *, .rc-turn, .rc-grow { animation: none } }
      `}</style>
      <Plate key={`p${at}`} turn={at} />

      <div className="relative mx-auto flex h-full max-w-xl flex-col px-6 pb-[calc(1.5rem+var(--safe-bottom))] pt-[calc(0.75rem+var(--safe-top))]">
        <div className="flex gap-1" aria-hidden="true">
          {slides.map((_, i) => (
            <div key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-black/20">
              {i < at && <div className="h-full bg-zinc-900" />}
              {i === at && (
                <div key={at} className={`h-full bg-zinc-900 ${last ? "" : "rc-fill"}`}
                  style={{ animationPlayState: paused ? "paused" : "running" }}
                  onAnimationEnd={() => go(1)} />
              )}
            </div>
          ))}
        </div>

        <div key={at} aria-live="polite" className="rc-in flex min-h-0 flex-1 flex-col justify-center gap-5 py-6">{slide.body}</div>
        {last && <div className="h-16" />}
      </div>

      <button type="button" aria-label="Previous" disabled={at === 0} onClick={tap(-1)} {...press} className="absolute inset-y-0 left-0 w-[30%] touch-none outline-none" />
      <button type="button" aria-label="Next" ref={nextBtn} disabled={last} onClick={tap(1)} {...press} className="absolute inset-y-0 right-0 w-[70%] touch-none outline-none" />
      <button type="button" aria-label="Close recap" onClick={onClose}
        className="absolute right-3 top-[calc(1.25rem+var(--safe-top))] grid h-11 w-11 place-items-center rounded-full text-2xl leading-none focus-visible:ring-2 focus-visible:ring-zinc-900">×</button>
      {last && (
        <div className="absolute inset-x-0 bottom-[calc(1.5rem+var(--safe-bottom))] mx-auto max-w-xl px-6">
          <button type="button" onClick={onClose} className="block w-full rounded-2xl bg-zinc-950 py-4 text-base font-semibold text-zinc-50 hover:bg-zinc-800">
            On to {monthName(recap.month, 1)}
          </button>
        </div>
      )}
    </div>,
    document.body
  );
}

/* ───────────── Slides ───────────── */

const Small = ({ children }) => <p className="text-xl font-medium leading-snug">{children}</p>;
const Big = ({ children }) => <p className="text-[clamp(2.75rem,13vw,4.5rem)] font-extrabold leading-[0.95] tracking-tighter">{children}</p>;

function buildSlides(r) {
  const name = monthName(r.month);
  const slides = [{
    color: "#34d399",
    body: (
      <>
        <Small>Lifting Log recap</Small>
        <Big>Your {name}</Big>
        <Small>{r.workouts >= 8 ? "You put the work in. Here's what it added up to." : "Here's what you did under the bar."}</Small>
      </>
    ),
  }];

  slides.push({
    color: "#fbbf24",
    body: (
      <>
        <Small>In {count(r.workouts, "workout")} you lifted</Small>
        <Big><CountUp to={r.volume} /> kg</Big>
        {r.weighsAs && <Small>That's {r.weighsAs}.</Small>}
        {r.versus && r.versus.volume > 0 && <Small>{r.versus.volume.toLocaleString("en-GB")} kg more than {monthName(r.month, -1)}.</Small>}
      </>
    ),
  });

  if (r.topLifts.length > 1) {
    slides.push({
      color: "#38bdf8",
      body: (
        <>
          <Small>You moved the most weight on</Small>
          <Big>{r.topLifts[0].name}</Big>
          <ol className="mt-2 space-y-2.5">
            {r.topLifts.map((l, i) => (
              <li key={l.name} className="flex items-baseline gap-3 text-lg">
                <span className="w-5 font-extrabold">{i + 1}</span>
                <span className="flex-1 font-semibold leading-snug">{l.name}</span>
                <span className="shrink-0 tabular-nums">{l.volume.toLocaleString("en-GB")} kg</span>
              </li>
            ))}
          </ol>
        </>
      ),
    });
  }

  if (r.records.length) {
    slides.push({
      color: "#f9a8d4",
      party: true,
      body: (
        <>
          <Small>You got stronger</Small>
          <Big>{count(r.records.length, "record")}</Big>
          <ul className="mt-2 space-y-3">
            {r.records.slice(0, 4).map((x) => (
              <li key={x.name} className="flex items-baseline justify-between gap-3 text-lg">
                <span className="font-semibold leading-snug">{x.name}</span>
                <span className="shrink-0 tabular-nums">{x.kg} kg <b>+{x.gain}</b></span>
              </li>
            ))}
          </ul>
          {r.records.length > 4 && <Small>And {r.records.length - 4} more.</Small>}
        </>
      ),
    });
  } else if (r.heaviest) {
    slides.push({
      color: "#f9a8d4",
      body: (
        <>
          <Small>Your heaviest set</Small>
          <Big>{r.heaviest.kg} kg</Big>
          <Small>{r.heaviest.name}, {count(r.heaviest.reps, "rep")}.</Small>
        </>
      ),
    });
  }

  if (r.muscles.length > 1) {
    slides.push({
      color: "#c4b5fd",
      body: (
        <>
          <Small>Your hardest-working muscles</Small>
          <Big>{r.muscles[0].name}</Big>
          <ul className="mt-2 space-y-3">
            {r.muscles.slice(0, 6).map((m) => (
              <li key={m.name}>
                <div className="flex justify-between text-lg font-semibold"><span>{m.name}</span><span className="tabular-nums">{count(m.sets, "set")}</span></div>
                <div className="rc-grow mt-1 h-3 rounded-full bg-zinc-900" style={{ width: `${(m.sets / r.muscles[0].sets) * 100}%` }} />
              </li>
            ))}
          </ul>
        </>
      ),
    });
  }

  if (r.weekday || r.timeOfDay) {
    slides.push({
      color: "#fdba74",
      body: (
        <>
          <Small>You're a</Small>
          <Big>{[r.weekday?.value, r.timeOfDay?.value].filter(Boolean).join(" ")} lifter</Big>
          <Small>
            {[
              r.weekday && `${r.weekday.count} of your ${r.workouts} workouts were on a ${r.weekday.value}`,
              r.timeOfDay && `${r.timeOfDay.count} ${r.weekday ? "were " : `of your ${r.workouts} workouts were `}in the ${r.timeOfDay.value}`,
            ].filter(Boolean).join(", and ")}.
          </Small>
          {r.minutes && <Small>Each one took about {Math.round(r.minutes / r.workouts)} minutes.</Small>}
        </>
      ),
    });
  }

  if (r.runs || r.classes) {
    const both = r.runs && r.classes;
    slides.push({
      color: "#5eead4",
      body: (
        <>
          <Small>And away from the weights</Small>
          <Big>{r.runs ? count(r.runs, "run") : count(r.classes, "other session")}</Big>
          {r.runs > 0 && r.runKm > 0 && <Small>{r.runKm} km of your running plan ticked off.</Small>}
          {both ? <Small>Plus {count(r.classes, "other session")}, like cardio, classes or padel.</Small> : null}
        </>
      ),
    });
  }

  const facts = [
    [r.workouts, r.workouts === 1 ? "workout" : "workouts"],
    [r.sets, "sets"],
    [`${(r.volume / 1000).toLocaleString("en-GB", { maximumFractionDigits: 1 })} t`, "lifted"],
    r.records.length ? [r.records.length, r.records.length === 1 ? "record" : "records"] : r.heaviest && [`${r.heaviest.kg} kg`, "heaviest set"],
  ].filter(Boolean);
  slides.push({
    color: "#34d399",
    body: (
      <div className="rounded-3xl bg-zinc-950 p-6 text-zinc-50">
        <div className="flex items-center gap-2.5 text-sm text-zinc-400">
          <img src="/icons/ring.svg" width="28" height="28" alt="" /> Lifting Log
        </div>
        <div className="mt-4 text-4xl font-extrabold tracking-tight">{name} {r.month.slice(0, 4)}</div>
        <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5">
          {facts.map(([value, label]) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="text-sm text-zinc-400">{label}</dt>
              <dd className="text-3xl font-bold tracking-tight tabular-nums text-emerald-300">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-6 border-t border-zinc-800 pt-4 text-[15px] leading-relaxed text-zinc-300">
          {r.topLifts[0] && <div>Top lift: <b className="text-zinc-50">{r.topLifts[0].name}</b></div>}
          {r.records[0] && <div>Best gain: <b className="text-zinc-50">{r.records[0].name}, +{r.records[0].gain} kg</b></div>}
          {r.runs > 0 && <div>Runs: <b className="text-zinc-50">{r.runs}</b></div>}
        </div>
      </div>
    ),
  });
  return slides;
}

function CountUp({ to }) {
  const [n, setN] = useState(() => (calm() ? to : 0));
  useEffect(() => {
    if (calm()) return;
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / 1400);
      setN(Math.round(to * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to]);
  return (
    <>
      <span aria-hidden="true" className="tabular-nums">{n.toLocaleString("en-GB")}</span>
      <span className="sr-only">{to.toLocaleString("en-GB")}</span>
    </>
  );
}

/** A weight plate rolling behind the text, in a new corner on each slide. */
function Plate({ turn }) {
  const corner = [{ right: "-38vmin", bottom: "-38vmin" }, { left: "-45vmin", bottom: "-45vmin" }, { right: "-45vmin", top: "-30vmin" }][turn % 3];
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true" className="rc-turn pointer-events-none absolute opacity-[0.12]" style={{ width: "115vmin", height: "115vmin", ...corner }}>
      <g fill="none" stroke="#18181b">
        <circle cx="100" cy="100" r="90" strokeWidth="18" />
        <circle cx="100" cy="100" r="62" strokeWidth="5" strokeDasharray="70 27.4" />
        <circle cx="100" cy="100" r="24" strokeWidth="14" />
      </g>
    </svg>
  );
}
