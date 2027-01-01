// A solo on the chart of its song: which bar of the song sounds at a time, in which key, and when a bar or a part of the song is played. Pure code.
import { fitForm } from "../transcribe/fitform.js?v=20270101n";
import { parseChord, chordPitchClasses } from "../metronome/chords.js?v=20270101n";

const FITS = 0.3; // how well the chords of the solo must go with those of the song. 0 is chance.
const SURE = 0.02; // how much better than the same song backwards
const LONG = 0.42; // a fit this good counts without that, when the solo runs through the form in order

/** The chords of each bar as notes that sound for half a bar, which is what fitForm listens to. */
function toNotes(bars) {
  return bars.flatMap((b, i) => {
    const end = bars[i + 1]?.t ?? b.end, half = (end - b.t) / 2;
    return [0, 1].flatMap((h) => {
      const name = b.chords[Math.min(b.chords.length - 1, Math.floor((h * b.chords.length) / 2))], c = name && parseChord(name);
      return c ? [...new Set([c.root, ...chordPitchClasses(c)])].map((midi) => ({ t: b.t + h * half, len: half, midi })) : [];
    });
  });
}

/**
 * Lays a solo over the chart. `chart` is { bars: [{ t, chords }], end } as the transcribe page has it, `form` the chords of the song.
 * Gives { key, at }: the semitones from the song up to the solo (0 to 11), and the bar of the song for each bar of the solo.
 * Null when the two do not surely go together: then nothing is lit, because a wrong bar is worse than none.
 */
export function layOver(chart, form) {
  if (!chart?.bars.length || !form?.length) return null;
  const bars = chart.bars.map((b, i) => ({ ...b, end: chart.bars[i + 1]?.t ?? chart.end })), notes = toNotes(bars), lines = [...bars.map((b) => b.t), chart.end];
  const fit = fitForm(form, notes, lines);
  if (!fit || fit.score < FITS) return null;
  const jumps = fit.at.slice(1).filter((b, i) => b !== (fit.at[i] + 1) % form.length).length;
  // A tune on two chords is nearly the same backwards. Then a long run through the form without a jump is the proof.
  const sure = fit.score - fitForm([...form].reverse(), notes, lines).score >= SURE || (fit.score >= LONG && !jumps && bars.length > form.length);
  return sure && jumps <= 1 + bars.length / 32 ? { key: fit.key, at: fit.at, score: fit.score } : null;
}

/** The bar of the solo that sounds at a time, and how far into it, from 0 to 1. Null before the first bar and after the last one. */
export function barOf(chart, t) {
  const i = chart.bars.findLastIndex((b) => b.t <= t + 1e-4), from = chart.bars[i]?.t, to = chart.bars[i + 1]?.t ?? chart.end;
  return i < 0 || t >= to ? null : { i, into: (t - from) / (to - from) };
}

/** Which time through the song each bar of the solo is in. A new one starts where the song starts again. */
const passes = (at) => at.reduce((out, b, i) => [...out, i && b <= at[i - 1] ? out[i - 1] + 1 : (out[i - 1] ?? 0)], []);

/** The bar of the solo that plays `bar` of the song: in the same time through the song as the bar `from`, else the nearest. -1 when it is not played. */
export function playedAt(at, bar, from = 0) {
  const pass = passes(at), far = (i) => (pass[i] === pass[from] ? 0 : 1e6) + Math.abs(i - from);
  return at.reduce((best, b, i) => (b === bar && (best < 0 || far(i) < far(best)) ? i : best), -1);
}

/** Where the solo plays the bars `first` to `last` of the song: { a, b } in seconds, or null. A part that the solo leaves early ends there. */
export function stretchOf(chart, at, [first, last], from = 0) {
  let i = -1;
  for (let bar = first; bar <= last && i < 0; bar++) i = playedAt(at, bar, from);
  if (i < 0) return null;
  let z = i;
  while (z + 1 < at.length && at[z + 1] === at[z] + 1 && at[z + 1] <= last) z++;
  return { a: Math.max(0, chart.bars[i].t), b: chart.bars[z + 1]?.t ?? chart.end };
}
