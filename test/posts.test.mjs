// The posts: every real post has its files, and the numbers in the text match the data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { posts } from "../assets/js/posts.js";
import { top, rest, pairs } from "../posts/home-chord-data.js";

test("a post with moving parts has its three files", () => {
  for (const p of posts.filter((x) => x.interactive)) {
    for (const ext of ["html", "css", "js"]) assert.ok(existsSync(`posts/${p.slug}.${ext}`), `posts/${p.slug}.${ext}`);
  }
});

test("home-chord: the counts in the text match the data", () => {
  const text = readFileSync("posts/home-chord.html", "utf8");
  const wins = pairs.filter(([t, r]) => top[t][4] < rest[r][4]).length;
  assert.ok(text.includes(`${wins} of the ${pairs.length} pairs`));
  assert.ok(text.includes(`${top.length + rest.length} songs`));
  assert.ok(text.includes(`${top.length} top 100 songs and ${rest.length} songs`));
});

test("home-chord: the two songs of a pair have nearly the same melody number", () => {
  for (const [t, r, a, b] of pairs) {
    assert.ok(Math.abs(top[t][3] - rest[r][3]) < 4, top[t][0]);
    assert.match(a + b, /^[0-5]+$/);
  }
});
