// What a person does with the band under a solo: opens George Coleman's solo on Maiden Voyage as the Weimar Jazz Database gives it,
// hears if piano, bass and drums play the right chords at the right time, and practises with it.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { sleep } from "./player.mjs";
import { RATE } from "./guitar.mjs";
import { between, level, strikes, hits, ringing, bassNote, chordOf } from "./ear.mjs";
import { toStart } from "./scenes.mjs";
import { midiFile } from "../../test/helpers/midi.mjs";

const NAME = "GeorgeColeman_MaidenVoyage_FINAL.mid";
// From the tables of the database, not from the page: when each bar starts and when the first notes start, in seconds after the
// first note. The record: four bars each of D, F, D and F sus, then the bridge.
// The MIDI file loses a little time with each note: its note at 22.1 s starts 21 ms earlier than in the database. The band must
// stay with the solo in the file, so the bar lines move by as much.
const BARS = [1.122, 3.058, 5.051, 6.955, 8.926, 10.862, 12.808, 14.739, 16.71, 18.587, 20.533, 22.469].map((t) => t * (1 - 0.021 / 22.1));
const ROOTS = ["D", "D", "D", "F", "F", "F", "F", "D", "D", "D", "D", "F"];
const FIRST = [0, 0.167, 0.322, 0.502, 0.661, 0.804, 1.147, 1.551];
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9 };

