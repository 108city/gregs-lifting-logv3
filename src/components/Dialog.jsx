// In-app replacement for window.alert / window.confirm, styled to match.
//   const { confirm, notify } = useDialog();
//   if (await confirm({ title, message, confirmLabel, danger })) …
//   notify("Program name is required");
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

const DialogCtx = createContext({ confirm: async () => false, notify: async () => {} });
export const useDialog = () => useContext(DialogCtx);

export function DialogProvider({ children }) {
  const [dialog, setDialog] = useState(null);
  const confirmBtn = useRef(null);
  const cancelBtn = useRef(null);

  const open = useCallback(
    (opts) => new Promise((resolve) => setDialog({ ...opts, resolve })),
    []
  );
  const confirm = useCallback((opts) => open({ kind: "confirm", ...opts }), [open]);
  const notify = useCallback(
    (message, title) => open({ kind: "notify", message, title }),
    [open]
  );

  const close = (result) => {
    dialog?.resolve(result);
    setDialog(null);
  };

  useEffect(() => {
    if (!dialog) return;
    // For destructive actions, Enter should not be the dangerous choice.
    (dialog.danger ? cancelBtn : confirmBtn).current?.focus();
    const onKey = (e) => { if (e.key === "Escape") close(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog]);

  return (
    <DialogCtx.Provider value={{ confirm, notify }}>
      {children}
      {dialog && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4 pb-[calc(1rem+var(--safe-bottom))]"
          onClick={() => close(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="dialog-title"
            aria-describedby={dialog.message ? "dialog-message" : undefined}
            className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl animate-fade-in-up"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="dialog-title" className="text-base font-semibold text-zinc-100">
              {dialog.title || (dialog.kind === "confirm" ? "Are you sure?" : "Heads up")}
            </h2>
            {dialog.message && (
              <p id="dialog-message" className="mt-1.5 text-sm text-zinc-400 leading-relaxed">
                {dialog.message}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              {dialog.kind === "confirm" && (
                <button
                  ref={cancelBtn}
                  type="button"
                  onClick={() => close(false)}
                  className="px-4 py-2.5 rounded-lg text-sm font-medium bg-zinc-800 text-zinc-200 border border-zinc-700 hover:bg-zinc-700 transition"
                >
                  {dialog.cancelLabel || "Cancel"}
                </button>
              )}
              <button
                ref={confirmBtn}
                type="button"
                onClick={() => close(true)}
                className={`px-4 py-2.5 rounded-lg text-sm font-semibold transition ${
                  dialog.danger
                    ? "bg-red-500 text-white hover:bg-red-400"
                    : "bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
                }`}
              >
                {dialog.confirmLabel || "OK"}
              </button>
            </div>
          </div>
        </div>
      )}
    </DialogCtx.Provider>
  );
}
