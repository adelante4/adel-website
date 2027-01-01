// What a person does on the Songs page: finds a song, reads its chart, moves the key, adds songs from iReal Pro, and calls the band.
import { sleep } from "./player.mjs";
import { RATE } from "./guitar.mjs";
import { bassNote } from "./ear.mjs";
import { only, hearBars } from "./scenes-band.mjs";

const NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const same = (what, meant, said) => ({ what, meant, said, ok: meant === said });
const none = (what, bad, good = "all right") => ({ what, meant: good, said: bad.length ? `${bad.length} wrong: ${bad.slice(0, 4).join("; ")}` : good, ok: !bad.length });
const bars = (page) => page.locator("#chart .bar").evaluateAll((all) => all.map((b) => [...b.querySelectorAll(".ch")].map((c) => c.textContent).join(" ")));
const titles = (page, where) => page.locator(`${where} b`).allInnerTexts();

/** Scrambles a chart the way iReal Pro does: in blocks of 50, the ends and a part of the middle change places. */
function scramble(s) {
  let out = "";
  while (s.length > 50) {
    const c = [...s.slice(0, 50)];
    s = s.slice(50);
    if (s.length >= 2) for (const i of [0, 1, 2, 3, 4, ...Array.from({ length: 14 }, (_, k) => k + 10)]) [c[i], c[49 - i]] = [c[49 - i], c[i]];
    out += c.join("");
  }
  return out + s;
}
const ireal = (songs) => `irealb://${encodeURIComponent([...songs.map(([title, key, style, music, tempo = 0]) => `${title}=Porter Cole==${style}=${key}=n=1r34LbKcu7${scramble(music)}==${tempo}=0`), "A list"].join("==="))}`;
const LIST = ireal([
  ["Small Steps, The", "E-", "Medium Swing", "*A[T44E-7/D |A7b9 |D^7 B-7 |E-9 A7sus ZY*B[C^7 C#o7 D-7 D#o7|E-7 |F#h7 B7#9 |E-6 Z", 168],
  ["Autumn Leaves", "G-", "Medium Swing", "[T44C-7 |F7 |Bb^7 |Eb^7 |Ah7 |D7b9 |G-6 |x Z"],
]);

/** Chords that stick out of their bar or lie on each other, and a page that is too wide. */
const squeezed = (page) =>
  page.evaluate(() => {
    const bad = [];
    for (const [i, bar] of [...document.querySelectorAll("#chart .bar")].entries()) {
      const b = bar.getBoundingClientRect();
      const all = [...bar.querySelectorAll(".ch")].map((c) => c.getBoundingClientRect());
      if (all.some((c) => c.left < b.left - 1 || c.right > b.right + 1)) bad.push(`bar ${i + 1} sticks out`);
      for (const [k, c] of all.entries()) if (all.slice(k + 1).some((d) => c.right > d.left + 1 && d.right > c.left + 1 && c.bottom > d.top + 2 && d.bottom > c.top + 2)) bad.push(`chords of bar ${i + 1} touch`);
    }
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push("the page is too wide");
    return bad.length ? [`${document.querySelector("#name").textContent}, ${innerWidth} px: ${bad.slice(0, 2).join(", ")}`] : [];
  });

