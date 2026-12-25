// How the sampled guitar plays a row of notes.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fingering, OPEN, TOP_FRET } from "../assets/js/transcribe/hands.js";
import { recording, touch, LAST } from "../assets/js/transcribe/touch.js";

const line = (midis, step, len) => midis.map((midi, i) => ({ midi, t: i * step, len, vel: 90 }));
const play = (notes) => touch(notes, fingering(notes));

test("every place on the neck has a recording, and the file is there", () => {
  OPEN.forEach((open, s) => {
    for (let midi = open - 12; midi <= open + TOP_FRET + 12; midi++)
      for (const again of [false, true]) {
        const r = recording(midi, s, again), onNeck = midi >= open && midi <= open + LAST;
        assert.ok(r.open + r.fret + r.shift === midi);
        if (onNeck) assert.ok(Math.abs(r.shift) <= 2);
        assert.ok(fs.existsSync(new URL(`../assets/transcribe/guitar/${r.open}-${r.fret}.mp3`, import.meta.url)));
      }
  });
  assert.equal(recording(49, 5).fret, 10); // low E, fret 9 was not recorded
  assert.equal(recording(64.3, 1).fret, 5);
});

test("a repeated note takes turns between two recordings", () => {
  assert.deepEqual(play(line([60, 60, 60, 62, 60], 0.3, 0.3)).map((f) => f.again), [false, true, false, false, false]);
  assert.notEqual(recording(60, 2, true).fret, recording(60, 2).fret);
});

test("a line is joined, a rest stays a rest", () => {
  const [a, b] = play([{ midi: 60, t: 0, len: 0.2, vel: 90 }, { midi: 67, t: 0.25, len: 0.2, vel: 90 }, { midi: 60, t: 2, len: 0.2, vel: 90 }]);
  assert.equal(a.hold, 0.25);
  assert.equal(b.hold, 0.2);
});

test("a fast line has slurs, never two in a row and never over a leap; a slow line has none", () => {
  const fast = play(line([60, 62, 64, 65, 67, 69, 67, 65, 64, 62], 0.1, 0.1));
  assert.ok(fast.some((f) => f.slur));
  assert.ok(fast.every((f, i) => !i || !(f.slur && fast[i - 1].slur)));
  assert.ok(!play(line([60, 62, 64, 65], 0.4, 0.4)).some((f) => f.slur));
  assert.ok(!play(line([48, 60, 72, 60, 48], 0.1, 0.1)).some((f) => f.slur));
});

test("the notes of a chord ring together until the next one", () => {
  const [a, b, c] = play([{ midi: 52, t: 0, len: 0.5, vel: 90 }, { midi: 59, t: 0.005, len: 0.5, vel: 90 }, { midi: 64, t: 0.55, len: 0.5, vel: 90 }]);
  assert.ok(a.hold === 0.55 && Math.abs(b.hold - 0.545) < 1e-9 && c.hold === 0.5);
  assert.ok(!b.slur);
});

test("harder notes are louder, and no note is lost", () => {
  const g = (vel) => play([{ midi: 60, t: 0, len: 1, vel }])[0].gain;
  assert.ok(g(20) > 0.3 && g(60) > g(20) && g(120) > g(60));
});
