// Keeps what the app remembers on the device, and the recordings of solos. Browser only.
import { KEY, clean } from "./state.js?v=20270102b";

export function createStore() {
  let state;
  let failed = false;
  const read = () => {
    try {
      return clean(JSON.parse(localStorage.getItem(KEY)));
    } catch {
      return clean(null);
    }
  };
  state = read();
  const hearers = new Set();
  // Another tab may have practised too.
  addEventListener("storage", (e) => e.key === KEY && ((state = read()), hearers.forEach((f) => f())));
  return {
    get: () => state,
    set(next) {
      state = next;
      try {
        localStorage.setItem(KEY, JSON.stringify(state));
        failed = false;
      } catch {
        failed = true;
      }
    },
    get failed() {
      return failed;
    },
    onChange: (f) => hearers.add(f),
  };
}

const open = () =>
  new Promise((ok, no) => {
    const r = indexedDB.open("sitin", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("takes");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
const ask = async (mode, make) => {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction("takes", mode);
    const r = make(t.objectStore("takes"));
    t.oncomplete = () => (db.close(), ok(r.result));
    t.onerror = () => (db.close(), no(t.error));
  });
};
export const tapes = {
  put: (id, blob) => ask("readwrite", (s) => s.put(blob, id)),
  get: (id) => ask("readonly", (s) => s.get(id)),
  drop: (id) => ask("readwrite", (s) => s.delete(id)),
};
