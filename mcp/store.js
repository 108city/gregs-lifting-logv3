// mcp/store.js
//
// Data access for the MCP tools and scripts. One interface:
//   read()       → a private copy of the lifting-log `data` object
//   mutate(fn)   → fn(data) edits the copy in place and returns a result;
//                  the edited copy is written back atomically.
//
// Server access uses a Firebase service account (FIREBASE_SERVICE_ACCOUNT, the
// key file's JSON), which is not subject to the Firestore rules that restrict
// the browser to the signed-in owner. Until that variable is set it falls back
// to the unauthenticated web SDK, which only works while the rules are open.
//
// Writes run in a transaction, replace `data` wholesale (a merge would keep
// map keys we deleted), and set a fresh `rev` so an open app sees the change.

const COLLECTION = "lifting_logs";
const DOC_ID = "gregs-device";
const PROJECT_ID = "lifting-log-50bb9";

const newRev = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const changed = (a, b) => JSON.stringify(a) !== JSON.stringify(b);

async function createAdminStore(serviceAccountJson) {
  const { initializeApp, getApps, cert } = await import("firebase-admin/app");
  const { getFirestore, FieldValue } = await import("firebase-admin/firestore");
  const app =
    getApps().find((a) => a.name === "lifting-mcp") ||
    initializeApp({ credential: cert(JSON.parse(serviceAccountJson)), projectId: PROJECT_ID }, "lifting-mcp");
  const fs = getFirestore(app);
  const ref = fs.collection(COLLECTION).doc(DOC_ID);

  return {
    kind: "admin",
    async read() {
      const data = (await ref.get()).get("data");
      if (!data) throw new Error("lifting log data not found");
      return structuredClone(data);
    },
    async mutate(fn) {
      return fs.runTransaction(async (tx) => {
        const data = (await tx.get(ref)).get("data");
        if (!data) throw new Error("lifting log data not found");
        const draft = structuredClone(data);
        const result = await fn(draft); // may run more than once on contention — keep it pure
        if (changed(draft, data)) {
          tx.update(ref, { data: draft, updated_at: FieldValue.serverTimestamp(), rev: newRev() });
        }
        return result;
      });
    },
  };
}

async function createWebStore() {
  const { initializeApp, getApps } = await import("firebase/app");
  const { getFirestore, doc, getDoc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  const app =
    getApps()[0] ||
    initializeApp({
      apiKey: "AIzaSyAvocHpUYtuHEXBkY_vzHbTNTfaGr445mw",
      projectId: PROJECT_ID,
      appId: "1:959354202811:web:b95188ff2da489000f979e",
    });
  const fs = getFirestore(app);
  const ref = doc(fs, COLLECTION, DOC_ID);

  return {
    kind: "web",
    async read() {
      const data = (await getDoc(ref)).get("data");
      if (!data) throw new Error("lifting log data not found");
      return structuredClone(data);
    },
    async mutate(fn) {
      return runTransaction(fs, async (tx) => {
        const data = (await tx.get(ref)).get("data");
        if (!data) throw new Error("lifting log data not found");
        const draft = structuredClone(data);
        const result = await fn(draft);
        if (changed(draft, data)) {
          tx.update(ref, { data: draft, updated_at: serverTimestamp(), rev: newRev() });
        }
        return result;
      });
    },
  };
}

/** The live store. Resolved lazily so importing this file has no side effects. */
export function createFirestoreStore() {
  let ready;
  const get = () =>
    (ready ||= process.env.FIREBASE_SERVICE_ACCOUNT
      ? createAdminStore(process.env.FIREBASE_SERVICE_ACCOUNT)
      : createWebStore());
  return {
    read: async () => (await get()).read(),
    mutate: async (fn) => (await get()).mutate(fn),
    kind: async () => (await get()).kind,
  };
}

/** In-memory store for tests. */
export function createMemoryStore(initial) {
  let data = structuredClone(initial);
  return {
    async read() { return structuredClone(data); },
    async mutate(fn) {
      const draft = structuredClone(data);
      const result = await fn(draft);
      data = draft;
      return result;
    },
    peek() { return data; },
  };
}
