// What a person does with a whole collection of solos: opens the zip, searches it, plays a solo with the band, and finds it all again the next day.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { sleep } from "./player.mjs";
import { RATE } from "./guitar.mjs";
import { bassNote, between, hits } from "./ear.mjs";
import { toStart } from "./scenes.mjs";
import { zipFile } from "../../test/helpers/zip.mjs";
import { trioSolo, trioFiles, LEAVES } from "../../test/helpers/trio.mjs";

const same = (what, meant, said) => ({ what, meant, said, ok: meant === said });
const key = async (p, k) => { await p.page.evaluate(() => document.activeElement?.blur()); await p.page.keyboard.press(k); };
const NAMES = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

/** The zip files of the two databases, fetched once and kept outside the repo, because the notes belong to others. */
async function fetched(name, url) {
  const dir = path.join(os.homedir(), ".cache", "adel-website-player"), file = path.join(dir, name);
  if (!fs.existsSync(file)) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`No collection to open: ${r.status}`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  }
  return file;
}
const settled = (p) => p.page.waitForFunction(() => !document.querySelector("#colStatus").textContent, null, { timeout: 60000 });
const ready = (p) => p.page.waitForFunction(() => !document.querySelector("#bandWait").textContent && !document.querySelector("#handsWait").textContent, null, { timeout: 40000 });
async function openRow(p, search, row) {
  await p.page.fill("#colSearch", search);
  await p.page.locator("#colList button").filter({ hasText: row }).first().click();
  await settled(p);
  await ready(p);
  await sleep(500);
}
const collections = (p) => p.page.locator("#colNames .sess > span").allTextContents().then((t) => t.join(", "));

