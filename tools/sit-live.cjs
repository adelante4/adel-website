// A live test of the Sit drill in a real browser, with a simulated player on headphones.
//
// The page's microphone is replaced by a made-up room with a known delay. The delay is measured with the page's own
// sweep, then the band is cut out of the room. The player plays quarter notes at a planted distance from the beat, all
// the way up the tempo ladder, once for each placement. A last run has no measured delay: the page must not judge it.
//
//   python3 -m http.server 8765 &   NODE_PATH=/opt/npm-tools/node_modules node tools/sit-live.cjs
const { chromium } = require("playwright");

const BPM = Number(process.env.BPM ?? 180);
const SHOTS = process.env.SHOTS; // a folder for screenshots
const RUNS = [
  { target: "back", ms: 26, spread: 7, held: 4 },
  { target: "center", ms: 0, spread: 7, held: 4 },
  { target: "front", ms: -17, spread: 6, held: 4 },
  { target: "back", ms: 0, spread: 5, held: 0 },
  { target: "back", ms: 26, spread: 7, held: 0, unknown: true },
];

(async () => {
  const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  let wrong = 0;

  async function open() {
    await page.goto("http://localhost:8765/songs.html?bench#metronome/check");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForFunction(() => window.__bench);
    await page.evaluate(async (bpm) => {
      const { audio, applyPatch } = window.__bench;
      const ctx = await audio.resume();
      const room = ctx.createDelay(1);
      room.delayTime.value = 0.041;
      const bleed = ctx.createGain();
      bleed.gain.value = 0.5;
      audio.output.connect(bleed);
      bleed.connect(room);
      const sum = ctx.createGain();
      room.connect(sum);
      window.__benchMic = sum;
      window.__room = { room, ctx, bleed };
      applyPatch({ pattern: { bpm } });
    }, BPM);
  }

  async function play({ target, ms, spread, held, unknown }) {
    await page.evaluate(() => (document.querySelector("#sit-more").open = true));
    await page.click(`#sit-target [data-value="${target}"]`);
    await page.evaluate((bpm) => window.__bench.applyPatch({ pattern: { bpm } }), BPM);
    await page.click("#sit-go");
    if (unknown) {
      await page.evaluate(() => (window.__room.bleed.gain.value = 0));
      await page.click("#sit-ask button:last-of-type");
    } else if (await page.waitForSelector("#sit-ask:not([hidden])", { timeout: 1500 }).catch(() => null)) {
      if (SHOTS) await page.locator("#sit").screenshot({ path: `${SHOTS}/sit-ask.png` });
      await page.click("#sit-ask button:first-of-type");
      await page.waitForSelector("text=The delay is measured", { timeout: 9000 });
      await page.evaluate(() => (window.__room.bleed.gain.value = 0));
      await page.click("#sit-ask button");
    }
    await page.waitForFunction(() => window.__bench.transport.running);
    const seconds = await page.evaluate(
      async ({ ms, spread }) => {
        const { pluck, midiHz } = await import("/test/helpers/synth.mjs");
        const { mulberry32 } = await import("/assets/js/metronome/prng.js");
        const { transport, audio } = window.__bench;
        const { ctx, room } = window.__room;
        const r = mulberry32(5);
        const gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
        for (let beat = 8; beat < 136; beat++) {
          const data = pluck(midiHz(52 + ((beat * 5) % 20)), 0.2, ctx.sampleRate, { seed: beat, amp: 0.35 + 0.2 * r() });
          const buf = ctx.createBuffer(1, data.length, ctx.sampleRate);
          buf.copyToChannel(data, 0);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(room);
          src.start(transport.timeOf(beat) + audio.chainDelay + (ms + gauss() * spread) / 1000);
        }
        return transport.timeOf(136) - ctx.currentTime;
      },
      { ms, spread },
    );
    if (SHOTS) {
      await page.waitForTimeout(12000);
      await page.locator("#listen").screenshot({ path: `${SHOTS}/sit-live-${target}.png` });
    }
    // The drill stops the band by itself.
    await page.waitForFunction(() => !window.__bench.transport.running, null, { timeout: seconds * 1000 + 8000 });
    const r = await page.evaluate(() => window.__bench.sit.last);
    const ok = r.held === held && r.judged === !unknown && (unknown || r.steps.every((s) => Math.abs(s.mean - ms) < 5));
    if (!ok) wrong++;
    console.log(ok ? "ok   " : "WRONG", `asked ${target}, played ${ms} ms${unknown ? ", delay unknown" : ""}: held ${r.held} of 4;`, r.steps.map((s) => `${s.bpm}: ${s.mean === null ? "?" : s.mean.toFixed(1)} ±${s.spread?.toFixed(1)} ${s.verdict}`).join(", "));
    console.log("     ", await page.textContent("#sit-result h3"), "|", await page.textContent("#sit-result > p"));
    if (SHOTS) {
      await page.waitForTimeout(700);
      await page.locator("#sit").screenshot({ path: `${SHOTS}/sit-result-${target}-${unknown ? "unknown" : held}.png` });
    }
  }

  await open();
  for (const r of RUNS.filter((r) => !r.unknown)) await play(r);
  // The way back: the setup from before the drill.
  await page.click("#sit-result >> text=Back to my setup");
  const s = await page.evaluate(() => window.__bench.getState());
  if (s.practice.ladder !== null || s.groove.style !== "off") {
    wrong++;
    console.log("WRONG: the old setup did not come back");
  }
  await open();
  for (const r of RUNS.filter((r) => r.unknown)) await play(r);
  await browser.close();
  console.log(errors.length ? `page errors: ${errors.join("; ")}` : "no page errors");
  process.exit(wrong || errors.length ? 1 : 0);
})();
