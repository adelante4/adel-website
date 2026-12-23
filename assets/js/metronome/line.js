// Reads one recorded line of single notes: which notes, when, and how long. Pure code.
//
// The ear (ear.js) works live, with the band in the room. This one has the whole recording and no band, so it can
// look at each note from its start to its end, and it makes fewer errors with slurs, repeated notes and ringing
// strings. "Add a lick" uses it. The steps:
//   1. The level, and the level of the bright part of the sound, every 5 ms. A pick stroke is a jump in the bright part.
//   2. The pitch every 5 ms, and how far the guitar is from concert pitch.
//   3. Between two strokes there is one note, or more when the left hand sounds the next one alone.
const LOW = 70; // Hz
const HIGH = 1500;
const HOP = 0.005; // seconds
const db = (x) => 10 * Math.log10(x + 1e-10);

/** About 12000 samples a second is enough, and faster. The filter stops false low notes. */
function shrink(x, rate) {
  const k = Math.max(1, Math.round(rate / 12000));
  if (k === 1) return { x, rate };
  const half = 4 * k;
  const h = Array.from({ length: 2 * half + 1 }, (_, i) => {
    const t = (i - half) / k;
    const w = 0.5 + 0.5 * Math.cos((Math.PI * (i - half)) / (half + 1));
    return (t === 0 ? 1 : Math.sin(Math.PI * t * 0.9) / (Math.PI * t * 0.9)) * w;
  });
  const sum = h.reduce((a, b) => a + b, 0);
  const out = new Float32Array(Math.floor(x.length / k));
  for (let n = 0; n < out.length; n++) {
    let y = 0;
    for (let i = 0; i < h.length; i++) y += h[i] * (x[n * k + i - half] ?? 0);
    out[n] = y / sum;
  }
  return { x: out, rate: rate / k };
}

/** The pitch around one sample: {midi, clear}, midi with a fraction, clear from 0 to 1. Null in silence. */
export function pitchAt(x, rate, centre, win = 0.03) {
  const w = Math.round(win * rate);
  const hi = Math.ceil(rate / LOW);
  const lo = Math.floor(rate / HIGH);
  const a = Math.max(0, Math.round(centre - (w + hi) / 2));
  if (a + w + hi + 1 >= x.length) return null;
  const n = new Float32Array(hi + 2);
  let e0 = 0;
  let e1 = 0;
  for (let i = 0; i < w; i++) {
    e0 += x[a + i] ** 2;
    e1 += x[a + i + lo - 1] ** 2;
  }
  if (e0 < 1e-9) return null;
  for (let t = lo - 1; t <= hi + 1; t++) {
    let s = 0;
    for (let i = 0; i < w; i++) s += x[a + i] * x[a + i + t];
    n[t] = (2 * s) / (e0 + e1 + 1e-12);
    e1 += x[a + w + t] ** 2 - x[a + t] ** 2;
  }
  const peaks = [];
  let top = 0;
  for (let t = lo; t <= hi; t++) {
    if (!(n[t] > n[t - 1] && n[t] >= n[t + 1] && n[t] > 0.3)) continue;
    // The true top is between two samples. For high notes the difference is large.
    const d = n[t - 1] - 2 * n[t] + n[t + 1];
    const shift = d ? (0.5 * (n[t - 1] - n[t + 1])) / d : 0;
    const v = n[t] - 0.25 * (n[t - 1] - n[t + 1]) * shift;
    peaks.push({ at: t + shift, v });
    top = Math.max(top, v);
  }
  // The first peak that is almost the highest. A later peak is the same note one octave lower.
  const p = peaks.find((q) => q.v > top * 0.88);
  return p ? { midi: 69 + 12 * Math.log2(rate / p.at / 440), clear: Math.min(1, p.v) } : null;
}

/** The strength of one frequency in a short piece of sound. */
function strength(x, rate, a, n, f) {
  let re = 0;
  let im = 0;
  const w = (2 * Math.PI * f) / rate;
  for (let i = 0; i < n; i++) {
    const v = (x[a + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / n));
    re += v * Math.cos(w * i);
    im += v * Math.sin(w * i);
  }
  return (2 * Math.hypot(re, im)) / n;
}