export const collectionScenes = {
  collection: {
    says: "Transcribe: opens a zip of piano trio solos, finds one, hears the band play its changes, and finds it again the next day.",
    options: { guitar: "made", path: "/transcribe.html" },
    async run(p) {
      const { page } = p, checks = [];
      // Autumn Leaves from the bridge, three semitones up. The page is told the tune, not the key and not the place.
      const FIRST = 16, UP = 3, solo = trioSolo({ first: FIRST, up: UP, bars: 40 });
      const zip = zipFile({ ...trioFiles("a", "Autumn Leaves", "Ann Example", 1961, solo), ...trioFiles("b", "Nobody's Tune", "Bo Sample", 1999, solo), ...trioFiles("c", "Autumn Leaves", "Cy Third", 1970, trioSolo({ bars: 8 })) });
      await page.setInputFiles("#colZip", { name: "trio.zip", mimeType: "application/zip", buffer: zip });
      await page.waitForSelector("#colList button");
      await settled(p);
      checks.push(same("The solos in the list", "Autumn Leaves / Ann Example, 1961, Invented; Autumn Leaves / Cy Third, 1970, Invented; Nobody's Tune / Bo Sample, 1999, Invented",
        (await page.locator("#colList button").evaluateAll((all) => all.map((b) => [...b.children].map((c) => c.textContent).join(" / ")))).join("; ")));
      await page.check("#colTunes");
      checks.push(same("Only the standards", "2 solos", await p.text("#colCount")));
      await page.uncheck("#colTunes");
      await openRow(p, "leaves 1961", "Ann Example");
      checks.push(same("The solo is open", "Autumn Leaves, Ann Example, 1961.mid", await p.text("#title")));

      // The melody alone, then the band's bass alone.
      const root = (bar) => (LEAVES[(FIRST + bar) % 32][0] + UP) % 12, BARS = 12, BAR = 2;
      const levels = async (want) => { for (const part of ["Solo", "Piano", "Bass", "Drums"]) await page.getByLabel(part, { exact: true }).fill(String(want[part] ?? 0)); await sleep(200); };
      if ((await page.getAttribute("#loop", "aria-pressed")) === "true") await page.click("#loop");
      await levels({ Bass: 1 });
      for (let i = 0; i < 6; i++) await toStart(p);
      const from = p.room.now, seen = [];
      await key(p, " ");
      while (p.room.now < from + (0.4 + BARS * BAR + 0.5) * RATE) {
        const c = await p.text("#chordNow");
        if (c && c !== seen.at(-1)) seen.push(c);
        await sleep(20);
      }
      const x = p.room.heard(from);
      await key(p, " ");
      const named = seen.slice(0, 8).map((c) => /^[A-G][b#]?/.exec(c)[0]);
      const meant = []; for (let b = 0; meant.length < 8; b++) if (NAMES[root(b)] !== meant.at(-1)) meant.push(NAMES[root(b)]);
      checks.push(same("The chords on the page while it plays", meant.join(" "), named.map((n) => ({ Gb: "F#" })[n] ?? n).join(" ")));
      // The bass starts on the first bar line, so its first sound gives the clock.
      const low = between(x, RATE, 0, 200), zero = hits(low, RATE, { over: 0.1 })[0];
      const heard = Array.from({ length: BARS }, (_, b) => bassNote(low, RATE, zero + (b * BAR + 0.05) * RATE, 0.4) % 12);
      const right = heard.filter((m, b) => m === root(b)).length;
      checks.push({ what: "The bass on beat one of each bar", meant: Array.from({ length: BARS }, (_, b) => NAMES[root(b)]).join(" "), said: heard.map((m) => NAMES[m]).join(" "), ok: right >= BARS - 1 });

      // The other solo: the page has no changes for it. The third is too short to be sure of.
      await openRow(p, "nobody", "Bo Sample");
      checks.push(same("A tune with no changes here", "no band, and it says why", `${(await page.isVisible("#bandOn")) ? "a band" : "no band"}, ${/bar lines of this solo, but no changes/.test(await p.text("#bandInfo")) ? "and it says why" : "without a word"}`));

      await openRow(p, "leaves 1961", "Ann Example");
      await sleep(700);
      await page.reload();
      await page.waitForFunction(() => /Autumn/.test(document.querySelector("#title").textContent));
      await ready(p);
      checks.push(same("The next day", "Jazz Trio Database · 3 solos; Autumn Leaves with its band", `${await collections(p)}; ${(await p.text("#title")).split(",")[0]} ${(await page.isVisible("#bandOn")) ? "with its band" : "without a band"}`));
      await openRow(p, "cy", "Cy Third");
      checks.push(same("Another solo the next day", "Autumn Leaves, Cy Third, 1970.mid", await p.text("#title")));

      await page.setInputFiles("#colZip", { name: "broken.zip", mimeType: "application/zip", buffer: zip.subarray(0, zip.length - 60) });
      await page.waitForFunction(() => /cannot be read/.test(document.querySelector("#colStatus").textContent), null, { timeout: 5000 }).catch(() => {});
      checks.push(same("Half a zip file", "This zip file cannot be read. Download it again.", await p.text("#colStatus")));
      await page.getByRole("button", { name: "Remove Jazz Trio Database" }).click();
      await sleep(400);
      await page.reload();
      await page.waitForFunction(() => /Cy Third/.test(document.querySelector("#title").textContent));
      checks.push(same("Removed", "no collection, no search", `${(await collections(p)) || "no collection"}, ${(await page.isVisible("#colSearch")) ? "search" : "no search"}`));

      // A computer can unpack a zip by itself. Then the folder opens, and it is kept too.
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "folder-"));
      for (const [name, body] of Object.entries(trioFiles("a", "Autumn Leaves", "Dee Folder", 1980, solo))) { fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true }); fs.writeFileSync(path.join(dir, name), body); }
      await page.setInputFiles("#colFolder", dir);
      await page.waitForSelector("#colList button");
      await settled(p);
      await openRow(p, "dee", "Dee Folder");
      checks.push(same("A folder", "Autumn Leaves, Dee Folder, 1980.mid, with its band", `${await p.text("#title")}, ${(await page.isVisible("#bandOn")) ? "with its band" : "without a band"}`));
      // The big button takes a zip too.
      await page.setInputFiles("#file", { name: "my solos.zip", mimeType: "application/zip", buffer: zipFile({ "ArtPepper_InAMellowTone_FINAL.mid": solo.midi }) });
      await page.waitForFunction(() => document.querySelectorAll("#colNames .sess").length === 2);
      await settled(p);
      checks.push(same("A zip in Open a recording", "Jazz Trio Database · 1 solo, my solos · 1 solo", await collections(p)));
      return checks;
    },
  },
  collectionreal: {
    says: "Transcribe: opens the two real databases, searches them, and plays a solo from each with the band.",
    options: { guitar: "made", path: "/transcribe.html" },
    async run(p) {
      const { page } = p, checks = [];
      const weimar = await fetched("weimar.zip", "https://jazzomat.hfm-weimar.de/download/downloads/RELEASE2.0_mid_unquant.zip");
      const trio = await fetched("trio.zip", "https://github.com/HuwCheston/Jazz-Trio-Database/releases/download/v02-zenodo/jazz-trio-database-v02.zip");
      for (const [file, n] of [[weimar, 1], [trio, 2]]) {
        const t0 = Date.now();
        await page.setInputFiles("#colZip", file);
        await page.waitForFunction((k) => document.querySelectorAll("#colNames .sess").length === k, n, { timeout: 90000 });
        await settled(p);
        checks.push({ what: `Time to open ${path.basename(file)}`, meant: "under 20 s", said: `${((Date.now() - t0) / 1000).toFixed(1)} s`, ok: Date.now() - t0 < 20000 });
      }
      // The numbers are the ones that the two projects give.
      checks.push(same("Both in the list", "Weimar Jazz Database · 456 solos, Jazz Trio Database · 1294 solos", await collections(p)));
      await openRow(p, "maiden voyage coleman", "George Coleman");
      checks.push(same("A Weimar solo", "Maiden Voyage, George Coleman, with the band", `${(await p.text("#bandInfo")).split(".")[0]}, ${(await page.isVisible("#bandOn")) ? "with the band" : "no band"}`));
      await openRow(p, "stella bill evans", "Bill Evans");
      checks.push(same("A trio solo", "stella by starlight, bill evans, with the band", `${(await p.text("#bandInfo")).split(".")[0].toLowerCase()}, ${(await page.isVisible("#bandOn")) ? "with the band" : "no band"}`));
      const from = p.room.now;
      await key(p, " ");
      await sleep(4000);
      const x = p.room.heard(from);
      await key(p, " ");
      const top = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      checks.push({ what: "It sounds", meant: "yes, with no clipping", said: `peak ${top.toFixed(2)}`, ok: top > 0.05 && top < 0.995 });
      if (process.env.SHOTS) {
        const phone = page.viewportSize();
        fs.mkdirSync(process.env.SHOTS, { recursive: true });
        await page.screenshot({ path: path.join(process.env.SHOTS, "collection-wide.png"), fullPage: true });
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator("#collection").screenshot({ path: path.join(process.env.SHOTS, "collection-phone.png") });
        await page.setViewportSize(phone);
      }
      const wide = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
      checks.push(same("Nothing sticks out sideways", "true", String(wide)));
      return checks;
    },
  },
};
