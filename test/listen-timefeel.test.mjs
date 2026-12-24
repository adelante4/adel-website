// The timing analysis against takes with planted, known habits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeTiming, analyzePacing, summarize } from "../assets/js/metronome/timefeel.js";
import { mulberry32 } from "../assets/js/metronome/prng.js";

const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
const practice = { gap: null, trade: 0, countIn: 1, ladder: null };

/** Eighth-note lines with planted habits. All amounts in ms. */
function take({ bars = 48, bpm = 140, feel = 2 / 3, downLate = 0, upLate = 0, spread = 8, beat4 = 0, driftPerMin = 0, upLouder = 0, seed = 1, rests = true }) {
  const r = mulberry32(seed);
  const ms = 60000 / bpm;
  const notes = [];
  for (let bar = 1; bar <= bars; bar++) {
    if (rests && bar % 4 === 0) continue;
    for (let b = 0; b < 4; b++) {
      const at = bar * 4 + b;
      const drift = (driftPerMin * (at * ms)) / 60000;
      const d = downLate + (b === 3 ? beat4 : 0) + drift + gauss(r) * spread;
      notes.push({ beat: at + d / ms, level: -20 + gauss(r) });
      if (r() < 0.8) notes.push({ beat: at + feel + (upLate + drift + gauss(r) * spread) / ms, level: -20 + upLouder + gauss(r) });
    }
  }
  return { notes, ctx: { beats: 4, feel, msPerBeat: () => ms, practice, bpmAt: () => bpm } };
}

test("timefeel: recovers a laid-back downbeat with locked offbeats, and the swing ratio that follows from it", () => {
  const { notes, ctx } = take({ downLate: 28, upLate: 2, spread: 9 });
  const t = analyzeTiming(notes, ctx);
  assert.ok(Math.abs(t.down.mean - 28) < 3, `downbeats ${t.down.mean.toFixed(1)}`);
  assert.ok(t.down.sure);
  assert.ok(Math.abs(t.up.mean - 2) < 3, `offbeats ${t.up.mean.toFixed(1)}`);
  assert.ok(Math.abs(t.down.sd - 9) < 2, `spread ${t.down.sd.toFixed(1)}`);
  // 28 ms later downbeat, offbeat nearly in place, at 140: the pair is (0.667*428.6 + 2 - 28) / 428.6 = 0.606 of a beat.
  assert.ok(Math.abs(t.swing.share - 0.606) < 0.01, `share ${t.swing.share.toFixed(3)}`);
  assert.ok(Math.abs(t.swing.ratio - 1.54) < 0.08, `ratio ${t.swing.ratio.toFixed(2)}`);
  assert.ok(Math.abs(t.swing.band - 2) < 0.01);
  assert.ok(Math.abs(t.down.percent - 6.5) < 0.8);
});

test("timefeel: a rushed beat 4 is found and the other beats are not accused", () => {
  const { notes, ctx } = take({ beat4: -18, spread: 8, seed: 4 });
  const t = analyzeTiming(notes, ctx);
  const b4 = t.byBeat[3];
  assert.ok(b4.sure && Math.abs(b4.mean - -13.5) < 4, `beat 4: ${b4.mean.toFixed(1)}`); // -18 against an average that it pulls down by 4.5
  for (const b of t.byBeat.slice(0, 3)) assert.ok(Math.abs(b.mean) < 8, `beat ${b.beat}: ${b.mean.toFixed(1)}`);
});

test("timefeel: a steady player is not told anything", () => {
  let wrong = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const { notes, ctx } = take({ spread: 10, seed, bars: 32 });
    const t = analyzeTiming(notes, ctx);
    if (t.byBeat.some((b) => b.sure)) wrong++;
    if (t.drift.sure && Math.abs(t.drift.msPerMinute) > 6) wrong++;
    assert.ok(Math.abs(t.down.mean) < 4);
  }
  // Twenty takes, four beats and a drift each: by chance alone a few flags are expected, most takes none.
  assert.ok(wrong <= 4, `${wrong} false statements in 20 clean takes`);
});

test("timefeel: drift over the take, in ms per minute", () => {
  const { notes, ctx } = take({ driftPerMin: 20, spread: 8, bars: 64, seed: 3 });
  const t = analyzeTiming(notes, ctx);
  assert.ok(t.drift.sure);
  assert.ok(Math.abs(t.drift.msPerMinute - 20) < 5, `drift ${t.drift.msPerMinute.toFixed(1)}`);
});

