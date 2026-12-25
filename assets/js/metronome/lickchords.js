// Suggests the chords of a lick from its notes, so the player does not type them. The player decides. Pure code.
//
// It tries ten common chord shapes (one chord, ii-V, ii-V-I...) in all twelve keys, reads the line against each one
// with the harmony map, and ranks them: chord tones on strong places count most, notes outside the scale count against.
import { formatChord } from "./chords.js?v=20261225u";
import { analyzeHarmony } from "./harmonymap.js?v=20261225u";

/** Each part: semitones above the key, the chord quality, the length in bars. For one chord, the key is its root. */
export const SHAPES = [
  { id: "min", name: "One minor chord", parts: [[0, "m7", 1]] },
  { id: "dom", name: "One dominant chord", parts: [[0, "7", 1]] },
  { id: "maj", name: "One major chord", parts: [[0, "maj7", 1]] },
  { id: "sus", name: "One sus chord", parts: [[0, "sus4", 1]] },
  { id: "two-five", name: "ii–V", parts: [[2, "m7", 1], [7, "7", 1]] },
  { id: "two-five-short", name: "ii–V in one bar", parts: [[2, "m7", 0.5], [7, "7", 0.5]] },
  { id: "two-five-one", name: "ii–V–I", parts: [[2, "m7", 1], [7, "7", 1], [0, "maj7", 1]] },
  { id: "five-one", name: "V–I", parts: [[7, "7", 1], [0, "maj7", 1]] },
  { id: "minor-two-five", name: "Minor ii–V", parts: [[2, "m7b5", 1], [7, "7alt", 1]] },
  { id: "minor-two-five-one", name: "Minor ii–V–i", parts: [[2, "m7b5", 1], [7, "7alt", 1], [0, "m7", 1]] },
];
const shapeBy = (id) => SHAPES.find((s) => s.id === id);

/** The bars of a shape in a key, in the same form as a tune: [["Dm7"], ["G7"]]. One chord fills `bars` bars. */
export function barsFor(id, key, bars = 1) {
  const { parts } = shapeBy(id);
  const chord = ([up, quality]) => formatChord({ root: key + up, quality });
  if (parts.length === 1) return Array.from({ length: bars }, () => [chord(parts[0])]);
  const out = [];
  for (const p of parts) {
    if (p[2] === 0.5 && out.length && out[out.length - 1].half) {
      out[out.length - 1].push(chord(p));
      out[out.length - 1].half = false;
    } else {
      const bar = [chord(p)];
      bar.half = p[2] === 0.5;
      out.push(bar);
    }
  }
  return out.map((b) => [...b]);
}

/** How late the second eighth of a beat comes, as a share of the beat: straight, light, triplet, hard. */
const SWINGS = [0.5, 0.58, 0.667, 0.74];

/**
 * The beat of each note, for a line played without a band. It looks for the eighth note that makes the starts fall on
 * a grid of eighths, swung or not. The first note may be on a beat or between two. Most lines are eighths, so an eighth
 * near the usual gap wins when two answers are almost equal.
 * @returns {{beats:number[], bpm:number|null, swing:number}}  `beats` on the straight grid, the first note at 0 or 0.5
 */
export function beatsOf(line) {
  if (line.some((n) => n.at === undefined)) return { beats: line.map((_, i) => i / 2), bpm: null, swing: 0.5 };
  const t = line.map((n) => n.at - line[0].at);
  const gaps = t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b);
  if (gaps.length < 2) return { beats: t.map((_, i) => i / 2), bpm: null, swing: 0.5 };
  const mid = gaps[Math.floor(gaps.length / 2)];
  let best = null;
  for (let eighth = mid * 0.5; eighth <= mid * 1.6; eighth *= 1.01) {
    for (const swing of SWINGS) {
      for (const first of [0, swing]) {
        let miss = 0;
        let last = -1;
        for (const x of t) {
          const b = x / (2 * eighth) + first;
          const part = b - Math.floor(b);
          miss += Math.min(part, Math.abs(part - swing), 1 - part);
          // Two notes on one eighth: this eighth is too long.
          if (b - last < 0.17) miss += 0.25;
          last = b;
        }
        // Lines that start between two beats and lines with hard swing are less common.
        const pace = 30 / eighth;
        const odd = pace > 250 || pace < 55 ? 0.05 : 0;
        const cost = miss / t.length + odd + 0.05 * Math.abs(Math.log2(eighth / mid)) + (first ? 0.012 : 0) + (swing - 0.5) * 0.02;
        if (!best || cost < best.cost) best = { cost, eighth, swing, first };
      }
    }
  }
  const { eighth, swing, first } = best;
  const beats = t.map((x) => {
    const b = x / (2 * eighth) + first;
    const whole = Math.floor(b);
    const part = b - whole;
    // Back to the straight grid: the swung eighth is at one half.
    return whole + (part < swing ? (part / swing) * 0.5 : 0.5 + ((part - swing) / (1 - swing)) * 0.5);
  });
  return { beats, bpm: Math.round(30 / eighth), swing };
}

