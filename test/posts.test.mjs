// The posts: every real post has its files, and the numbers in the text match the data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { posts } from "../assets/js/posts.js";
import { songs, home, used, share, solos } from "../posts/twinkle-data.js";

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
