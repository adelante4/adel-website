// Runs the note model on a recording, in a worker: sound in, and for every 12 ms how likely each key sounds and starts. Needs a browser.
// The model and TensorFlow.js (about 2 MB together) load with the first recording that is listened to.
import { PIECE, KEYS, piece, keep, piecesOf, rowsOf } from "./notefinder.js?v=20261225y";

let worker = null, next = 0;
const waiting = new Map();
function ask(message, transfer = []) {
  if (!worker) {
    worker = new Worker(new URL("./notemodel-worker.js?v=20261225y", import.meta.url));
    worker.onmessage = ({ data }) => { const w = waiting.get(data.id); waiting.delete(data.id); if (w) data.error ? w.no(new Error(data.error)) : w.yes(data); };
    worker.onerror = () => { for (const w of waiting.values()) w.no(new Error("The note finder stopped.")); waiting.clear(); worker = null; };
  }
  return new Promise((yes, no) => { const id = ++next; waiting.set(id, { yes, no }); worker.postMessage({ id, ...message }, transfer); });
}

/** Loads the model. Gives nothing; it throws when the browser cannot run it. */
export const ready = () => ask({});

/**
 * Listens to `x` (one channel at 22050 Hz, see heard() in notefinder.js). `on(part)` hears how far it is, from 0 to 1, and may give false to stop.
 * Gives { sounds, starts, rows } for notesIn(), or null when it was stopped.
 */
export async function listen(x, on = () => true) {
  const n = piecesOf(x.length), rows = rowsOf(x.length);
  const sounds = new Float32Array(rows * KEYS), starts = new Float32Array(rows * KEYS);
  for (let i = 0; i < n; i++) {
    if (on(i / n) === false) return null;
    const p = piece(x, i), got = await ask({ piece: p }, [p.buffer]);
    if (got.sounds.length % KEYS || got.sounds.length < KEYS * 30) throw new Error("The note model gave an answer of the wrong size.");
    keep(sounds, got.sounds, i); keep(starts, got.starts, i);
  }
  on(1);
  return { sounds, starts, rows, piece: PIECE };
}
