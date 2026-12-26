import { test } from "node:test";
import assert from "node:assert/strict";
import { STRINGS, FRETS, tab, onGuitar } from "../assets/js/metronome/fretboard.js";
import { SHAPES, barsFor, beatsOf, guessChords, keyFor } from "../assets/js/metronome/lickchords.js";
import { placesFor, planCalls, callAt, knocksIn, moveLick, chordsUnder, keyOf, practiceForm, allKeysForm, phraseFrom } from "../assets/js/metronome/places.js";
import { createCheck, judge, strays, groupAnswers, answerText } from "../assets/js/metronome/lickcheck.js";
import { cleanBook, emptyBook, withLick, withResult, withGrade, rungOf, withoutLick, keyCells, rung, nextUp, streak, addDays, freeName } from "../assets/js/metronome/book.js";
import { practiseLick } from "../assets/js/metronome/edits.js";
import { createTransport, routeEvents } from "../assets/js/metronome/transport.js";
import { defaultState, normalizeState } from "../assets/js/metronome/share.js";
import { MY_STANDARDS } from "../assets/js/metronome/standards.js";
import { TOP_100 } from "../assets/js/metronome/top100.js";

const eighths = (midis, from = 0) => midis.map((midi, i) => ({ midi, beat: from + i / 2, dur: 0.5 }));
const LINE = [62, 64, 65, 67, 69, 72, 71, 69, 68, 65, 62, 59, 64, 62, 60, 59, 60];
const iiVI = { id: "a", name: "A", over: [["Dm7"], ["G7"], ["Cmaj7"]], beats: 4, bpm: 120, notes: eighths(LINE) };
const minor = { id: "b", name: "B", over: [["Dm7"]], beats: 4, bpm: 120, notes: eighths([62, 65, 69, 72, 71, 69, 65, 64]) };

test("tab: every note of the guitar gets a place that sounds it, and a line stays in one position", () => {
  for (let m = STRINGS[0]; m <= STRINGS[5] + FRETS; m++) {
    const s = tab([{ midi: m }])[0];
    assert.equal(STRINGS[s.string] + s.fret, m);
  }
  assert.equal(tab([{ midi: 30 }, { midi: 60 }])[0], null);
  const frets = tab([62, 65, 69, 72, 71, 69, 67, 65, 64, 62].map((midi) => ({ midi }))).map((s) => s.fret);
  assert.ok(Math.max(...frets) - Math.min(...frets) <= 4);
  // A string the player picked stays.
  assert.equal(tab([{ midi: 64, string: 3 }, { midi: 65 }])[0].string, 3);
  assert.equal(onGuitar([{ midi: 35 }, { midi: 47 }])[0].midi, 47);
});

test("chords for a line: common lines are read right, and the answer moves with the line", () => {
  const first = (m) => guessChords(eighths(m)).map((g) => g.over.map((b) => b.join(" ")).join(" | "));
  assert.equal(first(LINE)[0], "Dm7 | G7 | Cmaj7");
  assert.ok(first([62, 65, 69, 72, 71, 69, 67, 65, 64]).includes("Dm7 | G7"));
  assert.ok(first([59, 62, 65, 69, 67, 65, 64, 62, 59]).slice(0, 3).includes("G7"));
  assert.ok(first([62, 65, 69, 72, 70, 69, 65, 62]).includes("Bbmaj7"));
  const a = guessChords(eighths(LINE));
  const b = guessChords(eighths(LINE.map((x) => x + 3)));
  assert.deepEqual(b.map((g) => [g.id, g.key]), a.map((g) => [g.id, (g.key + 3) % 12]));
  assert.equal(keyFor(eighths([59, 62, 65, 69, 67, 65, 64, 62, 59]), "dom"), 7);
  assert.deepEqual(barsFor("two-five-short", 0), [["Dm7", "G7"]]);
  for (const s of SHAPES) assert.ok(barsFor(s.id, 5, 2).length >= 1);
});

test("a line without a band: swung eighths become beats, and the tempo is found", () => {
  let t = 1;
  const notes = Array.from({ length: 16 }, (_, i) => {
    const at = t;
    t += i % 2 ? 0.17 : 0.33;
    return { midi: 60, at };
  });
  const r = beatsOf(notes);
  assert.ok(Math.abs(r.bpm - 120) <= 3);
  assert.ok(Math.abs(r.beats[15] - 7.5) < 0.3);
});

