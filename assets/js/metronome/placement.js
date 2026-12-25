// The Sit drill: pick where to sit against the band, and hold it while the tempo climbs. Pure code.
//
// Placement is the average distance of your downbeats from the beat. Spread is how far single notes scatter around
// that average. They are judged apart: only placement decides whether a step is held, and spread is reported next to it.
//
// The zones are a rule of thumb for this page, not a published scale. Their size follows what is known: soloists on
// records put downbeats about 9% of a beat late at medium tempos, and fewer milliseconds late as the tempo rises
// (Nelias et al. 2022). So the zones are a share of the beat, with limits in ms at slow tempos.
//
// Ahead and behind mean nothing until the delay through speakers or headphones is known. Without it no step is judged.
import { analyzeTiming, summarize } from "./timefeel.js?v=20261225m";
import { bandFeel } from "./groove.js?v=20261225m";
import { ladderStep } from "./position.js?v=20261225m";
import { MIN_BPM, MAX_BPM } from "./tempo.js?v=20261225m";

export const PLACEMENTS = [
  ["front", "On top"],
  ["center", "Centered"],
  ["back", "Laid back"],
];
export const SIT_LADDER = { step: 10, everyBars: 8, rungs: 4 };
/** Downbeats a step needs before it is judged. */
export const MIN_NOTES = 12;

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** The start tempo, low enough that the last step is still a tempo the page can play. */
export const startBpm = (bpm, ladder = SIT_LADDER) => clamp(Math.round(bpm), MIN_BPM, MAX_BPM - ladder.step * (ladder.rungs - 1));

/** Where the average downbeat must fall, in ms. Below zero is ahead of the band. */
export function zoneOf(target, bpm) {
  const beat = 60000 / bpm;
  const edge = clamp(beat * 0.025, 8, 15);
  if (target === "center") return { lo: -edge, hi: edge };
  if (target === "back") return { lo: edge, hi: Math.min(beat * 0.14, 80) };
  return { lo: -Math.min(beat * 0.1, 60), hi: -edge };
}

/** Beats in a whole run, count-in included. */
export const runBeats = ({ pattern, practice }) => (practice.countIn + practice.ladder.rungs * practice.ladder.everyBars) * pattern.beats;

/**
 * Reads a run of the drill, step by step.
 * @param {{beat:number, level?:number, precise?:boolean, known?:boolean}[]} notes  as Listen keeps them. `known` is
 *   false for a note that was timed before the delay was known.
 * @param {{target:string, setup:object, calibrated:boolean, bpmAt:(beat:number)=>number}} o
 * @returns {{target:string, judged:boolean, steps:object[], held:number, top:number|null, next:number}}
 *   A step: {step, bpm, zone, n, mean, low, high, spread, verdict, close}. verdict is "held", "early" or "late" (against
 *   the zone), "few" (not enough notes) or "unknown" (no delay, so mean, low and high are null). close: the average is
 *   too near an edge of the zone to be certain. `top` is the fastest tempo with every step up to it held, `next` the
 *   tempo to start from next time.
 */
