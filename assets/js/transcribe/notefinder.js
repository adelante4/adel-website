// Notes from a recording: cuts the sound into the pieces the note model takes, joins what it gives (for each of 88 keys, 86 times a second:
// how likely the key sounds, and how likely a note starts there), makes notes of that, and picks the solo out of them. Pure code.
// The model is Basic Pitch (Spotify, Apache-2.0). Making the notes follows its note_creation.py; picking the solo is this page's own.

export const RATE = 22050; // the model hears at this rate, one channel
export const KEYS = 88, LOWEST = 21; // the keys of a piano, from A0
export const PIECE = 2 * RATE - 256; // the samples that go into the model at a time
const HOP = 256; // one row of the answer for every 256 samples
const EDGE = 15; // rows left out at each end of a piece, where the model sees too little
const STEP = PIECE - 2 * EDGE * HOP, KEPT = 172 - 2 * EDGE;

/** How many pieces a recording of n samples makes, and how many rows its answer has. */
export const piecesOf = (n) => Math.ceil((n + EDGE * HOP) / STEP);
export const rowsOf = (n) => Math.floor((n * Math.floor(RATE / HOP)) / RATE);
/** Piece i of the recording: PIECE samples, with silence before the start and after the end. */
export function piece(x, i) {
  const out = new Float32Array(PIECE), from = i * STEP - EDGE * HOP;
  const a = Math.max(0, from), b = Math.min(x.length, from + PIECE);
  if (b > a) out.set(x.subarray(a, b), a - from);
  return out;
}
/** The rows of piece i that count, put in their place in the whole answer. `given` holds 172 rows of 88. */
export function keep(whole, given, i) {
  const at = i * KEPT * KEYS, n = Math.min(KEPT * KEYS, whole.length - at);
  if (n > 0) whole.set(given.subarray(EDGE * KEYS, EDGE * KEYS + n), at);
}
/** When row r is, in seconds. The pieces overlap by a little less than whole rows, so each one starts a few ms early. */
export const rowTime = (r) => (Math.floor(r / KEPT) * STEP + (r % KEPT) * HOP) / RATE;

/** One channel of a recording for the model: the side or the mix that the player hears (see MIXES in engine.js), at 22050 Hz. */
export function heard(channels, rate, mode = "stereo") {
  const [l, r = l] = channels, w = { left: [1, 0], right: [0, 1], side: [0.5, -0.5] }[mode] ?? [0.5, 0.5];
  const n = Math.floor((l.length * RATE) / rate), out = new Float32Array(n), step = rate / RATE;
  // A mean over each step keeps what is above 11 kHz from folding down; the model does not look that high anyway.
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * step), b = Math.max(a + 1, Math.min(l.length, Math.floor((i + 1) * step)));
    let s = 0;
    for (let k = a; k < b; k++) s += w[0] * l[k] + w[1] * r[k];
    out[i] = s / (b - a);
  }
  return out;
}

/**
 * The notes in an answer of `rows` rows. `sounds` and `starts` are rows of 88 numbers from 0 to 1.
 * A note begins where `starts` has a peak of `onset` or more, and lasts while `sounds` stays at `frame` or more, with gaps of up to `gap` rows.
 * What still sounds after that, with no clear start, becomes notes too. Gives { t, len, midi, amp } by time.
 */
