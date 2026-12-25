// What a person does to get the notes of a recording: asks the page to write them down, reads them on the tab, hears them with the record,
// corrects what is wrong, saves the MIDI file, and comes back the next day. Then the same under a band.
import fs from "node:fs";
import { sleep } from "./player.mjs";
import { RATE } from "./guitar.mjs";
import { strength } from "./ear.mjs";
import { readMidi } from "./files.mjs";
import { toStart } from "./scenes.mjs";
import { key, onGuitar, starts } from "./scenes-solo.mjs";
import { record } from "./scenes-backing.mjs";
import { watch, save, fingertip } from "./scenes-hands.mjs";
import { pluck, midiHz, mixInto } from "../../test/helpers/synth.mjs";

// The recording: a line on a plucked string, made here. [seconds, note]. One note starts at 4 s and one at 8 s, where the arrow keys land.
const LINE = [[1, 62], [1.5, 65], [2, 69], [2.5, 72], [3, 71], [3.5, 67], [4, 64], [4.5, 62], [5, 60], [5.25, 62], [5.5, 64], [5.75, 65], [6, 67], [6.5, 71], [7, 74], [7.5, 72], [8, 69], [8.5, 65], [9, 62]];
const NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const name = (m) => `${NAMES[m % 12]}${Math.floor(m / 12) - 1}`;

function wav(x) {
  const b = Buffer.alloc(44 + x.length * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))), 44 + i * 2);
  return b;
}
function take() {
  const x = new Float32Array(Math.round(10.5 * RATE));
  LINE.forEach(([t, m], i) => mixInto(x, pluck(midiHz(m), (LINE[i + 1]?.[0] ?? t + 1.2) - t, RATE, { amp: 0.5, seed: i + 1 }), Math.round(t * RATE)));
  return wav(x);
}
async function open(p, buffer, file) {
  await p.page.setInputFiles("#file", { name: file, mimeType: "audio/wav", buffer });
  await p.page.waitForFunction((n) => document.querySelector("#title").textContent === n, file, { timeout: 30000 });
  await sleep(700);
}
/** Presses "Find the notes" and waits until the page has listened. Gives the seconds it took. */
async function find(p) {
  const t = Date.now();
  await p.page.click("#find");
  await p.page.waitForFunction(() => document.querySelector("#find").textContent !== "Listening ..." && !document.querySelector("#find").disabled && !/Loading|Listening/.test(document.querySelector("#findWait").textContent), null, { timeout: 240000 });
  await p.page.waitForFunction(() => !document.querySelector("#handsWait").textContent, null, { timeout: 30000 });
  await sleep(400);
  return (Date.now() - t) / 1000;
}
/** The draft as the MIDI file that the page saves: [{ t, midi }], from the file's ticks and tempo. */
async function saved(p) {
  const [d] = await Promise.all([p.page.waitForEvent("download", { timeout: 30000 }), p.page.click("#saveMidi")]);
  const midi = readMidi(fs.readFileSync(await d.path()));
  return { file: d.suggestedFilename(), notes: midi.tracks.flatMap((k) => k.notes).map((n) => ({ t: (n.beat * 60) / midi.bpm, len: (n.beats * 60) / midi.bpm, midi: n.midi })).sort((a, b) => a.t - b.t) };
}
/** The notes of `played` that the draft has at the same pitch within 50 ms, each draft note counted once; `shift` is where the draft's clock starts. */
function agree(played, draft, shift = 0) {
  const used = new Set();
  let hit = 0;
  for (const [t, m] of played) { const k = draft.findIndex((n, i) => !used.has(i) && n.midi === m && Math.abs(n.t - shift - t) <= 0.05); if (k >= 0) { used.add(k); hit++; } }
  return { hit, extra: draft.length - used.size };
}
const sound = async (p, which) => {
  await p.page.click(`[data-sound="${which}"]`);
  await p.page.waitForFunction(() => !document.querySelector("#soundWait").textContent, null, { timeout: 30000 });
  await sleep(900);
};
/** Goes to a place that the arrow keys reach from the start (two seconds a press), and taps the note at the playhead in the tab. */
async function tapAt(p, seconds) {
  await toStart(p);
  for (let i = 0; i < seconds / 2; i++) await key(p, "ArrowRight");
  await sleep(300);
  await p.page.locator("#tab").scrollIntoViewIfNeeded();
  const box = await p.page.locator("#tab").boundingBox();
  await p.page.mouse.click(box.x + Math.min(box.width * 0.38, 400), box.y + 100);
  await sleep(400);
  return onGuitar(await p.text("#soloNow"));
}

