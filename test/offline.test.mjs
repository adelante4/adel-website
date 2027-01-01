// The service worker saves the files listed in offline-manifest.json. If a file is added or a sound rebuilt
// and the list is not regenerated, offline users would get stale or missing files. Run: node tools/offline-manifest.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { posix } from "node:path";
import { buildManifest } from "../tools/offline-manifest.mjs";

test("offline-manifest.json is up to date", () => {
  const saved = JSON.parse(readFileSync("offline-manifest.json", "utf8"));
  assert.deepEqual(saved, buildManifest(), "run: node tools/offline-manifest.mjs");
});

test("every saved app file exists and the manifest points at real icons", () => {
  const m = buildManifest();
  for (const f of m.shell) assert.ok(existsSync(f), f);
  const web = JSON.parse(readFileSync("manifest.webmanifest", "utf8"));
  for (const i of web.icons) assert.ok(existsSync(i.src), i.src);
  assert.equal(web.start_url, "songs.html");
  // The id is the start page of before, so an app that is installed already is updated and not a second one.
  assert.equal(web.id, "/adel-website/metronome.html");
});

test("every module that a saved module imports is saved too", () => {
  const { shell } = buildManifest();
  const lost = [];
  for (const f of shell.filter((p) => p.endsWith(".js"))) {
    for (const [, to] of readFileSync(f, "utf8").matchAll(/^(?:import|export)\b[^;]*?\bfrom "(\.[^"?]+)/gm)) {
      const path = posix.join(posix.dirname(f), to);
      if (!shell.includes(path)) lost.push(`${f} needs ${path}`);
    }
  }
  assert.deepEqual(lost, []);
});
