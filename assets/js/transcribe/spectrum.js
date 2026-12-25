// The note hint for the transcribe page: how strongly each piano key sounds in a short stretch of audio.
// A hint, not a transcription: it shows where the energy is, and weighs a key up when its overtones sound too.
import { createFFT, hann } from "../metronome/fft.js?v=20261225y";

export const LOW = 28;   // E1
export const HIGH = 103; // G7
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export const noteName = (midi) => NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
export const midiHz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

const cache = new Map();
const tools = (n) => {
  if (!cache.has(n)) cache.set(n, { fft: createFFT(n), win: hann(n), re: new Float64Array(n), im: new Float64Array(n), mag: new Float64Array(n / 2) });
  return cache.get(n);
};

// Levels from 0 to 1 for the keys LOW to HIGH, from n samples of the channel mix centred on sample `centre`.
// Each key takes the strongest bin within a quarter tone, plus a share of its overtones, so a note with a weak
// fundamental still shows on its own key.
export function noteLevels(channels, rate, centre, n = 16384) {
  const { fft, win, re, im, mag } = tools(n);
  const len = channels[0].length, start = Math.round(centre - n / 2), k = 1 / channels.length;
  for (let i = 0; i < n; i++) {
    const j = start + i;
    let v = 0;
    if (j >= 0 && j < len) for (const c of channels) v += c[j];
    re[i] = v * k * win[i];
    im[i] = 0;
  }
  fft.forward(re, im);
  for (let i = 0; i < n / 2; i++) mag[i] = Math.hypot(re[i], im[i]);
  const peakNear = (hz) => {
    const lo = Math.max(1, Math.floor((hz * Math.pow(2, -1 / 24) * n) / rate)), hi = Math.min(n / 2 - 1, Math.ceil((hz * Math.pow(2, 1 / 24) * n) / rate));
    let m = 0;
    for (let i = lo; i <= hi; i++) if (mag[i] > m) m = mag[i];
    return m;
  };
  const out = new Float32Array(HIGH - LOW + 1);
  let max = 0;
  for (let m = LOW; m <= HIGH; m++) {
    const hz = midiHz(m), f = peakNear(hz);
    let s = f, w = 0.6;
    for (let h = 2; h <= 5 && hz * h < rate / 2; h++, w *= 0.75) s += w * peakNear(hz * h);
    // A key with nothing at its own pitch is only an undertone of a higher note.
    out[m - LOW] = f > 0 ? s * Math.min(1, (f * 4) / s + 0.15) : 0;
    if (out[m - LOW] > max) max = out[m - LOW];
  }
  if (max > 1e-6 * n) for (let i = 0; i < out.length; i++) out[i] /= max;
  else out.fill(0);
  return out;
}

// The loudest keys, as MIDI numbers: local peaks above 35% of the loudest, strongest first, at most `count`.
export function topNotes(levels, count = 3) {
  const picks = [];
  for (let i = 0; i < levels.length; i++) {
    const v = levels[i];
    if (v >= 0.35 && v >= (levels[i - 1] ?? 0) && v > (levels[i + 1] ?? 0)) picks.push([v, i + LOW]);
  }
  return picks.sort((x, y) => y[0] - x[0]).slice(0, count).map((p) => p[1]);
}