/** The file, fetched once and kept outside the repo, because the notes belong to others. */
export async function record() {
  const dir = path.join(os.homedir(), ".cache", "adel-website-player"), file = path.join(dir, NAME);
  if (!fs.existsSync(file)) {
    const r = await fetch(`https://jazzomat.hfm-weimar.de/dbformat/synopsis/midi/${NAME}`);
    if (!r.ok) throw new Error(`No solo to play: ${r.status}`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  }
  return fs.readFileSync(file);
}
const key = async (p, k) => { await p.page.evaluate(() => document.activeElement?.blur()); await p.page.keyboard.press(k); };
/** Moves the level sliders: the parts that are named play, the others are silent. */
async function mix(p, levels) {
  for (const part of ["Solo", "Piano", "Bass", "Drums"]) await p.page.getByLabel(part, { exact: true }).fill(String(levels[part] ?? 0));
  await sleep(200);
}
const ready = (p) => p.page.waitForFunction(() => !document.querySelector("#bandWait").textContent, null, { timeout: 30000 });
async function open(p, file, name) {
  await p.page.setInputFiles("#file", { name, mimeType: "audio/midi", buffer: file });
  await p.page.waitForFunction((n) => document.querySelector("#title").textContent === n, name);
  await p.page.waitForFunction(() => !document.querySelector("#handsWait").textContent);
  await ready(p);
  await sleep(500);
}
/** Plays from the start and keeps the sound. `chords` is what the page said on the way, with the sample at which it said so. */
async function hear(p, seconds) {
  for (let i = 0; i < 6; i++) await toStart(p);
  const from = p.room.now, chords = [];
  await key(p, " ");
  while (p.room.now < from + seconds * RATE) {
    const c = await p.text("#chordNow");
    if (c !== chords.at(-1)?.c) chords.push({ c, at: p.room.now - from });
    await sleep(20);
  }
  const x = p.room.heard(from);
  await key(p, " ");
  await sleep(400);
  return { x, chords };
}
const ms = (v) => `${v.toFixed(0)} ms`;
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
/** Where the first note of the solo is, from the low part of the sound: the shift at which the known starts of notes fit best. */
function firstNote(x, pace = 1) {
  const y = between(x, RATE, 0, 1500), h = hits(y, RATE, { over: 0.1 });
  let best = null;
  for (const a of h.slice(0, 12)) {
    const off = FIRST.map((t) => { const want = a + (t / pace) * RATE; return h.reduce((b, v) => (Math.abs(v - want) < Math.abs(b) ? v - want : b), 1e9); });
    const cost = off.reduce((s, v) => s + Math.min(Math.abs(v), 0.1 * RATE), 0);
    if (!best || cost < best.cost) best = { cost, at: a + median(off) };
  }
  return best.at;
}
/** How far the drums are from the bar lines of the record, in ms. Cymbals are the only thing above 7 kHz. */
function drumsOff(x, zero, bars, pace = 1) {
  const h = hits(between(x, RATE, 7000, 0), RATE, { over: 0.06 });
  return bars.map((t) => { const want = zero + (t / pace) * RATE; return (h.reduce((b, v) => (Math.abs(v - want) < Math.abs(b) ? v - want : b), 1e9) / RATE) * 1000; });
}
/** The first sound of the band alone gives no clock, so the bass is read at each bar line, from `zero`. */
const bassAt = (x, zero, bars, pace = 1) => bars.map((t) => bassNote(x, RATE, zero + (t / pace + 0.05) * RATE, 0.4) % 12);
const names = (pcs) => pcs.map((n) => ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"][n]).join(" ");

/** How much three seconds of the bass are like the same place some rounds later: 1 is the same line. Gives also how much later that is. */
function round(x, once, rounds = 1) {
  const long = once * rounds;
  const low = between(x, RATE, 0, 400), n = Math.round(RATE * 3);
  let best = { v: -1 };
  for (let d = Math.round((long - 0.05) * RATE); d < (long + 0.05) * RATE; d += 8) {
    let ab = 0, aa = 0, bb = 0;
    for (let i = RATE * 2; i < RATE * 2 + n; i += 4) { ab += low[i] * low[i + d]; aa += low[i] ** 2; bb += low[i + d] ** 2; }
    const v = ab / Math.sqrt(aa * bb);
    if (v > best.v) best = { v, d };
  }
  return best;
}

export const backingScenes = {
  backing: {
    says: "Transcribe: opens a solo on Maiden Voyage and hears the band under it: the chords, the bass and the time, at two speeds and in another key.",
    options: { guitar: "made", path: "/transcribe.html" },
    async run(p) {
      const checks = [];
      await open(p, await record(), NAME);
      checks.push({ what: "The page knows the tune", meant: "Maiden Voyage, George Coleman, band on", said: `${(await p.text("#bandInfo")).split(".")[0]}, ${(await p.text("#bandOn")).toLowerCase()}`, ok: /^Maiden Voyage, George Coleman/.test(await p.text("#bandInfo")) && (await p.text("#bandOn")) === "Band on" });
      // As it opens: everything at once. The sound must not break up.
      const all = await hear(p, 12);
      const top = all.x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), flat = all.x.filter((v) => Math.abs(v) > 0.995).length;
      checks.push({ what: "Solo and band together", meant: "loud enough, no clipping", said: `peak ${top.toFixed(2)}, ${flat} clipped samples`, ok: top > 0.1 && flat === 0 });

      const time = async (what, pace) => {
        await mix(p, { Solo: 1, Drums: 1 });
        const n = pace === 1 ? BARS.length : 5, { x, chords } = await hear(p, BARS[n - 1] / pace + 2.5);
        const zero = firstNote(x, pace), off = drumsOff(x, zero, BARS.slice(0, n), pace), worst = Math.max(...off.map(Math.abs));
        checks.push({ what: `${what}: the drums on the bar lines of the record`, meant: `${n} bars, each within 25 ms of the solo's time`, said: off.map((v) => v.toFixed(0)).join(" "), ok: worst < 25 });
        // F sus comes in at the fourth of these bars. The page says so then.
        const turn = chords.find((c) => c.c.startsWith("F")), late = turn ? ((turn.at - zero) / RATE - BARS[3] / pace) * 1000 : NaN;
        checks.push({ what: `${what}: the page names F sus`, meant: "within 150 ms of the change", said: ms(late), ok: Math.abs(late) < 150 });
        return zero;
      };
      const parts = async (what, pace, shift) => {
        const n = pace === 1 ? BARS.length : 5, bars = BARS.slice(0, n), want = bars.map((_, i) => (PC[ROOTS[i]] + shift) % 12);
        // The first solo note is half a second into the file, so a quiet solo gives the clock and hides no bass.
        await mix(p, { Solo: 1, Bass: 1 });
        const low = await hear(p, bars.at(-1) / pace + 2.5), zero = firstNote(low.x, pace);
        const got = bassAt(between(low.x, RATE, 0, 200), zero, bars, pace);
        checks.push({ what: `${what}: the bass on beat 1`, meant: names(want), said: names(got), ok: got.every((v, i) => v === want[i]) });
        await mix(p, { Piano: 1 });
        const { x } = await hear(p, bars.at(-1) / pace + 2.5);
        // The piano alone: its strikes on the bar lines give the clock.
        let best = null;
        const env = between(x, RATE, 150, 3000);
        for (let z = 0; z < 2.2 * RATE; z += 0.01 * RATE) { const s = strikes(env, RATE, bars.map((t) => z + (t / pace) * RATE)).reduce((a, v) => a + Math.sqrt(v), 0); if (!best || s > best.s) best = { s, z }; }
        const wrong = bars.flatMap((t, i) => {
          const r = ringing(x, RATE, best.z + (t / pace + 0.06) * RATE, 0.35), c = chordOf(`${ROOTS[i]}sus4`), up = (l) => l.map((v) => (v + shift) % 12);
          const loud = r.flatMap((v, k) => (v > 0.35 ? [k] : [])), must = up(c.must).filter((k) => r[k] < 0.08), other = loud.filter((k) => !up([...c.must, ...c.may, c.root]).includes(k));
          return must.length || other.length ? [`bar ${i + 1}: missing ${names(must) || "-"}, also ${names(other) || "-"}`] : [];
        });
        checks.push({ what: `${what}: the piano's chords`, meant: "sus chords on the same roots", said: wrong.join("; ") || "sus chords on the same roots", ok: !wrong.length });
      };
      await time("As on the record", 1);
      await parts("As on the record", 1, 0);
      await p.page.locator('[data-rate="0.5"]').click();
      await time("Half speed", 0.5);
      await p.page.locator('[data-rate="0.8"]').click();
      await p.page.click("#semUp");
      await p.page.click("#semUp");
      await sleep(800);
      await parts("80%, up two semitones", 0.8, 2);
      const { chords } = await hear(p, 3);
      checks.push({ what: "The chord on the page, up two semitones", meant: "Esus4", said: chords.at(-1).c, ok: chords.at(-1).c === "Esus4" });
      return checks;
    },
  },
  backinguse: {
    says: "Transcribe: loops bars with the band, turns the band off and on while it plays, changes the style, and comes back the next day; and opens a file whose chords nobody knows.",
    options: { guitar: "made", path: "/transcribe.html" },
    async run(p) {
      const { page } = p, checks = [];
      const file = await record();
      await open(p, file, NAME);
      // A loop of the four bars of F sus, set at the bar lines that the page shows.
      await mix(p, { Bass: 1 });
      await page.locator("#snap").check();
      const at = async (t) => { for (let i = 0; i < 6; i++) await toStart(p); for (let k = 0; k < Math.floor(t / 2); k++) await key(p, "ArrowRight"); for (let k = 0; k < Math.round((t % 2) / 0.2); k++) await key(p, "Shift+ArrowRight"); };
      if ((await page.getAttribute("#loop", "aria-pressed")) === "true") await page.click("#loop");
      await page.click("#zoomFit");
      await at(0.5 + BARS[3]); await key(p, "[");
      await at(0.5 + BARS[7]); await key(p, "]");
      if ((await page.getAttribute("#loop", "aria-pressed")) !== "true") await page.click("#loop");
      const long = Number((await p.text("#lenOut")).match(/([\d.]+) s/)?.[1]);
      checks.push({ what: "Four bars as a loop, snapped to bar lines", meant: `${(BARS[7] - BARS[3]).toFixed(2)} s, within 60 ms`, said: `${long} s`, ok: Math.abs(long - BARS[7] + BARS[3]) < 0.06 });
      await key(p, "r");
      let from = p.room.now;
      await key(p, " ");
      await sleep(long * 2000 + 4500);
      const best = round(p.room.heard(from), long);
      checks.push({ what: "The bass comes round with the loop", meant: `${long} s, the same line`, said: `${(best.d / RATE).toFixed(3)} s, ${Math.round(best.v * 100)}% alike`, ok: best.v > 0.9 && Math.abs(best.d / RATE - long) < 0.012 });
      const now = async (seconds = 2.5) => { from = p.room.now; await sleep(seconds * 1000); return level(p.room.heard(from)); };
      const on = await now();
      await page.click("#bandOn");
      await sleep(900);
      const off = await now();
      await page.click("#bandOn");
      await ready(p); await sleep(600);
      const again = await now();
      checks.push({ what: "Band off and on while it plays", meant: "sound, silence, sound", said: [on, off, again].map((v) => (v > on * 0.3 ? "sound" : v < on * 0.03 ? "silence" : "half")).join(", "), ok: off < on * 0.03 && again > on * 0.3 });

      // The bass of even eighths against the bass of a bossa: one round before the change, one after it.
      const styles = await page.locator("#feel option").allTextContents();
      from = p.room.now;
      await sleep(5500);
      await page.locator("#feel").selectOption({ label: "Bossa" });
      await ready(p); // the old style plays on until the new sounds are loaded
      const rounds = Math.ceil((p.room.now - from) / RATE / long);
      await sleep(rounds * long * 1000 + 5500 - ((p.room.now - from) / RATE) * 1000);
      const other = round(p.room.heard(from), long, rounds);
      checks.push({ what: "Another style while it plays", meant: "another bass line", said: `${Math.round(other.v * 100)}% alike, from ${styles.join(", ")}`, ok: other.v < 0.7 });
      await mix(p, { Drums: 1 });
      await key(p, " ");
      await sleep(700);
      await page.reload();
      await page.waitForFunction((n) => document.querySelector("#title").textContent === n, NAME);
      await ready(p);
      const kept = `${await page.locator("#feel option:checked").textContent()}, solo ${await page.getByLabel("Solo", { exact: true }).inputValue()}, drums ${await page.getByLabel("Drums", { exact: true }).inputValue()}`;
      checks.push({ what: "The next day", meant: "Bossa, solo 0, drums 1", said: kept, ok: kept === "Bossa, solo 0, drums 1" });

      // A file that nobody knows: the solo plays, and the page says why there is no band.
      await open(p, Buffer.from(midiFile({ tracks: [{ name: "Sax", channel: 0, notes: [62, 65, 69, 72, 71, 67].map((m, i) => [i * 480, 440, m, 90]) }] })), "mine.mid");
      checks.push({ what: "A file with chords unknown", meant: "it says so, and shows no band buttons", said: `${(await p.text("#bandInfo")).split(",")[0]}; buttons ${(await page.isVisible("#bandOn")) ? "shown" : "hidden"}`, ok: /does not know the chords/.test(await p.text("#bandInfo")) && !(await page.isVisible("#bandOn")) });
      for (let i = 0; i < 3; i++) await toStart(p);
      from = p.room.now;
      await key(p, " ");
      await sleep(2500);
      const alone = level(p.room.heard(from));
      checks.push({ what: "Its solo still plays", meant: "sound", said: alone > 0.003 ? "sound" : "silence", ok: alone > 0.003 });
      return checks;
    },
  },
};
