// The hands in 3D: they reach the notes and stay within what a human hand can do.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as T from "../assets/js/vendor/three/three.module.min.js";
import { fingering, pressAt, stringAt } from "../assets/js/transcribe/hands.js";
import { createPoser, joints, FINGERS } from "../assets/js/transcribe/handpose.js";

const models = JSON.parse(fs.readFileSync(new URL("../assets/transcribe/hands.json", import.meta.url)));
const deg = 180 / Math.PI;
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, a.dot(b)))) * deg;

// A scale through one position, broken chords over all strings, leaps along the neck, long notes, and a chance line at 8 notes a second.
let seed = 7;
const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let walk = 62;
const LINES = {
  scale: [55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74, 72, 71, 69, 67].map((midi, i) => ({ midi, t: i * 0.2, len: 0.2 })),
  "broken chords": [45, 52, 57, 60, 64, 69, 72, 76, 72, 69, 64, 60, 57, 52, 45].map((midi, i) => ({ midi, t: i * 0.25, len: 0.24 })),
  leaps: [48, 79, 50, 76, 53, 79, 45, 74].map((midi, i) => ({ midi, t: i * 0.6, len: 0.6 })),
  "long notes": [60, 67, 64, 72].map((midi, i) => ({ midi, t: i * 2, len: 2 })),
  "a fast chance line": Array.from({ length: 80 }, (_, i) => ({ midi: (walk = Math.max(45, Math.min(76, walk + Math.round(chance() * 10 - 5)))), t: i * 0.125, len: 0.125 })),
};

for (const [name, notes] of Object.entries(LINES))
  for (const rate of [1, 0.5])
    test(`the hands play ${name} at ${rate * 100}% as a human hand could`, () => {
      const way = fingering(notes), p = createPoser(joints(models.left), joints(models.right), way);
      // At the start of each note the fingertip is on its string behind its fret, and the pick is at the string.
      way.forEach((g, i) => {
        const at = `note ${i}, string ${g.s}, fret ${g.f}, finger ${g.k}`;
        assert.ok(Math.abs(p.pick(g.on, rate).tip.y - stringAt(g.s, 0.15)) < 0.005, `pick, ${at}`);
        if (!g.k) return;
        const tip = p.fret(g.on + 0.002, rate).tips[g.k - 1].at, x = pressAt(g.f);
        assert.ok(Math.hypot(tip.x - x, tip.y - stringAt(g.s, x)) < 0.0015, `${at}: off by ${(1000 * Math.hypot(tip.x - x, tip.y - stringAt(g.s, x))).toFixed(1)} mm`);
      });
      let before = null;
      const dt = rate / 60; // sixty pictures a second
      for (let t = 0; t < notes.at(-1).t + 0.5; t += dt) {
        const r = p.fret(t, rate), forward = new T.Vector3(0, -1, 0).applyQuaternion(r.Q);
        r.tips.forEach(({ bones: b, root }, k) => {
          const say = (what, v) => `${what} of the ${FINGERS[k]} finger is ${v.toFixed(0)} at ${t.toFixed(2)} s`;
          const within = (what, v, low, high) => assert.ok(v > low && v < high, say(what, v));
          within("sideways lean", Math.asin(b[0].dot(r.side)) * deg, -32, 32);
          within("base joint", Math.atan2(-b[0].dot(r.N), b[0].dot(forward)) * deg, -50, 90);
          within("middle joint", angle(b[0], b[1]), 0, 115);
          within("end joint", angle(b[1], b[2]), 0, 75);
          if (before) b.forEach((d, j) => within("turn between two pictures", angle(d, before.bones[k][j]), -1, 45));
          assert.ok(Number.isFinite(root.x));
        });
        if (before) assert.ok(r.knuckles.distanceTo(before.at) < 0.035, `the hand jumps ${(1000 * r.knuckles.distanceTo(before.at)).toFixed(0)} mm at ${t.toFixed(2)} s`);
        before = { bones: r.tips.map((f) => f.bones), at: r.knuckles.clone() };
      }
    });

test("a held note is not a frozen hand: it breathes, and the fingertip stays", () => {
  const p = createPoser(joints(models.left), joints(models.right), fingering([{ midi: 64, t: 0, len: 4 }]));
  const a = p.fret(2, 1, 1), b = p.fret(2, 1, 2.2), k = a.tips.findIndex((f) => f.sounding);
  assert.ok(a.knuckles.distanceTo(b.knuckles) > 0.0001);
  assert.ok(a.tips[k].at.distanceTo(b.tips[k].at) < 0.0005);
});

test("the picking hand swings from the wrist: the wrist goes less far across the strings than the pick", () => {
  const notes = [40, 45, 50, 55, 59, 64].map((midi, i) => ({ midi, t: i, len: 0.9 })), p = createPoser(joints(models.left), joints(models.right), fingering(notes, { 0: 5, 5: 0 }));
  const [a, b] = [0.5, 5.5].map((t) => p.pick(t, 1));
  assert.ok(Math.abs(a.tip.y - b.tip.y) > 0.04);
  assert.ok(Math.abs(a.wrist.y - b.wrist.y) < 0.6 * Math.abs(a.tip.y - b.tip.y));
});
