// The posts: every real post has its files, and the numbers in the text match the data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { posts } from "../assets/js/posts.js";
import { songs, home, share, solos, drift, styles, taste } from "../posts/twinkle-data.js";
import { STYLE_IDS, makeStyle, textOfStyle, tricksOfStyle } from "../posts/twinkle-styles.js";
import { CHORD_TRICKS, FULL, NOTE_TRICKS, RHYTHM_TRICKS, SOLO_NAMES, SOLO_TUNE, TUNE, makeTune, parseLine, place, readChords, voice, walkBass } from "../posts/twinkle-tune.js";
import { RANK, WORDS, wordsOf } from "../posts/twinkle-tricks.js";

test("a post with moving parts has its three files", () => {
  for (const p of posts.filter((x) => x.interactive)) {
    for (const ext of ["html", "css", "js"]) assert.ok(existsSync(`posts/${p.slug}.${ext}`), `posts/${p.slug}.${ext}`);
  }
});

test("an entry on the vinyl is a post or a page that exists", () => {
  for (const p of posts) assert.ok(p.href ? existsSync(p.href) : existsSync(`posts/${p.slug}.html`), p.title);
  assert.ok(posts.some((p) => p.href === "solos.html"));
});

test("twinkle: the numbers in the text match the data", () => {
  const text = readFileSync("posts/twinkle.html", "utf8");
  assert.ok(text.includes(`${solos.length} solos`));
  assert.ok(text.includes(`rock song is at ${home.rock}%`) && text.includes(`jazz standard at ${home.jazz}%`));
  assert.ok(share.straight < share.records && share.records < share.textbook);
  assert.ok(solos.filter(([, , v]) => v > 0).length / solos.length > 0.85);
});

test("twinkle: the two records are typical for their group", () => {
  for (const { kind, ring } of songs) {
    assert.match(ring, /^[01]+$/);
    const percent = (100 * ring.replaceAll("0", "").length) / ring.length;
    assert.ok(Math.abs(percent - home[kind]) < 3, kind);
  }
});

test("twinkle: place puts the second eighth where the split says", () => {
  assert.equal(place(2, 67), 1);
  assert.ok(Math.abs(place(3, 67) - 1.67) < 1e-9);
  assert.ok(Math.abs(place(3, 50) - 1.5) < 1e-9);
});

test("twinkle: every version fills its bars and uses sounds that exist", () => {
  assert.deepEqual(styles.map((s) => s.id), STYLE_IDS);
  for (const id of STYLE_IDS) {
    const { beats, bpm, chords, events } = makeStyle(id);
    assert.ok(bpm > 0, id);
    assert.equal(chords.reduce((sum, [, n]) => sum + n, 0), beats, id);
    assert.ok(events.some((e) => e.lead), id);
    for (const e of events) {
      assert.ok(e.at >= 0 && e.at < beats * 2 && e.gain > 0, id);
      assert.ok(existsSync(e.midi ? `assets/audio/inst/${e.sound}/manifest.json` : `assets/audio/kits/${e.sound}`), `${id} ${e.sound}`);
    }
  }
});

test("twinkle: what the text says about the styles is what the band plays", () => {
  const lead = (id) => makeStyle(id).events.filter((e) => e.lead);
  // Free: bar 1 is Twinkle in eighths. Spiritual: a phrase of three notes climbs by half steps.
  assert.deepEqual(lead("free").slice(0, 7).map((e) => e.name), ["C", "C", "G", "G", "A", "A", "G"]);
  const climb = lead("spiritual").filter((e) => e.at >= 32 && e.at < 44).map((e) => e.midi);
  assert.deepEqual([0, 3, 6, 9].map((i) => climb[i]), [77, 78, 79, 80]);
  // Fusion: only notes of the raga, and the last phrase comes three times and lands on the first beat of bar 8.
  for (const e of lead("fusion")) assert.ok([0, 1, 4, 5, 7, 9, 10].includes(e.midi % 12), e.name);
  const tihai = lead("fusion").filter((e) => e.at >= 48 && e.at <= 56);
  assert.deepEqual(tihai.map((e) => e.name).join(" "), "F E Db Bb C F E Db Bb C F E Db Bb C");
  assert.deepEqual([4, 9, 14].map((i) => tihai[i].at), [50, 53, 56]);
  // Gypsy and stride have no drums, cool has no piano.
  for (const id of ["gypsy", "stride"]) assert.ok(makeStyle(id).events.every((e) => e.midi), id);
  assert.ok(makeStyle("cool").events.every((e) => !["upright", "harp", "fmpiano"].includes(e.sound)));
  const modal = makeStyle("modal");
  const c = modal.chords.filter(([name]) => name === "C minor").reduce((sum, [, n]) => sum + n, 0);
  assert.equal(c / modal.beats, 0.75);
  for (const s of styles) {
    assert.ok(s.define && s.text && s.who && s.record, s.id);
    assert.equal(Boolean(s.what), Boolean(s.bars || s.parts), s.id);
  }
  for (const [name, values] of taste.rows) assert.equal(values.length, taste.tricks.length, name);
  for (const s of styles) for (const [, parts] of s.parts ?? []) assert.equal(parts.reduce((sum, [v]) => sum + v, 0), 100, s.id);
  for (const [name, first, late] of drift) {
    const s = styles.find((x) => x.name === name);
    if (s) assert.deepEqual([s.share, s.late], [Math.round(first), Math.round(late)], name);
  }
});