test("places: a ii-V-I lick is found in every key of a tune, and only where the chords match", () => {
  const form = [["Fm7"], ["Bb7"], ["Ebmaj7"], ["Ebmaj7"], ["Am7b5"], ["D7alt"], ["Gm7"], ["Gm7"], ["Dm9"], ["G13"], ["C6"], ["C6"]];
  assert.deepEqual(placesFor(iiVI, form, 4).map((p) => [p.beat, p.shift]), [[0, 3], [32, 0]]);
  assert.deepEqual(placesFor(iiVI, form, 3), []);
  // One minor chord: every minor chord, twice when it lasts long enough. Half-diminished is another kind.
  assert.deepEqual(placesFor(minor, [["Dm7"], ["Dm7"], ["Dm7"], ["Gm7"], ["Bm7b5"]], 4).map((p) => [p.beat, p.shift]), [[0, 0], [8, 0], [12, 5]]);
  // With no minor chord, the line goes on the V of the same key, but not on an altered one.
  assert.deepEqual(placesFor(minor, [["G7"], ["C7alt"]], 4).map((p) => [p.beat, p.shift]), [[0, 0]]);
});

test("places: every place in the whole library sounds the chords of the lick, moved", () => {
  let n = 0;
  for (const t of [...MY_STANDARDS, ...TOP_100]) {
    for (const p of placesFor(iiVI, t.form, t.beats ?? 4)) {
      const moved = moveLick(iiVI, p.shift);
      assert.equal(moved.over[0][0].replace(/m.*/, ""), p.chords[0].replace(/m.*/, ""), t.name);
      n++;
    }
  }
  assert.ok(n > 100, `${n} places`);
});

test("calls: never on top of each other, spread over the places, and the least used key first", () => {
  const form = Array.from({ length: 32 }, (_, i) => [["Dm7", "G7", "Gm7", "C7"][i % 4]]);
  const places = placesFor(minor, form, 4);
  const plan = planCalls(places, 2, 4, (_, shift) => (shift === 0 ? 5 : 0));
  assert.equal(plan(0).length, 2);
  assert.ok(plan(0).every((p) => p.shift === 5));
  for (let c = 0; c < 8; c++) assert.ok(plan(c).every((p, i, a) => !i || p.beat >= a[i - 1].beat + a[i - 1].span + 8));
  assert.ok(new Set([0, 1, 2, 3, 4, 5, 6, 7].flatMap((c) => plan(c).map((p) => p.beat))).size >= 12);
  assert.equal(planCalls(places, "all", 4)(0).length, places.length);
  const first = plan(0)[0];
  assert.deepEqual(callAt(plan, 128, first.beat + 1), { call: first, start: first.beat, now: true });
  assert.equal(callAt(plan, 128, first.beat - 3).now, false);
  assert.equal(callAt(planCalls([], 2, 4), 128, 0), null);
  assert.deepEqual(knocksIn(() => [{ beat: 8, span: 4 }], 16, 0, 40), [6, 7, 22, 23, 38, 39]);
  // A call on the first beat knocks in the count-in.
  assert.deepEqual(knocksIn(() => [{ beat: 0, span: 4 }], 16, -4, 4), [-2, -1]);
});

test("a lick in another key: notes, chords and rhythm move together, and the line stays on the neck", () => {
  const up = moveLick(iiVI, 3);
  assert.deepEqual(up.over, [["Fm7"], ["Bb7"], ["Ebmaj7"]]);
  assert.deepEqual(up.notes.map((n) => n.midi), LINE.map((m) => m + 3));
  assert.deepEqual(up.notes.map((n) => n.beat), iiVI.notes.map((n) => n.beat));
  assert.ok(moveLick({ ...iiVI, notes: eighths([40, 43, 47]) }, -2).notes.every((n) => n.midi >= 40));
  assert.deepEqual(chordsUnder(iiVI).filter((c, i, a) => c !== a[i - 1]), ["Dm7", "G7", "Cmaj7"]);
  assert.equal(keyOf(iiVI), 0);
  assert.equal(keyOf({ ...iiVI, over: [["Dm7"], ["G7"]] }), 0);
  assert.equal(keyOf(minor), 2);
});

