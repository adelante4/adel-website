// The notes of a chord on a guitar neck: its arpeggio, a scale, its two guide tones, or one shape. Pure code.
import { parseChord } from "../metronome/chords.js?v=20270101j";
import { noteName } from "../metronome/analysis.js?v=20270101j";
import { playFor, scaleById } from "../metronome/scales.js?v=20270101j";
import { degreeLabel, guideSemis } from "../metronome/voicing.js?v=20270101j";

const OPEN = [64, 59, 55, 50, 45, 40]; // e B G D A E, the thin string first
export const FRETS = 12;
const pc = (n) => ((n % 12) + 12) % 12;
const pretty = (s) => s.replaceAll("b", "♭").replaceAll("#", "♯");

/**
 * Dots for the neck: { string (0 is the thin one), fret, label, root }.
 * @param {"arpeggio"|"scale"|"guide"|"voicing"|"function"} view
 * @param {{scale?: string, shape?: object|null, flats?: boolean}} [more] the scale to show, or the shape for "voicing"
 */
export function neckNotes(chord, view, { scale = "", shape = null, flats = true } = {}) {
  const c = parseChord(chord);
  if (!c) return [];
  const degree = (n) => pretty(degreeLabel(n, c.quality));
  if (view === "voicing") return (shape?.strings ?? []).map((s, k) => ({ string: 5 - s, fret: shape.frets[k], label: degree(shape.semis[k]), root: shape.semis[k] === 0 }));
  let semis;
  let label = degree;
  if (view === "scale") {
    semis = scaleById(scale || "ionian").semis;
    label = (n) => pretty(noteName(c.root + n, flats));
  } else if (view === "guide") {
    const g = guideSemis(c.quality);
    semis = [g.third, g.seventh];
  } else semis = playFor(chord, flats).arp.map((a) => a.semi);
  return OPEN.flatMap((open, string) =>
    Array.from({ length: FRETS + 1 }, (_, fret) => ({ string, fret, n: pc(open + fret - c.root) })).filter((x) => semis.includes(x.n)).map(({ fret, n }) => ({ string, fret, label: label(n), root: n === 0 })),
  );
}

/** The places that the next chord adds to the neck. A scale adds none: it covers the neck, and so would its rings. */
export function comingNotes(now, next, view) {
  if (view === "scale") return [];
  const here = new Set(now.map((n) => `${n.string} ${n.fret}`));
  return next.filter((n) => !here.has(`${n.string} ${n.fret}`));
}