export function scoreSit(notes, { target, setup, calibrated, bpmAt }) {
  const { pattern, practice } = setup;
  const { rungs, everyBars, step } = practice.ladder;
  const t = analyzeTiming(calibrated ? notes.filter((n) => n.known !== false) : notes, {
    beats: pattern.beats,
    feel: bandFeel(setup.groove, pattern),
    msPerBeat: (b) => 60000 / bpmAt(b),
    practice,
  });
  const downs = t.points.filter((p) => p.kind === "down" && p.bar < practice.countIn + rungs * everyBars);
  const steps = [];
  for (let i = 1; i <= rungs; i++) {
    const first = practice.countIn + (i - 1) * everyBars;
    const bpm = Math.round(bpmAt(first * pattern.beats));
    const zone = zoneOf(target, bpm);
    // The bar where the tempo jumps is for finding the new tempo. It does not count.
    const mine = downs.filter((p) => ladderStep(practice, p.bar) === i && (i === 1 || p.bar > first));
    const s = summarize(mine.map((p) => p.ms));
    const enough = s.n >= MIN_NOTES;
    let verdict = "few";
    if (enough && !calibrated) verdict = "unknown";
    else if (enough) verdict = s.mean < zone.lo ? "early" : s.mean > zone.hi ? "late" : "held";
    const read = enough && calibrated;
    steps.push({
      step: i,
      bpm,
      zone,
      n: s.n,
      mean: read ? s.mean : null,
      low: read ? s.low : null,
      high: read ? s.high : null,
      spread: enough ? s.sd : null,
      verdict,
      close: read && [zone.lo, zone.hi].some((edge) => s.low < edge && s.high > edge),
    });
  }
  const lost = steps.findIndex((s) => s.verdict !== "held");
  const first = steps[0].bpm;
  let next = first;
  if (lost < 0) next = steps[rungs - 1].bpm;
  else if (lost > 0) next = steps[lost].bpm;
  else if (steps[0].verdict === "early" || steps[0].verdict === "late") next = first - step >= 40 ? first - step : first;
  return {
    target,
    judged: steps.some((s) => s.mean !== null),
    steps,
    held: steps.filter((s) => s.verdict === "held").length,
    top: lost === 0 ? null : steps[lost < 0 ? rungs - 1 : lost - 1].bpm,
    next: startBpm(next, practice.ladder),
  };
}

const r0 = (x) => String(Math.round(Math.abs(x)));
export const placeText = (ms) => (Math.abs(Math.round(ms)) < 1 ? "on the beat" : `${r0(ms)} ms ${ms > 0 ? "behind" : "ahead"}`);

/** The zone in words: "13 to 70 ms behind the beat". */
export function zoneText(target, bpm) {
  const { lo, hi } = zoneOf(target, bpm);
  if (target === "center") return `within ${r0(hi)} ms of the beat`;
  return target === "back" ? `${r0(lo)} to ${r0(hi)} ms behind the beat` : `${r0(hi)} to ${r0(lo)} ms ahead of the beat`;
}

/** What one step says to the player. */
export function stepText(s, target) {
  if (s.verdict === "few") return `${s.n} downbeats heard, ${MIN_NOTES} needed`;
  if (s.verdict === "unknown") return "ahead or behind not known";
  const close = s.close ? ", a close call" : "";
  if (s.verdict === "held") return `held${close}`;
  const far = {
    front: { early: "too far ahead", late: "not ahead enough" },
    center: { early: "ahead of the band", late: "behind the band" },
    back: { early: "not behind enough", late: "too far behind" },
  };
  return `${far[target][s.verdict]}${close}`;
}

/** What to try after a run. */
export function sitAdvice(r) {
  if (!r.judged) return r.steps.some((s) => s.verdict === "unknown") ? "The delay of your speakers or headphones is not known, so the page cannot say where you sat. Only your spread is shown. Measure the delay, then play again." : "Play a note on most beats, so that every step can be read.";
  const lost = r.steps.find((s) => s.verdict !== "held");
  if (!lost) return `You held it all the way to ${r.top} BPM. Start there next.`;
  if (lost.verdict === "few") return `Too few notes on the beat at ${lost.bpm} BPM. Play quarter notes, or lines that touch most beats.`;
  const how = {
    front: { early: "Stay ahead, but closer to the ride cymbal.", late: "Think of the start of the beat, and play into it." },
    center: { early: "Wait for the bass, and land with it.", late: "Do not wait to hear the beat. Play with it." },
    back: { early: "Keep the pulse where it is, and let each downbeat arrive a little after the ride cymbal.", late: "Come closer to the band. Keep your offbeats with the ride cymbal, and lay back on the downbeats only." },
  };
  return `At ${lost.bpm} BPM you were ${placeText(lost.mean)}. ${how[r.target][lost.verdict]}`;
}