test("practice forms: the lick has a place in each unit, a bar to rest, and all twelve keys", () => {
  assert.deepEqual(practiceForm(iiVI), [["Dm7"], ["G7"], ["Cmaj7"], ["Cmaj7"]]);
  assert.deepEqual(practiceForm(iiVI, 3)[0], ["Fm7"]);
  assert.deepEqual(practiceForm({ ...iiVI, over: [["Dm7", "G7"]] }), [["Dm7", "G7"], ["Cmaj7"], ["Dm7", "G7"], ["Cmaj7"]]);
  assert.deepEqual(practiceForm({ ...iiVI, over: [["Dm7b5"], ["G7alt"]] }), [["Dm7b5"], ["G7alt"], ["Cm7"], ["Cm7"]]);
  for (const s of SHAPES) {
    for (const bars of [1, 2, 3, 4, 5]) {
      const lick = { ...iiVI, over: barsFor(s.id, 0, bars) };
      for (let key = 0; key < 12; key++) {
        const f = practiceForm(lick, key);
        const p = placesFor(lick, f, 4);
        assert.ok(p.length >= 1 && f.length > lick.over.length, `${s.id} ${bars} in ${key}`);
        assert.ok(p.every((x) => (((keyOf(lick) + x.shift - key) % 12) + 12) % 12 === 0), `${s.id} ${bars} in ${key}`);
      }
      const all = allKeysForm(lick);
      if (!all) continue;
      assert.ok(all.length <= 64);
      assert.equal(new Set(placesFor(lick, all, 4).map((x) => (x.shift + 12) % 12)).size, 12, `${s.id} ${bars}`);
    }
  }
  assert.equal(allKeysForm({ ...iiVI, over: barsFor("min", 0, 8) }), null);
});

test("check: right, almost, another key, late, silent", () => {
  const call = { lickId: "a", beat: 8, span: 12, shift: 3 };
  const at = (list, start = 8) => eighths(list, start);
  const say = (line) => answerText(judge(line, iiVI, call, 8));
  const right = LINE.map((m) => m + 3);
  assert.equal(say(at(right)), "All notes");
  assert.equal(say(at(right.map((m) => m - 12))), "All notes");
  assert.equal(judge(at(right.map((m, i) => (i === 4 ? m + 1 : m))), iiVI, call, 8).ok, 2);
  assert.equal(judge(at(right.slice(0, 9)), iiVI, call, 8).ok, 1);
  assert.equal(say(at(right.map((m) => m + 1))), "All notes, but 1 semitone too high");
  assert.equal(say(at(right, 10)), "All notes, 2 beats late");
  assert.equal(say(at([60, 62, 64, 65, 67, 69, 71, 72])), "The lick was not there");
  assert.equal(say([]), "No notes heard here");
  // A note the ear could not name is one error, not the end of the lick.
  assert.equal(judge(at(right.map((m, i) => (i === 6 ? null : m))), iiVI, call, 8).ok, 2);
});

test("check: a take gives one answer per call, on a guitar that is out of tune, and a cut call counts only when it came out", () => {
  const c = createCheck((id) => (id === "a" ? iiVI : null));
  const call = { lickId: "a", beat: 0, span: 12, shift: 0 };
  c.ask(call, 0);
  c.ask(call, 0);
  for (const n of eighths(LINE.map((m) => m - 0.35))) c.hear(n);
  assert.equal(c.settle(12).length, 0);
  assert.equal(c.settle(15)[0].ok, 2);
  c.ask(call, 16);
  assert.equal(c.settle(40)[0].silent, true);
  c.ask(call, 48);
  assert.equal(c.finish(50).length, 0);
  assert.equal(c.answers.length, 2);
  const [g] = groupAnswers(c.answers);
  assert.deepEqual([g.yes, g.tries.length, g.ok], [1, 2, 2]);
});

