// The band under a solo: chords read from the database's spelling, bar lines that follow the record, and what is played on them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chartOf, clockOf, backing, changes, chordAt, feelsFor, FEELS } from "../assets/js/transcribe/band.js";
import { readMidi, readSolo, idOf } from "../assets/js/transcribe/solo.js";
import { restore } from "../assets/js/transcribe/core.js";
import { chordFrom } from "../tools/build-changes.mjs";
import { midiFile } from "./helpers/midi.mjs";

// Four bars that get slower, a silent one first, and a bar of two beats at the end.
const KEPT = { title: "T", player: "P", beats: 4, feel: "swing", span: 8000, from: -500, bars: "2000 2000 2400 2800 1400", chords: "-|Dm7 G7|C6||2:F7" };
const SOLO = { span: 8, notes: [{ t: 0.5 }] };
const chart = chartOf(KEPT, SOLO);

test("chords as the database writes them", () => {
  const want = { "Bb-7": "Bbm7", Ebj7: "Ebmaj7", "Ebj7911#": "Ebmaj7", "Am7b5": "Am7b5", D79b: "D7alt", "C7911#": "C7#11", Fsus7913: "Fsus4", Eo7: "Edim7", "G+7": "G7alt", "C-69": "Cm6", C69: "C6", "F-7/Bb": "Bbsus4", "C/G": "Cmaj", F: "Fmaj", "F-": "Fm", G7913: "G13", A79: "A9", NC: null };
  for (const [from, to] of Object.entries(want)) assert.equal(chordFrom(from), to, from);
});

test("the bars stand on the clock of the page and follow the record", () => {
  assert.deepEqual(chart.bars.map((b) => +b.t.toFixed(3)), [0, 2, 4, 6.4, 9.2]);
  assert.deepEqual(chart.bars.map((b) => b.chords), [[null], ["Dm7", "G7"], ["C6"], ["C6"], ["F7"]]);
  const clock = clockOf(chart);
  assert.equal(+clock(6).toFixed(3), 3);
  assert.equal(+clock(10).toFixed(3), 5.2);
  assert.equal(+clock(17).toFixed(3), 9.9, "a bar of two beats keeps the length of its beats");
});

test("notes at another speed have no chart", () => {
  assert.equal(chartOf(KEPT, { ...SOLO, span: 8.5 }), null);
  assert.equal(chartOf(undefined, SOLO), null);
});

test("the chords by name, in another key, and which one sounds", () => {
  assert.deepEqual(changes(chart, 2).map((c) => [+c.t.toFixed(2), c.name]), [[2, "Em7"], [3, "A7"], [4, "D6"], [9.2, "G7"]]);
  assert.deepEqual(chordAt(changes(chart), 3.2), { now: "G7", next: "C6" });
  assert.deepEqual(chordAt(changes(chart), 1), { now: "", next: "Dm7" });
});

test("in every style the bass starts each new chord on its root, and nothing plays before the first chord but the drums", () => {
  const roots = [[4, 0], [9.2, 5]];
  for (const f of feelsFor(4)) {
    const all = backing(chart, f.id);
    assert.ok(all.some((e) => e.part === "groove" && e.t < 1.9), `${f.id}: drums count in`);
    assert.ok(!all.some((e) => e.part !== "groove" && e.t < 1.4), `${f.id}: no harmony before the first chord`);
    assert.ok(all.every((e) => e.t > 0 && e.len > 0 && e.t < chart.end + 0.05), f.id);
    for (const [t, root] of roots) assert.ok(all.some((e) => e.part === "bass" && Math.abs(e.t - t) < 0.06 && e.midi % 12 === root), `${f.id}: root at ${t}`);
  }
  assert.deepEqual(backing(chart, "swing"), backing(chart, "swing"), "the same music each time");
});

test("a meter with no drum pattern gets piano and bass", () => {
  assert.equal(feelsFor(3)[0].id, "waltz");
  const nine = backing({ ...chart, beats: 9, bars: chart.bars.map((b) => ({ ...b, n: 9 })) });
  assert.ok(nine.length && !nine.some((e) => e.part === "groove"));
});

test("a solo is known by its notes, and the list holds none", () => {
  const { solos } = JSON.parse(readFileSync("assets/transcribe/changes.json", "utf8"));
  assert.ok(Object.keys(solos).length > 400);
  for (const s of Object.values(solos)) {
    assert.deepEqual(Object.keys(s), ["title", "player", "beats", "feel", "span", "from", "bars", "chords"]);
    assert.equal(s.bars.split(" ").length, s.chords.split("|").length, s.title);
    assert.ok(FEELS.some((f) => f.id === s.feel));
  }
  const file = (up) => midiFile({ tracks: [{ name: "Melody", channel: 0, notes: [60, 62, 64].map((m, i) => [i * 480, 400, m + up]) }] });
  assert.equal(readSolo(file(0)).id, idOf(readMidi(file(0)).tracks[0].notes));
  assert.notEqual(readSolo(file(0)).id, readSolo(file(1)).id);
});

test("a file with 40320 ticks a beat is not film time", () => {
  const { tracks } = readMidi(midiFile({ ppq: 40320, tracks: [{ name: "Melody", channel: 0, notes: [[40320, 40320, 60]] }] }));
  assert.equal(tracks[0].notes[0].t, 0.5);
});

test("a session keeps the band, and a broken one gets the defaults", () => {
  assert.equal(restore({ band: { on: false, feel: "bossa", solo: 0 } }).band.on, false);
  assert.deepEqual(restore({ band: { solo: "x", bass: 7 } }).band, { on: true, feel: null, solo: 1, chords: 0.6, bass: 1, groove: 0.6 });
});
