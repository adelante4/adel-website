// What a person does with a solo that is a tab or a score: opens a Guitar Pro file, hears each note when the tab says, reads string and fret
// as written, hears the band on the chords of the file, and opens a sax part in MusicXML.
import fs from "node:fs";
import { sleep } from "./player.mjs";
import { RATE } from "./guitar.mjs";
import { between, hits, bassNote, ringing, chordOf } from "./ear.mjs";
import { toStart } from "./scenes.mjs";
import { key, onGuitar, starts } from "./scenes-solo.mjs";
import { watch, save, fingertip } from "./scenes-hands.mjs";
import { pitchAt } from "../../assets/js/metronome/line.js";

// What tools/build-tab-fixtures.py wrote into line.gp5 with PyGuitarPro: [string, fret] for each quarter note at 120 BPM.
// In Guitar Pro, string 1 is the high E. The last note is tied over a second quarter. One chord over each bar.
const GP = fs.readFileSync(new URL("../../test/fixtures/line.gp5", import.meta.url));
const TAB = [[3, 7], [2, 6], [2, 10], [1, 8], [1, 7], [2, 8], [3, 9], [4, 12], [4, 10], [3, 9], [2, 8], [1, 7], [2, 11], [2, 10]];
const OPEN = [64, 59, 55, 50, 45, 40], STRINGS = ["high E", "B", "G", "D", "A", "low E"];
const CHORDS = ["Dm7", "G7", "Cmaj7", "A7alt"], ROOTS = [2, 7, 0, 9];
const LINE = TAB.map(([s, f], i) => ({ midi: OPEN[s - 1] + f, string: STRINGS[s - 1], fret: f, t: i * 0.5 }));

