// A solo as notes: the MIDI reader, the single line, the phrases, the notes that are due round a loop, and the hands on the neck.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isMidi, readMidi, readSolo, oneLine, onGrid, onNeck, phrases, placeOf, due } from "../assets/js/transcribe/solo.js";
import { fingering, placesOf, motion, OPEN, TOP_FRET, pressAt, stringAt } from "../assets/js/transcribe/hands.js";
import { randomFrom } from "../tools/player/person.mjs";
import { midiFile } from "./helpers/midi.mjs";

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);

test("MIDI: times follow the changes of tempo", () => {
  // Two beats at 120, then 60 BPM.
  const f = midiFile({ tempos: [[0, 500000], [960, 1000000]], tracks: [{ name: "Solo", channel: 0, notes: [[0, 240, 60], [480, 480, 62], [960, 480, 64], [1440, 480, 65]] }] });
  assert.ok(isMidi(f));
  const [t] = readMidi(f).tracks;
  assert.deepEqual(t.notes.map((n) => n.t), [0, 0.5, 1, 2]);
  assert.deepEqual(t.notes.map((n) => n.len), [0.25, 0.5, 1, 1]);
  assert.deepEqual(t.notes.map((n) => n.midi), [60, 62, 64, 65]);
});

test("MIDI: running status and note-ons without velocity read the same", () => {
  const o = { tracks: [{ name: "Solo", channel: 3, notes: [[0, 240, 60], [240, 240, 60], [480, 100, 67]] }] };
  assert.deepEqual(readMidi(midiFile({ ...o, running: true })), readMidi(midiFile(o)));
});

test("MIDI: bar lines come from the meter", () => {
  const f = midiFile({ meter: [3, 4], tracks: [{ name: "Solo", channel: 0, notes: Array.from({ length: 9 }, (_, i) => [i * 480, 480, 60 + i]) }] });
  const m = readMidi(f);
  assert.equal(m.beats, 3);
  assert.deepEqual(m.bars, [0, 1.5, 3]);
  assert.deepEqual(readSolo(f).bars, [0, 1.5, 3]);
});

test("a solo taken from a record does not get the bars of the file", () => {
  const { r } = randomFrom(4);
  let tick = 0;
  const notes = Array.from({ length: 60 }, () => [(tick += 60 + Math.floor(r() * 300)), 60, 60 + Math.floor(r() * 12)]);
  const f = midiFile({ tracks: [{ name: "Melody", channel: 0, notes }] });
  assert.equal(onGrid(readMidi(f).tracks[0].notes), false);
  assert.deepEqual(readSolo(f).bars, []);
});

test("a damaged file says so and does not hang", () => {
  assert.throws(() => readMidi(new Uint8Array(20)), /not a MIDI file/);
  const f = midiFile({ tracks: [{ name: "Solo", channel: 0, notes: [[0, 240, 60], [480, 240, 62]] }] });
  for (let n = 14; n < f.length; n++) { try { readSolo(f.slice(0, n)); } catch (e) { assert.match(e.message, /no notes|not a MIDI/); } }
  assert.throws(() => readSolo(midiFile({ tracks: [] })), /no notes/);
});

test("the solo is found between the band, and drums are never the solo", () => {
  const line = Array.from({ length: 16 }, (_, i) => [i * 240, 200, 60 + (i % 7)]);
  const f = midiFile({ tracks: [
    { name: "Bass", channel: 1, notes: line.map(([t, l, m]) => [t, l, m - 24]) },
    { name: "Piano", channel: 2, notes: [0, 960, 1920].flatMap((t) => [60, 64, 67].map((m) => [t, 900, m])) },
    { name: "Drums", channel: 9, notes: line },
    { name: "Tenor", channel: 0, notes: line },
  ] });
  const s = readSolo(f);
  assert.equal(s.tracks.find((k) => k.i === s.track).name, "Tenor");
  assert.ok(!s.tracks.some((k) => k.name === "Drums"));
  assert.equal(readSolo(f, 1).notes.length, 3, "another track, as one line");
  assert.equal(readSolo(f, 1).left, 6);
});

test("one line: the top note of a chord stays and notes do not overlap", () => {
  const out = oneLine([{ t: 0, len: 2, midi: 60 }, { t: 0.01, len: 1, midi: 67 }, { t: 1, len: 1, midi: 62 }]);
  assert.deepEqual(out.map((n) => [n.t, n.midi]), [[0, 67], [1, 62]]);
  near(out[0].t + out[0].len, 1);
});

test("a long silence before the first note goes away", () => {
  const s = readSolo(midiFile({ tracks: [{ name: "Melody", channel: 0, notes: [[9600, 200, 60], [9840, 200, 62]] }] }));
  near(s.notes[0].t, 0.5); near(s.notes[1].t, 0.75);
});