test("check: a lick that nobody called for is found once, in its key, and a scale is not a lick", () => {
  const solo = [...eighths([60, 62, 64, 65, 67, 65, 64, 62], 0), ...eighths(LINE.map((m) => m + 5), 8), ...eighths([72, 71, 69, 67, 65, 64], 20)];
  const s = strays(solo, [iiVI, minor]);
  assert.deepEqual(s.map((x) => [x.lickId, x.shift, x.beat]), [["a", 5, 8]]);
});

test("book: a broken save never stops the page, and a new lick is due today", () => {
  assert.deepEqual(cleanBook("x"), emptyBook());
  assert.deepEqual(cleanBook({ licks: [null, { id: 1 }, { id: "a", over: [["H7"]], notes: [] }], calls: 9 }), emptyBook());
  let b = withLick(emptyBook(), { over: iiVI.over, bpm: 133, notes: iiVI.notes }, "2026-12-23");
  assert.equal(b.licks[0].name, "Lick 1");
  assert.equal(b.licks[0].due, "2026-12-23");
  assert.deepEqual(cleanBook(JSON.parse(JSON.stringify(b)), "2026-12-30"), b);
  b = withLick(b, { over: [["Dm7"]], notes: minor.notes });
  b = withoutLick(b, b.licks[0].id);
  assert.equal(b.licks.length, 1);
  assert.equal(freeName(b), "Lick 3");
});

test("book: a lick climbs from slow to fast to the next key, and what you do not have yet comes back today", () => {
  const today = "2026-12-23";
  let b = withLick(emptyBook(), { over: iiVI.over, bpm: 120, notes: iiVI.notes }, today);
  const id = b.licks[0].id;
  assert.deepEqual(rung(b.licks[0]), { bpm: 60, key: 0, share: 0.5 });
  b = withGrade(b, id, 2, today);
  assert.equal(b.licks[0].due, addDays(today, 1));
  assert.equal(rung(b.licks[0]).bpm, 90);
  b = withGrade(b, id, 0, today);
  assert.equal(b.licks[0].due, today);
  assert.equal(rung(b.licks[0]).bpm, 60);
  for (let i = 0; i < 3; i++) b = withGrade(b, id, 2, today);
  assert.deepEqual(rung(b.licks[0]), { bpm: 120, key: 5, share: 1 });
});

test("book: keys are counted, and there is always one clear next thing", () => {
  const today = "2026-12-23";
  let b = withLick(emptyBook(), { over: iiVI.over, bpm: 120, notes: iiVI.notes }, today);
  const id = b.licks[0].id;
  assert.equal(nextUp(emptyBook()), null);
  assert.equal(nextUp(b, today).why, "due");
  b = withGrade(b, id, 2, today);
  assert.deepEqual([nextUp(b, today).why, nextUp(b, today).key], ["new", 0]);
  b = withResult(b, { lickId: id, shift: 0, yes: 3, tries: 4, bpm: 118.6 });
  assert.deepEqual(keyCells(b.licks[0])[0], { key: 0, yes: 3, tries: 4, bpm: 119 });
  assert.equal(nextUp(b, today).key, 5);
  b = withResult(b, { lickId: id, shift: -2, yes: 0, tries: 1, bpm: 120 });
  assert.deepEqual([nextUp(b, today).why, nextUp(b, today).key], ["again", 10]);
  for (let s = 0; s < 12; s++) b = withResult(b, { lickId: id, shift: s, yes: 1, tries: 1, bpm: 100 });
  assert.equal(nextUp(b, today), null);
});

test("book: one missed day in seven does not break the row", () => {
  const d = (n) => addDays("2026-12-23", n);
  assert.equal(streak([], d(0)), 0);
  assert.equal(streak([d(-1), d(-2)], d(0)), 2);
  assert.equal(streak([d(0), d(-1), d(-3), d(-4)], d(0)), 4);
  assert.equal(streak([d(0), d(-2), d(-4)], d(0)), 2);
  assert.equal(addDays("2027-03-28", 1), "2027-03-29");
});

