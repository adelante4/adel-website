// The pure parts of the simulated player in tools/player: its ears and its hands.
import test from "node:test";
import assert from "node:assert/strict";
import { humanErrors, findTicks, findBeat, secondsAt, meanSd, HUMAN } from "../tools/player/person.mjs";
import { between, gapsIn, strikes, hits, ringing, bassNote, barLength, chordOf } from "../tools/player/ear.mjs";
import { unzip, readWav, readMidi } from "../tools/player/files.mjs";
import { encodeWav } from "../assets/js/metronome/wav.js";
import { makeZip } from "../assets/js/metronome/zip.js";
import { buildMidi } from "../assets/js/metronome/midi.js";
import { ladderMap } from "../assets/js/metronome/overlay.js";
import { compileTimeline, timeAtBeat } from "../assets/js/metronome/timeline.js";
import { mixInto, pluck } from "./helpers/synth.mjs";

const rate = 48000;

test("player: human errors drift from note to note as measured on drummers", () => {
  const beats = Array.from({ length: 20000 }, (_, i) => i);
  const e = humanErrors(beats, 4);
  const { mean, sd } = meanSd(e);
  const link = (lag) => e.slice(lag).reduce((s, x, i) => s + (x - mean) * (e[i] - mean), 0) / (e.length - lag) / sd ** 2;
  assert.ok(Math.abs(sd - HUMAN.sd) < 0.7, `spread ${sd}`);
  for (const [lag, want] of [[1, 0.49], [2, 0.31], [4, 0.13]]) assert.ok(Math.abs(link(lag) - want) < 0.04, `lag ${lag}: ${link(lag)}`);
});

test("player: finds the beat from the sound of a count-in, and knows when it lost the count", () => {
  const x = new Float32Array(rate * 5);
  const spb = 60 / 132;
  for (let b = 0; b < 8; b++) mixInto(x, pluck(900, 0.05, rate, { amp: b % 4 ? 0.3 : 0.6, seed: b + 1 }), (0.4 + b * spb) * rate);
  const ticks = findTicks(x, rate);
  assert.equal(ticks.length, 8);
  const beat = findBeat(ticks, rate, 132);
  assert.ok(Math.abs(beat.at / rate - 0.4) < 0.001);
  assert.equal(findBeat(ticks, rate, 120), null);
  assert.deepEqual(findTicks(new Float32Array(rate), rate), []);
});

test("player: counts through a tempo ladder like the page does", () => {
  const ladder = { step: 10, everyBars: 8, rungs: 4 };
  const tl = compileTimeline(140, ladderMap(ladder, 140, 4, 2));
  for (const b of [0, 7, 8, 40, 41.5, 100, 150]) assert.ok(Math.abs(secondsAt(b, { bpm: 140, countIn: 2, ladder }) - (timeAtBeat(tl, b) - timeAtBeat(tl, 0))) < 1e-9, `beat ${b}`);
});

/** A note with overtones, as from strings. */
function string(midi, seconds, amp = 0.2) {
  const hz = 440 * 2 ** ((midi - 69) / 12);
  return Float32Array.from({ length: Math.round(seconds * rate) }, (_, i) => [1, 0.6, 0.4, 0.25, 0.15].reduce((s, a, h) => s + a * Math.sin((2 * Math.PI * hz * (h + 1) * i) / rate), 0) * amp * Math.exp((-1.5 * i) / rate));
}

test("ear: a chord is told from its neighbours, and an overtone is not taken for a note", () => {
  const sound = (notes) => {
    const x = new Float32Array(rate);
    for (const m of notes) string(m, 1).forEach((v, i) => (x[i] += v));
    return x;
  };
  const g7 = sound([53, 59, 64, 69]); // F B E A
  const c = chordOf("G7");
  const ring = ringing(g7, rate, 0, 0.9);
  assert.ok(c.must.every((n) => ring[n] > 0.3));
  assert.ok(chordOf("Gmaj7").must.some((n) => ringing(g7, rate, 0, 0.9, { own: true })[n] < 0.3), "a G7 is not a Gmaj7");
  assert.ok(ring[0] > 0.2 && ringing(g7, rate, 0, 0.9, { own: true })[0] < 0.05, "C is only an overtone of F");
  for (const m of [28, 33, 40, 47]) assert.equal(bassNote(string(m, 1), rate, 2000, 0.3), m);
});

test("ear: hits are found where they are, and the bar by its length", () => {
  const x = new Float32Array(rate * 4);
  const at = Array.from({ length: 14 }, (_, i) => 4000 + i * 12000);
  at.forEach((t, i) => mixInto(x, pluck(200, 0.1, rate, { amp: i % 7 === 0 ? 0.6 : 0.2 }), t));
  const found = hits(x, rate);
  assert.equal(found.length, 14);
  found.forEach((t, i) => assert.ok(Math.abs(t - at[i]) < rate * 0.004));
  assert.equal(barLength(strikes(x, rate, at), 10), 7);
  assert.ok(strikes(between(x, rate, 20, 50), rate, at).every((v) => v < 0.02));
});

test("ear: a gap in the sound is found, a note that dies away is not one", () => {
  const wave = Float32Array.from({ length: 48000 }, (_, i) => 0.3 * Math.sin(i / 20) * Math.max(0, 1 - i / 40000));
  assert.deepEqual(gapsIn(wave), []);
  wave.fill(0, 9990, 10500);
  assert.deepEqual(gapsIn(wave), [9990]);
});

test("files: a zip, a WAV and a MIDI file are read back", () => {
  const wav = encodeWav([Float32Array.from([0, 0.5, -0.5]), Float32Array.from([0.25, 0, 0])], 44100, 24);
  const w = readWav(Buffer.from(unzip(Buffer.from(makeZip([{ name: "a.wav", data: wav }])))["a.wav"]));
  assert.deepEqual([w.rate, w.bits, w.channels.length, w.channels[0].length], [44100, 24, 2, 3]);
  assert.ok(Math.abs(w.channels[0][2] + 0.5) < 1e-4 && Math.abs(w.channels[1][0] - 0.25) < 1e-4);
  const midi = readMidi(Buffer.from(buildMidi({ events: { clicks: [], chords: [], bass: [{ beat: 2, midi: 36, dur: 1, gain: 0.8 }], drums: [] }, bpm: 97, beats: 3, den: 4, name: "T", keysSound: "rhodes", bassSound: "round", totalBeats: 3 })));
  assert.ok(Math.abs(midi.bpm - 97) < 0.01);
  assert.equal(midi.meter, "3/4");
  assert.deepEqual(midi.tracks.flatMap((t) => t.notes.map((n) => [n.beat, n.midi])), [[2, 36]]);
});
