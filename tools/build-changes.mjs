// Writes assets/transcribe/changes.json: the bar lines and chords of the solos in the Weimar Jazz Database, for the band under a solo.
//
//   node --no-warnings tools/build-changes.mjs <wjazzd.db> <folder with the MIDI files>
//
// Both come from https://jazzomat.hfm-weimar.de/ (Weimar Jazz Database, ODbL). The MIDI files keep their names; links() in
// assets/js/solos/core.js has their address. The clock of a MIDI file is not quite the clock of the database, so each bar line
// is moved to the clock of the file, by the notes around it. Only bar lines, chords, title and feel are written, never a note.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readMidi, idOf } from "../assets/js/transcribe/solo.js";
import { cleanChord, parseChord } from "../assets/js/metronome/chords.js";

// Tunes that the database calls swing and that the record plays with even eighths.
const EVEN = new Set(["Maiden Voyage"]);
const pc = (name) => parseChord(name).root;

/** A chord as the database writes it ("Bb-7", "Ebj7911#", "F-7/Bb") as the nearest chord the band can play. "NC" gives null. */
export function chordFrom(text) {
  const m = /^([A-G][b#]?)([^/]*)(?:\/([A-G][b#]?))?$/.exec(text);
  if (!m) return null;
  const [, root, q, over] = m, minor = q.startsWith("-"), up = over ? (pc(over) - pc(root) + 12) % 12 : 0;
  // A minor chord over its fourth, or a major one over its second, is a suspended chord on the bass note.
  if ((minor && up === 5) || (/^(6|j?7.*)?$/.test(q) && up === 2)) return cleanChord(`${over}sus4`);
  const quality =
    q.startsWith("sus") ? "sus4" :
    q === "m7b5" ? "m7b5" :
    q.startsWith("o") ? "dim7" :
    q === "-" ? "m" :
    /^-(6|j7)/.test(q) ? "m6" :
    /^-79/.test(q) ? "m9" :
    minor ? "m7" :
    q.startsWith("j7") ? "maj7" :
    q.startsWith("6") ? "6" :
    q === "" || q === "+" || q === "+j7" ? "maj" :
    /alt|9b|9#|13b|^\+7/.test(q) ? "7alt" :
    /11#/.test(q) ? "7#11" :
    /13/.test(q) ? "13" :
    q === "79" ? "9" : "7";
  return cleanChord(root + quality, null);
}

const feelOf = (s, beats) => {
  if (EVEN.has(s.title)) return "even";
  if (beats === 3) return "waltz";
  if (/LATIN/.test(s.rhythmfeel)) return "bossa";
  if (/FUNK/.test(s.rhythmfeel)) return "funk";
  if (s.rhythmfeel === "BALLAD" || s.avgtempo < 72) return "ballad";
  return s.rhythmfeel === "TWOBEAT" ? "two" : "swing";
};

/** The bars of a solo: when each starts (in the database), how many beats it has, and the chord of each half. */
function barsOf(rows) {
  const bars = [];
  for (const r of rows) {
    if (!bars.length || bars.at(-1).bar !== r.bar) bars.push({ bar: r.bar, beats: [] });
    bars.at(-1).beats.push(r);
  }
  const count = {};
  for (const b of bars) count[b.beats.length] = (count[b.beats.length] ?? 0) + 1;
  const usual = Number(Object.keys(count).sort((a, b) => count[b] - count[a])[0]);
  const gap = (i) => (rows[i + 1].onset - rows[i].onset);
  let now = null;
  const out = bars.map((b, i) => {
    const edge = i === 0 || i === bars.length - 1, n = edge ? usual : b.beats.length;
    const t = i === 0 ? b.beats[0].onset - (b.beats[0].beat - 1) * gap(0) : b.beats[0].onset;
    const sounding = Array.from({ length: n }, (_, k) => {
      const c = b.beats.find((r) => r.beat === k + 1)?.chord;
      if (c) now = chordFrom(c);
      return now;
    });
    return { t, n, chords: [...new Set([sounding[0], sounding[Math.ceil(n / 2)] ?? sounding[0]])] };
  });
  const last = bars.at(-1).beats, end = last[0].onset + usual * gap(rows.length - 2);
  return { bars: out, usual, end };
}

async function main(dbFile, folder) {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(dbFile, { readOnly: true });
  const solos = {}, left = [];
  for (const s of db.prepare("select s.*, i.filename_sv f from solo_info s join transcription_info i using (melid) order by melid").all()) {
    const file = path.join(folder, `${s.f.trim().replace(/\.sv$/, "")}.mid`);
    if (!fs.existsSync(file)) { left.push(`${s.performer}, ${s.title}: no MIDI file`); continue; }
    const notes = readMidi(new Uint8Array(fs.readFileSync(file))).tracks[0].notes;
    const melody = db.prepare("select onset, pitch from melody where melid = ? order by onset").all(s.melid);
    if (notes.length !== melody.length || notes.some((n, i) => n.midi !== melody[i].pitch)) { left.push(`${s.performer}, ${s.title}: other notes`); continue; }
    const { bars, usual, end } = barsOf(db.prepare("select onset, bar, beat, chord from beats where melid = ? order by onset").all(s.melid));
    if (usual === 1) { left.push(`${s.performer}, ${s.title}: free time, no bars in the database`); continue; }
    if (!bars.some((b) => b.chords.some(Boolean))) { left.push(`${s.performer}, ${s.title}: no chords in the database`); continue; }
    // From the clock of the database to milliseconds after the first note of the file.
    const lastNote = melody.length - 1, pace = (notes[lastNote].t - notes[0].t) / (melody[lastNote].onset - melody[0].onset);
    const clock = (t) => {
      let i = melody.findIndex((n) => n.onset > t) - 1;
      let at;
      if (i === -1) at = notes[0].t + (t - melody[0].onset) * pace;
      else if (i < -1) at = notes[lastNote].t + (t - melody[lastNote].onset) * pace;
      else at = notes[i].t + ((notes[i + 1].t - notes[i].t) * (t - melody[i].onset)) / (melody[i + 1].onset - melody[i].onset);
      return Math.round((at - notes[0].t) * 1000);
    };
    const at = [...bars.map((b) => clock(b.t)), clock(end)];
    let before = "";
    solos[idOf(notes)] = {
      title: s.title, player: s.performer, beats: usual, feel: feelOf(s, usual), span: Math.round((notes[lastNote].t - notes[0].t) * 1000),
      from: at[0], bars: at.slice(1).map((t, i) => t - at[i]).join(" "),
      // One entry for each bar: empty when the chord goes on, "-" for no chord, "3:" before a bar with another number of beats.
      chords: bars.map((b) => {
        const text = b.chords.map((c) => c ?? "-").join(" "), same = text === before;
        before = b.chords.length > 1 ? "" : text;
        return (b.n === usual ? "" : `${b.n}:`) + (same ? "" : text);
      }).join("|"),
    };
  }
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "../assets/transcribe/changes.json");
  const about = "Bar lines and chords of solos in the Weimar Jazz Database, (c) The Jazzomat Research Project. Made available under the ODbL: https://opendatacommons.org/licenses/odbl/1-0/";
  fs.writeFileSync(out, `{"about":${JSON.stringify(about)},\n"solos":{\n${Object.entries(solos).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n")}\n}}\n`);
  console.log(`${Object.keys(solos).length} solos, ${(fs.statSync(out).size / 1024).toFixed(0)} KB. Left out:\n${left.join("\n")}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(...process.argv.slice(2));
