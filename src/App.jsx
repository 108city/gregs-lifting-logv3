import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth, signOutUser } from "./firebaseClient";
import { loadFromCloud, saveToCloud, getCloudStamp, mergeLocalIntoCloud } from "./syncService";
import Tabs, { TabsList, TabsTrigger, TabsContent } from "./tabs/Tabs";
import LogTab from "./tabs/LogTab";
import ProgramTab from "./tabs/ProgramTab";
import ExercisesTab from "./tabs/ExercisesTab";
import ScheduleTab from "./tabs/ScheduleTab";
import SignIn from "./components/SignIn";
import { DialogProvider } from "./components/Dialog";
import { Logo, Wordmark } from "./components/Logo";
import { useRestTimer, RestTimerOverlay, LetsGoFlash } from "./components/RestTimer";
import { runMigrations } from "./migrations";
import { monthRecap, previousMonth } from "./lib/recap";
import { fetchPlan } from "./lib/usePlan";
import { localIso } from "./lib/dates";

// The charts library is large and only the Progress tab uses it.
const ProgressTab = lazy(() => import("./tabs/ProgressTab"));
const Recap = lazy(() => import("./components/Recap"));

const STORAGE_KEY = "gregs-lifting-log";
const META_KEY = "gregs-lifting-log:sync";
const RECAP_KEY = "lifting-log:recap-seen"; // last month whose recap was shown
const SAVE_DELAY_MS = 2500;        // batch edits into one cloud save
const RECHECK_MIN_GAP_MS = 30_000; // don't re-read the cloud on every focus

const EMPTY_DB = { exercises: [], programs: [], log: [], progress: [], activeProgramId: null };

const TAB_TITLES = {
  log: "Today",
  schedule: "Schedule",
  progress: "Progress",
  program: "Programs",
  exercises: "Exercises",
};

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  // undefined = still checking, null = signed out
  const [user, setUser] = useState(undefined);
  const [skippedSignIn, setSkippedSignIn] = useState(false);

  useEffect(() => onAuthStateChanged(auth, (u) => setUser(u || null)), []);

  if (user === undefined) return <div className="min-h-screen bg-zinc-950" />;
  if (!user && !skippedSignIn) return <SignIn onSkip={() => setSkippedSignIn(true)} />;
  return (
    <DialogProvider>
      <Shell user={user} />
    </DialogProvider>
  );
}

