import React, { useMemo, useState } from "react";
import { useDialog } from "@/components/Dialog";
import Sheet, { SheetButton } from "@/components/Sheet";
import { exerciseHistory, latestTopSets } from "@/lib/workout";

const generateId = () =>
  Date.now().toString(36) + Math.random().toString(36).substring(2, 9);

export default function ExercisesTab({ db, setDb }) {
  const { confirm, notify } = useDialog();
  const [newExercise, setNewExercise] = useState("");
  const [newCategory, setNewCategory] = useState("Other");
  const [editingId, setEditingId] = useState(null);
  const [editValue, setEditValue] = useState("");
  const [editCategory, setEditCategory] = useState("Other");
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [menu, setMenu] = useState(null); // { ex, view: "menu" | "history" }
  const latest = useMemo(() => latestTopSets(db.log), [db.log]);

  const categories = ["Chest", "Back", "Legs", "Shoulders", "Arms", "Core", "Cardio", "Other"];

  const addExercise = () => {
    const name = newExercise.trim();
    if (!name) return;

    const exists = (db.exercises || []).some(
      (ex) => ex.name.toLowerCase().trim() === name.toLowerCase()
    );
    if (exists) {
      notify(`"${name}" is already in your exercise list.`, "Already exists");
      return;
    }

    const next = {
      ...db,
      exercises: [
        ...(db.exercises || []),
        { id: generateId(), name, category: newCategory, updatedAt: new Date().toISOString() },
      ],
    };
    setDb(next);
    setNewExercise("");
    setNewCategory("Other");
    setAdding(false);
  };

  const deleteExercise = async (id) => {
    const ex = (db.exercises || []).find((e) => e.id === id);
    const ok = await confirm({
      title: `Delete ${ex?.name || "this exercise"}?`,
      message: "It will be removed from your exercise list. Workouts you've already logged keep their history.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    const next = {
      ...db,
      exercises: (db.exercises || []).filter((ex) => ex.id !== id),
    };
    setDb(next);
  };

  const startEdit = (ex) => {
    setEditingId(ex.id);
    setEditValue(ex.name);
    setEditCategory(ex.category || "Other");
  };

  const saveEdit = (id) => {
    const trimmed = editValue.trim();
    if (!trimmed) return;
    const next = {
      ...db,
      exercises: (db.exercises || []).map((ex) =>
        ex.id === id ? { ...ex, name: trimmed, category: editCategory, updatedAt: new Date().toISOString() } : ex
      ),
    };
    setDb(next);
    setEditingId(null);
    setEditValue("");
  };

  const sortedExercises = useMemo(
    () => [...(db.exercises || [])].sort((a, b) => a.name.localeCompare(b.name)),
    [db.exercises]
  );

  const filtered = useMemo(
    () => sortedExercises.filter((ex) =>
      (filter === "All" || (ex.category || "Other") === filter) &&
      ex.name.toLowerCase().includes(query.trim().toLowerCase())),
    [sortedExercises, filter, query]
  );

  const counts = useMemo(() => {
    const out = { All: sortedExercises.length };
    for (const c of categories) out[c] = 0;
    for (const ex of sortedExercises) {
      const c = ex.category || "Other";
      out[c] = (out[c] || 0) + 1;
    }
    return out;
  }, [sortedExercises]);

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <input
          type="search"
          aria-label="Search exercises"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${sortedExercises.length} exercises`}
          className="min-w-0 flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-3 text-base text-zinc-100 placeholder-zinc-500 outline-none focus:border-emerald-500"
        />
        <button type="button" aria-expanded={adding} onClick={() => setAdding((v) => !v)} className="rounded-xl bg-zinc-800 px-5 text-sm font-semibold text-zinc-100 hover:bg-zinc-700">
          {adding ? "Close" : "Add"}
        </button>
      </div>

      {adding && (
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
        <div className="space-y-2">
          <input
            aria-label="New exercise name"
            type="text"
            autoFocus
            value={newExercise}
            onChange={(e) => setNewExercise(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addExercise()}
            placeholder="e.g. Bench Press"
            className="w-full px-3 py-2.5 rounded-lg bg-zinc-950 text-zinc-100 placeholder-zinc-500 border border-zinc-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition"
          />
          <div className="flex gap-2">
            <select
              aria-label="New exercise category"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="flex-1 px-3 py-2.5 rounded-lg bg-zinc-950 text-zinc-200 border border-zinc-800 text-sm focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition"
            >
              {categories.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <button
              onClick={addExercise}
              disabled={!newExercise.trim()}
              className="bg-emerald-500 hover:bg-emerald-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 font-semibold px-6 py-2.5 rounded-lg transition shadow-sm shadow-emerald-900/30 disabled:shadow-none"
            >
              Add
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Filter chips */}
      {sortedExercises.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto -mx-4 px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {["All", ...categories].map(c => {
            const active = filter === c;
            const count = counts[c] || 0;
            if (c !== "All" && count === 0) return null;
            return (
              <button
                key={c}
                onClick={() => setFilter(c)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                  active
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
                    : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:border-zinc-700 hover:text-zinc-200"
                }`}
              >
                {c} <span className="text-zinc-500">{count}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* List of exercises */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 px-6 py-12 text-center">
          <div className="text-4xl mb-3">💪</div>
          <div className="text-zinc-200 font-semibold mb-1">
            {sortedExercises.length === 0 ? "No exercises yet" : "No exercises found"}
          </div>
          <div className="text-sm text-zinc-500">
            {sortedExercises.length === 0 ? "Tap Add to create your first one." : "Try another name or category."}
          </div>
        </div>
      ) : (
        <ul>
          {filtered.map((ex) => (
            <li
              key={ex.id}
              className="border-b border-zinc-800/70"
            >
              {editingId === ex.id ? (
                <div className="flex flex-col gap-2 py-3">
                  <input
                    aria-label="Exercise name"
                    type="text"
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && saveEdit(ex.id)}
                    className="w-full px-3 py-2 rounded-lg bg-zinc-950 text-zinc-100 border border-zinc-800 focus:border-emerald-500 outline-none"
                    autoFocus
                  />
                  <div className="flex gap-2">
                    <select
                      aria-label="Exercise category"
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-lg bg-zinc-950 text-zinc-200 border border-zinc-800 text-sm focus:border-emerald-500 outline-none"
                    >
                      {categories.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <button
                      onClick={() => saveEdit(ex.id)}
                      className="bg-emerald-500 hover:bg-emerald-400 text-zinc-950 px-4 py-2 rounded-lg text-sm font-semibold transition"
                    >Save</button>
                    <button
                      onClick={() => setEditingId(null)}
                      className="bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-4 py-2 rounded-lg text-sm transition"
                    >Cancel</button>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => setMenu({ ex, view: "menu" })} className="flex w-full items-center gap-3 py-3.5 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block text-zinc-100">{ex.name}</span>
                    <span className="text-sm text-zinc-500">{ex.category || "Other"}</span>
                  </span>
                  <span className="shrink-0 text-sm tabular-nums text-zinc-400">{topSetText(latest.get(ex.name.toLowerCase().trim()))}</span>
                  <span aria-hidden="true" className="text-lg text-zinc-500">›</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {menu && (
        <Sheet title={menu.ex.name} subtitle={menu.ex.category || "Other"} onClose={() => setMenu(null)}>
          {menu.view === "history" ? <History log={db.log} ex={menu.ex} /> : (
            <>
              <SheetButton onClick={() => setMenu({ ...menu, view: "history" })}>See history</SheetButton>
              <SheetButton onClick={() => { startEdit(menu.ex); setMenu(null); }}>Edit name or category</SheetButton>
              <SheetButton danger onClick={() => { const { id } = menu.ex; setMenu(null); deleteExercise(id); }}>Delete</SheetButton>
            </>
          )}
          <SheetButton className="text-zinc-400" onClick={() => setMenu(null)}>{menu.view === "history" ? "Close" : "Cancel"}</SheetButton>
        </Sheet>
      )}
    </div>
  );
}

const topSetText = (s) => (s ? `${s.kg} kg × ${s.reps}` : "");

function History({ log, ex }) {
  const sessions = exerciseHistory(log, { exerciseId: ex.id, name: ex.name });
  if (!sessions.length) return <p className="border-t border-zinc-800 py-4 text-zinc-400">Not logged yet.</p>;
  return sessions.map((h) => (
    <div key={h.date} className="border-t border-zinc-800 py-3">
      <div className="text-sm text-zinc-400">{new Date(h.date + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</div>
      <div className="tabular-nums">{h.sets.map((x) => `${x.kg}×${x.reps}`).join(", ")}</div>
    </div>
  ));
}