/** Two strings that ring together look like one very low note. The part of the sound that is new shows the true note. */
function trueNote(x, rate, midi, off, stroke, from, len) {
  const n = Math.round(len * rate);
  const a = Math.round(from * rate);
  const b = Math.round(stroke * rate) - n;
  const f = 440 * 2 ** ((midi + off - 69) / 12);
  const parts = [];
  for (let h = 1; h <= 16 && f * h < rate * 0.42; h++) {
    const now = strength(x, rate, a, n, f * h);
    const before = b >= 0 ? strength(x, rate, b, n, f * h) : 0;
    parts.push(Math.max(0, now - before));
  }
  const all = parts.reduce((p, q) => p + q, 0);
  for (const k of [8, 6, 5, 4, 3, 2]) {
    const mine = parts.reduce((p, q, i) => p + ((i + 1) % k ? 0 : q), 0);
    if (parts.length >= k && mine > all * 0.88) return Math.round(midi + 12 * Math.log2(k));
  }
  return midi;
}

/** Level of each frame, and the level of the bright part. */
function levels(x, rate, hop, frames) {
  const level = new Float32Array(frames);
  const bright = new Float32Array(frames);
  const half = Math.round(rate * 0.005);
  for (let f = 0; f < frames; f++) {
    const c = Math.round(f * hop);
    let e = 0;
    let b = 0;
    for (let i = Math.max(2, c - half); i < Math.min(x.length, c + half); i++) {
      e += x[i] ** 2;
      b += (x[i] - 2 * x[i - 1] + x[i - 2]) ** 2;
    }
    level[f] = db(e / (2 * half));
    bright[f] = db(b / (2 * half));
  }
  return { level, bright };
}

/** Frames where a pick stroke starts a note. */
function strokesOf(bright, floor) {
  const frames = bright.length;
  const rise = new Float32Array(frames);
  for (let f = 6; f < frames - 1; f++) {
    let before = 0;
    for (let k = 3; k <= 6; k++) before += bright[f - k] / 4;
    if (bright[f] > floor) rise[f] = Math.max(bright[f], bright[f + 1]) - Math.max(before, floor - 6);
  }
  const strokes = [];
  for (let f = 6; f < frames - 1; f++) {
    if (rise[f] < 4) continue;
    let best = true;
    for (let k = -8; k <= 8; k++) {
      const other = rise[f + k] ?? 0;
      if (other > rise[f] || (k < 0 && other === rise[f])) best = false;
    }
    if (best) strokes.push(f);
  }
  return strokes;
}

/**
 * The notes of a recording.
 * @returns {{midi:number, at:number, dur:number, sure:boolean}[]}  `at` and `dur` in seconds; `sure` is false when the sound was not clear
 */
