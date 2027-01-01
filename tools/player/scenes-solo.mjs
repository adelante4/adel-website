// What a person does with a solo that is notes: opens a MIDI file, hears it on the guitar, reads the tab, loops a phrase and moves a note.
import { sleep, Stutter } from "./player.mjs";
import { RATE } from "./guitar.mjs";
import { gapsIn, level } from "./ear.mjs";
import { tones, toStart } from "./scenes.mjs";
import { pitchAt } from "../../assets/js/metronome/line.js";
import { midiFile } from "../../test/helpers/midi.mjs";

const same = (what, meant, said) => ({ what, meant, said, ok: meant === said });
// Standard tuning and the note names, from any guitar book.
const TUNING = { "high E": 64, B: 59, G: 55, D: 50, A: 45, "low E": 40 };
const PC = { C: 0, "D♭": 1, D: 2, "E♭": 3, E: 4, F: 5, "G♭": 6, G: 7, "A♭": 8, A: 9, "B♭": 10, B: 11 };
/** What the page says of a note, as the pitch that a guitar gives there. */
export function onGuitar(says) {
  const m = says.match(/^(\S+): (.+) string, (?:fret (\d+), finger ([1-4])|open)$/);
  if (!m) return { midi: NaN, says };
  const midi = TUNING[m[2]] + Number(m[3] ?? 0);
  return { midi, named: PC[m[1]] === midi % 12, string: m[2], fret: Number(m[3] ?? 0) };
}

// Three phrases at 120 BPM, a quarter note each, and a rest of a bar between them. Written from the MIDI file format.
const PHRASES = [[62, 65, 69, 72, 71, 67], [60, 63, 67, 70, 68, 65], [55, 59, 64, 69, 74, 76]];
const BEAT = 0.5;
const LINE = PHRASES.flatMap((p, k) => p.map((midi, i) => ({ midi, t: (k * 8 + i) * BEAT })));
const FILE = Buffer.from(midiFile({
  tracks: [
    { name: "Drums", channel: 9, notes: Array.from({ length: 24 }, (_, i) => [i * 480, 100, 38, 110]) },
    { name: "Bass", channel: 1, notes: Array.from({ length: 12 }, (_, i) => [i * 960, 900, 36 + (i % 5), 90]) },
    { name: "Tenor sax", channel: 0, notes: LINE.map((n, i) => [n.t * 960, 440, n.midi, 70 + ((i * 13) % 50)]) },
  ],
}));

/** Where notes start in a piece of sound, in seconds: the places where the level of the highs rises fast. The pick is bright, and a note that still rings is not. */
export function starts(sound) {
  const x = sound.map((v, i) => (i > 1 ? v - 2 * sound[i - 1] + sound[i - 2] : 0));
  const step = Math.round(RATE * 0.001), env = [];
  for (let i = 0; i + 4 * step < x.length; i += step) env.push(level(x, i, 4 * step));
  const out = [], top = Math.max(...env);
  for (let k = 12; k < env.length; k++) if (env[k] > top * 0.05 && env[k] > 1.8 * env[k - 12] && (!out.length || k / 1000 - out.at(-1) > 0.15)) out.push(k / 1000);
  return out;
}

export async function openSolo(p, file = FILE, name = "tenor.mid") {
  await p.page.setInputFiles("#file", { name, mimeType: "audio/midi", buffer: file });
  await p.page.waitForFunction((n) => document.querySelector("#title").textContent.includes(n), name);
  await p.page.waitForFunction(() => !document.querySelector("#handsWait").textContent);
  await sleep(500);
}
export const key = async (p, k) => {
  await p.page.evaluate(() => document.activeElement?.blur());
  await p.page.keyboard.press(k);
};

