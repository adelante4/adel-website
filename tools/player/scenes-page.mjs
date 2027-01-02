// What a person does without a guitar: charts, saved tunes, links, files, recordings to transcribe, and no connection.
import fs from "node:fs";
import zlib from "node:zlib";
import { sleep } from "./player.mjs";
import { RATE } from "./guitar.mjs";
import { findTicks } from "./person.mjs";
import { between, level, strikes, strength, ringing, bassNote, chordOf, noteOf } from "./ear.mjs";
import { unzip, readWav, readMidi } from "./files.mjs";
import { write, only, loaded, hearBars, plainName } from "./scenes-band.mjs";
import { tones, toStart } from "./scenes.mjs";
import { pitchAt } from "../../assets/js/metronome/line.js";

const NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const range = (n) => Array.from({ length: n }, (_, i) => i);
const chart = (p) => chartOn(p.page);
/** The chords of a page's chart, bar by bar, in the letters of a chord book. */
const chartOn = async (page) => (await page.locator("#chart .bar").evaluateAll((all) => all.map((b) => [...b.querySelectorAll(".ch")].map((c) => (c.querySelector(".nm") ?? c).textContent)))).map((bar) => bar.map(plainName));
/** What the chart shows under each chord, with the view that is on. */
const shown = (p) => p.page.locator("#chart .ch").evaluateAll((all) => all.map((c) => ({ name: (c.querySelector(".nm") ?? c).textContent, text: [...c.children].filter((e) => !e.matches(".nm, sup, small")).map((e) => e.textContent).join(" ").replace(/\u00ad/g, ""), fret: c.querySelector("svg.fret")?.getAttribute("aria-label") ?? "" }))).then((all) => all.map((c) => ({ ...c, name: plainName(c.name) })));
const same = (what, meant, said) => ({ what, meant, said, ok: meant === said });
const none = (what, bad, good = "all right") => ({ what, meant: good, said: bad.length ? `${bad.length} wrong: ${bad.slice(0, 4).join("; ")}` : good, ok: !bad.length });
const text = (form) => form.map((b) => b.join(" ")).join(" | ");

/** The form over the chart, as it is written there. The bars come from the words for a screen reader. */
const strip = (page) => page.locator("#form-strip button").evaluateAll((all) => all.map((b) => { const m = b.ariaLabel.match(/bars (\d+) to (\d+)/); return { label: b.firstChild.textContent, from: Number(m[1]), to: Number(m[2]), on: b.ariaPressed === "true" }; }));
/** Shows something under each chord of the chart. */
async function view(p, name) {
  if (name === "Scales") await p.press("#pane-neck [data-view=scale]");
  else await p.choose("#more", { label: name });
}
/** A new progression, whatever was open. */
async function openNew(p) {
  await p.page.evaluate(() => (location.hash = "new"));
  await p.page.waitForFunction(() => document.querySelector("#name").textContent === "New progression");
}

async function download(p, press) {
  const [d] = await Promise.all([p.page.waitForEvent("download", { timeout: 90000 }), press()]);
  return { name: d.suggestedFilename(), data: fs.readFileSync(await d.path()) };
}

