// The simulated player: a browser it looks at and clicks, a room it hears and plays in.
//
// It uses only what a person has. It clicks and types on the page, reads the words on the page, finds the beat from
// the ticks it hears, and plays a guitar into the microphone. It never asks the page's code where the beat is.
import { createRequire } from "node:module";
import { openRoom } from "./room.mjs";
import { openGuitar, RATE } from "./guitar.mjs";
import { findTicks, findBeat, secondsAt, humanErrors, randomFrom } from "./person.mjs";

const playwright = () => createRequire(import.meta.url)("playwright");
/** The machine was too busy to play the sound without gaps. The run says nothing about the page. */
export class Stutter extends Error {}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function openPlayer({ site = "http://localhost:8765", guitar = "electric", speakers = false, path = "/songs.html#metronome" } = {}) {
  const strum = await openGuitar(guitar);
  const room = await openRoom();
  const browser = await playwright().chromium.launch({
    channel: "chromium",
    ignoreDefaultArgs: ["--mute-audio"],
    args: ["--use-fake-ui-for-media-stream"], // stands for the tap on "Allow"
    env: { ...process.env, PULSE_SERVER: room.server },
  });
  const page = await browser.newPage({ viewport: { width: 1180, height: 900 }, acceptDownloads: true });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => r.status() >= 400 && errors.push(`${r.status()} for ${new URL(r.url()).pathname}`));
  await page.goto(site + path);
  await page.waitForLoadState("networkidle");
  room.bleed = speakers ? 0.5 : 0;

  const text = async (sel) => ((await page.locator(sel).count()) ? (await page.locator(sel).first().innerText()).trim() : "");
  const pressed = (sel) => page.locator(sel).getAttribute("aria-pressed");

  let delay = null;
  const me = {
    page,
    room,
    errors,
    text,
    async tempo(bpm) {
      await page.fill("#bpm-mini", String(bpm));
      await page.press("#bpm-mini", "Enter");
    },
    /** Opens what hides a control, as a person does: the panel beside the chart, a chip in it, a fold. */
    async reach(sel) {
      const it = page.locator(sel).first();
      const pane = await it.evaluate((e) => e.closest(".pane[hidden]")?.id.replace("pane-", ""));
      if (pane) await page.click(`#opens [data-open="${pane}"]`);
      const chip = await it.evaluate((e) => e.closest("[data-panel][hidden]")?.dataset.panel);
      if (chip) await page.click(`[data-chip="${chip}"]`);
      for (let i = 0; i < 4; i++) {
        const fold = await it.evaluateHandle((e) => {
          let top = null;
          for (let d = e.parentElement?.closest("details"); d; d = d.parentElement.closest("details")) if (!d.open) top = d;
          return top?.querySelector("summary") ?? null;
        });
        if (!fold.asElement()) break;
        await fold.asElement().click();
      }
      return it;
    },
    async press(sel) {
      await (await me.reach(sel)).click();
    },
    async type(sel, words) {
      await (await me.reach(sel)).fill(words);
    },
    async choose(sel, option) {
      await (await me.reach(sel)).selectOption(option);
    },
    async open(chip) {
      await me.reach(`[data-panel="${chip}"] > *`);
    },
    /** Opens a panel and picks a button in it. */
    async pick(chip, group, label) {
      await me.open(chip);
      await me.reach(`#${group}`);
      await page.locator(`#${group}`).getByRole("button", { name: label, exact: true }).click();
    },
    async micOn() {
      if ((await pressed("#listen-mic")) === "true") return;
      // "Check my solo" opens the microphone and starts the band. The player stops it to get ready.
      await me.press("#check");
      await page.waitForFunction(() => document.querySelector("#listen-mic").ariaPressed === "true" && document.querySelector("#start").ariaPressed === "true");
      await page.click("#start");
      await sleep(600);
    },
    /** Holds one earcup to the microphone and presses Measure. Gives the delay that the page shows, in ms. */
    async measure(press = () => me.press("#listen-measure"), shown = "#listen-delay") {
      room.bleed = 0.5;
      await press();
      await sleep(4300);
      room.bleed = speakers ? 0.5 : 0;
      const ms = Number((await text(shown)).match(/(\d+) ms/)?.[1] ?? NaN);
      return ms;
    },
    /** Measures until the page gives the same delay twice. The browser's sound can take a moment to settle. */
    async settle(...how) {
      for (let last = await me.measure(...how), tries = 0; tries < 5; tries++) {
        delay = await me.measure();
        if (Math.abs(delay - last) <= 1) return delay;
        last = delay;
      }
      throw new Stutter("The delay does not settle.");
    },
    /** Measures again after a take. The delay of a sound card does not change, so when it did, the machine stuttered. */
    async sameDelay() {
      const now = await me.measure();
      if (Math.abs(now - delay) > 1) throw new Stutter(`The delay went from ${delay} to ${now} ms.`);
    },
    /**
     * Listens to the count-in and finds the beat. `setup` is what the player reads on the page: tempo, count-in, ladder.
     * Gives `at(beat)`: the sample, as heard, where a beat falls.
     */
    async hearCountIn(from, setup) {
      const bars = setup.countIn ?? 2;
      const beats = setup.beats ?? 4;
      const spb = 60 / setup.bpm;
      const need = bars * beats - (setup.hands ?? 2); // the last two ticks are left for getting the hands ready
      for (let waited = 0; waited < 12000 + bars * beats * spb * 1000; waited += 50) {
        await sleep(50);
        const ticks = findTicks(room.heard(from), RATE, { gap: Math.min(0.12, spb / (setup.steps ?? 1) / 2) }).filter((_, i) => i % (setup.steps ?? 1) === 0).slice(0, need);
        if (ticks.length < need) continue;
        const beat = findBeat(ticks, RATE, setup.bpm, { need: Math.min(4, need) });
        if (!beat) throw new Error(`The count-in is not at ${setup.bpm} BPM: ticks at ${ticks.map((t) => (t / RATE).toFixed(3)).join(", ")}`);
        const zero = from + beat.at;
        return { zero, worstMs: beat.worstMs, at: (b) => zero + secondsAt(b, { beats, ...setup, countIn: bars }) * RATE, bpmAt: (b) => 60 / (secondsAt(b + 0.01, { beats, ...setup, countIn: bars }) - secondsAt(b, { beats, ...setup, countIn: bars })) * 0.01 };
      }
      throw new Error("No count-in was heard.");
    },
    /**
     * Plays a line. A note is { beat, midi, ms, kind }: ms is what the player means to do, on top of the human error.
     * Gives the notes with `off`, the distance from the beat as it really was, in ms.
     */
    play(clock, line, { seed = 1, human = {}, end = null } = {}) {
      const errs = humanErrors(line.map((n) => n.beat), seed, human);
      const { r } = randomFrom(seed + 99);
      const played = line.map((n, i) => ({ ...n, off: (n.ms ?? 0) + errs[i] }));
      let late = 0;
      const when = (n) => clock.at(n.beat) + (n.off / 1000) * RATE;
      played.forEach((n, i) => {
        const next = played[i + 1] ? when(played[i + 1]) : (end ?? when(n) + RATE * 0.6);
        const seconds = Math.min(n.long ?? 0.9, Math.max(0.06, (next - when(n)) / RATE + 0.008));
        if (!room.play(when(n), strum(n.midi, seconds, n.amp ?? 0.28 + 0.2 * r(), i + 1))) late++;
      });
      if (late) throw new Error(`${late} notes were due before the player was ready.`);
      return played;
    },
    /** Checks by ear that the band kept to the beat of the count-in, up to `end`. When it did not, the machine stuttered. */
    keptTime(clock, end) {
      const reach = 0.05 * RATE;
      const x = room.heard(Math.round(clock.zero) - reach);
      const off = [];
      for (let b = 0; b < end; b++) {
        const from = Math.round(clock.at(b) - clock.zero);
        // The bright part of the sound, where drums and ticks begin.
        const bright = (i) => Math.abs(x[from + i] - x[from + i - 1]);
        let top = 0;
        for (let i = 1; i < 2 * reach; i++) top = Math.max(top, bright(i));
        let i = 1;
        while (i < 2 * reach && bright(i) < top * 0.3) i++;
        off.push((i - reach) / (RATE / 1000));
      }
      const middle = (a) => [...a].sort((p, q) => p - q)[a.length >> 1];
      const parts = [];
      for (let k = 0; k + 16 <= off.length; k += 16) parts.push(middle(off.slice(k, k + 16)));
      const moved = parts.find((m) => Math.abs(m - parts[0]) > 6);
      if (process.env.DEBUG) console.log("The band, 16 beats at a time, in ms:", parts.map((m) => m.toFixed(1)).join(" "));
      if (moved !== undefined) throw new Stutter(`The band moved by ${(moved - parts[0]).toFixed(0)} ms during the take.`);
    },
    async until(sample) {
      while (room.now < sample) await sleep(Math.max(20, ((sample - room.now) / RATE) * 1000));
    },
    /** Presses Start, plays the line over the band, and presses Stop. */
    async take(setup, line, opts = {}) {
      const from = room.now;
      await page.click("#start");
      const clock = await me.hearCountIn(from, setup);
      const played = me.play(clock, line, opts);
      await me.until(clock.at(played.at(-1).beat + 2));
      await page.click("#start");
      await sleep(700);
      me.keptTime(clock, Math.floor(played.at(-1).beat));
      return { played, clock, from };
    },
    /** Reads the report as a person does: tab by tab. */
    async report() {
      await page.waitForSelector("#listen-report:not([hidden])", { state: "attached" });
      await me.reach("#listen-report > *");
      const out = { cards: {}, findings: [], points: [] };
      out.meta = await text("#listen-report .lr-meta");
      for (const tab of ["Summary", "Time", "Chords", "Licks"]) {
        await page.getByRole("tab", { name: tab, exact: true }).click();
        const panel = page.locator("#listen-report [role=tabpanel]:not([hidden])");
        out[tab.toLowerCase()] = await panel.innerText();
        for (const c of await panel.locator(".lr-card").all()) out.cards[(await c.locator(".lr-k").textContent()).trim()] = (await c.locator(".lr-v").textContent()).trim();
        if (tab === "Time") {
          out.findings = await panel.locator(".lr-finding summary").allTextContents();
          // What the chart says when you point at a note.
          out.points = (await panel.locator("svg circle title").allTextContents()).map((s) => {
            const m = s.match(/(Offbeat|Beat) (\d+), bar (\d+): (\d+) ms (ahead|behind)/);
            return { kind: m[1] === "Beat" ? "down" : "up", slot: Number(m[2]) - 1, bar: Number(m[3]) - 1, ms: Number(m[4]) * (m[5] === "ahead" ? -1 : 1) };
          });
        }
        if (tab === "Licks") out.lickNames = await panel.locator(".lr-names").allTextContents();
        if (tab === "Chords") out.bars = await panel.locator(".lr-cell").evaluateAll((all) => all.map((c) => c.innerText.replace(/\s+/g, " ").trim()));
      }
      return out;
    },
    async close() {
      await browser.close();
      room.close();
    },
  };
  return me;
}

/** Sets what the player meant and did next to what the page's chart says, note by note. */
export function compare(played, points, { beats = 4 } = {}) {
  const key = (bar, slot, kind) => `${bar}:${slot}:${kind}`;
  const said = new Map(points.map((p) => [key(p.bar, p.slot, p.kind), p]));
  const pairs = [];
  let missed = 0;
  for (const n of played) {
    const whole = Math.floor(n.beat + 1e-6);
    const k = key(Math.floor(whole / beats), whole % beats, n.kind);
    if (said.has(k)) pairs.push({ was: n.off, said: said.get(k).ms, n });
    else missed++;
    said.delete(k);
  }
  const errs = pairs.map((p) => p.said - p.was).sort((a, b) => a - b);
  const mean = errs.reduce((a, b) => a + b, 0) / Math.max(1, errs.length);
  return { pairs, read: pairs.length, missed, extra: said.size, bias: mean, worst: Math.max(0, ...errs.map((e) => Math.abs(e - mean))), within5: errs.filter((e) => Math.abs(e) <= 5).length / Math.max(1, errs.length) };
}
