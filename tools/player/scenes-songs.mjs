// What a person does on the Songs page: finds a song, reads its chart, moves the key, adds songs from iReal Pro, and calls the band.
import { sleep } from "./player.mjs";
import { RATE } from "./guitar.mjs";
import { level, bassNote, strikes, ringing, noteOf } from "./ear.mjs";
import { findTicks } from "./person.mjs";
import { zipFile } from "../../test/helpers/zip.mjs";
import { trioSolo, trioFiles } from "../../test/helpers/trio.mjs";

const NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const same = (what, meant, said) => ({ what, meant, said, ok: meant === said });
const none = (what, bad, good = "all right") => ({ what, meant: good, said: bad.length ? `${bad.length} wrong: ${bad.slice(0, 4).join("; ")}` : good, ok: !bad.length });
const bars = (page) => page.locator("#chart .bar").evaluateAll((all) => all.map((b) => [...b.querySelectorAll(".ch")].map((c) => c.textContent).join(" ")));
const titles = (page, where) => page.locator(`${where} b`).allInnerTexts();

/** A recording: an A for some seconds, as a WAV file. */
function tone(seconds) {
  const n = seconds * 44100;
  const b = Buffer.alloc(44 + n * 2);
  b.write("RIFF"); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(44100, 24); b.writeUInt32LE(88200, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(9000 * Math.sin((2 * Math.PI * 220 * i) / 44100)), 44 + i * 2);
  return b;
}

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

/** Letters that leave the box of their chord or lie on the letters of another one, and a page that is too wide. */
const squeezed = (page) =>
  page.evaluate(() => {
    const bad = [];
    const ink = (c) => {
      const r = document.createRange();
      r.selectNodeContents(c);
      const { left, right, top, bottom } = r.getBoundingClientRect();
      const air = parseFloat(getComputedStyle(c).fontSize) * 0.2; // a letter is lower than its line: no ink in this part
      return { left, right, top: top + air, bottom: bottom - air };
    };
    for (const [i, bar] of [...document.querySelectorAll("#chart .bar")].entries()) {
      const b = bar.getBoundingClientRect();
      const all = [...bar.querySelectorAll(".ch")].map(ink);
      if (all.some((c) => c.left < b.left - 1 || c.right > b.right + 1)) bad.push(`bar ${i + 1} sticks out`);
      for (const [k, c] of all.entries()) if (all.slice(k + 1).some((d) => c.right > d.left + 1 && d.right > c.left + 1 && c.bottom > d.top + 2 && d.bottom > c.top + 2)) bad.push(`chords of bar ${i + 1} touch`);
    }
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push("the page is too wide");
    return bad.length ? [`${document.querySelector("#name").textContent}, ${innerWidth} px: ${bad.slice(0, 2).join(", ")}`] : [];
  });

/** How much of its share of the bar the marked chord fills with its colour, looked at point by point. The share is the bar inside its lines, divided by its chords. */
const filled = (page) =>
  page.evaluate(() => {
    const on = document.querySelector("#chart .ch.on");
    const bar = on.closest(".bar");
    const all = [...bar.querySelectorAll(".ch")];
    const b = bar.getBoundingClientRect();
    const line = getComputedStyle(bar);
    const [x, y] = [b.left + parseFloat(line.borderLeftWidth), b.top + parseFloat(line.borderTopWidth)];
    const [w, h] = [b.right - parseFloat(line.borderRightWidth) - x, b.bottom - parseFloat(line.borderBottomWidth) - y];
    const k = all.indexOf(on);
    const cols = all.length > 1 ? 2 : 1;
    const rows = all.length > 2 ? 2 : 1;
    const last = all.length === 3 && k === 2;
    const [cw, rh] = [last ? w : w / cols, h / rows];
    const [left, top] = [x + (k % cols) * cw, y + Math.floor(k / cols) * rh];
    let n = 0;
    for (const u of [0.02, 0.25, 0.5, 0.75, 0.98]) for (const v of [0.04, 0.5, 0.96]) n += Boolean(document.elementsFromPoint(left + u * cw, top + v * rh).includes(on));
    const colour = getComputedStyle(on);
    return `${n} of 15 points, ${colour.backgroundColor === getComputedStyle(all[k ? 0 : 1] ?? document.body).backgroundColor ? "no" : "another"} colour`;
  });

/** Where an open panel lies under the buttons at the bottom, at the top of the page, a little down and at its end. */
async function clashes(page, url, panels, sizes) {
  const bad = [];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    for (const name of panels) {
      await openSong(page, `${url}#top-body-and-soul/${name}`);
      await page.waitForSelector("#side:not([hidden])");
      await sleep(250);
      for (const down of [0, 80, 99999]) {
        await page.evaluate((y) => scrollTo(0, y), down);
        await sleep(60);
        const over = await page.evaluate(() => Math.round(document.querySelector("#side").getBoundingClientRect().bottom - document.querySelector("#dock").getBoundingClientRect().top));
        if (over > 0) bad.push(`${name} at ${width} x ${height}, ${down} down: ${over} px under the buttons`);
      }
    }
  }
  return bad;
}

