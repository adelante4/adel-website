// Runs the simulated player through the site, and prints what was played next to what the page says.
//
//   apt-get install pulseaudio pulseaudio-utils ffmpeg     (once; Linux)
//   NODE_PATH=$(npm root -g) node tools/player/run.mjs                 all scenes, two at a time
//   NODE_PATH=$(npm root -g) node tools/player/run.mjs steady rubato   some of them
//   SEED=2 SHOTS=/tmp/shots JSON=/tmp/result.json ...                  another player, screenshots, the numbers as a file
//   SITE=../other-copy ...                              another copy of the site, to compare two versions
//
// Playwright must be installed. It ends with an error when a check fails.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openPlayer, Stutter } from "./player.mjs";
import { scenes as listening } from "./scenes.mjs";
import { bandScenes } from "./scenes-band.mjs";
import { lickScenes } from "./scenes-licks.mjs";
import { pageScenes } from "./scenes-page.mjs";
import { songScenes } from "./scenes-songs.mjs";
import { soloScenes } from "./scenes-solo.mjs";
import { handScenes } from "./scenes-hands.mjs";
import { backingScenes } from "./scenes-backing.mjs";
import { collectionScenes } from "./scenes-collection.mjs";
import { tabScenes } from "./scenes-tab.mjs";
import { writeScenes } from "./scenes-write.mjs";
import { todayScenes } from "./scenes-today.mjs";
import { appScenes } from "./scenes-app.mjs";

const scenes = { ...listening, ...bandScenes, ...lickScenes, ...pageScenes, ...songScenes, ...soloScenes, ...handScenes, ...backingScenes, ...collectionScenes, ...tabScenes, ...writeScenes, ...todayScenes, ...appScenes };

const root = path.resolve(process.env.SITE ?? path.join(path.dirname(fileURLToPath(import.meta.url)), "../.."));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".wasm": "application/wasm" };
/** Each player gets a site of its own, so one can lose the connection while the others play. */
async function openSite() {
  const changed = new Map();
  const make = (port) =>
    new Promise((done) => {
      const server = http.createServer((req, res) => {
        const name = decodeURIComponent(new URL(req.url, "http://x").pathname);
        const file = path.join(root, name);
        if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
        res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
        if (changed.has(name)) return res.end(changed.get(name));
        fs.createReadStream(file).pipe(res);
      });
      server.listen(port, "127.0.0.1", () => done(server));
    });
  let server = await make(0);
  const { port } = server.address();
  return {
    url: `http://localhost:${port}`,
    /** Publishes a new version of one file, for this player only. */
    change(name, edit) {
      changed.set(name, edit(fs.readFileSync(path.join(root, name), "utf8")));
    },
    unplug() {
      server.close();
      server.closeAllConnections();
    },
    async plug() {
      server = await make(port);
    },
  };
}

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(scenes);
for (const n of names) if (!scenes[n]) throw new Error(`No scene "${n}". There are: ${Object.keys(scenes).join(", ")}`);
const seed = Number(process.env.SEED ?? 1);
const results = {};

async function play(name, tries = 3) {
  const scene = scenes[name];
  let stutter = null;
  let p = null;
  const site = await openSite();
  let checks = [];
  try {
    p = await openPlayer({ site: site.url, ...scene.options });
    checks = await scene.run(p, { seed, site });
    if (p.errors.length) checks.push({ what: "Errors on the page", meant: "none", said: [...new Set(p.errors)].join("; "), ok: false });
  } catch (err) {
    if (err instanceof Stutter) stutter = err.message;
    checks.push({ what: "The scene ended early", meant: "no", said: process.env.WHY ? err.stack : err.message.split("\n")[0], ok: false });
  }
  if (p && process.env.SHOTS) {
    fs.mkdirSync(process.env.SHOTS, { recursive: true });
    await p.page.screenshot({ path: path.join(process.env.SHOTS, `${name}.png`), fullPage: true }).catch(() => {});
  }
  await p?.close();
  site.unplug();
  if (stutter && tries > 1) {
    console.log(`\n${name}: thrown out, played again. ${stutter}`);
    return play(name, tries - 1);
  }
  results[name] = { says: scene.says, checks };
  const lines = checks.map((c) => `  ${c.ok ? "ok   " : "WRONG"} ${c.what}: played ${c.meant}, page says ${c.said}`);
  console.log([`\n${name}: ${scene.says}`, ...lines].join("\n"));
}

const queue = [...names];
await Promise.all(Array.from({ length: Number(process.env.JOBS ?? 2) }, async () => { while (queue.length) await play(queue.shift()); }));
if (process.env.JSON) fs.writeFileSync(process.env.JSON, JSON.stringify(results, null, 1));
const all = Object.values(results).flatMap((r) => r.checks);
console.log(`\n${all.filter((c) => c.ok).length} of ${all.length} checks agree.`);
process.exit(all.every((c) => c.ok) ? 0 : 1);
