// The menu that every page has: the same links in the same order, and the page you are on is marked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const pages = readdirSync(".").filter((f) => f.endsWith(".html"));
const menu = (f) => [...(readFileSync(f, "utf8").match(/<nav class="menu"[^]*?<\/nav>/)?.[0] ?? "").matchAll(/<a href="([^"]+)"( aria-current="\w+")?>([^<]+)</g)];

test("every page has the same menu, with Solos in it", () => {
  const want = menu("index.html").map((m) => [m[1], m[3]]);
  assert.ok(want.some(([href, name]) => href === "solos.html" && name === "Solos"));
  for (const [href] of want) assert.ok(existsSync(href), href);
  for (const f of pages) assert.deepEqual(menu(f).map((m) => [m[1], m[3]]), want, f);
});

test("the menu marks the page you are on, and Notes on a post", () => {
  for (const f of pages) {
    const here = menu(f).filter((m) => m[2]).map((m) => m[1]);
    const want = f === "post.html" ? "notes.html" : f;
    assert.deepEqual(here, menu(f).some((m) => m[1] === want) ? [want] : [], f);
  }
});

test("every page loads the same version of site.css", () => {
  assert.equal(new Set(pages.map((f) => readFileSync(f, "utf8").match(/site\.css\?v=(\w+)/)[1])).size, 1);
});
