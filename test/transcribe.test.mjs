// The transcribe page's pure logic: loop, marks, bars, speed, the trainer, the view, peaks and the note hint.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fmt, youtubeId, setPoint, loopJump, playFrom, snapRate, stepRate, neighbour, markLoop, loopView, clampView, zoomAt, followView,
  markPoint, addBar, scaleLoop, shiftLoop, snapTime, cameRound, trainerRate, tempoOf, pitchText, notesText, restore, saveLoop, sameLoop, onLoop, stepLoop, loopRows, pianoKeys, DEFAULTS } from "../assets/js/transcribe/core.js";
import { buildPeaks, columns } from "../assets/js/transcribe/peaks.js";
import { noteLevels, topNotes, noteName } from "../assets/js/transcribe/spectrum.js";

test("time text", () => {
  assert.equal(fmt(0), "0:00.00");
  assert.equal(fmt(65.432), "1:05.43");
  assert.equal(fmt(-3), "0:00.00");
});

test("YouTube ids from every link shape", () => {
  const id = "dQw4w9WgXcQ";
  for (const u of [`https://www.youtube.com/watch?v=${id}`, `https://youtu.be/${id}?t=42`, `https://www.youtube.com/watch?list=x&v=${id}&t=1s`,
    `https://www.youtube.com/embed/${id}`, `https://youtube.com/shorts/${id}`, `https://music.youtube.com/watch?v=${id}`, id]) {
    assert.equal(youtubeId(u), id, u);
  }
  assert.equal(youtubeId("https://open.spotify.com/track/abc"), null);
  assert.equal(youtubeId(""), null);
});

test("loop points stay in order and inside the recording", () => {
  assert.deepEqual(setPoint({ a: 2, b: 5, on: true }, "a", 7, 10), { a: 5, b: 7, on: true });
  assert.deepEqual(setPoint({ a: 2, b: 5, on: true }, "b", 99, 10), { a: 2, b: 10, on: true });
  assert.deepEqual(setPoint({ a: 2, b: 5, on: true }, "a", -1, 10), { a: 0, b: 5, on: true });
});

test("A and B from the playhead: a new start past the end begins a new loop", () => {
  assert.deepEqual(markPoint({ a: 0, b: 0, on: true }, "a", 12, 100), { a: 12, b: 12, on: true });
  assert.deepEqual(markPoint({ a: 12, b: 12, on: true }, "b", 16, 100), { a: 12, b: 16, on: true });
  assert.deepEqual(markPoint({ a: 12, b: 16, on: true }, "a", 14, 100), { a: 14, b: 16, on: true });
  assert.deepEqual(markPoint({ a: 12, b: 16, on: true }, "a", 30, 100), { a: 30, b: 30, on: true });
  assert.deepEqual(markPoint({ a: 12, b: 16, on: true }, "b", 8, 100), { a: 8, b: 12, on: true });
});

test("a double tap makes one bar line", () => {
  assert.deepEqual(addBar([2, 4], 6), [2, 4, 6]);
  assert.deepEqual(addBar([2, 4], 4.1), [2, 4]);
  assert.deepEqual(addBar([4], 2), [2, 4]);
});

test("playback jumps back at the loop end, only when the loop is on", () => {
  const loop = { a: 2, b: 5, on: true };
  assert.equal(loopJump(4.9, loop), null);
  assert.equal(loopJump(5, loop), 2);
  assert.equal(loopJump(6, { ...loop, on: false }), null);
  assert.equal(loopJump(6, { a: 3, b: 3, on: true }), null);
});

test("Play starts at the loop start when the playhead is outside the loop", () => {
  const loop = { a: 2, b: 5, on: true };
  assert.equal(playFrom(0, loop), 2);
  assert.equal(playFrom(3, loop), 3);
  assert.equal(playFrom(5.2, loop), 2);
  assert.equal(playFrom(0, { ...loop, on: false }), 0);
});

