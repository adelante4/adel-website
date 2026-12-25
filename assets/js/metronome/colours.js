// The notes you almost never play: which colour notes are missing from your takes, chord type by chord type. Pure code.
//
// It counts what each note was in its chord, over all takes the page kept. A colour that good players use often and that
// makes less than 1.5% of your notes is called missing. It is not zero, because the ear misreads a few notes in a hundred.
import { formatChord, parseChord } from "./chords.js?v=20261225s";

export const CLASS_WORDS = { maj: "major", dom: "dominant", min: "minor", hdim: "half-diminished", dim: "diminished" };
/** Colour notes that players use often, the most common first, with their height above the root. */
const COLOURS = {
  min: [["9th", 14], ["11th", 17], ["13th", 21]],
  dom: [["9th", 14], ["13th", 21], ["♭9", 13], ["♯11", 18], ["♭13", 20], ["♯9", 15]],
  maj: [["9th", 14], ["13th", 21], ["♯11", 18]],
  hdim: [["11th", 17], ["♭13", 20]],
};
const QUALITY = { min: "m7", dom: "7", maj: "maj7", hdim: "m7b5" };
/** With fewer notes than this, a missing colour can be chance. */
export const ENOUGH = 60;
const RARE = 0.015;

/**
 * @param {{cls:string, degree:string}[]} notes  what each note was in its chord
 * @returns {{cls:string, n:number, shares:{degree:string, share:number}[], missing:string[]}[]}  most played chord type first
 */
export function colourReport(notes) {
  const by = new Map();
  for (const { cls, degree } of notes) {
    if (!COLOURS[cls]) continue;
    if (!by.has(cls)) by.set(cls, new Map());
    const m = by.get(cls);
    m.set(degree, (m.get(degree) ?? 0) + 1);
  }
  return [...by]
    .map(([cls, m]) => {
      const n = [...m.values()].reduce((a, b) => a + b, 0);
      // On a major chord the 6th and the 13th are the same note.
      const share = (d) => ((m.get(d) ?? 0) + (d === "13th" ? (m.get("6th") ?? 0) : 0)) / n;
      const shares = COLOURS[cls].map(([degree]) => ({ degree, share: share(degree) }));
      return { cls, n, shares, missing: n >= ENOUGH ? shares.filter((s) => s.share < RARE).map((s) => s.degree) : [] };
    })
    .sort((a, b) => b.n - a.n);
}

/** The one missing colour to try first: the most common one, on the chords you play most. */
export function firstMissing(report) {
  const all = report.flatMap((r) => r.missing.map((degree) => ({ cls: r.cls, degree, n: r.n, rank: COLOURS[r.cls].findIndex((c) => c[0] === degree) })));
  return all.sort((a, b) => a.rank - b.rank || b.n - a.n)[0] ?? null;
}

/** A chord with the colour on top, to hear it: { chord, notes }. `root` is a note name number. */
export function colourSound(cls, degree, root = 0) {
  const chord = formatChord({ root, quality: QUALITY[cls] });
  const low = 48 + parseChord(chord).root;
  const third = cls === "min" || cls === "hdim" ? 3 : 4;
  const top = COLOURS[cls].find((c) => c[0] === degree)[1];
  return { chord, notes: [low, low + third, low + (cls === "maj" ? 11 : 10), low + top], colour: low + top };
}
