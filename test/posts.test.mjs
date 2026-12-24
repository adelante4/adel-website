// The posts: every real post has its files, and the numbers in the text match the data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { posts } from "../assets/js/posts.js";
import { solos, players, tempos, accent, ends, chord, notes } from "../posts/jazz-feel-data.js";

test("a post with moving parts has its three files", () => {
  for (const p of posts.filter((x) => x.interactive)) {
    for (const ext of ["html", "css", "js"]) assert.ok(existsSync(`posts/${p.slug}.${ext}`), `posts/${p.slug}.${ext}`);
  }
});

test("jazz-feel: the numbers in the text match the data", () => {
  const text = readFileSync("posts/jazz-feel.html", "utf8");
  const code = readFileSync("posts/jazz-feel.js", "utf8");
  const shares = solos.map(([, , v]) => v).sort((a, b) => a - b);
  assert.ok(text.includes(`${solos.length} solos`));
  assert.ok(code.includes(`Not one of the ${solos.length} solos`));
  assert.ok(shares.at(-1) < 200 / 3);
  assert.equal(Math.round(shares[(shares.length - 1) / 2]), 55);
  const late = solos.filter(([, , , v]) => v > 0).length;
  assert.ok(text.includes(`<b>${Math.round((100 * late) / solos.length)}%</b>`));
  assert.ok(text.includes(`Show all ${players.length} players`));
  assert.ok(code.includes(`you still get ${chord[3][1]}%`));
});

test("jazz-feel: every number on a chart is a percentage", () => {
  const rows = [...players, ...tempos, ...ends, ...chord, ...notes, ["all", accent]];
  for (const [name, v] of rows) assert.ok(name && v >= 0 && v <= 100, name);
  for (const i of [ends[1], chord[2], notes[0]]) assert.equal(i[0], "Jazz solos");
});
