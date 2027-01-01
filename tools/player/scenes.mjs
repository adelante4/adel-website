// What the simulated player does, and what a fair page would tell them. Each scene gives a list of checks:
// { what, meant, said, ok }. `meant` comes from the sound that went into the microphone, `said` from the page.
import { compare, sleep } from "./player.mjs";
import { only, write } from "./scenes-band.mjs";
import { RATE } from "./guitar.mjs";
import { findTicks, findBeat, meanSd, secondsAt } from "./person.mjs";
import { zoneOf } from "../../assets/js/metronome/placement.js";
import { pitchAt } from "../../assets/js/metronome/line.js";

const ms = (x) => `${x >= 0 ? "+" : "-"}${Math.abs(x).toFixed(0)} ms`;
const number = (s) => Number(String(s ?? "").replace("−", "-").match(/-?\d+(\.\d+)?/)?.[0] ?? NaN);
const near = (what, meant, said, within) => ({ what, meant: ms(meant), said: Number.isNaN(said) ? "nothing" : ms(said), ok: Math.abs(meant - said) <= within });
/** The coach may say something only when the player did it. */
const claim = (what, findings, pattern, meant) => {
  const said = findings.find((f) => pattern.test(f));
  return { what, meant: meant ? "yes" : "no", said: said ?? "no", ok: Boolean(said) === meant };
};

/** Eighths in phrases of three bars and a bar of rest. Phrases do not all begin on beat 1. `and` is where the second eighth falls. */
export function solo(bars, { from = 2, down = 0, up = 0, lean = null, and = 0.5 } = {}) {
  const line = [];
  for (let bar = from; bar < from + bars; bar++) {
    const inPhrase = (bar - from) % 4;
    if (inPhrase === 3) continue;
    const phrase = Math.floor((bar - from) / 4);
    for (let e = 0; e < 8; e++) {
      const at = inPhrase * 8 + e;
      if (at < phrase % 3 || (inPhrase === 2 && e > 6)) continue;
      const shape = lean ? lean * Math.sin(Math.PI * Math.min(1, at / 22)) ** 2 : 0;
      line.push({ beat: bar * 4 + (e >> 1) + (e % 2 ? and : 0), kind: e % 2 ? "up" : "down", ms: (e % 2 ? up : down) + shape, midi: 55 + ((at * 7 + phrase * 5 + (at >> 2) * 3) % 20) });
    }
  }
  return line;
}

const mean = (played, kind) => meanSd(played.filter((n) => n.kind === kind).map((n) => n.off));

function timing(played, report, { within = 4 } = {}) {
  const c = compare(played, report.points);
  const total = played.length;
  return [
    { what: "Notes on the chart", meant: `${total}`, said: `${c.read}, and ${c.extra} that were not played`, ok: c.read >= total * 0.93 && c.extra <= total * 0.05 },
    { what: "Single notes against the truth", meant: "0 ms off", said: `${ms(c.bias)} on average, ${Math.round(c.within5 * 100)}% within 5 ms`, ok: Math.abs(c.bias) <= 3 && c.within5 >= 0.9 },
    near("Downbeats", mean(played, "down").mean, number(report.cards.Downbeats), within),
    near("Offbeats", mean(played, "up").mean, number(report.cards.Offbeats), within),
  ];
}

const steadySetup = async (p, bpm) => {
  await p.tempo(bpm);
  await p.pick("countin", "countin", "2 bars");
  await p.micOn();
  await sleep(1000);
};

