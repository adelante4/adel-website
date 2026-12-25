// Lays the changes of a tune under a solo: finds the key and where in the form each bar is, from the notes and the bar lines. Pure code.
import { parseChord, chordPitchClasses, transposeChord } from "../metronome/chords.js?v=20261225y";

const JUMP = 3; // what it costs to leave the order of the form, in bars that fit well
const SURE = 0.02; // how much better the form must fit than the same chords in reverse order

/** How well each pitch class goes with a chord, 0 to 11 from C: chord tones up, the rest down. The mean is 0. */
const kept = new Map();
function profile(name) {
  if (!kept.has(name)) {
    const c = parseChord(name), tones = new Set([c.root, ...chordPitchClasses(c)]);
    const p = Array.from({ length: 12 }, (_, i) => (tones.has(i) ? ((i - c.root + 12) % 12 === 7 ? 0.6 : 1) : 0));
    const mean = p.reduce((s, x) => s + x, 0) / 12;
    kept.set(name, p.map((x) => x - mean));
  }
  return kept.get(name);
}

/** How long each pitch class sounds in each half of each bar, as shares that add up to 1 in a half (or all 0). */
function sounds(notes, lines) {
  const at = lines.slice(0, -1).flatMap((t, i) => [t, (t + lines[i + 1]) / 2]);
  at.push(lines[lines.length - 1]);
  const out = Array.from({ length: at.length - 1 }, () => new Array(12).fill(0));
  let first = 0;
  for (const n of [...notes].sort((x, y) => x.t - y.t)) {
    while (first < out.length && at[first + 1] <= n.t) first++;
    for (let k = first; k < out.length && at[k] < n.t + n.len; k++) {
      const long = Math.min(at[k + 1], n.t + n.len) - Math.max(at[k], n.t);
      if (long > 0) out[k][n.midi % 12] += Math.min(long, (at[k + 1] - at[k]) / 2);
    }
  }
  for (const w of out) { const sum = w.reduce((s, x) => s + x, 0); if (sum > 0) w.forEach((x, i) => (w[i] = x / sum)); }
  return out;
}

/**
 * `form` is the changes, one list of chords for each bar. `notes` is everything that sounds, `lines` the bar lines, one more than there are bars.
 * Gives { key, at, score }: how many semitones the form moves up, the bar of the form for each bar, and how well it fits (0 is chance).
 */
export function fitForm(form, notes, lines) {
  const bars = lines.length - 1, L = form.length;
  if (bars < 4 || !L || !notes.length) return null;
  const heard = sounds(notes, lines);
  let best = null;
  for (let key = 0; key < 12; key++) {
    // fit[i][j]: bar i of the solo over bar j of the form.
    const fit = Array.from({ length: bars }, (_, i) => form.map((chords) => {
      let s = 0;
      for (const h of [0, 1]) {
        const p = profile(chords[Math.min(chords.length - 1, h)]), w = heard[i * 2 + h];
        for (let k = 0; k < 12; k++) s += w[(k + key) % 12] * p[k];
      }
      return s / 2;
    }));
    let now = fit[0].slice();
    const from = [];
    for (let i = 1; i < bars; i++) {
      const top = now.indexOf(Math.max(...now)), back = new Array(L);
      now = fit[i].map((f, j) => {
        const on = (j - 1 + L) % L;
        back[j] = now[on] >= now[top] - JUMP ? on : top;
        return f + (back[j] === on ? now[on] : now[top] - JUMP);
      });
      from.push(back);
    }
    const score = Math.max(...now) / bars;
    if (!best || score > best.score) {
      const at = [now.indexOf(Math.max(...now))];
      for (let i = bars - 2; i >= 0; i--) at.unshift(from[i][at[0]]);
      best = { key, at, score };
    }
  }
  return best;
}

/**
 * The chords of each bar of the solo, or null when the page cannot tell where in the form it is. The test: the form must fit
 * better than its own chords in reverse order. Then the order of the bars counts, and not only the key.
 */
export function layForm(form, notes, lines) {
  const fit = fitForm(form, notes, lines);
  if (!fit || fit.score - fitForm([...form].reverse(), notes, lines).score < SURE) return null;
  return { ...fit, chords: fit.at.map((j) => form[j].map((c) => transposeChord(c, fit.key))) };
}
