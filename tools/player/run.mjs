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
import { scenes } from "./scenes.mjs";

const root = path.resolve(process.env.SITE ?? path.join(path.dirname(fileURLToPath(import.meta.url)), "../.."));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".wasm": "application/wasm" };
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const site = `http://localhost:${server.address().port}`;

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(scenes);
for (const n of names) if (!scenes[n]) throw new Error(`No scene "${n}". There are: ${Object.keys(scenes).join(", ")}`);
const seed = Number(process.env.SEED ?? 1);
const results = {};

async function play(name, tries = 3) {
  const scene = scenes[name];
  let stutter = null;
  let p = null;
  let checks = [];
  try {
    p = await openPlayer({ site, ...scene.options });
    checks = await scene.run(p, { seed });
    if (p.errors.length) checks.push({ what: "Errors on the page", meant: "none", said: [...new Set(p.errors)].join("; "), ok: false });
  } catch (err) {
    if (err instanceof Stutter) stutter = err.message;
    checks.push({ what: "The scene ended early", meant: "no", said: err.message.split("\n")[0], ok: false });
  }
  if (p && process.env.SHOTS) {
    fs.mkdirSync(process.env.SHOTS, { recursive: true });
    await p.page.screenshot({ path: path.join(process.env.SHOTS, `${name}.png`), fullPage: true }).catch(() => {});
  }
  await p?.close();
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
