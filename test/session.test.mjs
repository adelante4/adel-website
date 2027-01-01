// "Practice for X minutes" in Chops: what comes up, and when it comes back.
import test from "node:test";
import assert from "node:assert/strict";
import { GAPS, MINUTES, cleanDays, cleanLog, clock, dueOn, inARow, logged, plan, week, withDay } from "../posts/practice-session.js";
import { DRILLS, FIRST } from "../posts/practice-drills.js";

const path = [...FIRST, ...Object.keys(DRILLS).filter((id) => !FIRST.includes(id))];
const day = "2027-01-10";
const all = (x) => Object.fromEntries(path.map((id) => [id, [x, x, x]]));

test("a session is as long as it says, and no exercise comes twice", () => {
  for (const done of [{}, { sevenths: ["2027-01-01", false, false] }, all("2027-01-01"), all(day), all(true)]) {
    for (const m of MINUTES) {
      const steps = plan(m, { done, path, day });
      assert.equal(steps.reduce((s, x) => s + x.minutes, 0), m);
      assert.equal(new Set(steps.map((s) => s.id)).size, steps.length);
      assert.ok(steps.every((s) => DRILLS[s.id] && [0, 1, 2].includes(s.i)));
    }
  }
});

test("the first session starts with the first of the ten, in one key", () => {
  assert.deepEqual(plan(5, { path, day }).map((s) => [s.id, s.i, s.why]), [["sevenths", 0, "new"], ["arpeggio", 0, "new"]]);
  const kinds = plan(20, { path, day }).map((s) => DRILLS[s.id].part ?? "trick");
  assert.deepEqual(kinds, ["warmup", "trick", "trick", "comping", "songs"]);
  // "Now a song" is a song every time, also on the first day and when everything is done.
  for (const done of [{}, all(day), all(true)]) for (const m of [20, 30]) assert.equal(plan(m, { done, path, day }).at(-1).i, 2);
});

test("twelve keys come after one key, and the song of a trick when one key is there", () => {
  const log = logged({}, { id: "sevenths", i: 0 }, true, day);
  const steps = plan(20, { log, path, day });
  assert.ok(steps.some((s) => s.id === "sevenths"));
  for (const s of steps) if (s.i && DRILLS[s.id].part !== "songs") assert.ok(log[`${s.id}.0`]);
});

test("a drill that goes well stays away longer, and one that doesn't is back tomorrow", () => {
  let log = {};
  let at = Date.parse("2027-01-01T00:00:00Z");
  const iso = () => new Date(at).toISOString().slice(0, 10);
  const step = { id: "guide", i: 0 };
  for (const gap of GAPS.slice(1)) {
    log = logged(log, step, true, iso());
    at += (gap - 1) * 86400000;
    assert.equal(dueOn(iso(), log, {}).length, 0, `${gap} days, one day early`);
    at += 86400000;
    assert.equal(dueOn(iso(), log, {}).length, 1, `${gap} days`);
  }
  log = logged(log, step, false, iso());
  assert.equal(dueOn(iso(), log, {}).length, 0);
  at += 86400000;
  assert.equal(dueOn(iso(), log, {}).length, 1);
  // Two sessions on one day count once.
  const once = logged({}, step, true, day);
  assert.deepEqual(logged(once, step, true, day), once);
  // The one that waits longest comes first.
  const two = { "guide.0": { day: "2027-01-05", level: 1 }, "third.0": { day: "2027-01-01", level: 1 } };
  assert.equal(plan(5, { log: two, path, day })[0].id, "third");
  assert.equal(plan(5, { log: two, path, day })[0].why, "again");
});

test("days in a row, the week, and a broken save", () => {
  assert.equal(inARow([], day), 0);
  assert.equal(inARow(["2027-01-08", "2027-01-09"], day), 2);
  assert.equal(inARow(["2027-01-08", "2027-01-09", day], day), 3);
  assert.equal(inARow(["2027-01-08"], day), 0);
  assert.equal(inARow(["2026-12-31", "2027-01-01"], "2027-01-01"), 2);
  // 10 January 2027 is a Sunday.
  assert.equal(week([day], day).map((d) => d.letter).join(""), "MTWTFSS");
  assert.deepEqual(week(["2027-01-04", day], day).map((d) => d.on), [true, false, false, false, false, false, true]);
  assert.deepEqual(withDay(withDay([], day), day), [day]);
  assert.deepEqual(cleanDays(["x", day, 3, day]), [day]);
  assert.deepEqual(cleanDays("x"), []);
  assert.deepEqual(cleanLog({ "guide.0": { day, level: 99 }, "guide.7": { day }, "no.0": { day }, "third.1": { day: "soon" }, "toString.0": { day } }), { "guide.0": { day, level: GAPS.length - 1 } });
  assert.equal(clock(125), "2:05");
  assert.equal(clock(-3), "0:00");
});