test("timefeel: offbeat accents in dB, straight eighths, and too few notes", () => {
  const { notes, ctx } = take({ upLouder: 3, feel: 0.5, seed: 6 });
  const t = analyzeTiming(notes, ctx);
  assert.ok(t.accent.sure && Math.abs(t.accent.mean - 3) < 0.6, `accent ${t.accent.mean.toFixed(2)}`);
  assert.ok(Math.abs(t.swing.ratio - 1) < 0.05);
  const few = analyzeTiming(notes.slice(0, 5), ctx);
  assert.equal(few.swing.enough, false);
  assert.equal(few.down.sure, false);
});

test("timefeel: in the silent bars of the gap trainer, speeding up shows as a shift per bar", () => {
  const r = mulberry32(9);
  const ms = 500;
  const p = { gap: { audible: 2, silent: 2 }, trade: 0, countIn: 0, ladder: null };
  const notes = [];
  for (let bar = 0; bar < 64; bar++) {
    const k = bar % 4;
    for (let b = 0; b < 4; b++) {
      const early = k >= 2 ? -6 * ((k - 2) * 4 + b + 1) : 0; // 6 ms earlier on every beat without the band
      notes.push({ beat: bar * 4 + b + (early + gauss(r) * 7) / ms });
    }
  }
  const t = analyzeTiming(notes, { beats: 4, feel: 0.5, msPerBeat: () => ms, practice: p });
  assert.ok(t.silence.sure && Math.abs(t.silence.msPerBar - -24) < 5, `per bar ${t.silence.msPerBar.toFixed(1)}`);
  assert.ok(t.silence.byBar[1].mean < t.silence.byBar[0].mean);
  assert.ok(Math.abs(t.down.mean) < 3, "the bars with the band are judged on their own");
});

test("timefeel: outliers do not move the summary", () => {
  const s = summarize([1, 2, 3, 2, 1, 2, 3, 2, 400]);
  assert.equal(s.outliers, 1);
  assert.ok(Math.abs(s.mean - 2) < 0.1);
});

test("pacing: phrases, rest share and where phrases start", () => {
  const { notes } = take({ bars: 32 });
  const p = analyzePacing(notes, { beats: 4, countIn: 1, totalBeats: 33 * 4 });
  assert.equal(p.count, 8); // three bars of playing, one of rest, eight times
  assert.ok(Math.abs(p.restShare - 0.25) < 0.05, `rest ${p.restShare.toFixed(2)}`);
  assert.ok(Math.abs(p.medianLength - 12) < 0.8, `length ${p.medianLength}`);
  assert.equal(p.startOnOne, 1);
  const none = analyzePacing(take({ bars: 16, rests: false }).notes, { beats: 4, countIn: 1, totalBeats: 68 });
  assert.equal(none.count, 1);
  assert.ok(none.restShare < 0.05);
});

/**
 * Three-bar phrases with a bar of rest. Each phrase has a shape, in ms, on top of the planted placement:
 *   "arc": leans back to `lean` in the middle and comes home by the end (rubato);
 *   "ramp": moves to `lean` by the end and does not come back (a slide);
 *   "flat": no shape.
 */
function phrased({ shape = "flat", lean = 0, downLate = 0, upLate = 0, spread = 8, bpm = 140, bars = 48, seed = 1 }) {
  const r = mulberry32(seed);
  const ms = 60000 / bpm;
  const notes = [];
  for (let bar = 1; bar <= bars; bar++) {
    if (bar % 4 === 0) continue;
    for (let b = 0; b < 4; b++) {
      for (const [k, at] of [[0, bar * 4 + b], [1, bar * 4 + b + 2 / 3]]) {
        const x = (((bar - 1) % 4) * 4 + b + k * 0.5) / 11.5; // 0 at the first note of the phrase, 1 at its last
        const s = shape === "arc" ? lean * Math.sin(Math.PI * x) : shape === "ramp" ? lean * x : 0;
        notes.push({ beat: at + ((k ? upLate : downLate) + s + gauss(r) * spread) / ms, level: -20 });
      }
    }
  }
  return { notes, ctx: { beats: 4, feel: 2 / 3, msPerBeat: () => ms, practice, bpmAt: () => bpm } };
}

