// Notes, chords and instruments in words a player uses. Pure code.
import { parseChord, transposeChord } from "../../assets/js/metronome/chords.js?v=20270102d";

export const mod = (n) => ((n % 12) + 12) % 12;
const LETTERS = ["C", "D", "E", "F", "G", "A", "B"];
const PITCH = [0, 2, 4, 5, 7, 9, 11];
const FLATS = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
// In a key with sharps a player still says B♭ and E♭ for the two notes that are seldom a sharp there.
const SHARPS = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "G#", "A", "Bb", "B"];

/** "Bb" to "B♭". */
export const pretty = (s) => s.replace(/b/g, "♭").replace(/#/g, "♯");

/** Semitones above the root of the notes that a player learns first: 1, 3, 5 and 7 (or 6). */
const TONES = {
  maj7: [0, 4, 7, 11], 6: [0, 4, 7, 9], maj: [0, 4, 7], 7: [0, 4, 7, 10], 9: [0, 4, 7, 10], 13: [0, 4, 7, 10], "7alt": [0, 4, 7, 10], "7#11": [0, 4, 7, 10],
  m7: [0, 3, 7, 10], m9: [0, 3, 7, 10], m6: [0, 3, 7, 9], m: [0, 3, 7], m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9], sus4: [0, 5, 7, 10],
};
/** How a chart of this app writes the kind of a chord. An altered chord is a plain 7 for the eye: the band plays the colour. */
const KIND = { maj7: "maj7", 6: "6", maj: "", 7: "7", 9: "9", 13: "13", "7alt": "7", "7#11": "7♯11", m7: "m7", m9: "m9", m6: "m6", m: "m", m7b5: "m7♭5", dim7: "dim7", sus4: "7sus" };
export const KIND_WORDS = { maj7: "major 7", 6: "major 6", maj: "major", 7: "dominant 7", 9: "dominant 9", 13: "dominant 13", "7alt": "dominant 7", "7#11": "dominant 7", m7: "minor 7", m9: "minor 9", m6: "minor 6", m: "minor", m7b5: "half-diminished", dim7: "diminished", sus4: "sus" };

/** Keys whose notes are written with sharps, by the major key of the signature. */
const SHARP_KEYS = new Set([7, 2, 9, 4, 11]);
/** True when a key such as "Gm" or "Bb" is written with flats. */
export function usesFlats(key) {
  const c = parseChord(key) ?? { root: 0, quality: "maj" };
  return !SHARP_KEYS.has(mod(c.root + (c.quality.startsWith("m") && c.quality !== "maj" ? 3 : 0)));
}
export const nameOf = (pc, flats = true) => (flats ? FLATS : SHARPS)[mod(pc)];
/** The root of a chord as written. In a flat key a diminished chord on E or B keeps its letter; F# minor and its like take sharps. */
// A chord from outside a sharp key is written with a flat: B♭maj7 in D, and not A♯maj7.
const rootName = (c, flats) => (!flats && mod(c.root) === 3 && /^(dim7|m7b5|m7|m)$/.test(c.quality) ? "D#" : !flats && mod(c.root) === 10 && /^(dim7|m7b5)$/.test(c.quality) ? "A#" : !flats && ({ 10: /^(?!dim|m7b5)/, 3: /^(?!dim|m7b5|m7|m$)/, 8: /^(maj|6|7$|9|13)/, 1: /^(maj|6)/ })[mod(c.root)]?.test(c.quality) ? nameOf(c.root, true) : flats && mod(c.root) === 6 && /^(m7b5|dim7|m7|m)$/.test(c.quality) ? "F#" : nameOf(c.root, flats));

/** The note `semis` above a root, with the letter that its degree asks for. Names with two signs get their plain name. */
function spell(root, semis, steps) {
  const at = (LETTERS.indexOf(root[0]) + steps) % 7;
  const pc = mod(PITCH[LETTERS.indexOf(root[0])] + (root[1] === "#" ? 1 : root[1] === "b" ? -1 : 0) + semis);
  const off = mod(pc - PITCH[at] + 6) - 6;
  const name = LETTERS[at] + (off === 1 ? "#" : off === -1 ? "b" : "");
  // C♭ and E♯ are right as part of a chord: the 3rd of A♭m is a C, and it is flat.
  return Math.abs(off) > 1 ? nameOf(pc, root[1] !== "#") : name;
}