export function notesIn(sounds, starts, rows, { onset = 0.6, frame = 0.3, least = 5, gap = 11, lo = LOWEST, hi = LOWEST + KEYS - 1 } = {}) {
  const at = (r, k) => r * KEYS + k, k0 = Math.max(0, lo - LOWEST), k1 = Math.min(KEYS - 1, hi - LOWEST);
  // A start is also where a key gets louder fast, as much as the clearest starts of the model.
  const begin = new Float32Array(rows * KEYS);
  let topStart = 0, topRise = 0;
  for (let r = 0; r < rows; r++)
    for (let k = k0; k <= k1; k++) {
      topStart = Math.max(topStart, starts[at(r, k)]);
      if (r < 2) continue;
      const v = Math.max(0, Math.min(sounds[at(r, k)] - sounds[at(r - 1, k)], sounds[at(r, k)] - sounds[at(r - 2, k)]));
      begin[at(r, k)] = v; topRise = Math.max(topRise, v);
    }
  for (let r = 0; r < rows; r++) for (let k = k0; k <= k1; k++) begin[at(r, k)] = Math.max(starts[at(r, k)], topRise ? (topStart * begin[at(r, k)]) / topRise : 0);

  const left = Float32Array.from(sounds), out = [];
  for (let r = 0; r < rows; r++) for (let k = 0; k < KEYS; k++) if (k < k0 || k > k1) left[at(r, k)] = 0;
  const clear = (r, k) => { left[at(r, k)] = 0; if (k < KEYS - 1) left[at(r, k + 1)] = 0; if (k > 0) left[at(r, k - 1)] = 0; };
  const add = (a, b, k) => {
    if (b - a <= least) return;
    let amp = 0;
    for (let r = a; r < b; r++) amp += sounds[at(r, k)];
    out.push({ t: rowTime(a), len: rowTime(b) - rowTime(a), midi: k + LOWEST, amp: amp / (b - a) });
  };
  // From the last start back to the first: a note takes what sounds after its start, and an earlier note on the same key stops there.
  for (let r = rows - 2; r >= 1; r--)
    for (let k = k1; k >= k0; k--) {
      const v = begin[at(r, k)];
      if (v < onset || v <= begin[at(r - 1, k)] || v <= begin[at(r + 1, k)]) continue;
      let i = r + 1, quiet = 0;
      while (i < rows - 1 && quiet < gap) { quiet = left[at(i, k)] < frame ? quiet + 1 : 0; i++; }
      i -= quiet;
      if (i - r <= least) continue;
      for (let q = r; q < i; q++) clear(q, k);
      add(r, i, k);
    }
  // What is left: the loudest spot first, and from there forward and back while it sounds.
  const rest = [];
  for (let i = 0; i < left.length; i++) if (left[i] > frame) rest.push(i);
  rest.sort((a, b) => left[b] - left[a] || a - b);
  for (const spot of rest) {
    if (left[spot] <= frame) continue;
    const mid = Math.floor(spot / KEYS), k = spot % KEYS;
    left[spot] = 0;
    let i = mid + 1, quiet = 0;
    while (i < rows - 1 && quiet < gap) { quiet = left[at(i, k)] < frame ? quiet + 1 : 0; clear(i, k); i++; }
    const end = i - 1 - quiet;
    i = mid - 1; quiet = 0;
    while (i > 0 && quiet < gap) { quiet = left[at(i, k)] < frame ? quiet + 1 : 0; clear(i, k); i--; }
    add(i + 1 + quiet, end, k);
  }
  return out.sort((a, b) => a.t - b.t || a.midi - b.midi);
}

// Overtones that the model can take for notes of their own: the octave, the twelfth, two octaves and the third above them.
const OVER = new Set([12, 19, 24, 28]);
/**
 * The solo among the notes of a whole band: one note at a time, from `lo` to `hi`.
 * A note is worth more the surer the model is of it. It is worth less when it starts together with others in the range (a chord of the
 * piano), and nothing when it sits on an overtone of a surer note below. The line is the row of notes worth the most together, where a
 * leap of more than an octave inside a phrase costs a little. Gives { t, len, midi, vel } by time; a note ends where the next one starts.
 */
export function soloLine(found, { lo = 40, hi = 96, least = 0.4, chord = 0.1, leap = 0.04, apart = 0.06 } = {}) {
  const all = [...found].sort((a, b) => a.t - b.t);
  const worth = all.map((n, i) => {
    if (n.midi < lo || n.midi > hi) return -1;
    let w = n.amp - least, a = i, b = i;
    while (a > 0 && n.t - all[a - 1].t < 0.04) a--;
    while (b < all.length - 1 && all[b + 1].t - n.t < 0.04) b++;
    for (let k = a; k <= b; k++) {
      const o = all[k];
      if (k === i || o.midi < lo || o.midi > hi) continue; // the bass under a note is no chord with it
      if (OVER.has(n.midi - o.midi) && o.amp >= n.amp) return -1;
      if (o.amp > n.amp - 0.08 && !OVER.has(o.midi - n.midi)) w -= chord;
    }
    return w;
  });
  const ok = all.map((_, i) => i).filter((i) => worth[i] > 0), n = ok.length;
  const best = new Float64Array(n), before = new Int32Array(n).fill(-1);
  let top = -1;
  for (let x = 0; x < n; x++) {
    const i = ok[x], me = all[i];
    best[x] = worth[i];
    for (let y = x - 1; y >= 0 && x - y < 60; y--) {
      const o = all[ok[y]], wait = me.t - o.t;
      if (wait < apart) continue;
      const far = Math.abs(me.midi - o.midi), cost = wait < 1 && far > 12 ? leap * (far - 12) : 0;
      if (best[y] + worth[i] - cost > best[x]) { best[x] = best[y] + worth[i] - cost; before[x] = y; }
    }
    if (top < 0 || best[x] > best[top]) top = x;
  }
  const line = [];
  for (let x = top; x >= 0; x = before[x]) line.push(all[ok[x]]);
  line.reverse();
  return line.map((m, i) => ({ t: m.t, len: Math.max(0.03, Math.min(m.len, i < line.length - 1 ? line[i + 1].t - m.t : m.len)), midi: m.midi, vel: Math.round(Math.max(40, Math.min(120, 40 + 110 * (m.amp - 0.3)))) }));
}

