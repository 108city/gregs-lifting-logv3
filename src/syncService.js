// src/syncService.js
import { db } from "./firebaseClient";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore/lite";

const COLLECTION = "lifting_logs";
const ROW_ID = "gregs-device";

// A token that changes whenever the cloud copy changes. Writers that know
// about it (this app, the Claude connector) set a fresh `rev`; anything else
// replaces the document without one, which also reads as a change.
function readStamp(snap) {
  if (!snap.exists()) return null;
  const rev = snap.get("rev");
  if (rev) return `rev:${rev}`;
  const ts = snap.get("updated_at");
  return `t:${typeof ts?.toDate === "function" ? ts.toDate().toISOString() : ts || ""}`;
}

/** Current cloud snapshot: { data, stamp }. data is null if none exists. */
export async function loadFromCloud(rowId = ROW_ID) {
  const snap = await getDoc(doc(db, COLLECTION, rowId));
  return { data: snap.exists() ? snap.get("data") || null : null, stamp: readStamp(snap) };
}

/** The cloud copy's current change token. */
export async function getCloudStamp(rowId = ROW_ID) {
  return readStamp(await getDoc(doc(db, COLLECTION, rowId)));
}

/** Save a full snapshot to the cloud. Returns the new change token. */
export async function saveToCloud(dbSnapshot, rowId = ROW_ID) {
  const rev = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  // No merge: a merge would keep map keys the app deleted (e.g. un-ticked days).
  await setDoc(doc(db, COLLECTION, rowId), { data: dbSnapshot, updated_at: serverTimestamp(), rev });
  return `rev:${rev}`;
}

/**
 * Local edits were made while the cloud copy also changed (another device, or
 * Claude). Take the cloud copy, but keep every locally-held workout: a workout
 * logged offline must never be lost. Local wins where both have the same id.
 * Other local edits (programs, exercises) give way to the cloud's version.
 */
export function mergeLocalIntoCloud(local, cloud) {
  const byId = new Map();
  for (const w of cloud?.log || []) byId.set(w.id, w);
  for (const w of local?.log || []) if (w?.id) byId.set(w.id, w);
  return { ...cloud, log: [...byId.values()] };
}
