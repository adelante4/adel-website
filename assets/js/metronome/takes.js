// Which recording of an instrument plays a note: the nearest pitch, the strength that fits how hard it is played, and another take each time. Pure code.

/**
 * `notes` are recordings, each with its exact pitch `midi` and, when the instrument has strengths, its `layer`. `from` gives the
 * force from which each layer plays, softest first. `turns` is a Map that the caller keeps; it remembers whose turn it is.
 */
export function pickTake(notes, midi, { from = null, force = 1, turns = new Map() } = {}) {
  let best = notes[0];
  for (const n of notes) if (Math.abs(n.midi - midi) < Math.abs(best.midi - midi)) best = n;
  if (!from) return best;
  const near = notes.filter((n) => Math.abs(n.midi - best.midi) < 0.6);
  const layer = Math.max(0, from.findLastIndex((f) => force >= f));
  const fits = near.filter((n) => n.layer === layer);
  const pool = fits.length ? fits : near;
  const key = `${Math.round(best.midi)}/${layer}`;
  const turn = turns.get(key) ?? 0;
  turns.set(key, turn + 1);
  return pool[turn % pool.length];
}