/** The chord in parts: { root, name, kind, quality, tones: [{ degree: "1"|"3"|"5"|"7"|"6", pc, name }] }, names already pretty. */
export function chordOf(text, flats = true) {
  const c = parseChord(text) ?? { root: 0, quality: "maj7" };
  const root = rootName(c, flats);
  const tones = TONES[c.quality].map((s, i) => {
    const six = i === 3 && s === 9 && c.quality !== "dim7";
    return { degree: six ? "6" : ["1", c.quality === "sus4" ? "4" : "3", "5", "7"][i], pc: mod(c.root + s), semis: s, name: pretty(spell(root, s, six ? 5 : [0, c.quality === "sus4" ? 3 : 2, 4, 6][i])) };
  });
  return { text, root: c.root, quality: c.quality, name: pretty(root), kind: KIND[c.quality], label: pretty(root) + KIND[c.quality], words: KIND_WORDS[c.quality], tones };
}
/** The tone a player is asked for: "root", "third" or "seventh" (the 6th, or the 5th of a triad, when there is no 7th). */
export function toneOf(text, which, flats) {
  const { tones } = chordOf(text, flats);
  return tones[{ root: 0, third: 1, fifth: 2, seventh: Math.min(3, tones.length - 1) }[which]];
}
export const DEGREE_WORDS = { 1: "root", 3: "3rd", 4: "4th", 5: "5th", "♯5": "raised 5th", 6: "6th", 7: "7th" };

/** Four notes from the root up, near `low`, for hearing a chord note by note. */
export function stack(text, low = 53) {
  const c = chordOf(text);
  const base = low + mod(c.root - low);
  return c.tones.map((t) => base + t.semis);
}

/**
 * The instruments. `up`: semitones from the sounding note to the written one, so a saxophone player reads their own key.
 * `staff`: semitones from the sounding note to the staff. Guitar and tenor are an octave lower than the rule, because an octave
 * never matters here and the page stays readable. `pad`: what to tap on without an instrument. `low`: the lowest sounding note, for the ear. `at`: the octave for examples.
 */
export const INSTRUMENTS = [
  { id: "guitar", name: "Guitar", up: 0, pad: "guitar", low: 40, at: 0, staff: 0 },
  { id: "piano", name: "Piano or keys", up: 0, pad: "keys", low: 36, at: 0, staff: 0 },
  { id: "alto", name: "Alto or baritone sax", up: 9, pad: "keys", low: 37, at: 0, staff: 9 },
  { id: "tenor", name: "Tenor or soprano sax", up: 2, pad: "keys", low: 44, at: 0, staff: 2 },
  { id: "trumpet", name: "Trumpet", up: 2, pad: "keys", low: 52, at: 0, staff: 2 },
  { id: "clarinet", name: "Clarinet", up: 2, pad: "keys", low: 50, at: 0, staff: 2 },
  { id: "trombone", name: "Trombone", up: 0, pad: "keys", low: 40, at: -12, staff: 0, clef: "bass" },
  { id: "flute", name: "Flute or violin", up: 0, pad: "keys", low: 55, at: 12, staff: 0 },
  { id: "bass", name: "Bass", up: 0, pad: "bass", low: 28, at: -24, staff: 12, clef: "bass" },
  { id: "voice", name: "Voice", up: 0, pad: "keys", low: 40, at: 0, staff: 0 },
];
export const instrumentOf = (id) => INSTRUMENTS.find((i) => i.id === id) ?? INSTRUMENTS[0];

/** A form as this player reads it: chords moved from sounding to written pitch. */
export const written = (form, up) => (up ? form.map((bar) => bar.map((c) => transposeChord(c, up))) : form);
/** A key such as "Gm" moved the same way. */
export const writtenKey = (key, up) => (up ? transposeChord(key, up) : key);

/** "C4 - _ E4 | ..." to notes: eight places to a bar, "-" holds, "_" rests. [{ beat, dur, midi }] */
export function readLine(text) {
  const out = [];
  let beat = 0;
  let open = null;
  for (const word of text.replaceAll("|", " ").trim().split(/\s+/)) {
    if (word === "-") {
      if (open) open.dur += 0.5;
    } else if (word === "_") open = null;
    else {
      const m = /^([A-G])([#b]?)(\d)$/.exec(word);
      if (!m) throw new Error(`Not a note: ${word}`);
      open = { beat, dur: 0.5, midi: PITCH[LETTERS.indexOf(m[1])] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + 12 * (Number(m[3]) + 1) };
      out.push(open);
    }
    beat += 0.5;
  }
  return out;
}
export const barsIn = (text) => text.split("|").length;
