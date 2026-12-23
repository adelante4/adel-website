import { test } from "node:test";
import assert from "node:assert/strict";
import { colourReport, firstMissing, colourSound, ENOUGH } from "../assets/js/metronome/colours.js";
import { formMarks, scoreForm, chorusesFor, nearFor } from "../assets/js/metronome/formgame.js";
import { MY_STANDARDS } from "../assets/js/metronome/standards.js";
import { TOP_100 } from "../assets/js/metronome/top100.js";

const many = (cls, degree, n) => Array.from({ length: n }, () => ({ cls, degree }));

test("colours: names what is missing, chord type by chord type, and only with enough notes", () => {
  const notes = [...many("min", "3rd", 60), ...many("min", "11th", 20), ...many("min", "13th", 8), ...many("min", "9th", 1), ...many("maj", "9th", 20)];
  const r = colourReport(notes);
  assert.deepEqual(r.map((x) => [x.cls, x.missing]), [["min", ["9th"]], ["maj", []]]);
  assert.deepEqual(firstMissing(r), { cls: "min", degree: "9th", n: 89, rank: 0 });
  assert.deepEqual(colourReport(many("dom", "root", ENOUGH - 1))[0].missing, []);
  assert.equal(firstMissing([]), null);
  // The 6th of a major chord is its 13th.
  assert.ok(!colourReport([...many("maj", "6th", 20), ...many("maj", "3rd", 60)])[0].missing.includes("13th"));
});

test("colours: the chord you hear has the colour on top", () => {
  assert.deepEqual(colourSound("min", "9th", 2), { chord: "Dm7", notes: [50, 53, 60, 64], colour: 64 });
  assert.equal(colourSound("dom", "♯11", 7).colour - 55, 18);
});

test("form game: marks for each section of an AABA tune, then the top", () => {
  const A = [["Dm7"], ["G7"], ["Cmaj7"], ["Cmaj7"], ["Dm7"], ["G7"], ["Cmaj7"], ["A7"]];
  const B = [["Fm7"], ["Bb7"], ["Ebmaj7"], ["Ebmaj7"], ["Am7"], ["D7"], ["Dm7"], ["G7"]];
  const marks = formMarks([...A, ...A, ...B, ...A], 4);
  assert.equal(chorusesFor(32), 2);
  assert.deepEqual(marks.slice(0, 4).map((m) => m.beat), [32, 64, 96, 128]);
  assert.equal(marks.length, 8);
  assert.equal(marks[3].label, "Top");
  const r = scoreForm(marks, [32.2, 63.6, 98, 128, 150, 160, 256]);
  assert.deepEqual(r.marks.map((m) => m.verdict), ["right", "right", "close", "right", "right", "missed", "missed", "right"]);
  assert.equal(r.extra, 1);
  assert.equal(r.score, Math.round(((5 + 0.5 - 0.5) / 8) * 100));
  assert.equal(scoreForm(marks, marks.map((m) => m.beat)).score, 100);
  assert.equal(scoreForm(marks, []).score, 0);
});

test("form game: every tune in the library has marks inside its form, in order", () => {
  for (const t of [...MY_STANDARDS, ...TOP_100]) {
    const beats = t.beats ?? 4;
    const marks = formMarks(t.form, beats, 1);
    assert.ok(marks.length >= 1, t.name);
    assert.ok(marks.every((m, i) => m.beat > (marks[i - 1]?.beat ?? 0)), t.name);
    assert.equal(marks[marks.length - 1].beat, t.form.length * beats);
  }
});

test("form game: in a fast tune a tap may be more than one beat away", () => {
  assert.equal(nearFor(60), 1);
  assert.equal(nearFor(300), 3);
  assert.equal(scoreForm([{ label: "B", beat: 32, chorus: 0 }], [34], 4, nearFor(300)).score, 100);
});
