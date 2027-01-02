// A phone in the hands of a test person: one page of the app that takes orders over HTTP, one at a time.
//
//   NODE_PATH=$(npm root -g) node tools/app/persona.mjs 9001 375x667 &      (the site on port 8765)
//   curl -s localhost:9001/look                       what is on the screen: words, buttons, and a picture in /tmp/persona-9001.png
//   curl -s "localhost:9001/tap?on=Get started"       taps a button, a link or a note by its words
//   curl -s "localhost:9001/type?in=Name&text=Blue"   fills a field
//   curl -s "localhost:9001/key?k=Tab"                a key of the keyboard
//   curl -s "localhost:9001/play?skill=0.8"           plays the step on the screen in time, as well as this person can
//   curl -s "localhost:9001/day?n=1"                  the next day
// `play` stands for hands and ears. It reads the words on the screen, misses some notes, and is a little late or early.
import http from "node:http";
import { createRequire } from "node:module";
import { tonesOf } from "../player/scenes-app.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const [port, size = "390x844", zoom = "1"] = process.argv.slice(2);
const [width, height] = size.split("x").map(Number);
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: Number(zoom), hasTouch: width < 900, acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(5000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.clock.install({ time: new Date() });
await page.clock.resume();
await page.goto(process.env.APP ?? "http://localhost:8765/app/index.html");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function look() {
  await sleep(350);
  await page.screenshot({ path: `/tmp/persona-${port}.png` });
  const words = await page.evaluate(() => {
    const top = document.querySelector("dialog[open]") ?? document.body;
    const seen = (e) => e.offsetParent !== null || e.closest("dialog[open]");
    const press = [...top.querySelectorAll("a, button, select, input, textarea")].filter(seen).filter((e) => !e.closest(".pad"));
    return { words: top.innerText.replace(/\n{2,}/g, "\n"), press: press.map((e) => `${e.disabled ? "(off) " : ""}${(e.getAttribute("aria-label") ?? e.innerText ?? "").replace(/\s+/g, " ").trim() || e.id}`), pad: top.querySelector(".pad button") ? "There is a keyboard or a neck to tap on." : "" };
  });
  return `${words.words}\n\n[can be pressed] ${words.press.join(" | ")}\n${words.pad}\n[picture] /tmp/persona-${port}.png${errors.length ? `\n[errors of the page] ${[...new Set(errors)].join("; ")}` : ""}`;
}
async function tap(on) {
  const top = (await page.locator("dialog[open]").count()) ? page.locator("dialog[open]").last() : page;
  for (const it of [top.getByRole("button", { name: on, exact: true }), top.getByRole("link", { name: on, exact: true }), top.getByRole("radio", { name: on }), top.getByRole("button", { name: on }), top.getByRole("link", { name: on }), top.getByText(on)])
    if (await it.count()) return await it.first().click(), look();
  return `There is nothing called "${on}" here.\n${await look()}`;
}
const note = (name) =>
  page.evaluate((n) => {
    const all = [...document.querySelectorAll(".pad button")].filter((b) => b.getAttribute("aria-label") === n);
    const b = all[all.length >> 1];
    if (!b) return false;
    b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true }));
    setTimeout(() => b.dispatchEvent(new PointerEvent("pointerup", { bubbles: true })), 220);
    return true;
  }, name);
const names = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];
const sharp = { "D♭": "C♯", "E♭": "D♯", "G♭": "F♯", "A♭": "G♯", "B♭": "A♯" };
const hit = async (pc) => (await note(names[pc])) || note(sharp[names[pc]]);
const pcOf = (name) => tonesOf(name).root;