test("speed steps: 5% for files, the player's list for YouTube", () => {
  assert.equal(snapRate(0.63), 0.65);
  assert.equal(snapRate(9), 1.5);
  assert.equal(stepRate(1, -1), 0.95);
  const yt = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
  assert.equal(snapRate(0.65, yt), 0.75);
  assert.equal(stepRate(1, -1, yt), 0.75);
  assert.equal(stepRate(0.25, -1, yt), 0.25);
});

test("marks: neighbours and the loop for one mark", () => {
  const marks = [{ id: 2, t: 30 }, { id: 1, t: 10 }, { id: 3, t: 60 }];
  assert.equal(neighbour(marks, 10, 1).id, 2);
  assert.equal(neighbour(marks, 30.2, -1).id, 1);
  assert.equal(neighbour(marks, 45, -1).id, 2);
  assert.equal(neighbour(marks, 70, 1), null);
  assert.deepEqual(markLoop(marks, 1, 90), { a: 10, b: 30, on: true });
  assert.deepEqual(markLoop(marks, 3, 90), { a: 60, b: 90, on: true });
  assert.equal(markLoop(marks, 9, 90), null);
});

test("the view: zoom to loop, zoom at a point, follow the playhead", () => {
  assert.deepEqual(loopView({ a: 10, b: 14 }, 100), [9, 15]);
  assert.deepEqual(loopView({ a: 0, b: 4 }, 100), [0, 5]);
  assert.deepEqual(loopView({ a: 0, b: 0 }, 100), [0, 100]);
  assert.deepEqual(zoomAt([0, 100], 50, 0.5, 100), [25, 75]);
  assert.deepEqual(zoomAt([0, 100], 0, 0.5, 100), [0, 50]);
  assert.deepEqual(zoomAt([25, 75], 50, 4, 100), [0, 100]);
  assert.deepEqual(clampView([-5, 5], 100), [0, 10]);
  const v = [10, 20];
  assert.equal(followView(v, 15, 100), v);
  assert.deepEqual(followView(v, 21, 100), [20, 30]);
});

test("loop tools: half, double, next phrase, snap", () => {
  const loop = { a: 10, b: 14, on: true };
  assert.deepEqual(scaleLoop(loop, 0.5, 100), { a: 10, b: 12, on: true });
  assert.deepEqual(scaleLoop(loop, 2, 100), { a: 10, b: 18, on: true });
  assert.deepEqual(shiftLoop(loop, 1, 100), { a: 14, b: 18, on: true });
  assert.deepEqual(shiftLoop(loop, -1, 100), { a: 6, b: 10, on: true });
  assert.deepEqual(shiftLoop({ a: 97, b: 99, on: true }, 1, 100), { a: 98, b: 100, on: true });
  assert.equal(snapTime(10.08, [4, 10, 16], 0.1), 10);
  assert.equal(snapTime(10.3, [4, 10, 16], 0.1), 10.3);
});

test("the speed trainer steps up every few repeats and stops at the target", () => {
  const tr = { on: true, every: 4, step: 0.05, target: 0.8 };
  assert.equal(trainerRate(0.7, 3, tr), 0.7);
  assert.equal(trainerRate(0.7, 4, tr), 0.75);
  assert.equal(trainerRate(0.78, 8, tr), 0.8);
  assert.equal(trainerRate(0.8, 12, tr), 0.8);
  assert.equal(trainerRate(0.7, 4, { ...tr, on: false }), 0.7);
});

test("tempo from tapped bars uses the median bar", () => {
  assert.equal(tempoOf([0, 2, 4, 6.1, 8]), 120);
  assert.equal(tempoOf([3]), null);
  assert.equal(Math.round(tempoOf([0, 1.5, 3], 3)), 120);
});

test("pitch text", () => {
  assert.equal(pitchText(0, 0), "0");
  assert.equal(pitchText(2, 0), "+2");
  assert.equal(pitchText(-1, 15), "-1 +15c");
});

