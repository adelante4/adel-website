// The path to learn a tune: steps, the days in a row, and the check of the roots.
import { test } from "node:test";
import assert from "node:assert/strict";
import { STEPS, TUNES, FIRST, cleanPath, nextStep, pass, practised, hear, streak, week, checkRoots, listed, tuneOf } from "../assets/js/songs/path.js";
import { songFor, allSongs } from "../assets/js/songs/library.js";

const empty = cleanPath(null);

test("the tune of the path is a song with a chart", () => {
  for (const id of Object.keys(TUNES)) assert.equal(songFor(id, allSongs([], [])).id, id);
});

test("the steps come one after the other, and a passed one can be first", () => {
  assert.equal(nextStep(empty, FIRST).id, "listen");
  let p = pass(empty, FIRST, "form", "2027-01-02", "ear");
  assert.equal(nextStep(p, FIRST).id, "listen");
  for (const s of STEPS) p = pass(p, FIRST, s.id, "2027-01-03", "me");
  assert.equal(nextStep(p, FIRST), null);
  assert.deepEqual(tuneOf(p, FIRST).passed.form, { day: "2027-01-02", by: "ear" });
  assert.deepEqual(p.days, ["2027-01-02", "2027-01-03"]);
});

test("what the page hears later counts more than a word", () => {
  const p = pass(pass(empty, FIRST, "roots", "2027-01-02", "me"), FIRST, "roots", "2027-01-05", "ear");
  assert.deepEqual(tuneOf(p, FIRST).passed.roots, { day: "2027-01-02", by: "ear" });
});

test("a record is heard once, and can be taken back", () => {
  let p = hear(hear(empty, FIRST, "evans", true), FIRST, "evans", true);
  assert.deepEqual(tuneOf(p, FIRST).heard, ["evans"]);
  p = hear(p, FIRST, "evans", false);
  assert.deepEqual(tuneOf(p, FIRST).heard, []);
});

test("broken storage is read with care", () => {
  assert.deepEqual(cleanPath("x"), empty);
  assert.deepEqual(cleanPath({ days: ["2027-01-01", 4, "2027-99-99"], tunes: { nope: {}, [FIRST]: { passed: { listen: { day: "x" }, form: { day: "2027-01-01", by: "z" }, q: 1 }, heard: ["evans", "nobody"] } } }), {
    days: ["2027-01-01"],
    tunes: { [FIRST]: { passed: { form: { day: "2027-01-01", by: "me" } }, heard: ["evans"] } },
  });
  const p = pass(hear(empty, FIRST, "hall", true), FIRST, "listen", "2027-01-01", "me");
  assert.deepEqual(cleanPath(JSON.parse(JSON.stringify(p))), p);
});

test("days in a row: today is open, two days off a month are free", () => {
  const n = (days, day) => streak(days, day).n;
  assert.equal(n([], "2027-01-10"), 0);
  assert.equal(n(["2027-01-10"], "2027-01-10"), 1);
  assert.equal(n(["2027-01-09"], "2027-01-10"), 1);
  assert.equal(n(["2027-01-07", "2027-01-08", "2027-01-10"], "2027-01-10"), 3); // one day off
  assert.equal(n(["2027-01-07", "2027-01-10"], "2027-01-10"), 2); // two
  assert.equal(n(["2027-01-06", "2027-01-10"], "2027-01-10"), 1); // three: the row is broken
  assert.equal(n(["2027-01-04", "2027-01-06", "2027-01-08", "2027-01-10"], "2027-01-10"), 1); // the third day off of the month breaks it
  assert.equal(n(["2027-01-29", "2027-02-03"], "2027-02-03"), 2); // two off in January, two in February
  assert.equal(n(["2027-01-06"], "2027-01-10"), 0);
});

test("the days off that are left", () => {
  assert.equal(streak([], "2027-01-10").free, 2);
  assert.equal(streak(["2027-01-08", "2027-01-10"], "2027-01-10").free, 1);
  assert.equal(streak(["2027-01-30", "2027-02-01"], "2027-02-01").free, 2);
});

test("the last seven days end today", () => {
  const w = week(["2027-01-01"], "2027-01-01"); // a Friday
  assert.equal(w.map((d) => d.letter).join(""), "SSMTWTF");
  assert.deepEqual(w.map((d) => d.on), [false, false, false, false, false, false, true]);
});

// Cm7 | F7 | Bbmaj7 Ebmaj7 | Am7b5, one bar of count-in.
const at = { form: [["Cm7"], ["F7"], ["Bbmaj7", "Ebmaj7"], ["Am7b5"]], beats: 4, countIn: 1, rootOf: (c) => ({ C: 0, F: 5, B: 10, E: 3, A: 9 })[c[0]] };
const good = [[4, 48], [8, 41], [12, 46], [14, 51], [16, 45]].map(([beat, midi]) => ({ beat, midi }));

test("a root on every chord passes, in any octave, a little early or late", () => {
  const r = checkRoots(good, at);
  assert.deepEqual([r.right, r.passed], [5, true]);
  const loose = good.map((n, i) => ({ beat: n.beat + (i % 2 ? 0.3 : -0.3), midi: n.midi + (i % 2 ? 12 : 0) + 0.2 }));
  assert.equal(checkRoots(loose, at).right, 5);
});

test("a wrong note and a missing note are named, and too many do not pass", () => {
  const r = checkRoots(good.map((n, i) => (i === 1 ? { ...n, midi: 43 } : n)).filter((_, i) => i !== 4), at);
  assert.deepEqual(r.chords.filter((c) => !c.right).map((c) => [c.bar, c.played]), [[1, 7], [3, null]]);
  assert.equal(r.passed, false);
});

test("the note at the chord counts, not one that passes by", () => {
  const r = checkRoots([...good, { beat: 8.5, midi: 42 }, { beat: 7.6, midi: 40 }], at);
  assert.equal(r.right, 5);
  assert.equal(checkRoots([{ beat: 9.5, midi: 41 }], at).right, 0); // too late
  assert.equal(checkRoots([], at).heard, 0);
});

test("a chord that the band did not reach is not a wrong one", () => {
  const r = checkRoots(good.slice(0, 2), { ...at, end: 12 });
  assert.deepEqual(r.chords.map((c) => c.reached), [true, true, false, false, false]);
  assert.equal(r.passed, false);
});

test("practice without a pass is a day too", () => {
  assert.deepEqual(practised(practised(empty, "2027-01-02"), "2027-01-02").days, ["2027-01-02"]);
});

test("a list in words", () => {
  assert.deepEqual([[3], [3, 5], [3, 5, 9]].map(listed), ["3", "3 and 5", "3, 5 and 9"]);
});
