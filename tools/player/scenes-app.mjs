// What a person does in the app Sit In (app/): the first start, and every kind of step, played on recorded instruments.
//
// The player reads the words and the chart on the screen and plays what they ask for. Which note is right comes from
// music theory in this file, never from the app.
import { sleep } from "./player.mjs";
import { RATE } from "./guitar.mjs";

const same = (what, meant, said) => ({ what, meant, said, ok: meant === said });
const has = (what, meant, said, re) => ({ what, meant, said, ok: re.test(said) });
const shot = async (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "B♭m7" to its root, 3rd and 7th as pitch classes. */
export function tonesOf(name) {
  const m = /^([A-G])([♭♯]?)(.*)$/.exec(name.replace(/\s/g, ""));
  const root = PC[m[1]] + (m[2] === "♭" ? -1 : m[2] === "♯" ? 1 : 0);
  const k = m[3];
  const minor = /^m(?!aj)|^dim/.test(k);
  const seventh = /^maj7/.test(k) ? 11 : /6$|dim/.test(k) ? 9 : 10;
  return { root: (root + 12) % 12, third: (root + (minor ? 3 : 4)) % 12, fifth: (root + (/dim|♭5/.test(k) ? 6 : 7)) % 12, seventh: (root + seventh) % 12 };
}
/** A note of this name near the middle of the guitar. */
const near = (pc, low = 48) => low + ((((pc - low) % 12) + 12) % 12);

const meet = async (page, { instrument = "Guitar", level = "I know some jazz" } = {}) => {
  await page.getByRole("button", { name: "Get started" }).click();
  await page.getByRole("button", { name: instrument, exact: true }).click();
  await page.getByRole("button", { name: level }).click();
  await page.getByRole("button", { name: /^10 minutes/ }).click();
};
const open = async (page, hash) => {
  await page.evaluate((h) => (location.hash = h), hash);
  await sleep(500);
};
const main = (page) => page.locator("main.step");
const press = (page, name) => page.locator(".foot").getByRole("button", { name }).click();
const told = async (page) => {
  await page.locator(".verdict b").waitFor({ timeout: Number(process.env.WAIT ?? 90000) });
  return (await page.locator(".verdict").innerText()).replace(/\n+/g, " ");
};
const kind = async (page) => (await main(page).getAttribute("class")).match(/step-(\w+)/)[1];
const mic = async (page) => {
  const pick = page.getByRole("button", { name: /^Play my|^Sing/ });
  await pick.waitFor({ timeout: 6000 }).catch(() => {});
  if (await pick.isVisible()) await pick.click();
  await sleep(900);
};
/** Goes past the steps before one of this kind. A question is answered with its first option. */
async function until(page, want, nth = 1) {
  for (let i = 0; i < 30; i++) {
    const k = await kind(page);
    if (k === want && --nth === 0) return;
    if (k === "quiz") {
      await page.locator(".option").first().click();
      await press(page, "Check");
    } else if (k === "find") {
      for (let n = await page.locator(".dots i").count(); n > 0; n--) {
        await press(page, "Show me");
        const name = (await page.locator(".say").innerText()).trim();
        await page.locator(`.pad [aria-label="${name}"]`).first().click();
        await sleep(950);
      }
    } else if (k !== "card" && k !== "listen") throw new Error(`No way past "${k}"`);
    await press(page, "Continue");
    await sleep(250);
  }
}
const bars = (page) => page.locator(".chart .bar").evaluateAll((all) => all.map((b) => [...b.querySelectorAll(".sym")].map((c) => c.innerText.replace(/\s/g, ""))));
const tempo = async (page) => Number(await page.locator(".tempo b").innerText());

/** Plays one note for each chord of the chart on the screen. `spoil` are the chords to play wrong. */
async function playAlong(p, which, { seed, spoil = [], low = 48 }) {
  const { page } = p;
  const chart = await bars(page);
  const bpm = await tempo(page);
  const line = chart.flatMap((b, i) => b.map((c, k) => ({ beat: 4 + i * 4 + k * 2, chord: c, long: b.length > 1 ? 0.5 : 1 })));
  const notes = line.map((n, i) => ({ ...n, midi: near(tonesOf(n.chord)[which] + (spoil.includes(i) ? 1 : 0), low), kind: "down" }));
  await sleep(900);
  const from = p.room.now;
  await press(page, /^(Start|Try again)$/);
  const clock = await p.hearCountIn(from, { bpm, countIn: 1, hands: 1 });
  p.play(clock, notes, { seed, end: clock.at(4 + chart.length * 4) });
  return { said: await told(page), n: notes.length, wrong: spoil.length };
}

const along = (track, which, extra = {}) => ({
  says: `The player opens ${track} and plays the ${which} of each chord with the band.`,
  options: { path: "/app/index.html", ...extra.options },
  async run(p, { seed }) {
    const { page } = p;
    await meet(page, extra);
    await open(page, `#track/${track}`);
    // The steps before are done on the screen. The microphone is chosen at the played one.
    await page.evaluate(() => 0);
    await until(page, "along");
    await page.locator(".how").click();
    await mic(page);
    const out = [];
    const good = await playAlong(p, which, { seed, low: extra.low });
    await shot(page, `app-${track.replace("/", "-")}`);
    out.push(has(`All ${good.n} notes right`, `at least ${good.n - 1} of ${good.n}`, good.said, new RegExp(`^(${good.n}|${good.n - 1}) of ${good.n}\\b`)));
    const bad = await playAlong(p, which, { seed: seed + 1, spoil: [1, 4, 6], low: extra.low });
    out.push(has("Three notes a half step too high", `${bad.n - 3} of ${bad.n}`, bad.said, new RegExp(`^(${bad.n - 3}${extra.options?.speakers ? `|${bad.n - 4}` : ""}) of ${bad.n}\\b`)));
    return out;
  },
});

/** Notes of the three phrases of "The blue third", by hand, as they sound on a guitar. */
const BLUE = [[0, 53], [0.5, 55], [1, 56], [1.5, 57], [2, 60]];

export const appScenes = {
  app: {
    says: "A new person starts the app, chooses guitar and plays the first track to its end, on the screen and with the guitar.",
    options: { path: "/app/index.html" },
    async run(p, { seed }) {
      const { page } = p;
      const out = [];
      await meet(page);
      await page.getByRole("heading", { name: "Porch Light" }).waitFor();
      const from = p.room.now;
      await page.getByRole("button", { name: "Play the tune" }).click();
      await sleep(6000);
      const loud = p.room.heard(from).reduce((a, x) => Math.max(a, Math.abs(x)), 0);
      out.push({ what: "The tune is heard", meant: "sound", said: loud.toFixed(2), ok: loud > 0.05 && loud <= 1 });
      const lit = await page.locator(".bar.on").count();
      out.push(same("One bar of the chart is lit", 1, lit));
      await press(page, "Continue");
      // Every question is answered from theory, or from the chart that was on the screen.
      const form = ["F7", "F7", "F7", "F7", "B♭7", "B♭7", "F7", "F7", "C7", "B♭7", "F7", "C7"];
      let asked = 0;
      let right = 0;
      for (let i = 0; i < 20 && (await kind(page)) !== "end"; i++) {
        const k = await kind(page);
        if (k === "quiz") {
          const q = await main(page).getByRole("heading").innerText();
          const m = /the (root|3rd|7th) of (\S+)\?/.exec(q);
          if (m) {
            const want = tonesOf(m[2])[{ root: "root", "3rd": "third", "7th": "seventh" }[m[1]]];
            const all = await page.locator(".option span").allInnerTexts();
            await page.locator(".option").nth(all.findIndex((o) => tonesOf(o).root === want)).click();
            asked++;
          } else if (/What comes next/.test(q)) {
            const [, a, b] = /^(\S+), then (\S+)\./.exec(q);
            const i = form.findIndex((c, k) => c === b && form[(k + 11) % 12] === a);
            await page.locator(".option").filter({ hasText: form[(i + 1) % 12] }).click();
            asked++;
          } else if (/^Bar \d+/.test(q)) {
            await page.locator(".option").filter({ hasText: form[Number(/in bar (\d+)/.exec(q)[1]) - 1] }).click();
            asked++;
          } else await page.locator(".option").first().click();
          await press(page, "Check");
          if ((m || /comes next|^Bar/.test(q)) && /^Right/.test(await told(page))) right++;
        } else if (k === "order") {
          const from = Number(/bars (\d+)/.exec(await main(page).getByRole("heading").innerText())[1]) - 1;
          for (let t = 0; t < 4; t++) await page.locator(".order-tiles .tile:not([disabled])").filter({ hasText: form[from + t] }).first().click();
          await press(page, "Check");
        } else if (k === "find") {
          await page.locator(".how").click();
          await mic(page);
          for (let n = 0; n < 3; n++) {
            const chord = (await page.locator(".ask-big b").innerText()).trim();
            const which = { root: "root", "3rd": "third", "7th": "seventh" }[/the (\S+) of/.exec(await page.locator(".ask-big span").first().innerText())[1]];
            await sleep(500);
            p.room.play(p.room.now + RATE * 0.3, (await guitar())(near(tonesOf(chord)[which]), 0.9, 0.35, n + 1));
            await page.locator(`.dots i:nth-child(${n + 1})[data-on]`).waitFor({ timeout: 5000 }).catch(() => {});
            await sleep(1000);
          }
          const say = await told(page);
          out.push(has("Three notes found with the guitar", "All of them, first time", say, /first time/));
          await shot(page, "app-find");
        }
        await press(page, "Continue");
        await sleep(300);
      }
      out.push(same("Questions answered from theory and the chart", asked, right));
      const end = (await main(page).innerText()).replace(/\n+/g, " ");
      out.push(has("The end of the track", "done, points, first day", end, /done.*\+\d+.*First day done/));
      await shot(page, "app-end");
      await press(page, "Done for now");
      await sleep(400);
      out.push(has("The page Learn", "first day, and the next track", (await page.locator("main").innerText()).replace(/\n+/g, " "), /First day done.*Continue The melody/));
      await page.reload();
      await sleep(600);
      out.push(has("After a reload", "the same", (await page.locator("main").innerText()).replace(/\n+/g, " "), /First day done.*Continue The melody/));
      return out;
    },
  },
  approots: along("porch/roots", "root", { low: 41 }),
  appthirds: along("booth/thirds", "third"),
  // Through speakers the microphone hears the band too, and about one note in twelve gets lost.
  appspeakers: along("porch/roots", "root", { low: 48, options: { speakers: true } }),
  appecho: {
    says: "The player hears a phrase and plays it back, first right, then other notes.",
    options: { path: "/app/index.html" },
    async run(p, { seed }) {
      const { page } = p;
      await meet(page);
      await open(page, "#track/porch/line");
      await until(page, "echo");
      await page.locator(".how").click();
      await mic(page);
      const out = [];
      for (const [name, up, want] of [["The phrase, an octave lower", 0, /^That is the phrase|^[45] of 5/], ["Other notes", 2, /^[0-3] of 5/]]) {
        const bpm = await tempo(page);
        await sleep(900);
        const from = p.room.now;
        await press(page, /^(Listen and answer|Try again)$/);
        const clock = await p.hearCountIn(from, { bpm, countIn: 1, hands: 1 });
        const swing = (b) => Math.floor(b) + (b % 1 ? 2 / 3 : 0);
        const line = [1, 3].flatMap((k) => BLUE.map(([b, midi]) => ({ beat: 4 + k * 8 + swing(b), midi: midi + up, kind: b % 1 ? "up" : "down" })));
        p.play(clock, line, { seed });
        const said = await told(page);
        out.push(has(name, String(want), said, want));
        await shot(page, `app-echo-${up}`);
      }
      return out;
    },
  },
  applead: {
    says: "A beginner who knows no note names follows the light on the neck through the first three notes of Porch Light.",
    options: { path: "/app/index.html" },
    async run(p) {
      const { page } = p;
      await meet(page, { level: /new to jazz|never|start|new/i });
      await open(page, "#track/porch/melody");
      await until(page, "echo");
      await page.locator(".how").click();
      await page.getByRole("button", { name: /^Tap on the screen/ }).click();
      await press(page, "Listen and answer");
      const led = [];
      const out = [];
      await page.locator(".phase", { hasText: /^You$/ }).waitFor({ timeout: 40000 });
      for (let i = 0; i < 3; i++) {
        const lit = page.locator(".pad [data-mark=aim]");
        out.push(await lit.count());
        const name = await lit.first().getAttribute("aria-label");
        led.push(name);
        await lit.first().dispatchEvent("pointerdown");
        await sleep(250);
        await page.locator(`.pad [aria-label="${name}"].down`).first().dispatchEvent("pointerup").catch(() => {});
        if (i === 0) await shot(page, "app-lead");
        await sleep(150);
      }
      const said = await told(page);
      // The tune begins with the notes of its home chord, F7: F, A, C.
      return [same("The light goes from note to note", "F A C", led.join(" ")), same("One place at a time", "1 1 1", out.join(" ")), has("Who follows the light plays the phrase", "That is the phrase", said, /^That is the phrase/)];
    },
  },
  apprhythm: {
    says: "The player hits a muted rhythm on the guitar: the Charleston right, and then on every beat.",
    options: { path: "/app/index.html" },
    async run(p, { seed }) {
      const { page } = p;
      await meet(page);
      await page.evaluate(() => {
        const s = JSON.parse(localStorage["sitin.v1"]);
        s.settings.input = "mic";
        localStorage["sitin.v1"] = JSON.stringify(s);
      });
      await page.reload();
      await open(page, "#track/porch/time");
      const out = [];
      const swing = (b) => Math.floor(b) + (b % 1 ? 2 / 3 : 0);
      for (const [name, hits, want] of [["The Charleston", [0, 1.5], /^[78] of 8/], ["Every beat", [0, 1, 2, 3], /too many|^[0-5] of 8/]]) {
        const bpm = await tempo(page);
        await sleep(900);
        const from = p.room.now;
        await press(page, /^(Start|Try again)$/);
        const clock = await p.hearCountIn(from, { bpm, countIn: 1, hands: 1 });
        p.play(clock, [0, 1, 2, 3].flatMap((b) => hits.map((h) => ({ beat: 4 + 16 + b * 4 + swing(h), midi: 50, long: 0.15, kind: "down" }))), { seed });
        out.push(has(name, String(want), await told(page), want));
      }
      await shot(page, "app-rhythm");
      return out;
    },
  },
  appsolo: {
    says: "The player plays the gig of Porch Light: three times through, landing on a 3rd at each chord. The take is kept and plays back.",
    options: { path: "/app/index.html" },
    async run(p, { seed }) {
      const { page } = p;
      await meet(page, { level: "I play standards" });
      await open(page, "#track/porch/gig");
      await page.locator(".how").click();
      await mic(page);
      const chart = await bars(page);
      const bpm = await tempo(page);
      await sleep(600);
      const from = p.room.now;
      await press(page, "Count me in");
      const clock = await p.hearCountIn(from, { bpm, countIn: 1, hands: 1 });
      const line = [0, 1, 2].flatMap((k) => chart.map((b, i) => ({ beat: 4 + (k * 12 + i) * 4, midi: near(tonesOf(b[0]).third), long: 1, kind: "down" })));
      p.play(clock, line, { seed });
      const said = await told(page);
      const out = [has("All landings are 3rds", "90% or more on the chord", said, /^(100|9\d)% of the chord changes/)];
      await shot(page, "app-gig");
      await press(page, "Continue");
      await press(page, /Done/);
      await open(page, "#you");
      await page.getByRole("button", { name: /^Play the take/ }).click();
      await sleep(1500);
      const long = await page.locator("audio").evaluate((a) => ({ at: a.currentTime, error: a.error?.code ?? 0 }));
      out.push({ what: "The recording plays", meant: "moving, no error", said: JSON.stringify(long), ok: long.at > 0.3 && !long.error });
      await shot(page, "app-you");
      return out;
    },
  },
  apphands: {
    says: "With Hands free on, the player taps a track once and then only plays: the steps start and go on by themselves.",
    options: { path: "/app/index.html" },
    async run(p, { seed }) {
      const { page } = p;
      const out = [];
      await meet(page);
      await open(page, "#you");
      await page.getByRole("button", { name: "Settings" }).click();
      await page.getByLabel(/^Hands free/).check();
      await page.getByLabel("How you play").selectOption({ label: "Microphone" });
      await page.getByRole("button", { name: "Close" }).click();
      await open(page, "#track/porch/roots");
      out.push(same("The first step is played, not a question", "along", await kind(page)));
      await page.locator(".how").click();
      await mic(page);
      for (let n = 0; n < (await page.locator(".dots i").count()); n++) {
        const chord = (await page.locator(".ask-big b").innerText()).trim();
            const which = { root: "root", "3rd": "third", "7th": "seventh" }[/the (\S+) of/.exec(await page.locator(".ask-big span").first().innerText())[1]];
        await sleep(500);
        p.room.play(p.room.now + RATE * 0.3, (await guitar())(near(tonesOf(chord)[which]), 0.9, 0.35, n + 1));
        await page.locator(`.dots i:nth-child(${n + 1})[data-on]`).waitFor({ timeout: 5000 }).catch(() => {});
        await sleep(1000);
      }
      await page.locator("main.step-along").waitFor({ timeout: 15000 }).catch(() => {});
      out.push(same("The next step comes without a tap", "along", await kind(page)));
      const chart = await bars(page);
      const bpm = await tempo(page);
      const clock = await p.hearCountIn(p.room.now, { bpm, countIn: 1, hands: 1 });
      p.play(clock, chart.map((b, i) => ({ beat: 4 + i * 4, midi: near(tonesOf(b[0]).root, 41), long: 1, kind: "down" })), { seed, end: clock.at(4 + chart.length * 4) });
      out.push(has("It starts, listens and marks by itself", "11 or 12 of 12", await told(page), /^1[12] of 12/));
      await sleep(9500);
      out.push(has("And it goes on to the second run", "a new step", await main(page).getByRole("heading").first().innerText(), /The roots again/));
      return out;
    },
  },
  appown: {
    says: "An alto player types a chart from a band part, sees the chords as typed, and learns it.",
    options: { path: "/app/index.html" },
    async run(p) {
      const { page } = p;
      const out = [];
      await meet(page, { instrument: "Alto or baritone sax" });
      await open(page, "#tunes");
      await page.getByRole("button", { name: "Add a tune" }).click();
      await page.getByLabel("Name").fill("Band chart");
      await page.getByLabel(/^Chords/).fill("A: Dm7 | G7(b9) | Cmaj7 | Q7");
      await page.getByRole("button", { name: "Add this tune" }).click();
      out.push(has("A chord that does not exist is named", 'bar 4, "Q7"', await page.locator("dialog .warn").innerText(), /Bar 4.*"Q7"/s));
      await page.getByLabel(/^Chords/).fill("A: Dm7 | G7(b9) | Cmaj7 | N.C.");
      await page.getByRole("button", { name: "Add this tune" }).click();
      await sleep(400);
      await open(page, `#track/${await page.evaluate(() => JSON.parse(localStorage["sitin.v1"]).current)}/meet`);
      out.push(same("The chart reads as the part does", "Dm7 G7♭9 Cmaj7 Cmaj7", (await bars(page)).flat().join(" ")));
      // D minor for an alto sounds as F minor.
      out.push(same("The band plays it in concert pitch", "Fm7", await page.evaluate(() => JSON.parse(localStorage["sitin.v1"]).own[0].form[0][0])));
      return out;
    },
  },
  appoffline: {
    says: "The player loads the app once, loses the connection, and plays a tune.",
    options: { path: "/app/index.html?offline" },
    async run(p) {
      const { page } = p;
      await meet(page);
      await page.evaluate(() => navigator.serviceWorker.ready.then((r) => r.active.postMessage("sounds")));
      const count = () => page.evaluate(async () => (await (await caches.open("sitin-sounds")).keys()).length);
      for (let i = 0; i < 40 && (await count()) < 300; i++) await sleep(500);
      await page.context().setOffline(true);
      await page.reload();
      await page.getByRole("button", { name: "Play the tune" }).click();
      await sleep(1500);
      const from = p.room.now;
      await sleep(4000);
      const loud = p.room.heard(from).reduce((a, x) => Math.max(a, Math.abs(x)), 0);
      const out = [same("The chart is there", 12, await page.locator(".bar").count()), { what: "The band plays without a connection", meant: "sound", said: loud.toFixed(2), ok: loud > 0.05 }];
      await page.context().setOffline(false);
      return out;
    },
  },
};
import { openGuitar } from "./guitar.mjs";
let strum = null;
const guitar = async () => (strum ??= await openGuitar("electric"));
