// The Solos page: the list of solos, the search, and the links.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TUNES } from "../assets/js/solos/data.js";
import { TOP_100 } from "../assets/js/metronome/top100.js";
import { find, instruments, describe, links, INSTRUMENTS } from "../assets/js/solos/core.js";

const all = TUNES.flatMap((t) => t.solos.map((s) => ({ ...s, on: t.name })));

test("the tunes are the metronome's top 100, in the same order", () => {
  assert.deepEqual(TUNES.map((t) => t.id), TOP_100.map((t) => t.id));
});

test("every solo has a player, a known instrument and working facts", () => {
  for (const s of all) {
    assert.ok(s.player && INSTRUMENTS[s.instrument], JSON.stringify(s));
    if (s.year) assert.ok(s.year > 1920 && s.year < 2027, JSON.stringify(s));
    assert.doesNotMatch(Object.values(describe(s)).join(" "), /undefined|null|NaN/);
  }
});

test("no solo is listed twice", () => {
  const keys = all.map((s) => s.weimar ?? `${s.on} ${s.player} ${s.url}`);
  assert.equal(new Set(keys).size, keys.length);
});

test("every link is a full https or http address without spaces, and no notes are in the file", () => {
  for (const s of all) for (const l of links(s, s.on)) {
    assert.match(l.href, /^https?:\/\/[^\s]+$/);
    assert.ok(l.text);
  }
  for (const s of all) assert.ok(!("notes" in s));
});

// Known recordings, from any discography.
test("famous solos are there, with the right year", () => {
  const year = (tune, player) => find(TUNES, { text: player }).find((t) => t.name === tune)?.solos.map((s) => s.year);
  assert.deepEqual(year("Body and Soul", "Coleman Hawkins"), [1939]);
  assert.deepEqual(year("Embraceable You", "Charlie Parker"), [1947]);
  assert.deepEqual(year("Oh, Lady Be Good!", "Lester Young"), [1936]);
  const kokoOn = TUNES.find((t) => t.solos.some((s) => s.tune === "Ko-Ko")).name;
  assert.match(kokoOn, /^Cherokee/);
});

test("the search", () => {
  assert.deepEqual(find(TUNES, { text: "body and soul" }).map((t) => t.rank), [1]);
  assert.ok(find(TUNES, { text: "a train" }).some((t) => t.name.includes("Train")));
  assert.ok(find(TUNES, { text: "parker" }).every((t) => t.solos.every((s) => s.player === "Charlie Parker")));
  assert.ok(find(TUNES, { instrument: "g" }).every((t) => t.solos.every((s) => s.instrument === "g")));
  assert.equal(find(TUNES, { all: true }).length, 100);
  assert.ok(find(TUNES).every((t) => t.solos.length));
  assert.deepEqual(find(TUNES, { text: "zzz", all: true }), []);
  assert.equal(instruments(TUNES)[0], "ts");
});
