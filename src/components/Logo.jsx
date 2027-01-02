import React from "react";

/** The app icon itself, drawn by scripts/generate-icons.mjs. */
export function Logo({ size = 36 }) {
  return <img src="/icons/ring.svg" width={size} height={size} alt="" className="shrink-0" />;
}

/** Two-weight name, the same treatment as the BodyOS wordmark. */
export function Wordmark() {
  return (
    <span aria-label="Lifting Log">
      <span className="font-medium">Lifting </span>
      <span className="font-bold text-emerald-400">Log</span>
    </span>
  );
}
