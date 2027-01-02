// How well the app Sit In reads notes from recorded instruments (app/js/notes.js), without a browser.
//
//   node tools/player/notes-bench.mjs            all instruments
// Each one plays 60 chord tones, slurred or plucked, with the hiss of a room. A note counts when its name is right and it
// begins within 120 ms; `extra` are notes that nobody played.
import { createNotes } from "../../app/js/notes.js";
import { openGuitar, RATE } from "./guitar.mjs";
import { randomFrom } from "./person.mjs";
import { noise } from "../../test/helpers/synth.mjs";

const SET = { electric: [45, 72, 40], acoustic: [45, 72, 40], nylon: [45, 72, 40], piano: [48, 76, 36], saxophone: [52, 79, 44], trumpet: [55, 79, 52], trombone: [43, 65, 40], flute: [62, 84, 55], violin: [58, 81, 55], "bass-electric": [29, 50, 28] };
for (const name of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SET)) {
  const [lo, hi, low] = SET[name];
  const play = await openGuitar(name);
  const { r } = randomFrom(3);
  const out = [];
  let t = 0.5;
  let last = 0;
  for (let i = 0; i < 60; i++) {
    let midi;
    do midi = lo + Math.floor(r() * (hi - lo)); while (midi === last);
    out.push({ t, midi: (last = midi), dur: [0.3, 0.45, 0.6, 0.9][Math.floor(r() * 4)] });
    t += out.at(-1).dur;
  }
  const x = new Float32Array(Math.ceil((t + 1) * RATE));
  const hiss = noise(RATE * 3, 5, 0.0015);
  for (let i = 0; i < x.length; i++) x[i] = hiss[i % hiss.length];
  for (const n of out) {
    const s = play(n.midi, n.dur + 0.02, 0.3, 1);
    const at = Math.round(n.t * RATE) - s.start;
    for (let i = 0; i < s.samples.length && at + i < x.length; i++) if (at + i >= 0) x[at + i] += s.samples[i];
  }
  const got = [];
  const ear = createNotes({ rate: RATE, low, onNote: (n) => got.push(n) });
  for (let i = 0; i + 1024 <= x.length; i += 1024) ear.push(x.subarray(i, i + 1024), i);
  const used = new Set();
  let right = 0;
  let octave = 0;
  const late = [];
  for (const n of out) {
    const k = got.findIndex((g, i) => !used.has(i) && Math.abs(g.t - n.t) < 0.12 && (g.midi - n.midi) % 12 === 0);
    if (k < 0) continue;
    used.add(k);
    right++;
    if (got[k].midi !== n.midi) octave++;
    late.push((got[k].t - n.t) * 1000);
  }
  late.sort((a, b) => a - b);
  console.log(`${name.padEnd(14)} ${right} of ${out.length} names right, ${octave} in another octave, ${got.length - used.size} extra, ${late[late.length >> 1]?.toFixed(0)} ms late in the middle`);
}
