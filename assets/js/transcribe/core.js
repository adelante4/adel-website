// Pure logic for the transcribe page: loop points, saved loops, marks, bars, speed steps, the speed trainer, the timeline view, time text and YouTube ids.

// Seconds as m:ss.cc.
export function fmt(t) {
  t = Math.max(0, t || 0);
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? "0" : ""}${s.toFixed(2)}`;
}

// The video id in a YouTube link, or null.
export function youtubeId(text) {
  const s = String(text || "").trim();
  const m = s.match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})(?![\w-])/);
  if (m) return m[1];
  return /^[\w-]{11}$/.test(s) ? s : null;
}

// Moves one loop point to t. The points swap when they cross, so a is always the earlier one.
export function setPoint(loop, which, t, dur) {
  const next = { ...loop, [which]: Math.max(0, Math.min(dur, t)) };
  if (next.b < next.a) [next.a, next.b] = [next.b, next.a];
  return next;
}

// Sets a loop point from the playhead, the way the A and B keys do. A start at or past the end begins a new loop,
// which has no length until B is set. An end before the start becomes the start.
export function markPoint(loop, which, t, dur) {
  t = Math.max(0, Math.min(dur, t));
  if (which === "a" && t >= loop.b) return { ...loop, a: t, b: t };
  return setPoint(loop, which, t, dur);
}

// A bar line added at t, unless one is already within a quarter of a second (a double tap).
export function addBar(bars, t) {
  return bars.some((b) => Math.abs(b - t) < 0.25) ? bars : [...bars, t].sort((x, y) => x - y);
}

export const hasLoop = (loop) => loop.b > loop.a;

// Where to jump when playback at time t has reached the end of the loop, or null to keep playing.
export function loopJump(t, loop) {
  return loop.on && hasLoop(loop) && t >= loop.b ? loop.a : null;
}

// Where Play starts from: the loop start when the playhead is outside the loop, else where it is.
export function playFrom(t, loop) {
  return loop.on && hasLoop(loop) && (t >= loop.b || t < loop.a - 0.01) ? loop.a : t;
}

// The nearest speed the player allows. A file plays at any speed in 5% steps; YouTube gives a fixed list.
export function snapRate(r, rates) {
  if (rates && rates.length) return rates.reduce((p, c) => (Math.abs(c - r) < Math.abs(p - r) ? c : p));
  return Math.max(0.25, Math.min(1.5, Math.round(r * 20) / 20));
}

// One step slower (dir -1) or faster (dir 1).
export function stepRate(r, dir, rates) {
  if (rates && rates.length) {
    const sorted = [...rates].sort((x, y) => x - y);
    const i = sorted.indexOf(snapRate(r, sorted));
    return sorted[Math.max(0, Math.min(sorted.length - 1, i + dir))];
  }
  return snapRate(r + dir * 0.05);
}

export const sortMarks = (marks) => [...marks].sort((x, y) => x.t - y.t);

// The next mark after t (dir 1) or the one before it (dir -1). Going back within 0.6 s of a mark skips to the one before.
export function neighbour(marks, t, dir) {
  const m = sortMarks(marks);
  return (dir > 0 ? m.find((k) => k.t > t + 0.05) : m.filter((k) => k.t < t - 0.6).pop()) || null;
}

// The loop that covers one mark: from it to the next mark, or to the end.
export function markLoop(marks, id, dur) {
  const m = sortMarks(marks);
  const i = m.findIndex((k) => k.id === id);
  if (i < 0) return null;
  return { a: m[i].t, b: m[i + 1] ? m[i + 1].t : dur, on: true };
}

// ---- saved loops: { id, a, b, label }, kept in the order they come in the recording ----
export const sortLoops = (loops) => [...loops].sort((x, y) => x.a - y.a || x.b - y.b);

// The saved loop with the same start and end as this one (to 5 ms), or null.
export const sameLoop = (loops, loop) => loops.find((k) => Math.abs(k.a - loop.a) < 0.005 && Math.abs(k.b - loop.b) < 0.005) || null;

// The loops with this one saved too. The first free "Loop N" is its name.
export function saveLoop(loops, loop) {
  if (!hasLoop(loop) || sameLoop(loops, loop)) return loops;
  let n = 1;
  while (loops.some((k) => k.label === `Loop ${n}`)) n++;
  return sortLoops([...loops, { id: 1 + loops.reduce((m, k) => Math.max(m, k.id), 0), a: loop.a, b: loop.b, label: `Loop ${n}` }]);
}

// The saved loop you are on: the one that matches, else the one you opened last while the loop still overlaps it.
export function onLoop(loops, id, loop) {
  const k = loops.find((q) => q.id === id);
  return sameLoop(loops, loop) || (k && hasLoop(loop) && loop.a < k.b && loop.b > k.a ? k : null);
}

// The next saved loop (dir 1) or the one before (dir -1), round from the last to the first.
// When you are not on a saved loop, it is the nearest one after or before the start of the loop.
export function stepLoop(loops, id, loop, dir) {
  const all = sortLoops(loops), here = onLoop(all, id, loop);
  if (!all.length) return null;
  if (here) return all[(all.indexOf(here) + dir + all.length) % all.length];
  return dir > 0 ? all.find((k) => k.a > loop.a) || all[0] : all.filter((k) => k.a < loop.a).pop() || all[all.length - 1];
}

// A row for each saved loop, so that loops that overlap do not cover each other: the first of `rows` rows that is free.
export function loopRows(loops, rows = 3) {
  const ends = Array(rows).fill(-Infinity);
  return sortLoops(loops).map((k) => {
    let row = ends.findIndex((e) => e <= k.a + 0.001);
    if (row < 0) row = ends.indexOf(Math.min(...ends));
    ends[row] = Math.max(ends[row], k.b);
    return { ...k, row };
  });
}

// The loop with a quarter of its length on each side: what "zoom to loop" shows.
export function loopView(loop, dur) {
  if (!hasLoop(loop)) return [0, dur || 1];
  const pad = (loop.b - loop.a) * 0.25;
  return [Math.max(0, loop.a - pad), Math.min(dur, loop.b + pad)];
}

// Keeps a view inside the recording and at least 50 ms wide.
export function clampView([v0, v1], dur) {
  const d = dur || 1;
  const w = Math.max(Math.min(0.05, d), Math.min(d, v1 - v0));
  const s = Math.max(0, Math.min(d - w, v0));
  return [s, s + w];
}

// Zooms a view by factor f (below 1 zooms in) and keeps time t under the same pixel.
export function zoomAt([v0, v1], t, f, dur) {
  const k = (t - v0) / (v1 - v0);
  const w = (v1 - v0) * f;
  return clampView([t - k * w, t - k * w + w], dur);
}

// While playing, turns the page when the playhead leaves the view. Returns the same view when nothing moves.
export function followView(view, t, dur) {
  const [v0, v1] = view;
  if (t >= v0 && t <= v1) return view;
  const w = v1 - v0;
  return clampView([t - w * 0.1, t + w * 0.9], dur);
}

// Half or double the loop (f 0.5 or 2). The start stays.
export function scaleLoop(loop, f, dur) {
  if (!hasLoop(loop)) return loop;
  return { ...loop, b: Math.min(dur, loop.a + Math.max(0.05, (loop.b - loop.a) * f)) };
}

// Moves the loop one loop-length on (dir 1) or back (dir -1): the next phrase.
export function shiftLoop(loop, dir, dur) {
  if (!hasLoop(loop)) return loop;
  const len = loop.b - loop.a;
  const a = Math.max(0, Math.min(dur - len, loop.a + dir * len));
  return { ...loop, a, b: a + len };
}

// t moved to the nearest of the points when one is within tol seconds.
export function snapTime(t, points, tol) {
  let best = t, d = tol;
  for (const p of points) if (Math.abs(p - t) <= d) { d = Math.abs(p - t); best = p; }
  return best;
}

// True when the loop has started again between two looks at the time. A small step back is not a repeat.
export const cameRound = (last, t, loop) => last - t > (loop.b - loop.a) / 2;

// The speed trainer: after every `every` repeats the speed goes up one step, until the target.
export function trainerRate(rate, reps, tr) {
  if (!tr || !tr.on || reps <= 0 || reps % tr.every !== 0 || rate >= tr.target) return rate;
  return Math.min(tr.target, Math.round((rate + tr.step) * 100) / 100);
}

// Tempo from tapped bar lines: the median bar length, as beats a minute. Null with fewer than two bars.
export function tempoOf(bars, beats = 4) {
  const b = [...bars].sort((x, y) => x - y);
  const gaps = b.slice(1).map((x, i) => x - b[i]).filter((g) => g > 0.2).sort((x, y) => x - y);
  if (!gaps.length) return null;
  return (60 * beats) / gaps[gaps.length >> 1];
}

// A pitch shift as text: "+2", "-1 +15c", "0".
export function pitchText(semis, cents) {
  const s = semis > 0 ? `+${semis}` : `${semis}`;
  return cents ? `${s} ${cents > 0 ? "+" : ""}${cents}c` : s;
}

// The marks as plain text, one per line, notes indented under each.
export function notesText(marks) {
  return sortMarks(marks)
    .map((k) => `${fmt(k.t)}  ${k.label}${k.note ? "\n    " + k.note.replace(/\n/g, "\n    ") : ""}`)
    .join("\n");
}

// A new session: loop, speed, pitch, what you hear, practice aids.
export const DEFAULTS = Object.freeze({
  a: 0, b: 0, on: true, rate: 1, semis: 0, cents: 0, gap: 0, snap: false, hint: false,
  mode: "stereo", lo: 20, hi: 20000, vol: 1, beats: 4,
  trainer: Object.freeze({ on: false, every: 4, step: 0.05, target: 1 }),
  track: null, cam: "both", hands: null, // for a solo that is notes: the track of the file, the camera, and if the hands show
  band: Object.freeze({ on: true, feel: null, solo: 1, chords: 0.6, bass: 0.6, groove: 0.6 }), // the band under it: its style (null: the page chooses) and the levels
});

// A saved session read back, with anything missing or broken replaced by the defaults.
export function restore(saved, defaults = {}) {
  const s = { ...DEFAULTS, trainer: { ...DEFAULTS.trainer }, marks: [], bars: [], loops: [], ...defaults, ...(saved && typeof saved === "object" ? saved : {}) };
  if (!Array.isArray(s.marks)) s.marks = [];
  s.marks = s.marks.filter((k) => k && Number.isFinite(k.t)).map((k, i) => ({ id: k.id ?? i + 1, t: k.t, label: String(k.label ?? ""), note: String(k.note ?? "") }));
  s.bars = (Array.isArray(s.bars) ? s.bars : []).filter(Number.isFinite).sort((x, y) => x - y);
  s.loops = sortLoops((Array.isArray(s.loops) ? s.loops : []).filter((k) => k && Number.isFinite(k.a) && Number.isFinite(k.b) && k.b > k.a))
    .map((k, i) => ({ id: i + 1, a: k.a, b: k.b, label: String(k.label ?? "") }));
  s.trainer = { ...DEFAULTS.trainer, ...(s.trainer && typeof s.trainer === "object" ? s.trainer : {}) };
  s.band = { ...DEFAULTS.band, ...(s.band && typeof s.band === "object" ? s.band : {}) };
  s.band.on = s.band.on !== false;
  for (const f of ["solo", "chords", "bass", "groove"]) s.band[f] = Number.isFinite(s.band[f]) ? Math.max(0, Math.min(1, s.band[f])) : DEFAULTS.band[f];
  // The notes that the player moved to another string: { note number: string }.
  s.locks = Object.fromEntries(Object.entries(s.locks && typeof s.locks === "object" ? s.locks : {}).filter(([i, k]) => /^\d+$/.test(i) && Number.isInteger(k) && k >= 0 && k < 6));
  for (const f of ["a", "b", "rate", "semis", "cents", "gap", "lo", "hi", "vol", "beats"]) if (!Number.isFinite(s[f])) s[f] = DEFAULTS[f];
  return s;
}

const isBlack = (midi) => [1, 3, 6, 8, 10].includes(midi % 12);
/** The keys of a piano from C2 to C7 in a box, in one row or in two (C5 starts the second one). Black keys come after the white ones, on top. */
export function pianoKeys(width, height, rows = 1) {
  const parts = rows === 2 ? [[36, 71], [72, 96]] : [[36, 96]];
  const h = height / parts.length;
  return parts.flatMap(([from, to], row) => {
    const all = Array.from({ length: to - from + 1 }, (_, i) => from + i);
    const whites = all.filter((m) => !isBlack(m));
    const w = width / whites.length, y = row * h;
    return [
      ...whites.map((m, i) => ({ m, x: i * w, y, w, h, black: false })),
      ...all.filter(isBlack).map((m) => ({ m, x: (whites.indexOf(m - 1) + 1) * w - w * 0.3, y, w: w * 0.6, h: h * 0.6, black: true })),
    ];
  });
}
