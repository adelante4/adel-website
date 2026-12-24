// The coach against human timing: it names the habits that were planted, and none that were not.
import test from "node:test";
import assert from "node:assert/strict";
import { analyzeTiming, analyzePacing } from "../assets/js/metronome/timefeel.js";
import { coach } from "../assets/js/metronome/coach.js";
import { humanErrors, randomFrom } from "../tools/player/person.mjs";

const TAKES = 60;

/** The share of takes in which the coach says each thing. Three-bar phrases of eighths and a bar of rest, 32 bars at 120. */
function said({ lean = 0, slide = 0, beat4 = 0, drift = 0, sd = 14, bars = 32 }) {
  const counts = {};
  for (let seed = 1; seed <= TAKES; seed++) {
    const { r, gauss } = randomFrom(seed * 7);
    const line = [];
    let size = 1;
    for (let bar = 0; bar < bars; bar++) {
      if (bar % 4 === 0) size = 1 + 0.3 * gauss();
      if (bar % 4 === 3) continue;
      for (let e = 0; e < 8; e++) {
        if (r() < 0.12) continue;
        const x = ((bar % 4) * 8 + e) / 23;
        line.push({ beat: (bar + 2) * 4 + e / 2, ms: size * (lean * Math.sin(Math.PI * x) ** 2 + slide * x) + (e === 6 ? beat4 : 0) + (drift * bar * 2) / 60 });
      }
    }
    const errs = humanErrors(line.map((n) => n.beat), seed, { sd });
    const notes = line.map((n, i) => ({ beat: n.beat + (n.ms + errs[i]) / 500, level: -20 }));
    const t = analyzeTiming(notes, { beats: 4, feel: 0.5, msPerBeat: () => 500, bpmAt: () => 120, practice: { countIn: 2 } });
    const p = analyzePacing(notes, { beats: 4, countIn: 2, totalBeats: (bars + 2) * 4 });
    for (const f of coach(t, p, { bpm: 120, beats: 4, calibrated: true, countIn: 2 }).findings) counts[f.id] = (counts[f.id] ?? 0) + 1 / TAKES;
  }
  return (id) => counts[id] ?? 0;
}

test("habits: a steady player whose time wanders is not told of habits", () => {
  for (const sd of [14, 18]) {
    const share = said({ sd });
    for (const id of ["rubato", "slide", "drift", "beat"]) assert.ok(share(id) <= 0.08, `${id} in ${(share(id) * 100).toFixed(0)}% of takes at ${sd} ms`);
  }
});

test("habits: wide rubato is named, and does not accuse a beat of the bar", () => {
  for (const lean of [70, 100]) {
    const share = said({ lean });
    assert.ok(share("rubato") >= 0.9, `rubato ${share("rubato")}`);
    assert.ok(share("beat") <= 0.05, `beat ${share("beat")}`);
    assert.ok(share("slide") <= 0.05, `slide ${share("slide")}`);
  }
});

test("habits: slides, an early beat 4 and a drift are still found, also under rubato", () => {
  assert.ok(said({ slide: 70 })("slide") >= 0.9);
  assert.ok(said({ beat4: -20 })("beat") >= 0.9);
  const both = said({ beat4: -25, lean: 70 });
  assert.ok(both("beat") >= 0.9 && both("rubato") >= 0.9, `beat ${both("beat")}, rubato ${both("rubato")}`);
  assert.ok(said({ drift: 30, bars: 64 })("drift") >= 0.9);
});
