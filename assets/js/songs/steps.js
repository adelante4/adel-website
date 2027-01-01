// A chart as steps to play through: every chord as it is written, where it starts, and what comes next. Pure code.
import { transposeChord } from "../metronome/chords.js?v=20270101e";
import { analyze } from "../metronome/analysis.js?v=20270101e";
import { scaleFor } from "../metronome/scales.js?v=20270101e";
import { convertChord } from "./ireal.js?v=20270101e";

/** When each of n chords in a bar starts, in beats. Two share the bar as the band plays them; with more, the first ones are short. */
function starts(n, beats) {
  const half = Math.ceil(beats / 2);
  if (n === 1) return [0];
  if (n === 2) return [0, half];
  if (n === 3) return [0, half / 2, half];
  return [0, half / 2, half, half + (beats - half) / 2];
}

/**
 * The chords of a song in playing order. Each step has its `bar`, its `start` and `span` in beats, the `text` of the
 * chart, the page's own `chord` in the key that is played, the same chord at `home` in the key of the chart, and its
 * `numeral`.
 */
export function stepsOf(song, shift = 0) {
  const written = song.full ?? song.form;
  const home = written.map((bar) => bar.map((c) => (song.full ? convertChord(c) : c) ?? "Cmaj7"));
  const an = analyze(home);
  const out = [];
  written.forEach((bar, b) => {
    const at = starts(bar.length, song.beats);
    bar.forEach((text, k) => out.push({ bar: b, start: at[k], span: (at[k + 1] ?? song.beats) - at[k], text, home: home[b][k], chord: transposeChord(home[b][k], shift), numeral: an.slots[out.length].numeral }));
  });
  return out;
}

/** The step that sounds in a bar, `inBar` beats after its start. */
export const stepAt = (steps, bar, inBar = 0) => steps.findLastIndex((s) => s.bar === bar && s.start <= inBar + 1e-6);

/** The step after this one. The song, or the part [first bar, last bar] that is repeated, starts again at its end. */
export function stepAfter(steps, i, part = null) {
  const n = steps[i + 1];
  if (n && (!part || n.bar <= part[1])) return i + 1;
  return part ? steps.findIndex((s) => s.bar === part[0]) : 0;
}

/** The bars that the band plays when it starts at bar `from`: all of them, or only a part. `barOf` gives the bar on the chart. */
export function barsFrom(form, from = 0, part = null) {
  const [a, z] = part ?? [0, form.length - 1];
  const n = z - a + 1;
  const first = from >= a && from <= z ? from - a : 0;
  const barOf = (k) => a + ((first + k) % n);
  return { form: Array.from({ length: n }, (_, k) => form[barOf(k)]), barOf };
}

const kindOf = (chord) => `*${chord.replace(/^[A-G][#b]?/, "")}`;

/** The scale over a step: the one picked for this chord, or for its kind, or the one that fits best. */
export function scaleAt(steps, i, picked = {}) {
  const s = steps[i];
  return picked[s.home] ?? picked[kindOf(s.home)] ?? scaleFor(s.home, steps[(i + 1) % steps.length].home, s.numeral).id;
}

/** Keeps a scale for one chord, or for every chord of its kind. */
export function pickScale(picked = {}, chord, id, everywhere) {
  if (!everywhere) return { ...picked, [chord]: id };
  const rest = Object.entries(picked).filter(([c]) => c[0] === "*" || kindOf(c) !== kindOf(chord));
  return { ...Object.fromEntries(rest), [kindOf(chord)]: id };
}
