// The pure parts of the simulated player in tools/player: its ears and its hands.
import test from "node:test";
import assert from "node:assert/strict";
import { humanErrors, findTicks, findBeat, secondsAt, meanSd, HUMAN } from "../tools/player/person.mjs";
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
