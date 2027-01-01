// The old metronome page is gone. Its address sends every old link on to songs.html with what it carries.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const script = readFileSync("metronome.html", "utf8").match(/<script>([^]*)<\/script>/)[1];
const goes = (search, hash) => {
  let to = null;
  new Function("location", script)({ search, hash, replace: (x) => (to = x) });
  return to;
};

test("an old address opens the same thing on songs.html", () => {
  assert.equal(goes("", ""), "songs.html#metronome");
  assert.equal(goes("", "#p=abc-_1"), "songs.html#p=abc-_1");
  assert.equal(goes("?tune=top-body-and-soul", ""), "songs.html?tune=top-body-and-soul");
  assert.equal(goes("?lick=eyJ2IjoxfQ", ""), "songs.html?lick=eyJ2IjoxfQ");
  assert.equal(goes("", "#licks"), "songs.html#licks");
  assert.equal(goes("", "#listen"), "songs.html#metronome/check");
});

test("no page or script links to the old page", () => {
  const files = [...readdirSync(".").filter((f) => f.endsWith(".html") && f !== "metronome.html"), ...readdirSync("posts").map((f) => `posts/${f}`), ...readdirSync("assets/js", { recursive: true }).filter((f) => f.endsWith(".js") && !f.startsWith("vendor")).map((f) => `assets/js/${f}`)];
  assert.deepEqual(files.filter((f) => /\bmetronome\.html/.test(readFileSync(f, "utf8"))), []);
});
