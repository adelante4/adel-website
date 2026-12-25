// Saved sessions for the transcribe page, in the browser's IndexedDB: the loop, marks, bars and notes in one store, the audio files in another.
// Nothing leaves the device.

const DB = "transcribe", KEEP = 12;
let db = null;
const open = () =>
  db ||
  (db = new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("sessions", { keyPath: "id" }); r.result.createObjectStore("files"); };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  }));
const run = async (store, mode, fn) => {
  const d = await open();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, mode), req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req && req.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
};

export const fileId = (file) => `f:${file.name}:${file.size}`;
export const get = (id) => run("sessions", "readonly", (s) => s.get(id)).catch(() => null);
export const getFile = (id) => run("files", "readonly", (s) => s.get(id)).catch(() => null);
export const put = (session) => run("sessions", "readwrite", (s) => s.put(session)).then(() => true, () => false);
// Keeps the audio with the session, so it opens again without picking the file. False when the browser has no room.
export const putFile = (id, blob) => run("files", "readwrite", (s) => s.put(blob, id)).then(() => true, () => false);
export async function remove(id) {
  await run("sessions", "readwrite", (s) => s.delete(id)).catch(() => {});
  await run("files", "readwrite", (s) => s.delete(id)).catch(() => {});
}

// Sessions, newest first. Sessions past the newest twelve are removed with their audio.
export async function list() {
  try {
    const all = (await run("sessions", "readonly", (s) => s.getAll())) || [];
    all.sort((x, y) => (y.opened || 0) - (x.opened || 0));
    for (const old of all.slice(KEEP)) remove(old.id);
    return all.slice(0, KEEP);
  } catch { return []; }
}

// ---- collections of solos: the zip files, and one list of what is in them ----
const LIST = "collections";
const plainList = (all) => all.map(({ id, name, items }) => ({ id, name, items }));
const writeList = (all) => run("files", "readwrite", (s) => s.put(plainList(all), LIST));
export const collections = async () => (await getFile(LIST)) ?? [];
export const putCollection = (id, zip, all) => run("files", "readwrite", (s) => s.put(zip, id)).then(() => writeList(all)).then(() => true, () => false);
export const removeCollection = (id, all) => writeList(all).then(() => run("files", "readwrite", (s) => s.delete(id))).catch(() => {});