/** A played beat on the grid: a straight or swung eighth goes to the half beat, anything else to a twelfth of a beat. */
export function onGrid(list) {
  let last = -Infinity;
  return list.map((b) => {
    const half = Math.round(b * 2) / 2;
    let at = Math.abs(b - half) <= 0.2 ? half : Math.round(b * 12) / 12;
    if (at <= last) at = Math.max(last + 1 / 12, Math.round(b * 12) / 12);
    last = at;
    return at;
  });
}

/** The number of bars a line over one chord needs. */
export const barsNeeded = (last, beats = 4) => Math.max(1, Math.min(8, Math.round(last / beats + 0.05)));

/** Chords that last as long as the line: the last chord goes on when the line is longer. */
export function fitBars(over, last, beats = 4) {
  const out = over.map((b) => [...b]);
  while (out.length * beats <= last && out.length < 16) out.push([out[out.length - 1][out[out.length - 1].length - 1]]);
  return out;
}

// What players practise most comes first when two answers are almost equal.
const RARE = { "two-five": -0.05, "two-five-one": -0.06, "five-one": 0.04, "minor-two-five": 0.06, "minor-two-five-one": 0.02, sus: 0.12 };
const WORTH = { guide: 1.1, chord: 1, colour: 0.45, approach: 0.2, avoid: -0.8, outside: -0.8 };

/**
 * Every shape in every key, the best first. `line` has {midi, beat}; beat 0 is the first bar line, and a pick-up has
 * beats below 0. The pick-up does not count, because it sounds before the first chord.
 */
function rank(line, beats) {
  const inside = line.filter((n) => n.beat > -0.5);
  if (!inside.length) return [];
  const last = inside[inside.length - 1].beat;
  const long = barsNeeded(last, beats);
  const out = [];
  for (const s of SHAPES) {
    const one = s.parts.length === 1;
    const total = s.parts.reduce((n, p) => n + p[2], 0);
    const bars = one ? long : Math.max(1, total);
    // A line that leads to I or i must arrive there, and a line must be about as long as its chords.
    const end = s.parts[s.parts.length - 1];
    const room = (!one && end[0] === 0 ? bars - 1 : bars - end[2]) * beats;
    const miss = one ? 0 : Math.max(0, room - last - 0.3) + Math.max(0, last - bars * beats - 0.3);
    for (let key = 0; key < 12; key++) {
      const over = barsFor(s.id, key, bars);
      const { rows } = analyzeHarmony(inside, { form: over, beats });
      let sum = 0;
      let weight = 0;
      rows.forEach((r, i) => {
        const w = (Math.round(r.beat * 2) % 2 ? 0.7 : 1) * (i === rows.length - 1 ? 1.6 : 1) * (i === 0 ? 1.2 : 1);
        weight += w;
        sum += w * (r.degree === "root" ? 1.1 : WORTH[r.kind]);
      });
      out.push({ id: s.id, name: s.name, key, over, score: sum / Math.max(1e-9, weight) - miss * 0.24 - (RARE[s.id] ?? 0) });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

/** The best key for a shape the player picks. */
export const keyFor = (line, id, beats = 4) => rank(line, beats).find((g) => g.id === id)?.key ?? 0;

/** The most likely chords. Not more than two of one shape, so the list gives a real choice. */
export function guessChords(line, { beats = 4, most = 5 } = {}) {
  if (line.length < 3) return [];
  const top = [];
  for (const g of rank(line, beats)) if (top.length < most && top.filter((x) => x.id === g.id).length < 2) top.push(g);
  return top;
}