const DECKS = { chords: CHORD_TRICKS, notes: NOTE_TRICKS, rhythm: RHYTHM_TRICKS };
const phrase = (from, to) => TUNE.split(" | ").slice(from, to).join(" | ");
// The part of Twinkle that a trick is played on.
const tuneOf = (part, id) => (part === "chords" ? TUNE : id === "quote" ? phrase(0, 4) : phrase(4, 8));
const VERSIONS = [
  ...Object.entries(DECKS).flatMap(([part, list]) => list.flatMap(({ id, before, after }) => [[`${id} before`, before, tuneOf(part, id)], [id, after, tuneOf(part, id)]])),
  ...STYLE_IDS.map((id) => [id, textOfStyle(id), TUNE]),
  ["the whole song", FULL.before, SOLO_TUNE], ["the solo", FULL.after, SOLO_TUNE],
];

test("twinkle: every line fills its bars, and a note marked as Twinkle is the note of Twinkle at that moment", () => {
  for (const [id, version, tune] of VERSIONS) {
    const bars = version.line.split("|").length;
    assert.equal(parseLine(version.line).length, bars * 8, id);
    assert.equal(readChords(version.chords).reduce((sum, c) => sum + c.beats, 0), bars * 4, id);
    const real = parseLine(tune).notes;
    const marked = parseLine(version.line).notes.filter((n) => n.tune);
    for (const n of marked) assert.equal(n.midi % 12, real.find((r) => n.at >= r.at && n.at < r.at + r.len)?.midi % 12, `${id}: ${n.name} in bar ${Math.floor(n.at / 8) + 1}`);
  }
});

test("twinkle: the band has sounds for every version, and the bass and the piano stay in their range", () => {
  for (const [id, version] of VERSIONS) {
    for (const e of makeTune(version).events) assert.ok(existsSync(e.midi ? `assets/audio/inst/${e.sound}/manifest.json` : `assets/audio/kits/${e.sound}`), `${id} ${e.sound}`);
    const chords = readChords(version.chords);
    for (const b of walkBass(chords)) assert.ok(b.midi >= 33 && b.midi <= 55, `${id} bass ${b.midi}`);
    for (const v of voice(chords)) assert.ok(v[0] >= 48 && v.at(-1) <= 72, `${id} piano ${v}`);
  }
});

test("twinkle: a line does what its words say", () => {
  const red = (id) => parseLine(NOTE_TRICKS.find((t) => t.id === id).after.line).notes;
  const pcs = (id) => new Set(red(id).filter((n) => n.kind === "trick").map((n) => n.midi % 12));
  // Half step below: the next note is one half step up. Going around: one above, one below, then the target.
  const below = red("halfstep");
  below.forEach((n, i) => { if (n.kind === "trick") assert.equal(below[i + 1].midi - n.midi, 1, `${n.name} at ${n.at}`); });
  const around = red("enclosure");
  around.forEach((n, i) => {
    if (n.kind !== "trick" || around[i - 1]?.kind === "trick") return;
    const target = around[i + 2];
    assert.ok(n.midi > target.midi && around[i + 1].midi === target.midi - 1 && target.at % 2 === 0, `${n.name} at ${n.at}`);
  });
  assert.deepEqual([...pcs("wholetone")].sort((a, b) => a - b), [1, 3, 5, 7, 9, 11]);
  for (const pc of pcs("altered")) assert.ok([8, 10, 1, 3].includes(pc));
  for (const n of red("bebop").filter((x) => x.kind === "trick")) assert.equal(n.at % 2, 1);
  // The tritone sub: the bass walks from F down to C, one half step per chord.
  const roots = readChords(CHORD_TRICKS.find((t) => t.id === "tritone").after.chords).slice(3, 9).map((c) => c.pc);
  assert.deepEqual(roots, [5, 4, 3, 2, 1, 0]);
});

test("twinkle: every trick has its words, and the text has the right count", () => {
  const all = Object.entries(DECKS).flatMap(([part, list]) => list.map(({ id }) => wordsOf(id, part)));
  for (const w of all) assert.ok(w?.name && w.what && w.hear && (w.percent ? w.of && w.percent <= 100 : true), w?.name);
  assert.equal(new Set(all).size, Object.keys(WORDS).length);
  assert.ok(readFileSync("posts/twinkle.html", "utf8").includes(`${all.length} of them`));
  RANK.forEach((id, i) => assert.ok(i === 0 || WORDS[RANK[i - 1]].percent >= WORDS[id].percent, id));
  for (const id of STYLE_IDS) for (const trick of tricksOfStyle(id)) assert.ok(!trick || WORDS[trick], `${id}: ${trick}`);
  assert.ok(readFileSync("posts/twinkle.html", "utf8").includes(`${styles.length} styles`));
  assert.equal(SOLO_NAMES.length * 4, makeTune(FULL.after).beats);
});
