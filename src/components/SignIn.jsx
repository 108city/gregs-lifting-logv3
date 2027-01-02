import React, { useState } from "react";
import { signInWithGoogle } from "@/firebaseClient";
import { LogoBarbell } from "./LogoBarbell";

// Shown when nobody is signed in. After a sign-in attempt that didn't complete,
// `onSkip` lets the app open anyway, so a sign-in problem never locks the owner
// out of the copy on their phone. It grants nothing: the database only admits
// the signed-in owner, so a skipped session simply can't sync.
export default function SignIn({ onSkip }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [attempted, setAttempted] = useState(false);

  const notEnabled =
    error?.code === "auth/operation-not-allowed" ||
    error?.code === "auth/configuration-not-found" ||
    error?.code === "auth/unauthorized-domain";

  const signIn = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (e) {
      setAttempted(true);
      if (e?.code !== "auth/popup-closed-by-user" && e?.code !== "auth/cancelled-popup-request") setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center px-6">
      <div className="w-full max-w-sm text-center">
        <div className="mx-auto h-16 w-16 rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-900/40 text-zinc-950">
          <LogoBarbell size={38} />
        </div>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight">Lifting Log</h1>
        <p className="mt-1 text-sm text-zinc-400">Sign in to load and sync your training.</p>

        <button
          type="button"
          onClick={signIn}
          disabled={busy}
          className="mt-8 w-full px-4 py-3 rounded-xl text-sm font-semibold bg-zinc-100 text-zinc-950 hover:bg-white transition disabled:opacity-60"
        >
          {busy ? "Signing in…" : "Continue with Google"}
        </button>

        {error && (
          <div role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/[0.06] px-3 py-2.5 text-left text-xs text-red-300">
            {notEnabled
              ? "Google sign-in isn't switched on for this app yet (or this web address isn't authorised) in Firebase."
              : error.code === "auth/popup-blocked"
              ? "Your browser blocked the sign-in window. Allow pop-ups for this site and try again."
              : error.code === "auth/network-request-failed"
              ? "No connection. You can sign in when you're back online."
              : `Couldn't sign in: ${error.message || error.code}`}
          </div>
        )}
        {attempted && onSkip && (
          <button type="button" onClick={onSkip} className="mt-3 text-xs text-zinc-400 underline underline-offset-2 hover:text-zinc-200">
            Open without signing in
          </button>
        )}
      </div>
    </div>
  );
}
