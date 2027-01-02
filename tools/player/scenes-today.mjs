// What a person does on the page Today: the path to learn a tune, step by step, and the days in a row.
import { sleep } from "./player.mjs";
import { RATE } from "./guitar.mjs";
import { strength } from "./ear.mjs";

const same = (what, meant, said) => ({ what, meant, said, ok: meant === said });
const has = (what, meant, said, re) => ({ what, meant, said, ok: re.test(said) });

// Autumn Leaves in G minor, as the chart of "My standards" has it. The roots, by hand, as the lowest note of each name on a guitar: [bar, beat, midi].
const C = 48, F = 41, Bb = 46, Eb = 51, A = 45, D = 50, G = 43, Gb = 42, E = 40;
const A1 = [C, F, Bb, Eb, A, D, G, G];
const ROOTS = [
  ...[...A1, ...A1, A, D, G, G, C, F, Bb, Eb, A, D].map((m, b) => [b, 0, m]),
  [26, 0, G], [26, 2, Gb], [27, 0, F], [27, 2, E], [28, 0, A], [29, 0, D], [30, 0, G], [31, 0, G],
];

const open = async (page, url) => {
  await page.goto(url);
  await page.waitForLoadState("networkidle");
};
const red = (page) => page.evaluate(() => [...document.querySelectorAll("main :is(button, a), .dock button")].filter((b) => b.offsetParent && getComputedStyle(b).backgroundColor === "rgb(255, 59, 31)").map((b) => b.textContent.trim()).join(", "));
const shot = async (page, name) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};
const start = async (page) => {
  await page.locator("#guide").getByRole("button", { name: /^(Start|Try again)$/ }).click();
};
const told = async (page) => {
  await page.locator("#guide .told").waitFor({ timeout: 90000 });
  return (await page.locator("#guide .told, #guide .plain").allInnerTexts()).join(" ");
};
/** One try at the roots: starts the step, counts in, and plays the notes. Gives what the page says, and the sound of the band. */
async function roots(p, line, { bpm, seed }) {
  await sleep(900); // the last sound of the try before dies away
  const from = p.room.now;
  await start(p.page);
  const clock = await p.hearCountIn(from, { bpm, countIn: 1, hands: 1 });
  if (line.length) p.play(clock, line.map(([bar, beat, midi]) => ({ beat: 4 + bar * 4 + beat, midi, kind: "down", long: 0.7 })), { seed });
  await p.until(clock.at(4 + 28));
  const bassButton = await p.page.getAttribute('[data-on="bass"]', "aria-pressed");
  const zero = Math.round(clock.at(4));
  const x = p.room.heard(zero);
  return { says: await told(p.page), x, at: (b) => Math.round(clock.at(4 + b)) - zero, bassButton };
}