/** Opens a panel beside the chart, when it is not open. */
const pane = async (page, name) => {
  const b = page.locator(`[data-open="${name}"]`);
  if ((await b.getAttribute("aria-expanded")) !== "true") await b.click();
};
/** Turns off some of the band. */
const quiet = async (page, parts) => {
  for (const k of ["chords", "bass", "drums"]) {
    const b = page.locator(`[data-on="${k}"]`);
    if (((await b.getAttribute("aria-pressed")) === "true") === parts.includes(k)) await b.click();
  }
};
const bpm = async (page, n) => {
  await page.fill("#bpm-mini", String(n));
  await page.press("#bpm-mini", "Enter");
};
/** Presses Play on a song, counts in, and keeps some bars. `during` happens while the band plays. */
async function hearSong(p, { bpm, beats = 4, bars, during = async () => {} }) {
  await sleep(300);
  const from = p.room.now;
  await p.page.click("#start");
  const clock = await p.hearCountIn(from, { bpm, beats, countIn: 1, hands: 0 });
  await during(clock);
  await p.until(clock.at((1 + bars) * beats) + 0.12 * RATE);
  await p.page.click("#start");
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
const litOf = (page) => page.locator("#chart .ch.on").evaluateAll((all) => all.map((c) => c.querySelector(".nm") ?? c).map((c) => c.firstChild.textContent + (c.querySelector("sup")?.textContent ?? "")).join("+"));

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
      checks.push(same("The function of D–7 G7 CΔ7", "ii V I", (await page.locator("#chart .fnum").allInnerTexts()).slice(-3).join(" ")));
      await page.click('[data-view="arpeggio"]');

      // The whole box of the chord is marked: a bar with four chords, with three, and with one.
      for (const [step, what] of [[1, "A7, the second of four"], [6, "G7, the third of three"], [7, "G7, alone in its bar"]]) {
        await page.click(`.ch[data-step="${step}"]`);
        await page.mouse.move(5, 5);
        checks.push(same(`The box of a chord is marked from line to line: ${what}`, "15 of 15 points, another colour", await filled(page)));
      }

      await page.click('.ch[data-step="0"]');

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
      checks.push(same("The next chord shows before the bar line, not two bars early", "nothing in beat 2 of G7; C and E, the notes of CΔ7 that G7 does not have, in beat 4", `${ring[7] || "nothing"} in beat 2 of G7; ${ring[8] === "0 4" ? "C and E, the notes of CΔ7 that G7 does not have," : ring[8]} in beat 4`));
      const beats = strikes(all.x, RATE, Array.from({ length: 16 }, (_, b) => all.at(b)));
      checks.push({ what: "The band is on the beat of the count-in", meant: "a strike on 16 beats", said: `${beats.filter((v) => v > Math.max(...beats) * 0.05).length}`, ok: beats.filter((v) => v > Math.max(...beats) * 0.05).length >= 15 });

      return checks;
    },
  },
  neckplay: {
    says: "Watches the neck in every frame while the band plays: no rings over a scale, no note of the last chord that stays, and nothing that moves or fades.",
    options: { guitar: "made", path: "/songs.html" },
    async run(p, { site }) {
      const { page } = p;
      const checks = [];
      // Body and Soul has chords of two and of four beats, and lists of scales that take one to three rows.
      for (const [view, width, height] of [["scale", 1180, 900], ["scale", 700, 900], ["scale", 360, 640], ["arpeggio", 1180, 900]]) {
        const where = `${view}, ${width} px`;
        await page.setViewportSize({ width, height });
        await openSong(page, `${site.url}/songs.html#top-body-and-soul/play`);
        await page.click(`#pane-neck [data-view="${view}"]`);
        await bpm(page, 240);
        await sleep(500);
        await page.evaluate(() => {
          const all = (s) => [...document.querySelectorAll(s)];
          const spot = (c) => `${c.getAttribute("cx")} ${c.getAttribute("cy")}`;
          const text = (c) => c.firstChild.textContent + (c.querySelector("sup")?.textContent ?? "");
          window.seen = [];
          const look = () => {
            const dots = new Set(all("#neck .dot").map(spot));
            const rings = all("#neck .ring").map(spot);
            const box = (s) => document.querySelector(s).getBoundingClientRect();
            const lit = document.querySelector("#chart .ch.on");
            window.seen.push({
              lit: lit.dataset.step,
              chord: text(lit.querySelector(".nm") ?? lit),
              now: text(document.querySelector("#now")),
              rings: rings.length,
              over: rings.filter((r) => dots.has(r)).length,
              size: `${Math.round(box("#neck").top - box("#side").top)} ${Math.round(box("#neck").height)} ${Math.round(box("#side").height)}`,
              fades: document.getAnimations().filter((a) => a.effect.target.closest("#neck")).length,
            });
            window.looks = requestAnimationFrame(look);
          };
          look();
        });
        await page.click("#start");
        await sleep(9300); // the count-in and eight bars
        await page.click("#start");
        const seen = await page.evaluate(() => (cancelAnimationFrame(window.looks), window.seen));
        const turns = seen.filter((s, i) => i && s.lit !== seen[i - 1].lit);
        checks.push({ what: `Chords that went by (${where})`, meant: "12 or more", said: String(turns.length), ok: turns.length >= 12 });
        checks.push(none(`The neck shows the chord that is lit (${where})`, seen.filter((s) => s.now !== s.chord).map((s) => `${s.now} for ${s.chord}`)));
        checks.push(none(`No ring lies on a note of this chord (${where})`, seen.filter((s) => s.over).map((s) => `${s.over} on ${s.now}`)));
        checks.push(none(`A new chord starts without rings (${where})`, turns.filter((s) => s.rings).map((s) => s.now)));
        if (view === "scale") checks.push(none(`No rings on a scale (${where})`, seen.filter((s) => s.rings).map((s) => `${s.rings} on ${s.now}`)));
        else checks.push(same(`Rings show what the next chord adds (${where})`, true, seen.some((s) => s.rings)));
        checks.push(same(`The neck and its panel keep their place and size (${where})`, 1, new Set(seen.map((s) => s.size)).size));
        checks.push(none(`The string names and fret numbers do not fade (${where})`, seen.filter((s) => s.fades).map((s) => `${s.fades} on ${s.now}`)));
      }
      return checks;
    },
  },
  songbalance: {
    says: "How the swing band sits together: a full bass, a piano under it, light drums. And songs kept from before get its piano.",
    options: { guitar: "made", path: "/songs.html" },
    async run(p, { site }) {
      const { page } = p;
      const checks = [];
      const open = (hash) => openSong(page, `${site.url}/songs.html${hash}`);
      const piano = () => page.textContent("#cv-keys");
      const dB = (v) => 20 * Math.log10(v + 1e-9);
      await open("#top-autumn-leaves/band");
      checks.push(same("The piano of a song that is opened for the first time", "Grand piano", await piano()));
      await bpm(page, 160);
      const loud = {};
      for (const [part, off] of [["bass", ["chords", "drums"]], ["piano", ["bass", "drums"]], ["drums", ["chords", "bass"]], ["band", []]]) {
        await quiet(page, off);
        await sleep(1200);
        const { x, at } = await hearSong(p, { bpm: 160, bars: 4 });
        loud[part] = { level: dB(level(x, at(0), at(16) - at(0))), top: x.reduce((m, v) => Math.max(m, Math.abs(v)), 0) };
      }
      const say = (a, b) => `${(loud[a].level - loud[b].level).toFixed(1)} dB`;
      checks.push({ what: "Bass over piano", meant: "the bass leads, 1 to 9 dB", said: say("bass", "piano"), ok: loud.bass.level - loud.piano.level > 1 && loud.bass.level - loud.piano.level < 9 });
      checks.push({ what: "Piano over drums", meant: "the drums are light, 4 to 16 dB under", said: say("piano", "drums"), ok: loud.piano.level - loud.drums.level > 4 && loud.piano.level - loud.drums.level < 16 });
      const slider = (k, v) => page.locator(`#mix-${k}`).evaluate((e, value) => { e.value = value; e.dispatchEvent(new Event("input", { bubbles: true })); }, v);
      for (const k of ["chords", "bass", "groove"]) await slider(k, "1");
      const full = await hearSong(p, { bpm: 160, bars: 4 });
      const top = full.x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      checks.push({ what: "The band as it opens, and with every level at 100%", meant: "no clipping", said: `peaks ${loud.band.top.toFixed(2)} and ${top.toFixed(2)}`, ok: loud.band.top < 0.995 && top < 0.995 });

      // A song kept by the page as it was before: the upright, and no version in the store.
      await p.pick("keys", "keys-sound", "Upright");
      await sleep(600);
      const older = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("adelSongs")); delete s.version; localStorage.setItem("adelSongs", JSON.stringify(s)); return Object.values(s.songs).some((c) => c.setup); });
      await open("#top-autumn-leaves/band");
      checks.push(same("A song kept with the upright by the older page", "kept, Grand piano", `${older ? "kept" : "not kept"}, ${await piano()}`));
      await p.pick("keys", "keys-sound", "Upright");
      await sleep(600);
      await open("#top-autumn-leaves/band");
      checks.push(same("The upright, chosen now, after a reload", "Upright", await piano()));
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
      await pane(page, "practice");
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
      await pane(page, "practice");
      await page.selectOption("#part", "");
      await page.click("#start");
      await sleep(3500);
      const from = p.room.now;
      await page.click("#chart .bar:nth-child(20) .ch"); // the last bar of bridge line 1, DΔ7
      await sleep(900);
      const jump = `${NAMES[bassNote(p.room.heard(from), RATE, 0.35 * RATE, 0.3) % 12]}, ${await lit()}`;
      checks.push(same("A tap on bar 20 while it plays", "D, DΔ7", jump));
      await page.evaluate(() => document.activeElement.blur());
      await page.keyboard.press("Space");
      checks.push(same("The space bar stops it", "Play", await page.innerText("#start")));
      await sleep(600);
      const rest = p.room.now;
      await sleep(600);
      checks.push(same("It is quiet", true, p.room.heard(rest).every((v) => Math.abs(v) < 0.003)));

      // The band can be another one.
      await page.click('[data-open="band"]');
      await page.selectOption("#style", { label: "Bossa nova" }).catch(async () => page.selectOption("#style", { index: 1 }));
      const style = await page.locator("#style option:checked").innerText();
      const speed = await page.inputValue("#bpm-mini");
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/along-band.png` });
      await page.reload();
      await page.waitForSelector("#chart .bar");
      checks.push(same("The band after a reload", `${style}, ${speed}`, `${await page.locator("#style option:checked").evaluate((o) => o.textContent)}, ${await page.inputValue("#bpm-mini")}`));
      // Everything happens here: outside the menu, nothing leads to the metronome page.
      const away = async () => page.locator('a[href*="metronome"]').evaluateAll((all) => all.filter((a) => !a.closest("nav.menu")).map((a) => a.textContent));
      const links = await away();
      await page.click("#side-close").catch(() => {});
      checks.push(none("No link to the metronome page in a song", [...links, ...(await away())]));

      // One view: the neck and the band open beside the chart and close again, while the band plays.
      await page.setViewportSize({ width: 1180, height: 900 });
      await open("#top-body-and-soul");
      const wide = () => page.evaluate(() => Math.round(document.querySelector("#chart").getBoundingClientRect().width));
      const look = async () => `${(await page.isVisible("#side")) ? await page.innerText("#side-name") : "closed"}, ${await page.locator("#chart .bar").count()} bars, ${await page.innerText("#start")}`;
      const full = await wide();
      checks.push(same("A song opens with its chart alone", "closed, 32 bars, Play", await look()));
      await page.click("#chart .bar:nth-child(5) .ch");
      checks.push(same("A tap on E♭–7 in bar 5 opens the neck on it", "On the neck, 32 bars, Play, E♭–7", `${await look()}, ${await page.innerText("#now")}`));
      await page.click("#start");
      await sleep(1500);
      await page.click('[data-open="band"]');
      checks.push(same("Band takes the place of the neck, and the music goes on", "Band, 32 bars, Stop", await look()));
      await page.click("#side-close");
      checks.push(same("Closed again", `closed, 32 bars, Stop, ${full}`, `${await look()}, ${await wide()}`));
      await page.click('[data-open="neck"]');
      await page.keyboard.press("Escape");
      checks.push(same("Escape closes it too", "closed, 32 bars, Stop", await look()));
      await page.click("#start");

      // On a phone, the lit bar stays between the neck and the buttons, also at the end of the song.
      await page.setViewportSize({ width: 390, height: 664 });
      await open("#top-body-and-soul/play");
      await bpm(page, 200);
      await page.click("#chart .bar:nth-child(23) .ch");
      await page.click("#start");
      const hidden = [];
      const blind = [];
      for (let k = 0; k < 22; k++) {
        await sleep(600);
        const out = await page.evaluate(() => {
          const b = document.querySelector("#chart .on").parentNode.getBoundingClientRect();
          const [side, dock] = ["#side", "#dock"].map((s) => document.querySelector(s).getBoundingClientRect());
          return b.top < -1 || b.bottom > side.top + 1 || side.bottom > dock.top + 1;
        });
        if (out) hidden.push(await lit());
        const late = await page.evaluate(() => {
          const next = document.querySelector("#chart .on").parentNode.nextElementSibling;
          return next && next.getBoundingClientRect().bottom > document.querySelector("#side").getBoundingClientRect().top + 1;
        });
        if (late) blind.push(await lit());
      }
      checks.push(none("The bar after it is in sight too", blind));
      checks.push(none("The chord and the neck stay in sight on a phone", hidden));
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/along-phone.png` });
      await page.click("#start");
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
      checks.push(same("Its parts", "A 1, A′ 9, B 17, A 25", (await page.locator("#chart .bar").evaluateAll((all) => all.flatMap((x, i) => (x.querySelector(".sec") ? [`${x.querySelector(".sec").textContent} ${i + 1}`] : [])))).join(", ")));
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
      checks.push(same("The tempo of the chart", "168", await page.inputValue("#bpm-mini")));
      await page.goto(url);
      await page.fill("#search", "autumn");
      checks.push(same("The known song is there once", "Autumn Leaves", (await titles(page, "#found")).join(", ")));
      await page.click("#found a");
      b = await bars(page);
      checks.push(same("It has the added chart", "C–7 | F7 | B♭Δ7 | E♭Δ7 | Aø7 | D7♭9 | G–6 | G–6", b.join(" | ")));
      checks.push(same("It keeps its solos", true, Number(await page.locator('[data-open="solos"] sup').innerText()) > 0));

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
          await page.waitForSelector("#pane-neck:not([hidden])");
          await page.selectOption("#more", "function");
          tight.push(...(await squeezed(page)));
          if (w === 390) {
            await page.click('[data-view="scale"]');
            tight.push(...(await squeezed(page)));
            await page.selectOption("#more", "function");
          }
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
  songpanels: {
    says: "Everything that the old pages did, inside one song: practice tools, a changed chart, a saved progression, the click, old links, and the solos with the transcribe page in the panel.",
    options: { guitar: "made", path: "/songs.html" },
    async run(p, { site }) {
      const { page } = p;
      const checks = [];
      const url = `${site.url}/songs.html`;
      const open = (hash) => openSong(page, `${url}${hash}`);
      const value = (chip) => page.locator(`[data-chip="${chip}"] .cv`).evaluate((e) => e.textContent);

      // No panel lies under the buttons, in windows of a laptop, a large screen, a tablet and a phone.
      const before = page.viewportSize();
      const panels = ["neck", "band", "practice", "check", "licks", "solos", "more"];
      checks.push(none("Every panel ends above the buttons, in 6 windows", await clashes(page, url, panels, [[1440, 900], [1280, 640], [1000, 560], [1920, 1080], [820, 1100], [390, 664]])));
      await page.setViewportSize(before);

      // The gap trainer in one song: two bars with the band, two without. The other song does not have it.
      await open("#top-body-and-soul/practice");
      await bpm(page, 120);
      await page.click('[data-chip="gap"]');
      await page.selectOption("#gap-audible", { label: "2" });
      await page.selectOption("#gap-silent", { label: "2" });
      if ((await page.getAttribute("#gap-toggle", "aria-pressed")) !== "true") await page.click("#gap-toggle");
      await quiet(page, ["bass", "drums"]);
      await pane(page, "band");
      await page.fill("#mix-click", "0.7");
      const gap = await hearSong(p, { bpm: 120, bars: 8 });
      const loud = strikes(gap.x, RATE, Array.from({ length: 32 }, (_, b) => gap.at(b)));
      const on = (bar) => [0, 1, 2, 3].filter((b) => loud[bar * 4 + b] > Math.max(...loud) * 0.1).length;
      checks.push(same("The click in bars 1 to 8", "4 4 0 0 4 4 0 0", [0, 1, 2, 3, 4, 5, 6, 7].map(on).join(" ")));
      await open("#my-autumn-leaves/practice");
      checks.push(same("Another song has its own setup", "off", await value("gap")));
      await open("#top-body-and-soul/practice");
      checks.push({ what: "The first song still has the gap trainer", meant: "2 on, 2 off", said: await value("gap"), ok: /2.*2/.test(await value("gap")) });

      // Changes the chart: bar 1 becomes C7, and the change stays with the song and goes away again.
      await pane(page, "more");
      await page.click("#more-edit summary");
      const first = (await bars(page))[0];
      await page.click("#chart .bar:nth-child(3) .ch");
      await page.selectOption("#chord-root", "C");
      await page.selectOption("#chord-quality", "7");
      await sleep(300);
      await page.reload();
      await page.waitForSelector("#chart .bar");
      checks.push(same("Bar 3 after a change and a reload", `${first} and C7`, `${(await bars(page))[0]} and ${(await bars(page))[2].split(" ")[0]}`));
      await page.click("#more-edit summary");
      await page.click("#chart-back");
      checks.push(same("Back to the first chart", "D♭Δ7 G♭7", (await bars(page))[2]));

      // Writes a progression and saves it: it is a song in the list then.
      await open("#new");
      await page.fill("#write-text", "Fm7 | Bb7 | Ebmaj7 | %");
      await page.click("#write-apply");
      await page.fill("#save-name", "Two five in E flat");
      await page.click("#save-go");
      await sleep(400);
      checks.push(same("A saved progression is a song", "Two five in E flat: F–7 | B♭7 | E♭Δ7 | E♭Δ7", `${await page.innerText("#name")}: ${(await bars(page)).join(" | ")}`));
      await page.click(".back a");
      checks.push(same("It is in the list", 1, await page.locator('#lists h2:text-is("My progressions") + .list a:has-text("Two five in E flat")').count()));

      // Share: the link opens the same chart in this view.
      await open("#my-autumn-leaves/more");
      await page.click("#share-copy");
      const link = await page.inputValue("#share-url");
      checks.push(same("The link stays on this page", "songs.html", new URL(link).pathname.split("/").pop()));
      const chart = (await bars(page)).join(" | ");
      await open(new URL(link).hash);
      checks.push(same("The shared chart", chart, (await bars(page)).join(" | ")));
      await open("?tune=top-body-and-soul");
      checks.push(same("An old link to a tune", "Body and Soul", await page.innerText("#name")));

      // The click alone.
      await page.goto("about:blank");
      await page.goto(url);
      checks.push(same("The menu", "Jam Notes About", (await page.locator(".menu a").allInnerTexts()).join(" ")));
      const way = page.getByRole("link", { name: "Metronome", exact: true });
      const phone = { width: 390, height: 664 }, was = page.viewportSize();
      await page.setViewportSize(phone);
      const spot = await way.boundingBox();
      checks.push(same("The way to the metronome is on the first screen of a phone", true, spot.y > 0 && spot.y + spot.height < phone.height));
      await page.setViewportSize(was);
      const rec = page.getByRole("link", { name: "Open a recording", exact: true });
      await page.setViewportSize(phone);
      const recAt = await rec.boundingBox();
      checks.push(same("The way to a recording is on the first screen of a phone", true, recAt.y > 0 && recAt.y + recAt.height < phone.height));
      await page.setViewportSize(was);
      await way.click();
      await page.fill("#bpm", "150");
      await page.press("#bpm", "Enter");
      await sleep(300);
      const from = p.room.now;
      await page.click("#start");
      await p.until(from + 6 * RATE);
      await page.click("#start");
      const ticks = findTicks(p.room.heard(from), RATE, { gap: 0.1 });
      const gaps = ticks.slice(1).map((t, i) => (t - ticks[i]) / RATE);
      checks.push({ what: "The click at 150", meant: "a tick every 400 ms", said: `${ticks.length} ticks, ${Math.round(Math.min(...gaps) * 1000)} to ${Math.round(Math.max(...gaps) * 1000)} ms apart`, ok: ticks.length > 10 && gaps.every((g) => Math.abs(g - 0.4) < 0.003) });
      checks.push(same("The menu says where this is", "Jam", await page.innerText('.menu [aria-current="page"]')));

      // The solos: the file is asked for once, then it opens with its notes, and it is still there the next day.
      await sleep(500);
      await open("#top-body-and-soul/solos");
      const rows = await page.locator("#solo-rows li.solo").count();
      checks.push({ what: "Written solos on Body and Soul", meant: "some", said: String(rows), ok: rows > 0 });
      await page.locator('#solo-rows button:has-text("Learn it here")').first().click();
      const inside = page.frameLocator("#solo-work iframe");
      await inside.locator("#need").waitFor();
      const midi = (await inside.locator("#needMidi").getAttribute("href")).split("/").pop();
      const solo = trioSolo({ bars: 16 }).midi;
      await inside.locator("#needZip").setInputFiles({ name: "weimar.zip", mimeType: "application/zip", buffer: zipFile({ [midi]: solo }) });
      await inside.locator("#linkEdit").click();
      checks.push(same("The solo opens in the panel, next to the chart", "32 bars, a place for the link", `${await page.locator("#chart .bar").count()} bars, ${(await inside.locator("#original").isVisible()) ? "a place for the link" : "no place"}`));
      await inside.locator("#original").fill("not a link");
      await inside.locator("#linkGo").click();
      checks.push(same("A wrong link", "That is not a YouTube link.", await inside.locator("#status").innerText()));
      await inside.locator("#original").fill("https://www.youtube.com/watch?v=aqz-KE-bpKQ");
      await inside.locator("#linkGo").click();
      await inside.locator("#asRecord").waitFor();
      await sleep(800);
      await page.reload();
      await page.locator("#solo-kept .kept").first().click();
      await inside.locator("#asRecord").waitFor();
      checks.push(same("The next day", "Guitar, Original", (await inside.locator("#which button").allInnerTexts()).join(", ")));
      const notThere = ["nav.menu", "header.chip", ".name-tab", ".dock"];
      const extra = [];
      for (const s of notThere) if (await inside.locator(s).first().isVisible().catch(() => false)) extra.push(s);
      checks.push(none("No second menu and no second row of buttons in the panel", extra));
      const away = await page.locator('a[href*="metronome.html"], a[href="transcribe.html"], a[href^="solos.html"]').evaluateAll((all) => all.filter((a) => !a.closest("nav.menu, #finder")).map((a) => a.textContent));
      checks.push(none("No link from a song to an old page", away));

      // Everything in one file, opened on another device.
      await page.goto("about:blank");
      await page.goto(url);
      const days = JSON.stringify([{ day: "2027-01-01", minutes: 10, drills: [] }]);
      await page.evaluate((d) => localStorage.setItem("adelChopsSessions", d), days);
      await page.click("#carry summary");
      const [down] = await Promise.all([page.waitForEvent("download"), page.click("#carry-save")]);
      const file = await down.path();
      const other = await (await page.context().browser().newContext()).newPage();
      await other.goto(url);
      await other.click("#carry summary");
      await other.setInputFiles("#carry-open", file);
      await other.click("#carry-go");
      await other.waitForSelector('#lists a:has-text("Two five in E flat")');
      await other.goto(`${url}#top-body-and-soul/practice`);
      const g = await other.locator('[data-chip="gap"] .cv').evaluate((e) => e.textContent);
      checks.push({ what: "The gap trainer on the other device", meant: "2 on, 2 off", said: g, ok: /2.*2/.test(g) });
      checks.push(same("The days of Chops on the other device", days, await other.evaluate(() => localStorage.getItem("adelChopsSessions"))));
      await other.context().close();
      return checks;
    },
  },
  recording: {
    says: "A recording that belongs to no song: from the home page to Jam, opens a file there at full width, hears it at half speed, loops a phrase, goes back to the songs, and finds it again the next day, also through the old address.",
    options: { guitar: "made", path: "/index.html" },
    async run(p, { site }) {
      const { page } = p;
      const checks = [];
      checks.push(same("The circles on the home page", "Jam, Notes, About me", (await page.locator(".stone strong").allInnerTexts()).join(", ")));
      const loose = page.locator(".stone").first();
      await loose.click({ force: true }); // the circle floats
      await page.waitForSelector("#search");
      await page.getByRole("link", { name: "Open a recording", exact: true }).click();
      await page.waitForFunction(() => document.querySelector("#title")?.textContent.includes("ii-V-I"));
      checks.push(same("Where the button leads", "Recordings, in Jam", `${await p.text("h1")}, in ${await p.text('.menu [aria-current]')}`));

      // An A3 of 220 Hz for 4 seconds. At half speed it is as high and lasts 8 seconds.
      const picked = page.waitForEvent("filechooser");
      await page.locator(".src .filebtn").first().click();
      await (await picked).setFiles({ name: "A lick from a video.wav", mimeType: "audio/wav", buffer: tone(4) });
      await page.waitForFunction(() => document.querySelector("#title").textContent.includes("A lick"));
      const wide = await page.evaluate(() => document.querySelector("#wave").getBoundingClientRect().width / document.documentElement.clientWidth);
      checks.push({ what: "The waveform has the width of the page", meant: "at least 80%", said: `${Math.round(wide * 100)}%`, ok: wide >= 0.8 });
      if ((await page.getAttribute("#loop", "aria-pressed")) === "true") await page.click("#loop");
      await page.locator('[data-rate="0.5"]').click();
      const from = p.room.now;
      await page.click("#play");
      await sleep(9500);
      const x = p.room.heard(from);
      const loud = [];
      for (let i = 0; i + 441 < x.length; i += 441) if (x.subarray(i, i + 441).some((v) => Math.abs(v) > 0.02)) loud.push(i);
      const lasts = (loud.at(-1) - loud[0]) / RATE;
      checks.push({ what: "Half speed lasts", meant: "8 s", said: `${lasts.toFixed(2)} s`, ok: Math.abs(lasts - 8) < 0.3 });
      const mid = x.subarray(loud[0] + 2 * RATE, loud[0] + 4 * RATE);
      let up = 0;
      for (let i = 1; i < mid.length; i++) if (mid[i - 1] < 0 && mid[i] >= 0) up++;
      checks.push({ what: "Half speed, the pitch", meant: "220 Hz", said: `${up / 2} Hz`, ok: Math.abs(up / 2 - 220) < 2 });

      await page.locator("#wave").scrollIntoViewIfNeeded();
      const w = await page.locator("#wave").boundingBox();
      await page.mouse.move(w.x + w.width * 0.25, w.y + w.height / 2);
      await page.mouse.down();
      await page.mouse.move(w.x + w.width * 0.5, w.y + w.height / 2, { steps: 6 });
      await page.mouse.up();
      await page.click("#saveLoop");
      await sleep(800);
      await page.locator(".tr .back a").click();
      await page.waitForSelector("#search");
      checks.push(same("The way back", "the songs", (await page.locator("#finder").isVisible()) ? "the songs" : "something else"));

      // The next day.
      await page.goto("about:blank");
      await page.goto(`${site.url}/transcribe.html`);
      const again = page.locator("#recent .sess button").first();
      await again.waitFor();
      checks.push(same("The old address has it in the list", true, /^A lick from a video\.wav.*1 loop$/.test(await again.innerText())));
      await again.click();
      await page.waitForFunction(() => document.querySelector("#title").textContent.includes("A lick"));
      const [a, b] = (await page.locator("#loops .go-loop").innerText()).match(/\d:\d\d\.\d\d/g).map((t) => Number(t.slice(2)));
      checks.push({ what: "Its saved loop", meant: "1 to 2 s", said: `${a} to ${b} s`, ok: Math.abs(a - 1) < 0.05 && Math.abs(b - 2) < 0.05 });
      return checks;
    },
  },
  songsolo: {
    says: "A solo beside its chart: one Play for both. The chart, the key and the band's buttons follow the solo, a tap on the chart moves it, and the song's band comes back after it.",
    options: { guitar: "made", path: "/songs.html" },
    async run(p, { site }) {
      const { page } = p;
      const checks = [];
      const inside = page.frameLocator("#solo-work iframe");
      // The changes of Autumn Leaves from any fake book, a tone up: the roots of a solo in A minor.
      const A = ["D", "G", "C", "F", "B", "E", "A", "A"];
      const ROOTS = [...A, ...A, "B", "E", "A", "A", "D", "G", "C", "F", "B", "E", "A", "A", "B", "E", "A", "A"];
      const BAR = 2; // seconds: four beats of half a second
      /** Every Play or Pause that a person sees, on the page and in the panel. */
      const plays = async () => {
        const all = [...(await page.locator("button:visible").allInnerTexts()), ...((await page.locator("#solo-work iframe").isVisible()) ? await inside.locator("button:visible").allInnerTexts() : [])];
        return all.filter((t) => /^(Play|Pause|Stop|Start)$/.test(t.trim())).length;
      };
      await openSong(page, `${site.url}/songs.html#my-autumn-leaves/solos`);
      const songKey = await page.innerText("#key");
      const chart = (await bars(page)).join(" | ");
      checks.push(same("Play buttons beside the list of solos", 1, await plays()));
      // The band plays; opening a solo stops it.
      await page.click("#start");
      await sleep(3000);
      await page.click("#solo-shelf");
      checks.push(same("The band makes room for the solo", "Play", await page.innerText("#start")));
      const solo = trioSolo({ bars: 40, up: 2 });
      await inside.locator("#h-col").waitFor();
      await inside.locator("#colZip").setInputFiles({ name: "trio.zip", mimeType: "application/zip", buffer: zipFile(trioFiles("one", "Autumn Leaves", "Nobody Known", "1999", solo)) });
      await inside.locator(".solo-row").first().click();
      await page.locator("#solo-play").waitFor();
      await inside.locator("#handsWait:empty").waitFor({ state: "attached", timeout: 30000 });
      await page.waitForFunction(() => !document.querySelector("#solo-work iframe").contentDocument.querySelector("#bandWait").textContent, null, { timeout: 30000 });
      checks.push(same("Play buttons beside a solo", 1, await plays()));
      checks.push(same("The key of the record", "G minor to A minor", `${songKey === "Gm" ? "G minor" : songKey} to ${(await page.innerText("#key")) === "Am" ? "A minor" : await page.innerText("#key")}`));

      // Only the bass: the root on beat 1 is the chord that is lit then.
      for (const k of ["solo", "chords", "groove"]) await page.click(`[data-solo-on="${k}"]`);
      await sleep(200);
      checks.push(same("The parts that are on", "Bass", (await page.locator('#solo-parts [aria-pressed="true"]').allInnerTexts()).join(" ")));
      /** Plays and keeps what is heard, with each bar that lights up and when. */
      const watch = async (seconds) => {
        const from = p.room.now;
        const seen = [];
        await page.click("#solo-play");
        while (p.room.now < from + seconds * RATE) {
          const i = await page.evaluate(() => [...document.querySelectorAll("#chart .bar")].findIndex((b) => b.querySelector(".ch.on")));
          if (i !== seen.at(-1)?.bar) seen.push({ bar: i, at: p.room.now - from });
          await sleep(15);
        }
        const x = p.room.heard(from);
        await page.click("#solo-play");
        await sleep(300);
        return { x, seen: seen.filter((s) => s.bar >= 0) };
      };
      const follows = async (what, up, first, pace = 1, seconds = 13) => {
        const { x, seen } = await watch(seconds);
        // The bars that light up in full. The bass note is heard from a little after the light to half a beat later.
        const full = seen.slice(1, -1);
        const heard = full.map((s) => bassNote(x, RATE, s.at + 0.1 * RATE, 0.3) % 12);
        const want = full.map((s) => (noteOf(ROOTS[s.bar]) + up) % 12);
        checks.push({ what: `${what}: the bass under the bar that is lit`, meant: want.map((n) => NAMES[n]).join(" "), said: heard.map((n) => NAMES[n]).join(" "), ok: full.length >= 3 && heard.every((n, i) => n === want[i]) });
        checks.push({ what: `${what}: the bars in order`, meant: `from bar ${first + 1}`, said: seen.map((s) => s.bar + 1).join(" "), ok: seen[0].bar === first && seen.slice(1).every((s, i) => s.bar === seen[i].bar + 1) });
        const long = full.slice(1).map((s, i) => (s.at - full[i].at) / RATE);
        checks.push({ what: `${what}: how long a bar is lit`, meant: `${(BAR / pace).toFixed(2)} s, within 150 ms`, said: long.map((v) => v.toFixed(2)).join(" "), ok: long.every((v) => Math.abs(v - BAR / pace) < 0.15) });
      };
      await follows("As it opens", 0, 0);

      // A tap on bar 17, slower, and a tone higher with the buttons of the song.
      await page.click("#chart .bar:nth-child(17) .ch");
      await page.fill("#solo-rate", "80");
      await page.press("#solo-rate", "Enter");
      await page.click("#up");
      await page.click("#up");
      await sleep(1200);
      checks.push(same("Bar 17, a tone higher", "C♯ø7 at 80%", `${(await bars(page))[16]} at ${await page.inputValue("#solo-rate")}`));
      await follows("From bar 17, 80%, a tone higher", 2, 16, 0.8);
      await page.click("#key");
      await page.fill("#solo-rate", "100");
      await page.press("#solo-rate", "Enter");
      await sleep(800);
      checks.push(same("A tap on the key goes back to the record", "Am", await page.innerText("#key")));

      // The tab says the notes of the solo in the key that sounds.
      await page.click("#chart .bar:nth-child(1) .ch");
      const tab = async () => (await inside.locator("#soloNow").innerText()).split(":")[0];
      await page.keyboard.press("ArrowRight");
      await sleep(300);
      const low = await tab();
      await page.click("#up");
      await sleep(600);
      checks.push(same("The tab, a semitone up", NAMES[(noteOf(low) + 1) % 12], NAMES[noteOf(await tab())]));
      await page.click("#key");
      await sleep(600);

      // The form over the chart goes with the solo: a press on the section of bar 17 plays from there.
      const chip = page.locator('#form-strip button[aria-label*="bars 17 to"]');
      await chip.click();
      const there = (await watch(5)).seen;
      checks.push(same("The form goes to bar 17 of the solo", "17 18, marked", `${there.slice(0, 2).map((s) => s.bar + 1).join(" ")}, ${(await chip.getAttribute("aria-pressed")) === "true" ? "marked" : "not marked"}`));

      // A part of the song as a loop: bars 9 to 16, round and round.
      const second = page.locator("#chart .sec").nth(1);
      await second.click();
      const { seen } = await watch(20);
      checks.push(same("The second part, round and round", "9 10 11 12 13 14 15 16 9", seen.slice(0, 9).map((s) => s.bar + 1).join(" ")));
      checks.push(same("The panel names the loop", "bars 9–16", (await inside.locator("#onPhrase").innerText()).split(", ").pop()));
      await second.click();
      checks.push(same("The loop is off", "The whole solo, false", `${await inside.locator("#onPhrase").innerText()}, ${await inside.locator("#loop").getAttribute("aria-pressed")}`));
      // Two parts kept as loops: the arrow in the panel goes from one to the other. Then the space bar plays the solo and not the band.
      for (const k of [1, 2]) {
        await page.locator("#chart .sec").nth(k).click();
        await inside.locator("#saveLoop").click();
      }
      await inside.locator("#prevLoop").click();
      const one = await inside.locator("#onPhrase").innerText();
      await inside.locator("#nextLoop").click();
      checks.push(same("The arrows go from loop to loop", "bars 9–16, bars 17–24", `${one.split(", ").pop()}, ${(await inside.locator("#onPhrase").innerText()).split(", ").pop()}`));
      await page.click("#name");
      await page.keyboard.press(" ");
      await sleep(600);
      checks.push(same("The space bar", "Pause, 1 button", `${await page.innerText("#solo-play")}, ${await plays()} button`));

      // No overlap, one Play and the lit bar in sight, in windows of a laptop, a tablet and a phone.
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/song-solo.png` });
      const bad = [];
      const was = page.viewportSize();
      for (const [width, height] of [[1440, 900], [1280, 640], [1000, 560], [820, 1100], [390, 800], [375, 620], [360, 640]]) {
        await page.setViewportSize({ width, height });
        await sleep(500);
        const box = async (l) => l.boundingBox();
        const [side, dock, lit, strip] = [await box(page.locator("#side")), await box(page.locator("#dock")), await box(page.locator("#chart .ch.on").first()), await box(inside.locator("#tab"))];
        const at = `${width} x ${height}`;
        if (side.y + side.height > dock.y + 1) bad.push(`${at}: the panel is under the buttons`);
        if (await plays() !== 1) bad.push(`${at}: ${await plays()} Play buttons`);
        if (!lit || lit.y < 0 || lit.y + lit.height > (width < 1000 ? side.y : dock.y) + 1) bad.push(`${at}: the lit bar is out of sight`);
        if (strip.y + 190 > dock.y) bad.push(`${at}: the tab is cut off`);
        const wide = await page.evaluate(() => [document, document.querySelector("#solo-work iframe").contentDocument].some((d) => d.documentElement.scrollWidth > d.documentElement.clientWidth + 1));
        if (wide) bad.push(`${at}: too wide`);
        const met = await page.locator("#dock button:visible, #dock input:visible").evaluateAll((all) => {
          const r = all.map((e) => e.getBoundingClientRect());
          return r.some((a, i) => a.right > innerWidth + 1 || r.slice(i + 1).some((b) => a.right > b.left + 3 && b.right > a.left + 3 && a.bottom > b.top + 3 && b.bottom > a.top + 3));
        });
        if (met) bad.push(`${at}: buttons lie on each other`);
        if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/song-solo-${width}.png` });
      }
      await page.setViewportSize(was);
      checks.push(none("The solo in 7 windows", bad));

      // Back to the song: the band has its button, its key and its sound again, and the solo is silent.
      await pane(page, "neck");
      await sleep(600);
      checks.push(same("After the solo", `${songKey}, ${chart}, 1`, `${await page.innerText("#key")}, ${(await page.locator("#chart .bar").evaluateAll((all) => all.map((b) => [...b.querySelectorAll(".ch")].map((c) => (c.querySelector(".nm") ?? c).textContent).join(" ")))).join(" | ")}, ${await plays()}`));
      const quietFrom = p.room.now;
      await sleep(1000);
      checks.push({ what: "The solo is silent then", meant: "no sound", said: `peak ${p.room.heard(quietFrom).reduce((m, v) => Math.max(m, Math.abs(v)), 0).toFixed(3)}`, ok: p.room.heard(quietFrom).every((v) => Math.abs(v) < 0.01) });
      await page.click("#start");
      await sleep(1500);
      checks.push(same("The band plays again", "Stop", await page.innerText("#start")));
      await page.click("#start");

      // The solo is in the list of this song, opens where it was, and can be removed.
      await pane(page, "solos");
      if (await page.locator("#solo-back").isVisible()) await page.click("#solo-back");
      checks.push(same("The list has it", "Autumn Leaves, Nobody Known, 1999", await page.locator("#solo-kept b").first().innerText()));
      // A recording has no bars: the chart stays, and there is still one Play.
      await page.setInputFiles("#solo-file", { name: "Take one.wav", mimeType: "audio/wav", buffer: tone(4) });
      await page.waitForFunction(() => document.querySelector("#solo-work iframe").contentDocument.querySelector("#title").textContent === "Take one");
      const from = p.room.now;
      await page.click("#solo-play");
      await sleep(1500);
      const sounds = p.room.heard(from).some((v) => Math.abs(v) > 0.05);
      checks.push(same("A recording", `sound, ${songKey}, 1 Play, no lit bar`, `${sounds ? "sound" : "silence"}, ${await page.innerText("#key")}, ${await plays()} Play, ${(await page.locator("#chart .ch.on").count()) ? "a" : "no"} lit bar`));
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/song-recording.png` });
      checks.push(same("The form rests beside a recording", "0 buttons to press", `${await page.locator("#form-strip button:enabled").count()} buttons to press`));
      await page.click("#solo-back");
      await page.locator("#solo-kept b").nth(1).waitFor();
      await page.locator('#solo-kept [aria-label^="Remove Take one"]').click();
      await sleep(300);
      await page.reload();
      await page.locator("#solo-kept b").first().waitFor();
      checks.push(same("After removing the recording", "Autumn Leaves, Nobody Known, 1999", (await page.locator("#solo-kept b").allInnerTexts()).join(" | ")));
      return checks;
    },
  },
  songcheck: {
    says: "Plays a solo over a song with a guitar. The chart shows bar by bar how many notes are chord tones. Then a lick is added and practised inside the song.",
    options: { guitar: "electric", path: "/songs.html" },
    async run(p, { site, seed }) {
      const { page } = p;
      const checks = [];
      await openSong(page, `${site.url}/songs.html#new`);
      await page.fill("#write-text", "Cmaj7 | Cmaj7 | Cmaj7 | Cmaj7");
      await page.click("#write-apply");
      await bpm(page, 100);
      await pane(page, "practice");
      await page.click('[data-chip="countin"]');
      await page.locator("#countin").getByRole("button", { name: "2 bars" }).click();
      await pane(page, "check");
      const from = p.room.now;
      await page.click("#check");
      const clock = await p.hearCountIn(from, { bpm: 100, countIn: 2 });
      // C E G B are chord tones of CΔ7. In bar 3 the player plays D♭ G♭ A♭ B♭, which are not.
      const IN = [60, 64, 67, 71, 67, 64, 60, 64];
      const OUT = [61, 66, 68, 70, 68, 66, 61, 66];
      const line = [0, 1, 2, 3].flatMap((bar) => (bar === 2 ? OUT : IN).map((midi, i) => ({ beat: 8 + bar * 4 + i / 2, midi, kind: i % 2 ? "up" : "down" })));
      p.play(clock, line, { seed });
      await p.until(clock.at(8 + 16 + 0.5));
      await page.click("#start");
      await page.waitForSelector("#check-result:not([hidden])");
      const seen = await page.locator("#chart .bar").evaluateAll((all) => all.map((b) => parseInt(b.querySelector(".pct")?.textContent ?? "-1")));
      checks.push({ what: "Chord tones in bars 1 to 4", meant: "near 100, 100, 0, 100", said: seen.join(", "), ok: seen[0] > 80 && seen[1] > 80 && seen[2] < 25 && seen[2] >= 0 && seen[3] > 80 });
      const say = await page.innerText("#check-say");
      checks.push({ what: "The sentence names the bar", meant: "bar 3, over CΔ7, aim for E or B", said: say, ok: /bar 3, over CΔ7/.test(say) && /E or B/.test(say) });
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/song-check.png` });

      // A lick, played once and saved. Then it is practised, and the song comes back as it was.
      await openSong(page, `${site.url}/songs.html#my-autumn-leaves/licks`);
      const chart = (await bars(page)).join(" | ");
      await page.click("#lick-add");
      await page.getByText("Play your lick").waitFor();
      await sleep(1200);
      const zero = p.room.now + RATE / 2;
      const LICK = [62, 65, 69, 72, 71, 67, 65, 62, 64];
      p.play({ at: (b) => zero + b * 0.5 * RATE }, LICK.map((midi, i) => ({ beat: i / 2, midi, kind: i % 2 ? "up" : "down" })), { seed, end: zero + 2.5 * RATE });
      await page.locator("#lick-editor .tab").first().waitFor();
      await page.locator("#lick-editor").getByRole("button", { name: /^Save/ }).click();
      const card = page.locator("#lick-list details").first();
      await card.waitFor();
      if (!(await card.locator(".lk-key").first().isVisible())) await card.locator("summary").click();
      await card.locator(".lk-key").first().click();
      await page.waitForSelector("#lent:not([hidden])");
      const short = await page.locator("#chart .bar").count();
      checks.push({ what: "The chart of the lick", meant: "a few bars, with a way back", said: `${short} bars, ${await page.innerText("#lent-back")}`, ok: short <= 8 && (await page.innerText("#lent-back")) === "Back to the song" });
      await sleep(1500);
      await page.click("#start");
      await page.click("#lent-back");
      checks.push(same("The song comes back as it was", chart, (await bars(page)).join(" | ")));
      await page.click(".back a");
      await page.click('a[href="#licks"]');
      checks.push(same("The lick book has it", 1, await page.locator("#lick-list details").count()));
      return checks;
    },
  },
};