export const songScenes = {
  songs: {
    says: "Finds a song, reads the chart, moves the key, adds songs from iReal Pro, opens every song on a computer and a phone, and calls the band.",
    options: { guitar: "made", path: "/songs.html" },
    async run(p, { site }) {
      const { page } = p;
      const checks = [];
      const url = `${site.url}/songs.html`;

      // From the page to the chart with the keyboard only.
      await page.keyboard.type("body");
      checks.push(same("Types without a click", "Body and Soul", (await titles(page, "#found")).join(", ")));
      await page.keyboard.press("Enter");
      await page.waitForSelector("#song:not([hidden])");
      // Any chart of Body and Soul in D flat: AABA, and the bridge goes to D.
      let b = await bars(page);
      checks.push(same("Body and Soul", "32 bars, E♭–7 B♭7alt, the bridge in DΔ7", `${b.length} bars, ${b[0]}, the bridge in ${b[16].split(" ")[0]}`));
      checks.push(same("Its parts", "A 1, A′ 9, B 17, A 25", (await page.locator("#chart .bar").evaluateAll((all) => all.flatMap((x, i) => (x.querySelector("i") ? [`${x.querySelector("i").textContent} ${i + 1}`] : [])))).join(", ")));
      const end = await page.evaluate(() => document.querySelector("#chart").getBoundingClientRect().bottom - innerHeight);
      checks.push({ what: "The whole chart on one screen of a computer", meant: "yes", said: end <= 0 ? "yes" : `${Math.round(end)} px below`, ok: end <= 0 });
      await page.click("#up");
      b = await bars(page);
      checks.push(same("A semitone up", "D: E–7 B7alt | E–7 A7 | DΔ7 G7", `${await page.innerText("#key")}: ${b.slice(0, 3).join(" | ")}`));
      await page.reload();
      await page.waitForSelector("#chart .bar");
      checks.push(same("The key after a reload", "D", await page.innerText("#key")));

      // The band plays this chart in this key: the bass has the root on the first beat.
      await page.click("#play");
      await page.waitForSelector("#start");
      await page.waitForLoadState("networkidle");
      await p.pick("countin", "countin", "1 bar");
      await only(p, { bass: true });
      await p.tempo(120);
      const { x, at } = await hearBars(p, { bpm: 120, bars: 4 });
      const roots = [0, 1, 2, 3].map((i) => NAMES[bassNote(x, RATE, at(i * 4), 0.3) % 12] ?? "nothing");
      checks.push(same("The bass on beat 1, bars 1 to 4", "E E D Gb", roots.join(" ")));
      await page.goBack();
      await page.waitForSelector("#chart .bar");
      await page.click("#key");
      checks.push(same("Back to the key of the chart", "D♭", await page.innerText("#key")));
      await page.click(".back a");
      checks.push(same("The song is under Recent", "Body and Soul", (await titles(page, "#lists h2:first-child + .list"))[0]));

      // Songs from iReal Pro, pasted.
      await page.click("#add-open");
      await page.fill("#add-text", "hello");
      await page.click("#add-go");
      checks.push(same("Text without a link", "There is no iReal Pro link in this text.", await page.innerText("#add-note")));
      await page.fill("#add-text", LIST);
      await page.click("#add-go");
      checks.push(same("A list of two songs, one known", "2 songs added.", await page.innerText("#add-note")));
      await page.fill("#search", "small steps");
      await page.click("#found a");
      b = await bars(page);
      checks.push(same("The chords as in iReal Pro", "E–7/D | A7♭9 | DΔ7 B–7 | E–9 A7sus | CΔ7 C♯°7 D–7 D♯°7 | E–7 | F♯ø7 B7♯9 | E–6", b.join(" | ")));
      const s = new URL(await page.locator("#play").evaluate((a) => a.href));
      await page.goto(s.href);
      await page.waitForSelector("#form .cell");
      checks.push(same("The tempo of the chart", "168", await page.inputValue("#bpm")));
      await page.goto(url);
      await page.fill("#search", "autumn");
      checks.push(same("The known song is there once", "Autumn Leaves", (await titles(page, "#found")).join(", ")));
      await page.click("#found a");
      b = await bars(page);
      checks.push(same("It has the added chart", "C–7 | F7 | B♭Δ7 | E♭Δ7 | Aø7 | D7♭9 | G–6 | G–6", b.join(" | ")));
      checks.push(same("It keeps its solos", 1, await page.locator("#under a").count()));

      // Every song, on a computer and on two phones.
      await page.goto(url);
      const all = await page.locator("#lists a").evaluateAll((list) => [...new Set(list.map((a) => a.hash))]);
      const tight = [];
      const empty = [];
      for (const [w, h] of [[1180, 900], [390, 664], [360, 640]]) {
        await page.setViewportSize({ width: w, height: h });
        for (const hash of all) {
          await page.evaluate((x) => (location.hash = x), hash);
          await page.waitForFunction((x) => location.hash === x && document.querySelectorAll("#chart .bar").length, hash);
          await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
          tight.push(...(await squeezed(page)));
          if ((await bars(page)).some((x) => !x || /undefined|null|NaN/.test(x))) empty.push(hash);
        }
      }
      checks.push(none(`${all.length} songs on 3 screens fit`, tight), none("Every bar has a chord", empty));
      await page.setViewportSize({ width: 390, height: 664 });
      await page.goto(`${url}#top-body-and-soul`);
      await page.waitForSelector("#chart .bar");
      const low = await page.evaluate(() => document.querySelector("#chart").getBoundingClientRect().bottom - innerHeight);
      checks.push({ what: "Body and Soul on one screen of a phone", meant: "yes", said: low <= 0 ? "yes" : `${Math.round(low)} px below`, ok: low <= 0 });
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/songs-phone.png` });

      // No connection.
      await page.evaluate(() => navigator.serviceWorker.ready);
      await sleep(500);
      site.unplug();
      try {
        await page.goto("about:blank");
        await page.goto(`${url}#my-autumn-leaves`);
        await page.waitForSelector("#chart .bar", { timeout: 5000 });
        checks.push(same("With no connection", "C–7", (await bars(page))[0]));
      } catch (err) {
        checks.push({ what: "With no connection", meant: "the chart", said: err.message.split("\n")[0], ok: false });
      }
      await site.plug();

      // A file this time, and then all of it away.
      await page.goto(url);
      await page.click("#add-open");
      await page.setInputFiles("#add-file", { name: "List.html", mimeType: "text/html", buffer: Buffer.from(`<html><body><h3><a href="${LIST}">A list</a></h3></body></html>`) });
      await page.waitForFunction(() => document.querySelector("#add-note").textContent);
      checks.push(same("The same list as a file", "0 songs added, 2 songs replaced.", await page.innerText("#add-note")));
      await page.click("#add-open");
      await page.click("#add-remove");
      await page.click("#add-remove");
      await page.fill("#search", "small steps");
      checks.push(same("Removed", 0, await page.locator("#found a").count()));
      return checks;
    },
  },
};