// ---- the draft that the player corrects ----
/** What the solo is played on: the lowest and highest note the page looks for, as they sound. */
export const PLAYED_ON = [
  { id: "any", name: "Any instrument", lo: 40, hi: 96 },
  { id: "guitar", name: "Guitar", lo: 40, hi: 88 },
  { id: "tenor", name: "Tenor sax", lo: 44, hi: 80 },
  { id: "alto", name: "Alto sax", lo: 49, hi: 85 },
  { id: "trumpet", name: "Trumpet", lo: 52, hi: 84 },
  { id: "trombone", name: "Trombone", lo: 40, hi: 74 },
  { id: "piano", name: "Piano, right hand", lo: 48, hi: 100 },
];
export const playedOn = (id) => PLAYED_ON.find((p) => p.id === id) ?? PLAYED_ON[0];

/** The solo that the page hears in an answer of the model, from time `from` on, on the instrument `on`. */
export const soloIn = ({ sounds, starts, rows }, on = "any", from = 0) =>
  soloLine(notesIn(sounds, starts, rows), playedOn(on)).map((n) => ({ ...n, t: n.t + from }));

/** The key that the model is surest of in the tenth of a second after time t, for the instrument `on`: { midi, sure }. */
export function keyAt({ sounds, rows }, t, on = "any") {
  const { lo, hi } = playedOn(on);
  let r0 = 0;
  while (r0 < rows - 1 && rowTime(r0) < t) r0++;
  const r1 = Math.min(rows, r0 + 9);
  let best = { midi: null, sure: 0 };
  for (let k = Math.max(0, lo - LOWEST); k <= Math.min(KEYS - 1, hi - LOWEST); k++) {
    let v = 0;
    for (let r = r0; r < r1; r++) v += sounds[r * KEYS + k];
    v /= Math.max(1, r1 - r0);
    if (v > best.sure) best = { midi: k + LOWEST, sure: v };
  }
  return best;
}

/** A draft with what was found from a to b in the place of what was there. */
export const putFound = (notes, found, a, b) => [...(notes ?? []).filter((n) => n.t < a || n.t >= b), ...found.filter((n) => n.t >= a && n.t < b)].sort((x, y) => x.t - y.t);

const renumber = (locks, f) => Object.fromEntries(Object.entries(locks).flatMap(([i, s]) => { const k = f(Number(i)); return k == null ? [] : [[k, s]]; }));
/** Note i of a draft at another pitch (`midi`), or taken out (null). Gives { notes, locks }: the strings that the player chose stay with their notes. */
export function fixNote(notes, locks, i, midi) {
  if (!notes[i]) return { notes, locks };
  if (midi == null) return { notes: notes.filter((_, k) => k !== i), locks: renumber(locks, (k) => (k === i ? null : k > i ? k - 1 : k)) };
  const to = Math.max(LOWEST, Math.min(LOWEST + KEYS - 1, Math.round(midi)));
  return { notes: notes.map((n, k) => (k === i ? { ...n, midi: to } : n)), locks: renumber(locks, (k) => (k === i ? null : k)) };
}
/** A new note at time t. It lasts to the next note, half a second at most, and the note before it stops there. Gives { notes, locks, i }. */
export function addNote(notes, locks, t, midi) {
  const i = notes.findIndex((n) => n.t > t), at = i < 0 ? notes.length : i, next = notes[at];
  const made = { t, len: Math.max(0.05, Math.min(0.5, next ? next.t - t : 0.5)), midi: Math.max(LOWEST, Math.min(LOWEST + KEYS - 1, Math.round(midi))), vel: 90 };
  const out = notes.map((n, k) => (k === at - 1 && n.t + n.len > t ? { ...n, len: Math.max(0.03, t - n.t) } : n));
  out.splice(at, 0, made);
  return { notes: out, locks: renumber(locks, (k) => (k >= at ? k + 1 : k)), i: at };
}
