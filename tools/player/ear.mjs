// What the simulated player makes of the sound: where the hits are, which notes ring, which note the bass plays.
// Pure code: it takes samples and gives numbers. It shares no code with the page, except the Fourier transform.
import { createFFT } from "../../assets/js/metronome/fft.js";

const pc = (n) => ((Math.round(n) % 12) + 12) % 12;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

function biquad(x, rate, f, high) {
  const w = (2 * Math.PI * Math.min(f, rate * 0.49)) / rate;
  const a = Math.sin(w) / Math.SQRT2;
  const c = Math.cos(w);
  const b1 = high ? -(1 + c) : 1 - c;
  const [n0, n1, n2, d1, d2] = [Math.abs(b1) / 2, b1, Math.abs(b1) / 2, -2 * c, 1 - a].map((v) => v / (1 + a));
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = n0 * x[i] + n1 * x1 + n2 * x2 - d1 * y1 - d2 * y2;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = v;
    y[i] = v;
  }
  return y;
}

/** Only the part of the sound between two frequencies. */
export function between(x, rate, lo, hi) {
  let y = x;
  for (let k = 0; k < 2; k++) {
    if (lo) y = biquad(y, rate, lo, true);
    if (hi) y = biquad(y, rate, hi, false);
  }
  return y;
}

/** The level (RMS) of a piece of sound. */
export function level(x, from = 0, n = x.length - from) {
  let s = 0;
  const a = Math.max(0, Math.round(from));
  const b = Math.min(x.length, Math.round(from + n));
  for (let i = a; i < b; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, b - a));
}

/** How hard something is struck at each of the places `at` (samples): how much the level rises there. */
export function strikes(x, rate, at) {
  const step = Math.round(rate * 0.005);
  return at.map((t) => {
    let before = 0;
    let after = 0;
    for (let k = -8; k < -2; k++) before = Math.max(before, level(x, t + k * step, step));
    for (let k = -2; k < 8; k++) after = Math.max(after, level(x, t + k * step, step));
    return Math.max(0, after - before);
  });
}

/**
 * Gaps in the sound itself, as sample numbers: a sounding wave jumps to exactly nothing and stays there for `least` samples.
 * A note that ends dies away first, so a gap means that the machine was too busy to play.
 */
export function gapsIn(x, { least = 30, from = 0.004 } = {}) {
  const out = [];
  for (let i = 1, run = 0; i < x.length; i++) {
    run = x[i] === 0 ? run + 1 : 0;
    if (run === least && Math.abs(x[i - least] ?? 0) > from) out.push(i - least + 1);
  }
  return out;
}

/** Where hits start: the places where the level jumps. */
export function hits(x, rate, { gap = 0.06, over = 0.12 } = {}) {
  const step = Math.round(rate * 0.002);
  const env = Array.from({ length: Math.floor(x.length / step) }, (_, k) => level(x, k * step, step));
  const rise = env.map((v, k) => v - Math.max(0, ...env.slice(Math.max(0, k - 5), k)));
  const top = Math.max(...rise);
  const out = [];
  for (let k = 1; k < rise.length; k++) if (rise[k] > top * over && (!out.length || k * step - out.at(-1) > gap * rate)) out.push(k * step);
  return out;
}

function spectrum(x, rate, from, seconds) {
  const size = 65536;
  const fft = createFFT(size);
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const n = Math.min(size, Math.round(seconds * rate));
  for (let i = 0; i < n; i++) re[i] = (x[Math.round(from) + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / n));
  fft.forward(re, im);
  const mag = Float64Array.from({ length: size / 2 }, (_, k) => Math.hypot(re[k], im[k]) / n);
  /** The strongest level within 40 cents of a pitch. */
  return (midi) => {
    let top = 0;
    const [a, b] = [hz(midi - 0.4), hz(midi + 0.4)].map((f) => (f * size) / rate);
    for (let k = Math.floor(a); k <= Math.ceil(b) && k < mag.length; k++) top = Math.max(top, mag[k]);
    return top;
  };
}