export const scenes = {
  steady: {
    says: "A good player with headphones, a little laid back, no other habit.",
    options: { guitar: "electric" },
    async run(p, { seed }) {
      await steadySetup(p, 120);
      await p.settle();
      const { played } = await p.take({ bpm: 120, countIn: 2 }, solo(24, { down: 20, up: 4 }), { seed });
      const r = await p.report();
      await p.sameDelay();
      return [
        ...timing(played, r),
        claim("Says that phrases lean and come home", r.findings, /lean/, false),
        claim("Says that phrases slide away", r.findings, /slide/, false),
        claim("Says that one beat of the bar is off", r.findings, /^Beat \d/, false),
        claim("Says that the player drifts", r.findings, /every minute/, false),
      ];
    },
  },
  speakers: {
    says: "The same player with speakers: the band comes back into the microphone.",
    options: { guitar: "electric", speakers: true, path: "/songs.html#new" },
    async run(p, { seed }) {
      await steadySetup(p, 120);
      await p.pick("drums", "groove", "Bossa");
      await only(p, { bass: true, drums: true, click: "On" });
      await sleep(1500);
      const { played } = await p.take({ bpm: 120, countIn: 2 }, solo(24, { down: 20, up: 4 }), { seed });
      return timing(played, await p.report());
    },
  },
  swing: {
    says: "Swung eighths over jazz drums. Flatter than the drummer, as on records.",
    options: { guitar: "electric" },
    async run(p, { seed }) {
      await steadySetup(p, 140);
      await p.pick("drums", "groove", "Jazz swing");
      await p.settle();
      const { played } = await p.take({ bpm: 140, countIn: 2 }, solo(24, { down: 15, and: 0.6 }), { seed, human: { sd: 10 } });
      const r = await p.report();
      await p.sameDelay();
      const said = number(r.cards.Swing);
      // The long eighth as it was played: late downbeats make it shorter.
      const share = 0.6 + ((mean(played, "up").mean - mean(played, "down").mean) * 140) / 60000;
      const ratio = share / (1 - share);
      return [near("Downbeats", mean(played, "down").mean, number(r.cards.Downbeats), 4), { what: "Swing ratio", meant: `${ratio.toFixed(2)} to 1`, said: `${said} to 1`, ok: Math.abs(said - ratio) <= 0.1 }];
    },
  },
  rubato: {
    says: "Phrases that lean 70 ms behind the band and come home.",
    options: { guitar: "electric" },
    async run(p, { seed }) {
      await steadySetup(p, 120);
      await p.settle();
      const { played } = await p.take({ bpm: 120, countIn: 2 }, solo(24, { lean: 70 }), { seed, human: { sd: 8 } });
      const r = await p.report();
      await p.sameDelay();
      return [
        ...timing(played, r, { within: 200 }).slice(0, 2),
        claim("Says that phrases lean and come home", r.findings, /lean/, true),
        claim("Says that one beat of the bar is off", r.findings, /^Beat \d/, false),
      ];
    },
  },
  ...Object.fromEntries(
    [["center", "Centered", 0], ["back", "Laid back", 28], ["front", "On top", -18]].map(([id, word, to]) => [
      `sit-${id}`,
      {
        says: `The Sit drill, ${word.toLowerCase()}, played ${ms(to)} from the beat.`,
        options: { guitar: "electric" },
        async run(p, { seed }) {
          await p.tempo(140);
          await p.reach("#sit-target");
          await p.page.locator("#sit-target").getByRole("button", { name: word, exact: true }).click();
          await p.press("#sit-go");
          const ask = p.page.locator("#sit-ask");
          await ask.waitFor();
          await sleep(1000);
          await p.settle(() => ask.getByRole("button", { name: "Measure the delay" }).click());
          const from = p.room.now;
          await ask.getByRole("button", { name: "Start the drill" }).click();
          const ladder = { step: 10, everyBars: 8, rungs: 4 };
          const clock = await p.hearCountIn(from, { bpm: 140, countIn: 2, ladder });
          const line = [];
          for (let b = 8; b < 136; b++) line.push({ beat: b, kind: "down", ms: to, midi: 52 + ((b * 7) % 19) });
          const played = p.play(clock, line, { seed });
          await p.page.locator("#sit-result:not([hidden])").waitFor({ timeout: 90000 });
          const rows = await p.page.locator("#sit-result tbody tr").evaluateAll((all) => all.map((tr) => [...tr.children].map((td) => td.textContent)));
          let held = 0;
          let edge = 0; // steps so near the edge of the zone that either answer is fair
          const checks = rows.map((row, i) => {
            const mine = meanSd(played.filter((n) => Math.floor((n.beat - 8) / 32) === i && (i === 0 || n.beat - 8 - i * 32 >= 4)).map((n) => n.off)).mean;
            const zone = zoneOf(id, Number(row[0]));
            if (mine >= zone.lo && mine <= zone.hi) held++;
            if (Math.min(Math.abs(mine - zone.lo), Math.abs(mine - zone.hi)) <= 3) edge++;
            const said = /ahead|early/.test(row[1]) ? -number(row[1]) : /on the/.test(row[1]) && Number.isNaN(number(row[1])) ? 0 : number(row[1]);
            return near(`Step at ${row[0]} BPM (page: ${row[1]}, ${row[2]})`, mine, said, 4);
          });
          p.keptTime(clock, 135);
          const head = await p.text("#sit-result h3");
          await p.sameDelay();
          return [...checks, { what: "Steps held", meant: `${held} of 4${edge ? `, ${edge} at the edge of the zone` : ""}`, said: head, ok: Math.abs(number(head.match(/(\d) of/)?.[1]) - held) <= edge }];
        },
      },
    ]),
  ),
  ...Object.fromEntries(
    ["electric", "nylon", "acoustic"].map((guitar) => [
      `tune-${guitar}`,
      {
        says: `A written line over ii V I in C, five times, on the ${guitar} guitar.`,
        options: { guitar, path: "/songs.html#new" },
        async run(p, { seed }) {
          await p.type("#write-text", "Dm7 | G7 | Cmaj7 | Cmaj7");
          await p.press("#write-apply");
          await only(p, { chords: true, click: "On" });
          await steadySetup(p, 120);
          await p.settle();
          const written = [[0, 62], [0.5, 65], [1, 69], [1.5, 72], [2, 71], [2.5, 69], [3, 65], [3.5, 64], [4, 65], [4.5, 67], [5, 71], [5.5, 74], [6, 73], [6.5, 71], [7, 67], [7.5, 65], [8, 64], [8.5, 67], [9, 71], [9.5, 67], [10, 64]];
          const line = [0, 1, 2, 3, 4].flatMap((c) => written.map(([b, midi]) => ({ beat: 8 + c * 16 + b, midi, kind: b % 1 ? "up" : "down", ms: 0 })));
          await p.take({ bpm: 120, countIn: 2 }, line, { seed });
          const r = await p.report();
          await p.sameDelay();
          const NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
          const wanted = written.map(([, m]) => NAMES[m % 12]).join(" ");
          const plain = (s) => (s ?? "").replaceAll("♭", "b").replace(/\d/g, "").replaceAll("C#", "Db").replaceAll("F#", "Gb").trim();
          const read = Number(r.chords.match(/(\d+) single notes read/)?.[1] ?? 0);
          // Per bar: Dm7 has D F A C in its first four notes and one more chord tone after; worked out from the line.
          const tones = [[2, 5, 9, 0], [7, 11, 2, 5], [0, 4, 7, 11]];
          const share = tones.map((t, bar) => {
            const mine = written.filter(([b]) => Math.floor(b / 4) === bar);
            return Math.round((mine.filter(([, m]) => t.includes(m % 12)).length / mine.length) * 100);
          });
          return [
            { what: "Notes read", meant: String(line.length), said: String(read), ok: read >= line.length * 0.95 },
            ...share.map((s, i) => ({ what: `Chord tones in bar ${i + 1}`, meant: `${s}%`, said: r.bars[i], ok: Math.abs(number(r.bars[i].match(/(\d+)%/)?.[1]) - s) <= 4 })),
            { what: "The line comes back as a lick", meant: wanted, said: r.lickNames.map(plain).join(" / ") || "nothing", ok: r.lickNames.some((n) => wanted.includes(plain(n)) && plain(n).split(" ").length >= 8) },
          ];
        },
      },
    ]),
  ),
  lick: {
    says: "Adds a lick by playing it once, reads the tab, and saves it.",
    options: { guitar: "electric", path: "/songs.html#licks" },
    async run(p, { seed }) {
      const page = p.page;
      const midi = [62, 65, 69, 72, 71, 67, 65, 62, 64];
      await p.press("#lick-add");
      await page.getByText("Play your lick").waitFor();
      await sleep(1200);
      const clock = { at: (b) => zero + ((b * 60) / 120) * RATE };
      const zero = p.room.now + RATE / 2;
      p.play(clock, midi.map((m, i) => ({ beat: i / 2, midi: m, kind: i % 2 ? "up" : "down" })), { seed, end: zero + 5 * RATE * 0.5 });
      await page.locator("#lick-editor .tab").first().waitFor();
      const NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
      const names = (await page.locator("#lick-editor .tab [aria-label*=string]").evaluateAll((all) => all.map((e) => e.ariaLabel.split(",")[0]))).map((s) => s.replaceAll("♭", "b").replace(/\d/g, ""));
      const wanted = midi.map((m) => NAMES[m % 12]).join(" ");
      const chords = await p.text('#lick-editor .lk-idea[aria-pressed="true"]');
      const checks = [
        { what: "The tab", meant: wanted, said: names.join(" "), ok: names.join(" ") === wanted },
        { what: "The chords it suggests", meant: "Dm7 G7 C, or part of it", said: chords.replace(/\s+/g, " "), ok: /Dm7|G7/.test(chords) },
      ];
      await page.locator("#lick-editor").getByRole("button", { name: /^Save/ }).click();
      await page.locator("#lick-list").getByText(/lick/i).first().waitFor();
      return checks;
    },
  },
  band: {
    says: "No guitar: listens to the metronome and checks it against the numbers on the page.",
    options: { guitar: "made" },
    async run(p) {
      const checks = [];
      const hear = async (what, bpm, seconds, places) => {
        const from = p.room.now;
        await p.page.click("#start");
        await p.until(from + (seconds + 1) * RATE);
        await p.page.click("#start");
        const x = p.room.heard(from);
        const ticks = findTicks(x, RATE, { gap: 0.06 }).filter((t) => t < seconds * RATE);
        const want = places.slice(0, ticks.length).map((s) => ticks[0] + s * RATE);
        const worst = Math.max(...ticks.map((t, i) => Math.abs(t - (want[i] ?? 0)))) / RATE;
        checks.push({ what, meant: `ticks where they belong at ${bpm} BPM`, said: `${ticks.length} ticks, furthest ${(worst * 1000).toFixed(1)} ms off`, ok: ticks.length > 6 && worst < 0.003 });
        await sleep(400);
      };
      const even = (gap) => Array.from({ length: 200 }, (_, i) => i * gap);
      for (const bpm of [63, 120, 208]) {
        await p.tempo(bpm);
        await hear(`${bpm} BPM`, bpm, bpm === 63 ? 8 : 5, even(60 / bpm));
      }
      await p.tempo(100);
      await p.pick("click", "subdiv", "Eighths");
      await hear("Eighths", 100, 5, even(0.3));
      await p.pick("click", "subdiv", "Quarters");
      for (const [id, v] of [["ladder-step", "20"], ["ladder-every", "1"], ["ladder-rungs", "4"]]) await p.choose(`#${id}`, { label: v });
      if ((await p.page.getAttribute("#ladder-toggle", "aria-pressed")) !== "true") await p.press("#ladder-toggle");
      await hear("Tempo ladder, 100 to 160", 100, 8, Array.from({ length: 60 }, (_, b) => secondsAt(b, { bpm: 100, ladder: { step: 20, everyBars: 1, rungs: 4 } })));
      return checks;
    },
  },
  form: {
    says: "The form game: counts the bars and taps where each section starts, with a human hand.",
    options: { guitar: "made", path: "/songs.html#new" },
    async run(p, { seed }) {
      await write(p, "Bbmaj7 G7 | Cm7 F7 | Dm7 G7 | Cm7 F7 | Fm7 Bb7 | Ebmaj7 Edim7 | Dm7 G7 | Cm7 F7");
      await only(p, { chords: true, click: "On" });
      await p.pick("countin", "countin", "1 bar");
      await p.tempo(200);
      const from = p.room.now;
      await p.press("#form-go");
      const left = await p.text("#form-tap-left");
      const choruses = Number(left.match(/(\d+) choruses/)[1]);
      // The first chord hides the last ticks of one bar, so three are enough.
      let beat = null;
      while (!beat) {
        await sleep(30);
        beat = findBeat(findTicks(p.room.heard(from), RATE).slice(0, 3), RATE, 200, { need: 3 });
      }
      const at = (b) => from + beat.at + b * 0.3 * RATE;
      for (let c = 1; c <= choruses; c++) {
        await p.until(at(4 + c * 32) + ((seed % 5) - 2) * 0.01 * RATE);
        await p.page.click("#form-tap-go");
      }
      await p.page.locator("#form-result:not([hidden])").waitFor({ timeout: 40000 });
      const head = await p.text("#form-result h3");
      return [{ what: `Taps at the top of ${choruses} choruses`, meant: "You hear this form", said: head, ok: /You hear this form/.test(head) }];
    },
  },
  transcribe: {
    says: "Opens a recording, slows it to half, moves it up two semitones, and listens to what comes out.",
    options: { guitar: "made", path: "/transcribe.html" },
    async run(p) {
      const notes = [57, 60, 64, 69, 67, 64];
      const wav = tones(notes, 0.5);
      await p.page.setInputFiles("#file", { name: "line.wav", mimeType: "audio/wav", buffer: wav });
      await p.page.waitForFunction(() => /line/.test(document.querySelector("#title").textContent));
      await sleep(800);
      if ((await p.page.getAttribute("#loop", "aria-pressed")) === "true") await p.page.click("#loop");
      const checks = [];
      const listen = async (what, pace, shift) => {
        const from = p.room.now;
        await p.page.click("#play");
        await sleep((notes.length * 500) / pace + 900);
        const x = p.room.heard(from);
        if ((await p.text("#play")) !== "Play") await p.page.click("#play");
        let start = 0;
        while (start < x.length && Math.abs(x[start]) < 0.02) start++;
        const heard = notes.map((_, i) => pitchAt(x, RATE, start + ((i + 0.5) * 0.5 * RATE) / pace)?.midi ?? NaN);
        const off = heard.map((m, i) => m - notes[i] - shift);
        checks.push({ what, meant: notes.map((n) => n + shift).join(" "), said: heard.map((m) => m.toFixed(1)).join(" "), ok: off.every((o) => Math.abs(o) < 0.25) });
      };
      await listen("As recorded", 1, 0);
      await p.page.locator('[data-rate="0.5"]').click();
      await toStart(p);
      await listen("Half speed, same pitch", 0.5, 0);
      await p.page.click("#semUp");
      await p.page.click("#semUp");
      await toStart(p);
      await listen("Half speed, up two semitones", 0.5, 2);
      return checks;
    },
  },
};

export async function toStart(p) {
  await p.page.evaluate(() => document.activeElement?.blur());
  for (let i = 0; i < 6; i++) await p.page.click("#back");
  await sleep(300);
}

/** A WAV of plain tones, `each` seconds long. */
export function tones(midis, each) {
  const n = Math.round(midis.length * each * RATE);
  const b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24);
  b.writeUInt32LE(RATE * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const k = Math.floor(t / each);
    const hz = 440 * 2 ** ((midis[k] - 69) / 12);
    const u = t - k * each;
    const env = Math.min(1, u / 0.01, (each - u) / 0.01);
    b.writeInt16LE(Math.round(9000 * env * (Math.sin(2 * Math.PI * hz * t) + 0.4 * Math.sin(4 * Math.PI * hz * t))), 44 + i * 2);
  }
  return b;
}