/** Where the draft's clock starts against the played notes: the shift that most pairs of the same pitch agree on, to 10 ms. */
function clock(played, draft) {
  const votes = new Map();
  for (const n of draft) for (const [t, m] of played) if (n.midi === m && Math.abs(n.t - t) < 3) { const d = Math.round((n.t - t) * 100); votes.set(d, (votes.get(d) ?? 0) + 1); }
  let best = 0, top = 0;
  for (const [d] of votes) { const v = (votes.get(d - 1) ?? 0) + votes.get(d) + (votes.get(d + 1) ?? 0); if (v > top) { top = v; best = d; } }
  return best / 100;
}

export const writeScenes = {
  write: {
    says: "Transcribe: asks the page to write down a line from a recording, reads it on the tab, hears it with the record, corrects it, saves the MIDI file and comes back the next day.",
    options: { guitar: "made", path: "/transcribe.html" },
    async run(p) {
      const { page } = p, checks = [];
      await open(p, take(), "line.wav");
      checks.push({ what: "Before", meant: "the page offers to find the notes, and shows no tab", said: `${await p.text("#find")}, tab ${(await page.isVisible("#tab")) ? "shown" : "hidden"}`, ok: (await p.text("#find")) === "Find the notes" && !(await page.isVisible("#tab")) });
      const took = await find(p);
      const first = await saved(p), a = agree(LINE, first.notes);
      checks.push({ what: "The notes that the page heard", meant: `all ${LINE.length} at the right pitch, within 50 ms, and no others (${LINE.map(([, m]) => name(m)).join(" ")})`, said: `${a.hit} right, ${a.extra} others (${first.notes.map((n) => name(n.midi)).join(" ")}), in ${took.toFixed(0)} s, file ${first.file}`, ok: a.hit === LINE.length && a.extra === 0 && first.file === "line.mid" });
      checks.push({ what: "The page says how many", meant: `${LINE.length} notes in the draft.`, said: await p.text("#draftInfo"), ok: (await p.text("#draftInfo")) === `${LINE.length} notes in the draft.` });

      // The tab follows the record: while it plays, the page names each note in turn. Without the hands, because a machine with no
      // graphics card draws them four times a second and would skip the short notes.
      await page.click("#hands");
      await toStart(p);
      await page.evaluate(() => {
        const el = document.querySelector("#soloNow");
        window.saidNow = [];
        new MutationObserver(() => { if (el.textContent) window.saidNow.push(el.textContent); }).observe(el, { childList: true, characterData: true, subtree: true });
      });
      const from = p.room.now;
      await key(p, " ");
      while (p.room.now < from + 10.3 * RATE) await sleep(50);
      const heardRecord = p.room.heard(from);
      await key(p, " ");
      const said = (await page.evaluate(() => window.saidNow)).map(onGuitar);
      await page.click("#hands");
      await page.waitForFunction(() => !document.querySelector("#handsWait").textContent && document.querySelector("#guitar").offsetParent, null, { timeout: 30000 });
      // The hands play the draft while the record sounds: the red fingertip is where the tab says, picture by picture.
      await page.locator('[data-cam="both"]').click();
      await page.locator("#stage3d").scrollIntoViewIfNeeded();
      await toStart(p);
      await key(p, " ");
      const { frames, film } = await watch(page, 8.4, 24);
      if ((await p.text("#play")) === "Pause") await key(p, " ");
      save("write-hands", film);
      const tip = fingertip(frames, 4), names = new Set(frames.map((f) => f.says).filter(Boolean)).size;
      checks.push({ ...tip, what: "The hands play the draft with the record", said: `${tip.said}; ${names} of the notes seen`, ok: tip.ok });
      checks.push({ what: "The tab while the record plays", meant: LINE.map(([, m]) => m).join(" "), said: said.map((r) => r.midi).join(" "), ok: said.length === LINE.length && said.every((r, i) => r.named && r.midi === LINE[i][1]) });
      const at = starts(heardRecord);
      checks.push({ what: "The record still plays as it is", meant: `${LINE.length} notes`, said: `${at.length} notes`, ok: at.length === LINE.length });

      // A wrong note made right: the note at 4 s, a semitone up. The page says the new note, and the file has it.
      const before = await tapAt(p, 4);
      await page.locator("#spots button", { hasText: "Higher" }).click();
      await sleep(400);
      const after = onGuitar(await p.text("#soloNow"));
      checks.push({ what: "A note made a semitone higher", meant: "64, then 65", said: `${before.midi}, then ${after.midi}`, ok: before.midi === 64 && after.midi === 65 });

      // What sounds at that note, by ear: the record has E, the notes have F, and "Both" has the two.
      const ears = {};
      for (const which of ["record", "notes", "both"]) {
        await sound(p, which);
        await toStart(p);
        const t0 = p.room.now;
        await key(p, " ");
        while (p.room.now < t0 + 5.2 * RATE) await sleep(50);
        const x = p.room.heard(t0);
        await key(p, " ");
        await sleep(300);
        const zero = starts(x)[0] - 1, e = strength(x, RATE, (zero + 4.08) * RATE, 0.3, 64), f = strength(x, RATE, (zero + 4.08) * RATE, 0.3, 65);
        ears[which] = { e, f, n: starts(x).length };
      }
      const db = (v) => `${(20 * Math.log10(v.f / v.e)).toFixed(0)} dB`;
      checks.push({ what: "The record, the notes, both: F against E at the changed note", meant: "record: E far above F. Notes: F far above E. Both: within 15 dB of each other", said: `record ${db(ears.record)}, notes ${db(ears.notes)}, both ${db(ears.both)}`, ok: ears.record.e > 5 * ears.record.f && ears.notes.f > 5 * ears.notes.e && ears.both.e < 5.6 * ears.both.f && ears.both.f < 5.6 * ears.both.e });

      // A note taken out, and put back with "Add a note here": the page takes the note that it hears at the playhead.
      const gone = await tapAt(p, 8);
      await page.locator("#spots button", { hasText: "Take this note out" }).click();
      await sleep(400);
      const less = await saved(p);
      await page.click("#addNote");
      await page.waitForFunction((n) => document.querySelector("#draftInfo").textContent.startsWith(`${n} notes`), LINE.length, { timeout: 30000 });
      await sleep(500);
      const more = await saved(p), back = more.notes.find((n) => Math.abs(n.t - 8) < 0.05);
      checks.push({ what: "A note taken out, then added at the playhead", meant: `69 at 8 s: ${LINE.length} notes, ${LINE.length - 1}, ${LINE.length} with 69 at 8.00 s`, said: `${gone.midi}: ${first.notes.length} notes, ${less.notes.length}${less.notes.some((n) => Math.abs(n.t - 8) < 0.05) ? " (still there)" : ""}, ${more.notes.length} with ${back ? `${back.midi} at ${back.t.toFixed(2)} s` : "none at 8 s"}`, ok: gone.midi === 69 && less.notes.length === LINE.length - 1 && !less.notes.some((n) => Math.abs(n.t - 8) < 0.05) && more.notes.length === LINE.length && back?.midi === 69 });
      const fixed = LINE.map(([t, m]) => [t, t === 4 ? 65 : m]), b = agree(fixed, more.notes);
      checks.push({ what: "The MIDI file after the corrections", meant: `F at 4 s, the rest as played: ${fixed.length} right, 0 others`, said: `${b.hit} right, ${b.extra} others`, ok: b.hit === fixed.length && b.extra === 0 });

      // The next day: the draft, the corrections and what sounds are back.
      await sleep(700);
      await page.reload();
      await page.waitForFunction(() => document.querySelector("#title").textContent === "line.wav" && !document.querySelector("#draftBox").hidden, null, { timeout: 30000 });
      await sleep(1200);
      const next = await saved(p), c = agree(fixed, next.notes);
      checks.push({ what: "The next day", meant: `${fixed.length} notes with the corrections, "Both" still chosen`, said: `${c.hit} right, ${c.extra} others, ${(await page.getAttribute('[data-sound="both"]', "aria-pressed")) === "true" ? '"Both" still chosen' : "another sound"}`, ok: c.hit === fixed.length && c.extra === 0 && (await page.getAttribute('[data-sound="both"]', "aria-pressed")) === "true" });

      // On a phone the section fits the screen.
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator("#write").scrollIntoViewIfNeeded();
      await sleep(400);
      const wide = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, out: [...document.querySelectorAll("#write button, #write select, #spots button")].filter((el) => el.offsetParent && (el.getBoundingClientRect().right > innerWidth + 1 || el.getBoundingClientRect().left < 0)).length }));
      checks.push({ what: "On a phone", meant: "390 wide, no button off the screen", said: `${wide.page} wide, ${wide.out} off the screen`, ok: wide.page <= 390 && wide.out === 0 });
      await page.setViewportSize({ width: 1180, height: 900 });

      await page.click("#dropDraft");
      await sleep(400);
      checks.push({ what: "Remove the notes", meant: "no tab, the page offers to find the notes", said: `tab ${(await page.isVisible("#tab")) ? "shown" : "hidden"}, ${await p.text("#find")}`, ok: !(await page.isVisible("#tab")) && (await p.text("#find")) === "Find the notes" });
      return checks;
    },
  },
  writeband: {
    says: "Transcribe: records George Coleman's solo on Maiden Voyage with the page's band, then asks the page to write the solo down from that recording, and once more only in a loop.",
    options: { guitar: "made", path: "/transcribe.html" },
    async run(p) {
      const { page } = p, checks = [], SECONDS = 34;
      // The solo as the database gives it, read here from the file: [seconds after the first note, note].
      const file = await record(), midi = readMidi(file), all = midi.tracks.flatMap((k) => k.notes).map((n) => [(n.beat * 60) / midi.bpm, n.midi]).sort((a, b) => a[0] - b[0]);
      const solo = all.map(([t, m]) => [t - all[0][0], m]).filter(([t]) => t < SECONDS - 3);
      // The recording: the page plays the solo on its guitar with piano, bass and drums, and the room keeps the sound.
      await page.setInputFiles("#file", { name: "coleman.mid", mimeType: "audio/midi", buffer: file });
      await page.waitForFunction(() => document.querySelector("#title").textContent === "coleman.mid" && !document.querySelector("#handsWait").textContent && !document.querySelector("#bandWait").textContent, null, { timeout: 60000 });
      await page.click("#hands");
      await sleep(800);
      const from = p.room.now;
      await key(p, " ");
      while (p.room.now < from + SECONDS * RATE) await sleep(100);
      const x = p.room.heard(from);
      await key(p, " ");
      await open(p, wav(x), "take.wav");
      await page.locator("#playedOn").selectOption({ label: "Guitar" });
      const took = await find(p), draft = await saved(p), zero = clock(solo, draft.notes);
      // The last three seconds are left out on both sides: a note there may be cut off by the end of the recording.
      const part = draft.notes.filter((n) => n.t - zero < SECONDS - 3), a = agree(solo, part, zero);
      const found = a.hit / solo.length, wrong = a.extra / part.length;
      checks.push({ what: "The solo under piano, bass and drums", meant: `${solo.length} notes in ${SECONDS - 3} s: at least 75% found at the right pitch within 50 ms, at most 25% of the draft not in the solo`, said: `${(100 * found).toFixed(0)}% found, ${(100 * wrong).toFixed(0)}% of the ${part.length} notes in the draft not in the solo, in ${took.toFixed(0)} s`, ok: found >= 0.75 && wrong <= 0.25 });
      const low = Math.min(...draft.notes.map((n) => n.midi)), high = Math.max(...draft.notes.map((n) => n.midi));
      checks.push({ what: "No bass notes in the draft", meant: "nothing below the low E of a guitar (40) or above its high E (88)", said: `${low} to ${high}`, ok: low >= 40 && high <= 88 });

      // Once more in a loop from 10 s to 14 s, as a trumpet: only that part changes, and there nothing is below a trumpet's low E (52).
      await toStart(p);
      for (let i = 0; i < 5; i++) await key(p, "ArrowRight");
      await page.click("#setA");
      for (let i = 0; i < 2; i++) await key(p, "ArrowRight");
      await page.click("#setB");
      await sleep(300);
      const label = await p.text("#find");
      await page.locator("#playedOn").selectOption({ label: "Trumpet" });
      await find(p);
      const again = await saved(p), outside = (list) => list.filter((n) => n.t < 10 || n.t >= 14).map((n) => `${n.t.toFixed(3)} ${n.midi}`).join(","), inside = again.notes.filter((n) => n.t >= 10 && n.t < 14);
      const want = solo.filter(([t, m]) => t + zero >= 10 && t + zero < 13.9 && m >= 52), b = agree(want, inside, zero);
      checks.push({ what: "Find the notes in the loop", meant: `"Find the notes in the loop"; the rest of the draft as it was; in the loop nothing below 52, and at least 75% of the solo's ${want.length} notes from 52 up`, said: `"${label}"; the rest ${outside(again.notes) === outside(draft.notes) ? "as it was" : "changed"}; in the loop ${inside.length} notes from ${Math.min(...inside.map((n) => n.midi))} up, ${b.hit} of the solo's`, ok: label === "Find the notes in the loop" && outside(again.notes) === outside(draft.notes) && inside.length > 0 && inside.every((n) => n.midi >= 52) && b.hit >= 0.75 * want.length });
      return checks;
    },
  },
};
