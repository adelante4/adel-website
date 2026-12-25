// Reads a part of a take a second time, with the ear for recorded lines (line.js). Browser only.
//
// The live ear must answer at once and must place each start exactly, so it leaves notes out when the band hits at the
// same moment. The second reading has the whole phrase, and it finds most of them. It works in the background, because
// the page must hand out the band's next notes in time.
import { readLine } from "./line.js?v=20261225n";

export function createReread() {
  let worker;
  let last = 0;
  const waiting = new Map();
  function open() {
    if (worker !== undefined) return worker;
    try {
      worker = new Worker(new URL("./reread-worker.js?v=20261225n", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }) => {
        waiting.get(data.id)?.(data.line);
        waiting.delete(data.id);
      };
      worker.onerror = () => {
        worker = null; // this browser cannot: the phrase is read when the band stops
        waiting.clear();
      };
    } catch {
      worker = null;
    }
    return worker;
  }
  const onBeats = (piece, line) => line.map((n) => ({ beat: piece.beatAt(n.at), midi: n.midi }));
  return {
    /** Reads it now. Only when the band is stopped. */
    now: (piece) => onBeats(piece, readLine(piece.samples, piece.rate)),
    /** Reads it in the background, and gives the line to `then`. */
    later(piece, then) {
      if (!open()) return;
      const id = ++last;
      waiting.set(id, (line) => then(onBeats(piece, line)));
      worker.postMessage({ id, samples: piece.samples, rate: piece.rate });
    },
  };
}
