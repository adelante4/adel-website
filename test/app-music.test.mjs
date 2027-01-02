// The app in app/: its tunes, its questions and how chords are written. What is expected comes from music theory.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TUNES } from "../app/js/tunes.js?v=20270102d";
import { chordOf, toneOf, readLine, mod, INSTRUMENTS, writtenKey, usesFlats } from "../app/js/theory.js?v=20270102d";
import { TRACKS, tracksOf, trackSteps, reviewSteps, drillSteps, DRILLS, mayAsk, safeNotes, said, findLicks } from "../app/js/course.js?v=20270102d";
import { readChart, nameKey } from "../app/js/addtune.js?v=20270102d";
import { layout, place, values } from "../app/js/staff.js?v=20270102d";

const dice = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const names = (c, flats) => chordOf(c, flats).tones.map((t) => t.name).join(" ");

test("chords are spelled the way a book spells them", () => {
  for (const [c, want] of [["F7", "F A C E♭"], ["Cm7", "C E♭ G B♭"], ["Am7b5", "A C E♭ G"], ["D7alt", "D F♯ A C"], ["Abm6", "A♭ C♭ E♭ F"], ["Ebm7", "E♭ G♭ B♭ D♭"], ["Bb6", "B♭ D F G"]]) assert.equal(names(c, true), want, c);
  assert.equal(names("C#m7b5", false), "C♯ E G B");
  assert.equal(chordOf("Bbmaj7", false).label, "B♭maj7", "a chord from outside a sharp key keeps its flat");
  assert.equal(toneOf("G6", "seventh", false).degree, "6");
});
test("every melody has a bar for every chord bar, eight places each, and meets the chords", () => {
  for (const t of TUNES) {
    const bars = t.head.split("|").map((b) => b.trim().split(/\s+/));
    assert.equal(bars.length, t.form.length, t.id);
    for (const b of [...bars, ...t.licks.flatMap((l) => l.line.split("|").map((x) => x.trim().split(/\s+/)))]) assert.equal(b.length, 8, `${t.id}: ${b.join(" ")}`);
    const long = readLine(t.head).filter((n) => n.beat % 4 === 0 && n.dur >= 1);
    const fits = long.filter((n) => chordOf(t.form[n.beat / 4][0]).tones.some((x) => x.pc === mod(n.midi)));
    assert.ok(fits.length >= long.length * 0.7, `${t.id}: ${fits.length} of ${long.length} first beats are notes of the chord`);
  }
  assert.equal(TUNES.length, 12);
  assert.equal(new Set(TUNES.map((t) => t.id)).size, 12);
});
test("every track has steps for every instrument and level", () => {
  const r = dice(7);
  for (const i of INSTRUMENTS) for (const level of ["new", "some", "plays"]) for (const t of TUNES) for (const k of TRACKS) {
    const steps = trackSteps(t, k.id, { instrument: i.id, level }, r);
    assert.ok(steps.length, `${t.id}/${k.id}`);
    for (const s of steps.filter((x) => x.t === "quiz")) {
      assert.ok(s.options.includes(s.answer), s.q);
      assert.equal(new Set(s.options).size, s.options.length, `${s.q} ${s.options}`);
      assert.ok(s.options.length > 1, s.q);
    }
    assert.ok(!/[{}]|undefined|NaN/.test(JSON.stringify(steps.map((s) => [s.title, s.text, s.why, s.q]))), `${t.id}/${k.id}`);
  }
});
test("what comes next has one answer, also round the corner from the last bar to the first", () => {
  const r = dice(3);
  for (const t of TUNES) {
    const chart = trackSteps(t, "meet", { instrument: "piano" }, r)[0].shown.flat().map((x) => x.label);
    for (let k = 0; k < 40; k++) for (const s of trackSteps(t, "meet", { instrument: "piano" }, r)) {
      const bar = s.t === "quiz" && /in bar (\d+)\?/.exec(s.q);
      if (bar) assert.ok(trackSteps(t, "meet", { instrument: "piano" }, r)[0].shown[bar[1] - 1].some((c) => c.label === s.answer), s.q);
      const m = s.t === "quiz" && /^(\S+), then (\S+)\. What comes next/.exec(s.q);
      if (!m) continue;
      const n = chart.length;
      const after = new Set(chart.flatMap((c, i) => (c === m[2] && chart[(i + n - 1) % n] === m[1] ? [chart[(i + 1) % n]] : [])));
      assert.deepEqual([...after], [s.answer], `${t.id}: ${s.q}`);
    }
  }
});
test("a player reads in the key of the instrument", () => {
  // Concert F is D for an alto and G for a trumpet.
  assert.equal(chordOf(writtenKey("F", 9)).name, "D");
  const alto = trackSteps(TUNES[0], "thirds", { instrument: "alto" }, dice(1)).find((s) => s.t === "along");
  assert.deepEqual([alto.slots[0].chord, alto.slots[0].want], ["D7", "F♯"]);
  assert.deepEqual(alto.form[0], ["F7"], "the band plays in concert pitch");
  assert.equal(usesFlats("D"), false);
  const v = { ins: INSTRUMENTS.find((i) => i.id === "trumpet"), flats: false };
  assert.equal(said("{A♭} slides into {A}, the 3rd of {F7}", v), "B♭ slides into B, the 3rd of G7");
});
test("a new player is asked only what was taught", () => {
  const fresh = { level: "new", seen: [] };
  assert.equal(mayAsk("third:7", fresh), false);
  assert.equal(mayAsk("third:7", { level: "new", seen: ["third:7"] }), true);
  assert.equal(mayAsk("third:7", { level: "some", seen: [] }), true);
  for (const d of DRILLS) for (let i = 1; i < 20; i++) {
    const steps = drillSteps(d.id, [TUNES[0]], { instrument: "guitar", ...fresh }, dice(i));
    assert.ok(steps.length);
    assert.ok(!/3rd|7th|half-dim/.test(JSON.stringify(steps.map((s) => s.q ?? s.title ?? s.which))), d.id);
  }
  const words = trackSteps(TUNES[0], "meet", { instrument: "guitar", level: "new" }, dice(2));
  const at = (x) => words.findIndex(x);
  assert.ok(at((s) => /root gives a chord/.test(s.title)) < at((s) => /root of/.test(s.q)), "the root is explained before it is asked");
});
test("reviews ask the skills that are due", () => {
  const steps = reviewSteps(["play:root", "form:porch"], [TUNES[0]], { instrument: "bass", level: "some", seen: [] }, dice(5));
  assert.ok(steps.every((s) => ["play:root", "form:porch"].includes(s.skill)));
});
test("the notes for a first solo fit the key", () => {
  assert.deepEqual(safeNotes(TUNES.find((t) => t.id === "saints")).pcs, [10, 0, 2, 5, 7]); // B♭ C D F G
  assert.deepEqual(safeNotes(TUNES.find((t) => t.id === "bus")).pcs, [0, 3, 5, 7, 10]); // C E♭ F G B♭
  assert.deepEqual(safeNotes(TUNES[0]).pcs, [5, 8, 10, 0, 3]); // the F blues: F A♭ B♭ C E♭
  assert.equal(safeNotes(TUNES.find((t) => t.id === "boxes")), null, "this tune moves through three keys");
});
test("a chart as a band writes it", () => {
  const r = readChart("A: 4/4 Dm7 | G7(b9) / / | Cmaj7 | (N.C.) |\n[B] |: Eb7#5 | Eb7#9 :| Bbm9 C∆ | H7 | % | D.S. al Coda");
  assert.equal(r.error, undefined);
  assert.equal(r.form.length, 11);
  assert.deepEqual(r.typed.map((b) => b.join(" ")), ["m7", "7♭9", "maj7", "maj7", "7♯5", "7♯9", "7♯5", "7♯9", "m9 Δ", "7", "7"]);
  const t = { id: "own-1", name: "Mine", key: nameKey(r.form), band: "swing", bpm: 120, ...r };
  const shown = trackSteps(t, "meet", { instrument: "piano" }, dice(1))[0].shown.flat().map((c) => c.label);
  assert.deepEqual(shown.slice(4, 6), ["E♭7♯5", "E♭7♯9"], "each bar keeps the signs that were typed there");
  for (const k of tracksOf(t)) assert.ok(trackSteps(t, k.id, { instrument: "piano" }, dice(2)).length, k.id);
  assert.ok(findLicks(t).length >= 3);
  const bad = readChart("Dm7 G7 C7 | Q7 | C | F7 | Zz").error;
  for (const x of ["Bar 1", '"Q7"', '"Zz"']) assert.ok(bad.includes(x), bad);
});
test("written music: places, values, accidentals, ties and beams", () => {
  assert.deepEqual(place(60, "C"), { step: 28, acc: 0 });
  assert.deepEqual(place(59, "C♭"), { step: 28, acc: -1 }); // C flat sits where C sits
  assert.deepEqual(place(61, "D♭"), { step: 29, acc: -1 });
  assert.deepEqual(values(1, 2).map((v) => v.long), [2]);
  assert.deepEqual(values(3, 2).map((v) => v.long), [1, 1], "a note over the middle of the bar is tied");
  for (const t of TUNES) for (const k of ["melody", "line"]) for (const s of trackSteps(t, k, { instrument: "tenor" }, dice(4)).filter((x) => x.t === "echo")) {
    const bars = layout(s.notes.map((n) => ({ ...n, midi: n.staff })), s.bars);
    for (const b of bars) assert.equal(b.signs.reduce((n, x) => n + x.long, 0), 8, `${t.id}: every bar is full`);
    assert.equal(new Set(bars.flatMap((b) => b.signs.filter((x) => !x.rest).map((x) => x.note))).size, s.notes.length);
  }
  const [bar] = layout([{ beat: 0, dur: 1, midi: 66, name: "F♯" }, { beat: 1, dur: 1, midi: 66, name: "F♯" }, { beat: 2, dur: 1, midi: 65, name: "F" }], 1);
  assert.deepEqual(bar.signs.filter((s) => !s.rest).map((s) => s.sign), ["sharp", "", "natural"]);
});

test("an altered chord that the player typed has a raised 5th, and an added 9 is named", () => {
  const r = readChart("Dm7b5 | G7alt | Cm7 | C7b9");
  const tune = { id: "own-x", name: "x", key: "Cm", bpm: 120, band: "swing", form: r.form, kinds: r.kinds, typed: r.typed };
  const why = new Set();
  let n = 0;
  const chance = () => ((n = (n * 1103515245 + 12345) % 2147483648), n / 2147483648);
  for (let i = 0; i < 40; i++) for (const s of trackSteps(tune, "thirds", { instrument: "piano", level: "some" }, chance)) if (s.why) why.add(s.why);
  const all = [...why].join(" ");
  assert.match(all, /G7alt is G, B, D♯, F\./);
  assert.match(all, /C7♭9 is C, E, G, B♭, D♭\./);
});