function Shell({ user }) {
  const [db, setDb] = useState(() => readJson(STORAGE_KEY, EMPTY_DB));
  const [activeTab, setActiveTab] = useState("log");
  const [sync, setSync] = useState({ status: "syncing", error: "" });

  // ── Sync state ──────────────────────────────────────────────────────────
  // The phone's copy (localStorage) is saved on every change. The cloud copy
  // is saved a moment later, in batches. `meta` survives reloads so a workout
  // logged offline is still known to be unsaved the next time the app opens.
  const dbRef = useRef(db);
  const metaRef = useRef(readJson(META_KEY, { cloudStamp: null, dirty: false }));
  const fromCloudRef = useRef(db); // the last value of `db` that was NOT a user edit
  const revRef = useRef(0);        // bumps on every user edit
  const busyRef = useRef(false);
  const againRef = useRef(false);
  const timerRef = useRef(null);
  const lastCheckRef = useRef(0);

  const writeMeta = () => {
    try { localStorage.setItem(META_KEY, JSON.stringify(metaRef.current)); } catch {}
  };

  // Bring phone and cloud into agreement: pull if the cloud changed, push if
  // the phone has unsaved edits, merge if both happened.
  const reconcile = useCallback(async () => {
    if (busyRef.current) { againRef.current = true; return; }
    busyRef.current = true;
    clearTimeout(timerRef.current);
    setSync({ status: "syncing", error: "" });
    const meta = metaRef.current;
    try {
      lastCheckRef.current = Date.now();
      const stamp = await getCloudStamp();
      let current = dbRef.current;

      if (stamp !== meta.cloudStamp) {
        const cloud = await loadFromCloud();
        if (cloud.data && Object.keys(cloud.data).length) {
          let next = meta.dirty ? mergeLocalIntoCloud(current, cloud.data) : cloud.data;
          next = runMigrations(next) || next;
          fromCloudRef.current = next;
          dbRef.current = next;
          setDb(next);
          current = next;
        }
        meta.cloudStamp = cloud.stamp;
      }

      if (meta.dirty) {
        const rev = revRef.current;
        meta.cloudStamp = await saveToCloud(current);
        if (revRef.current === rev) meta.dirty = false;
        else againRef.current = true; // edited while saving — go round again
      }
      writeMeta();
      setSync({ status: "success", error: "" });
    } catch (e) {
      writeMeta();
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setSync({ status: "offline", error: "" });
      } else {
        const denied = e?.code === "permission-denied";
        setSync({
          status: "error",
          error: denied
            ? "This account doesn't have access to the lifting log. Sign out and use the right Google account."
            : e?.message || String(e),
        });
      }
    } finally {
      busyRef.current = false;
      if (againRef.current) { againRef.current = false; reconcile(); }
    }
  }, []);

  // Every change: keep the phone's copy current; queue a cloud save for edits.
  useEffect(() => {
    dbRef.current = db;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); } catch {}
    if (db === fromCloudRef.current) return; // initial value, or just pulled from the cloud

    revRef.current += 1;
    metaRef.current.dirty = true;
    writeMeta();
    setSync((s) => (s.status === "offline" ? s : { status: "pending", error: "" }));
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(reconcile, SAVE_DELAY_MS);
  }, [db, reconcile]);

  // Sync on open, when coming back to the app, when leaving it with unsaved
  // edits, and when the connection returns.
  useEffect(() => {
    reconcile();
    const onVisibility = () => {
      if (document.hidden) {
        if (metaRef.current.dirty) reconcile();
      } else if (metaRef.current.dirty || Date.now() - lastCheckRef.current > RECHECK_MIN_GAP_MS) {
        reconcile();
      }
    };
    const onOffline = () => setSync({ status: "offline", error: "" });
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onVisibility);
    window.addEventListener("online", reconcile);
    window.addEventListener("offline", onOffline);
    return () => {
      clearTimeout(timerRef.current);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onVisibility);
      window.removeEventListener("online", reconcile);
      window.removeEventListener("offline", onOffline);
    };
  }, [reconcile]);

  // ── Monthly recap ───────────────────────────────────────────────────────
  // Shown once, the first time the app is opened in a new month, after the
  // latest data is in. Never over a workout in progress.
  const [recap, setRecap] = useState(null);
  const justOpenedRef = useRef(true);

  const openRecap = useCallback(async (month) => {
    if (!monthRecap(dbRef.current, month)) return false;
    // Runs and classes come from BodyOS; the recap does without if it's slow.
    const plan = await fetchPlan(`${month}-01`, `${month}-31`, 5000).then((p) => p.workouts, () => []);
    setRecap(monthRecap(dbRef.current, month, plan));
    return true;
  }, []);

  useEffect(() => {
    const onVisible = () => { if (!document.hidden) justOpenedRef.current = true; };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  useEffect(() => {
    if (!justOpenedRef.current || !["success", "offline", "error"].includes(sync.status)) return;
    justOpenedRef.current = false;
    const month = previousMonth(localIso());
    if (readJson(RECAP_KEY, "") >= month) return;
    if (readJson("lifting-log:session", null)?.opened === localIso()) return;
    openRecap(month).then((shown) => {
      if (shown) try { localStorage.setItem(RECAP_KEY, JSON.stringify(month)); } catch {}
    });
  }, [sync, openRecap]);

  // App-level rest timer — survives tab switches, persisted across reloads,
  // notifies / sounds / vibrates when complete.
  const restTimer = useRestTimer();

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      {/* Top App Bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur supports-[backdrop-filter]:bg-zinc-950/70 pt-[var(--safe-top)]">
        <div className="mx-auto max-w-2xl flex items-center justify-between px-4 h-14">
          <div className="flex items-center gap-2.5">
            <Logo size={36} />
            <div className="leading-tight">
              <div className="text-[15px] tracking-tight text-zinc-100"><Wordmark /></div>
              <div className="text-xs text-zinc-500">{TAB_TITLES[activeTab]}</div>
            </div>
          </div>
          <SyncStatus sync={sync} user={user} onSyncNow={reconcile} />
        </div>
      </header>

      {/* Main content */}
      <main className="mx-auto max-w-2xl px-4 pt-4 pb-24">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsContent value="log">
            <LogTab db={db} setDb={setDb} startRest={restTimer.startRest} skipRest={restTimer.skipRest} />
          </TabsContent>
          <TabsContent value="schedule">
            <ScheduleTab db={db} setDb={setDb} />
          </TabsContent>
          <TabsContent value="progress">
            <Suspense fallback={<div className="py-16 text-center text-sm text-zinc-500">Loading charts…</div>}>
              <ProgressTab db={db} setDb={setDb} onRecap={openRecap} />
            </Suspense>
          </TabsContent>
          <TabsContent value="program">
            <ProgramTab db={db} setDb={setDb} />
          </TabsContent>
          <TabsContent value="exercises">
            <ExercisesTab db={db} setDb={setDb} />
          </TabsContent>

          <TabsList>
            <TabsTrigger value="log">Log</TabsTrigger>
            <TabsTrigger value="schedule">Schedule</TabsTrigger>
            <TabsTrigger value="progress">Progress</TabsTrigger>
            <TabsTrigger value="program">Program</TabsTrigger>
            <TabsTrigger value="exercises">Exercises</TabsTrigger>
          </TabsList>
        </Tabs>
      </main>

      {/* App-level rest timer overlay — visible on every tab */}
      <RestTimerOverlay
        timer={restTimer.timer}
        onSkip={restTimer.skipRest}
        onTogglePause={restTimer.togglePause}
        onAdd={() => restTimer.addSeconds(15)}
      />
      {restTimer.letsGo && <LetsGoFlash />}
      {recap && (
        <Suspense fallback={null}>
          <Recap recap={recap} onClose={() => setRecap(null)} />
        </Suspense>
      )}
    </div>
  );
}

