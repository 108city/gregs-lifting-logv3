import React from "react";

/** The app mark, same shape as the icons from scripts/generate-icons.mjs. */
export function LogoBarbell({ size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="118 118 276 276" fill="currentColor" aria-hidden="true">
      <rect x="202" y="244" width="108" height="24" />
      <rect x="166" y="170" width="36" height="172" rx="18" />
      <rect x="310" y="170" width="36" height="172" rx="18" />
      <rect x="118" y="200" width="34" height="112" rx="17" />
      <rect x="360" y="200" width="34" height="112" rx="17" />
    </svg>
  );
}
