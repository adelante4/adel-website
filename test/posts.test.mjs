// The posts: every real post has its files, and the numbers in the text match the data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { posts } from "../assets/js/posts.js";
import { songs, home, used, share, solos, drift, styles } from "../posts/twinkle-data.js";
import { makeStyle, place } from "../posts/twinkle-styles.js";

test("a post with moving parts has its three files", () => {
  for (const p of posts.filter((x) => x.interactive)) {
    for (const ext of ["html", "css", "js"]) assert.ok(existsSync(`posts/${p.slug}.${ext}`), `posts/${p.slug}.${ext}`);
  }
});

test("twinkle: the numbers in the text match the data", () => {
  const text = readFileSync("posts/twinkle.html", "utf8");
  assert.ok(text.includes(`${solos.length} solos`));
  assert.ok(text.includes(`rock song is at ${home.rock}%`) && text.includes(`jazz standard at ${home.jazz}%`));
  assert.equal(Math.round((used.rock / 100) * 12), 5);
  assert.equal(Math.round((used.jazz / 100) * 12), 8);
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
  for (const id of ["plain", "chords", "notes", "band", ...styles.map((s) => s.id)]) {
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
  const spiritual = makeStyle("spiritual").events.filter((e) => e.lead);
  assert.equal(new Set(spiritual.filter((e) => e.at % 8 === 0).map((e) => e.midi % 12)).size, 12);
  const modal = makeStyle("modal");
  const c = modal.chords.filter(([name]) => name === "C minor").reduce((sum, [, n]) => sum + n, 0);
  assert.equal(c / modal.beats, 0.75);
  for (const s of styles) assert.ok(s.define && s.text && s.what && s.who && s.record, s.id);
  for (const s of styles) for (const [, parts] of s.parts ?? []) assert.equal(parts.reduce((sum, [v]) => sum + v, 0), 100, s.id);
  for (const [name, first, late] of drift) {
    const s = styles.find((x) => x.name === name);
    if (s) assert.deepEqual([s.share, s.late], [Math.round(first), Math.round(late)], name);
  }
});
