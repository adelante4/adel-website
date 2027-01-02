// Reads the chords of a tune that a player adds: typed bars, or a link from iReal Pro. Pure code.
import { parseIReal } from "../../assets/js/songs/ireal.js?v=20270102b";
import { parseChord, cleanChord } from "../../assets/js/metronome/chords.js?v=20270102b";

/** The many ways to write a chord, as one that the band knows. "" when it is not a chord. */
export function plainChord(text) {
  const t = text.trim().replace(/♭/g, "b").replace(/♯/g, "#").replace(/\/[A-G][#b]?$/, "");
  const m = /^([A-Ga-g])([#b]?)(.*)$/.exec(t);
  if (!m) return "";
  const q = m[3].replace(/[()\s]/g, "");
  const kind =
    /^(maj7|maj9|M7|Δ7?|\^7?|maj13|ma7|j7)$/.test(q) ? "maj7" : /^(6|69|6\/9|maj6)$/.test(q) ? "6" : /^(|maj|M)$/.test(q) ? "maj" : /^(m7b5|-7b5|min7b5|ø7?|h7?)$/.test(q) ? "m7b5" : /^(dim7?|°7?|o7?)$/.test(q) ? "dim7"
    : /^(m|min|-|mi)$/.test(q) ? "m" : /^(m6|-6|min6|m69)$/.test(q) ? "m6" : /^(m|min|-|mi)(7|9|11|13)$/.test(q) ? "m7" : /^(mmaj7|-maj7|mM7|-Δ7?|-\^7?)$/.test(q) ? "m6" : /sus/.test(q) ? "sus4" : /^(7|9|13)$/.test(q) ? q : /^7#11$/.test(q) ? "7#11" : /^(7|9|13|\+7?|aug7?|alt|7alt).*/.test(q) ? "7alt" : null;
  return kind === null ? "" : cleanChord(m[1].toUpperCase() + m[2] + kind, "");
}
/** The key from the chords: the last chord, when it can be a home, else the first. */
export function nameKey(form) {
  const flat = form.flat();
  const home = [flat.at(-1), flat[0]].map(parseChord).find((c) => c && /^(maj7|6|maj|m7|m6|m|m9)$/.test(c.quality)) ?? parseChord(flat[0]);
  const minor = /^m(?!aj)/.test(home.quality);
  return `${["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"][home.root]}${minor ? "m" : ""}`;
}
/** @returns {{ form: string[][], name?: string, bpm?: number, band?: string } | { error: string }} */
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
  const bars = t.replace(/\|\||\[|\]/g, "|").split(/[|\n]/).map((b) => b.trim()).filter(Boolean);
  for (const bar of bars) {
    const words = bar.split(/[\s,]+/).filter((w) => w && w !== "/");
    if (words.length === 1 && /^(%|-|x)$/.test(words[0])) {
      if (!form.length) return { error: "The first bar needs a chord." };
      form.push([...form.at(-1)]);
      continue;
    }
    if (words.length > 2) return { error: bars.length === 1 ? "Put a line | between the bars." : `Bar ${form.length + 1} has ${words.length} chords. Two is the most for now.` };
    const chords = words.map(plainChord);
    const bad = words[chords.indexOf("")];
    if (bad) return { error: `Bar ${form.length + 1}: "${bad}" is not a chord I know.` };
    form.push(chords);
  }
  if (form.length < 4) return { error: "A tune needs four bars or more." };
  if (form.length > 64) return { error: "64 bars is the most for now." };
  return { form };
}
