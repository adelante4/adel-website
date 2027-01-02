// Reads the chords of a tune that a player adds: typed bars, or a link from iReal Pro. Pure code.
import { parseIReal } from "../../assets/js/songs/ireal.js?v=20270102c";
import { parseChord, cleanChord } from "../../assets/js/metronome/chords.js?v=20270102c";

/** The many ways to write a chord, as one that the band knows. "" when it is not a chord. */
export function plainChord(text) {
  const t = text.trim().replace(/♭/g, "b").replace(/♯/g, "#").replace(/∆/g, "Δ").replace(/^H/, "B").replace(/\/[A-G][#b]?$/, "");
  const m = /^([A-Ga-g])([#b]?)(.*)$/.exec(t);
  if (!m) return "";
  const q = m[3].replace(/[()\s]/g, "");
  const kind =
    /^(maj7|maj9|M7|Δ7?|\^7?|maj13|ma7|j7)$/.test(q) ? "maj7" : /^(6|69|6\/9|maj6)$/.test(q) ? "6" : /^(|maj|M)$/.test(q) ? "maj" : /^(m7b5|-7b5|min7b5|ø7?|h7?)$/.test(q) ? "m7b5" : /^(dim7?|°7?|o7?)$/.test(q) ? "dim7"
    : /^(m|min|-|mi)$/.test(q) ? "m" : /^(m6|-6|min6|m69)$/.test(q) ? "m6" : /^(m|min|-|mi)(7|9|11|13)$/.test(q) ? "m7" : /^(mmaj7|-maj7|mM7|-Δ7?|-\^7?)$/.test(q) ? "m6" : /sus/.test(q) ? "sus4" : /^(7|9|13)$/.test(q) ? q : /^7#11$/.test(q) ? "7#11" : /^(7|9|13|\+7?|aug7?|alt|7alt).*/.test(q) ? "7alt" : null;
  return kind === null ? "" : cleanChord(m[1].toUpperCase() + m[2] + kind, "");
}
/** The signs after the root as the player typed them, without a bass note: "G7(b9)/B" gives "7♭9". */
export const typedKind = (text) => text.trim().replace(/^[A-Ha-h][#b♭♯]?/, "").replace(/\/[A-G][#b♭♯]?$/, "").replace(/[()\s]/g, "").replace(/b/g, "♭").replace(/#/g, "♯").replace(/∆/g, "Δ").slice(0, 10);
/** The key from the chords: the last chord, when it can be a home, else the first. */
export function nameKey(form) {
  const flat = form.flat();
  const home = [flat.at(-1), flat[0]].map(parseChord).find((c) => c && /^(maj7|6|maj|m7|m6|m|m9)$/.test(c.quality)) ?? parseChord(flat[0]);
  const minor = /^m(?!aj)/.test(home.quality);
  return `${["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"][home.root]}${minor ? "m" : ""}`;
}
/** @returns {{ form: string[][], kinds?: Record<string, string>, name?: string, bpm?: number, band?: string } | { error: string }} */
export function readChart(text) {
  const t = text.trim();
  if (!t) return { error: "Write the chords first." };
  if (/^irealb(ook)?:/i.test(t) || t.includes("irealb://")) {
    try {
      const [song] = parseIReal(t).songs;
      if (!song?.form?.length) throw new Error();
      if ((song.beats ?? 4) !== 4) return { error: "Only tunes in 4/4 for now." };
      return { form: song.form.slice(0, 64).map((b) => b.slice(0, 2).map((c) => plainChord(c) || cleanChord(c))), name: song.title ?? song.name, bpm: song.bpm || 0, band: /bossa|samba|latin|even/i.test(song.style ?? "") ? "bossa" : /ballad/i.test(song.style ?? "") ? "ballad" : "swing" };
    } catch {
      return { error: "This iReal Pro link did not open. Copy the whole link, or type the chords." };
    }
  }
  const form = [];
  const kinds = {};
  const typed = [];
  const wrong = [];
  // What a band chart has beside its chords: rehearsal letters, the metre, jumps and words. A repeat is written out.
  const plain = t.replace(/\b(D\.?\s?[SC]\.?(\s+al\s+(Coda|Fine))?|To Coda|Coda|Fine|Solos?|Intro|Verse|Bridge|Ending)(?![\w#])/gi, " ").replace(/\b[34]\/4\b/g, " ").replace(/\[[A-Z]\d?\]/g, " ").replace(/(^|\n|\|)\s*[A-Z]\d?\s*:(?!\|)/g, "$1 ").replace(/\(\s*(N\.?C\.?)\s*\)/gi, "$1").replace(/[‖]/g, "||");
  const open = plain.replace(/\|\s*:([^:]*?):\s*\|/g, (_, part) => `| ${part} | ${part} |`);
  const bars = open.replace(/\|\||\[|\]/g, "|").split(/[|\n]/).map((b) => b.replace(/^:|:$/g, "").trim()).filter(Boolean);
  for (const bar of bars) {
    const words = bar.split(/[\s,]+/).filter((w) => w && !/^\/+$/.test(w));
    if (!words.length) continue;
    if (words.length === 1 && /^(%|-|x)$/.test(words[0])) {
      if (!form.length) return { error: "The first bar needs a chord." };
      form.push([...form.at(-1)]);
      typed.push([...typed.at(-1)]);
      continue;
    }
    if (words.length === 1 && /^N\.?C\.?$/i.test(words[0]) && form.length) {
      // No chord: the band stays on the one before.
      form.push([form.at(-1).at(-1)]);
      typed.push([typed.at(-1).at(-1)]);
      continue;
    }
    if (words.length > 2 && bars.length === 1) return { error: "Put a line | between the bars." };
    if (words.length > 2) wrong.push(`bar ${form.length + 1} has ${words.length} chords, and two is the most for now`);
    const chords = words.map(plainChord);
    typed.push(words.map(typedKind));
    // One sign for a chord when it is asked without its bar. A chord that was typed in two ways gets the plain one.
    words.forEach((w, i) => (chords[i] ? (kinds[chords[i]] = (kinds[chords[i]] ?? typedKind(w)) === typedKind(w) ? typedKind(w) : null) : wrong.push(`bar ${form.length + 1}: I do not know the chord "${w}"`)));
    form.push(chords);
  }
  // All of it at once, so that nobody has to try again for each bar.
  if (wrong.length) return { error: ["Please change:", ...wrong.slice(0, 8).map((w) => w[0].toUpperCase() + w.slice(1)), ...(wrong.length > 8 ? [`And ${wrong.length - 8} more`] : [])].join("\n") };
  if (form.length < 4) return { error: "A tune needs four bars or more." };
  if (form.length > 64) return { error: "64 bars is the most for now." };
  return { form, typed, kinds: Object.fromEntries(Object.entries(kinds).filter(([, k]) => k !== null)) };
}