export const pageScenes = {
  strip: {
    says: "The form over the chart: reads it on songs with a known form, presses a section while the band is quiet and while it plays, and hears the band go there.",
    options: { guitar: "made", path: "/songs.html#top-body-and-soul" },
    async run(p, { site }) {
      const { page } = p;
      const checks = [];
      const openSong = async (id) => {
        await page.evaluate((x) => (location.hash = x), id);
        await page.waitForFunction((x) => location.hash === `#${x}` && document.querySelectorAll("#chart .bar").length, id);
        await sleep(100);
      };
      const on = async () => (await strip(page)).filter((s) => s.on).map((s) => `${s.label} ${s.from}`).join(", ");
      const press = (n) => page.locator("#form-strip button").nth(n).click();
      const lit = async () => `bar ${await page.evaluate(() => [...document.querySelectorAll("#chart .bar")].findIndex((b) => b.querySelector(".ch.on")) + 1)}`;
      // The forms as in any book of standards.
      for (const [id, want] of [["top-body-and-soul", "AABA: 1–8 9–16 17–24 25–32"], ["my-all-of-me", "ABAC: 1–8 9–16 17–24 25–32"], ["my-blue-monk", "12-bar blues: 1–4 5–8 9–12"], ["top-cherokee", "AAB: 1–16 17–32 33–48"]]) {
        await openSong(id);
        checks.push(same(`The form of ${await p.text("#name")}`, want, `${await p.text("#form-strip .form-name")}: ${(await strip(page)).map((s) => `${s.from}–${s.to}`).join(" ")}`));
      }
      await openSong("top-body-and-soul");
      checks.push(same("The first section is marked", "A 1", await on()));
      // Quiet: the bridge, and Play starts there. Its chords are D major 7 and E minor 7.
      await press(2);
      checks.push(same("A press on the bridge marks it", "B 17", await on()));
      await only(p, { bass: true });
      await p.pick("bass", "bass-style", "Roots");
      await p.tempo(120);
      await loaded(p);
      let from = p.room.now;
      await page.click("#start");
      let clock = await p.hearCountIn(from, { bpm: 120, countIn: 1, hands: 0 });
      await p.until(clock.at(5));
      checks.push(same("Play starts at the bridge", "bar 17, B 17", `${await lit()}, ${await on()}`));
      const root = (at) => NAMES[bassNote(p.room.heard(at), RATE, 0.05 * RATE, 0.3) % 12];
      checks.push(same("The bass on its first beat", "D", root(Math.round(clock.at(4)))));
      // While it plays, a press goes to the last A, which starts on E flat minor.
      from = p.room.now;
      await press(3);
      await sleep(1100);
      checks.push(same("A press while it plays goes there at once", "bar 25 or 26, A 25, Stop", `${(await lit()).replace(/^bar 2[56]$/, "bar 25 or 26")}, ${await on()}, ${await p.text("#start")}`));
      const x = p.room.heard(from);
      let first = Math.round(0.15 * RATE); // the last note of the bridge has ended
      while (first < x.length && Math.abs(x[first]) < 0.02) first++;
      checks.push(same("The bass there", "Eb", NAMES[bassNote(x, RATE, first + 0.05 * RATE, 0.25) % 12]));
      // The mark moves on with the band: bar 32 is the last, then the first A.
      await page.click("#start");
      await page.locator("#chart .bar").nth(15).locator(".ch").first().click();
      checks.push(same("A tap on bar 16 marks the second A", "A′ 9", await on()));
      await loaded(p);
      from = p.room.now;
      await page.click("#start");
      clock = await p.hearCountIn(from, { bpm: 120, countIn: 1, hands: 0 });
      await p.until(clock.at(4 + 4 + 1.5));
      checks.push(same("One bar later the band is in the bridge", "B 17", await on()));
      await page.click("#start");
      // A part that is repeated ends when another section is pressed.
      await page.locator("#chart .sec").nth(1).click();
      checks.push(same("The letter on the chart repeats its part", "9,15", await page.evaluate(() => document.querySelector("#part").value.replace("8,15", "9,15"))));
      await press(2);
      checks.push(same("Another section ends the repeat", "the whole song, B 17", `${(await page.evaluate(() => document.querySelector("#part").value)) || "the whole song"}, ${await on()}`));
      // The form game hides it, and the click has none.
      await p.press("#form-go");
      await page.waitForSelector("#form-tap:not([hidden])");
      checks.push(same("The form game hides the form", "hidden", (await page.isVisible("#form-strip")) ? "seen" : "hidden"));
      await page.click("#start");
      await openSong("my-manha").catch(() => {});
      checks.push(same("A song with no clear form has no strip", "hidden", (await page.isVisible("#form-strip")) ? "seen" : "hidden"));
      await page.goto(`${site.url}/songs.html#metronome`);
      await page.waitForSelector("#dial");
      checks.push(same("The click has no strip", "hidden", (await page.isVisible("#form-strip")) ? "seen" : "hidden"));
      // A phone: the section that is pressed is on the screen with the neck open, and every button fits its letter.
      await page.setViewportSize({ width: 360, height: 640 });
      await page.goto(`${site.url}/songs.html#top-body-and-soul`);
      await page.waitForSelector("#chart .bar");
      await press(2);
      await page.click('[data-open="neck"]');
      await sleep(400);
      checks.push(same("On a phone the bridge is in sight over the neck", "yes", await page.evaluate(() => { const b = document.querySelectorAll("#chart .bar")[16].getBoundingClientRect(); return b.top >= 0 && b.bottom <= document.querySelector("#side").getBoundingClientRect().top ? "yes" : `from ${Math.round(b.top)} to ${Math.round(b.bottom)}`; })));
      const tight = [];
      await page.click("#side-close");
      for (const id of ["my-tunisia", "top-a-foggy-day", "top-star-dust", "my-wave"]) {
        await openSong(id);
        const r = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, out: document.querySelector("#form-strip").scrollWidth - document.querySelector("#form-strip").clientWidth, low: Math.min(...[...document.querySelectorAll(".form-chip")].map((b) => b.offsetHeight)) }));
        if (r.wide > 1 || r.out > 1 || r.low < 40) tight.push(`${id}: ${JSON.stringify(r)}`);
      }
      checks.push(none("The longest forms fit on a phone", tight));
      return checks;
    },
  },
  tune: {
    says: "Every song in the list with each view of the neck under its chords, then keys, editing, writing, saving and deleting.",
    options: { guitar: "made", path: "/songs.html" },
    async run(p, { site }) {
      const { page } = p;
      const checks = [];
      // Every song in the list. A tune is in the list once, so there are fewer than in the old picker.
      const options = await page.evaluate(() => [...new Map([...document.querySelectorAll("#lists a")].map((a) => [a.hash, { id: a.hash.slice(1), name: a.querySelector("b").textContent }])).values()]);
      const bad = { chart: [], Function: [], "Guide tones": [], Scales: [], Voicings: [] };
      const strings = { "D G B e": [50, 55, 59, 64], "A D G B": [45, 50, 55, 59] };
      for (const o of options) {
        await page.evaluate((id) => (location.hash = `${id}/play`), o.id);
        await page.waitForFunction((name) => document.querySelector("#name").textContent === name && !document.querySelector("#pane-neck").hidden, o.name);
        const form = await chart(p);
        if (!form.length || form.some((b) => !b.length)) bad.chart.push(`${o.name}: ${form.length} bars, or a bar with no chord`);
        // The strip over the chart covers every bar once, in order.
        const parts = await strip(page);
        if (parts.length && parts.map((x) => x.to - x.from + 1).reduce((n, k) => n + k) !== form.length) bad.chart.push(`${o.name}: the strip is ${parts.map((x) => x.label).join(" ")} for ${form.length} bars`);
        for (const lens of Object.keys(bad).slice(1)) {
          await view(p, lens);
          for (const s of await shown(p)) {
            const c = chordOf(s.name);
            const say = (why) => bad[lens].push(`${o.name}, ${s.name}: ${why}`);
            if (/undefined|NaN|null/.test(s.text)) say(s.text);
            else if (lens === "Function" && !/[IViv]/.test(s.text.replace(s.name, ""))) say(`no numeral in "${s.text}"`);
            else if (lens === "Guide tones") {
              const third = c.must[0];
              const names = [...s.text.replace(s.name, "").matchAll(/(?<![A-Za-z0-9])([A-G][b#♭♯]{0,2})(?![a-z])/g)].map((m) => noteOf(m[1])).filter((n) => n !== undefined);
              if (!names.includes(third)) say(`no ${NAMES[third]} in "${s.text}"`);
            } else if (lens === "Voicings") {
              const m = s.fret.match(/^Frets ([\d ]+) on strings (.*)$/);
              if (!m) say("no shape");
              else {
                const notes = m[1].split(" ").map((f, i) => (strings[m[2]][i] + Number(f)) % 12);
                const strange = notes.filter((n) => ![c.root, ...c.must, ...c.may].includes(n));
                const missing = c.must.slice(0, 2).filter((n) => !notes.includes(n));
                if (strange.length || missing.length) say(`${s.fret}: ${strange.length ? `has ${strange.map((n) => NAMES[n])}` : `no ${missing.map((n) => NAMES[n])}`}`);
              }
            } else if (lens === "Scales" && s.text.replace(s.name, "").trim().length < 4) say(`no scale in "${s.text}"`);
          }
        }
      }
      checks.push(none(`${options.length} tunes: the chart`, bad.chart));
      for (const lens of Object.keys(bad).slice(1)) checks.push(none(`${options.length} tunes: ${lens}`, bad[lens]));

      const lens = async (name) => {
        await view(p, name);
        return shown(p);
      };
      // Known answers, from any theory book.
      await openNew(p);
      await write(p, "Cmaj7 | Am7 | Dm7 | G7");
      const numerals = (await lens("Function")).slice(0, 4).map((s) => s.text.match(/(?<![A-Za-z])[iIvV]+/)?.[0]).join(" ");
      checks.push(same("Cmaj7 Am7 Dm7 G7 by function", "I vi ii V", numerals));
      await write(p, "Dm7 | G7 | Cmaj7 | Am7 | Dm7b5 | G7alt | Cm6 | F7");
      const scales = await lens("Scales");
      checks.push({ what: "Scale of G7alt before Cm6", meant: "altered", said: scales[5].text, ok: /alt/i.test(scales[5].text) });
      checks.push({ what: "Scale of Dm7", meant: "Dorian", said: scales[0].text, ok: /dorian/i.test(scales[0].text) });
      await p.press("#pane-neck [data-view=arpeggio]");

      const start = text(await chart(p));
      const roots = async () => (await chart(p)).flat().map((c) => chordOf(c).root);
      const was = await roots();
      const moved = async (sel, by) => {
        const a = await roots();
        await p.press(sel);
        return (await roots()).every((r, i) => r === (a[i] + by) % 12);
      };
      checks.push({ what: "Keys: +1, up a 4th, -1", meant: "1, 5 and 11 semitones up", said: [await moved("#up", 1), await moved("#key-fourth", 5), await moved("#down", 11)].map((ok) => (ok ? "right" : "wrong")).join(", "), ok: (await roots()).every((r, i) => r === (was[i] + 5) % 12) });
      for (let i = 0; i < 7; i++) await p.press("#up");
      checks.push(same("Twelve semitones up is the same chart", start, text(await chart(p))));

      // Edits one bar.
      await write(p, "Dm7 | G7 | Cmaj7");
      await page.locator("#chart .ch").nth(1).click();
      await p.press("#bar-split");
      await page.locator("#chart .ch").nth(2).click();
      await p.choose("#chord-root", { label: "Db" });
      await p.choose("#chord-quality", { label: "7" });
      const split = text(await chart(p));
      checks.push(same("Split bar 2 and change its second half", "Dm7 | G7 Db7 | Cmaj7", split));
      await page.locator("#chart .ch").last().click();
      await p.press("#bar-add");
      const longer = (await chart(p)).length;
      await p.press("#bar-remove");
      checks.push(same("Add a bar, remove it", "4, then the same", `${longer}, then ${text(await chart(p)) === split ? "the same" : text(await chart(p))}`));

      // Writes, saves, comes back tomorrow, deletes.
      await write(p, "Dm7 G7 | % | H7");
      checks.push({ what: "A chord that does not exist", meant: "the page says which, and keeps the chart", said: await p.text("#write-note"), ok: /H7/.test(await p.text("#write-note")) && text(await chart(p)) === split });
      await write(p, "F#m7b5 B7 | % | Em6");
      const mine = text(await chart(p));
      await p.type("#save-name", "Zz <b>line</b>");
      await p.press("#save-go");
      await page.goto("about:blank");
      await page.goto(`${site.url}/songs.html`);
      await page.fill("#search", "Zz <b>line</b>");
      await page.click("#found a");
      checks.push(same("Saved, page closed and opened, picked again", mine, text(await chart(p))));
      await p.press("#delete-go");
      await page.waitForSelector("#finder:not([hidden])");
      await page.fill("#search", "Zz");
      checks.push(same("Deleted", "not in the list", (await page.locator("#found a b").allTextContents()).some((t) => /^Zz/.test(t)) ? "still in the list" : "not in the list"));

      // The chord over the neck follows the band.
      await openNew(p);
      await write(p, "Cm7 | F7 | Bbmaj7 | Ebmaj7");
      await only(p, { chords: true, bass: true, click: "On" });
      await p.pick("countin", "countin", "1 bar");
      await p.tempo(100);
      await loaded(p);
      await p.reach("#now");
      const from = p.room.now;
      await page.click("#start");
      const clock = await p.hearCountIn(from, { bpm: 100, countIn: 1, hands: 0 });
      const now = [];
      for (const b of range(6)) {
        await p.until(clock.at(4 + b * 4 + 2));
        now.push(plainName(await p.text("#now")));
      }
      await page.click("#start");
      checks.push(same("The chord over the neck, in the middle of six bars", "Cm7 F7 Bbmaj7 Ebmaj7 Cm7 F7", now.join(" ")));
      return checks;
    },
  },
  share: {
    says: "Makes a setup, copies the link, and opens it in another browser. Also closes the page and opens it again.",
    options: { guitar: "made", path: "/songs.html#new" },
    async run(p) {
      const { page } = p;
      const fresh = await page.inputValue("#bpm-mini");
      await write(p, "Abmaj7 | Fm7 Bb7 | Ebm9 | C13");
      await p.pick("drums", "groove", "Funk");
      await only(p, { chords: true, bass: true, drums: true, click: "Auto" });
      await p.pick("keys", "comp", "Charleston");
      await p.pick("bass", "bass-style", "Funk");
      await p.pick("trade", "trade", "Every 4 bars");
      await p.pick("countin", "countin", "2 bars");
      await p.tempo(97);
      await sleep(600);
      const see = (pg) => pg.evaluate(() => JSON.stringify([document.querySelector("#bpm-mini").value, document.querySelector("#sentence").textContent.replace(/A shared setup|New progression/, "the chart"), ...[...document.querySelectorAll(".cv")].map((e) => e.textContent), ...[...document.querySelectorAll("#chart .ch")].map((b) => b.getAttribute("aria-label")), ...[...document.querySelectorAll("#chips-sound .sw, #chips-practice .sw")].map((b) => b.ariaPressed)]));
      const mine = await see(page);
      const apart = (a) => {
        const [x, y] = [JSON.parse(mine), JSON.parse(a)];
        return x.flatMap((v, i) => (v === y[i] ? [] : [`"${y[i]}" instead of "${v}"`])).join("; ") || "the same setup";
      };
      await p.press("#share-copy");
      const url = await page.inputValue("#share-url");
      const other = await (await page.context().browser().newContext()).newPage();
      const errors = [];
      other.on("pageerror", (e) => errors.push(e.message));
      await other.goto(url);
      await other.waitForLoadState("networkidle");
      const theirs = await see(other);
      const checks = [same("The link in another browser", "the same setup", apart(theirs))];
      await other.goto("about:blank");
      await other.goto(url.replace(/#p=.*/, "#p=broken!!"));
      await other.waitForLoadState("networkidle");
      checks.push({ what: "A broken link", meant: "the page says so", said: (await other.locator("#notice").innerText()) || "nothing", ok: /could not be read/i.test(await other.locator("#notice").innerText()) });
      checks.push(none("Errors in the other browser", errors, "none"));
      await other.context().close();
      await page.reload();
      await page.waitForLoadState("networkidle");
      checks.push(same("Closed and opened again", "the same setup", apart(await see(page))));
      await p.press("#reset");
      checks.push(same("Reset", `${fresh} BPM`, `${await page.inputValue("#bpm-mini")} BPM`));
      return checks;
    },
  },
  export: {
    says: "Exports the band as WAV loops, MIDI, drum sounds and an MPC project, opens the files, and listens to them.",
    options: { guitar: "made", path: "/songs.html#new" },
    async run(p) {
      const { page } = p;
      const checks = [];
      await write(p, "Dm7 | G7 | Cmaj7 | A7");
      await p.pick("drums", "groove", "Boom-bap");
      await p.pick("bass", "bass-style", "Walking");
      await only(p, { chords: true, bass: true, drums: true, click: "On" });
      // Practice tools must stay out of a loop.
      await p.pick("countin", "countin", "2 bars");
      await p.open("gap");
      await p.press("#pc-gap");
      await p.tempo(110);
      await loaded(p);
      await p.choose("#ex-bars", "4");
      await p.press("#ex-click");
      const roots = [2, 7, 0, 9];
      for (const bits of [16, 24]) {
        await p.choose("#ex-bits", { index: bits === 16 ? 0 : 1 });
        const zip = await download(p, () => p.press("#ex-loops"));
        const files = unzip(zip.data);
        const wavs = Object.entries(files).filter(([n]) => n.endsWith(".wav")).map(([n, d]) => [n.replace(/^.*-(\w+)\.wav$/, "$1"), readWav(d)]);
        const long = Math.round((16 * 60 * 44100) / 110);
        checks.push(same(`${bits}-bit loops`, "bass chords drums full metronome", wavs.map(([n]) => n).sort().join(" ")));
        checks.push(none(`${bits}-bit loops: exactly four bars`, wavs.filter(([, w]) => w.bits !== bits || w.rate !== 44100 || Math.abs(w.channels[0].length - long) > 1).map(([n, w]) => `${n} has ${w.channels[0].length} frames at ${w.bits} bits`)));
        const by = Object.fromEntries(wavs);
        // Noise in the synthetic sounds is new in each file, so the levels are compared and not the samples.
        const sum = by.full.channels[0].map((_, i) => by.bass.channels[0][i] + by.chords.channels[0][i] + by.drums.channels[0][i] + by.metronome.channels[0][i]);
        const each = long / 16;
        const apart = range(16).map((i) => Math.abs(20 * Math.log10(level(sum, i * each, each) / level(by.full.channels[0], i * each, each))));
        const most = Math.max(...apart);
        checks.push({ what: `${bits}-bit loops: the parts add up to the full mix`, meant: "within 1 dB on every beat", said: `${most.toFixed(1)} dB at most`, ok: most < 1 });
        const loud = Math.max(...by.full.channels.flatMap((c) => [c.reduce((m, v) => Math.max(m, Math.abs(v)), 0)]));
        checks.push({ what: `${bits}-bit loops: the peak`, meant: "loud and not clipped", said: loud.toFixed(3), ok: loud > 0.5 && loud < 0.999 });
        if (bits === 24) {
          const x = by.bass.channels[0];
          const beat = (60 / 110) * 44100;
          const got = range(4).map((b) => bassNote(x, 44100, b * 4 * beat + 2600, 0.25) % 12);
          checks.push(same("Bass loop: beat 1 of each bar", roots.map((r) => NAMES[r]).join(" "), got.map((r) => NAMES[r]).join(" ")));
          const c = by.chords.channels[0];
          const wrong = ["Dm7", "G7", "Cmaj7", "A7"].filter((n, b) => {
            const ring = ringing(c, 44100, b * 4 * beat + 2600, 1.6);
            return chordOf(n).must.some((k) => ring[k] < 0.12);
          });
          checks.push(none("Chords loop: the chord of each bar", wrong));
          // The seam: played twice, the step from the end to the start is no bigger than steps inside.
          const f = by.full.channels[0];
          let inside = 0;
          for (let i = 1; i < f.length; i++) inside = Math.max(inside, Math.abs(f[i] - f[i - 1]));
          checks.push({ what: "The seam of the loop", meant: "no click", said: `a step of ${Math.abs(f[0] - f.at(-1)).toFixed(4)}, the largest inside is ${inside.toFixed(4)}`, ok: Math.abs(f[0] - f.at(-1)) <= inside * 0.5 });
          const m = strikes(by.metronome.channels[0], 44100, range(16).map((i) => i * beat + 700)).filter((v) => v > 0.002).length;
          checks.push(same("Metronome loop: ticks, with the gap trainer on the page switched on", "16", String(m)));
        }
      }
      const midi = readMidi((await download(p, () => p.press("#ex-midi"))).data);
      const track = (re) => midi.tracks.find((t) => re.test(t.name))?.notes ?? [];
      const bass = range(4).map((b) => track(/bass/i).find((n) => Math.abs(n.beat - b * 4) < 0.1)?.midi % 12);
      checks.push({ what: "MIDI: tempo and meter", meant: "110 BPM, 4/4", said: `${midi.bpm?.toFixed(1)} BPM, ${midi.meter}`, ok: Math.abs(midi.bpm - 110) < 0.1 && midi.meter === "4/4" });
      checks.push(same("MIDI: bass on beat 1 of each bar", roots.map((r) => NAMES[r]).join(" "), bass.map((r) => NAMES[r]).join(" ")));
      const first = ["Dm7", "G7", "Cmaj7", "A7"].filter((n, b) => chordOf(n).must.some((k) => !track(/chord|key/i).some((x) => x.beat > b * 4 - 0.2 && x.beat < b * 4 + 3.4 && x.midi % 12 === k)));
      checks.push(none("MIDI: chords", first));
      const snare = [...new Set(track(/drum/i).filter((n) => n.midi === 38 && n.velocity > 80).map((n) => Math.round(n.beat)))].filter((b) => b < 12);
      checks.push(same("MIDI: snare on 2 and 4, bars 1 to 3", "1 3 5 7 9 11", snare.join(" ")));
      checks.push(none("MIDI: every note ends", midi.tracks.flatMap((t) => t.notes.filter((n) => !(n.beats > 0)).map((n) => `${t.name} ${n.beat}`))));
      const shots = unzip((await download(p, () => p.press("#ex-shots"))).data);
      const quiet = Object.entries(shots).filter(([n, d]) => n.endsWith(".wav") && level(readWav(d).channels[0]) < 1e-4).map(([n]) => n);
      checks.push(none(`${Object.keys(shots).length - 1} drum sounds`, quiet, "all sound"));
      const mpcZip = await download(p, () => p.press("#ex-mpc"));
      const mpc = unzip(mpcZip.data);
      const project = Object.keys(mpc).find((n) => n.endsWith(".xpj"));
      const lines = zlib.gunzipSync(mpc[project]).toString().split("\n");
      const data = JSON.parse(lines.slice(5).join("\n")).data;
      const inside = JSON.stringify(data);
      const samples = Object.keys(mpc).filter((n) => n.endsWith(".wav"));
      checks.push(same("MPC project: its header", "ACVS", lines[0]));
      checks.push(none("MPC project: each sound in the folder is on a pad", samples.filter((n) => !inside.includes(n.split("/").pop()))));
      checks.push({ what: "MPC project: tempo", meant: "110", said: String(inside.match(/"(?:tempo|bpm|masterTempo)":([\d.]+)/i)?.[1]), ok: /"(?:tempo|bpm|masterTempo)":110(\.0)?\b/i.test(inside) });
      checks.push({ what: "MPC project: loops for chords and bass", meant: "Bass.wav Chords.wav", said: samples.map((n) => n.split("/").pop()).filter((n) => /^[BC]/.test(n)).sort().join(" "), ok: samples.some((n) => /Bass\.wav/.test(n)) && samples.some((n) => /Chords\.wav/.test(n)) });
      return checks;
    },
  },
  loop: {
    says: "Transcribe: sets a loop by ear with the keyboard, then half, double, next phrase, a silence and the speed trainer.",
    options: { guitar: "made", path: "/transcribe.html" },
    async run(p) {
      const { page } = p;
      const checks = [];
      const notes = [57, 60, 64, 69, 67, 64, 60, 62, 65, 69, 72, 71];
      await open(p, notes);
      const loop = page.locator("#loop");
      if ((await loop.getAttribute("aria-pressed")) !== "true") await loop.click();
      const key = async (k) => {
        await page.evaluate(() => document.activeElement?.blur());
        await page.keyboard.press(k);
      };
      const read = async () => [await p.text("#aOut"), await p.text("#bOut")].map((t) => Number(t.split(":")[0]) * 60 + Number(t.split(":")[1]));
      const from = p.room.now;
      await key(" ");
      await p.until(from + 1.1 * RATE);
      await key("[");
      await p.until(from + 2.15 * RATE);
      await key("]");
      await sleep(300);
      let [a, b] = await read();
      checks.push({ what: "[ and ] while it plays", meant: "a loop of about 1.05 s", said: `${a} to ${b}`, ok: Math.abs(b - a - 1.05) < 0.12 && a > 0.5 && a < 1.3 });
      const period = async (seconds, want) => {
        const t = p.room.now;
        await sleep(seconds * 1000);
        const x = between(p.room.heard(t), RATE, 100, 2000);
        // The melody as a row of zero crossings, 200 a second. The time after which it is itself again is the loop.
        const step = 240;
        const row = range(Math.floor(x.length / step) - 4).map((k) => {
          let n = 0;
          for (let i = k * step + 1; i < (k + 4) * step; i++) if (x[i] > 0 !== x[i - 1] > 0) n++;
          return n;
        });
        const far = (s) => row.slice(s).reduce((sum, v, i) => sum + Math.abs(v - row[i]), 0) / (row.length - s);
        const shifts = range(Math.round((want * 0.6 * RATE) / step)).map((i) => i + Math.round((want * 0.7 * RATE) / step));
        const every = (shifts.reduce((m, s) => (far(s) < far(m) ? s : m)) * step) / RATE;
        const rows = range(Math.floor(x.length / step)).map((i) => level(x, i * step, step));
        let still = 0, run = 0;
        for (const v of rows) still = Math.max(still, (run = v < 0.003 ? run + 1 : 0));
        return { every, still: (still * step) / RATE };
      };
      const r = await period(4, b - a);
      checks.push({ what: "The loop comes round", meant: `every ${(b - a).toFixed(2)} s, with no gap`, said: `every ${r.every.toFixed(3)} s, longest silence ${(r.still * 1000).toFixed(0)} ms`, ok: Math.abs(r.every - (b - a)) < 0.015 && r.still < 0.05 });
      await page.click("#half");
      let [a2, b2] = await read();
      checks.push({ what: "Half", meant: `${((b - a) / 2).toFixed(2)} s`, said: `${(b2 - a2).toFixed(2)} s`, ok: Math.abs(b2 - a2 - (b - a) / 2) < 0.02 && a2 === a });
      await page.click("#dbl");
      await key(".");
      const [a3, b3] = await read();
      checks.push({ what: "Double, then next phrase", meant: `${b.toFixed(2)} to ${(2 * b - a).toFixed(2)}`, said: `${a3} to ${b3}`, ok: Math.abs(a3 - b) < 0.02 && Math.abs(b3 - (2 * b - a)) < 0.02 });
      for (let i = 0; i < 3; i++) await page.locator('[data-n="a"][data-d="1"]').click();
      const [a4] = await read();
      checks.push({ what: "Loop start, three times +", meant: "30 ms later", said: `${((a4 - a3) * 1000).toFixed(0)} ms later`, ok: Math.abs(a4 - a3 - 0.03) < 0.011 });
      await page.selectOption("#gap", "1");
      const g = await period(8, b3 - a4 + 1);
      checks.push({ what: "One second of silence after each repeat", meant: "1 s", said: `${g.still.toFixed(2)} s`, ok: Math.abs(g.still - 1) < 0.15 });
      await page.selectOption("#gap", "0");
      await page.locator('[data-rate="0.6"]').click();
      await page.fill("#trEvery", "1");
      await page.press("#trEvery", "Tab");
      await page.fill("#trTarget", "75");
      await page.press("#trTarget", "Tab");
      await page.check("#trOn");
      const speeds = new Set();
      const since = [];
      for (const end = Date.now() + 9000; Date.now() < end; await sleep(20)) {
        const v = await p.text("#rateOut");
        if (!speeds.has(v)) since.push(Date.now());
        speeds.add(v);
      }
      const steps = since.slice(2).map((t, i) => t - since[i + 1]);
      checks.push({ what: "Speed trainer from 60% to 75%, one step each repeat", meant: "60% 65% 70% 75%, more than a second apart", said: `${[...speeds].join(" ")}${steps.some((t) => t < 1000) ? `, steps ${steps.join(" and ")} ms apart` : ""}`, ok: [...speeds].join(" ") === "60% 65% 70% 75%" && steps.every((t) => t >= 1000) });
      await key(" ");
      await sleep(300);
      const quiet = p.room.now;
      await sleep(600);
      checks.push({ what: "Space stops it", meant: "silence", said: level(p.room.heard(quiet)) < 0.001 ? "silence" : "sound", ok: level(p.room.heard(quiet)) < 0.001 });
      return checks;
    },
  },
  hear: {
    says: "Transcribe: one side of a stereo record, the centre out, bass and top, the piano keys, the note hint, fine tuning.",
    options: { guitar: "made", path: "/transcribe.html" },
    async run(p) {
      const { page } = p;
      const checks = [];
      // Left: A2. Right: E5. Middle: C4.
      await page.setInputFiles("#file", { name: "record.wav", mimeType: "audio/wav", buffer: stereo(8, [[45], [76]], [60]) });
      await page.waitForFunction(() => /record/.test(document.querySelector("#title").textContent));
      if ((await page.getAttribute("#loop", "aria-pressed")) === "true") await page.click("#loop");
      const parts = { "low A": 45, "middle C": 60, "high E": 76 };
      const listen = async () => {
        await toStart(p);
        await page.click("#play");
        await sleep(700);
        const from = p.room.now;
        await sleep(900);
        const x = p.room.heard(from);
        await page.click("#play");
        const one = (m) => strength(x, RATE, 0, 0.8, m);
        return Object.fromEntries(Object.entries(parts).map(([n, m]) => [n, one(m)]));
      };
      const full = await listen();
      const check = async (what, sel, want) => {
        await page.click(sel);
        const got = await listen();
        if (process.env.DEBUG) console.log(what, Object.keys(parts).map((n) => `${n} ${(got[n] / full[n]).toFixed(2)}`).join(", "));
        const heard = Object.keys(parts).filter((n) => got[n] > full[n] * 0.35);
        checks.push(same(what, want, heard.join(", ")));
      };
      await check("Left", '[data-mode="left"]', "low A, middle C");
      await check("Right", '[data-mode="right"]', "middle C, high E");
      await check("Mono", '[data-mode="mono"]', "low A, middle C, high E");
      await check("Centre out", '[data-mode="side"]', "low A, high E");
      await page.click('[data-mode="stereo"]');
      await check("Bass", '[data-band="30,350"]', "low A, middle C");
      await check("Middle", '[data-band="200,2500"]', "middle C, high E");
      await page.click('[data-band="20,20000"]');
      await page.locator("#piano").scrollIntoViewIfNeeded();
      await sleep(300);
      const box = await page.locator("#piano").boundingBox();
      const from = p.room.now;
      await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.85);
      const said = await page.locator("#heard").textContent();
      await sleep(500);
      const later = await p.text("#heard");
      await sleep(300);
      const x = p.room.heard(from);
      let s = 0;
      while (s < x.length && Math.abs(x[s]) < 0.01) s++;
      const midi = pitchAt(x, RATE, s + 0.12 * RATE)?.midi;
      const name = `${["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"][Math.round(midi) % 12]}${Math.floor(Math.round(midi) / 12) - 1}`;
      checks.push({ what: "A piano key", meant: `the note that sounds: ${name}`, said: said || "nothing", ok: said.includes(name) && Math.abs(midi - Math.round(midi)) < 0.1 });
      checks.push({ what: "The name of that key, half a second later", meant: "still there to read", said: later || "gone", ok: later.includes(name) });
      await open(p, [57, 57, 57, 57], "one-note.wav");
      await page.click("#hint");
      await sleep(500);
      await toStart(p);
      await page.click("#play");
      await sleep(700);
      const hint = await p.text("#heard");
      await page.click("#play");
      checks.push({ what: "The note hint on an A3", meant: "A3 first", said: hint, ok: /Strongest: A3/.test(hint) });
      await page.locator("#cents").evaluate((e) => { e.value = "40"; e.dispatchEvent(new Event("input", { bubbles: true })); });
      await toStart(p);
      const t = p.room.now;
      await page.click("#play");
      await sleep(1500);
      const y = p.room.heard(t);
      await page.click("#play");
      let k = 0;
      while (k < y.length && Math.abs(y[k]) < 0.02) k++;
      const fine = pitchAt(y, RATE, k + 0.6 * RATE)?.midi;
      checks.push({ what: "Fine tune +40 cents", meant: "A3 +40 cents", said: `A3 ${((fine - 57) * 100).toFixed(0)} cents`, ok: Math.abs(fine - 57.4) < 0.06 });
      return checks;
    },
  },
  session: {
    says: "Transcribe: sets a loop by key while it plays, closes the page and comes back, and opens a session from the time of the marks.",
    options: { guitar: "made", path: "/transcribe.html" },
    async run(p) {
      const { page } = p;
      const checks = [];
      const notes = range(28).map((i) => 57 + ((i * 5) % 12));
      await open(p, notes);
      if ((await page.getAttribute("#loop", "aria-pressed")) === "true") await page.click("#loop");
      const key = async (k) => {
        await page.evaluate(() => document.activeElement?.blur());
        await page.keyboard.press(k);
      };
      await toStart(p);
      const wall = performance.now();
      await key(" ");
      for (const [at, k] of [[2.3, "["], [6.3, "]"]]) {
        await sleep(Math.max(0, wall + at * 1000 - performance.now()));
        await key(k);
      }
      await key(" ");
      const loop = `${await p.text("#aOut")} ${await p.text("#bOut")}`;
      const [a, b] = loop.split(" ").map((s) => Number(s.split(":")[1]));
      checks.push({ what: "Loop set while it plays", meant: "2.3 to 6.3", said: `${a} to ${b}`, ok: Math.abs(a - 2.3) < 0.25 && Math.abs(b - 6.3) < 0.25 });
      const words = (await page.locator("main").innerText()).toLowerCase();
      const heads = (await page.locator("main h2").allInnerTexts()).map((t) => t.toLowerCase());
      checks.push(none("No Bars, no Marks and notes, and no key for them", [...heads.filter((t) => /^bars|marks/.test(t)), ...["mark here", "tap a bar line", "snap to"].filter((t) => words.includes(t))], "gone"));
      checks.push(same("A new session says nothing about old marks", "hidden", (await page.isVisible("#oldNotes")) ? "shown" : "hidden"));
      await page.click("#semUp");
      await page.locator('[data-rate="0.7"]').click();
      await sleep(900);
      await page.reload();
      await page.waitForFunction(() => /line/.test(document.querySelector("#title").textContent));
      await sleep(500);
      const back = [await p.text("#aOut"), await p.text("#bOut"), await p.text("#rateOut"), await p.text("#pitchOut")].join(", ");
      checks.push(same("After closing and opening the page", `${loop.replace(" ", ", ")}, 70%, +1`, back));

      // The same session as the older page kept it, with two marks, a note and tapped bar lines.
      const state = (put = null) => page.evaluate((change) => new Promise((done, fail) => {
        const ask = indexedDB.open("transcribe");
        ask.onerror = () => fail(ask.error);
        ask.onsuccess = () => {
          const db = ask.result, tx = db.transaction("sessions", "readwrite"), all = tx.objectStore("sessions").getAll();
          let session;
          all.onsuccess = () => {
            session = all.result.find((k) => k.name === "line.wav");
            if (change) tx.objectStore("sessions").put(Object.assign(session, { state: { ...session.state, ...change } }));
          };
          tx.oncomplete = () => { db.close(); done(session.state); };
        };
      }), put);
      const kept = page.url();
      await page.goto(new URL("/about.html", kept).href); // the page saves its session when it closes, so write from another one
      await state({ marks: [{ id: 1, t: 2.3, label: "Bridge", note: "Goes up to the 9th" }, { id: 2, t: 6.3, label: "Mark 2", note: "" }], bars: [0, 2, 4, 6], beats: 4, snap: true });
      await page.goto(kept);
      await page.waitForFunction(() => /line/.test(document.querySelector("#title").textContent));
      await sleep(500);
      checks.push({ what: "A session with marks from before", meant: "2 marks, and a way to get them", said: await p.text("#oldNotesInfo"), ok: /2 marks/.test(await p.text("#oldNotesInfo")) && (await page.isVisible("#oldNotes")) });
      const file = await download(p, () => page.click("#oldNotes"));
      checks.push({ what: "Save them as text", meant: "the times, the names and the note", said: file.data.toString().replace(/\s+/g, " ").slice(0, 120), ok: /0:02\.30\s+Bridge\s+Goes up to the 9th\s+0:06\.30\s+Mark 2/.test(file.data) });
      checks.push(same("The loop of that session", loop, `${await p.text("#aOut")} ${await p.text("#bOut")}`));
      await page.click("#semUp"); // saves the session again
      await sleep(900);
      const after = await state();
      checks.push(same("Saved again, the marks and bar lines are still in it", "2 marks, 4 bar lines", `${after.marks.length} marks, ${after.bars?.length} bar lines`));
      const from = p.room.now;
      await page.click("#play");
      await sleep(1200);
      checks.push({ what: "The kept recording plays", meant: "sound", said: level(p.room.heard(from)) > 0.01 ? "sound" : "silence", ok: level(p.room.heard(from)) > 0.01 });
      await page.click("#play");
      // Another recording, after this one, which has one channel.
      await page.setInputFiles("#file", { name: "second.wav", mimeType: "audio/wav", buffer: tones([60, 62], 0.5) });
      const opened = await page.waitForFunction(() => /second/.test(document.querySelector("#title").textContent), null, { timeout: 8000 }).then(() => true, () => false);
      checks.push({ what: "Opens another recording after a mono one", meant: "it opens", said: opened ? "it opens" : `after 8 seconds: ${await p.text("#status")}`, ok: opened });
      await page.reload();
      await sleep(1500);
      await page.getByRole("button", { name: "Forget line.wav" }).click();
      await sleep(500);
      await page.reload();
      await sleep(1500);
      checks.push({ what: "Forget the session", meant: "gone after opening the page again", said: await p.text("#title"), ok: !/line\.wav/.test(await p.text("#title")) });
      return checks;
    },
  },
  loops: {
    says: "Transcribe: saves three phrases as loops, goes from one to the other by key, by waveform and by button, and finds them again the next day.",
    options: { guitar: "made", path: "/transcribe.html" },
    async run(p) {
      const { page } = p;
      const checks = [];
      // Three phrases of two seconds. Each has two notes of its own, so the ear can tell which phrase sounds.
      const phrases = { first: [57, 60], second: [62, 66], third: [71, 75] };
      const names = Object.keys(phrases);
      await open(p, names.flatMap((n) => [...phrases[n], ...phrases[n]]));
      if ((await page.getAttribute("#loop", "aria-pressed")) !== "true") await page.click("#loop");
      const key = async (k) => {
        await page.evaluate(() => document.activeElement?.blur());
        await page.keyboard.press(k);
      };
      const heard = async (seconds = 2.4) => {
        await sleep(350); // the sound that is still on its way out
        const from = p.room.now;
        await sleep(seconds * 1000);
        const x = p.room.heard(from);
        const by = Object.fromEntries(names.map((n) => [n, Math.min(...phrases[n].map((m) => strength(x, RATE, 0, seconds - 0.1, m)))]));
        if (process.env.DEBUG) console.log(by);
        const top = Math.max(...Object.values(by));
        return level(x) < 0.003 ? "silence" : names.filter((n) => by[n] > top * 0.25).join(" and ");
      };
      const wave = page.locator("#wave");
      const spot = async (seconds, up) => {
        await wave.scrollIntoViewIfNeeded();
        const box = await wave.boundingBox();
        return [box.x + (seconds / 12.6) * box.width, up === undefined ? box.y + box.height * 0.4 : box.y + box.height - up];
      };
      const long = (await p.text("#dur")).split(":").reduce((m, s) => m * 60 + Number(s), 0);
      const drag = async (a, b) => {
        await page.mouse.move(...(await spot((a * 12.6) / long)));
        await page.mouse.down();
        await page.mouse.move(...(await spot((b * 12.6) / long)), { steps: 5 });
        await page.mouse.up();
      };
      const rows = () => page.locator("#loops .go-loop").allTextContents();
      const saved = async () => (await rows()).map((t) => t.match(/\d+:([\d.]+) to \d+:([\d.]+)/).slice(1).map(Number));
      const near = (got, want) => got.length === want.length && got.every((g, i) => g.every((v, j) => Math.abs(v - want[i][j]) < 0.12));

      // The third phrase first, then the first, then the second: the page puts them in the order of the music.
      await drag(4, 6);
      await key("s");
      await drag(0, 2);
      await page.click("#saveLoop");
      await key("."); // the next phrase, as long as this one
      await key("s");
      const list = await saved();
      checks.push({ what: "Three loops saved, the last phrase first", meant: "0 to 2, 2 to 4, 4 to 6", said: list.map((l) => l.join(" to ")).join(", "), ok: near(list, [[0, 2], [2, 4], [4, 6]]) });
      await key("s");
      checks.push({ what: "The same loop again", meant: "still 3 loops, and the page says so", said: `${(await rows()).length} loops, "${await p.text("#status")}"`, ok: (await rows()).length === 3 && /already saved/.test(await p.text("#status")) });
      const name = page.locator("#loops input").nth(1);
      await name.fill("Bridge 1 2 3 n p s");
      await name.press("Enter");

      await key("1");
      await key(" ");
      checks.push(same("Key 1, then Space", "first", await heard()));
      await key("n");
      checks.push(same("N while it plays", "second", await heard()));
      await key("3");
      checks.push(same("3 while it plays", "third", await heard()));
      await key("n");
      checks.push(same("N on the last one goes round", "first", await heard()));
      await key("p");
      checks.push(same("P on the first one goes round", "third", await heard()));
      await page.mouse.click(...(await spot((3 * 12.6) / long, 24)));
      checks.push(same("A click on the second loop in the waveform", "second", await heard()));
      await page.click("#nextLoop");
      checks.push(same("The arrow next to Play", "third", await heard()));
      await page.locator("#loops .go-loop").first().click();
      checks.push(same("A click in the list", "first", await heard()));

      // In the silence for playing the phrase back, another loop starts at once.
      await page.selectOption("#gap", { label: await page.locator("#gap option").evaluateAll((all) => all.find((o) => Number(o.value) < 0).textContent) });
      await key("r");
      await sleep(2700);
      const quiet = p.room.now;
      await sleep(300);
      checks.push(same("The silence after the phrase", "silence", level(p.room.heard(quiet)) < 0.003 ? "silence" : "sound"));
      await key("2");
      checks.push(same("Key 2 in that silence", "second", await heard(1.4)));
      await page.selectOption("#gap", "0");
      await key(" ");

      // Moves the end of the second loop, and keeps that.
      const [, before] = (await saved())[1];
      const update = page.locator("#loops .lp").nth(1).getByRole("button", { name: "Update" });
      const offered = [await update.isVisible()];
      for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Loop end earlier" }).click({ modifiers: ["Shift"] });
      offered.push(await update.isVisible());
      await update.click();
      offered.push(await update.isVisible());
      await key("1");
      await key("2");
      const end = Number((await p.text("#bOut")).split(":")[1]);
      checks.push({ what: "Loop end 300 ms earlier, Update, away and back", meant: "0.30 s earlier; Update shows only while there is a change", said: `${(before - end).toFixed(2)} s earlier; Update ${offered.map((o) => (o ? "shows" : "hides")).join(", ")}`, ok: Math.abs(before - end - 0.3) < 0.011 && offered.join() === "false,true,false" });

      const kept = await rows();
      await sleep(900);
      await page.reload();
      await page.waitForFunction(() => /line/.test(document.querySelector("#title").textContent));
      await sleep(700);
      checks.push(same("After closing and opening the page", `${kept.join(", ")}, Bridge 1 2 3 n p s`, `${(await rows()).join(", ")}, ${await page.locator("#loops input").nth(1).inputValue()}`));
      await key("3");
      await page.click("#play");
      checks.push(same("Key 3 the next day", "third", await heard()));
      await page.click("#play");
      await page.getByRole("button", { name: "Remove loop 1" }).click();
      await key("1");
      checks.push(same("Remove the first; 1 is now the one after it", `2 loops, ${kept[1].slice(3)}`, `${(await rows()).length} loops, ${await p.text("#aOut")} to ${await p.text("#bOut")}`));
      return checks;
    },
  },
  offline: {
    says: "Opens the metronome, loses the connection, and plays. Then saves all sounds and does it again.",
    options: { guitar: "made" },
    async run(p, { site }) {
      const { page } = p;
      const checks = [];
      await p.reach("#offline-status");
      await page.waitForFunction(() => /app is saved/i.test(document.querySelector("#offline-status").textContent), null, { timeout: 20000 });
      const works = async (what, hash, setup) => {
        const lost = [];
        const note = (r) => r.url().startsWith(site.url) && lost.push(`${new URL(r.url()).pathname.split("/").pop()} is not saved`);
        page.on("requestfailed", note);
        site.unplug();
        try {
          await page.goto("about:blank");
          await page.goto(`${site.url}/songs.html${hash}`);
          await setup?.();
          await p.pick("countin", "countin", "1 bar");
          await p.tempo(120);
          await sleep(1500);
          const from = p.room.now;
          await page.click("#start");
          await sleep(3800);
          const x = p.room.heard(from);
          await page.click("#start");
          return { what, ticks: findTicks(x, RATE).length, band: level(x, 2.4 * RATE, 1.2 * RATE) };
        } catch (err) {
          return { what, ticks: 0, band: 0, err: `it does not work: ${lost.slice(0, 4).join(", ") || err.message.split("\n")[0]}` };
        } finally {
          page.off("requestfailed", note);
          await site.plug();
        }
      };
      const a = await works("Metronome, no connection", "#metronome");
      checks.push({ what: a.what, meant: "it opens and ticks", said: a.err ?? `${a.ticks} ticks`, ok: a.ticks >= 6 });
      await page.goto(`${site.url}/songs.html#metronome`);
      await page.waitForLoadState("networkidle");
      await p.reach("#offline-status");
      await p.press("#offline-save");
      await page.waitForFunction(() => /^All .* saved/.test(document.querySelector("#offline-status").textContent), null, { timeout: 90000 });
      const names = [];
      const b = await works("A band that was never played before, no connection", "#new", async () => {
        await p.pick("keys", "keys-sound", "Grand piano");
        await p.pick("bass", "bass-sound", "Double bass");
        await p.pick("drums", "groove", "Jazz swing");
        await p.pick("drums", "kit", "Rusty jazz kit");
        await only(p, { chords: true, bass: true, drums: true });
        names.push(await p.text("#band-status"));
      });
      checks.push({ what: b.what, meant: "it plays", said: b.err ?? `level ${b.band.toFixed(3)}${names[0] ? `, ${names[0]}` : ""}`, ok: b.band > 0.01 });
      // Requests that failed because the connection was cut are part of the scene.
      p.errors.splice(0, p.errors.length, ...p.errors.filter((e) => !/fetch|network|ERR_|offline/i.test(e)));
      return checks;
    },
  },
  newpost: {
    says: "Opens the metronome, which saves the site on the device, and the Notes page. Then a new post comes out.",
    options: { guitar: "made" },
    async run(p, { site }) {
      const { page } = p;
      const title = "A post from tomorrow";
      const seen = async () => {
        await page.goto(`${site.url}/notes.html`);
        await page.waitForLoadState("networkidle");
        return (await page.locator("body").textContent()).includes(title);
      };
      await p.reach("#offline-status");
      await page.waitForFunction(() => /app is saved/i.test(document.querySelector("#offline-status").textContent), null, { timeout: 20000 });
      const before = await seen();
      site.change("/assets/js/posts.js", (text) => text.replace("export const posts = [", `export const posts = [\n  { slug: "tomorrow", title: "${title}", date: "-" },`));
      const after = await seen();
      await page.goto(`${site.url}/post.html?slug=tomorrow`);
      await page.waitForLoadState("networkidle");
      const heading = await page.textContent("#title");
      p.errors.splice(0, p.errors.length, ...p.errors.filter((e) => !/404 for \/posts\/tomorrow/.test(e)));
      return [
        { what: "Notes before the new post", meant: "it is not there", said: before ? "there" : "not there", ok: !before },
        { what: "Notes after the new post", meant: "it is there at once", said: after ? "there" : "not there", ok: after },
        { what: "The page of the new post", meant: title, said: heading, ok: heading === title },
      ];
    },
  },
  twinkle: {
    says: "Reads the Twinkle post: opens every trick and every style, plays them, changes while the music plays, and hears the band.",
    options: { guitar: "made", path: "/post.html?slug=twinkle" },
    async run(p) {
      const { page } = p;
      const checks = [];
      await page.waitForSelector("#tw-map svg");
      const count = Number((await page.textContent("#body")).match(/(\d+) of them/)[1]);
      const many = Number((await page.textContent("#body")).match(/(\d+) styles/)[1]);
      const tricks = new Set();
      const styles = new Set();
      const bad = [];
      for (const deck of await page.locator(".tw-deck").all()) {
        const seen = (await deck.getAttribute("id")) === "tw-styles" ? styles : tricks;
        for (const chip of await deck.locator(".tw-list button").all()) {
          const name = await chip.textContent();
          await chip.click();
          const heading = await deck.locator("h3").textContent();
          if (!heading.endsWith(name)) bad.push(`${name} shows ${heading}`);
          if (!(await deck.locator(".tw-note").count())) bad.push(`${name} has no notes`);
          seen.add(name);
        }
      }
      checks.push({ what: "Tricks to open", meant: `${count}, as the text says`, said: `${tricks.size}`, ok: tricks.size === count });
      checks.push({ what: "Styles to open", meant: `${many}, as the text says`, said: `${styles.size}`, ok: styles.size === many });
      checks.push(none("Every trick and style has its name and its notes", bad));
      const notes = page.locator("#tw-notes");
      const play = notes.locator(".btn").first();
      const loud = async () => {
        await sleep(1200);
        const from = p.room.now;
        await sleep(1500);
        return level(p.room.heard(from), 0, RATE);
      };
      const before = await loud();
      await play.click();
      const during = await loud();
      await notes.locator(".tw-list button", { hasText: "Whole tone" }).click();
      const other = await loud();
      await play.click();
      const after = await loud();
      checks.push({ what: "Play, another trick, Stop", meant: "silence, music, music, silence", said: [before, during, other, after].map((x) => x.toFixed(4)).join(", "), ok: during > 10 * before && other > 10 * before && after < during / 10 });

      // Every style has a band of its own.
      const picker = page.locator("#tw-styles");
      const quiet = [];
      await picker.locator(".tw-row .btn").click();
      for (const chip of await picker.locator(".tw-list button").all()) {
        await chip.click();
        const heard = await loud();
        if (heard < 10 * before || heard < 0.005) quiet.push(`${await chip.textContent()}: ${heard.toFixed(4)}`);
      }
      await picker.locator(".tw-row .btn").click();
      checks.push(none("Every style sounds", quiet));

      // The ranking and the styles lead to the tricks.
      await page.locator("#tw-rank button", { hasText: "Arpeggio" }).click();
      checks.push(same("A touch on Arpeggio in the ranking opens", "Arpeggio", (await notes.locator("h3").textContent()).replace(/^.* of \d+/, "")));
      await picker.locator(".tw-list button", { hasText: "Bebop" }).click();
      await picker.locator(".tw-uses button", { hasText: "flat nine" }).click();
      checks.push(same("A touch on flat nine under Bebop opens", "Flat nine", (await notes.locator("h3").textContent()).replace(/^.* of \d+/, "")));

      // Every trick and every style has an address of its own, and a friend who opens it sees the same thing on the screen.
      const lost = [], seen = new Set();
      const friend = await (await page.context().browser().newContext({ viewport: page.viewportSize() ?? undefined })).newPage();
      for (const deck of ["#tw-chords", "#tw-notes", "#tw-rhythm", "#tw-styles"]) {
        for (const chip of await page.locator(`${deck} .tw-list button`).all()) {
          await chip.click();
          const name = await chip.textContent(), url = page.url();
          if (seen.has(url)) lost.push(`${name} has the address of another one`);
          seen.add(url);
          await friend.goto("about:blank");
          await friend.goto(url);
          const ok = await friend.waitForFunction(([d, n]) => {
            const h = document.querySelector(`${d} .tw-words h3`);
            if (!h || h.lastChild.textContent !== n) return false;
            const b = h.getBoundingClientRect();
            return b.top >= 0 && b.bottom <= innerHeight;
          }, [deck, name], { timeout: 4000 }).then(() => true, () => false);
          if (!ok) lost.push(`${name}: ${url.split("#")[1]}`);
        }
      }
      await friend.context().close();
      checks.push(none(`${seen.size} addresses, opened by a friend`, lost));
      return checks;
    },
  },
  practice: {
    says: "Uses Chops: opens every exercise, plays one in twelve keys and hears the bass change key, comps and hears the chords go away for the player, hides the notes, ticks drills, and takes a band, a lick and a tune to the metronome.",
    options: { guitar: "made", path: "/post.html?slug=practice" },
    async run(p, { site }) {
      const { page } = p;
      const checks = [];
      const book = page.locator("#pb-book");
      await page.waitForSelector("#pb-book .pb-drills");
      const [, count, per] = (await page.textContent("#body")).match(/(\d+) exercises, (\d+) drills/).map(Number);
      const plain = new URL(page.url()).hash;

      // Every exercise: its name, notes with the trick marked, three drills, a band, a lick and two sources. Comping is chords, so it has no lick.
      // Ears starts with the notes hidden.
      const seen = new Set();
      const bad = [];
      for (const part of ["Warm-up", "Changes", "Notes", "Rhythm", "Comping", "Ears", "Songs"]) {
        await book.locator(".pb-parts button", { hasText: part }).click();
        for (const chip of await book.locator(".tw-list button").all()) {
          const name = await chip.textContent();
          await chip.click();
          const say = (why) => bad.push(`${name}: ${why}`);
          if (!(await book.locator("h3").textContent()).endsWith(name)) say("another heading");
          const hider = book.locator(".tw-row button", { hasText: /notes$/ });
          if ((await hider.textContent()) !== (part === "Ears" ? "Show notes" : "Hide notes")) say("the notes start the other way");
          if (part === "Ears") {
            if (await book.locator(".tw-note").count()) say("notes that should be hidden");
            await hider.click();
          }
          if (!(await book.locator(".tw-note.trick").count())) say("no red notes");
          if ((await book.locator(".pb-drills li").count()) !== per) say("not three drills");
          const links = await book.locator(".tw-under a").evaluateAll((all) => all.map((a) => a.getAttribute("href")));
          for (const start of ["songs.html#p=", "songs.html?tune=", ...(part === "Comping" ? [] : ["songs.html?lick="])]) if (!links.some((l) => l.startsWith(start))) say(`no link to ${start}`);
          if (links.filter((l) => l.startsWith("https://")).length !== 2) say("not two sources");
          seen.add(name);
        }
      }
      checks.push({ what: "Exercises to open", meant: `${count}, as the text says`, said: `${seen.size}`, ok: seen.size === count });
      checks.push(none("Every exercise has its name, its notes, three drills and its links", bad));

      // The twelve keys of a 2-5-1 go up a fourth each time: C, F, Bb, Eb. So the first bass note of each key is D, G, C, F.
      await book.locator(".pb-parts button", { hasText: "Changes" }).click();
      await book.locator(".tw-list").getByRole("button", { name: "2-5-1", exact: true }).click();
      const bpm = 116; // the tempo is not on the page: the bars are timed from the sound below
      const from = p.room.now;
      await book.locator(".tw-switch button", { hasText: "12 keys" }).click();
      const says = [];
      const bar = (4 * 60) / bpm;
      // Wait for the first sound, then read the words over the notes in bar 2 and bar 6.
      let zero = null;
      for (let i = 0; i < 100 && zero === null; i++) {
        await sleep(100);
        const x = p.room.heard(from);
        for (let k = 0; k + 480 < x.length; k += 240) if (level(x, k, 480) > 0.01) { zero = k; break; }
      }
      const began = Date.now() - ((p.room.now - from - zero) / RATE) * 1000;
      for (const at of [1.5, 5.5, 9.5]) {
        await sleep(Math.max(0, began + at * bar * 1000 - Date.now()));
        says.push(await book.locator(".tw-now").textContent());
      }
      await sleep(Math.max(0, began + 25.5 * bar * 1000 - Date.now()));
      const x = p.room.heard(from);
      // The bar is measured from the bass itself: the first note of key 1 and of key 2 are 8 bars apart.
      // The vibes and the piano play over the bass, so only the low octaves are heard here: E1 to D#3.
      const low = (at) => range(24).map((i) => 28 + i).reduce((a, m) => (strength(x, RATE, at, 0.4, m) > strength(x, RATE, at, 0.4, a) ? m : a));
      const roots = [0, 1, 2, 3].map((k) => NAMES[low(zero + Math.round((k * 8 * bar + 0.03) * RATE)) % 12]);
      checks.push(same("12 keys of a 2-5-1: the bass at the start of keys 1 to 4", "D, G, C, F", roots.join(", ")));
      checks.push(same("The words over the notes in bars 2, 6 and 10", "Key 1 of 12: listen | Key 1 of 12: your turn | Key 2 of 12: listen", says.join(" | ")));
      await book.locator(".tw-row .btn").click();
      await sleep(600);
      const quiet = p.room.now;
      await sleep(1000);
      checks.push({ what: "Stop", meant: "silence", said: level(p.room.heard(quiet), 0, RATE).toFixed(4), ok: level(p.room.heard(quiet), 0, RATE) < 0.002 });

      // Hide notes stays on for the next exercise, and the chords stay on the screen.
      const shown = async () => `${(await book.locator(".tw-note").count()) ? "notes" : "no notes"}, ${(await book.locator(".tw-chord").count()) ? "chords" : "no chords"}`;
      const hide = (name) => book.getByRole("button", { name, exact: true }).click();
      await hide("Hide notes");
      checks.push(same("Hide notes", "no notes, chords", await shown()));
      await book.locator(".tw-list button").nth(2).click();
      checks.push(same("Hide notes, on the next exercise", "no notes, chords", await shown()));
      await hide("Show notes");
      checks.push(same("Show notes", "notes, chords", await shown()));

      // Comping. A shell of Dm7 is D3, F3, C4. In the four bars of the player nobody plays chords, so F3 and C4 are gone.
      await book.locator(".pb-parts button", { hasText: "Comping" }).click();
      await book.locator(".tw-list").getByRole("button", { name: "Three notes are enough", exact: true }).click();
      const comps = p.room.now;
      await book.locator(".tw-switch button", { hasText: "Answer" }).click();
      const slow = (4 * 60) / 100;
      let start = null;
      for (let i = 0; i < 100 && start === null; i++) {
        await sleep(100);
        const y = p.room.heard(comps);
        for (let k = 0; k + 480 < y.length; k += 240) if (level(y, k, 480) > 0.01) { start = k; break; }
      }
      await sleep((4.5 * slow + 0.5) * 1000);
      const y = p.room.heard(comps);
      await book.locator(".tw-row .btn").click();
      const power = (at, midi) => strength(y, RATE, start + Math.round((at * slow + 0.1) * RATE), 0.5, midi);
      for (const [midi, name] of [[53, "F3"], [60, "C4"]]) {
        const times = power(0, midi) / Math.max(power(4, midi), 1e-9);
        checks.push({ what: `Comping over Dm7: ${name}`, meant: "there when the page plays, gone when it is your turn", said: `${times.toFixed(1)} times as strong`, ok: times > 3 });
      }
      await book.locator("a", { hasText: "Take this band" }).click();
      await page.waitForSelector("#chart .bar");
      checks.push(same("The band for comping", "Dm7 | G7 | Cmaj7 | A7, chords off, bass on", `${text((await chart(p)).slice(0, 4))}, chords ${(await page.getAttribute("#harmony-toggle", "aria-pressed")) === "true" ? "on" : "off"}, bass ${(await page.getAttribute("#bass-toggle", "aria-pressed")) === "true" ? "on" : "off"}`));
      await page.goto(`${site.url}/post.html?slug=practice`);
      await page.waitForSelector("#pb-book .pb-drills");
      await book.locator(".pb-parts button", { hasText: "Changes" }).click();

      // Ticks count in percent and stay after a reload.
      const top = () => page.locator("#pb-progress").innerText().then((t) => t.replace(/\s+/g, " "));
      const first = await book.locator(".tw-list button").first().textContent();
      await book.locator(".tw-list button").first().click();
      for (const i of range(per)) await book.locator(".pb-tick").nth(i).click();
      const all = count * per;
      const want = `${Math.round((100 * per) / all)}% ${per} of ${all} drills done`;
      checks.push({ what: "The drills of the first trick ticked", meant: want, said: await top(), ok: (await top()).startsWith(want) });
      await page.reload();
      await page.waitForSelector("#pb-book .pb-drills");
      checks.push({ what: "After a reload", meant: want, said: await top(), ok: (await top()).startsWith(want) });
      // A picked trick is in the address, so the reload opens it again. A plain link opens the next trick to do.
      const heading = () => book.locator("h3").evaluate((e) => e.lastChild.textContent);
      checks.push(same("The address before a trick is picked", "", plain));
      checks.push(same("The picked trick is in the address", "#sevenths", new URL(page.url()).hash));
      checks.push(same("The reload opens the picked trick again", first, await heading()));
      await page.goto("about:blank");
      await page.goto(`${site.url}/post.html?slug=practice`);
      await page.waitForSelector("#pb-book .pb-drills");
      checks.push(same("A plain link opens the next of the first ten", "Arpeggio", await heading()));
      checks.push(same("A plain link stays plain", "", new URL(page.url()).hash));

      await page.goto("about:blank");
      await page.goto(`${site.url}/post.html?slug=practice#twofive`);
      await page.waitForSelector("#pb-book .pb-drills");
      // The band of the drill in the metronome: the 2-5-1 in twelve keys, 48 bars.
      await book.locator("a", { hasText: "Take this band" }).click();
      await page.waitForSelector("#chart .bar");
      const form = await chart(p);
      checks.push(same("The band in the metronome: bars", 48, form.length));
      checks.push(same("Its first eight bars", "Dm7 | G7 | Cmaj7 | Cmaj7 | Gm7 | C7 | Fmaj7 | Fmaj7", text(form.slice(0, 8))));
      checks.push(same("Its tempo", `${bpm}`, await page.inputValue("#bpm-mini")));

      // The exercise as a lick in the lick book, once.
      const add = async () => {
        await page.goto(`${site.url}/post.html?slug=practice#twofive`);
        await page.waitForSelector("#pb-book .pb-drills");
        await book.locator("a", { hasText: "add it to my licks" }).click();
        await page.waitForSelector("#lick-list details");
        return `${(await p.text("#notice")).trim()} (${await page.locator("#lick-list details").count()})`;
      };
      checks.push(same("Add it to my licks", "Added 2-5-1 to your licks. (1)", await add()));
      checks.push(same("Its chords in the lick book", "Dm7 | G7 | Cmaj7 | Cmaj7", (await page.locator("#lick-list details").first().locator(".lk-over").innerText()).trim()));
      checks.push(same("Add it again", "2-5-1 is in your licks already. (1)", await add()));

      // The song of the drill, with the band and on Solos.
      await page.goto(`${site.url}/post.html?slug=practice#twofive`);
      await page.waitForSelector("#pb-book .pb-drills");
      await book.locator("a", { hasText: "Play How High the Moon" }).click();
      await page.waitForSelector("#chart .bar");
      await page.waitForLoadState("networkidle");
      // How High the Moon in G starts on G major and has 32 bars.
      const moon = await chart(p);
      checks.push(same("Play How High the Moon with the band", "Gmaj7, 32 bars", `${moon[0][0]}, ${moon.length} bars`));
      await page.goto(`${site.url}/post.html?slug=practice#twofive`);
      await page.waitForSelector("#pb-book .pb-drills");
      await book.locator("a", { hasText: "Find a solo on it" }).click();
      await page.waitForSelector(".tune[open]");
      checks.push(same("Find a solo on it", "How High the Moon", await p.text(".tune[open] .name")));

      // The cookbook leads to the drills of the trick that is open there.
      await page.goto(`${site.url}/post.html?slug=twinkle`);
      await page.waitForSelector("#tw-map svg");
      await page.locator("#tw-notes .tw-list button", { hasText: "Whole tone" }).click();
      await page.locator("#tw-notes .tw-practice").click();
      await page.waitForSelector("#pb-book .pb-drills");
      checks.push(same("Practice it, under Whole tone in the cookbook", "Whole tone", await book.locator("h3").evaluate((e) => e.lastChild.textContent)));
      return checks;
    },
  },
  minutes: {
    says: "Practices for some minutes with Chops: picks 5 minutes, follows the clock, hears the band stop when the time is over, says how it went, closes the page in the middle, and comes back on the next days. The waiting is real for the first seconds, then the clock of the computer is moved.",
    options: { guitar: "made", path: "/about.html" },
    async run(p, { site }) {
      const { page } = p;
      const checks = [];
      const room = page.locator("#pb-room");
      // The clock of the computer, moved forward. Sound and timers stay real.
      let ahead = 0;
      await page.context().addInitScript(() => {
        const Real = Date;
        const by = () => Number(window.__ahead ?? localStorage.getItem("playerAhead") ?? 0);
        window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + by()); } static now() { return Real.now() + by(); } };
      });
      const move = (seconds) => page.evaluate((ms) => { window.__ahead = ms; localStorage.setItem("playerAhead", ms); }, (ahead += seconds * 1000));
      const open = async () => { await page.goto("about:blank"); await page.goto(`${site.url}/post.html?slug=practice`); await page.waitForSelector("#pb-room .pb-go"); };
      const press = (name) => room.getByRole("button", { name, exact: true }).click();
      const plan = () => room.locator(".pb-plan li").evaluateAll((all) => all.map((li) => ({ minutes: parseInt(li.children[0].textContent, 10), name: li.children[1].firstChild.textContent, why: li.children[2].textContent })));
      const clock = async () => { const [m, s] = (await room.locator(".pb-clock").textContent()).split(":").map(Number); return 60 * m + s; };
      const heading = () => room.locator("h3").evaluate((e) => e.lastChild.textContent);
      const about = (what, meant, said, by) => checks.push({ what, meant: `${meant} seconds`, said: `${said} seconds`, ok: Math.abs(said - meant) <= by });
      await open();

      for (const m of [5, 10, 20, 30]) {
        await press(`${m} min`);
        const steps = await plan();
        checks.push(same(`${m} minutes: the minutes of its drills, and every drill once`, `${m}, yes`, `${steps.reduce((a, s) => a + s.minutes, 0)}, ${new Set(steps.map((s) => s.name)).size === steps.length ? "yes" : "no"}`));
      }
      await press("5 min");
      const first = await plan();
      await press("Practice for 5 minutes");
      checks.push(same("The first drill", first[0].name, await heading()));
      const began = await clock();
      about("The clock at the start", first[0].minutes * 60, began, 1);
      await sleep(6000);
      about("The clock after 6 real seconds", began - 6, await clock(), 1);
      await press("Pause");
      const held = await clock();
      await sleep(2500);
      about("The clock in a pause", held, await clock(), 0);
      await press("Go on");

      // The band plays. Then the time is over, and the band ends its round of 8 bars before it stops.
      await press("Play");
      await sleep(2500);
      const loud = p.room.now;
      await sleep(1500);
      checks.push({ what: "The band in the drill", meant: "sound", said: level(p.room.heard(loud), 0, RATE).toFixed(4), ok: level(p.room.heard(loud), 0, RATE) > 0.005 });
      await move(first[0].minutes * 60);
      await sleep(700);
      checks.push(same("The time is over", "Time's up. How did it go?", await room.locator(".pb-over").textContent()));
      checks.push(same("The band goes on to the end of its round", "Stop", await room.locator(".tw-row .btn").textContent()));
      await room.getByRole("button", { name: "Play", exact: true }).waitFor({ timeout: 25000 }).catch(() => {});
      await sleep(1200);
      const quiet = p.room.now;
      await sleep(1000);
      checks.push({ what: "After the round", meant: "silence", said: level(p.room.heard(quiet), 0, RATE).toFixed(4), ok: level(p.room.heard(quiet), 0, RATE) < 0.002 });

      await press("That went well");
      checks.push(same("The second drill", first[1].name, await heading()));
      await move(first[1].minutes * 60);
      await press("Not yet");
      const end = (await room.innerText()).replace(/\s+/g, " ");
      checks.push(same("How it went", "5 minutes, 2 drills", await heading()));
      checks.push(same("When they come back", "Comes back in 2 days | Comes back tomorrow", (await plan()).map((s) => s.why).join(" | ")));
      checks.push({ what: "The week", meant: "1 of the last 7 days", said: end, ok: end.includes("1 of the last 7 days") });
      const top = (await page.locator("#pb-progress").innerText()).replace(/\s+/g, " ");
      checks.push({ what: "Only the drill that went well is ticked", meant: "1 of 141 drills done", said: top, ok: top.includes("1 of 141 drills done") });

      // A song opens beside the page. Then the page is closed in the middle, and opened again.
      await press("Practice more");
      await press("20 min");
      await press("Practice for 20 minutes");
      for (let i = 0; i < 4; i++) await press("Skip");
      const [tab] = await Promise.all([page.context().waitForEvent("page"), room.locator(".pb-links a").first().click()]).catch(() => [null]);
      await tab?.waitForSelector("#chart .bar").catch(() => {});
      checks.push(same("The song opens with its chart, in its own tab", "songs.html", tab ? new URL(tab.url()).pathname.slice(1) : "nothing"));
      await tab?.close();
      const song = await heading();
      await move(60);
      await sleep(5600);
      const left = await clock();
      await open();
      await press("Go on where you stopped");
      checks.push(same("After a reload: the same drill", song, await heading()));
      about("After a reload: the same time on the clock", left, await clock(), 5);
      await press("Stop here");

      // The next day the one that did not work is first. The day after, the one that did.
      await move(86400);
      await open();
      await press("5 min");
      let again = await plan();
      checks.push(same("The next day", `${first[1].name}, It's time for this one again`, `${again[0].name}, ${again[0].why}`));
      checks.push(same("The next day, the one that went well", "not there", again.some((s) => s.name === first[0].name && s.why !== "New") ? "there" : "not there"));
      await press("Practice for 5 minutes");
      await press("That went well");
      await press("Stop here");
      checks.push({ what: "Two days", meant: "2 days in a row", said: await room.locator(".pb-week").innerText().then((t) => t.replace(/\s+/g, " ")), ok: (await room.locator(".pb-week").innerText()).includes("2 days in a row") });
      await move(86400);
      await open();
      again = await plan();
      checks.push(same("Two days later", `${first[0].name}, It's time for this one again`, `${again[0].name}, ${again[0].why}`));
      return checks;
    },
  },
  solos: {
    says: "Solos: comes from a recording, looks for a tune, a player and an instrument, reads the links, plays the tune with the band and comes back.",
    options: { guitar: "made", path: "/transcribe.html" },
    async run(p, { site }) {
      const { page } = p;
      const checks = [];
      const names = () => page.locator(".tune summary .name").allInnerTexts();
      await page.getByRole("link", { name: /^Find a solo to learn/ }).click();
      await page.waitForSelector(".tune");
      checks.push(same("The link on Recordings opens", "Solos", await p.text("h1")));

      // Coleman Hawkins recorded Body and Soul on 11 October 1939, in D flat.
      await page.fill("#search", "body and soul");
      checks.push(same("Search: body and soul", "Body and Soul", (await names()).join(", ")));
      const hawk = page.locator(".solo", { hasText: "Coleman Hawkins" });
      const said = await hawk.innerText();
      checks.push(same("Hawkins, the year and key", "1939, Db major", `${said.match(/\b1\d{3}\b/)?.[0]}, ${said.match(/[A-G]b? major/)?.[0]}`));
      const hrefs = await hawk.locator("a").evaluateAll((all) => all.map((a) => `${a.textContent}: ${a.href}`));
      const wrong = ["Score: https://jazzomat.hfm-weimar.de/dbformat/synopsis/scores/ColemanHawkins_BodyAndSoul_FINAL.pdf", "MIDI: https://jazzomat.hfm-weimar.de/dbformat/synopsis/midi/ColemanHawkins_BodyAndSoul_FINAL.mid"].filter((h) => !hrefs.includes(h));
      checks.push(none("Hawkins, score and MIDI", wrong));
      const [tab] = await Promise.all([page.context().waitForEvent("page"), hawk.getByRole("link", { name: /^Score/ }).click()]);
      checks.push(same("The score opens in a tab of its own", "yes", tab !== page && page.url().includes("solos.html") ? "yes" : "no"));
      await tab.close();

      // Donna Lee is on the changes of Indiana, Ko-Ko on Cherokee.
      await page.fill("#search", "parker");
      for (const [tune, base] of [["Donna Lee", "Indiana"], ["Ko-Ko", "Cherokee"]]) {
        const box = page.locator(".tune", { has: page.locator("summary", { hasText: base }) });
        await box.locator("summary").click();
        checks.push(same(`${tune} stands under ${base}`, "yes", (await box.locator(".solo").allInnerTexts()).some((t) => t.includes(tune)) ? "yes" : "no"));
      }
      await page.fill("#search", "");
      await page.locator("#instrument").selectOption({ label: "guitar" });
      await page.evaluate(() => document.querySelectorAll(".tune").forEach((d) => (d.open = true)));
      const others = (await page.locator(".solo strong").allInnerTexts()).filter((t) => !/, guitar/.test(t));
      checks.push(none("Guitar only", others));
      await page.locator("#instrument").selectOption("");
      await page.check("#all");
      checks.push(same("With the tunes that have no solo: the top 100 and 9 more", "109", String((await names()).length)));
      // A friend opens the address and sees the same list.
      await page.uncheck("#all");
      await page.fill("#search", "parker");
      await page.locator("#instrument").selectOption({ label: "alto sax" });
      const cherokee = page.locator(".tune", { has: page.locator("summary", { hasText: "Cherokee" }) });
      await cherokee.locator("summary").click();
      await sleep(500);
      const friend = await (await page.context().browser().newContext({ viewport: page.viewportSize() ?? undefined })).newPage();
      await friend.goto(page.url());
      await friend.waitForSelector(".tune[open]");
      const list = (pg) => pg.locator(".tune summary .name").allInnerTexts();
      checks.push(same("The address, opened by a friend", `parker, alto sax, open: Cherokee; ${(await names()).join(", ")}`,
        `${await friend.inputValue("#search")}, ${await friend.locator("#instrument option:checked").innerText()}, open: ${(await friend.locator(".tune[open] .name").allInnerTexts()).map((t) => t.split(" ")[0]).join(", ")}; ${(await list(friend)).join(", ")}`));
      await friend.context().close();
      await page.locator("#instrument").selectOption("");
      await page.fill("#search", "");
      await sleep(500);
      checks.push(same("The address with no filter", "/solos.html", new URL(page.url()).pathname + new URL(page.url()).search + new URL(page.url()).hash));
      await page.check("#all");
      await page.fill("#search", "xylophone polka");
      checks.push(same("A search with no result", "Nothing found. Try another name.", await p.text("#count")));

      // The 15 tunes of the list "My Standards", each with a solo on it.
      const wanted = ["All of Me", "Anthropology", "Autumn Leaves", "Blue Monk", "Days of Wine and Roses", "I Got Rhythm", "Maiden Voyage", "Manhã de Carnaval", "Night in Tunisia", "Oleo", "So What", "Softly", "Stella", "There Will Never Be Another You", "Wave"];
      await page.fill("#search", "");
      await page.uncheck("#all");
      await page.getByLabel("My standards only").check();
      const mine = await names();
      checks.push(same("My standards only", "15 tunes, none missing", `${mine.length} tunes, ${wanted.filter((w) => !mine.some((n) => n.startsWith(w))).join(", ") || "none"} missing`));
      const empty = [], noMidi = [];
      for (const box of await page.locator(".tune").all()) {
        await box.locator("summary").click();
        if (!(await box.locator(".solo a").count())) empty.push(await box.locator(".name").innerText());
        if (!(await box.locator(".solo a", { hasText: "MIDI" }).count())) noMidi.push(await box.locator(".name").innerText());
      }
      checks.push(none("My standards without a link to a solo", empty));
      checks.push(none("My standards without a solo that has a MIDI file", noMidi));
      // Wes Montgomery recorded Days of Wine and Roses in April 1963, for Boss Guitar.
      const wes = await page.locator(".solo", { hasText: "Wes Montgomery" }).innerText();
      checks.push(same("Wes Montgomery, the year, record and link", "yes", /1963/.test(wes) && /Boss Guitar/.test(wes) && /Video of the transcription/.test(wes) ? "yes" : wes));
      // Oleo has no chart of its own: the band plays rhythm changes in B flat. So What starts on D minor.
      for (const [tune, first] of [["Oleo", "B♭6"], ["So What", "D–7"]]) {
        await page.goto(`${site.url}/solos.html`);
        await page.fill("#search", tune);
        await page.locator(".tune", { has: page.locator(".name", { hasText: tune }) }).getByRole("link", { name: "Play this tune with the band" }).click();
        await page.waitForSelector("#pane-neck:not([hidden])");
        checks.push(same(`${tune} with the band starts on`, first, await page.locator("#chart .ch").first().innerText()));
      }
      // The solos on the tune are in the song too. Miles Davis plays the first one on the record.
      await page.click('[data-open="solos"]');
      checks.push(same("The solos of So What, beside its chart", true, (await page.innerText("#solo-rows")).includes("Miles Davis")));
      await page.goto(`${site.url}/solos.html`);

      // The tune with the band, and back. Body and Soul in D flat starts on E flat minor.
      await page.fill("#search", "body and soul");
      await page.getByRole("link", { name: "Play this tune with the band" }).click();
      await page.waitForSelector("#pane-neck:not([hidden])");
      checks.push(same("The song is open to play along", "Body and Soul, On the neck", `${await page.innerText("#name")}, ${await page.innerText("#side-name")}`));
      await page.goBack();
      await page.waitForSelector(".tune");

      // An old link to the metronome page opens the same thing here.
      await page.goto(`${site.url}/metronome.html?tune=top-body-and-soul`);
      await page.waitForURL(/songs\.html/);
      await page.waitForSelector("#chart .bar");
      const form = await chart(p);
      checks.push(same("The band has the tune", "Ebm7, 32 bars", `${form[0][0]}, ${form.length} bars`));
      await p.tempo(120);
      await p.pick("countin", "countin", "1 bar");
      await only(p, { bass: true });
      await p.pick("bass", "bass-style", "Roots");
      const { x, at } = await hearBars(p, { bpm: 120, bars: 4 });
      checks.push(same("The bass, bars 1 to 4", "Eb Eb Db F", range(4).map((i) => NAMES[bassNote(x, RATE, at(i * 4) + 0.05 * RATE, 0.4) % 12]).join(" ")));
      const old = [];
      for (const [from, want] of [["", "Metronome"], ["#listen", "Metronome, Check my solo"], ["#licks", "My licks"], ["#tune", "the list"]]) {
        await page.goto("about:blank");
        await page.goto(`${site.url}/metronome.html${from}`);
        await page.waitForURL(/songs\.html/);
        await sleep(300);
        const said = (await page.isVisible("#finder")) ? "the list" : [await p.text("#name"), ...((await page.isVisible("#side-name")) ? [await p.text("#side-name")] : [])].join(", ");
        if (said !== want) old.push(`${from || "the plain address"} opens ${said}`);
      }
      checks.push(none("The other old addresses", old));
      return checks;
    },
  },
  phone: {
    says: "The site on a phone, with a finger: the header, the notes as a list, the circles, the fields, the next trick, the piano, and the phone on its side.",
    options: { guitar: "made", path: "/index.html" },
    async run(p, { site }) {
      const checks = [];
      const phone = await p.page.context().browser().newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });
      const page = await phone.newPage();
      page.setDefaultTimeout(15000);
      page.on("pageerror", (e) => p.errors.push(e.message));
      const open = async (name) => {
        await page.goto(`${site.url}/${name}`);
        await page.waitForLoadState("load");
        await sleep(500);
      };
      const inView = (sel) => page.locator(sel).evaluateAll((all) => all.filter((e) => { const b = e.getBoundingClientRect(); return b.width && b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth; }).length);
      const heads = [], fields = [], links = [];
      for (const name of ["index.html", "notes.html", "post.html?slug=twinkle", "post.html?slug=practice", "about.html", "listening.html", "songs.html#metronome", "transcribe.html", "solos.html", "songs.html#top-body-and-soul"]) {
        await open(name);
        const r = await page.evaluate(() => {
          const box = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top].map(Math.round).join(","); };
          const size = (e) => parseFloat(getComputedStyle(e).fontSize);
          return {
            head: `name ${box(document.querySelector(".name-tab"))}, menu ${box(document.querySelector(".menu a"))}`,
            // An iPhone zooms into a field with text under 16 px.
            fields: [...document.querySelectorAll('input:not([type="range"], [type="checkbox"], [type="file"]), select, textarea')].filter((e) => size(e) < 16).map((e) => e.id || e.tagName),
            links: [...document.querySelectorAll(".menu a, .name-tab, .back a, a.back")].filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.textContent),
          };
        });
        heads.push(r.head);
        fields.push(...r.fields.map((x) => `${name} ${x}`));
        links.push(...r.links.map((x) => `${name} ${x}`));
      }
      checks.push(same("Places of the header on 10 pages", 1, new Set(heads).size));
      checks.push(none("Fields that do not zoom the page", fields), none("Links of the header are high enough for a finger", links));

      await open("index.html");
      checks.push(same("Circles on the first screen", 3, await inView(".stone")));
      for (const [title, heading] of [["Chops", "Chops"], ["The Data-Driven Jazz Cookbook", "The Data-Driven Jazz Cookbook"], ["Solos by great players", "Solos"]]) {
        await open("notes.html");
        await page.locator("#list").getByRole("link", { name: title }).tap();
        await page.waitForFunction((h) => document.querySelector("h1").textContent === h, heading).catch(() => {});
        checks.push(same(`"${title}" in the list of notes`, heading, await page.textContent("h1")));
      }

      await open("post.html?slug=twinkle");
      for (const deck of ["#tw-chords", "#tw-notes", "#tw-rhythm", "#tw-styles"]) {
        const next = page.locator(`${deck} .tw-under > .btn`);
        const name = (await next.textContent()).replace("Next: ", "");
        await next.tap();
        await page.waitForFunction((d) => { const b = document.querySelector(`${d} .tw-words h3`).getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }, deck, { timeout: 5000 }).catch(() => {});
        const title = await page.locator(`${deck} .tw-words h3`).evaluate((e) => e.lastChild.textContent);
        checks.push(same(`Next in ${deck}: the name is on the screen`, `${name}, 1`, `${title}, ${await inView(`${deck} .tw-words h3`)}`));
      }

      await open("transcribe.html");
      await page.waitForFunction(() => document.querySelector("#title").textContent.includes("ii-V-I"));
      await page.locator("#piano").scrollIntoViewIfNeeded();
      const keys = await page.locator("#piano").boundingBox();
      for (const [note, x, y] of [["C2", 4, keys.height / 2 - 8], ["C5", 6, keys.height - 8], ["C7", keys.width - 6, keys.height - 8]]) {
        await page.locator("#piano").tap({ position: { x, y } });
        checks.push(same(`The piano in two rows, the key ${note}`, `Played ${note}`, await page.textContent("#heard")));
      }

      await page.setViewportSize({ width: 844, height: 340 });
      await open("index.html");
      checks.push(same("Circles on the first screen, the phone on its side", 3, await inView(".stone")));
      checks.push(same("The words about the site, the phone on its side", "seen", await page.locator(".intro").evaluate((e) => { const b = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(120, b.top + 14)) ? "seen" : "covered"; })));
      await open("notes.html");
      checks.push(same("Notes on the first screen, the phone on its side", 2, await inView("#list a")));
      await phone.close();
      return checks;
    },
  },
  look: {
    says: "The look of the tools: one red button on the metronome, the words behind every ?, and the waveform of Transcribe on the first screen of a laptop.",
    options: { guitar: "made", path: "/songs.html#metronome" },
    async run(p, { site }) {
      const { page } = p;
      const checks = [];
      await page.setViewportSize({ width: 1440, height: 800 });
      const red = () => page.evaluate(() => [...document.querySelectorAll("main button, .dock button")].filter((b) => b.offsetParent && getComputedStyle(b).backgroundColor === "rgb(255, 59, 31)").map((b) => b.textContent.trim()).join(", "));
      await page.mouse.move(2, 400);
      checks.push(same("Red buttons before the first beat", "Play", await red()));
      await page.locator("#start").click();
      await page.mouse.move(2, 400);
      await sleep(300);
      checks.push(same("Red buttons while it plays", "", await red()));
      await page.locator("#start").click();

      // Every ? on the page, in every panel: closed, open with words, closed again.
      const wrong = [];
      let count = 0;
      const press = async () => {
        for (const q of await page.locator(".q").all()) {
          if (!(await q.isVisible())) continue;
          const name = await q.getAttribute("aria-label"), words = page.locator(`[id="${await q.getAttribute("aria-controls")}"]`);
          const before = await words.isVisible();
          await q.click();
          const said = (await words.isVisible()) ? await words.innerText() : "";
          await q.click();
          if (before || said.length < 10 || (await words.isVisible())) wrong.push(`${name}: "${said}"`);
          count++;
        }
      };
      // In a song every panel is there. The click has the rest of them in its own place.
      await page.goto(`${site.url}/songs.html#top-body-and-soul`);
      await page.waitForSelector("#chart .bar");
      for (const pane of ["neck", "band", "practice", "check", "licks", "solos", "more"]) {
        await page.click(`#opens [data-open="${pane}"]`);
        await page.evaluate(() => document.querySelectorAll(".side details").forEach((e) => (e.open = true)));
        await press();
        for (const chip of await page.locator(".pane:not([hidden]) [data-chip]").all()) {
          await chip.click();
          await page.evaluate(() => document.querySelectorAll(".side .panel details").forEach((e) => (e.open = true)));
          await press();
        }
      }
      checks.push(none(`${count} times a ? opened and closed`, wrong));
      checks.push(same("Every ? was there to press", 0, await page.locator(".q").count().then((n) => Math.max(0, n - count))));

      await page.goto(`${site.url}/transcribe.html`);
      await page.waitForFunction(() => document.querySelector("#title").textContent.includes("ii-V-I"));
      const at = await page.evaluate(() => { const b = (s) => document.querySelector(s).getBoundingClientRect(); return { wave: b("#wave").bottom, dock: b(".dock").top }; });
      checks.push(same("The whole waveform on a laptop, above the bar with Play", "yes", at.wave < at.dock ? "yes" : `ends at ${Math.round(at.wave)}, the bar starts at ${Math.round(at.dock)}`));
      const plain = await page.locator("#colGet a").evaluateAll((all) => all.filter((a) => !getComputedStyle(a).textDecorationLine.includes("underline")).map((a) => a.textContent));
      checks.push(none("Download links that look like plain text", plain));
      return checks;
    },
  },
  pages: {
    says: "Every page of the site, on a computer and in a window as small as a phone's: it opens, its links work, nothing sticks out.",
    options: { guitar: "made", path: "/index.html" },
    async run(p, { site }) {
      const { page } = p;
      const checks = [];
      const all = ["index.html", "notes.html", "post.html?slug=soon-1", "post.html?slug=twinkle", "post.html?slug=practice", "about.html", "listening.html", "songs.html#metronome", "transcribe.html", "solos.html", "songs.html"];
      const links = new Set();
      for (const [w, h, word] of [[1180, 900, "computer"], [390, 844, "phone size"]]) {
        await page.setViewportSize({ width: w, height: h });
        const bad = [];
        for (const name of all) {
          await page.goto(`${site.url}/${name}`);
          await page.waitForLoadState("load");
          await sleep(700);
          const r = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, words: document.body.innerText.trim().length, links: [...document.querySelectorAll("a[href]")].map((a) => new URL(a.getAttribute("href"), location.href).href) }));
          if (r.wide > 1) bad.push(`${name} is ${r.wide} px too wide`);
          if (r.words < 20) bad.push(`${name} is empty`);
          r.links.filter((l) => l.startsWith(site.url)).forEach((l) => links.add(l.split("#")[0]));
        }
        checks.push(none(`${all.length} pages, ${word}`, bad));
      }
      // The way to Solos: Notes in the menu of every page, then the ring on the vinyl, or the list on a phone. And the bar on Recordings.
      for (const [w, h, word] of [[1180, 900, "computer"], [390, 844, "phone size"], [320, 640, "smallest phone"]]) {
        await page.setViewportSize({ width: w, height: h });
        const lost = [], over = [];
        for (const name of all) {
          await page.goto(`${site.url}/${name}`);
          await page.waitForLoadState("load");
          const r = await page.evaluate(() => {
            const box = (e) => e.getBoundingClientRect();
            const menu = document.querySelector("nav.menu"), m = box(menu), items = [...menu.querySelectorAll("a")].map(box);
            const hits = (b) => b.width > 0 && b.left < m.right - 1 && b.right > m.left + 1 && b.top < m.bottom - 1 && b.bottom > m.top + 1;
            const others = [...document.querySelectorAll(".name-tab, .chip-link, h1, .back, .stone, .dial, .sleeve")].filter((e) => hits(box(e))).map((e) => e.className || e.tagName);
            const cut = items.some((b, i) => b.left < 0 || b.right > innerWidth || (i && b.left < items[i - 1].right + 3));
            return { others, cut, wide: document.documentElement.scrollWidth - innerWidth };
          });
          if (r.others.length) over.push(`${name}: ${r.others}`);
          if (r.cut || r.wide > 1) over.push(`${name}: the menu does not fit`);
          await page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "Notes" }).click();
          await page.waitForSelector(".trk", { timeout: 5000 }).catch(() => lost.push(name));
          // A person on a computer has no list. The keyboard opens the ring, and further down the mouse does.
          if (w > 640) await page.locator('.trk[href="solos.html"]').press("Enter");
          else await page.locator("#list").getByRole("link", { name: /^Solos/ }).click();
          await page.waitForSelector(".tune", { timeout: 5000 }).catch(() => lost.push(name));
        }
        checks.push(none(`Solos through Notes, from ${all.length} pages, ${word}`, lost));
        checks.push(none(`The menu covers nothing and fits, ${word}`, over));
        // The record turns, so the ring is clicked where its words are at that moment.
        await page.goto(`${site.url}/notes.html`);
        await page.waitForSelector(".trk");
        const at = await page.evaluate(() => {
          const r = document.querySelector('.trk[href="solos.html"] .band').getBoundingClientRect(), k = r.width / (2 * 262);
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 - 262 * k };
        });
        await page.mouse.click(at.x, at.y);
        await page.waitForSelector(".tune", { timeout: 5000 }).catch(() => {});
        checks.push(same(`The Solos ring on the vinyl, ${word}`, "Solos", await p.text("h1")));
        await page.goto(`${site.url}/transcribe.html`);
        const bar = page.getByRole("link", { name: /^Find a solo to learn/ });
        const seen = await bar.evaluate((e) => { const b = e.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; });
        await bar.click();
        await page.waitForSelector(".tune");
        checks.push(same(`Solos from Recordings, seen without scrolling, ${word}`, "yes, Solos", `${seen ? "yes" : "no"}, ${await p.text("h1")}`));
      }
      const dead = [];
      for (const l of links) if ((await page.request.get(l)).status() !== 200) dead.push(l.replace(site.url, ""));
      checks.push(none(`${links.size} links inside the site`, dead));
      await page.goto(`${site.url}/songs.html#metronome`);
      await page.waitForLoadState("networkidle");
      const small = await page.evaluate(() => [...document.querySelectorAll(".dock button, .chip, .sw")].filter((b) => b.offsetParent && (b.offsetHeight < 24 || b.offsetWidth < 24)).map((b) => b.id || b.textContent));
      checks.push(none("Main buttons at phone size", small, "all at least 24 px"));
      // Today is gone. A saved link to it, or to a step of it, still leads to something a person can use.
      await page.goto("about:blank");
      await page.goto(`${site.url}/songs.html#today`);
      checks.push(same("An old link to Today opens the list of songs", "yes, Jam Notes About", `${(await page.getByPlaceholder(/song|title/i).first().isVisible().catch(() => false)) ? "yes" : "no"}, ${(await page.locator("nav.menu a").allTextContents()).join(" ")}`));
      await page.goto("about:blank");
      await page.goto(`${site.url}/songs.html#my-autumn-leaves/roots`);
      await page.waitForSelector("#chart .bar", { timeout: 5000 }).catch(() => {});
      checks.push(same("An old link to a step opens the song", "Autumn Leaves", (await page.title()).split(" | ")[0]));
      // The host of the notes gives 404 for a post that is not written, and the page says so.
      p.errors.splice(0, p.errors.length, ...p.errors.filter((e) => !/404 for \/posts\/soon-1/.test(e)));
      return checks;
    },
  },
};

async function open(p, notes, name = "line.wav") {
  await p.page.setInputFiles("#file", { name, mimeType: "audio/wav", buffer: tones(notes, 0.5) });
  await p.page.waitForFunction((n) => document.querySelector("#title").textContent.includes(n), name);
  await sleep(700);
}

/** A stereo WAV: notes on the left, on the right, and in the middle, all sounding for `seconds`. */
function stereo(seconds, sides, middle) {
  const n = seconds * RATE;
  const b = Buffer.alloc(44 + n * 4);
  tones([60], 0.01).copy(b, 0, 0, 44);
  b.writeUInt32LE(36 + n * 4, 4);
  b.writeUInt16LE(2, 22);
  b.writeUInt32LE(RATE * 4, 28);
  b.writeUInt16LE(4, 32);
  b.writeUInt32LE(n * 4, 40);
  const wave = (m, i) => 5000 * Math.sin((2 * Math.PI * 440 * 2 ** ((m - 69) / 12) * i) / RATE);
  for (let i = 0; i < n; i++) sides.forEach((s, c) => b.writeInt16LE(Math.round([...s, ...middle].reduce((a, m) => a + wave(m, i), 0)), 44 + i * 4 + c * 2));
  return b;
}
