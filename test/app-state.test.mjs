// The app in app/: marks, days, skills, licences and the packed folder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { judgeAlong, judgeRhythm, judgeEcho, judgeSolo, soloWords } from "../app/js/judge.js?v=20270102d";
import { fresh, clean, practised, finished, streak, used, due, strength, starsFor, rank, paced, paceOf } from "../app/js/state.js?v=20270102d";
import { readLicence, planOf, mayOpen } from "../app/js/licence.js?v=20270102d";
import { SELLING, SELLER, CHECKOUT, LICENCE_KEY } from "../app/js/config.js?v=20270102d";
import { files, listText } from "../tools/app/pack.mjs";
import { pair, sign } from "../tools/app/licence.mjs";

const slots = [0, 4, 8, 12].map((start) => ({ start, span: 4, pcs: [9] }));
test("one note for each chord: right, wrong, missed, late", () => {
  const r = judgeAlong([{ beat: 0.1, pc: 9 }, { beat: 4, pc: 2 }, { beat: 11.5, pc: 9 }], slots);
  assert.deepEqual(r.marks, ["right", "wrong", "missed", "right"], "a note just before the chord belongs to it");
  assert.deepEqual(judgeAlong([{ beat: 0, pc: 4 }, { beat: 0.2, pc: 9 }], slots).marks[0], "right", "a quick correction counts");
  const both = [{ start: 0, span: 4, pcs: [3, 9] }];
  assert.equal(judgeAlong([{ beat: 0, pc: 9 }], both, 120, true).marks[0], "wrong");
  assert.equal(judgeAlong([{ beat: 0, pc: 9 }, { beat: 0.02, pc: 3 }], both, 120, true).marks[0], "right");
});
test("a rhythm forgives the same delay on every hit, and not every beat", () => {
  const hits = [0, 1.5, 4, 5.5, 8, 9.5];
  assert.equal(judgeRhythm(hits.map((h) => h + 0.15), hits, 100).score, 1);
  assert.ok(judgeRhythm(Array.from({ length: 12 }, (_, i) => i), hits, 100).score < 0.5);
});
test("a phrase: order counts, octaves and doubled notes do not", () => {
  assert.equal(judgeEcho([0, 0, 4, 7], [12, 16, 19]).score, 1);
  assert.ok(judgeEcho([7, 4, 0], [0, 4, 7]).score < 0.5);
  assert.equal(judgeEcho([], [0, 4]).score, 0);
});
test("a poor solo is not called a good one", () => {
  const form = ["F7", "B♭7", "F7", "C7"].map((chord, i) => ({ chord, start: i * 4, span: 4, tones: [[5, 9, 0, 3], [10, 2, 5, 8], [5, 9, 0, 3], [0, 4, 7, 10]][i] }));
  const play = (pcs) => soloWords(judgeSolo(pcs.map((pc, i) => ({ beat: i * 4, pc, dur: 1 })), form, 16), "", form);
  assert.equal(play([9, 2, 9, 4]).ok, true);
  assert.equal(play([6, 11, 6, 1]).ok, false);
  const thirds = soloWords(judgeSolo([5, 10, 5, 0].map((pc, i) => ({ beat: i * 4, pc, dur: 1 })), form, 16), "thirds", form);
  assert.equal(thirds.ok, false, "roots are not 3rds");
  assert.equal(thirds.missed.length, 4);
  // A chord that goes on is no change.
  const long = Array.from({ length: 8 }, (_, i) => ({ chord: "Dm7", start: i * 4, span: 4, tones: [2, 5, 9, 0] }));
  assert.equal(judgeSolo([{ beat: 0, pc: 5, dur: 1 }], long, 32).changes, 2);
});
test("days in a row: two days off a month, then it starts again", () => {
  const on = (...days) => Object.fromEntries(days.map((d) => [d, { xp: 10, sec: 60, tracks: 1 }]));
  assert.equal(streak(on("2027-01-01", "2027-01-02"), "2027-01-02").n, 2);
  assert.equal(streak(on("2027-01-01", "2027-01-03", "2027-01-05"), "2027-01-05").n, 3);
  const cut = streak(on("2027-01-01", "2027-01-02", "2027-01-06"), "2027-01-06");
  assert.deepEqual([cut.n, cut.best], [1, 2]);
});
test("stars never go down, and skills come back when they are due", () => {
  let s = finished(fresh(), "porch/meet", 0.96, "2027-01-02");
  s = finished(s, "porch/meet", 0.5, "2027-01-03");
  assert.equal(s.tracks["porch/meet"].stars, 3);
  assert.deepEqual([0.49, 0.5, 0.8, 0.95].map(starsFor), [0, 1, 2, 3]);
  s = used(s, "third:7", 1, "2027-01-02");
  assert.deepEqual(due(s, "2027-01-03"), []);
  assert.deepEqual(due(s, "2027-01-04"), ["third:7"]);
  s = used(s, "third:7", 1, "2027-01-04");
  assert.deepEqual(due(s, "2027-01-07"), [], "a good answer doubles the wait");
  assert.ok(strength(s.skills["third:7"], "2027-02-04") < 1);
  assert.equal(rank(0).name, "Listener");
  assert.ok(paceOf(paced(s, "porch", 1), "porch") > paceOf(s, "porch"));
});
test("damaged progress loses only the damaged part", () => {
  const good = practised({ ...fresh(), profile: { instrument: "bass", level: "new", goal: 10, since: "2027-01-01" } }, "2027-01-02", { xp: 10, sec: 60 });
  const s = clean({ ...good, skills: "no", takes: [{ id: 3 }], days: { ...good.days, "not a day": { xp: 1 } } });
  assert.deepEqual(s.days, good.days);
  assert.equal(s.profile.instrument, "bass");
  assert.deepEqual(clean(null), fresh());
  assert.deepEqual(clean(JSON.parse(JSON.stringify(good))), good, "a saved copy comes back whole");
});
test("a licence opens only with the key of the shop", async () => {
  const [shop, thief] = [await pair(), await pair()];
  const key = await sign(shop.secret, "2028-01-31");
  assert.deepEqual(await readLicence(` ${key}\n`, shop.open), { until: "2028-01-31" });
  assert.equal(await readLicence(await sign(thief.secret), shop.open), null);
  assert.equal(await readLicence(key.replace(/^.{6}/, "abcdef"), shop.open), null);
  assert.equal(await readLicence("", shop.open), null);
  const plan = (licence, trial, day) => planOf({ trial }, licence, day, true).plan;
  assert.equal(plan({ until: "2028-01-31" }, "", "2028-01-31"), "full");
  assert.equal(plan({ until: "2028-01-31" }, "", "2028-02-01"), "free");
  assert.equal(plan(null, "2027-01-02", "2027-01-08"), "trial");
  assert.equal(plan(null, "2027-01-02", "2027-01-09"), "free");
  assert.equal(mayOpen({ plan: "free" }, "porch"), true);
  assert.equal(mayOpen({ plan: "free" }, "booth"), false);
  assert.equal(mayOpen({ plan: "free" }, "own-abc"), true, "an own chart is never locked away");
  assert.equal(mayOpen({ plan: "free" }, "add"), false);
});
test("nothing is for sale without a seller, a checkout and a key", () => {
  if (SELLING) assert.ok(SELLER && CHECKOUT.year && CHECKOUT.life && LICENCE_KEY);
});
test("the list for the offline copy is up to date, and every file is there", () => {
  assert.equal(readFileSync("app/files.json", "utf8"), listText(), "run node tools/app/pack.mjs");
  const all = files();
  for (const f of [...all.app, ...all.sounds]) assert.ok(existsSync(`app/${f}`), f);
  assert.ok(all.app.includes("../assets/js/metronome/tap-worklet.js"));
});
