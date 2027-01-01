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

// --- Chops, the practice book ---
const { DRILLS, FIRST, SHIFTS, bandLink, bandSetup, cleanDone, lickLink, lickOf, moveChords, moveLine, nameOf, nextUp, shiftsOf, progress, solosLink, sourcesOf, tuneLink, versionOf } = await import("../posts/practice-drills.js");
const { decodeShare } = await import("../assets/js/metronome/share.js");
const { cleanChord } = await import("../assets/js/metronome/chords.js");
const { lickFromLink } = await import("../assets/js/metronome/book.js");
const { TOP_100 } = await import("../assets/js/metronome/top100.js");
const { STANDARDS, MY_STANDARDS } = await import("../assets/js/metronome/standards.js");
const { TUNES } = await import("../assets/js/solos/data.js");
const { linked } = await import("../assets/js/solos/core.js");

const pc = (n) => ((n % 12) + 12) % 12;
// The 3rd and the 7th (or 6th) of a chord, in half steps over the root. Music theory, not the page's own tables.
const THIRD = (kind) => (/^(m|ø|°)/.test(kind) && !kind.startsWith("maj") ? 3 : kind.includes("sus") ? 5 : 4);
const SEVENTH = (kind) => (kind.startsWith("maj") ? 11 : kind === "°" || /6$/.test(kind) ? 9 : 10);
// Each eighth of an exercise with the chord under it: { at, midi, kind, root, type }.
function under(id) {
  const d = DRILLS[id];
  const chords = readChords(d.chords);
  const starts = [];
  let at = 0;
  for (const c of chords) { starts.push([at, c]); at += c.beats * 2; }
  return parseLine(d.line).notes.map((n) => {
    const [, c] = starts.findLast(([from]) => from <= n.at + 1e-6);
    const [, type] = c.symbol.match(/^[A-G][#b]?([^/]*)/);
    return { ...n, root: c.pc, type, over: pc(n.midi - c.pc) };
  });
}
const tricks = (id) => under(id).filter((n) => n.kind === "trick");

test("practice: every trick of the cookbook has a drill, there are 14 more, and the text has the right count", () => {
  // A drill is a trick of the cookbook, or it has a part and a name of its own.
  const own = Object.keys(DRILLS).filter((id) => DRILLS[id].part);
  assert.deepEqual(Object.keys(DRILLS).filter((id) => !DRILLS[id].part).sort(), Object.keys(WORDS).sort());
  assert.equal(own.length, 14);
  for (const id of own) assert.ok(["warmup", "notes", "comping", "ears", "songs"].includes(DRILLS[id].part) && DRILLS[id].name, id);
  const names = Object.keys(DRILLS).map(nameOf);
  assert.equal(new Set(names).size, names.length);
  assert.ok(FIRST.length === 10 && new Set(FIRST).size === 10 && FIRST.every((id) => DRILLS[id]));
  const n = Object.keys(DRILLS).length;
  const text = readFileSync("posts/practice.html", "utf8");
  assert.ok(text.includes(`${n} exercises, 3 drills`));
  for (const [id, d] of Object.entries(DRILLS)) {
    for (const key of ["goal", "one"]) assert.ok(d[key].length > 20 && !d[key].includes("\u2014"), `${id} ${key}`);
    assert.equal(sourcesOf(id).length, 2, id);
    for (const [name, href] of sourcesOf(id)) assert.ok(name && /^https:\/\/[^ ]+$/.test(href), `${id} ${href}`);
  }
});

test("practice: an exercise fills four bars, and the answer and the twelve keys are as long as they say", () => {
  for (const id of Object.keys(DRILLS)) {
    assert.equal(makeTune(versionOf(id, "listen")).beats, 16, id);
    assert.equal(makeTune(versionOf(id, "answer")).beats, 32, id);
    assert.equal(makeTune(versionOf(id, "keys")).beats, 12 * 32, id);
    const alone = makeTune(versionOf(id, "alone"));
    assert.equal(alone.events.filter((e) => e.lead).length, 0, id);
    // Every other four bars are left for the player.
    const { notes } = parseLine(versionOf(id, "keys").line);
    assert.ok(notes.every((n) => Math.floor(n.at / 32) % 2 === 0), id);
  }
});

test("practice: the twelve keys are all twelve, a fourth up each time, and the line keeps its shape", () => {
  assert.deepEqual([...new Set(SHIFTS.map(pc))].sort((a, b) => a - b), [...Array(12).keys()]);
  SHIFTS.forEach((s, i) => i && assert.equal(pc(s - SHIFTS[i - 1]), 5));
  for (const [id, d] of Object.entries(DRILLS)) {
    const home = parseLine(d.line).notes;
    assert.deepEqual(shiftsOf(id).map(pc), SHIFTS.map(pc), id);
    for (const shift of shiftsOf(id)) {
      const moved = parseLine(moveLine(d.line, shift)).notes;
      assert.deepEqual(moved.map((n) => n.midi - shift), home.map((n) => n.midi), `${id} ${shift}`);
      assert.deepEqual(moved.map((n) => [n.at, n.len, n.kind]), home.map((n) => [n.at, n.len, n.kind]), `${id} ${shift}`);
      assert.ok(moved.every((n) => n.midi >= (d.comping ? 40 : 45) && n.midi <= 86), `${id} ${shift} leaves the range`);
      const chords = readChords(moveChords(d.chords, shift));
      assert.deepEqual(chords.map((c) => pc(c.pc - shift)), readChords(d.chords).map((c) => c.pc), `${id} ${shift}`);
    }
  }
  assert.equal(moveChords("C#° | Dm7 G7b9 | Fmaj7/G", 1), "D° | Ebm7 Ab7b9 | Gbmaj7/Ab");
});

test("practice: an exercise does what its words say", () => {
  const all = (id, ok, what) => assert.ok(tricks(id).length >= 3 && tricks(id).every(ok), `${id}: ${what}`);
  // 1, 3, 5, 7 of every chord, and 3, 5, 7, 9.
  for (const bar of [0, 1, 2, 3]) {
    const notes = under("sevenths").filter((n) => Math.floor(n.at / 8) === bar);
    assert.deepEqual(notes.map((n) => n.over), [0, THIRD(notes[0].type), 7, SEVENTH(notes[0].type)]);
  }
  for (const bar of [0, 1, 2]) {
    const notes = tricks("third").filter((n) => Math.floor(n.at / 8) === bar);
    assert.deepEqual(notes.map((n) => n.over), [THIRD(notes[0].type), 7, SEVENTH(notes[0].type), 2]);
  }
  // A 7th falls a half step or a whole step into the 3rd of the next chord.
  const guide = tricks("guide");
  const falls = guide.filter((n, i) => guide[i + 1] && n.over === SEVENTH(n.type) && guide[i + 1].over === THIRD(guide[i + 1].type) && [1, 2].includes(n.midi - guide[i + 1].midi));
  assert.ok(falls.length >= 2);
  // The 3rd of a 7 chord is a half step under the root of the next chord.
  const push = under("dominants");
  for (const [i, n] of push.entries()) if (n.kind === "trick") { assert.equal(n.type, "7"); assert.equal(n.over, 4); if (push[i + 1]) assert.equal(push[i + 1].midi - n.midi, 1); }
  all("blues", (n) => [4, 10].includes(n.over), "3rds and 7ths");
  // A half step below a chord note, and the chord note is on the beat.
  const steps = under("halfstep");
  for (const [i, n] of steps.entries()) if (n.kind === "trick") { const to = steps[i + 1]; assert.equal(to.midi - n.midi, 1); assert.equal(to.at % 2, 0); assert.ok([0, THIRD(to.type), 7, SEVENTH(to.type)].includes(to.over), `halfstep ${to.name}`); }
  // One above, one below, then a chord note on the beat.
  const around = under("enclosure");
  for (let i = 0; i + 2 < around.length; i++) {
    if (around[i].kind !== "trick" || around[i + 1].kind !== "trick") continue;
    const [above, below, to] = around.slice(i, i + 3);
    assert.ok(above.midi > to.midi && above.midi - to.midi <= 2 && to.midi - below.midi === 1 && to.at % 2 === 0, `enclosure ${to.name}`);
    assert.ok([0, THIRD(to.type), 7, SEVENTH(to.type)].includes(to.over));
  }
  // The bebop scale puts a chord note on every beat of the 7 chord.
  for (const n of under("bebop").filter((x) => x.type === "7" && x.at % 2 === 0)) assert.ok([0, 4, 7, 10].includes(n.over), `bebop ${n.name}`);
  // Scales over G: whole steps only; half step, whole step; the bent notes of the altered scale.
  all("wholetone", (n) => n.over % 2 === 0, "whole tone");
  all("diminished_scale", (n) => [0, 1, 3, 4, 6, 7, 9, 10].includes(n.over), "half-whole");
  all("altered", (n) => [1, 3, 6, 8].includes(n.over), "b9, #9, b5, b13");
  all("flatnine", (n) => [4, 7, 10, 1].includes(n.over), "the 7b9 chord without its root");
  assert.ok(tricks("flatnine").some((n) => n.over === 1));
  // The notes of the 7 chord a tritone away: over G7 these are b5, 7, b9 and 3 (with the 9 of Db as #5).
  all("swap", (n) => [6, 10, 1, 4, 8].includes(n.over), "Db7 over G7");
  all("tritone", (n) => [0, 4, 7, 10].includes(n.over), "Db7");
  // 1 2 3 5 on every chord of the three keys.
  const giant = tricks("giant");
  for (let i = 0; i < giant.length; i += 4) assert.deepEqual(giant.slice(i, i + 4).map((n) => n.over), [0, 2, 4, 7]);
  assert.deepEqual([...new Set(readChords(DRILLS.giant.chords).filter((c) => c.symbol.includes("maj7")).map((c) => c.pc))].sort((a, b) => a - b), [0, 4, 8]);
  // Fourths: three notes, each a fourth over the one before (F to B in the scale is one half step more).
  const fourths = tricks("fourths");
  for (let i = 0; i < fourths.length; i += 3) for (const k of [1, 2]) assert.ok([5, 6].includes(fourths[i + k].midi - fourths[i + k - 1].midi));
  // Outside: bar 2 is bar 1, a half step up.
  const out = under("outside");
  assert.deepEqual(out.filter((n) => n.at >= 8 && n.at < 16).map((n) => n.midi - 1), out.filter((n) => n.at < 8).map((n) => n.midi));
  // The falling voice of the minor chord: root, major 7th, 7th, 6th.
  assert.deepEqual(tricks("cliche").map((n) => n.over), [0, 11, 10, 9]);
  // The diminished chord has the notes of the 7 chord that leads to the next chord (C#° and A7 into Dm).
  for (const n of tricks("diminished")) assert.ok([0, 3, 6, 9].includes(n.over));
  // Back door: the b7 of Bb7 falls to the 5th of C, and the 5th of Bb7 to the 3rd of C.
  const door = under("backdoor");
  const last = door.findLast((n) => n.type === "7");
  const home = door[door.indexOf(last) + 1];
  assert.equal(pc(last.midi), 5);
  assert.equal(pc(home.midi), 4);
  // Rhythm: early is the 3rd of the next chord on the last eighth; three is a group every three eighths; a triplet and four in a beat.
  const chords = readChords(DRILLS.early.chords);
  for (const n of tricks("early")) { assert.equal(n.at % 8, 7); const next = chords[Math.floor(n.at / 8) + 1]; assert.equal(pc(n.midi - next.pc), THIRD(next.symbol.replace(/^[A-G][#b]?/, ""))); assert.ok(n.len > 1); }
  const three = tricks("three");
  three.forEach((n, i) => assert.equal(n.at, i * 3));
  assert.equal(three.length, 8);
  assert.ok(tricks("triplet").every((n) => Math.abs(n.len - 2 / 3) < 1e-9) && tricks("double").every((n) => n.len === 0.5));
  // Say it again: the same three steps on every chord, with silence around.
  const again = tricks("space");
  for (let i = 0; i < again.length; i += 3) assert.deepEqual(again.slice(i, i + 3).map((n) => n.over), [7, 5, THIRD(again[i].type)]);
  // The quote is the start of When the Saints: 1, 3, 4, 5.
  assert.deepEqual(tricks("quote").slice(0, 4).map((n) => pc(n.midi)), [0, 4, 5, 7]);
});

test("practice: a line can hold chords, and a hold makes every note of a chord longer", () => {
  const { notes, length } = parseLine("{D3 F3* C4*} - - _ E4 - _ _");
  assert.equal(length, 8);
  assert.deepEqual(notes.map((n) => [n.at, n.len, n.midi, n.kind]), [[0, 3, 50, "line"], [0, 3, 53, "trick"], [0, 3, 60, "trick"], [4, 2, 64, "line"]]);
});

// The chords of a comping drill: { at, len, midis, over, type }.
function shapes(id) {
  const out = [];
  for (const n of under(id)) {
    if (out.at(-1)?.at === n.at) { out.at(-1).midis.push(n.midi); out.at(-1).over.push(n.over); } else out.push({ at: n.at, len: n.len, midis: [n.midi], over: [n.over], type: n.type });
  }
  return out;
}
// Can one hand hold it? Every note on a string of its own, within four frets, open strings free.
function holds(midis) {
  const OPEN = [40, 45, 50, 55, 59, 64];
  const go = (i, from, frets) => {
    if (i === midis.length) { const f = frets.filter(Boolean); return !f.length || Math.max(...f) - Math.min(...f) <= 4; }
    return OPEN.some((open, s) => s >= from && midis[i] >= open && midis[i] - open <= 17 && go(i + 1, s + 1, [...frets, midis[i] - open]));
  };
  return go(0, 0, []);
}

test("practice: the new drills do what their words say", () => {
  const MAJOR = [0, 2, 4, 5, 7, 9, 11];
  // The scale as chords: seven triads, then seven 7th chords, each on the next note of the scale, stacked in thirds.
  const scale = tricks("scale");
  const groups = [...Array(7).keys()].map((i) => scale.slice(i * 3, i * 3 + 3)).concat([...Array(7).keys()].map((i) => scale.slice(21 + i * 4, 25 + i * 4)));
  assert.equal(scale.length, 49);
  groups.forEach((g, i) => {
    assert.equal(pc(g[0].midi), MAJOR[i % 7]);
    g.forEach((n, k) => { assert.ok(MAJOR.includes(pc(n.midi))); if (k) assert.ok([3, 4].includes(n.midi - g[k - 1].midi)); });
  });
  // 5-3-2-1 and 3-5-1-2.
  const cells = tricks("cells");
  for (let i = 0; i < cells.length; i += 8) { const t = THIRD(cells[i].type); assert.deepEqual(cells.slice(i, i + 8).map((n) => n.over), [7, t, 2, 0, t, 7, 0, 2]); }
  // No rest, and a new chord starts on one of its notes, a step from the note before.
  const endless = under("endless");
  assert.equal(endless.length, 32);
  endless.forEach((n, i) => { assert.equal(n.at, i); if (i % 8 === 0) assert.ok([0, THIRD(n.type), 7, SEVENTH(n.type)].includes(n.over) && n.kind === "trick"); });
  for (const i of [8, 16, 24, 32]) assert.ok(Math.abs(endless[i % 32].midi - endless[i - 1].midi) <= 2);
  // Minor pentatonic of D, then of E.
  for (const n of tricks("pentatonic")) assert.ok([0, 3, 5, 7, 10].includes(pc(n.midi - (n.at < 16 ? 2 : 4))), n.name);
  // F and G major, one after the other, three notes each.
  const pair = tricks("triadpair");
  assert.equal(pair.length, 24);
  for (let i = 0; i < 24; i += 3) assert.deepEqual(pair.slice(i, i + 3).map((n) => pc(n.midi - (i % 6 ? 7 : 5))).sort((a, b) => a - b), [0, 4, 7]);

  // Every shape fits one hand in every key.
  for (const id of ["shells", "nearest", "charleston", "shifted"]) for (const s of shapes(id)) for (const shift of shiftsOf(id)) assert.ok(holds(s.midis.map((m) => m + shift)), `${id} ${s.midis} ${shift}`);
  for (const id of ["shells", "charleston", "shifted"]) for (const s of shapes(id)) assert.deepEqual(s.over, [0, SEVENTH(s.type), THIRD(s.type)].sort((a, b) => s.over.indexOf(a) - s.over.indexOf(b)), id);
  // Four voices: two stay and two fall a step or less, and the red ones are those that moved.
  const near = shapes("nearest");
  const red = under("nearest").filter((n) => n.kind === "trick").map((n) => `${n.at} ${n.midi}`);
  const moved = [];
  for (const i of [1, 2, 4, 5]) {
    const steps = near[i].midis.map((m, k) => near[i - 1].midis[k] - m);
    assert.deepEqual(steps.filter(Boolean).length, 2);
    assert.ok(steps.every((x) => x >= 0 && x <= 2));
    steps.forEach((x, k) => x && moved.push(`${near[i].at} ${near[i].midis[k]}`));
  }
  assert.deepEqual(red, moved);
  for (const s of near) assert.ok(s.over.length === 4 && s.over.every((o) => [0, THIRD(s.type), 7, SEVENTH(s.type)].includes(o)) && Math.min(...s.midis) >= 50);
  // The Charleston: 1 and the "and" of 2. Moved: half a beat later in each bar.
  assert.deepEqual(shapes("charleston").map((s) => s.at), [0, 3, 8, 11, 16, 19, 24, 27]);
  assert.deepEqual(shapes("shifted").map((s) => s.at), [0, 3, 9, 12, 18, 21, 27, 30]);
  // The piano of the band is silent while the player comps, and only then.
  for (const [id, d] of Object.entries(DRILLS)) assert.equal(makeTune(versionOf(id, "alone")).events.some((e) => e.sound === "upright"), !d.comping, id);

  // Ears: the 3rd of each chord for a whole bar.
  for (const id of ["singthirds", "onejob"]) for (const n of under(id)) assert.equal(n.over, THIRD(n.type), id);
  assert.ok(under("singthirds").every((n) => n.len === 8));
  for (const id of ["singthirds", "blind", "record"]) assert.ok(DRILLS[id].ear);
  // Twinkle: 1 1 5 5 6 6 5, and every red note is a half step under the next note.
  const tune = under("melody");
  assert.deepEqual(tune.filter((n) => n.tune).map((n) => pc(n.midi)), [0, 0, 7, 7, 9, 9, 7]);
  tune.forEach((n, i) => n.kind === "trick" && assert.ok(Math.abs(tune[i + 1].midi - n.midi) === 1));
});

test("practice: the links open what they say in the metronome, the lick book and Solos", () => {
  const library = [...TOP_100, ...STANDARDS, ...MY_STANDARDS];
  for (const [id, d] of Object.entries(DRILLS)) {
    const setup = decodeShare(bandLink(id).split("#p=")[1]);
    assert.ok(setup, id);
    assert.equal(setup.harmony.form.length, 48, id);
    assert.deepEqual(setup.harmony.form, bandSetup(id).h.form.map((bar) => bar.map((c) => cleanChord(c, "?"))), id);
    assert.ok(!JSON.stringify(setup.harmony.form).includes("?"), id);
    assert.ok(setup.harmony.on === !d.comping && setup.bass.on && setup.groove.style === "jazz" && setup.pattern.bpm === d.bpm, id);
    // The roots of the band are the roots of the exercise, key after key.
    const roots = SHIFTS.flatMap((s) => readChords(moveChords(d.chords, s)).map((c) => c.pc));
    assert.deepEqual(setup.harmony.form.flat().map((c) => pc("C D EF G A B".indexOf(c[0]) + (c[1] === "b" ? -1 : c[1] === "#" ? 1 : 0))), roots, id);

    // Chords are not a lick.
    if (d.comping) assert.equal(lickLink(id), null, id);
    else {
      const lick = lickFromLink(lickLink(id).split("lick=")[1]);
      assert.ok(lick, id);
      assert.equal(lick.name, nameOf(id));
      assert.deepEqual(lick.notes.map((n) => n.midi), parseLine(d.line).notes.map((n) => n.midi), id);
      assert.equal(lick.over.length, 4, id);
      // On a guitar: low E to the 19th fret of the high E string.
      assert.ok(lickOf(id).notes.every((n) => n.midi >= 40 && n.midi <= 83 && n.beat < 16), id);
    }

    assert.ok(library.some((t) => t.id === d.tune[0]) && tuneLink(id).endsWith(`?tune=${d.tune[0]}`), `${id}: ${d.tune[0]} is not a tune of the metronome`);
    // A link to Solos stands only where Solos has a solo, and nowhere else is it left out.
    assert.equal(Boolean(linked(TUNES, d.tune[0])?.solos.length), solosLink(id) !== null, `${id}: ${d.tune[1]} on Solos`);
  }
});

test("practice: what is done counts in percent, and a broken save does no harm", () => {
  const ids = ["a", "b"];
  assert.deepEqual(progress({}, ids), { count: 0, all: 6, percent: 0 });
  assert.deepEqual(progress({ a: [true, true, true], b: [true, false, false] }, ids), { count: 4, all: 6, percent: 67 });
  assert.equal(nextUp({ a: [true, true, true] }, ids), "b");
  assert.equal(nextUp({ a: [true, true, true], b: [true, true, true] }, ids), null);
  assert.deepEqual(cleanDone({ halfstep: [true, "yes"], nothing: [true], guide: "x" }), { halfstep: [true, false, false] });
  assert.deepEqual(cleanDone("x"), {});
  // The day of a tick stays, and a made-up one does not.
  assert.deepEqual(cleanDone({ guide: ["2027-01-01", "soon", true] }), { guide: ["2027-01-01", false, true] });
  assert.equal(progress({ guide: ["2027-01-01", false, true] }, ["guide"]).count, 2);
  assert.equal(progress(cleanDone({ halfstep: [true, true, true, true] })).count, 3);
});
