// How a person plays: where the beat is by ear, and how human timing moves. Pure code, tested under Node.
import { mulberry32 } from "../../assets/js/metronome/prng.js";

export function randomFrom(seed) {
  const r = mulberry32(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  return { r, gauss };
}

/**
 * How far each note of a careful player is from where it was meant, in ms.
 *
 * Neighbouring notes are off in the same direction: the error drifts. The numbers come from 269 takes of ten drummers
 * playing to a click (the Groove MIDI Dataset): one beat is linked to the next by 0.49, to the one after by 0.31 and
 * to the fourth by 0.13. That fits a slow part with 78% of the variance that fades by 0.63 a beat, and a part that is
 * new on every note. Half of the takes have a spread of 18 ms or less; the tightest tenth, 14 ms.
 */
export const HUMAN = { sd: 14, slow: 0.78, fade: 0.63 };

/** `beats` are the places of the notes. Gives one error in ms for each. `fade: 0` gives random errors with no drift. */
export function humanErrors(beats, seed, { sd = HUMAN.sd, slow = HUMAN.slow, fade = HUMAN.fade } = {}) {
  const { gauss } = randomFrom(seed);
  let drift = gauss();
  return beats.map((b, i) => {
    if (i) {
      const keep = fade === 0 ? 0 : fade ** Math.max(0, b - beats[i - 1]);
      drift = keep * drift + Math.sqrt(1 - keep * keep) * gauss();
    }
    return sd * (Math.sqrt(slow) * drift + Math.sqrt(1 - slow) * gauss());
  });
}

/**
 * Where the ticks of a count-in start, from the sound alone. Before the first tick the page is silent.
 * A tick starts where the level first passes a tenth of the loudest tick, after at least `gap` seconds without one.
 */
export function findTicks(x, rate, { gap = 0.12 } = {}) {
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  if (peak < 0.001) return [];
  const ticks = [];
  let quietFrom = -Infinity;
  for (let i = 0; i < x.length; i++) {
    if (Math.abs(x[i]) < peak * 0.1) continue;
    if (i - quietFrom > gap * rate) ticks.push(i);
    quietFrom = i;
  }
  return ticks;
}

/**
 * The beat, from the ticks and the tempo on the page: the sample where beat 0 fell. Null when the ticks do not fit
 * the tempo, as when a person loses the count.
 */
export function findBeat(ticks, rate, bpm, { need = 4 } = {}) {
  if (ticks.length < need) return null;
  const spb = (60 / bpm) * rate;
  const starts = ticks.map((t) => t - Math.round((t - ticks[0]) / spb) * spb).sort((a, b) => a - b);
  const at = starts[starts.length >> 1];
  const worst = Math.max(...starts.map((s) => Math.abs(s - at)));
  return worst > 0.02 * rate ? null : { at, worstMs: (worst / rate) * 1000 };
}

/** Seconds from beat 0 to `beat`, for a tempo that rises by `step` every `everyBars` bars after the count-in. */
export function secondsAt(beat, { bpm, beats = 4, countIn = 0, ladder = null }) {
  if (!ladder) return (beat * 60) / bpm;
  const lead = countIn * beats;
  if (beat <= lead) return (beat * 60) / bpm;
  let t = (lead * 60) / bpm;
  let left = beat - lead;
  const long = ladder.everyBars * beats;
  for (let k = 0; ; k++) {
    const pace = 60 / (bpm + k * ladder.step);
    if (left <= long || k === ladder.rungs - 1) return t + left * pace;
    t += long * pace;
    left -= long;
  }
}

/** The mean and spread of a list. */
export function meanSd(a) {
  const mean = a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
  return { n: a.length, mean, sd: Math.sqrt(a.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, a.length - 1)) };
}