test("a line outside the neck moves by octaves", () => {
  const n = (...m) => m.map((midi) => ({ midi }));
  assert.deepEqual(onNeck(n(50, 60)), { notes: n(50, 60), by: 0, moved: 0 });
  assert.deepEqual(onNeck(n(28, 40)), { notes: n(40, 52), by: 12, moved: 0 });
  assert.deepEqual(onNeck(n(72, 84)), { notes: n(60, 72), by: -12, moved: 0 });
  const wide = onNeck(n(30, 60, 62, 64, 90));
  assert.ok(wide.notes.every((k) => k.midi >= 40 && k.midi <= 79) && wide.moved > 0);
});

test("phrases: cut at the rests, not at every breath", () => {
  const line = [];
  for (const start of [0.5, 4, 8]) for (let i = 0; i < 6; i++) line.push({ t: start + i * 0.25, len: 0.2, midi: 60 });
  const p = phrases(line);
  assert.deepEqual(p.map((k) => k.label), ["Phrase 1", "Phrase 2", "Phrase 3"]);
  for (const k of p) assert.equal(line.filter((n) => n.t >= k.a && n.t < k.b).length, 6);
  assert.equal(phrases(line.slice(0, 1)).length, 1);
});

test("the notes that are due round a loop: each one once, in time, whatever the steps", () => {
  const { r } = randomFrom(7);
  for (let k = 0; k < 60; k++) {
    let t = 0;
    const notes = Array.from({ length: 40 }, () => ({ t: (t += 0.05 + r() * 0.4), len: 0.3 }));
    const a = r() * 4, loop = { a, b: a + 0.3 + r() * 3 }, start = r() * loop.b, end = start + 12;
    // What a listener expects, note by note: walk along and wrap at the end of the loop.
    const want = [];
    for (let u = start, at = start; u < end; ) {
      const stop = Math.min(loop.b, at + (end - u));
      notes.forEach((n, i) => { if (n.t >= at && n.t < stop) want.push([i, u + n.t - at]); });
      u += stop - at; at = loop.a;
    }
    const got = [];
    for (let u = start; u < end; ) { const to = Math.min(end, u + r() * 1.5); got.push(...due(notes, loop, u, to)); u = to; }
    got.sort((x, y) => x.u - y.u);
    assert.deepEqual(got.map((g) => g.i), want.map((w) => w[0]));
    got.forEach((g, i) => { near(g.u, want[i][1], 1e-9); near(placeOf(g.u, loop), notes[g.i].t, 1e-9); assert.ok(notes[g.i].t + g.len <= loop.b + 1e-9); });
  }
  assert.deepEqual(due([{ t: 1, len: 1 }, { t: 2, len: 1 }], null, 1, 2).map((g) => g.i), [0]);
});

test("the fingering sounds every note, within the reach of a hand", () => {
  const { r } = randomFrom(3);
  for (let k = 0; k < 20; k++) {
    let t = 0, midi = 60;
    const notes = Array.from({ length: 80 }, () => { midi = Math.max(40, Math.min(79, midi + Math.round((r() - 0.5) * 10))); return { t: (t += 0.08 + r() * 0.3), len: 0.1, midi }; });
    fingering(notes).forEach((g, i) => {
      assert.equal(OPEN[g.s] + g.f, notes[i].midi);
      assert.ok(g.f <= TOP_FRET && (g.f === 0 ? g.k === 0 : g.k >= 1 && g.k <= 4 && g.f >= g.p - 1 && g.f <= g.p + 4));
    });
  }
});

test("a scale in one position keeps the hand still", () => {
  // Two octaves of G major from the third fret: the first scale in any method book.
  const g = fingering([43, 45, 47, 48, 50, 52, 54, 55, 57, 59, 60, 62, 64, 66, 67].map((midi, i) => ({ t: i * 0.2, len: 0.2, midi })));
  assert.ok(Math.max(...g.map((k) => k.p)) - Math.min(...g.map((k) => k.p)) <= 1);
});

test("a moved note stays on its string and the rest still sounds right", () => {
  const notes = [60, 62, 64, 65, 67].map((midi, i) => ({ t: i * 0.3, len: 0.3, midi }));
  for (const { s } of placesOf(64)) {
    const g = fingering(notes, { 2: s });
    assert.equal(g[2].s, s);
    g.forEach((k, i) => assert.equal(OPEN[k.s] + k.f, notes[i].midi));
  }
});

test("while a note sounds, its finger is on its string behind its fret and the pick is at the string when it starts", () => {
  const { r } = randomFrom(5);
  let t = 0, midi = 60;
  const notes = Array.from({ length: 120 }, () => { midi = Math.max(41, Math.min(79, midi + Math.round((r() - 0.5) * 9))); return { t: (t += 0.09 + r() * 0.3), len: 0.12, midi }; });
  const way = fingering(notes), m = motion(way);
  for (const rate of [0.4, 1]) for (const g of way) {
    if (g.k) { const [x, y, down, on] = m.tips(g.on + 1e-6, rate).o[g.k - 1]; near(x, pressAt(g.f), 5e-4); near(y, stringAt(g.s, x), 5e-4); near(down, 1, 0.02); assert.ok(on); }
    assert.ok(Math.abs(m.pick(g.on, rate)[0] - stringAt(g.s, 0.15)) < 0.005);
  }
});
