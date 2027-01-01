// The menu that every page has: the same links in the same order, and the page you are on is marked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

// metronome.html only sends old links on to songs.html.
const pages = readdirSync(".").filter((f) => f.endsWith(".html") && f !== "metronome.html");
const menu = (f) => [...(readFileSync(f, "utf8").match(/<nav class="menu"[^]*?<\/nav>/)?.[0] ?? "").matchAll(/<a href="([^"]+)"( aria-current="\w+")?>([^<]+)</g)];

test("every page has the same menu", () => {
  const want = menu("index.html").map((m) => [m[1], m[3]]);
  assert.ok(want.length >= 3);
  for (const [href] of want) assert.ok(existsSync(href.split("#")[0]), href);
  for (const f of pages) assert.deepEqual(menu(f).map((m) => [m[1], m[3]]), want, f);
});

test("the menu marks the page you are on, Notes on a post and on Solos, and Jam on a recording", () => {
  for (const f of pages) {
    const here = menu(f).filter((m) => m[2]).map((m) => m[1]);
    const want = ["post.html", "solos.html"].includes(f) ? "notes.html" : f === "transcribe.html" ? "songs.html" : f;
    assert.deepEqual(here, menu(f).some((m) => m[1] === want) ? [want] : [], f);
  }
});

test("every page loads the same version of site.css", () => {
  assert.equal(new Set(pages.map((f) => readFileSync(f, "utf8").match(/site\.css\?v=(\w+)/)[1])).size, 1);
});
