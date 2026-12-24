// The Sit drill against simulated players who sit where they are told to, tightly or loosely.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PLACEMENTS, SIT_LADDER, scoreSit, zoneOf, zoneText, stepText, sitAdvice, startBpm, runBeats } from "../assets/js/metronome/placement.js";
import { sitDrill } from "../assets/js/metronome/edits.js";
import { defaultState } from "../assets/js/metronome/share.js";
import { ladderMap } from "../assets/js/metronome/overlay.js";
import { compileTimeline, bpmAtBeat } from "../assets/js/metronome/timeline.js";
import { mulberry32 } from "../assets/js/metronome/prng.js";

const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
const HABIT = { front: -0.055, center: 0, back: 0.08 }; // shares of a beat

/** A player over a whole run. `sit(step, beatMs)` is how late the downbeats are meant to be, in ms. */
function run({ target, sit, spread = 10, bpm = 120, seed = 1, until = Infinity, calibrated = true, delay = 0, known = () => true }) {
  const { setup } = sitDrill(defaultState(), { bpm, ladder: SIT_LADDER });
  const { pattern, practice } = setup;
  const tl = compileTimeline(bpm, ladderMap(practice.ladder, bpm, pattern.beats, practice.countIn));
  const bpmAt = (b) => bpmAtBeat(tl, Math.max(0, b));
  const r = mulberry32(seed);
  const notes = [];
  for (let at = practice.countIn * 4; at < Math.min(until, runBeats(setup)); at++) {
    const ms = 60000 / bpmAt(at);
    const step = Math.floor((at / 4 - practice.countIn) / SIT_LADDER.everyBars) + 1;
    notes.push({ beat: at + (sit(step, ms) + delay + gauss(r) * spread) / ms, precise: true, known: known(at) });
    if (r() < 0.7) notes.push({ beat: at + 0.66 + (delay + gauss(r) * spread) / ms, precise: true, known: known(at) });
  }
  return scoreSit(notes, { target, setup, calibrated, bpmAt });
}
const habit = (name) => (_, ms) => HABIT[name] * ms;

test("sit drill: a player at each placement holds that one and no other", () => {
  for (const [plays] of PLACEMENTS) {
    for (const [target] of PLACEMENTS) {
      for (const bpm of [80, 120, 180]) {
        const r = run({ target, sit: habit(plays), bpm, spread: 8, seed: bpm });
        assert.equal(r.held, plays === target ? 4 : 0, `plays ${plays}, asked ${target}, ${bpm} BPM: ${JSON.stringify(r.steps.map((s) => [s.mean, s.verdict]))}`);
        assert.equal(r.top, plays === target ? bpm + 30 : null);
      }
    }
  }
});

test("sit drill: a loose player in the right place holds every step, and the spread is told apart", () => {
  const r = run({ target: "back", sit: habit("back"), spread: 24, bpm: 100 });
  assert.equal(r.held, 4);
  for (const s of r.steps) assert.ok(Math.abs(s.spread - 24) < 8, `spread ${s.spread}`);
  const tight = run({ target: "back", sit: habit("center"), spread: 4, bpm: 100 });
  assert.equal(tight.held, 0);
  assert.ok(tight.steps.every((s) => s.spread < 7 && s.verdict === "early"));
});

test("sit drill: without a measured delay nothing is judged, wherever the notes seem to fall", () => {
  const r = run({ target: "back", sit: habit("back"), calibrated: false });
  assert.equal(r.judged, false);
  assert.equal(r.held, 0);
  assert.equal(r.top, null);
  assert.equal(r.next, 120);
  assert.ok(r.steps.every((s) => s.verdict === "unknown" && s.mean === null && s.low === null && s.spread > 0));
  assert.match(sitAdvice(r), /cannot say where you sat/);
});

test("sit drill: notes timed before the delay was known are left out", () => {
  const r = run({ target: "center", sit: habit("center"), known: (at) => at >= 40 });
  assert.equal(r.steps[0].verdict, "few");
  assert.ok(r.steps.slice(1).every((s) => s.verdict === "held"));
});

test("sit drill: the next run starts where the placement was lost", () => {
  const r = run({ target: "back", sit: (step, ms) => (step < 3 ? 0.08 * ms : 0) });
  assert.deepEqual(r.steps.map((s) => s.verdict), ["held", "held", "early", "early"]);
  assert.equal(r.top, 130);
  assert.equal(r.next, 140);
  assert.equal(run({ target: "back", sit: habit("back") }).next, 150); // all held: from the top
  assert.equal(run({ target: "back", sit: habit("center") }).next, 110); // the first step lost: slower
  assert.equal(run({ target: "back", sit: habit("center"), bpm: 45 }).next, 45); // but not below 40
});

test("sit drill: the bar where the tempo jumps does not count", () => {
  const { setup } = sitDrill(defaultState(), { bpm: 120, ladder: SIT_LADDER });
  const r = run({ target: "center", sit: habit("center") });
  assert.equal(setup.practice.countIn, 2);
  assert.ok(r.steps[0].n > 28 && r.steps[1].n <= 28, `${r.steps.map((s) => s.n)}`);
});

test("sit drill: stopping early leaves the later steps open", () => {
  const r = run({ target: "center", sit: habit("center"), until: 8 + 32 + 8 });
  assert.deepEqual(r.steps.map((s) => s.verdict), ["held", "few", "few", "few"]);
  assert.equal(r.next, 130);
  const none = run({ target: "center", sit: habit("center"), until: 8 });
  assert.equal(none.judged, false);
  assert.equal(none.next, 120);
});

test("sit drill: an average near the edge of a zone is called close", () => {
  const { lo } = zoneOf("back", 120);
  const r = run({ target: "back", sit: () => lo + 1, spread: 14 });
  assert.ok(r.steps[0].close);
  assert.match(stepText(r.steps[0], "back"), /close call/);
  assert.equal(run({ target: "back", sit: habit("back"), spread: 8 }).steps[0].close, false);
});

test("sit drill: the zones meet, do not overlap, and shrink as the tempo rises", () => {
  for (const bpm of [40, 100, 200, 320]) {
    const [f, c, b] = ["front", "center", "back"].map((t) => zoneOf(t, bpm));
    assert.equal(f.hi, c.lo);
    assert.equal(c.hi, b.lo);
    assert.ok(f.lo < f.hi && b.lo < b.hi);
  }
  assert.ok(zoneOf("back", 240).hi < zoneOf("back", 120).hi);
  assert.equal(zoneText("back", 120), "13 to 70 ms behind the beat");
  assert.equal(zoneText("front", 120), "13 to 50 ms ahead of the beat");
  assert.equal(startBpm(390), 370);
});

test("sit drill: every verdict has words", () => {
  for (const [target] of PLACEMENTS) for (const verdict of ["held", "early", "late", "few", "unknown"]) assert.ok(!/undefined/.test(stepText({ verdict, n: 3, close: false }, target)));
});
