// Chord symbols the way a chart writes them: short, with a triangle, a minus, a circle. Pure code.
// A chord is either one of the page's own ("Bbm7") or written as in iReal Pro ("Bb-7/Eb").
const OWN = { maj7: "Δ7", maj: "", m7: "–7", m9: "–9", m6: "–6", m: "–", m7b5: "ø7", dim7: "°7", sus4: "7sus" };
const FLATS = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const SHARPS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const pretty = (s) => s.replace(/b/g, "♭").replace(/#/g, "♯");
export const pitch = (name) => (LETTER[name[0]] + (name[1] === "#" ? 1 : name[1] === "b" ? 11 : 0)) % 12;

/** The name of a note in a key. A minor or a diminished chord leads up, so its root takes the sharp more often. */
function spell(n, { flats, major }, up) {
  if (flats) return n === 6 && up ? "F#" : FLATS[n];
  if (n === 3 || n === 10) return major === 11 || (major === 4 && up) ? SHARPS[n] : FLATS[n];
  return n === 8 && !up ? "Ab" : SHARPS[n];
}

/** The kind of a chord, after its root, as a chart writes it. */
function kindOf(q) {
  if (Object.hasOwn(OWN, q)) return OWN[q];
  return pretty(q.replace(/^-/, "–").replace("^", "Δ").replace(/^h/, "ø").replace(/^o/, "°"));
}

/**
 * "Bb-7/Eb" to { root: "B♭", kind: "–7", bass: "E♭" }, moved by `shift` semitones into `key` (from keyAt).
 * A chart that is not moved keeps its own spelling, unless `respell` asks for the spelling of the key.
 * Null when the text is not a chord.
 */
export function symbol(text, shift = 0, key = keyAt("C"), respell = false) {
  const m = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?/.exec(text ?? "");
  if (!m) return null;
  const up = /^(dim|o|h|-(?!6)|m(?!aj|6))/.test(m[2]);
  const move = (name) => pretty(shift || respell ? spell((((pitch(name) + shift) % 12) + 12) % 12, key, up) : name);
  return { root: move(m[1]), kind: kindOf(m[2]), bass: m[3] ? move(m[3]) : "" };
}

/** About how wide a chord is, in ems of its root, with the sizes that the chart gives to the kind and the bass note. */
export function widthOf({ root, kind, bass }) {
  const em = (text) => [...text].reduce((n, c) => n + (/[♭♯Δ]/.test(c) ? 0.68 : 0.6), 0);
  return em(root) + 0.68 * em(kind) + (bass ? 0.7 * em(`/${bass}`) : 0);
}

/** A name with flats and sharps as a chart prints them: "bVI in Bbm" to "♭VI in B♭m", "Lydian #2" to "Lydian ♯2". */
export const signs = (text) => text.replace(/([A-G])b/g, "$1♭").replace(/(?<![a-z])b(?=[iv\d])/gi, "♭").replace(/#/g, "♯");

const WITH_SHARPS = [7, 2, 9, 4, 11]; // G D A E B

/** A key such as "Ebm", moved by `shift` semitones: its name, and how its notes are spelled. */
export function keyAt(text, shift = 0) {
  const m = /^([A-G][#b]?)(m?)/.exec(text) ?? ["", "C", ""];
  const n = (((pitch(m[1]) + shift) % 12) + 12) % 12;
  const major = (n + (m[2] ? 3 : 0)) % 12; // a minor key has the signature of the major key above it
  const flats = !WITH_SHARPS.includes(major);
  return { name: pretty(shift ? (flats ? FLATS : SHARPS)[n] : m[1]) + m[2], flats, major };
}