// A part for tenor sax in MusicXML, written here from the format: 3/4 at 90 BPM, a quarter is two divisions.
// A tenor sounds a major ninth (14 semitones) below what is written.
const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SAX = [["E5", 2], ["G5", 1], ["B5", 1], ["D6", 2], ["C#6", 2], [null, 2], ["A5", 2], ["F#5", 6]];
const pitch = (n) => 12 * (Number(n.slice(-1)) + 1) + STEP[n[0]] + (n[1] === "#" ? 1 : 0);
const xmlNote = ([n, d]) => `<note>${n ? `<pitch><step>${n[0]}</step>${n[1] === "#" ? "<alter>1</alter>" : ""}<octave>${n.slice(-1)}</octave></pitch>` : "<rest/>"}<duration>${d}</duration></note>`;
const XML = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1"><work><work-title>Score line</work-title></work>
<part-list><score-part id="P1"><part-name>Tenor Saxophone</part-name></score-part></part-list><part id="P1">
<measure number="1"><attributes><divisions>2</divisions><time><beats>3</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef><transpose><diatonic>-8</diatonic><chromatic>-14</chromatic></transpose></attributes>
<direction><sound tempo="90"/></direction>${SAX.slice(0, 4).map(xmlNote).join("")}</measure>
<measure number="2">${SAX.slice(4, 7).map(xmlNote).join("")}</measure>
<measure number="3">${SAX.slice(7).map(xmlNote).join("")}</measure>
</part></score-partwise>`;
let eighths = 0;
const SAX_LINE = SAX.flatMap(([n, d]) => { const t = eighths / 3; eighths += d; return n ? [{ midi: pitch(n) - 14, t }] : []; });

const same = (what, meant, said) => ({ what, meant, said, ok: meant === said });
const names = (pcs) => pcs.map((n) => ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"][n]).join(" ");
async function open(p, buffer, name) {
  await p.page.setInputFiles("#file", { name, mimeType: "application/octet-stream", buffer });
  await p.page.waitForFunction((n) => document.querySelector("#title").textContent === n, name, { timeout: 30000 });
  await p.page.waitForFunction(() => !document.querySelector("#handsWait").textContent && !document.querySelector("#bandWait").textContent, null, { timeout: 30000 });
  await sleep(500);
}
/** Plays the solo from the start. Gives the sound and each thing the page said of a note on the way. The hands take most of the page's time here, so the page is not asked: every change of the line is kept as it happens. */
async function listen(p, seconds) {
  await toStart(p);
  await toStart(p);
  await p.page.evaluate(() => {
    const el = document.querySelector("#soloNow");
    window.saidNow?.stop.disconnect();
    window.saidNow = { said: [], stop: new MutationObserver(() => { if (el.textContent) window.saidNow.said.push(el.textContent); }) };
    window.saidNow.stop.observe(el, { childList: true, characterData: true, subtree: true });
  });
  const from = p.room.now;
  await key(p, " ");
  while (p.room.now < from + seconds * RATE) await sleep(50);
  const x = p.room.heard(from);
  await key(p, " ");
  await sleep(300);
  return { x, said: await p.page.evaluate(() => window.saidNow.said) };
}
/**
 * The notes and their starts in the sound, next to a line of { midi, t }.
 * A plucked string sounds sharp at first, a real guitar by up to a fifth of a semitone, and settles. So the ear listens late in each note.
 */
function heardLine(what, x, line) {
  const late = (i) => Math.min(0.3, 0.75 * ((line[i + 1]?.t ?? Infinity) - line[i].t));
  const at = starts(x), heard = line.map((n, i) => pitchAt(x, RATE, (at[0] + n.t + late(i)) * RATE)?.midi ?? NaN);
  const off = line.map((n, i) => (at[i] - at[0] - n.t) * 1000), worst = Math.max(...off.map(Math.abs));
  return [
    { what: `${what}: the notes`, meant: line.map((n) => n.midi).join(" "), said: heard.map((m) => m.toFixed(1)).join(" "), ok: heard.every((m, i) => Math.abs(m - line[i].midi) < 0.15) },
    { what: `${what}: when they start`, meant: `${line.length} notes, within 12 ms`, said: `${at.length} notes, within ${worst.toFixed(0)} ms`, ok: at.length === line.length && worst < 12 },
  ];
}

export const tabScenes = {
  tab: {
    says: "Transcribe: opens a Guitar Pro file of a solo, hears each note when the tab says, and reads string and fret as written. Then a sax part in MusicXML.",
    options: { guitar: "made", path: "/transcribe.html" },
    async run(p) {
      const { page } = p, checks = [];
      await open(p, GP, "line.gp5");
      checks.push(same("The tracks to choose from", "Jazz Guitar (14 notes), Bass (4 notes), Drop D (1 notes)", (await page.locator("#track option").allTextContents()).join(", ")));
      const info = await p.text("#soloInfo");
      checks.push({ what: "The page says whose fingering it shows", meant: "the ones written in the file", said: info, ok: info.includes("String and fret are the ones written in the file.") });
      await page.click("#bandOn"); // the solo alone
      const { x, said } = await listen(p, TAB.length * 0.5 + 1.6);
      checks.push(...heardLine("The tab as sound", x, LINE));
      const read = said.map(onGuitar), place = (r) => `${r.string} ${r.fret}`;
      checks.push({ what: "String and fret, read while it plays", meant: LINE.map(place).join(", "), said: read.map(place).join(", "), ok: read.length === LINE.length && read.every((r, i) => r.named && r.midi === LINE[i].midi && place(r) === place(LINE[i])) });
      // The tied note rings for two quarters: it still sounds 0.8 s after it starts, and the note before it has stopped.
      const at = starts(x), last = pitchAt(x, RATE, (at[0] + LINE.at(-1).t + 0.8) * RATE)?.midi ?? NaN;
      checks.push({ what: "The tied note rings on", meant: String(LINE.at(-1).midi), said: last.toFixed(1), ok: Math.abs(last - LINE.at(-1).midi) < 0.15 });

      // The hands play the tab's own places: the red fingertip is at the fret and string that the file gives. On a computer and on a phone.
      for (const [size, width, height] of [["computer", 1180, 900], ["phone", 390, 844]]) {
        await page.setViewportSize({ width, height });
        await page.locator('[data-cam="both"]').click();
        await page.locator("#stage3d").scrollIntoViewIfNeeded();
        await key(p, "1"); // the first saved loop: the one phrase of the file, from its start
        await sleep(300);
        await key(p, " ");
        const { frames, film } = await watch(page, TAB.length * 0.5 + 0.4, 24);
        await key(p, " ");
        save(`tab-hands-${size}`, film);
        const seen = [...new Set(frames.map((f) => f.says).filter(Boolean))].map(onGuitar).map(place), written = seen.every((s) => LINE.some((n) => place(n) === s));
        // The red fingertip is a few points wide on a phone, too small to measure. There the scene asks that the hands are in the picture and move.
        const tip = fingertip(frames), skin = Math.min(...frames.map((f) => f.skin)), still = frames.slice(1).filter((f) => f.changed === 0).length / (frames.length - 1);
        if (size === "computer") checks.push({ ...tip, what: "The fingertip on the file's fret and string", said: `${tip.said}; saw ${seen.length} of the ${LINE.length} places`, ok: tip.ok && written });
        else checks.push({ what: "On a phone: the hands while the tab plays", meant: "in the picture the whole time, moving, on the file's places", said: `skin in ${(100 * skin).toFixed(1)}% of the picture or more, moving in ${(100 * (1 - still)).toFixed(0)}% of ${frames.length} pictures, ${written ? "on the file's places" : `also on ${seen.filter((s) => !LINE.some((n) => place(n) === s)).join(", ")}`}`, ok: skin > 0.004 && still < 0.5 && frames.length > 12 && written });
      }
      await page.setViewportSize({ width: 1180, height: 900 });

      // A person may still move a note to another string, go back to what the file says, and find the file again the next day.
      await key(p, "1");
      await sleep(300);
      await page.locator("#tab").scrollIntoViewIfNeeded();
      const box = await page.locator("#tab").boundingBox();
      await page.mouse.click(box.x + Math.min(box.width * 0.38, 400) + 14, box.y + 100); // the first note, under the playhead
      await sleep(400);
      const before = onGuitar(await p.text("#soloNow")), spots = page.locator("#spots button");
      const other = (await spots.allTextContents()).findIndex((l) => l.includes("fret") && !l.startsWith(before.string));
      await spots.nth(other).click();
      await sleep(300);
      const moved = onGuitar(await p.text("#soloNow"));
      await page.locator("#spots button", { hasText: "As written in the file" }).click();
      await sleep(300);
      const back = onGuitar(await p.text("#soloNow"));
      checks.push({ what: "A note moved to another string, then back", meant: `${place(LINE[0])}, another string, ${place(LINE[0])}`, said: `${place(before)}, ${place(moved)}, ${place(back)}`, ok: place(before) === place(LINE[0]) && moved.midi === LINE[0].midi && moved.string !== before.string && place(back) === place(LINE[0]) });
      await spots.nth(other).click();
      await sleep(700);
      await page.reload();
      await page.waitForFunction(() => document.querySelector("#title").textContent === "line.gp5" && !document.querySelector("#handsWait").textContent, null, { timeout: 30000 });
      await sleep(600);
      await key(p, "1");
      await sleep(300);
      await page.locator("#tab").scrollIntoViewIfNeeded();
      await page.mouse.click(box.x + Math.min(box.width * 0.38, 400) + 14, (await page.locator("#tab").boundingBox()).y + 100);
      await sleep(400);
      const next = onGuitar(await p.text("#soloNow")), told = await p.text("#soloInfo");
      checks.push({ what: "The next day", meant: `the file opens again, the moved note on the ${moved.string} string, the rest as written`, said: `${place(next)}; ${told}`, ok: place(next) === place(moved) && told.includes("String and fret are the ones written in the file.") });

      await open(p, Buffer.from(XML), "tenor.musicxml");
      const words = await p.text("#soloInfo");
      checks.push({ what: "A sax part has no tab", meant: "the page chose string and fret", said: words, ok: words.includes("so the page chose them") });
      const sax = await listen(p, SAX_LINE.at(-1).t + 2.4);
      checks.push(...heardLine("The sax part, a ninth below what is written", sax.x, SAX_LINE));
      const places = sax.said.map(onGuitar);
      checks.push({ what: "The sax part on the guitar", meant: SAX_LINE.map((n) => n.midi).join(" "), said: places.map((r) => r.midi).join(" "), ok: places.length === SAX_LINE.length && places.every((r, i) => r.named && r.midi === SAX_LINE[i].midi) });
      return checks;
    },
  },
  tabband: {
    says: "Transcribe: the band plays the chords that are written in a Guitar Pro file, on its bar lines.",
    options: { guitar: "made", path: "/transcribe.html" },
    async run(p) {
      const { page } = p, checks = [];
      await open(p, GP, "line.gp5");
      const info = await p.text("#bandInfo");
      checks.push({ what: "The page says where the chords come from", meant: "Tab line, Simulated player, the chords written in the file", said: info, ok: /^Tab line, Simulated player\. The band plays the chords that are written in the file\./.test(info) && (await p.text("#bandOn")) === "Band on" });
      const mix = async (levels) => { for (const part of ["Solo", "Piano", "Bass", "Drums"]) await page.getByLabel(part, { exact: true }).fill(String(levels[part] ?? 0)); await sleep(200); };
      const hear = async (seconds) => {
        for (let i = 0; i < 3; i++) await toStart(p);
        const from = p.room.now, chords = [];
        await key(p, " ");
        while (p.room.now < from + seconds * RATE) { const c = await p.text("#chordNow"); if (c !== chords.at(-1)?.c) chords.push({ c, at: (p.room.now - from) / RATE }); await sleep(20); }
        const x = p.room.heard(from);
        await key(p, " ");
        await sleep(400);
        return { x, chords };
      };
      // Solo and bass: the first note of the solo is beat 1 of bar 1, and a bar at 120 BPM is two seconds.
      await mix({ Solo: 1, Bass: 1 });
      const low = await hear(9.5), zero = starts(low.x)[0];
      const got = [0, 2, 4, 6].map((t) => bassNote(between(low.x, RATE, 0, 200), RATE, (zero + t + 0.05) * RATE, 0.4) % 12);
      checks.push({ what: "The bass on beat 1 of each bar", meant: names(ROOTS), said: names(got), ok: got.every((v, i) => v === ROOTS[i]) });
      const said = low.chords.filter((c) => c.c), late = said.map((c, i) => (c.at - zero - i * 2) * 1000);
      checks.push({ what: "The page names the chord of each bar", meant: `${CHORDS.join(" ")}, each within 150 ms of its bar line`, said: said.map((c, i) => `${c.c} ${late[i].toFixed(0)} ms`).join(", "), ok: said.length === 4 && said.every((c, i) => c.c === CHORDS[i] && Math.abs(late[i]) < 150) });
      // Solo and piano: the chord that rings after each bar line has the third and the seventh of the chord in the file.
      await mix({ Solo: 1, Piano: 1 });
      const mid = await hear(9.5), z = starts(mid.x)[0];
      const wrong = CHORDS.slice(0, 3).flatMap((name, i) => {
        const r = ringing(mid.x, RATE, (z + i * 2 + 0.06) * RATE, 0.35), c = chordOf(name), must = c.must.filter((k) => r[k] < 0.08);
        return must.length ? [`bar ${i + 1} ${name}: missing ${names(must)}`] : [];
      });
      checks.push({ what: "The piano's chords", meant: "third and seventh of Dm7, G7 and Cmaj7", said: wrong.join("; ") || "third and seventh of Dm7, G7 and Cmaj7", ok: !wrong.length });
      // Drums alone start on the first bar line too: half a second into the page's clock, as the solo does.
      await mix({ Solo: 1, Drums: 1 });
      const top = await hear(4), first = hits(between(top.x, RATE, 7000, 0), RATE, { over: 0.06 })[0] / RATE - starts(top.x)[0];
      checks.push({ what: "The drums start with the solo", meant: "within 25 ms", said: `${(first * 1000).toFixed(0)} ms`, ok: Math.abs(first) < 0.025 });
      return checks;
    },
  },
};
