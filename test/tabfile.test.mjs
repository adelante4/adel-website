// A solo from a tab or a score: Guitar Pro and MusicXML files read into notes with string and fret, bar lines and chords.
// What the Guitar Pro files hold is written in tools/build-tab-fixtures.py. In Guitar Pro, string 1 is the high E.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as AT from "../assets/js/vendor/alphatab/alphaTab.core.min.mjs";
import { tabKind, chordName, readTab, chartOfTab } from "../assets/js/transcribe/tabfile.js";
import { soloFrom } from "../assets/js/transcribe/solo.js";
import { fingering } from "../assets/js/transcribe/hands.js";
import { backing } from "../assets/js/transcribe/band.js";
import { makeZip } from "../assets/js/metronome/zip.js";

const file = (name) => new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
const near = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);
// Standard tuning, string 1 to 6 as Guitar Pro counts them.
const OPEN = [64, 59, 55, 50, 45, 40];
// line.gp5 as [string, fret] for each quarter note at 120 BPM. The last note of bar 4 is tied over, then a rest.
const LINE = [[3, 7], [2, 6], [2, 10], [1, 8], [1, 7], [2, 8], [3, 9], [4, 12], [4, 10], [3, 9], [2, 8], [1, 7], [2, 11], [2, 10]];

/** A MusicXML part. `transpose` is the chromatic step of a transposing instrument. */
const xml = (measures, { name = "Tenor Saxophone", transpose = null, beats = 4, tempo = 120, tab = "" } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1"><work><work-title>Score line</work-title></work>
<part-list><score-part id="P1"><part-name>${name}</part-name></score-part></part-list><part id="P1">
${measures.map((m, i) => `<measure number="${i + 1}">${i ? "" : `<attributes><divisions>2</divisions><time><beats>${beats}</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef>${tab}${transpose == null ? "" : `<transpose><chromatic>${transpose}</chromatic></transpose>`}</attributes><direction><sound tempo="${tempo}"/></direction>`}${m}</measure>`).join("\n")}
</part></score-partwise>`;
const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** A note as MusicXML: "E5" or "C#6", with its length in eighths. Also gives the MIDI number of what is written. */
const written = (name) => 12 * (Number(name.slice(-1)) + 1) + STEP[name[0]] + (name[1] === "#" ? 1 : 0);
const note = (name, eighths = 2, more = "") => `<note>${name ? `<pitch><step>${name[0]}</step>${name[1] === "#" ? "<alter>1</alter>" : ""}<octave>${name.slice(-1)}</octave></pitch>` : "<rest/>"}<duration>${eighths}</duration>${more}</note>`;
const harmony = (root, kind) => `<harmony><root><root-step>${root[0]}</root-step>${root[1] === "b" ? "<root-alter>-1</root-alter>" : ""}</root><kind>${kind}</kind></harmony>`;
const bytes = (text) => new TextEncoder().encode(text);

test("a file says what it is", () => {
  assert.equal(tabKind(file("line.gp5").subarray(0, 1024), "anything"), "gp");
  assert.equal(tabKind(bytes(xml([note("C4", 8)])).subarray(0, 1024), "x"), "xml");
  assert.equal(tabKind(bytes('<?xml version="1.0"?>\n<!-- a long comment -->'), "solo.musicxml"), "xml");
  assert.equal(tabKind(bytes("BCFZ...."), "old.gpx"), "gp");
  const zip = new Uint8Array([0x50, 0x4b, 3, 4, 0, 0, 0, 0]);
  assert.equal(tabKind(zip, "Four on Six.gp"), "gp");
  assert.equal(tabKind(zip, "solo.mxl"), "xml");
  assert.equal(tabKind(zip, "weimar.zip"), "", "a zip of solos stays a zip");
  assert.equal(tabKind(bytes("MThd...."), "solo.mid"), "");
  assert.equal(tabKind(bytes("RIFF....WAVE"), "take.wav"), "");
});

test("chord names become the chords the band knows", () => {
  const same = { "Dm7": "Dm7", "D-7": "Dm7", "Dmin7": "Dm7", "G7": "G7", "G7(b9)": "G7alt", "G7♭9": "G7alt", "G7alt": "G7alt", "G13": "G13", "G9": "G9", "C△7": "Cmaj7", "CM7": "Cmaj7", "Cmaj7": "Cmaj7",
    "C7M": "Cmaj7", "Cmaj9": "Cmaj7", "C": "Cmaj", "C6": "C6", "Cmaj6": "C6", "Bø": "Bm7b5", "B⍉": "Bm7b5", "Bm7b5": "Bm7b5", "B°7": "Bdim7", "B○": "Bdim7", "Bdim": "Bdim7", "F#m7/B": "F#m7", "Bbm6": "Bbm6", "Ebm9": "Ebm9",
    "A7sus4": "Asus4", "Am": "Am", "AmMaj": "Am", "E7#11": "E7#11", "E+7": "E7alt", "Db7": "Db7", "C#m7": "Dbm7" };
  for (const [name, want] of Object.entries(same)) assert.equal(chordName(name), want, name);
  for (const none of ["", "N.C.", "Bbnone", "Intro", null]) assert.equal(chordName(none), null, String(none));
});

test("Guitar Pro: the notes sound when and where the tab says", () => {
  const read = readTab(AT, file("line.gp5"));
  assert.equal(read.title, "Tab line"); assert.equal(read.player, "Simulated player"); assert.equal(read.beats, 4); assert.equal(read.swing, false);
  const guitar = read.tracks.find((k) => k.name === "Jazz Guitar");
  assert.deepEqual(guitar.notes.map((n) => n.midi), LINE.map(([s, f]) => OPEN[s - 1] + f));
  assert.deepEqual(guitar.notes.map((n) => [n.s + 1, n.f]), LINE, "string and fret as written");
  guitar.notes.forEach((n, i) => near(n.t, i * 0.5));
  near(guitar.notes.at(-1).len, 1, 0.01); // a quarter tied to a quarter
  assert.deepEqual(read.bars, [0, 2, 4, 6]);
  assert.equal(read.tracks.find((k) => k.name === "Drums").drums, true);
});

test("Guitar Pro: only a six-string guitar in standard tuning brings its places", () => {
  const read = readTab(AT, file("line.gp5"));
  const bass = read.tracks.find((k) => k.name === "Bass"), drop = read.tracks.find((k) => k.name === "Drop D");
  assert.deepEqual(bass.notes.map((n) => n.midi), [38, 43, 36, 33]);
  assert.ok(bass.notes.every((n) => n.s == null));
  assert.deepEqual(drop.notes.map((n) => [n.midi, n.s]), [[38, undefined]]);
  // The bass line moves up to the neck of the guitar, and the page says so.
  const low = soloFrom(read, read.tracks.indexOf(bass));
  assert.equal(low.octaves, 1); assert.equal(low.written, 0);
});

test("the solo of a tab keeps its places, and the fingering plays them", () => {
  const read = readTab(AT, file("line.gp5")), solo = soloFrom(read);
  assert.equal(solo.tracks.find((k) => k.i === solo.track).name, "Jazz Guitar");
  assert.ok(!solo.tracks.some((k) => k.name === "Drums"));
  assert.equal(solo.written, LINE.length);
  // Half a second of silence, then bar 1.
  assert.deepEqual(solo.bars, [0.5, 2.5, 4.5, 6.5]);
  solo.notes.forEach((n, i) => near(n.t, 0.5 + i * 0.5));
  const way = fingering(solo.notes);
  assert.deepEqual(way.map((g) => [g.s + 1, g.f]), LINE);
  // The same notes with no places: the page chooses, and not all the same. The check above would mean nothing otherwise.
  const free = fingering(solo.notes.map(({ s, f, ...n }) => n));
  assert.ok(free.some((g, i) => g.s + 1 !== LINE[i][0]), "the tab differs from the page's own choice");
  // The player still moves a note.
  assert.equal(fingering(solo.notes, { 0: 3 })[0].s, 3);
  assert.equal(fingering(solo.notes, { 0: 3 })[0].f, 12);
});

test("a tab that goes above the neck of the page keeps the places of the rest", () => {
  // Ten notes at the 5th to 14th fret of the high E string, then six from the 16th fret up. A MIDI line this high moves down an octave as a whole.
  const notes = Array.from({ length: 16 }, (_, i) => ({ t: i / 2, len: 0.4, midi: 64 + 5 + i + (i > 9 ? 1 : 0), vel: 80, s: 0, f: 5 + i + (i > 9 ? 1 : 0) }));
  const tab = soloFrom({ tracks: [{ name: "Lead", channel: 0, drums: false, notes }], bars: [0, 2, 4, 6], beats: 4, grid: true });
  assert.equal(tab.octaves, 0);
  assert.deepEqual(tab.notes.slice(0, 10).map((n) => [n.midi, n.s, n.f]), notes.slice(0, 10).map((n) => [n.midi, 0, n.f]));
  // The six high notes sound an octave lower and the page places them.
  assert.deepEqual(tab.notes.slice(10).map((n) => [n.midi, n.s]), notes.slice(10).map((n) => [n.midi - 12, undefined]));
  assert.equal(tab.moved, 6); assert.equal(tab.written, 10);
  const bare = soloFrom({ tracks: [{ name: "Lead", channel: 0, drums: false, notes: notes.map(({ s, f, ...n }) => n) }], bars: [0, 2, 4, 6], beats: 4 });
  assert.equal(bare.octaves, -1); assert.equal(bare.moved, 0); // the same notes with no places: the whole line an octave down
});

test("Guitar Pro: the triplet feel and a repeat are played", () => {
  const read = readTab(AT, file("swing.gp5")), [guitar] = read.tracks;
  assert.equal(read.swing, true);
  assert.equal(guitar.notes.length, 26, "two bars of 13 notes, twice");
  // Eighths at 120 BPM with the triplet feel: on the beat, then two thirds of a beat later.
  [0, 1 / 3, 0.5, 0.5 + 1 / 3, 1, 1 + 1 / 3].forEach((t, i) => near(guitar.notes[i].t, t));
  near(guitar.notes[13].t, 4); // the repeat starts after two bars
  assert.deepEqual(guitar.notes.slice(13).map((n) => [n.midi, n.s, n.f]), guitar.notes.slice(0, 13).map((n) => [n.midi, n.s, n.f]));
  assert.deepEqual(read.bars, [0, 2, 4, 6]);
});

test("the chords in a tab make the chart for the band", () => {
  const read = readTab(AT, file("line.gp5")), solo = soloFrom(read), chart = chartOfTab(read, solo);
  assert.deepEqual(chart.bars.map((b) => [b.t, b.n, b.chords.join(" ")]), [[0.5, 4, "Dm7"], [2.5, 4, "G7"], [4.5, 4, "Cmaj7"], [6.5, 4, "A7alt"]]);
  near(chart.bpm, 120); near(chart.end, 8.5); assert.equal(chart.feel, "even"); assert.equal(chart.title, "Tab line");
  // The band plays it, from the first bar line on.
  const band = backing(chart, chart.feel);
  near(Math.min(...band.map((e) => e.t)), 0.5, 0.06);
  assert.ok(band.filter((e) => e.part === "bass").length >= 4);
  // A solo that comes in at bar 3 starts there: the two bars of rest before it are not played.
  const late = { ...read, tracks: [{ ...read.tracks[0], notes: read.tracks[0].notes.filter((n) => n.t >= 4) }] }, cut = soloFrom(late);
  near(cut.notes[0].t, 0.5); assert.deepEqual(cut.bars, [0.5, 2.5]);
  assert.deepEqual(chartOfTab(late, cut).bars.map((b) => b.chords.join(" ")), ["Cmaj7", "A7alt"]);
  assert.equal(chartOfTab(readTab(AT, file("swing.gp5")), solo), null, "no chords, no band");
});

test("MusicXML: a tenor sax part sounds a ninth lower than it is written", () => {
  const names = [["E5", 2], ["G5", 1], ["B5", 1], ["D6", 2], ["C#6", 2], [null, 2], ["A5", 2], ["F#5", 6]];
  const m = (k) => names.slice(...k).map(([n, e]) => note(n, e)).join("");
  const text = xml([harmony("E", "minor-seventh") + m([0, 4]), harmony("A", "dominant") + m([4, 7]), harmony("D", "major-seventh") + m([7, 8])], { transpose: -14, beats: 3, tempo: 90 });
  const read = readTab(AT, bytes(text)), [sax] = read.tracks;
  assert.equal(read.title, "Score line"); assert.equal(read.beats, 3);
  assert.deepEqual(sax.notes.map((n) => n.midi), names.filter(([n]) => n).map(([n]) => written(n) - 14));
  // An eighth at 90 BPM is a third of a second.
  [0, 2, 3, 4, 6, 10, 12].forEach((eighths, i) => near(sax.notes[i].t, eighths / 3));
  assert.deepEqual(read.bars, [0, 2, 4]);
  assert.ok(sax.notes.every((n) => n.s == null), "no tab, so the page chooses the places");
  const solo = soloFrom(read), chart = chartOfTab(read, solo);
  assert.equal(solo.written, 0);
  // The chords are written for the tenor too: E minor on the page is D minor in the room.
  assert.deepEqual(chart.bars.map((b) => b.chords.join(" ")), ["Dm7", "G7", "Cmaj7"]);
  assert.equal(chart.feel, "waltz");
});

test("MusicXML: a packed file (mxl) reads the same", async () => {
  const text = xml([note("C4", 4) + note("E4", 4), note("G4", 8)]);
  const container = '<?xml version="1.0"?><container><rootfiles><rootfile full-path="score.xml" media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>';
  const packed = makeZip([{ name: "META-INF/container.xml", data: bytes(container) }, { name: "score.xml", data: bytes(text) }]);
  assert.equal(tabKind(packed.subarray(0, 1024), "solo.mxl"), "xml");
  assert.deepEqual(readTab(AT, packed).tracks[0].notes.map((n) => [n.t, n.midi]), [[0, 60], [1, 64], [2, 67]]);
});

test("Guitar Pro 7: the same solo in the newer format reads the same", () => {
  const old = file("line.gp5"), score = AT.importer.ScoreLoader.loadScoreFromBytes(old, new AT.Settings());
  const now = new AT.exporter.Gp7Exporter().export(score, new AT.Settings());
  assert.equal(tabKind(now.subarray(0, 1024), "line.gp"), "gp");
  const pick = (r) => r.tracks[0].notes.map((n) => [n.t, n.midi, n.s, n.f]);
  assert.deepEqual(pick(readTab(AT, now)), pick(readTab(AT, old)));
});

test("a file that is not a tab says so", () => {
  assert.throws(() => readTab(AT, bytes("not a score at all")), /cannot be read/);
  assert.throws(() => readTab(AT, file("line.gp5").subarray(0, 300)), /cannot be read/);
  assert.throws(() => soloFrom(readTab(AT, bytes(xml([note(null, 8)])))), /no notes/);
});
