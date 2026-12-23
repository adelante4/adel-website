// Where to play a line on the guitar: one string and fret for each note, with little hand movement. Pure code.

/** Open strings as note numbers, low E first. */
export const STRINGS = [40, 45, 50, 55, 59, 64];
export const FRETS = 19;

/** Every place on the neck that sounds a note. */
export const spotsOf = (midi) => STRINGS.map((open, string) => ({ string, fret: midi - open })).filter((s) => s.fret >= 0 && s.fret <= FRETS);

/** A line that goes below the low E or above the last fret moves by an octave, if it then fits. */
export function onGuitar(notes) {
  const midis = notes.map((n) => n.midi);
  const lo = Math.min(...midis);
  const hi = Math.max(...midis);
  const top = STRINGS[5] + FRETS;
  const by = lo < STRINGS[0] && hi + 12 <= top ? 12 : hi > top && lo - 12 >= STRINGS[0] ? -12 : 0;
  return by ? notes.map((n) => ({ ...n, midi: n.midi + by, string: undefined })) : notes;
}

/**
 * The easiest places for a line. The hand covers four frets, a stretch reaches one more, and a move of the hand
 * costs the most. A note with its own `string` stays on that string.
 * @returns {({string:number, fret:number}|null)[]}  null for a note that is not on the neck
 */
export function tab(notes) {
  const states = notes.map((n) => {
    const all = spotsOf(n.midi);
    const own = all.filter((s) => s.string === n.string);
    const out = [];
    for (const s of own.length ? own : all) {
      for (let hand = 1; hand <= 16; hand++) {
        const d = s.fret - hand;
        const reach = s.fret === 0 ? hand < 6 : d >= -1 && d <= 4;
        if (!reach) continue;
        const cost = (s.fret === 0 ? 0.9 : d < 0 || d > 3 ? 0.5 : 0) + Math.max(0, hand - 9) * 0.06;
        out.push({ ...s, hand, cost });
      }
    }
    return out;
  });
  let before = [];
  for (const row of states) {
    if (!row.length) continue;
    before = row.map((s) => {
      let best = Infinity;
      let path = [];
      for (const b of before) {
        const move = Math.abs(b.s.hand - s.hand);
        const c = b.cost + (move ? 0.7 + move * 0.35 : 0) + Math.abs(b.s.string - s.string) * 0.12;
        if (c < best) {
          best = c;
          path = b.path;
        }
      }
      return { s, cost: (before.length ? best : 0) + s.cost, path: [...path, s] };
    });
  }
  if (!before.length) return notes.map(() => null);
  const path = [...before.reduce((p, q) => (q.cost < p.cost ? q : p)).path];
  return states.map((row) => {
    if (!row.length) return null;
    const { string, fret } = path.shift();
    return { string, fret };
  });
}