export const todayScenes = {
  today: {
    says: "Opens Today from the menu, ticks three records, finds the melody, and comes back on other days.",
    options: { guitar: "made", path: "/index.html" },
    async run(p, { site }) {
      const { page } = p;
      const checks = [];
      const streak = () => p.text("#streak");
      const day = (d) => page.clock.setFixedTime(new Date(`${d}T20:00:00`));
      await day("2027-01-05");
      await page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "Today" }).click();
      await page.waitForSelector("#today-steps li");
      checks.push(same("The menu marks", "Today", (await page.locator('.menu [aria-current="page"]').allInnerTexts()).join()));
      checks.push(has("The step that comes now", "Autumn Leaves, step 1 of 4, Listen", (await page.innerText("#today-now")).replace(/\n+/g, ", "), /Autumn Leaves, step 1 of 4, Listen,/));
      await page.mouse.move(2, 400);
      checks.push(same("One red button", "Start", await red(page)));
      checks.push(same("No band yet on this page", false, await page.isVisible("#dock")));
      checks.push(has("No days yet", "start", await streak(), /^Start your row/));
      await page.click("#today-page .q");
      checks.push(has("The ? tells the rule", "two days off a month", await p.text("#q-streak"), /Two days off a month/));

      await page.locator("#today-now").getByRole("link", { name: "Start" }).click();
      await page.waitForSelector("#guide .records");
      const links = await page.locator("#guide .records a").evaluateAll((all) => all.map((a) => decodeURIComponent(a.href)));
      checks.push({ what: "Links to hear the records", meant: "three records, in two places each", said: `${links.length} links`, ok: links.length === 6 && links.every((l) => l.includes("Autumn Leaves")) && ["Somethin' Else", "Portrait in Jazz", "Alone Together"].every((r) => links.filter((l) => l.includes(r)).length === 2) });
      const ticks = page.locator("#guide .records input");
      await ticks.nth(0).check();
      await ticks.nth(1).check();
      checks.push(same("Two records are not enough", 0, await page.locator("#guide .told").count()));
      await page.reload();
      await page.waitForSelector("#guide .records");
      checks.push(same("The ticks stay after a reload", "true true false", (await ticks.evaluateAll((all) => all.map((t) => t.checked))).join(" ")));
      await ticks.nth(2).check();
      checks.push(has("Three pass the step", "done", await told(page), /step is done/));

      await page.getByRole("button", { name: "Next: The melody" }).click();
      const hide = page.getByRole("button", { name: "Hide the chart" });
      await hide.click();
      checks.push(same("The chart is hidden", false, await page.isVisible("#chart")));
      await page.click("#start");
      await page.waitForFunction(() => /Bar 1/.test(document.querySelector("#status").textContent));
      checks.push(same("It stays hidden while the band plays", false, await page.isVisible("#chart")));
      await page.click("#start");
      await page.getByRole("button", { name: "Open your recording" }).click();
      checks.push(same("The place for a recording opens beside it", true, await page.isVisible("#solo-list")));
      await page.click("#side-close");
      await page.getByRole("button", { name: "I played it without the chart" }).click();
      checks.push(has("The player says so", "done", await told(page), /step is done/));
      await page.getByRole("button", { name: "Back to Today" }).click();
      const list = async () => (await page.locator("#today-steps li").allInnerTexts()).map((t) => t.split(/\s*\n+\s*/)).map((t) => `${t[0]} ${t.at(-1)}`).join(", ");
      checks.push(same("The path", "✓ You said so, ✓ You said so, 3 Now, 4 Be the bass player: the root of every chord, in time.", await list()));
      checks.push(has("The first day", "1 day, done, 2 days off left", await streak(), /^1 day in a row\. Today is done\. 2 days off left/));
      await shot(page, "today-path");

      // Other days. January has two days off: the 7th, and the 9th.
      const visit = async (d) => {
        await day(d);
        await open(page, `${site.url}/index.html`);
        await open(page, `${site.url}/songs.html#today`);
        return streak();
      };
      const practise = async (d) => {
        await visit(d);
        await page.locator("#today-steps a").nth(1).click();
        await page.getByRole("button", { name: "I played it without the chart" }).click();
        await page.getByRole("button", { name: "Back to Today" }).click();
        return streak();
      };
      checks.push(has("The next morning", "1 day, still open", await visit("2027-01-06"), /^1 day in a row\. Today is still open/));
      checks.push(has("After a step on the 6th", "2 days", await practise("2027-01-06"), /^2 days in a row\. Today is done/));
      checks.push(has("The 7th off, a step on the 8th", "3 days, 1 day off left", await practise("2027-01-08"), /^3 days.*1 day off left/));
      checks.push(has("The 9th off, a step on the 10th", "4 days, none left", await practise("2027-01-10"), /^4 days.*No days off left/));
      checks.push(has("The 11th off too", "the row starts again", await practise("2027-01-12"), /^1 day in a row/));
      // A practice in Chops, the way that page keeps it, is a day too.
      await page.evaluate(() => localStorage.setItem("adelChopsSessions", JSON.stringify({ log: {}, days: ["2027-01-13"], minutes: 10 })));
      checks.push(has("Chops on the 13th", "2 days, done", await visit("2027-01-13"), /^2 days in a row\. Today is done/));

      // The file for another device has the path in it.
      await page.goto(`${site.url}/songs.html`);
      await page.locator("#carry summary").click();
      const [file] = await Promise.all([page.waitForEvent("download"), page.click("#carry-save")]);
      const path = await file.path();
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await page.locator("#carry summary").click();
      await page.setInputFiles("#carry-open", path);
      await page.click("#carry-go");
      await page.waitForLoadState("networkidle");
      checks.push(has("On another device", "the same row", await visit("2027-01-13"), /^2 days in a row/));

      // The phone: nothing sticks out, and the way back.
      const wide = [];
      for (const [w, h] of [[390, 844], [320, 640]]) {
        await page.setViewportSize({ width: w, height: h });
        for (const at of ["today", ...["listen", "melody", "form", "roots"].map((s) => `my-autumn-leaves/${s}`)]) {
          await page.goto(`${site.url}/songs.html#${at}`);
          await sleep(200);
          const over = await page.evaluate(() => {
            const out = document.documentElement.scrollWidth - innerWidth;
            const small = [...document.querySelectorAll("#guide :is(button, a), #today-page a")].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 40).length;
            return out > 1 || small ? `${out} px too wide, ${small} small buttons` : "";
          });
          if (over) wide.push(`${at} at ${w}: ${over}`);
        }
      }
      checks.push(same("On a phone", "", wide.join("; ")));
      await page.locator(".back a").click();
      checks.push(same("The way back from a step", true, await page.isVisible("#today-page")));
      await page.goto(`${site.url}/songs.html#my-autumn-leaves`);
      checks.push(same("The song itself has no step over it", false, await page.isVisible("#guide")));
      await page.locator(".back a").click();
      checks.push(same("And its way back is the list", true, await page.isVisible("#finder")));
      return checks;
    },
  },
  todayform: {
    says: "Step 3: taps where each part of Autumn Leaves starts. The first time one part is missed.",
    options: { guitar: "made", path: "/songs.html#my-autumn-leaves/form" },
    async run(p, { seed }) {
      const { page } = p;
      const bpm = 200;
      await p.tempo(bpm);
      const play = async (bars) => {
        await sleep(900);
        const from = p.room.now;
        await start(page);
        const clock = await p.hearCountIn(from, { bpm, countIn: 1, hands: 0 });
        for (const [i, bar] of bars.entries()) {
          await p.until(clock.at(4 + bar * 4) + (((seed + i) % 5) - 2) * 0.02 * RATE);
          await page.click("#form-tap-go");
        }
        return told(page);
      };
      // Parts of eight bars, A A B C, twice: a new part at 8, 16 and 24, and the top again at 32.
      const all = [8, 16, 24, 32, 40, 48, 56, 64];
      const checks = [];
      checks.push(has("One part missed: B of the second chorus", "7 of 8, listen for B in chorus 2", await play(all.filter((b) => b !== 48)), /^7 of 8 .*B in chorus 2/));
      checks.push(same("A way on for one who knows it", 1, await page.getByRole("button", { name: "I hear it, go on" }).count()));
      checks.push(has("All parts", "done", await play(all), /You hear this form\. This step is done/));
      await page.getByRole("button", { name: "Back to Today" }).click();
      checks.push(has("On the path", "heard by the page", await page.locator("#today-steps li").nth(2).innerText(), /Heard by the page/));
      return checks;
    },
  },
  todayroots: {
    says: "Step 4: plays the roots of Autumn Leaves on a guitar while the bass of the band rests. Once with wrong bars, once right, once in another octave.",
    options: { guitar: "electric", path: "/songs.html#my-autumn-leaves/roots" },
    async run(p, { seed }) {
      const { page } = p;
      const bpm = 160;
      const checks = [];
      await p.tempo(bpm);
      // A third away from the root in bars 1 to 8 and 17: 9 of 34 are wrong, so 25 are right and 28 are needed.
      const bad = new Set([0, 1, 2, 3, 4, 5, 6, 7, 16]);
      const wrong = await roots(p, ROOTS.map(([b, k, m]) => [b, k, bad.has(b) ? m + 4 : m]), { bpm, seed });
      checks.push(has("Nine wrong roots", "25 of 34, 28 needed", wrong.says, /^25 of 34 roots\. You need 28/));
      const marks = await page.locator("#chart .bar").evaluateAll((all) => all.map((b) => (b.classList.contains("lost") ? "x" : b.classList.contains("got") ? "o" : "?")).join(""));
      checks.push(same("The marks on the chart", ROOTS.reduce((s, [b]) => (s[b] = bad.has(b) ? "x" : "o", s), []).join(""), marks));
      checks.push(same("No report of a solo opens", false, await page.isVisible("#side")));
      checks.push(same("The Bass button while the player is the bass", "false", wrong.bassButton));
      checks.push(same("The Bass button after it", "true", await page.getAttribute('[data-on="bass"]', "aria-pressed")));
      await shot(page, "today-roots-wrong");

      // Stop after three bars: the rest of the chart has no marks.
      await sleep(900);
      const from0 = p.room.now;
      await start(page);
      const short = await p.hearCountIn(from0, { bpm, countIn: 1, hands: 1 });
      p.play(short, ROOTS.slice(0, 3).map(([bar, , midi]) => ({ beat: 4 + bar * 4, midi, kind: "down", long: 0.7 })), { seed });
      await p.until(short.at(4 + 13.5));
      await page.click("#start");
      checks.push(has("Stopped in bar 4", "3 of 34, before the end", await told(page), /^3 of 34 roots.*You stopped before the end/));
      checks.push(same("Bars with a mark", 4, await page.locator("#chart .bar:is(.got, .lost)").count()));

      const right = await roots(p, ROOTS, { bpm, seed: seed + 1 });
      checks.push(has("All roots", "33 or 34 of 34, done", right.says, /^3[34] of 34 roots\. This step is done/));
      await shot(page, "today-roots-right");
      const high = await roots(p, ROOTS.map(([b, k, m], i) => [b, k, m + (i % 2 ? 12 : 0)]), { bpm, seed: seed + 2 });
      checks.push(has("Every second root an octave higher", "33 or 34 of 34", high.says, /^3[34] of 34 roots/));

      // The bass of the band, by ear: the roots of the first eight bars, an octave under the guitar's. With Play they are there.
      const low = (x, at) => A1.reduce((s, m, b) => s + strength(x, RATE, at(b * 4) + 0.02 * RATE, 0.3, m - 12), 0);
      await sleep(900);
      const from = p.room.now;
      await page.click("#start");
      const clock = await p.hearCountIn(from, { bpm, countIn: 1, hands: 0 });
      await p.until(clock.at(4 + 33));
      const zero = Math.round(clock.at(4));
      const band = low(p.room.heard(zero), (b) => Math.round(clock.at(4 + b)) - zero);
      await page.click("#start");
      const alone = low(right.x, right.at);
      checks.push({ what: "The bass rests in the step and plays with Play", meant: "under a quarter of its strength", said: `${Math.round((alone / band) * 100)}%`, ok: alone < band / 4 });
      checks.push(same("Play with the microphone on opens no report during a step", false, await page.isVisible("#side")));
      return checks;
    },
  },
  todaysilent: {
    says: "Step 4 with speakers, and nobody plays: the band in the microphone must not pass for the player.",
    options: { guitar: "electric", speakers: true, path: "/songs.html#my-autumn-leaves/roots" },
    async run(p, { seed }) {
      const { page } = p;
      await p.tempo(160);
      const r = await roots(p, [], { bpm: 160, seed });
      const checks = [{ what: "Nobody plays", meant: "not passed", said: r.says, ok: !/done/.test(r.says) }];
      const again = await roots(p, ROOTS, { bpm: 160, seed });
      checks.push(has("Then the roots, over speakers", "done", again.says, /This step is done/));
      await page.getByRole("button", { name: "Back to Today" }).click();
      checks.push(has("On the path", "heard by the page", await page.locator("#today-steps li").nth(3).innerText(), /Heard by the page/));
      return checks;
    },
  },
};
