// A solo from a tab or a score: says if a file is Guitar Pro or MusicXML, and turns what alphaTab reads into tracks of notes with string and fret, bar lines and chords. Pure code.
// alphaTab is handed in, so this module loads without it.
import { parseChord, formatChord, transposeChord } from "../metronome/chords.js?v=20261225w";
import { OPEN } from "./hands.js?v=20261225w";

const TICKS = 960; // alphaTab counts 960 ticks to a quarter note
const text = (b) => new TextDecoder("utf-8", { fatal: false }).decode(b);
const plain = (s) => String(s ?? "").replace(/\u00a0/g, " ").trim(); // alphaTab writes some spaces as ones that do not break

/**
 * "gp" for a Guitar Pro file, "xml" for MusicXML, else "". `head` is the start of the file, 1 KB is enough.
 * Guitar Pro 7 and packed MusicXML are zip files, so only their name tells them from a zip of solos.
 */
export function tabKind(head, name = "") {
  const zip = head.length > 3 && head[0] === 0x50 && head[1] === 0x4b;
  if (zip) return /\.gp$/i.test(name) ? "gp" : /\.mxl$/i.test(name) ? "xml" : "";
  const start = text(head.subarray(0, 1024));
  if (/^.FICHIER GUITAR PRO/.test(start) || /^BCF[ZS]/.test(start)) return "gp";
  if (/<score-(partwise|timewise)[\s>]/.test(start) || (/^\uFEFF?\s*<\?xml/.test(start) && /\.(musicxml|xml)$/i.test(name))) return "xml";
  return "";
}