export const soloScenes = {
  solo: {
    says: "Transcribe: opens a MIDI file of a solo, hears it on the guitar at three speeds and in another key, and reads the tab while it plays.",
    options: { guitar: "made", path: "/transcribe.html" },
    async run(p) {
      const { page } = p;
      const checks = [];
      await openSolo(p);
      const listen = async (what, pace, shift, tries = 5) => {
        await toStart(p);
        await toStart(p); // twelve seconds back is not always enough
        const from = p.room.now, said = [];
        await key(p, " ");
        const until = from + ((LINE.at(-1).t + 0.9) / pace + 0.6) * RATE;
        while (p.room.now < until) {
          const t = await p.text("#soloNow");
          if (t && t !== said.at(-1)) said.push(t);
          await sleep(25);
        }
        const x = p.room.heard(from);
        await key(p, " ");
        await sleep(300);
        if (gapsIn(x).length) {
          if (tries > 1) return listen(what, pace, shift, tries - 1);
          throw new Stutter("The sound had gaps five times in a row.");
        }
        const at = starts(x);
        const heard = LINE.map((n) => pitchAt(x, RATE, (at[0] + (n.t + 0.2) / pace) * RATE)?.midi ?? NaN);
        checks.push({ what: `${what}: the notes`, meant: LINE.map((n) => n.midi + shift).join(" "), said: heard.map((m) => m.toFixed(1)).join(" "), ok: heard.every((m, i) => Math.abs(m - LINE[i].midi - shift) < 0.15) });
        const off = LINE.map((n, i) => (at[i] - at[0] - n.t / pace) * 1000);
        const worst = Math.max(...off.map(Math.abs));
        checks.push({ what: `${what}: when they start`, meant: `${LINE.length} notes, within 12 ms`, said: `${at.length} notes, within ${worst.toFixed(0)} ms`, ok: at.length === LINE.length && worst < 12 });
        return said;
      };
      const said = await listen("As in the file", 1, 0);
      const read = said.map(onGuitar);
      checks.push({ what: "The tab, read while it plays", meant: LINE.map((n) => n.midi).join(" "), said: read.map((r) => r.midi).join(" "), ok: read.length === LINE.length && read.every((r, i) => r.named && r.midi === LINE[i].midi) });
      await page.locator('[data-rate="0.5"]').click();
      await listen("Half speed", 0.5, 0);
      await page.locator('[data-rate="0.8"]').click();
      await page.click("#semUp");
      await page.click("#semUp");
      await sleep(800);
      await listen("80%, up two semitones", 0.8, 2);
      return checks;
    },
  },
  solophrases: {
    says: "Transcribe: loops the phrases of a solo, changes the speed in the loop, moves a note to another string, hides the hands, and finds it all again the next day.",
    options: { guitar: "made", path: "/transcribe.html" },
    async run(p) {
      const { page } = p;
      const checks = [];
      await openSolo(p);
      const names = await page.locator("#loops input").evaluateAll((all) => all.map((i) => i.value));
      checks.push(same("The phrases as saved loops", "Phrase 1, Phrase 2, Phrase 3", names.join(", ")));
      // Which phrase the ear hears, note by note: every note that starts must belong to it.
      const heard = async (seconds) => {
        await sleep(400);
        const from = p.room.now;
        await sleep(seconds * 1000);
        const x = p.room.heard(from), midis = starts(x).map((t) => pitchAt(x, RATE, (t + 0.2) * RATE)?.midi).filter(Number.isFinite).map(Math.round);
        if (process.env.DEBUG) console.log(midis.join(" "));
        const fits = PHRASES.map((_, i) => i + 1).filter((i) => midis.length > 4 && midis.every((m) => PHRASES[i - 1].includes(m)));
        return fits.join(" and ") || `other notes: ${midis.join(" ")}`;
      };
      await key(p, "2");
      await key(p, " ");
      checks.push(same("Key 2 loops phrase", "2", await heard(4)));
      // Round and round: the first note of the phrase comes back after the length of the loop on the page.
      const [a, b] = (await page.locator("#loops .go-loop").nth(1).textContent()).match(/(\d+):([\d.]+) to (\d+):([\d.]+)/).slice(1).map(Number).reduce((s, v, i, l) => (i % 2 ? [...s, l[i - 1] * 60 + v] : s), []);
      let from = p.room.now;
      await sleep((b - a) * 3000 + 800);
      const at = starts(p.room.heard(from));
      const gaps = at.slice(6).map((t, i) => t - at[i]);
      checks.push({ what: "The loop comes round with no slip", meant: `${(b - a).toFixed(2)} s, within 12 ms`, said: gaps.map((g) => g.toFixed(3)).join(" "), ok: gaps.length >= 6 && gaps.every((g) => Math.abs(g - (b - a)) < 0.012) });
      await key(p, "n");
      checks.push(same("N while it plays", "3", await heard(4)));
      // Slower in the middle of the loop: the notes move apart at once.
      await page.locator('[data-rate="0.5"]').click();
      await sleep(300);
      from = p.room.now;
      await sleep(8000);
      const slow = starts(p.room.heard(from)), steps = slow.slice(1).map((t, i) => t - slow[i]).filter((g) => g < 1.4);
      checks.push({ what: "Half speed while it loops", meant: "1.000 s from note to note", said: steps.map((s) => s.toFixed(3)).join(" "), ok: steps.length >= 4 && steps.every((s) => Math.abs(s - 1) < 0.012) });
      await key(p, " ");

      // The hands: the picture moves with the music.
      const picture = () => page.locator("#guitar").screenshot();
      await key(p, "1");
      await sleep(500);
      const one = await picture();
      const still = await picture();
      await key(p, "3");
      await sleep(500);
      const three = await picture();
      checks.push({ what: "The hands", meant: "still when it is still, elsewhere in another phrase", said: `${one.equals(still) ? "still" : "moving"}, ${one.equals(three) ? "in the same place" : "elsewhere"}`, ok: one.equals(still) && !one.equals(three) });

      // Taps the first note of phrase 1 in the tab, which stands at the red line, and plays it on another string.
      await key(p, "1");
      await sleep(300);
      await page.locator("#tab").scrollIntoViewIfNeeded();
      const box = await page.locator("#tab").boundingBox();
      const line = Math.min(box.width * 0.38, 400);
      await page.mouse.click(box.x + line + 14, box.y + 100);
      const before = onGuitar(await p.text("#soloNow"));
      const spots = page.locator("#spots button");
      const labels = await spots.allTextContents();
      const other = labels.findIndex((l) => l.includes("fret") && !l.startsWith(before.string));
      await spots.nth(other).click();
      await sleep(300);
      const after = onGuitar(await p.text("#soloNow"));
      checks.push({ what: "A tapped note moved to another string", meant: `62 on another string than ${before.string}`, said: `${before.midi} on ${before.string}, then ${after.midi} on ${after.string}`, ok: before.midi === 62 && after.midi === 62 && after.string !== before.string && labels[other].startsWith(after.string) });

      await page.click("#hands");
      checks.push(same("The hands hidden", "hidden, tab still there", `${(await page.isVisible("#guitar")) ? "shown" : "hidden"}, tab ${(await page.isVisible("#tab")) ? "still there" : "gone"}`));
      await sleep(700);
      await page.reload();
      await page.waitForFunction(() => /tenor/.test(document.querySelector("#title").textContent));
      await sleep(600);
      await key(p, "1");
      await sleep(300);
      await page.locator("#tab").scrollIntoViewIfNeeded();
      const again = await page.locator("#tab").boundingBox();
      await page.mouse.click(again.x + line + 14, again.y + 100);
      const next = onGuitar(await p.text("#soloNow"));
      checks.push(same("The next day", `62 on ${after.string}, 50%, hands hidden`, `${next.midi} on ${next.string}, ${await p.text("#rateOut")}, hands ${(await page.isVisible("#guitar")) ? "shown" : "hidden"}`));

      // The other track of the file, then a recording: the page has nothing to show on the guitar.
      const tracks = await page.locator("#track option").allTextContents();
      checks.push(same("The tracks to choose from", "Bass (12 notes), Tenor sax (18 notes)", tracks.join(", ")));
      await page.locator("#track").selectOption({ label: tracks[0] });
      await page.waitForFunction(() => !document.querySelector("#status").textContent);
      await page.locator('[data-rate="1"]').click();
      if ((await page.getAttribute("#loop", "aria-pressed")) === "true") await page.click("#loop");
      await toStart(p);
      from = p.room.now;
      await key(p, " ");
      await sleep(2700);
      const bass = p.room.heard(from), first = starts(bass)[0];
      await key(p, " ");
      const low = [0.4, 1.4].map((t) => pitchAt(bass, RATE, (first + t) * RATE, 0.06)?.midi ?? NaN);
      checks.push({ what: "The bass track, an octave up to fit the guitar", meant: "48 49", said: low.map((m) => m.toFixed(1)).join(" "), ok: low.every((m, i) => Math.abs(m - 48 - i) < 0.2) && /1 octave higher/.test(await p.text("#soloInfo")) });
      await page.setInputFiles("#file", { name: "take.wav", mimeType: "audio/wav", buffer: tones([60, 64], 0.5) });
      await page.waitForFunction(() => /take/.test(document.querySelector("#title").textContent));
      checks.push(same("After that a recording", "no guitar section", (await page.isVisible("#solo")) ? "a guitar section" : "no guitar section"));
      await page.setInputFiles("#file", { name: "empty.mid", mimeType: "audio/midi", buffer: Buffer.from(midiFile({ tracks: [] })) });
      await page.waitForFunction(() => /no notes/.test(document.querySelector("#status").textContent), null, { timeout: 5000 }).catch(() => {});
      checks.push(same("A MIDI file with nothing in it", "There are no notes in this file.", await p.text("#status")));
      return checks;
    },
  },
};
