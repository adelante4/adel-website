// A collection of solos: reads a zip file on this device, says what is in it, finds a solo, and gives a solo its bar lines and chords. Pure code.
import { readMidi, isMidi, idOf } from "./solo.js?v=20261225w";
import { layForm } from "./fitform.js?v=20261225w";
import { TOP_100 } from "../metronome/top100.js?v=20261225w";
import { MY_STANDARDS } from "../metronome/standards.js?v=20261225w";

// ---- zip ----
export const isZip = (b) => b.length > 22 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5);

/** The files in a zip: [{ name, read }]. `read` gives the bytes. Only what is asked for gets unpacked. */
export async function openZip(blob) {
  const bad = () => new Error("This zip file cannot be read. Download it again.");
  const tail = new Uint8Array(await blob.slice(Math.max(0, blob.size - 65557)).arrayBuffer()), end = new DataView(tail.buffer);
  let e = tail.length - 22;
  while (e >= 0 && end.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw bad();
  const count = end.getUint16(e + 10, true), size = end.getUint32(e + 12, true), from = end.getUint32(e + 16, true);
  if (from + size > blob.size) throw bad();
  const dir = new Uint8Array(await blob.slice(from, from + size).arrayBuffer()), v = new DataView(dir.buffer), out = [];
  for (let p = 0, i = 0; i < count; i++) {
    if (p + 46 > dir.length || v.getUint32(p, true) !== 0x02014b50) throw bad();
    const how = v.getUint16(p + 10, true), packed = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(dir.subarray(p + 46, p + 46 + n));
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    if (name.endsWith("/") || /(^|\/)(__MACOSX\/|\._)/.test(name)) continue;
    out.push({ name, read: async () => {
      const head = new DataView(await blob.slice(at, at + 30).arrayBuffer()), start = at + 30 + head.getUint16(26, true) + head.getUint16(28, true);
      const part = blob.slice(start, start + packed);
      if (how === 0) return new Uint8Array(await part.arrayBuffer());
      if (how !== 8) throw bad();
      return new Uint8Array(await new Response(part.stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    } });
  }
  return out;
}

// ---- what is in it ----
const text = (b) => new TextDecoder().decode(b);
const inPlace = (name) => name.slice(0, name.lastIndexOf("/") + 1);
/** "ArtPepper_InAMellowTone_FINAL.mid" as words: { player, title }. Another name is a title as it is. */
export function fromName(path) {
  const name = path.slice(path.lastIndexOf("/") + 1).replace(/\.midi?$/i, "").replace(/_FINAL$/, "");
  const words = (s) => s.replace(/([a-z.])([A-Z0-9])/g, "$1 $2").replace(/([A-Z])([A-Z][a-z])/g, "$1 $2").trim();
  const m = /^([A-Z][A-Za-z.]+)_([^_ ]+)$/.exec(name);
  return m ? { player: words(m[1]), title: words(m[2].replace(/-(\d)$/, ", solo $1")) } : { player: "", title: name.replace(/_/g, " ").trim() };
}

/**
 * The solos in a collection: { name, items: [{ title, player, year, record, file, beats }] }, sorted by title. `beats` names the file
 * with the beats, when there is one. `known` is the list in changes.json, which has the names of the Weimar solos. `tell` hears how far it is.
 */
export async function readCollection(files, called, known = {}, tell = () => {}) {
  const midi = files.filter((f) => /\.midi?$/i.test(f.name)), about = new Map(), beats = new Set();
  for (const f of files) {
    if (f.name.endsWith("/metadata.json")) about.set(inPlace(f.name), f);
    if (f.name.endsWith("/beats.csv")) beats.add(inPlace(f.name));
  }
  const items = [];
  let done = 0, weimar = 0, trio = 0;
  const one = async (f) => {
    const place = inPlace(f.name), item = { ...fromName(f.name), file: f.name };
    try {
      if (about.has(place)) {
        const m = JSON.parse(text(await about.get(place).read()).replace(/:\s*NaN\b/g, ": null"));
        Object.assign(item, { title: m.track_name || item.title, player: m.pianist || "", year: Number(m.recording_year) || null, record: m.album_name || "" });
        if (beats.has(place)) { item.beats = `${place}beats.csv`; item.meter = Number(m.time_signature) || 4; trio++; }
      } else {
        const bytes = await f.read();
        if (!isMidi(bytes)) return;
        const mine = known[idOf(readMidi(bytes).tracks[0]?.notes ?? [])];
        if (mine) { weimar++; item.title = mine.title + (/, solo \d$/.exec(item.title)?.[0] ?? ""); item.player = mine.player; }
      }
      items.push(item);
    } catch { /* a file that cannot be read is left out */ }
    if (++done % 100 === 0) tell(done, midi.length);
  };
  const queue = [...midi];
  await Promise.all(Array.from({ length: 24 }, async () => { while (queue.length) await one(queue.shift()); }));
  if (!items.length) throw new Error("There are no MIDI files in it.");
  items.sort((x, y) => x.title.localeCompare(y.title) || x.player.localeCompare(y.player) || (x.year ?? 0) - (y.year ?? 0) || x.file.localeCompare(y.file));
  const name = trio > items.length / 2 ? "Jazz Trio Database" : weimar > items.length / 2 ? "Weimar Jazz Database" : called.replace(/\.zip$/i, "");
  return { name, items };
}

// ---- finding a solo ----
const plain = (s) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9 ]/g, "").replace(/ +/g, " ").trim();
const bare = (s) => plain(s.replace(/\(.*?\)|, solo \d$/g, "").replace(/^\d+\. /, "").replace(/&/g, "and").replace(/[-, ]*\b(alternat\w*|remake|take \d).*$/i, "")).replace(/\b(the|a|an) /g, "");
const SAME = { "no greater love": "there is no greater love", "green dolphin street": "on green dolphin street", "round about midnight": "round midnight", "back home again in indiana": "indiana", "day of wine and roses": "days of wine and roses", "days of wine roses": "days of wine and roses", "stardust": "star dust", "saint louis blues": "st louis blues", "oleo": "i got rhythm", "anthropology": "i got rhythm" };
const TUNES = new Map([...MY_STANDARDS.map((t) => ({ ...t, beats: 4 })), ...TOP_100].map((t) => [bare(t.name), t]));
/** The tune of the top 100 or "My standards" that a title names, with its changes, or null. */
export function tuneOf(title) { const t = bare(title); return TUNES.get(SAME[t] ?? t) ?? null; }

/** The solos that match every word of a search, in the title, the player, the year or the record. */
export function findSolos(items, want = "", standards = false) {
  const words = plain(want).split(" ").filter(Boolean);
  return items.filter((k) => {
    if (standards && !tuneOf(k.title)) return false;
    const all = plain(`${k.title} ${k.player} ${k.year ?? ""} ${k.record ?? ""}`);
    return words.every((w) => all.includes(w));
  });
}

// ---- bar lines and chords ----
/** The bar lines from the beats of a solo: { title, player, beats, lines }. The last line is the end of the last bar. Null without two bars. */
export function gridOf(csv, { title, player, meter }) {
  const rows = csv.trim().split(/\r?\n/).map((r) => r.split(",")), head = rows.shift() ?? [], t = head.indexOf("beats"), k = head.indexOf("metre_auto");
  const beats = rows.map((r) => [Number(r[t]), Number(r[k])]).filter(([a, b]) => Number.isFinite(a) && b > 0);
  const lines = beats.filter((b) => b[1] === 1).map((b) => b[0]);
  if (lines.length < 2) return null;
  // A last bar with all its beats counts too.
  if (beats[beats.length - 1][1] === meter) lines.push(2 * lines[lines.length - 1] - lines[lines.length - 2]);
  return { title, player, beats: meter, lines };
}

/** The chart for the band under such a solo, on the clock of the page, or null when the page has no changes that fit. `read` is what readSolo gives. */
export function chartFrom(grid, bytes, read) {
  const tune = tuneOf(grid.title);
  if (!tune) return null;
  const { lines, beats } = grid, laid = layForm(tune.form, readMidi(bytes).tracks.filter((k) => !k.drums).flatMap((k) => k.notes), lines);
  if (!laid) return null;
  const at = lines.map((t) => t + read.shift), end = at[at.length - 1], bpm = ((lines.length - 1) * beats * 60) / (end - at[0]);
  return {
    title: grid.title, player: grid.player, beats, bpm, end, laid: true, feel: beats === 3 ? "waltz" : bpm < 80 ? "ballad" : "swing",
    bars: laid.chords.map((chords, i) => ({ t: at[i], n: beats, chords })),
  };
}