test("peaks: one min and max per column, from the pyramid when zoomed out and from samples when zoomed in", () => {
  const rate = 1000, x = new Float32Array(8000);
  for (let i = 0; i < x.length; i++) x[i] = Math.sin((2 * Math.PI * 5 * i) / rate) * (i < 4000 ? 1 : 0.25);
  const pk = buildPeaks([x], 64);
  const far = columns([x], pk, 0, 8, 8, rate);
  assert.ok(far[1] > 0.95 && far[0] < -0.95, "loud half");
  assert.ok(Math.abs(far[15] - 0.25) < 0.02 && Math.abs(far[14] + 0.25) < 0.02, "quiet half");
  const near = columns([x], pk, 0.05, 0.06, 10, rate);
  assert.ok(near[1] > 0.99, "the crest at 50 ms is drawn from the samples");
  const stereo = buildPeaks([x, x.map((v) => -v)], 64);
  assert.ok(Math.max(...stereo.max) < 0.01, "channels are mixed before the peaks are taken");
});

const tone = (hz, rate, n, partials = [1]) => {
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) partials.forEach((amp, h) => (x[i] += amp * Math.sin((2 * Math.PI * hz * (h + 1) * i) / rate)));
  return x;
};

test("note hint: a pure tone lights its own key", () => {
  const rate = 44100;
  for (const [hz, midi] of [[440, 69], [110, 45], [1046.5, 84], [196, 55]]) {
    const lv = noteLevels([tone(hz, rate, 16384)], rate, 8192, 16384);
    assert.equal(topNotes(lv, 1)[0], midi, `${hz} Hz`);
  }
});

test("note hint: the fundamental wins over its louder overtones, and two notes both show", () => {
  const rate = 44100, n = 16384;
  const guitar = tone(146.83, rate, n, [0.5, 1, 0.8, 0.4, 0.2]);
  assert.equal(topNotes(noteLevels([guitar], rate, n / 2, n), 1)[0], 50);
  const third = tone(261.63, rate, n, [1, 0.5, 0.3]).map((v, i) => v + tone(329.63, rate, n, [1, 0.5, 0.3])[i]);
  assert.deepEqual(topNotes(noteLevels([third], rate, n / 2, n), 2).sort(), [60, 64]);
  assert.deepEqual(topNotes(noteLevels([new Float32Array(n)], rate, n / 2, n), 3), []);
  assert.equal(noteName(61), "C#4");
  assert.equal(noteName(45), "A2");
});

test("notes as text, in time order", () => {
  const text = notesText([{ t: 65, label: "Chorus 1", note: "quartal line\nbar 5" }, { t: 0, label: "Head", note: "" }]);
  assert.equal(text, "0:00.00  Head\n1:05.00  Chorus 1\n    quartal line\n    bar 5");
});

test("a broken saved session falls back to the defaults", () => {
  assert.deepEqual(restore(null), { ...DEFAULTS, trainer: { ...DEFAULTS.trainer }, marks: [], bars: [], loops: [], locks: {} });
  const s = restore({ a: "x", marks: [{ t: 3, label: "A" }, null, { t: NaN }] }, { b: 8 });
  assert.equal(s.a, 0); assert.equal(s.b, 8);
  assert.deepEqual(restore({ locks: { 3: 2, x: 1, 4: 9, 5: "2" } }).locks, { 3: 2 }, "moved notes: only a note number and a string");
  assert.deepEqual(s.marks, [{ id: 1, t: 3, label: "A", note: "" }]);
});

test("a loop has come round when the time falls back by most of the loop", () => {
  const loop = { a: 2, b: 4 };
  assert.equal(cameRound(3.99, 2.01, loop), true);
  assert.equal(cameRound(2.01, 1.9, loop), false); // a step back when the speed changes
  assert.equal(cameRound(3, 3.02, loop), false);
});

