import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

/** A panel that slides up from the bottom. Closes on backdrop tap or Escape. */
export default function Sheet({ title, subtitle, onClose, children }) {
  const panel = useRef(null);
  useEffect(() => {
    const opener = document.activeElement;
    panel.current?.focus();
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60" onClick={onClose}>
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-t-3xl bg-zinc-900 px-5 pt-5 pb-[calc(1.25rem+var(--safe-bottom))] text-zinc-100 outline-none animate-fade-in-up"
      >
        <h2 className="text-lg font-semibold">{title}</h2>
        {subtitle && <p className="text-sm text-zinc-400">{subtitle}</p>}
        <div className="mt-3">{children}</div>
      </div>
    </div>,
    document.body
  );
}

export function SheetButton({ danger, className = "", ...props }) {
  return (
    <button
      type="button"
      className={`block w-full border-t border-zinc-800 py-3.5 text-left text-base ${danger ? "text-red-400" : "text-zinc-100"} ${className}`}
      {...props}
    />
  );
}
