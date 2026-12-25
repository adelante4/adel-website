import { test } from "node:test";
import assert from "node:assert/strict";
import * as C from "../assets/js/transcribe/collection.js";
import { readSolo, readMidi, topLine } from "../assets/js/transcribe/solo.js";
import { backing } from "../assets/js/transcribe/band.js";
import { makeZip } from "../assets/js/metronome/zip.js";
import { midiFile } from "./helpers/midi.mjs";
import { zipFile } from "./helpers/zip.mjs";
import { trioSolo, trioFiles } from "./helpers/trio.mjs";

const small = midiFile({ tracks: [{ name: "", channel: 0, notes: [[0, 400, 60, 80], [480, 400, 64, 80]] }] });
const text = (b) => new TextDecoder().decode(b);

test("a packed zip and a stored zip open, without folders and the files a Mac adds", async () => {
  const long = "abc ".repeat(5000);
  for (const zip of [zipFile({ "a/": "", "a/x.txt": long, "__MACOSX/a/._x.txt": "no" }), makeZip([{ name: "a/x.txt", data: new TextEncoder().encode(long) }])]) {
    assert.ok(C.isZip(zip));
    const files = await C.openZip(new Blob([zip]));
    assert.deepEqual(files.map((f) => f.name), ["a/x.txt"]);
    assert.equal(text(await files[0].read()), long);
  }
});

test("a broken zip says so", async () => {
  const zip = zipFile({ "x.mid": small });
  await assert.rejects(C.openZip(new Blob([zip.subarray(0, zip.length - 30)])), /cannot be read/);
  await assert.rejects(C.openZip(new Blob([new Uint8Array(100)])), /cannot be read/);
  await assert.rejects(C.readCollection(await C.openZip(new Blob([zipFile({ "x.txt": "hi" })])), "x.zip"), /no MIDI/);
});

test("names from file names", () => {
  assert.deepEqual(C.fromName("d/ArtPepper_InAMellowTone_FINAL.mid"), { player: "Art Pepper", title: "In A Mellow Tone" });
  assert.deepEqual(C.fromName("J.J.Johnson_Yesterdays_FINAL.mid").title, "Yesterdays");
  assert.deepEqual(C.fromName("ChuBerry_BodyAndSoul-2_FINAL.mid"), { player: "Chu Berry", title: "Body And Soul, solo 2" });
  assert.deepEqual(C.fromName("my take 3.midi"), { player: "", title: "my take 3" });
});

test("a collection in the layout of the Jazz Trio Database: names, search and tunes", async () => {
  const solo = trioSolo({ bars: 8 });
  const zip = zipFile({ ...trioFiles("a", "Autumn Leaves", "Ann Example", 1961, solo), ...trioFiles("b", "Nobody's Tune", "Bo Sample", 1999, solo), "trio/c/piano_midi.mid": "not midi" });
  const { name, items } = await C.readCollection(await C.openZip(new Blob([zip])), "x.zip");
  assert.equal(name, "Jazz Trio Database");
  assert.deepEqual(items.map((k) => [k.title, k.player, k.year, k.record]), [["Autumn Leaves", "Ann Example", 1961, "Invented"], ["Nobody's Tune", "Bo Sample", 1999, "Invented"]]);
  assert.deepEqual(C.findSolos(items, "leaves ann").map((k) => k.title), ["Autumn Leaves"]);
  assert.deepEqual(C.findSolos(items, "1999").map((k) => k.title), ["Nobody's Tune"]);
  assert.deepEqual(C.findSolos(items, "", true).map((k) => k.title), ["Autumn Leaves"]);
});

test("titles as records write them name the tune", () => {
  for (const [title, name] of [["Autumn Leaves (take 1)", /Autumn Leaves/], ["Stella by Starlight - alternate take", /Stella/], ["The Days of Wine and Roses", /Days of Wine/], ["Take the A Train", /A" Train/], ["Green Dolphin Street", /Green Dolphin/], ["St. Louis Blues", /St\.? Louis/]])
    assert.match(C.tuneOf(title)?.name ?? "none", name, title);
  assert.equal(C.tuneOf("Nardis"), null);
});

test("the changes go under a solo in another key, from the middle of the form", () => {
  for (const [first, up] of [[0, 0], [16, 0], [5, 3], [24, 7]]) {
    const solo = trioSolo({ first, up }), read = readSolo(solo.midi), grid = C.gridOf(solo.beats, { title: "Autumn Leaves", player: "Ann", meter: 4 });
    assert.equal(grid.lines.length, 41);
    const chart = C.chartFrom(grid, solo.midi, read);
    assert.ok(chart, `from bar ${first + 1}, up ${up}`);
    const roots = [0, 5, 10, 3, 9, 2, 7, 7, 0, 5, 10, 3, 9, 2, 7, 7, 9, 2, 7, 7, 0, 5, 10, 3].map((r) => (r + up) % 12);
    const PC = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, "F#": 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
    const said = chart.bars.map((b) => PC[/^[A-G][b#]?/.exec(b.chords[0])[0]]);
    for (let i = 0; i < 40; i++) { const j = (first + i) % 32; if (j < 24) assert.equal(said[i], roots[j], `bar ${i + 1}`); }
    assert.ok(Math.abs(chart.bars[1].t - chart.bars[0].t - 2) < 0.011);
    const band = backing(chart), bass = band.filter((e) => e.part === "bass");
    assert.ok(band.length > 200);
    assert.ok(Math.abs(bass[0].t - chart.bars[0].t) < 0.03, "the bass is there on the first beat");
  }
});

test("no changes when they do not fit, or when the tune is not known", () => {
  const solo = trioSolo({}), read = readSolo(solo.midi), ask = (title) => C.chartFrom(C.gridOf(solo.beats, { title, player: "", meter: 4 }), solo.midi, read);
  assert.equal(ask("Nardis"), null);
  assert.equal(ask("Cherokee"), null);
  assert.equal(ask("So What"), null);
});

test("the melody in two hands, without the left hand's chords", () => {
  const solo = trioSolo({ bars: 16 });
  assert.deepEqual(topLine(readMidi(solo.midi).tracks[0].notes).map((n) => n.midi), solo.line);
});
