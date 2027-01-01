// What a person does on the Songs page: finds a song, reads its chart, moves the key, adds songs from iReal Pro, and calls the band.
import { sleep } from "./player.mjs";
import { RATE } from "./guitar.mjs";
import { bassNote, strikes, ringing } from "./ear.mjs";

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

/** Turns off some of the band. */
const quiet = async (page, parts) => {
  for (const k of ["chords", "bass", "drums"]) {
    const b = page.locator(`[data-on="${k}"]`);
    if (((await b.getAttribute("aria-pressed")) === "true") === parts.includes(k)) await b.click();
  }
};
const bpm = async (page, n) => {
  await page.fill("#bpm", String(n));
  await page.press("#bpm", "Enter");
};
/** Presses Play on a song, counts in, and keeps some bars. `during` happens while the band plays. */
async function hearSong(p, { bpm, beats = 4, bars, during = async () => {} }) {
  await sleep(300);
  const from = p.room.now;
  await p.page.click("#play");
  const clock = await p.hearCountIn(from, { bpm, beats, countIn: 1, hands: 0 });
  await during(clock);
  await p.until(clock.at((1 + bars) * beats) + 0.12 * RATE);
  await p.page.click("#play");
  const zero = Math.round(clock.at(beats)) - Math.round(0.1 * RATE);
  const x = p.room.heard(zero);
  await sleep(500);
  return { x, at: (b) => clock.at(beats + b) - zero };
}
/** The notes on the neck of a guitar in standard tuning, worked out from where the dots are drawn. */
const neckOf = (page, what = ".dot") =>
  page.evaluate((sel) => {
    const lines = [...document.querySelectorAll("#neck .fret, #neck .nut")].map((l) => l.getBBox().x).sort((a, b) => a - b);
    const strings = [...document.querySelectorAll("#neck .string")].map((l) => l.getBBox().y).sort((a, b) => a - b);
    const open = [64, 59, 55, 50, 45, 40];
    const all = [...document.querySelectorAll(`#neck ${sel}`)].map((c) => {
      const [x, y] = [c.cx.baseVal.value, c.cy.baseVal.value];
      return (open[strings.findIndex((s) => Math.abs(s - y) < 2)] + lines.filter((l) => l < x).length - 1) % 12;
    });
    return { notes: [...new Set(all)].sort((a, b) => a - b).join(" "), dots: all.length };
  }, what);

const openSong = async (page, url) => {
  await page.goto("about:blank");
  await page.goto(url);
  await page.waitForSelector("#chart .bar");
};
/** The chord that is marked on the chart. */
const litOf = (page) => page.locator("#chart .ch.on").evaluateAll((all) => all.map((c) => c.firstChild.textContent + (c.querySelector("sup")?.textContent ?? "")).join("+"));