/** Plays the step. `skill`: the chance that a note is right when the screen shows it. Without the name on the screen it is less. */
async function play(skill) {
  const kind = (await page.locator("main.step").getAttribute("class").catch(() => ""))?.match(/step-(\w+)/)?.[1];
  const miss = (pc) => (Math.random() < skill ? pc : (pc + (Math.random() < 0.5 ? 1 : 11)) % 12);
  const go = page.locator(".foot").getByRole("button", { name: /^(Start|Count me in|Listen and answer|Try again|Play again)$/ });
  if (!["find", "along", "rhythm", "echo", "solo"].includes(kind)) return `This step is not played. ${await look()}`;
  if (kind !== "find") {
    if (await go.count()) await go.click();
    await sleep(200);
    if (await page.locator("dialog[open]").count()) return `A question first. ${await look()}`;
  }
  const over = async () => (await page.locator(".verdict b").count()) > 0;
  const wrong = await page.evaluate(() => document.querySelector("main h1")?.innerText ?? document.querySelector(".ask-big")?.innerText);
  let last = "";
  let once = "";
  for (const end = Date.now() + 240000; Date.now() < end && !(await over()); ) {
    await sleep(25);
    if (kind === "find") {
      const [ask, chord] = await page.evaluate(() => [document.querySelector(".ask-big span")?.innerText ?? "", document.querySelector(".ask-big b")?.innerText ?? ""]);
      const say = await page.locator(".say").innerText();
      const t = tonesOf(chord);
      const which = /root/.test(ask) ? "root" : /3rd|4th/.test(ask) ? "third" : "seventh";
      await sleep(500 + 1200 * Math.random());
      await hit(/^[A-G][♭♯]?$/.test(say) ? pcOf(say) : miss(t[which]));
      await sleep(950);
    } else if (kind === "along" || kind === "solo") {
      const s = await page.evaluate(() => ({ want: document.querySelector(".now > b:not(.tones-of)")?.innerText ?? document.querySelector(".now .third")?.innerText ?? "", bar: [...document.querySelectorAll(".bar")].findIndex((b) => b.classList.contains("on")), chord: document.querySelector(".now .sym")?.innerText ?? "", title: document.querySelector("main h1")?.innerText ?? "" }));
      const key = `${s.bar}${s.chord}`;
      if (!s.want || key === last) continue;
      last = key;
      await sleep(Math.random() * 280);
      const t = tonesOf(s.chord);
      const pc = s.want === "?" ? (Math.random() < 0.7 ? t[/root/.test(s.title) ? "root" : /7th/.test(s.title) ? "seventh" : "third"] : t.fifth) : pcOf(s.want.split(" ")[0]);
      await hit(miss(pc));
      if (s.want.includes(" ")) await hit(miss(pcOf(s.want.split(" ")[1])));
      if (kind === "solo") for (const d of [t.fifth, t.seventh, t.root].slice(0, Math.floor(Math.random() * 4))) await sleep(250), await hit(miss(d));
    } else if (kind === "echo") {
      const phase = await page.locator(".phase").innerText();
      if (phase === once) continue;
      once = phase;
      if (phase !== "You") continue;
      for (const n of await page.locator(".line i span").allTextContents()) await hit(miss(pcOf(n))), await sleep(200 + 80 * Math.random());
    } else {
      const s = await page.evaluate(() => ({ phase: document.querySelector(".phase")?.innerText, at: [...document.querySelectorAll(".grid i")].findIndex((c) => c.classList.contains("on")), hit: document.querySelector(".grid .on.hit") !== null }));
      if (s.phase !== "You" || !s.hit) once = "";
      else if (once !== String(s.at)) {
        once = String(s.at);
        await sleep(Math.random() * 60);
        if (Math.random() < skill) await page.evaluate(() => document.querySelector(".tap-pad").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true })));
      }
    }
  }
  return `You played "${wrong.replace(/\n/g, " ")}".\n${await look()}`;
}

http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  const q = (k, or = "") => u.searchParams.get(k) ?? or;
  res.setHeader("content-type", "text/plain; charset=utf-8");
  try {
    const run = {
      look,
      tap: () => tap(q("on")),
      type: async () => ((await page.getByLabel(q("in")).fill(q("text"))), look()),
      choose: async () => ((await page.getByLabel(q("in")).selectOption({ label: q("text") })), look()),
      key: async () => {
        await page.keyboard.press(q("k", "Tab"));
        return `${await look()}\n[focus is on] ${await page.evaluate(() => `${document.activeElement.tagName} ${document.activeElement.getAttribute("aria-label") ?? document.activeElement.innerText?.slice(0, 60) ?? ""}`)}`;
      },
      note: async () => ((await note(q("n"))), look()),
      scroll: async () => ((await page.mouse.wheel(0, Number(q("y", "600")))), look()),
      wait: async () => ((await sleep(Number(q("s", "3")) * 1000)), look()),
      play: () => play(Number(q("skill", "0.8"))),
      day: async () => {
        await page.clock.setSystemTime(new Date((await page.evaluate(() => Date.now())) + 86400000 * Number(q("n", "1"))));
        await page.goto((process.env.APP ?? "http://localhost:8765/app/index.html") + "#learn");
        await page.reload();
        return look();
      },
      open: async () => ((await page.goto(new URL(q("page"), process.env.APP ?? "http://localhost:8765/app/index.html").href)), look()),
      off: async () => (setTimeout(() => process.exit(0), 100), "bye"),
    }[u.pathname.slice(1)];
    res.end(`${run ? await run() : "I do not know that."}\n`);
  } catch (err) {
    res.end(`That did not work: ${err.message.split("\n")[0]}\n${await look().catch(() => "")}\n`);
  }
}).listen(Number(port), "127.0.0.1");