// "G7(b9)/D", "D-7", "C△7" and "Bø" as the band knows them: "G7alt", "Dm7", "Cmaj7", "Bm7b5". Null for a name that is no chord.
export function chordName(name) {
  const s = String(name ?? "").trim().replace(/♭/g, "b").replace(/♯/g, "#");
  const m = /^([A-G][#b]?)(.*)$/.exec(s);
  if (!m) return null;
  const q = m[2].replace(/\/[A-G][#b]?$/, "").replace(/[()\s,]/g, "");
  if (/^(none|n\.?c\.?)$/i.test(q)) return null;
  const has = (re) => re.test(q);
  let quality;
  if (has(/ø|⍉|^(m|min|mi|-)7b5/)) quality = "m7b5";
  else if (has(/^(°|○|o|dim)/)) quality = "dim7";
  else if (has(/sus/)) quality = "sus4";
  else if (has(/^(m(?!aj)|min|mi(?!n)|-)/)) quality = has(/6/) && !has(/7/) ? "m6" : has(/9|11|13/) ? "m9" : has(/^(m|min|mi|-)7/) ? "m7" : "m";
  else if (has(/^(maj|Maj|MAJ|MA|Ma|M|△|Δ|\^)/) || has(/^(7|9|11|13)M/)) quality = has(/7|9|13|△|Δ|\^/) ? "maj7" : has(/6/) ? "6" : "maj";
  else if (has(/^(7|9|11|13|\+7|aug7)/)) quality = has(/alt|b9|#9|b13|#5|b5|\+/) ? "7alt" : has(/#11/) ? "7#11" : has(/13/) ? "13" : has(/^9|^11/) ? "9" : "7";
  else if (has(/^6/)) quality = "6";
  else quality = "maj";
  const c = parseChord(m[1] + quality);
  return c ? formatChord(c) : null;
}

/**
 * Reads a Guitar Pro or MusicXML file. Gives what readMidi gives, and more:
 * { tracks: [{ name, channel, drums, notes }], bars, beats, grid: true, title, player, swing, measures: [{ t, n, chords: [{ at, name }] }], end }.
 * A note of a six-string guitar in standard tuning with no capo also has `s` and `f`: string (0 is the high E) and fret, as written.
 * `measures` are the bars in the order they are played, with the beats in each and the chords written in them (`at` from 0 to 1).
 */
export function readTab(AT, bytes) {
  let score;
  AT.Logger.logLevel = AT.LogLevel.None; // a file it cannot read is said on the page, not in the console
  try { score = AT.importer.ScoreLoader.loadScoreFromBytes(bytes, new AT.Settings()); }
  catch { throw new Error("This file cannot be read. It should be Guitar Pro (gp3, gp4, gp5, gpx, gp) or MusicXML."); }

  // alphaTab plays the score once through, with repeats, ties, grace notes and the triplet feel, and tells what sounds.
  const tempos = [], heard = new Map();
  let shift = 0;
  const hear = {
    addTempo: (tick, bpm) => tempos.push({ tick, bpm }),
    addTickShift: (by) => (shift = by),
    addNote: (track, tick, length, midi, vel) => { if (!heard.has(track)) heard.set(track, []); heard.get(track).push({ tick, length, midi, vel }); },
  };
  const made = new AT.midi.MidiFileGenerator(score, new AT.Settings(), new Proxy(hear, { get: (t, k) => t[k] ?? (() => {}) }));
  made.generate();

  tempos.sort((x, y) => x.tick - y.tick);
  const map = [{ tick: -shift, sec: 0, per: 60 / ((tempos[0]?.bpm || 120) * TICKS) }];
  for (const k of tempos) { const m = map[map.length - 1]; map.push({ tick: k.tick, sec: m.sec + (k.tick - m.tick) * m.per, per: 60 / (k.bpm * TICKS) }); }
  const seconds = (tick) => { let i = map.length - 1; while (i && map[i].tick > tick) i--; return map[i].sec + (tick - map[i].tick) * map[i].per; };

  const played = made.tickLookup.masterBars; // the bars as they are played: { start, end, masterBar }
  const tracks = score.tracks.map((track) => {
    const drums = track.staves.every((st) => st.isPercussion);
    // Where the tab puts each note: bar as played, tick and pitch, for the staves that are a guitar in standard tuning.
    const places = [];
    track.staves.forEach((st) => {
      const tuning = st.stringTuning?.tunings ?? [];
      if (st.isPercussion || st.capo || tuning.length !== 6 || tuning.some((m, i) => m !== OPEN[i])) return;
      for (const p of played) for (const voice of st.bars[p.masterBar.index]?.voices ?? []) for (const beat of voice.beats) for (const n of beat.notes) {
        if (n.isTieDestination || !(n.string >= 1 && n.string <= 6)) continue;
        places.push({ tick: p.start + beat.playbackStart, end: p.end, midi: OPEN[6 - n.string] + n.fret, s: 6 - n.string, f: n.fret, used: false });
      }
    });
    const notes = (heard.get(track.index) ?? []).sort((x, y) => x.tick - y.tick || y.midi - x.midi).map((n) => {
      // The written note with this pitch that is nearest in time. A swung or a grace note sounds a little off its written place.
      let best = null;
      for (const p of places) if (!p.used && p.midi === n.midi && Math.abs(p.tick - n.tick) <= TICKS && (!best || Math.abs(p.tick - n.tick) < Math.abs(best.tick - n.tick))) best = p;
      if (best) best.used = true;
      const t = seconds(n.tick);
      return { t, len: Math.max(0.03, seconds(n.tick + n.length) - t), midi: n.midi, vel: Math.max(1, Math.min(127, n.vel)), beat: (n.tick + shift) / TICKS, ...(best ? { s: best.s, f: best.f } : {}) };
    });
    return { name: plain(track.name), channel: track.playbackInfo.primaryChannel, drums, notes };
  });

  const measures = played.map((p) => {
    const mb = p.masterBar, long = p.end - p.start, chords = [];
    for (const track of score.tracks) for (const st of track.staves) for (const voice of st.bars[mb.index]?.voices ?? []) for (const beat of voice.beats) {
      const name = beat.hasChord ? chordName(beat.chord?.name) : null;
      // A part for a horn in B flat names its chords in the key it is written in. The band needs them as they sound.
      if (name) chords.push({ at: beat.playbackStart / long, name: transposeChord(name, st.displayTranspositionPitch || 0) });
    }
    chords.sort((x, y) => x.at - y.at);
    return { t: seconds(p.start), n: (long / TICKS) * (mb.timeSignatureDenominator / 4), chords: chords.filter((c, i) => !i || c.at - chords[i - 1].at > 1e-6) };
  });
  const first = score.masterBars.find((m) => !m.isAnacrusis) ?? score.masterBars[0];
  return {
    tracks, bars: measures.map((m) => m.t), beats: first?.timeSignatureNumerator ?? 4, grid: true,
    title: plain(score.title), player: plain(score.artist), swing: score.masterBars.some((m) => m.tripletFeel > 0),
    measures, end: played.length ? seconds(played[played.length - 1].end) : 0,
  };
}

/**
 * The chart for the band from the chords written in the file, on the clock of the page, or null when it names fewer than two.
 * `read` is what readTab gives and `solo` what soloFrom makes of it. A bar takes one chord, or two that share it.
 */
export function chartOfTab(read, solo) {
  const { measures, beats } = read;
  if (measures.reduce((s, m) => s + m.chords.length, 0) < 2) return null;
  let last = null;
  const bars = measures.map((m) => {
    const a = m.chords.findLast((c) => c.at < 0.02)?.name ?? last, b = m.chords.findLast((c) => c.at >= 0.4)?.name ?? m.chords.findLast((c) => c.at >= 0.02)?.name ?? a;
    last = b;
    return { t: m.t + solo.shift, n: Math.round(m.n * 1000) / 1000, chords: a === b ? [a] : [a, b] };
  }).filter((b) => b.t >= -1e-6);
  if (bars.length < 2) return null;
  const end = read.end + solo.shift, count = bars.reduce((s, b) => s + b.n, 0), bpm = (count * 60) / (end - bars[0].t);
  return { title: read.title || solo.name || "This file", player: read.player, beats, bpm, end, own: true, feel: beats === 3 ? "waltz" : read.swing ? (bpm < 80 ? "ballad" : "swing") : "even", bars };
}