export const songScenes = {
  along: {
    says: "Plays along with a song: the chord and the neck follow the band, and each chord gets a scale.",
    options: { guitar: "made", path: "/songs.html" },
    async run(p, { site }) {
      const { page } = p;
      const checks = [];
      const url = `${site.url}/songs.html`;
      const open = (hash) => openSong(page, `${url}${hash}`);
      const lit = () => litOf(page);
      // A list with full chords: four in bar 1, three in bar 2.
      await page.click("#add-open");
      await page.fill("#add-text", ireal([["Four Bars", "C", "Medium Swing", "[T44C^7 A7 D-7 G7 |E-7 A7 D-7 |G7 |C^7 Z", 120]]));
      await page.click("#add-go");
      await page.fill("#search", "four bars");
      await open(`${await page.locator("#found a").evaluate((a) => a.hash)}/play`);
      checks.push(same("The address opens the neck beside the chart", "On the neck, 4 bars", `${await page.innerText("#side-name")}, ${await page.locator("#chart .bar").count()} bars`));

      // From a chord book: the notes of CΔ7 are C E G B. Each is on every string once in twelve frets, and the open string again at 12.
      let n = await neckOf(page);
      checks.push(same("The arpeggio of CΔ7", "0 4 7 11", n.notes));
      await page.click('.ch[data-step="1"]');
      checks.push(same("A tap on A7", "1 4 7 9", (await neckOf(page)).notes));

      // Scales: A7 in C. Mixolydian A B C♯ D E F♯ G, altered A B♭ C D♭ E♭ F G.
      await page.click('[data-view="scale"]');
      await page.click("#choose >> text=/^Mixolydian$/");
      checks.push(same("A mixolydian", "1 2 4 6 7 9 11", (await neckOf(page)).notes));
      await page.uncheck("#everywhere");
      await page.click("#choose >> text=/^Altered$/");
      checks.push(same("A altered", "0 1 3 5 7 9 10", (await neckOf(page)).notes));
      await page.click('.ch[data-step="3"]');
      const g = await page.innerText("#what");
      await page.click('.ch[data-step="5"]');
      checks.push(same("Altered on both A7, and not on G7", "Altered, no", `${await page.innerText("#what")}, ${g === "Altered" ? "yes" : "no"}`));
      await page.click('.ch[data-step="3"]');
      await page.check("#everywhere");
      await page.click("#choose >> text=/^Whole tone$/");
      await page.click('.ch[data-step="1"]');
      checks.push(same("Whole tone on every 7 chord", "1 3 5 7 9 11", (await neckOf(page)).notes));
      await page.click("#up");
      await page.reload();
      await page.waitForSelector("#neck svg");
      await page.click('.ch[data-step="1"]');
      checks.push(same("After a reload, a semitone up", "B♭7 Whole tone 0 2 4 6 8 10", `${await page.innerText("#now")} ${await page.innerText("#what")} ${(await neckOf(page)).notes}`));
      await page.click("#key");
      await page.selectOption("#more", "guide");
      checks.push(same("Guide tones of A7", "1 7", (await neckOf(page)).notes));
      await page.selectOption("#more", "voicing");
      const shape = await neckOf(page);
      checks.push({ what: "A voicing of A7 a hand can play", meant: "4 notes, with C♯ and G", said: `${shape.dots} notes: ${shape.notes}`, ok: shape.dots === 4 && /\b1\b/.test(shape.notes) && /\b7\b/.test(shape.notes) });
      await page.selectOption("#more", "function");
      checks.push(same("The function of D–7 G7 CΔ7", "ii V I", (await page.locator("#chart .num").allInnerTexts()).slice(-3).join(" ")));
      await page.click('[data-view="arpeggio"]');

      // The chart follows the sound. Looked at in the middle of each chord.
      const seen = [];
      const ring = [];
      const all = await hearSong(p, {
        bpm: 120,
        bars: 4,
        during: async (clock) => {
          for (const beat of [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 7, 9, 11.2, 13]) {
            await p.until(clock.at(4 + beat));
            seen.push(await lit());
            ring.push((await neckOf(page, ".ring")).notes);
          }
        },
      });
      checks.push(same("The chord that is lit, while it sounds", "CΔ7 A7 D–7 G7 E–7 A7 D–7 G7 G7 CΔ7", seen.join(" ")));
      checks.push(same("The next chord shows before the bar line, not two bars early", "nothing in beat 2 of G7, CΔ7 in beat 4", `${ring[7] || "nothing"} in beat 2 of G7, ${ring[8] === "0 4 7 11" ? "CΔ7" : ring[8]} in beat 4`));
      const beats = strikes(all.x, RATE, Array.from({ length: 16 }, (_, b) => all.at(b)));
      checks.push({ what: "The band is on the beat of the count-in", meant: "a strike on 16 beats", said: `${beats.filter((v) => v > Math.max(...beats) * 0.05).length}`, ok: beats.filter((v) => v > Math.max(...beats) * 0.05).length >= 15 });

      return checks;
    },
  },
  songband: {
    says: "The band of a song by ear: a part again and again, each player alone, a tap that moves it, another style, and a phone where the chord and the neck stay in sight.",
    options: { guitar: "made", path: "/songs.html" },
    async run(p, { site }) {
      const { page } = p;
      const checks = [];
      const url = `${site.url}/songs.html`;
      const open = (hash) => openSong(page, `${url}${hash}`);
      const lit = () => litOf(page);
      await open("#top-body-and-soul/play");
      await bpm(page, 120);
      await page.selectOption("#part", { index: 3 });
      const roots = [];
      await quiet(page, ["chords", "drums"]);
      const turn = await hearSong(p, { bpm: 120, bars: 10 });
      for (const i of [0, 1, 2, 3, 8, 9]) roots.push(NAMES[bassNote(turn.x, RATE, turn.at(i * 4), 0.3) % 12]);
      checks.push(same("The bridge again and again: bass of bars 1 to 4, then 9 and 10", "D D Gb D D D", roots.join(" ")));
      await quiet(page, ["bass", "drums"]);
      const piano = await hearSong(p, { bpm: 120, bars: 4 });
      const r = ringing(piano.x, RATE, piano.at(12), 1.9);
      const top = r.map((v, k) => [v, k]).sort((a, b) => b[0] - a[0]).slice(0, 4).map(([, k]) => k);
      checks.push({ what: "Piano alone, bar 4 of the bridge (DΔ7)", meant: "F♯ and C♯ among the loudest", said: top.map((k) => NAMES[k]).join(" "), ok: top.includes(6) && top.includes(1) });
      await quiet(page, ["chords", "bass", "drums"]);
      const silent = await hearSong(p, { bpm: 120, bars: 2 });
      const loud = silent.x.slice(Math.round(silent.at(0.5))).reduce((a, v) => Math.max(a, Math.abs(v)), 0);
      checks.push({ what: "All three off", meant: "silence after the count-in", said: loud < 0.003 ? "silence" : `a level of ${loud.toFixed(3)}`, ok: loud < 0.003 });

      // A tap while the band plays moves it there at once. The space bar stops it.
      await quiet(page, ["chords", "drums"]);
      await page.selectOption("#part", "");
      await page.click("#play");
      await sleep(3500);
      const from = p.room.now;
      await page.click("#chart .bar:nth-child(20) .ch"); // the last bar of bridge line 1, DΔ7
      await sleep(900);
      const jump = `${NAMES[bassNote(p.room.heard(from), RATE, 0.35 * RATE, 0.3) % 12]}, ${await lit()}`;
      checks.push(same("A tap on bar 20 while it plays", "D, DΔ7", jump));
      await page.evaluate(() => document.activeElement.blur());
      await page.keyboard.press("Space");
      checks.push(same("The space bar stops it", "Play", await page.innerText("#play")));
      await sleep(600);
      const rest = p.room.now;
      await sleep(600);
      checks.push(same("It is quiet", true, p.room.heard(rest).every((v) => Math.abs(v) < 0.003)));

      // The band can be another one.
      await page.click('[data-open="band"]');
      await page.selectOption("#style", { label: "Bossa nova" }).catch(async () => page.selectOption("#style", { index: 1 }));
      const style = await page.locator("#style option:checked").innerText();
      const speed = await page.inputValue("#bpm");
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/along-band.png` });
      await page.reload();
      await page.waitForSelector("#chart .bar");
      checks.push(same("The band after a reload", `${style}, ${speed}`, `${await page.locator("#style option:checked").evaluate((o) => o.textContent)}, ${await page.inputValue("#bpm")}`));
      // Everything happens here: outside the menu, nothing leads to the metronome page.
      const away = async () => page.locator('a[href*="metronome"]').evaluateAll((all) => all.filter((a) => !a.closest("nav.menu")).map((a) => a.textContent));
      const links = await away();
      await page.click("#side-close").catch(() => {});
      checks.push(none("No link to the metronome page in a song", [...links, ...(await away())]));

      // One view: the neck and the band open beside the chart and close again, while the band plays.
      await page.setViewportSize({ width: 1180, height: 900 });
      await open("#top-body-and-soul");
      const wide = () => page.evaluate(() => Math.round(document.querySelector("#chart").getBoundingClientRect().width));
      const look = async () => `${(await page.isVisible("#side")) ? await page.innerText("#side-name") : "closed"}, ${await page.locator("#chart .bar").count()} bars, ${await page.innerText("#play")}`;
      const full = await wide();
      checks.push(same("A song opens with its chart alone", "closed, 32 bars, Play", await look()));
      await page.click("#chart .bar:nth-child(5) .ch");
      checks.push(same("A tap on E♭–7 in bar 5 opens the neck on it", "On the neck, 32 bars, Play, E♭–7", `${await look()}, ${await page.innerText("#now")}`));
      await page.click("#play");
      await sleep(1500);
      await page.click('[data-open="band"]');
      checks.push(same("Band takes the place of the neck, and the music goes on", "Band, 32 bars, Stop", await look()));
      await page.click("#side-close");
      checks.push(same("Closed again", `closed, 32 bars, Stop, ${full}`, `${await look()}, ${await wide()}`));
      await page.click('[data-open="hand"]');
      await page.keyboard.press("Escape");
      checks.push(same("Escape closes it too", "closed, 32 bars, Stop", await look()));
      await page.click("#play");

      // On a phone, the lit bar stays between the neck and the buttons, also at the end of the song.
      await page.setViewportSize({ width: 390, height: 664 });
      await open("#top-body-and-soul/play");
      await bpm(page, 200);
      await page.click("#chart .bar:nth-child(23) .ch");
      await page.click("#play");
      const hidden = [];
      for (let k = 0; k < 22; k++) {
        await sleep(600);
        const out = await page.evaluate(() => {
          const b = document.querySelector("#chart .on").parentNode.getBoundingClientRect();
          const [side, dock] = ["#side", "#dock"].map((s) => document.querySelector(s).getBoundingClientRect());
          return b.top < -1 || b.bottom > side.top + 1 || side.bottom > dock.top + 1;
        });
        if (out) hidden.push(await lit());
      }
      checks.push(none("The chord and the neck stay in sight on a phone", hidden));
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/along-phone.png` });
      await page.click("#play");
      await page.click(".back a").catch(() => {});
      return checks;
    },
  },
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
      await quiet(page, ["chords", "drums"]);
      await bpm(page, 120);
      const { x, at } = await hearSong(p, { bpm: 120, bars: 4 });
      const roots = [0, 1, 2, 3].map((i) => NAMES[bassNote(x, RATE, at(i * 4), 0.3) % 12] ?? "nothing");
      checks.push(same("The bass on beat 1, bars 1 to 4", "E E D Gb", roots.join(" ")));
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
          await page.evaluate((x) => (location.hash = `${x}/play`), hash);
          await page.waitForSelector("#hand:not([hidden])");
          await page.selectOption("#more", "function");
          tight.push(...(await squeezed(page)));
          if ((await bars(page)).some((x) => !x || /undefined|null|NaN/.test(x))) empty.push(hash);
        }
      }
      checks.push(none(`${all.length} songs on 3 screens fit`, tight), none("Every bar has a chord", empty));
      await page.setViewportSize({ width: 390, height: 664 });
      await page.goto(`${url}#top-body-and-soul`);
      await page.waitForSelector("#chart .bar");
      const low = await page.evaluate(() => document.querySelector("#chart").getBoundingClientRect().bottom - document.querySelector("#dock").getBoundingClientRect().top);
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