test("timefeel line: phrases that lean back and come home are rubato, not spread", () => {
  const { notes, ctx } = phrased({ shape: "arc", lean: 45, spread: 8, seed: 11 });
  const t = analyzeTiming(notes, ctx);
  assert.ok(t.down.sd > 14, `the plain spread mixes the leans in: ${t.down.sd.toFixed(1)}`);
  const L = t.line;
  assert.ok(L.enough);
  assert.ok(Math.abs(L.control.sd - 8) < 2.5, `control ${L.control.sd.toFixed(1)}`);
  assert.ok(L.leans >= 9 && L.slides <= 1, `${L.leans} leans, ${L.slides} slides of ${L.phrases.length}`);
  assert.ok(L.leanMs > 30 && L.leanMs < 55, `typical lean ${L.leanMs.toFixed(0)}`);
  // Where you sit is read from the notes at home, so the leans do not make you look late.
  assert.ok(Math.abs(L.home.down.mean) < 6, `home downbeats ${L.home.down.mean.toFixed(1)}`);
  assert.ok(t.down.mean > 15, `the plain average is pulled late: ${t.down.mean.toFixed(1)}`);
});

test("timefeel line: a phrase that slides away and stays is a slide", () => {
  const { notes, ctx } = phrased({ shape: "ramp", lean: 45, spread: 8, seed: 12 });
  const L = analyzeTiming(notes, ctx).line;
  assert.ok(L.slides >= 9 && L.leans <= 1, `${L.leans} leans, ${L.slides} slides of ${L.phrases.length}`);
  for (const ph of L.phrases.filter((x) => x.kind === "slide")) assert.ok(ph.end > 0, "slides back, not forward");
});

test("timefeel line: a steady player, laid back or not, has steady phrases and keeps the placement", () => {
  let wrong = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const { notes, ctx } = phrased({ downLate: 28, upLate: 2, spread: 10, seed, bars: 32 });
    const t = analyzeTiming(notes, ctx);
    wrong += t.line.leans + t.line.slides;
    assert.ok(Math.abs(t.line.control.sd - 10) < 3, `control ${t.line.control.sd.toFixed(1)}`);
    assert.ok(Math.abs(t.line.home.down.mean - 28) < 5, `home ${t.line.home.down.mean.toFixed(1)}`);
  }
  // 20 takes of 8 phrases: by chance a phrase may be flagged now and then, not more.
  assert.ok(wrong <= 8, `${wrong} phrases flagged in 160 steady ones`);
});

test("timefeel line: too few notes say nothing", () => {
  const { notes, ctx } = phrased({ shape: "arc", lean: 60 });
  const L = analyzeTiming(notes.slice(0, 20), ctx).line;
  assert.equal(L.enough, false);
});

/**
 * Takes where every note knows what it was meant to be. Phrases of three bars and a bar of rest, some notes left
 * out. `lean` and the placements are in ms; `triplets` is the share of beats played as eighth-note triplets.
 */
function meant({ shape = "arc", lean = 0, bpm = 140, feel = 2 / 3, own = feel, downLate = 0, upLate = 0, spread = 8, triplets = 0, seed = 1 }) {
  const r = mulberry32(seed);
  const ms = 60000 / bpm;
  const notes = [];
  for (let bar = 1; bar <= 48; bar++) {
    if (bar % 4 === 0) continue;
    for (let b = 0; b < 4; b++) {
      const whole = bar * 4 + b;
      const beat = r() < triplets ? [["down", 0], ["other", 1 / 3], ["up", 2 / 3]] : [["down", 0], ["up", own]];
      for (const [kind, f] of beat) {
        if (r() < 0.12) continue;
        const x = (((bar - 1) % 4) * 4 + b + f) / 11.7;
        const s = lean * (shape === "arc" ? Math.sin(Math.PI * x) : x);
        const late = kind === "down" ? downLate : kind === "up" ? upLate : 0;
        notes.push({ beat: whole + f + (late + s + gauss(r) * spread) / ms, kind, whole });
      }
    }
  }
  return { notes, ctx: { beats: 4, feel, msPerBeat: () => ms, practice, bpmAt: () => bpm } };
}

