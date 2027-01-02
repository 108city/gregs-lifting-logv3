// src/tabs/ProgramTab.jsx
import React, { useMemo, useState } from "react";
import { localIso } from "@/lib/dates";
import { useDialog } from "@/components/Dialog";
import Sheet, { SheetButton } from "@/components/Sheet";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

// --- Helpers ---
const genId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const weeksBetween = (startIso, endIso = localIso()) => {
  try {
    const a = new Date(startIso + "T00:00:00Z");
    const b = new Date(endIso + "T00:00:00Z");
    const ms = b - a;
    if (isNaN(ms)) return 0;
    return Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24 * 7)));
  } catch {
    return 0;
  }
};

// --- Sub-components ---

const month = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-GB", { month: "short", year: "numeric" });
const fullDate = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** "Oct – Dec 2026", or "from Sep 2026" when it has no end yet. */
function period(p) {
  if (!p.startDate) return "no start date";
  const from = month(p.startDate);
  if (!p.endDate || p.endDate > localIso()) return `from ${from}`;
  const to = month(p.endDate);
  return from === to ? from : `${from.slice(-4) === to.slice(-4) ? from.slice(0, -5) : from} – ${to}`;
}
const countOf = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function ProgramList({ programs, activeProgramId, onSelect, onCreate, onSetActive, onDelete }) {
  const [menuFor, setMenuFor] = useState(null);
  const active = programs.find((p) => p.id === activeProgramId) || null;
  const others = programs
    .filter((p) => p !== active)
    .sort((a, b) => (b.startDate || "").localeCompare(a.startDate || ""));
  const week = active?.startDate ? weeksBetween(active.startDate) + 1 : null;
  const weeks = active?.startDate && active.endDate ? weeksBetween(active.startDate, active.endDate) + 1 : null;
  const act = (fn) => { const id = menuFor.id; setMenuFor(null); fn(id); };

  return (
    <div className="space-y-6">
      {active ? (
        <section className="rounded-2xl border border-emerald-500/30 bg-zinc-900/60 p-5">
          <div className="text-sm font-semibold text-emerald-300">
            Current{week ? `, week ${weeks ? Math.min(week, weeks) : week}${weeks ? ` of ${weeks}` : ""}` : ""}
          </div>
          <h1 className="mt-1 text-2xl font-bold leading-tight tracking-tight text-zinc-50">{active.name}</h1>
          {weeks && (
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-zinc-800" aria-hidden="true">
              <div className="h-full bg-emerald-500" style={{ width: `${Math.min(100, (week / weeks) * 100)}%` }} />
            </div>
          )}
          <ul className="mt-3">
            {(active.days || []).map((d) => (
              <li key={d.id} className="flex justify-between gap-3 border-b border-zinc-800 py-3 last:border-0">
                <span className="text-zinc-100">{d.name}</span>
                <span className="shrink-0 text-zinc-400">{countOf(d.items?.length || 0, "exercise")}</span>
              </li>
            ))}
          </ul>
          {active.endDate && <div className="mt-2 text-sm text-zinc-400">Ends {fullDate(active.endDate)}</div>}
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={() => onSelect(active.id)} className="flex-1 rounded-xl bg-zinc-800 py-3 text-sm font-semibold text-zinc-100 hover:bg-zinc-700">Edit program</button>
            <button type="button" onClick={onCreate} className="flex-1 rounded-xl bg-zinc-800 py-3 text-sm font-semibold text-zinc-100 hover:bg-zinc-700">New program</button>
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-dashed border-zinc-800 px-6 py-10 text-center">
          <p className="text-zinc-300">{programs.length ? "No program is active. Pick one below, or start a new one." : "No programs yet."}</p>
          <button type="button" onClick={onCreate} className="mt-4 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-zinc-950 hover:bg-emerald-400">New program</button>
        </section>
      )}

      {others.length > 0 && (
        <section>
          <h2 className="mb-1 text-sm text-zinc-500">Other programs</h2>
          {others.map((p) => (
            <button key={p.id} type="button" onClick={() => setMenuFor(p)} className="flex w-full items-center justify-between gap-3 border-b border-zinc-800/70 py-3.5 text-left">
              <span>
                <span className="block text-zinc-100">{p.name}</span>
                <span className="text-sm text-zinc-500">{countOf(p.days?.length || 0, "day")}, {period(p)}</span>
              </span>
              <span aria-hidden="true" className="text-lg text-zinc-500">›</span>
            </button>
          ))}
        </section>
      )}

      {active && (
        <button type="button" onClick={() => onDelete(active.id)} className="block w-full py-3 text-sm font-medium text-zinc-500 hover:text-red-300">Delete current program</button>
      )}

      {menuFor && (
        <Sheet title={menuFor.name} subtitle={`${countOf(menuFor.days?.length || 0, "day")}, ${period(menuFor)}`} onClose={() => setMenuFor(null)}>
          <SheetButton onClick={() => act(onSetActive)}>Make this the current program</SheetButton>
          <SheetButton onClick={() => act(onSelect)}>View or edit</SheetButton>
          <SheetButton danger onClick={() => act(onDelete)}>Delete</SheetButton>
          <SheetButton className="text-zinc-400" onClick={() => setMenuFor(null)}>Cancel</SheetButton>
        </Sheet>
      )}
    </div>
  );
}

