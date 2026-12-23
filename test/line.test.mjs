import { test } from "node:test";
import assert from "node:assert/strict";
import { readLine, followLine } from "../assets/js/metronome/line.js";
import { pluck, midiHz, mixInto, noise } from "./helpers/synth.mjs";

const RATE = 24000;
const LICK = [62, 65, 69, 72, 71, 69, 67, 65, 64];
/** A plucked line in a quiet room. `ring` above 1 lets a string sound under the next note. */
function record(midis, { step = 0.2, ring = 1, cents = 0 } = {}) {
  const x = noise(Math.round((0.4 + midis.length * step + 3) * RATE), 3, 0.001);
  midis.forEach((m, i) => mixInto(x, pluck(midiHz(m + cents / 100), i === midis.length - 1 ? 0.6 : step * ring, RATE, { seed: i + 1, amp: 0.4 }), Math.round((0.4 + i * step) * RATE)));
  return x;
}
const read = (midis, o) => readLine(record(midis, o), RATE).map((n) => n.midi);

test("line: the notes and the rhythm of a line", () => {
  const n = readLine(record(LICK), RATE);
  assert.deepEqual(n.map((x) => x.midi), LICK);
  n.forEach((x, i) => assert.ok(Math.abs(x.at - 0.4 - i * 0.2) < 0.03));
});

test("line: low, high, fast, repeated and out of tune", () => {
  assert.deepEqual(read([40, 43, 45, 47, 50]), [40, 43, 45, 47, 50]);
  assert.deepEqual(read([76, 79, 83, 81, 80]), [76, 79, 83, 81, 80]);
  assert.deepEqual(read(LICK, { step: 0.12 }), LICK);
  assert.deepEqual(read([67, 67, 69, 69, 67]), [67, 67, 69, 69, 67]);
  assert.deepEqual(read(LICK, { cents: -35 }), LICK);
});

test("line: silence has no notes", () => {
  assert.deepEqual(read([]), []);
  assert.deepEqual(readLine(new Float32Array(RATE), RATE), []);
});

test("line: the follower starts at the first note, stops after the last, and ignores one test note", () => {
  const follow = (x) => {
    const f = followLine();
    const log = [];
    let was = "wait";
    for (let e = Math.round(0.1 * RATE); e < x.length; e += Math.round(0.021 * RATE)) {
      const now = f.push(x.subarray(Math.max(0, e - 2400), e), RATE, e / RATE);
      if (now !== was) log.push([now, e / RATE]);
      was = now;
    }
    return log;
  };
  const [a, b] = follow(record(LICK));
  assert.equal(a[0], "hear");
  assert.ok(a[1] < 0.75);
  assert.equal(b[0], "done");
  assert.ok(b[1] > 2 + 1.5);
  assert.ok(!follow(record([64])).some((x) => x[0] === "done"));
  assert.deepEqual(follow(record([])), []);
});