export function readLine(input, inputRate) {
  const { x, rate } = shrink(input, inputRate);
  const hop = HOP * rate;
  const frames = Math.floor(x.length / hop);
  if (frames < 20) return [];
  const { level, bright } = levels(x, rate, hop, frames);
  const rank = (v, q) => [...v].sort((a, b) => a - b)[Math.floor((v.length - 1) * q)];
  const loud = rank(level, 0.95);
  const loudB = rank(bright, 0.95);
  const floor = Math.max(loud - 38, Math.min(rank(level, 0.05) + 8, loud - 12));
  const floorB = Math.max(loudB - 40, Math.min(rank(bright, 0.05) + 8, loudB - 10));

  const pitch = [];
  const clear = [];
  for (let f = 0; f < frames; f++) {
    const p = level[f] > floor ? pitchAt(x, rate, f * hop) : null;
    pitch.push(p && p.clear > 0.75 ? p.midi : null);
    clear.push(p?.clear ?? 0);
  }
  // How far the guitar is from concert pitch, from -0.5 to 0.5 semitones.
  let sin = 0;
  let cos = 0;
  pitch.forEach((p, f) => {
    if (p === null || clear[f] <= 0.92) return;
    sin += Math.sin(2 * Math.PI * p);
    cos += Math.cos(2 * Math.PI * p);
  });
  const off = Math.atan2(sin, cos) / (2 * Math.PI);
  const semi = pitch.map((p) => (p === null ? null : Math.round(p - off)));

  const strokes = strokesOf(bright, floorB);
  const edges = [0, ...strokes, frames];
  const min = Math.round(0.04 / HOP);
  const out = [];
  for (let s = 0; s + 1 < edges.length; s++) {
    const a = edges[s];
    const b = edges[s + 1];
    // Runs of frames with the same pitch.
    const runs = [];
    for (let f = a; f < b; f++) {
      const m = semi[f];
      if (m === null) continue;
      const r = runs[runs.length - 1];
      if (r && r.m === m && f - r.last < 12) {
        r.n++;
        r.last = f;
      } else runs.push({ m, a: f, n: 1, last: f });
    }
    const good = runs.filter((r) => r.n >= min);
    const longest = Math.max(0, ...good.map((r) => r.n));
    let first = true;
    // The same note again has almost nothing new in its sound, so this check does not work for it.
    if (s > 0) {
      for (const r of good) {
        if (r.a - a >= 24 || r.m === out[out.length - 1]?.midi) continue;
        r.m = trueNote(x, rate, r.m, off, a * HOP, Math.max(a + 2, r.a - 2) * HOP, Math.min(0.09, (r.last - r.a + 4) * HOP));
      }
    }
    for (const r of good) {
      const prev = out[out.length - 1];
      // The start of a string can jump by an octave. The longer part is the note.
      if (good.some((q) => q !== r && Math.abs(q.m - r.m) % 12 === 0 && q.n > r.n * 1.5 && r.n < longest)) continue;
      const slurred = !first || s === 0;
      if (slurred && prev && prev.midi === r.m && r.a - Math.round(prev.at / HOP) - prev.frames < 12) {
        prev.frames = r.last - Math.round(prev.at / HOP);
        prev.dur = prev.frames * HOP;
        first = false;
        continue;
      }
      const c = clear.slice(r.a, r.last + 1).sort((p, q) => p - q)[Math.floor((r.last - r.a) / 2)];
      const at = first && s > 0 && r.a - a < 20 ? a : r.a;
      // Two strings one semitone apart, one that fades and one that starts, sound like a short note between them.
      const next = good[good.indexOf(r) + 1];
      const between = prev && next && r.m > Math.min(prev.midi, next.m) - 1 && r.m < Math.max(prev.midi, next.m) + 1;
      if (between && c < 0.95 && r.n < 16 && Math.abs(next.m - r.m) === 1) continue;
      out.push({ midi: r.m, at: at * HOP, dur: (r.last - at) * HOP, sure: c > 0.93 && r.n >= min * 1.5, frames: r.last - at });
      first = false;
    }
  }
  return out.map(({ midi, at, dur, sure }) => ({ midi, at, dur, sure }));
}

/** Seconds without a new note that end a lick, and the longest lick. */
const QUIET = 2.2;
const LONGEST = 40;

/** Follows the microphone while you play, so your hands stay on the guitar: it finds the start and the end of the lick. */
export function followLine() {
  const st = { phase: "wait", midi: null, count: 0, started: 0, level: -100 };
  let seen = [];
  let near = 0;
  let same = 0;
  let last = 0;
  return {
    get state() {
      return { ...st };
    },
    /** `x` is the newest sound, at least 60 ms. `t` is the time in seconds. Returns "wait", "hear" or "done". */
    push(x, rate, t) {
      if (st.phase === "done") return st.phase;
      const n = Math.round(rate * 0.03);
      let e = 0;
      for (let i = x.length - n; i < x.length; i++) e += x[i] ** 2;
      const level = (st.level = db(e / n));
      const small = level > -55 ? shrink(x, rate) : null;
      const p = small ? pitchAt(small.x, small.rate, small.x.length - small.rate * 0.026) : null;
      const now = p && p.clear > 0.9 ? Math.round(p.midi) : null;
      same = now !== null && now === near ? same + 1 : 0;
      near = now ?? 0;
      seen = seen.filter((s) => t - s.t < 0.2);
      const struck = seen.length > 1 && level > Math.min(...seen.map((s) => s.level)) + 6 && t - last > 0.16;
      seen.push({ t, level });
      if (same >= 1 && (now !== st.midi || (struck && st.count > 0))) {
        if (st.phase === "wait") {
          st.phase = "hear";
          st.started = t;
          st.count = 0;
        }
        st.midi = now;
        st.count++;
        last = t;
      }
      if (st.phase === "hear" && t - last > QUIET) {
        // A cough or one test note is not a lick.
        if (st.count >= 3) st.phase = "done";
        else {
          st.phase = "wait";
          st.midi = null;
          st.count = 0;
        }
      }
      if (st.phase === "hear" && t - st.started > LONGEST) st.phase = "done";
      return st.phase;
    },
  };
}
