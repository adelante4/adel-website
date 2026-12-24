// How often the coach claims a habit that the player does not have. Runs in Node, without a browser, in a few seconds.
// The takes are steady eighths with no lean, no drift and no early or late beat: only the errors every hand makes.
//
//   node tools/player/false-claims.mjs
import { analyzeTiming, analyzePacing } from "../../assets/js/metronome/timefeel.js";
import { coach } from "../../assets/js/metronome/coach.js";
import { humanErrors } from "./person.mjs";
import { solo } from "./scenes.mjs";

const TAKES = 400;
const CLAIMS = { rubato: "phrases lean and come home", slide: "phrases slide away", drift: "you drift over the take", beat: "one beat of the bar is off" };
const line = solo(32);
for (const [name, human] of [["Errors new on every note, 7 ms", { sd: 7, fade: 0, slow: 0 }], ["Human errors, 14 ms", { sd: 14 }], ["Human errors, 18 ms", { sd: 18 }]]) {
  const said = {};
  for (let seed = 1; seed <= TAKES; seed++) {
    const errs = humanErrors(line.map((n) => n.beat), seed, human);
    const notes = line.map((n, i) => ({ beat: n.beat + errs[i] / 500, level: -20, midi: n.midi, precise: true }));
    const t = analyzeTiming(notes, { beats: 4, feel: 0.5, msPerBeat: () => 500, bpmAt: () => 120, practice: { countIn: 2 } });
    const p = analyzePacing(notes, { beats: 4, countIn: 2, totalBeats: 136 });
    for (const f of coach(t, p, { bpm: 120, beats: 4, calibrated: true, countIn: 2 }).findings) said[f.id] = (said[f.id] ?? 0) + 1;
  }
  console.log(`${name}: ${Object.entries(CLAIMS).map(([id, words]) => `${words} ${Math.round(((said[id] ?? 0) / TAKES) * 100)}%`).join(", ")}`);
}