const SYNC_UI = {
  syncing: { dot: "bg-amber-400 animate-pulse", label: "Syncing", detail: "Syncing with the cloud…" },
  pending: { dot: "bg-amber-400", label: "Saving", detail: "Saved on this phone. Uploading in a moment." },
  success: { dot: "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]", label: "Synced", detail: "Everything is saved to the cloud." },
  offline: { dot: "bg-zinc-400", label: "Offline", detail: "No connection. Changes are saved on this phone and will upload when you're back online." },
  error:   { dot: "bg-red-500", label: "Not synced", detail: "Couldn't sync. Changes are saved on this phone only." },
};

function SyncStatus({ sync, user, onSyncNow }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  // Close on a tap outside or Escape. (A full-screen backdrop can't be used:
  // the header's backdrop-filter confines fixed children to the header.)
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (!wrapRef.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const cfg = SYNC_UI[sync.status] || SYNC_UI.syncing;
  const attention = sync.status === "error";

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Sync status: ${cfg.label}. Open sync and account details`}
        className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 transition ${
          attention ? "bg-red-500/10 border-red-500/40" : "bg-zinc-900/80 border-zinc-800 hover:border-zinc-700"
        }`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
        <span className={`text-[11px] uppercase tracking-wider ${attention ? "text-red-300" : "text-zinc-400"}`}>{cfg.label}</span>
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 z-50 w-64 rounded-xl border border-zinc-800 bg-zinc-900 p-3 shadow-2xl">
            <p className="text-xs text-zinc-300 leading-relaxed">{cfg.detail}</p>
            {sync.error && <p className="mt-1.5 text-[11px] text-red-300 break-words">{sync.error}</p>}
            <p className="mt-2 text-[11px] text-zinc-500 truncate">
              {user ? `Signed in as ${user.email}` : "Not signed in"}
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => { onSyncNow(); setOpen(false); }}
                className="flex-1 px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-500 text-zinc-950 hover:bg-emerald-400 transition"
              >
                Sync now
              </button>
              {user && (
                <button
                  type="button"
                  onClick={() => signOutUser()}
                  className="px-3 py-2 rounded-lg text-xs font-medium bg-zinc-800 text-zinc-200 border border-zinc-700 hover:bg-zinc-700 transition"
                >
                  Sign out
                </button>
              )}
            </div>
        </div>
      )}
    </div>
  );
}
