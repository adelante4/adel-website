// The Solos page: the list of solos, the search, and the links.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TUNES } from "../assets/js/solos/data.js";
import { TOP_100 } from "../assets/js/metronome/top100.js";
import { MY_STANDARDS } from "../assets/js/metronome/standards.js";
import { find, linked, address, asked, chartOf, instruments, describe, links, INSTRUMENTS } from "../assets/js/solos/core.js";

const all = TUNES.flatMap((t) => t.solos.map((s) => ({ ...s, on: t.name })));

test("the tunes are the metronome's top 100, in the same order, and then the rest of My standards", () => {
  assert.deepEqual(TUNES.slice(0, 100).map((t) => t.id), TOP_100.map((t) => t.id));
  assert.ok(TUNES.slice(100).every((t) => t.mine && !t.rank));
  assert.equal(new Set(TUNES.map((t) => t.id)).size, TUNES.length);
});

// The list "My Standards", read on 25 December 2026.
test("each of My standards has a solo on the tune itself", () => {
  const list = ["All of Me", "Anthropology", "Autumn Leaves", "Blue Monk", "Days of Wine and Roses", "I Got Rhythm", "Manhã de Carnaval", "Maiden Voyage", "Night in Tunisia", "Oleo", "So What", "Softly", "Stella", "There Will Never Be Another You", "Wave"];
  const mine = find(TUNES, { mine: true });
  assert.equal(mine.length, list.length);
  for (const name of list) assert.ok(mine.find((t) => t.name.startsWith(name))?.solos.some((s) => !s.tune), name);
});

test("each of My standards has a solo with a MIDI file", () => {
  for (const t of find(TUNES, { mine: true })) assert.ok(t.solos.some((s) => links(s, t.name).some((l) => l.text.includes("MIDI"))), t.name);
});

test("every chart in My standards leads to its tune, and every tune to a chart the band has", () => {
  const plain = (s) => s.toLowerCase().replace(/^a /, "").replace(/[^a-z ]/g, "");
  for (const p of MY_STANDARDS) assert.equal(plain(linked(TUNES, p.id).name).slice(0, 4), plain(p.name).slice(0, 4));
  const charts = new Set([...TOP_100, ...MY_STANDARDS].map((p) => p.id));
  for (const t of TUNES) assert.ok(charts.has(chartOf(t)), t.name);
  assert.equal(linked(TUNES, "nothing"), undefined);
});

test("every solo has a player, a known instrument and working facts", () => {
  for (const s of all) {
    assert.ok(s.player && INSTRUMENTS[s.instrument], JSON.stringify(s));
    if (s.year) assert.ok(s.year > 1920 && s.year < 2027, JSON.stringify(s));
    assert.doesNotMatch(Object.values(describe(s)).join(" "), /undefined|null|NaN/);
  }
});

test("no solo is listed twice", () => {
  const keys = all.map((s) => s.weimar ?? `${s.on} ${s.player} ${s.url ?? s.musescore}`);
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
  assert.equal(find(TUNES, { all: true }).length, 109);
  assert.ok(find(TUNES).every((t) => t.solos.length));
  assert.deepEqual(find(TUNES, { text: "zzz", all: true }), []);
  assert.deepEqual(find(TUNES, { text: "manha" }).map((t) => t.id), ["my-manha"]);
  assert.equal(instruments(TUNES)[0], "ts");
});

test("the filters survive the way into an address and back", () => {
  const q = { text: "a train & more", instrument: "g", all: true, mine: true };
  assert.deepEqual(asked(address(q)), q);
  assert.equal(address({ text: " ", instrument: "" }), "");
  assert.deepEqual(asked("?instrument=toString&q=parker"), { text: "parker", instrument: "", all: false, mine: false });
});