function ProgramEditor({ program, exercises, onSave, onCancel }) {
  const { notify } = useDialog();
  // Local state for editing to avoid polluting the DB on every keystroke
  const [draft, setDraft] = useState(JSON.parse(JSON.stringify(program)));

  // -- Handlers for draft modification --
  const updateField = (field, value) => setDraft(d => ({ ...d, [field]: value }));

  const addDay = () => {
    setDraft(d => ({ ...d, days: [...(d.days || []), { id: genId(), name: `Day ${(d.days?.length || 0) + 1}`, items: [] }] }));
  };

  const removeDay = (dayId) => {
    setDraft(d => ({ ...d, days: d.days.filter(x => x.id !== dayId) }));
  };

  const renameDay = (dayId, name) => {
    setDraft(d => ({ ...d, days: d.days.map(x => x.id === dayId ? { ...x, name } : x) }));
  };

  const addExercise = (dayId, exerciseId) => {
    const ex = exercises.find(e => e.id === exerciseId);
    if (!ex) return;
    setDraft(d => ({
      ...d,
      days: d.days.map(day =>
        day.id === dayId
          ? { ...day, items: [...day.items, { id: genId(), exerciseId, name: ex.name, sets: 3, reps: 10 }] }
          : day
      )
    }));
  };

  const removeExercise = (dayId, itemId) => {
    setDraft(d => ({
      ...d,
      days: d.days.map(day =>
        day.id === dayId
          ? { ...day, items: day.items.filter(i => i.id !== itemId) }
          : day
      )
    }));
  };

  const updateExercise = (dayId, itemId, field, value) => {
    setDraft(d => ({
      ...d,
      days: d.days.map(day =>
        day.id === dayId
          ? {
            ...day,
            items: day.items.map(item =>
              item.id === itemId
                ? { ...item, [field]: field === 'sets' || field === 'reps' ? parseInt(value) || 0 : value }
                : item
            )
          }
          : day
      )
    }));
  };

  const moveExercise = (dayId, itemId, dir) => {
    setDraft(d => ({
      ...d,
      days: d.days.map(day => {
        if (day.id !== dayId) return day;
        const idx = day.items.findIndex(i => i.id === itemId);
        if (idx === -1) return day;
        const newItems = [...day.items];
        const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
        if (swapIdx < 0 || swapIdx >= newItems.length) return day;
        [newItems[idx], newItems[swapIdx]] = [newItems[swapIdx], newItems[idx]];
        return { ...day, items: newItems };
      })
    }));
  };

  const handleSave = () => {
    if (!draft.name.trim()) return notify("Give the program a name before saving.", "Name needed");
    onSave({ ...draft, updatedAt: new Date().toISOString() });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
        <Button variant="ghost" onClick={onCancel} className="text-zinc-400 hover:text-white">
          ← Back to Programs
        </Button>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onCancel} className="border-zinc-700 text-white hover:bg-zinc-800">
            Cancel
          </Button>
          <Button onClick={handleSave} className="bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold shadow-sm shadow-emerald-900/30">
            Save Changes
          </Button>
        </div>
      </div>

      {/* Meta Info */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2">
          <Label>Program Name</Label>
          <Input
            aria-label="Program name"
            value={draft.name}
            onChange={e => updateField('name', e.target.value)}
            className="bg-zinc-900 border-zinc-700 text-white"
          />
        </div>
        <div className="space-y-2">
          <Label>Start Date</Label>
          <Input
            aria-label="Start date"
            type="date"
            value={draft.startDate || ''}
            onChange={e => updateField('startDate', e.target.value)}
            className="bg-zinc-900 border-zinc-700 text-white"
          />
        </div>
      </div>

      <Separator className="bg-zinc-800" />

      {/* Days & Exercises */}
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-semibold text-white">Workout Days</h3>
          <Button onClick={addDay} variant="outline" className="border-zinc-700 text-zinc-300 hover:text-white hover:bg-zinc-800">
            + Add Day
          </Button>
        </div>

        <div className="space-y-4">
          {(draft.days || []).map((day, idx) => (
            <Card key={day.id} className="bg-zinc-900/50 border-zinc-800">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-4">
                  <Input
                    aria-label="Day name"
                    value={day.name}
                    onChange={e => renameDay(day.id, e.target.value)}
                    className="bg-transparent border-transparent hover:border-zinc-700 focus:border-emerald-500 font-semibold text-lg max-w-xs p-0 px-2 h-auto"
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => removeDay(day.id)}
                    className="text-red-400 hover:bg-red-900/20 hover:text-red-300"
                  >
                    Remove Day
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Exercise List */}
                {day.items?.length === 0 && (
                  <p className="text-sm text-zinc-500 italic">No exercises added yet.</p>
                )}

                {day.items?.map((item, itemIdx) => (
                  <div key={item.id} className="flex flex-col sm:flex-row gap-3 items-start sm:items-center bg-zinc-900 p-3 rounded border border-zinc-800/50 group hover:border-zinc-700 transition-colors">
                    <span className="text-zinc-500 w-6 font-mono text-sm">{itemIdx + 1}.</span>
                    <span className="text-white flex-1 font-medium">{item.name}</span>

                    <div className="flex items-center gap-2">
                      <Label className="text-xs text-zinc-500">Sets</Label>
                      <Input
                        aria-label={`${item.name || "Exercise"} sets`}
                        type="number"
                        className="w-16 h-8 bg-zinc-950 border-zinc-800 text-center"
                        value={item.sets}
                        onChange={e => updateExercise(day.id, item.id, 'sets', e.target.value)}
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <Label className="text-xs text-zinc-500">Reps</Label>
                      <Input
                        aria-label={`${item.name || "Exercise"} reps`}
                        type="number"
                        className="w-16 h-8 bg-zinc-950 border-zinc-800 text-center"
                        value={item.reps}
                        onChange={e => updateExercise(day.id, item.id, 'reps', e.target.value)}
                      />
                    </div>

                    <div className="flex items-center gap-1 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => moveExercise(day.id, item.id, 'up')}>↑</Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => moveExercise(day.id, item.id, 'down')}>↓</Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-red-400 hover:text-red-300" onClick={() => removeExercise(day.id, item.id)}>×</Button>
                    </div>
                  </div>
                ))}

                {/* Add Exercise Control */}
                <div className="pt-2">
                  <select
                    aria-label="Add an exercise to this day"
                    className="w-full p-2 rounded bg-zinc-950 border border-zinc-800 text-zinc-300 text-sm focus:border-emerald-500 outline-none cursor-pointer hover:bg-zinc-900"
                    onChange={(e) => {
                      if (e.target.value) {
                        addExercise(day.id, e.target.value);
                        e.target.value = "";
                      }
                    }}
                    defaultValue=""
                  >
                    <option value="" disabled>+ Add Exercise to {day.name}</option>
                    {exercises.map(ex => (
                      <option key={ex.id} value={ex.id}>{ex.name}</option>
                    ))}
                  </select>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ProgramTab({ db, setDb }) {
  const { confirm } = useDialog();
  const [view, setView] = useState('list'); // 'list', 'edit', 'create'
  const [selectedProgramId, setSelectedProgramId] = useState(null);

  const programs = useMemo(() => db.programs || [], [db.programs]);
  const exercises = useMemo(() => (db.exercises || []).slice().sort((a, b) => a.name.localeCompare(b.name)), [db.exercises]);

  const handleCreate = () => {
    const newId = genId();
    const newProgram = {
      id: newId,
      name: "New Program",
      startDate: localIso(),
      days: [{ id: genId(), name: "Day 1", items: [] }],
      updatedAt: new Date().toISOString()
    };
    // Don't save to DB yet, just pass to editor
    setDb({ ...db, programs: [...programs, newProgram] });
    setSelectedProgramId(newId);
    setView('edit');
  };

  const handleSaveProgram = (updatedProgram) => {
    setDb({
      ...db,
      programs: programs.map(p => p.id === updatedProgram.id ? updatedProgram : p)
    });
    setView('list');
    setSelectedProgramId(null);
  };

  const handleDeleteProgram = async (id) => {
    const target = programs.find((p) => p.id === id);
    const ok = await confirm({
      title: `Delete ${target?.name || "this program"}?`,
      message: "The program and its day templates will be removed. This can't be undone. Workouts already logged from it are kept.",
      confirmLabel: "Delete program",
      danger: true,
    });
    if (!ok) return;
    setDb({
      ...db,
      programs: programs.filter(p => p.id !== id),
      activeProgramId: db.activeProgramId === id ? null : db.activeProgramId
    });
  };

  const handleSetActive = (id) => {
    if (db.activeProgramId === id) return;

    // 1. Find currently active program and set its endDate to now.
    const now = localIso();
    const updatedPrograms = programs.map(p => {
      // If this was the PREVIOUSLY active program, set its endDate
      if (p.id === db.activeProgramId) {
        return { ...p, endDate: now, updatedAt: new Date().toISOString() };
      }
      // If this is the NEWLY active program, clear any old endDate (restart)
      if (p.id === id) {
        const { endDate, ...rest } = p; // remove endDate
        return { ...rest, updatedAt: new Date().toISOString() };
      }
      return p;
    });

    setDb({ ...db, programs: updatedPrograms, activeProgramId: id });
  };

  if (view === 'edit' && selectedProgramId) {
    const programToEdit = programs.find(p => p.id === selectedProgramId);
    if (!programToEdit) {
      setView('list'); // Fallback if not found
      return null;
    }
    return (
      <ProgramEditor
        program={programToEdit}
        exercises={exercises}
        onSave={handleSaveProgram}
        onCancel={() => {
          setView('list');
          setSelectedProgramId(null);
        }}
      />
    );
  }

  return (
    <ProgramList
      programs={programs}
      activeProgramId={db.activeProgramId}
      onSelect={(id) => {
        setSelectedProgramId(id);
        setView('edit');
      }}
      onCreate={handleCreate}
      onSetActive={handleSetActive}
      onDelete={handleDeleteProgram}
    />
  );
}