test("practise a lick: an edit that keeps the band in the meter, and undo brings the tune back", () => {
  const before = normalizeState(defaultState());
  const r = practiseLick(before, { form: practiceForm(iiVI), beats: 4, bpm: 90 });
  assert.equal(r.kind, "restart");
  const s = normalizeState(r.setup);
  assert.deepEqual(s.harmony.form, practiceForm(iiVI));
  assert.equal(s.pattern.bpm, 90);
  assert.equal(s.harmony.on && s.bass.on, true);
  assert.equal(s.practice.countIn, 1);
  assert.deepEqual(normalizeState(r.undo().setup), before);
});

test("knocks: two before the lick, heard with the click off, and none without calls", () => {
  const s = normalizeState(defaultState());
  s.mix.click = 0;
  const pull = (knocks) => {
    const t = createTransport(() => s, knocks);
    t.start(0, 0);
    return routeEvents(t.pullAll(0, (60 / s.pattern.bpm) * 16 - 1e-6), s).filter((e) => e.sound === "woodblock");
  };
  const got = pull((from, to) => [6, 7].filter((b) => b >= from && b < to));
  assert.deepEqual(got.map((e) => [Math.round((e.time * s.pattern.bpm) / 60), e.bus]), [[6, "count"], [7, "count"]]);
  assert.equal(pull(null).length, 0);
});

test("a phrase from a take: it starts at a bar line, a pick-up goes to the next bar, and the chords come along", () => {
  const form = [["Dm7"], ["G7"], ["Cmaj7"], ["Cmaj7", "A7"]];
  // One bar of count-in. The phrase starts on the "and" of 4 before bar 2 of the second chorus.
  const from = 4 + 16 + 3.5;
  const p = phraseFrom(eighths([62, 64, 65, 67, 69], from), form, 4, 1);
  assert.deepEqual(p.over, [["G7"]]);
  assert.deepEqual(p.notes.map((n) => n.beat), [-0.5, 0, 0.5, 1, 1.5]);
  assert.deepEqual(phraseFrom(eighths(LINE, 4), form, 4, 1).over, [["Dm7"], ["G7"], ["Cmaj7"]]);
  assert.deepEqual(phraseFrom(eighths([60, 62, 64], 4 + 13), form, 4, 1).over, [["Cmaj7", "A7"]]);
  assert.equal(phraseFrom(eighths([60]), form, 4), null);
});

test("a lick you already play at its tempo skips the slow rungs, but only in its first key", () => {
  const book = withLick(emptyBook(), iiVI, "2026-01-01");
  const lick = book.licks[0];
  assert.equal(rungOf(lick, 0, 120), 2);
  assert.equal(rungOf(lick, 0, 90), 1);
  assert.equal(rungOf(lick, 0, 50), 0);
  assert.equal(rungOf(lick, 5, 120), 0);
  assert.equal(withGrade(book, lick.id, 2, "2026-01-01", 2).licks[0].step, 3);
  assert.equal(withGrade(book, lick.id, 1, "2026-01-01", 2).licks[0].step, 0);
});

test("a lick from a link: it reads back the same, a broken link gives nothing, and the same lick is found again", async () => {
  const { lickToLink, lickFromLink, twinOf, withLick, emptyBook } = await import("../assets/js/metronome/book.js");
  const lick = { name: "Half step below", over: [["Dm7"], ["G7"]], beats: 4, bpm: 116, notes: [{ beat: 0, dur: 0.5, midi: 59 }, { beat: 0.5, dur: 0.5, midi: 60 }, { beat: 1, dur: 1, midi: 64 }] };
  const back = lickFromLink(lickToLink(lick));
  assert.deepEqual(back, lick);
  for (const bad of ["", "x", "####", lickToLink({ ...lick, notes: [lick.notes[0]] }), lickToLink({ ...lick, name: " " }), lickToLink({ ...lick, over: "Dm7" }), "a".repeat(7000)]) assert.equal(lickFromLink(bad), null);
  // A link cannot bring in more than a lick: the tempo and the notes go through the same gate as a saved lick.
  assert.equal(lickFromLink(lickToLink({ ...lick, bpm: 9999 })).bpm, 300);
  const book = withLick(emptyBook(), back);
  assert.equal(book.licks.length, 1);
  assert.equal(twinOf(book, back), book.licks[0]);
  assert.equal(twinOf(book, { ...back, notes: back.notes.map((n) => ({ ...n, midi: n.midi + 1 })) }), null);
});
