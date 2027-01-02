// Lists the files of the app, and packs it into a folder of its own for any web host.
//
//   node tools/app/pack.mjs              writes app/files.json, the list that the offline copy uses
//   node tools/app/pack.mjs /tmp/sitin   also writes the whole app there, with the app at the top: no other page of this site
import { readFileSync, writeFileSync, readdirSync, mkdirSync, copyFileSync, existsSync, statSync } from "node:fs";
import { join, dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const SOUNDS = ["clicks", "inst/doublebass", "inst/fingerbass", "inst/grand", "inst/vibes", "kits/bebop", "kits/hands", "kits/rusty"];
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(join(dir, f.name)) : [join(dir, f.name)]));

/** Every module that the app loads, found by its imports. */
export function modules(from = join(ROOT, "app/js/main.js")) {
  const seen = new Set();
  const go = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(/(?:from\s*|import\s*\(?\s*|addModule\(\s*new URL\(\s*)["'](\.[^"'?]+)(?:\?[^"']*)?["']/g)) go(resolve(dirname(file), m[1]));
  };
  go(from);
  return [...seen];
}
/** { app, sounds }: addresses as seen from app/. */
export function files() {
  const app = join(ROOT, "app");
  const at = (f) => relative(app, f).replaceAll("\\", "/");
  const pages = walk(app).map(at).filter((f) => !f.startsWith("js/") && !/^(files\.json|sw\.js|.*\.txt)$/.test(f));
  const sounds = SOUNDS.flatMap((d) => walk(join(ROOT, "assets/audio", d))).map(at).filter((f) => /\.(wav|mp3|m4a|ogg|json)$/.test(f));
  const about = join(app, "js/about.js");
  return { app: [...new Set([...pages, ...modules().map(at), ...(existsSync(about) ? modules(about).map(at) : [])])].sort(), sounds: sounds.sort() };
}
export const listText = () => `${JSON.stringify(files(), null, 1)}\n`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(join(ROOT, "app/files.json"), listText());
  const out = process.argv[2];
  if (out) {
    const all = files();
    const put = (rel) => {
      const from = join(ROOT, "app", rel);
      const to = join(out, rel.replace(/^\.\.\//, ""));
      mkdirSync(dirname(to), { recursive: true });
      if (/\.(js|json|html|css)$/.test(rel) && !rel.includes("audio/")) writeFileSync(to, readFileSync(from, "utf8").replaceAll("../../assets/", "../assets/"));
      else copyFileSync(from, to);
    };
    for (const f of [...all.app, ...all.sounds, "sw.js", "fonts/OFL.txt"]) put(f);
    writeFileSync(join(out, "files.json"), JSON.stringify({ app: all.app.map((f) => f.replace(/^\.\.\//, "")), sounds: all.sounds.map((f) => f.replace(/^\.\.\//, "")) }));
    // For hosts that read it (Cloudflare Pages, Netlify). The page may talk to nobody but its own host.
    writeFileSync(join(out, "_headers"), `/*\n  Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'\n  Permissions-Policy: microphone=(self), midi=(self), camera=(), geolocation=()\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n`);
    const mb = walk(out).reduce((n, f) => n + statSync(f).size, 0) / 1e6;
    console.log(`${all.app.length} files of the app and ${all.sounds.length} sounds, ${mb.toFixed(1)} MB in ${out}`);
  }
}