/** The share of notes that are read as something else than they were meant to be. */
function misread({ notes, ctx }) {
  const read = new Map(analyzeTiming(notes, ctx).points.map((p) => [p.beat, p]));
  const wrong = notes.filter((n) => {
    const p = read.get(n.beat);
    return n.kind === "other" ? p : !p || p.kind !== n.kind || p.bar * 4 + p.slot !== n.whole;
  });
  return wrong.length / notes.length;
}

test("timefeel reading: notes in wide leans keep their place, at every tempo", () => {
  for (const bpm of [90, 120, 140, 180, 220]) {
    for (const feel of [2 / 3, 0.5]) {
      for (const shape of ["arc", "ramp"]) {
        for (const share of [0.15, 0.2, 0.25, -0.2]) {
          let sum = 0;
          for (let seed = 1; seed <= 10; seed++) {
            const m = misread(meant({ shape, lean: (share * 60000) / bpm, bpm, feel, seed }));
            assert.ok(m < 0.06, `${bpm} BPM, feel ${feel.toFixed(2)}, ${shape} of ${share} beat, seed ${seed}: ${(m * 100).toFixed(1)}% misread`);
            sum += m;
          }
          assert.ok(sum / 10 < 0.02, `${bpm} BPM, feel ${feel.toFixed(2)}, ${shape} of ${share} beat: ${(sum * 10).toFixed(1)}% misread`);
        }
      }
    }
  }
});

test("timefeel reading: an offbeat 90 ms late at 140 is an offbeat, not the next downbeat", () => {
  const { notes, ctx } = meant({ lean: 100, seed: 5 });
  const late = notes.filter((n) => n.kind === "up" && (n.beat - n.whole - 2 / 3) * ctx.msPerBeat() > 85);
  assert.ok(late.length > 20, `${late.length} such notes`);
  const read = new Map(analyzeTiming(notes, ctx).points.map((p) => [p.beat, p]));
  for (const n of late) {
    const p = read.get(n.beat);
    assert.ok(p && p.kind === "up" && p.ms > 85, `beat ${n.beat.toFixed(2)}: ${p && p.kind} ${p && p.ms.toFixed(0)} ms`);
  }
});

test("timefeel reading: straight, swung, laid-back and triplet playing is read as it was meant", () => {
  const takes = {
    swung: {},
    straight: { feel: 0.5 },
    "straight eighths over a swinging band": { own: 0.5 },
    "late downbeats, locked offbeats": { downLate: 28, upLate: 2 },
    "everything late": { downLate: 30, upLate: 30 },
    "everything early": { downLate: -25, upLate: -25 },
    triplets: { triplets: 0.4 },
  };
  for (const [name, take] of Object.entries(takes)) {
    for (const bpm of [90, 140, 180]) {
      let sum = 0;
      for (let seed = 1; seed <= 10; seed++) sum += misread(meant({ ...take, bpm, seed }));
      assert.ok(sum / 10 < 0.01, `${name} at ${bpm}: ${(sum * 10).toFixed(1)}% misread`);
    }
  }
});

test("timefeel line: a wide lean gives the size of the lean, the control and the swing that were played", () => {
  for (const bpm of [100, 140, 200]) {
    for (let seed = 1; seed <= 5; seed++) {
      const lean = (0.22 * 60000) / bpm;
      const t = analyzeTiming(...Object.values(meant({ lean, bpm, seed })));
      const L = t.line;
      assert.ok(L.leans >= 9 && L.slides <= 3, `${bpm}: ${L.leans} leans, ${L.slides} slides`);
      assert.ok(Math.abs(L.leanMs - lean) < 0.15 * lean, `${bpm}: lean ${L.leanMs.toFixed(0)} of ${lean.toFixed(0)}`);
      assert.ok(Math.abs(L.control.sd - 8) < 2.5, `${bpm}: control ${L.control.sd.toFixed(1)}`);
      assert.ok(Math.abs(L.home.down.mean) < 10, `${bpm}: home ${L.home.down.mean.toFixed(1)}`);
      assert.ok(Math.abs(t.swing.ratio - 2) < 0.15, `${bpm}: swing ${t.swing.ratio.toFixed(2)}`);
      const slide = analyzeTiming(...Object.values(meant({ shape: "ramp", lean, bpm, seed }))).line;
      assert.ok(slide.slides >= 10 && slide.leans <= 1, `${bpm}: ${slide.leans} leans, ${slide.slides} slides`);
    }
  }
});
