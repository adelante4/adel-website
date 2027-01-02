import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { pickTake } from "../assets/js/metronome/takes.js";

const dir = new URL("../assets/audio/inst/doublebass/", import.meta.url);
const bass = JSON.parse(readFileSync(new URL("manifest.json", dir)));

test("Without strengths the nearest pitch plays", () => {
  const notes = [{ midi: 40 }, { midi: 44.1 }, { midi: 48 }];
  assert.equal(pickTake(notes, 45), notes[1]);
  assert.equal(pickTake(notes, 20), notes[0]);
});

test("A repeated bass note is another take each time, and a harder one a harder recording", () => {
  const turns = new Map();
  const play = (midi, force) => pickTake(bass.notes, midi, { from: bass.from, force, turns });
  const four = [1, 2, 3, 4].map(() => play(38, 0.95).file);
  assert.equal(new Set(four).size, 4);
  assert.deepEqual([0.3, 0.7, 1].map((f) => play(38, f).layer), [0, 1, 2]);
  for (let m = 24; m < 60; m++) for (const f of [0.1, 0.7, 1]) assert.ok(Math.abs(play(m, f).midi - m) < 3.5, `note ${m}`);
});

test("Every recording of the double bass is there", () => {
  assert.equal(bass.notes.length, 129);
  for (const n of bass.notes) assert.ok(existsSync(new URL(n.file, dir)), n.file);
});