test("saved loops: kept in the order of the recording, named, and never twice", () => {
  let loops = saveLoop([], { a: 8, b: 10 });
  loops = saveLoop(loops, { a: 2, b: 4 });
  assert.deepEqual(loops, [{ id: 2, a: 2, b: 4, label: "Loop 2" }, { id: 1, a: 8, b: 10, label: "Loop 1" }]);
  assert.equal(saveLoop(loops, { a: 2.001, b: 4 }), loops, "the same loop");
  assert.equal(saveLoop(loops, { a: 5, b: 5 }), loops, "no length");
  assert.equal(saveLoop([loops[0]], { a: 5, b: 6 })[1].label, "Loop 1", "the first free name");
  assert.equal(sameLoop(loops, { a: 8, b: 10.2 }), null);
});

test("next and previous saved loop go round, and start from where the loop is", () => {
  const loops = [{ id: 7, a: 2, b: 4 }, { id: 3, a: 5, b: 6 }, { id: 9, a: 8, b: 10 }];
  const go = (id, a, b, dir) => stepLoop(loops, id, { a, b }, dir).id;
  assert.equal(go(7, 2, 4, 1), 3);
  assert.equal(go(9, 8, 10, 1), 7);
  assert.equal(go(7, 2, 4, -1), 9);
  assert.equal(go(3, 5.1, 6.2, 1), 9, "an edge that you moved keeps your place");
  assert.equal(go(null, 6.5, 7, 1), 9);
  assert.equal(go(null, 6.5, 7, -1), 3);
  assert.equal(go(null, 0, 0, -1), 9);
  assert.equal(stepLoop([], null, { a: 0, b: 1 }, 1), null);
});

test("you are on a saved loop until the loop leaves it", () => {
  const loops = [{ id: 1, a: 2, b: 4 }, { id: 2, a: 5, b: 6 }];
  assert.equal(onLoop(loops, null, { a: 5, b: 6 }).id, 2);
  assert.equal(onLoop(loops, 1, { a: 2.2, b: 4.1 }).id, 1);
  assert.equal(onLoop(loops, 1, { a: 5, b: 6 }).id, 2, "a match wins over the last one opened");
  assert.equal(onLoop(loops, 1, { a: 7, b: 8 }), null);
  assert.equal(onLoop(loops, 1, { a: 3, b: 3 }), null, "a new start with no end yet");
});

test("saved loops that overlap get a row each", () => {
  const rows = loopRows([{ a: 0, b: 4 }, { a: 1, b: 2 }, { a: 2, b: 3 }, { a: 4, b: 6 }]).map((k) => k.row);
  assert.deepEqual(rows, [0, 1, 1, 0]);
  assert.ok(loopRows(Array.from({ length: 6 }, () => ({ a: 0, b: 1 }))).every((k) => k.row < 3));
});

test("a session from before saved loops opens with none, and broken ones are left out", () => {
  assert.deepEqual(restore({ a: 1, b: 2 }).loops, []);
  assert.deepEqual(restore({ loops: "x" }).loops, []);
  const s = restore({ loops: [{ id: 4, a: 5, b: 6, label: "B" }, null, { a: 3, b: 3 }, { a: 1, b: NaN }, { id: 4, a: 1, b: 2 }] });
  assert.deepEqual(s.loops, [{ id: 1, a: 1, b: 2, label: "" }, { id: 2, a: 5, b: 6, label: "B" }]);
});

test("the piano has every key once, in one row or in two", () => {
  for (const rows of [1, 2]) {
    const keys = pianoKeys(350, 172, rows);
    assert.deepEqual(keys.map((k) => k.m).sort((a, b) => a - b), Array.from({ length: 61 }, (_, i) => 36 + i));
    assert.equal(keys.filter((k) => k.black).length, 25);
    for (const k of keys) assert.ok(k.x >= 0 && k.x + k.w <= 350.001 && k.y >= 0 && k.y + k.h <= 172.001, `${k.m}`);
  }
  const [one, two] = [1, 2].map((rows) => pianoKeys(350, 172, rows));
  assert.equal(two.find((k) => k.m === 72).y, 86, "C5 starts the second row");
  assert.ok(Math.min(...two.map((k) => (k.black ? 99 : k.w))) > 1.6 * one[0].w);
});