/** The strength of one note in a piece of sound. */
export const strength = (x, rate, from, seconds, midi) => spectrum(x, rate, from, seconds)(midi);

/**
 * How strong each of the twelve notes rings, 0 to 1, in the range where a pianist's hands are. With `own`, a sound that
 * may be only an overtone of a lower note (a twelfth or two octaves and a third above it) counts for nothing.
 * On a real piano that overtone can be twice as strong as the note itself.
 */
export function ringing(x, rate, from, seconds, { lo = 46, hi = 77, own = false } = {}) {
  const at = spectrum(x, rate, from, seconds);
  const out = Array(12).fill(0);
  let top = 1e-12;
  for (let m = lo; m <= hi; m++) {
    const v = at(m);
    top = Math.max(top, v);
    if (own && v < 3 * Math.max(at(m - 19), at(m - 7), at(m - 28))) continue;
    out[pc(m)] = Math.max(out[pc(m)], v);
  }
  return out.map((v) => v / top);
}

/** The bass note in a piece of sound, from the note and its overtones. */
export function bassNote(x, rate, from, seconds = 0.25) {
  const at = spectrum(x, rate, from, seconds);
  let best = null;
  for (let m = 26; m <= 55; m++) {
    const score = [1, 2, 3, 4, 5, 6].reduce((s, h) => s + Math.sqrt(at(m + 12 * Math.log2(h))) * 0.8 ** h, 0);
    if (!best || score > best.score) best = { midi: m, score };
  }
  return best.midi;
}

/** The length of the bar in steps: the shift at which a row of strikes looks most like itself. */
export function barLength(row, longest) {
  const like = (shift) => {
    let ab = 0, aa = 0, bb = 0;
    for (let i = 0; i + shift < row.length; i++) {
      ab += row[i] * row[i + shift];
      aa += row[i] ** 2;
      bb += row[i + shift] ** 2;
    }
    return ab / Math.sqrt(aa * bb || 1);
  };
  const all = Array.from({ length: longest - 1 }, (_, i) => ({ n: i + 2, v: like(i + 2) }));
  const top = Math.max(...all.map((a) => a.v));
  return all.find((a) => a.v > top - 0.02).n;
}

const ROOT = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
// From a chord book, not from the page: the notes that make the chord what it is, then the ones that a player may add.
const CHORDS = {
  maj7: [[4, 11], [0, 7, 2, 9, 6]], 6: [[4, 9], [0, 7, 2]], 7: [[4, 10], [0, 7, 2, 9]], m7: [[3, 10], [0, 7, 2, 5]], m6: [[3, 9], [0, 7, 2]],
  m7b5: [[3, 6, 10], [0, 5, 2, 8]], dim7: [[3, 6, 9], [0]], "7alt": [[4, 10], [0, 1, 3, 6, 8]], m9: [[3, 10, 2], [0, 7, 5]], sus4: [[5, 10], [0, 7, 2]],
  maj: [[4], [0, 7, 2]], "": [[4], [0, 7, 2]], m: [[3], [0, 7, 2]], 9: [[4, 10], [0, 7, 2, 9]], 13: [[4, 10], [9, 0, 7, 2]], "7#11": [[4, 10], [6, 0, 2, 7]],
};
/** "Dm7" to its root, the notes that must be there and the notes that may be, as pitch classes. */
export function chordOf(name) {
  const m = name.replaceAll("♭", "b").replaceAll("♯", "#").match(/^([A-G][b#]?)(.*)$/);
  if (!CHORDS[m[2]]) throw new Error(`The ear does not know the chord ${name}.`);
  const [must, may] = CHORDS[m[2]];
  const root = ROOT[m[1]];
  return { root, must: must.map((s) => pc(root + s)), may: may.map((s) => pc(root + s)) };
}
/** The pitch class of a note name. */
export const noteOf = (name) => ROOT[name.replaceAll("♭", "b").replaceAll("♯", "#").replace(/\d/g, "").trim()];
