// The band by ear: the simulated player listens to each part alone and checks it against music theory and the words on
// the page. What a bar should hold is written here from chord books and drum books, not taken from the page's code.
import { sleep } from "./player.mjs";
import { RATE } from "./guitar.mjs";
import { findTicks, humanErrors } from "./person.mjs";
import { between, level, strikes, hits, ringing, bassNote, barLength, chordOf } from "./ear.mjs";

const NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const range = (n) => Array.from({ length: n }, (_, i) => i);
const list = (a) => a.join(" ") || "nothing";

/** Opens the write box, types the chords, and uses them. */
export async function write(p, chords) {
  await p.type("#write-text", chords);
  await p.press("#write-apply");
}

/** A chord as the chart writes it, "E♭–7", in the letters of a chord book: "Ebm7". */
export const plainName = (s) => s.replace(/♭/g, "b").replace(/♯/g, "#").replace("Δ7", "maj7").replace("ø7", "m7b5").replace("°7", "dim7").replace("–", "m").replace("7sus", "sus4");

/** Switches parts on and off in the panel Band. */
export async function only(p, { chords = false, bass = false, drums = false, click = "Off" } = {}) {
  for (const [id, on] of [["harmony", chords], ["bass", bass], ["drums", drums]]) {
    const b = p.page.locator(`#${id}-toggle`);
    if (((await b.getAttribute("aria-pressed")) === "true") !== on) await p.press(`#${id}-toggle`);
  }
  await p.pick("click", "click-mode", click);
}

export async function loaded(p) {
  await sleep(300);
  await p.page.waitForFunction(() => !/Loading/.test(document.querySelector("#band-status").textContent), null, { timeout: 30000 });
  await sleep(200);
}

/** Plays some bars and keeps them. Gives the sound from the first bar after the count-in, and where its beats are. */
export async function hearBars(p, { bpm, beats = 4, bars, countIn = 1, steps = 1 }) {
  await loaded(p);
  const from = p.room.now;
  await p.page.click("#start");
  const clock = await p.hearCountIn(from, { bpm, beats, countIn, steps, hands: 0 });
  await p.until(clock.at((countIn + bars) * beats) + 0.12 * RATE);
  await p.page.click("#start");
  const zero = Math.round(clock.at(countIn * beats)) - Math.round(0.1 * RATE);
  const x = p.room.heard(zero);
  await sleep(500);
  return { x, at: (b) => clock.at(countIn * beats + b) - zero, beat: (60 / bpm) * RATE };
}

const slider = (p, id, v) => p.page.locator(`#${id}`).evaluate((e, value) => { e.value = value; e.dispatchEvent(new Event("input", { bubbles: true })); }, String(v));

/** What is struck clearly, out of a row of strikes: more than `share` of the hardest. */
const struck = (row, share = 0.3) => row.flatMap((v, i) => (v > Math.max(...row) * share ? [i] : []));
/** The mean strike at each step of the bar. */
const folded = (row, steps) => range(steps).map((s) => row.filter((_, i) => i % steps === s).reduce((a, b, _, all) => a + b / all.length, 0));

export const bandScenes = {
  click: {
    says: "Every way the metronome can tick: meters, 2 and 4, upbeats, triplets, swing, and tapping the tempo.",
    options: { guitar: "made", path: "/songs.html#new" },
    async run(p, { seed }) {
      const checks = [];
      const rows = async (bpm, beats, steps, bars = 4, ticks = 1) => {
        const { x, at } = await hearBars(p, { bpm, beats, bars, countIn: 2, steps: ticks });
        return strikes(x, RATE, range(bars * beats * steps).map((i) => at(i / steps)));
      };
      await p.pick("countin", "countin", "2 bars");
      await only(p, { click: "On" });
      await p.tempo(180);
      for (const m of ["2/4", "3/4", "4/4", "5/4", "6/8", "7/8"]) {
        await p.pick("click", "meter", m);
        const n = Number(m[0]);
        const row = await rows(180, n, 1, 4);
        const bar = folded(row, n);
        checks.push({ what: `${m}: the loud tick comes every ${n} beats`, meant: "on beat 1", said: `ticks on ${struck(row, 0.05).length} of ${4 * n} beats, loudest on beat ${bar.indexOf(Math.max(...bar)) + 1}`, ok: struck(row, 0.05).length === 4 * n && bar.indexOf(Math.max(...bar)) === 0 });
      }
      await p.pick("click", "meter", "4/4");
      await p.tempo(120);
      // The count-in ticks on the same beats, so its first tick is not beat 1. The bass shows where bar 1 begins.
      await only(p, { bass: true, click: "On" });
      await p.pick("bass", "bass-style", "Roots");
      const where = async (what, choice, want) => {
        await p.pick("click", "clickon", choice);
        await loaded(p);
        const from = p.room.now;
        await p.page.click("#start");
        await sleep(9000);
        await p.page.click("#start");
        const x = p.room.heard(from);
        const beat = RATE / 2;
        const one = hits(between(x, RATE, 0, 150), RATE, { over: 0.4 })[0];
        const ticks = hits(between(x, RATE, 1500, 12000), RATE, { over: 0.2 }).map((t) => (t - one) / beat);
        const got = [...new Set(ticks.filter((b) => b < 7.8).map((b) => 1 + (((Math.round(b * 2) / 2) % 4) + 4) % 4))].sort();
        checks.push({ what, meant: list(want), said: list(got), ok: list(got) === list(want) });
        await sleep(400);
      };
      await where("Ticks on 2 & 4", "2 & 4", [2, 4]);
      await where("Ticks on the downbeat", "Downbeat", [1]);
      await where("Ticks on the upbeats", "&", [1.5, 2.5, 3.5, 4.5]);
      await only(p, { click: "On" });
      await p.pick("click", "clickon", "All");
      await p.pick("click", "subdiv", "Triplets");
      const three = await rows(120, 4, 3, 2, 3);
      checks.push({ what: "Triplets", meant: "3 ticks a beat", said: `${struck(three, 0.05).length / 8} ticks a beat`, ok: struck(three, 0.05).length === 24 });
      await p.pick("click", "subdiv", "Eighths");
      await p.open("feel");
      await slider(p, "swing", 0.665);
      const { x, at, beat } = await hearBars(p, { bpm: 120, bars: 2, countIn: 2, steps: 2 });
      const ups = hits(x, RATE).map((t) => (t - at(0)) / beat).map((b) => b - Math.floor(b + 0.1)).filter((f) => f > 0.1);
      const mid = ups.sort((a, b) => a - b)[ups.length >> 1];
      checks.push({ what: "Swung eighths", meant: "second eighth at 0.67 of the beat", said: `${mid?.toFixed(3)}, ${await p.text("#swing-val")}`, ok: Math.abs(mid - 0.665) < 0.012 });
      await slider(p, "swing", 0.5);
      await p.pick("click", "subdiv", "Quarters");
      await p.open("click");
      await slider(p, "density", 0.5);
      const some = struck(await rows(120, 4, 1, 8), 0.05).length;
      checks.push({ what: "Chance at half", meant: "about half of 32 ticks", said: `${some}`, ok: some >= 8 && some <= 24 });
      await p.press("#freeze");
      const frozen = struck(await rows(120, 4, 1, 6), 0.05);
      const each = range(6).map((b) => frozen.filter((i) => i >> 2 === b).map((i) => i % 4).join());
      checks.push({ what: "Freeze the dice", meant: "the same beats in every bar", said: new Set(each).size === 1 ? "the same beats in every bar" : each.join(" / "), ok: new Set(each).size === 1 });
      await p.press("#freeze");
      await slider(p, "density", 1);
      const spread = async (v) => {
        await slider(p, "humanize", v);
        const r = await hearBars(p, { bpm: 120, bars: 8, countIn: 2 });
        const off = hits(r.x, RATE).map((t) => { const b = (t - r.at(0)) / r.beat; return ((b - Math.round(b)) * 60000) / 120; });
        return Math.max(...off) - Math.min(...off);
      };
      const [strict, loose] = [await spread(0), await spread(0.4)];
      checks.push({ what: "Human feel", meant: "ticks off the grid only when it is on", said: `within ${strict.toFixed(0)} ms, then ${loose.toFixed(0)} ms`, ok: strict <= 4 && loose > 6 });
      await slider(p, "humanize", 0);
      // Taps the tempo with a human hand.
      for (const [bpm, how] of [[92, () => p.press("#tap")], [168, () => p.page.keyboard.press("t")]]) {
        await sleep(3000);
        await p.page.evaluate(() => document.activeElement?.blur());
        const errs = humanErrors(range(8), seed + bpm, { sd: 12 });
        const zero = performance.now() + 200;
        for (let i = 0; i < 8; i++) {
          await sleep(Math.max(0, zero + (i * 60000) / bpm + errs[i] - performance.now()));
          await how();
        }
        const said = Number(await p.page.inputValue("#bpm-mini"));
        checks.push({ what: bpm === 92 ? "Taps on the button" : "Taps with the T key", meant: `${bpm} BPM`, said: `${said} BPM`, ok: Math.abs(said - bpm) <= bpm * 0.03 });
      }
      await p.page.evaluate(() => document.activeElement?.blur());
      const from = p.room.now;
      await p.page.keyboard.press("Space");
      await sleep(1500);
      await p.page.keyboard.press("Space");
      await sleep(600);
      const during = findTicks(p.room.heard(from), RATE).length;
      const after = p.room.now;
      await sleep(1200);
      const quiet = level(p.room.heard(after));
      checks.push({ what: "Space starts and stops", meant: "ticks, then silence", said: `${during} ticks, then ${quiet < 0.001 ? "silence" : "sound"}`, ok: during > 1 && quiet < 0.001 });
      return checks;
    },
  },
  trainers: {
    says: "Gap trainer and trade fours: which bars sound and which are silent.",
    options: { guitar: "made", path: "/songs.html#new" },
    async run(p) {
      const checks = [];
      const bpm = 200;
      await p.tempo(bpm);
      await p.pick("countin", "countin", "1 bar");
      await only(p, { click: "On" });
      const bars = async (n, lo, hi) => {
        const { x, at } = await hearBars(p, { bpm, bars: n });
        const y = between(x, RATE, lo, hi);
        // The end of a bar still rings, so each bar is judged by its hits.
        const row = range(n).map((b) => Math.max(...strikes(y, RATE, range(4).map((i) => at(b * 4 + i)))));
        return row.map((v) => (v > Math.max(...row) * 0.08 ? "x" : "-")).join("");
      };
      const check = (what, meant, said) => checks.push({ what, meant, said, ok: meant === said });
      await p.open("gap");
      if ((await p.page.getAttribute("#pc-gap", "aria-pressed")) !== "true") await p.press("#pc-gap");
      await p.choose("#gap-audible", "2");
      await p.choose("#gap-silent", "2");
      check("Gap 2 and 2, metronome alone", "xx--xx--", await bars(8));
      await p.choose("#gap-audible", "3");
      await p.choose("#gap-silent", "1");
      await p.pick("drums", "groove", "Bossa");
      await only(p, { chords: true, bass: true, drums: true, click: "On" });
      check("Gap 3 and 1, whole band", "xxx-xxx-", await bars(8, 60, 9000));
      await p.press("#pc-gap");
      await only(p, { drums: true, click: "Off" });
      await p.pick("trade", "trade", "Every 4 bars");
      check("Trade fours, drums alone", "xxxx----xxxx", await bars(12));
      await only(p, { drums: true, click: "Auto" });
      const { x, at } = await hearBars(p, { bpm, bars: 8 });
      const ticks = strikes(x, RATE, range(32).map((b) => at(b)));
      check("Trade fours: the metronome in the bars without drums", "16 ticks", `${struck(ticks.slice(16), 0.05).length} ticks`);
      await p.pick("trade", "trade", "Off");
      check("Trade fours off again", "xxxxxxxx", await bars(8));
      return checks;
    },
  },
  meters: {
    says: "Odd meters: the length of the bar, and where kick and snare mark the groups.",
    options: { guitar: "made", path: "/songs.html#new" },
    async run(p) {
      const checks = [];
      await p.pick("countin", "countin", "1 bar");
      await p.pick("drums", "kit", "Synth kit"); // every stroke of it is short and clear
      const starts = (groups) => groups.reduce((a, g) => [...a, a.at(-1) + g], [0]).slice(0, -1);
      for (const [name, groups, bpm] of [["5/8 (3+2)", [3, 2], 220], ["7/8 (2+2+3)", [2, 2, 3], 220], ["7/8 (3+2+2)", [3, 2, 2], 220], ["9/8 (2+2+2+3)", [2, 2, 2, 3], 220], ["11/8 (3+3+3+2)", [3, 3, 3, 2], 220]]) {
        await p.pick("drums", "groove", name);
        await only(p, { drums: true });
        await p.tempo(bpm);
        const beats = groups.reduce((a, b) => a + b);
        const bars = 6;
        const { x, at } = await hearBars(p, { bpm, beats, bars });
        const all = strikes(x, RATE, range(beats * bars).map((i) => at(i)));
        const drum = folded(strikes(between(x, RATE, 40, 450), RATE, range(beats * bars).map((i) => at(i))), beats);
        const got = struck(drum, 0.25);
        const low = strikes(between(x, RATE, 30, 110), RATE, range(beats * bars).map((i) => at(i)));
        checks.push({ what: `${name}: the bar comes round after`, meant: `${beats} eighths`, said: `${barLength(low, 16)} eighths`, ok: barLength(low, 16) === beats });
        checks.push({ what: `${name}: kick and snare`, meant: list(starts(groups).map((s) => s + 1)), said: list(got.map((s) => s + 1)), ok: starts(groups).every((s) => got.includes(s)) && got.length <= groups.length + 1 });
        checks.push({ what: `${name}: a hit on each eighth`, meant: `${beats}`, said: `${struck(folded(all, beats), 0.03).length}`, ok: struck(folded(all, beats), 0.03).length === beats });
      }
      await p.pick("drums", "groove", "5/4 jazz");
      await only(p, { drums: true });
      await p.tempo(180);
      const { x, at } = await hearBars(p, { bpm: 180, beats: 5, bars: 6 });
      const row = strikes(between(x, RATE, 3000, 12000), RATE, range(30).map((i) => at(i)));
      checks.push({ what: "5/4 jazz: cymbals on every beat", meant: "30", said: String(struck(row, 0.1).length), ok: struck(row, 0.1).length === 30 });
      return checks;
    },
  },
  taals: {
    says: "The taals: open bass strokes where the theka has them.",
    options: { guitar: "made", path: "/songs.html#new" },
    async run(p) {
      const checks = [];
      await p.pick("countin", "countin", "1 bar");
      await p.pick("drums", "kit", "Synth kit"); // every stroke of it is short and clear
      // The thekas as in en.wikipedia.org/wiki/Teental and sites.math.washington.edu/~gangolli/Music428Thekas.html.
      const thekas = {
        "Teental (16)": "Dha Dhin Dhin Dha Dha Dhin Dhin Dha Dha Tin Tin Ta Ta Dhin Dhin Dha",
        "Rupak (7)": "Tin Tin Na Dhin Na Dhin Na",
        "Jhaptal (10)": "Dhin Na Dhin Dhin Na Tin Na Dhin Dhin Na",
        "Keharwa (8)": "Dha Ge Na Ti Na Ka Dhin Na",
        "Dadra (6)": "Dha Dhin Na Dha Tin Na",
      };
      for (const [name, theka] of Object.entries(thekas)) {
        const bols = theka.split(" ");
        await p.pick("drums", "groove", name);
        await only(p, { drums: true });
        await p.tempo(180);
        const { x, at } = await hearBars(p, { bpm: 180, beats: bols.length, bars: 3 });
        const steps = range(bols.length * 3).map((i) => at(i));
        const low = folded(strikes(between(x, RATE, 30, 110), RATE, steps), bols.length);
        const open = struck(low, 0.2);
        const want = bols.flatMap((b, i) => (/^(Dh|G)/.test(b) ? [i] : []));
        checks.push({ what: `${name}: open bass strokes on matras`, meant: list(want.map((i) => i + 1)), said: list(open.map((i) => i + 1)), ok: list(open) === list(want) });
        const heard = struck(folded(strikes(x, RATE, steps), bols.length), 0.04).length;
        checks.push({ what: `${name}: a stroke on each matra`, meant: String(bols.length), said: String(heard), ok: heard === bols.length });
      }
      return checks;
    },
  },
  drums: {
    says: "The drum styles: the hits that give each one its name, the swing of the ride, fills and intensity.",
    options: { guitar: "made", path: "/songs.html#new" },
    async run(p) {
      const checks = [];
      await p.pick("countin", "countin", "1 bar");
      await p.pick("drums", "kit", "Synth kit"); // every stroke of it is short and clear
      await p.tempo(120);
      const steps = async (groove, bars, lo, hi, per = 4) => {
        await p.pick("drums", "groove", groove);
        await only(p, { drums: true });
        const { x, at } = await hearBars(p, { bpm: 120, bars });
        return strikes(between(x, RATE, lo, hi), RATE, range(bars * 4 * per).map((i) => at(i / per)));
      };
      const at = (what, row, want, share) => {
        const got = struck(row, share);
        checks.push({ what, meant: list(want.map((s) => 1 + s)), said: list(got.map((s) => 1 + s)), ok: list(got) === list(want) });
      };
      for (const g of ["House", "Techno"]) at(`${g}: kick on the beats`, folded(await steps(g, 3, 30, 110, 2), 8), [0, 2, 4, 6], 0.3);
      for (const [g, want] of [["Boom-bap", [1, 3]], ["Funk", [1, 3]], ["2-step", [1, 3]], ["Halftime", [2]]]) at(`${g}: snare on beats`, folded(await steps(g, 3, 1200, 5000, 1), 4), want, 0.5);
// The kick has a knock in the same range, so steps with a kick may show up too.
      const [stick, kick] = [struck(folded(await steps("Bossa", 3, 1600, 2600, 4), 16), 0.5), struck(folded(await steps("Bossa", 3, 30, 110, 4), 16), 0.3)];
      const clave = [0, 3, 6, 10, 12];
      checks.push({ what: "Bossa: cross-stick, in sixteenths", meant: list(clave.map((s) => s + 1)), said: list(stick.filter((s) => clave.includes(s) || !kick.includes(s)).map((s) => s + 1)), ok: clave.every((s) => stick.includes(s)) && stick.every((s) => clave.includes(s) || kick.includes(s)) });
      // Jazz swing: the short ride note.
      await p.pick("drums", "groove", "Jazz swing");
      await only(p, { drums: true });
      const r = await hearBars(p, { bpm: 120, bars: 8 });
      const ride = hits(between(r.x, RATE, 4000, 15000), RATE, { over: 0.06 }).map((t) => (t - r.at(0)) / r.beat);
      const shorts = ride.filter((b) => Math.floor(b) % 2 === 1).map((b) => b % 1).filter((f) => f > 0.4 && f < 0.85).sort((a, b) => a - b);
      const mid = shorts[shorts.length >> 1];
      checks.push({ what: "Jazz swing: the short ride note", meant: "0.67 of the beat", said: `${mid?.toFixed(3)} (${shorts.length} heard)`, ok: shorts.length >= 12 && Math.abs(mid - 0.667) < 0.025 });
      // Fills come in the fourth bar, and not when they are off.
      const lastBeat = async () => {
        const row = await steps("Boom-bap", 8, 150, 5000, 4);
        return range(8).map((b) => row.slice(b * 16 + 8, b * 16 + 16).reduce((a, v) => a + v, 0));
      };
      const busy = (v) => (v[3] + v[7]) / 2 / ((v[0] + v[1] + v[2] + v[4] + v[5] + v[6]) / 6);
      const on = busy(await lastBeat());
      await p.pick("drums", "groove", "Boom-bap");
      await p.press("#fills-toggle");
      const off = busy(await lastBeat());
      checks.push({ what: "Fills in bars 4 and 8", meant: "busier with fills on", said: `${on.toFixed(2)} times the other bars with fills, ${off.toFixed(2)} without`, ok: on > 1.25 && off < 1.25 });
      const amount = async (v) => {
        await p.pick("drums", "groove", "Funk");
        await slider(p, "intensity", v);
        return struck(await steps("Funk", 6, 0, 0, 4), 0.02).length;
      };
      const [thin, full] = [await amount(0.05), await amount(1)];
      checks.push({ what: "Intensity", meant: "fewer hits at the bottom than at the top", said: `${thin} and ${full}`, ok: thin < full * 0.85 });
      return checks;
    },
  },
  chords: {
    says: "The chords alone: does each bar sound the chord that is written, in many keys, and split bars too?",
    options: { guitar: "made", path: "/songs.html#new" },
    async run(p) {
      const checks = [];
      await p.pick("countin", "countin", "1 bar");
      await p.tempo(120);
      await p.pick("keys", "keys-sound", "Grand piano");
      await p.pick("keys", "comp", "On 1");
      await only(p, { chords: true });
      const verify = async (what, text) => {
        await write(p, text);
        const bars = text.split(" | ");
        const { x, at, beat } = await hearBars(p, { bpm: 120, bars: bars.length });
        const faults = (up) =>
          bars.flatMap((bar, b) =>
            bar.split(" ").flatMap((name, k, names) => {
              const c = chordOf(name);
              const [must, fits] = [c.must, [c.root, ...c.must, ...c.may]].map((notes) => notes.map((n) => (n + up) % 12));
              const [from, seconds] = [at(b * 4 + (k * 4) / names.length) + 0.06 * RATE, (0.8 * beat * 4) / names.length / RATE];
              const ring = ringing(x, RATE, from, seconds);
              const own = ringing(x, RATE, from, seconds, { own: true });
              const missing = must.filter((n) => ring[n] <= 0.12);
              const strange = own.flatMap((v, n) => (v > 0.3 && !fits.includes(n) ? [n] : []));
              return missing.length || strange.length ? [`bar ${b + 1} ${name}: ${missing.length ? `no ${missing.map((n) => NAMES[n])}` : ""}${strange.length ? ` also ${strange.map((n) => NAMES[n])}` : ""}`] : [];
            }),
          );
        const wrong = faults(0);
        // The ear must be able to say no: against a chart a half step higher, every bar is wrong.
        const all = text.split(/ \| | /).length;
        if (faults(1).length < all) wrong.push(`the ear takes ${all - faults(1).length} chords for the ones a half step up`);
        checks.push({ what, meant: "every chord as written", said: wrong.join("; ") || "every chord as written", ok: !wrong.length });
      };
      await verify("Cycle of seventh chords", "C7 | F7 | Bb7 | Eb7 | Ab7 | Db7 | F#7 | B7 | E7 | A7 | D7 | G7");
      await verify("Major, minor, half-diminished, diminished", "Cmaj7 | Am7 | Dm7b5 | G7alt | Cm6 | Bdim7 | Ab6 | Ebm9");
      await verify("Two chords in a bar", "Bbmaj7 G7 | Cm7 F7 | Dm7 G7 | Cm7 F7");
      return checks;
    },
  },
  comping: {
    says: "Every comping rhythm: something plays in each bar, and it is the chord.",
    options: { guitar: "made", path: "/songs.html#new" },
    async run(p) {
      const checks = [];
      await p.pick("countin", "countin", "1 bar");
      await p.pick("keys", "keys-sound", "Grand piano");
      await only(p, { chords: true });
      await write(p, "Dm7 | G7");
      await p.tempo(200);
      const rhythms = (await p.page.locator("#comp button").allTextContents()).map((s) => s.trim());
      const bad = [];
      for (const r of rhythms) {
        await p.pick("keys", "comp", r);
        const { x, at, beat } = await hearBars(p, { bpm: 200, bars: 4 });
        for (let b = 0; b < 4; b++) {
          const c = chordOf(b % 2 ? "G7" : "Dm7");
          // The last eighth may already hold the next chord.
          const ring = ringing(x, RATE, at(b * 4) + 0.03 * RATE, (3.3 * beat) / RATE);
          const strong = ring.flatMap((v, n) => (v > 0.45 ? [n] : []));
          const strange = strong.filter((n) => ![c.root, ...c.must, ...c.may].includes(n));
          if (level(x, at(b * 4), 4 * beat) < 0.002) bad.push(`${r}: bar ${b + 1} is silent`);
          else if (strange.length) bad.push(`${r}: bar ${b + 1} has ${strange.map((n) => NAMES[n])}`);
        }
      }
      checks.push({ what: `${rhythms.length} comping rhythms`, meant: "each plays the chord of the bar", said: bad.join("; ") || "each plays the chord of the bar", ok: !bad.length });
      return checks;
    },
  },
  bass: {
    says: "The bass alone: the root of each chord, walking lines by step, and every bass style.",
    options: { guitar: "made", path: "/songs.html#new" },
    async run(p) {
      const checks = [];
      await p.pick("countin", "countin", "1 bar");
      await p.pick("bass", "bass-sound", "Flatwound bass");
      await only(p, { bass: true });
      const chart = "Dm7 | G7 | Cmaj7 | A7 | Fm7 | Bb7 | Ebmaj7 | D7";
      const roots = chart.split(" | ").map((c) => chordOf(c).root);
      await write(p, chart);
      await p.tempo(120);
      await p.pick("bass", "bass-style", "Walking");
      const { x, at } = await hearBars(p, { bpm: 120, bars: 8 });
      const notes = range(32).map((b) => bassNote(x, RATE, at(b) + 0.05 * RATE, 0.3));
      const ones = range(8).map((b) => notes[b * 4] % 12);
      checks.push({ what: "Walking: beat 1 of each bar", meant: list(roots.map((r) => NAMES[r])), said: list(ones.map((r) => NAMES[r])), ok: list(ones) === list(roots) });
      const steps = range(7).map((b) => Math.abs((((notes[b * 4 + 3] - roots[b + 1]) % 12) + 18) % 12 - 6));
      checks.push({ what: "Walking: beat 4 leads into the next root", meant: "by a half or whole step, or a fifth", said: list(steps.map((s) => `${s}`)), ok: steps.every((s) => [1, 2, 5].includes(s)) });
      const moves = strikes(between(x, RATE, 60, 1500), RATE, range(32).map((b) => at(b) + 0.01 * RATE));
      if (process.env.DEBUG) console.log(moves.map((v) => v.toFixed(3)).join(" "));
      checks.push({ what: "Walking: a note on every beat", meant: "32", said: `${struck(moves, 0.08).length}`, ok: struck(moves, 0.08).length >= 31 });
      await p.tempo(150);
      const styles = (await p.page.locator("#bass-style button").allTextContents()).map((s) => s.trim());
      const bad = [];
      for (const s of styles) {
        await p.pick("bass", "bass-style", s);
        const r = await hearBars(p, { bpm: 150, bars: 4 });
        for (let b = 0; b < 4; b++) {
          const own = range(16).map((i) => r.at(b * 4 + i / 4)).filter((t) => level(r.x, t, 0.1 * RATE) > 0.004).map((t) => bassNote(r.x, RATE, t + 0.02 * RATE, 0.18) % 12);
          if (!own.length) bad.push(`${s}: bar ${b + 1} is silent`);
          else if (!own.includes(roots[b])) bad.push(`${s}: bar ${b + 1} has no ${NAMES[roots[b]]}, but ${[...new Set(own)].map((n) => NAMES[n])}`);
        }
      }
      checks.push({ what: `${styles.length} bass styles`, meant: "the root in every bar", said: bad.join("; ") || "the root in every bar", ok: !bad.length });

      // The double bass: in tune from low to high, and a note that comes again is not the same recording.
      await p.pick("bass", "bass-sound", "Double bass");
      await p.pick("bass", "bass-style", "Walking");
      const low = await hearBars(p, { bpm: 150, bars: 8 });
      const first = range(8).map((b) => bassNote(low.x, RATE, low.at(b * 4) + 0.05 * RATE, 0.25) % 12);
      checks.push({ what: "Double bass, walking: beat 1 of each bar", meant: list(roots.map((r) => NAMES[r])), said: list(first.map((r) => NAMES[r])), ok: list(first) === list(roots) });
      await write(p, "Dm7 | Dm7");
      await p.pick("bass", "bass-style", "Roots");
      const again = await hearBars(p, { bpm: 150, bars: 6 });
      const pluck = (b) => { const t = Math.round(again.at(b * 4) + 0.02 * RATE); return (d) => again.x.subarray(t + d, t + d + Math.round(0.3 * RATE)); };
      const alike = range(5).map((b) => {
        const [one, two] = [pluck(b)(0), pluck(b + 1)];
        let best = 0;
        for (let d = -600; d <= 600; d++) {
          const y = two(d);
          let xy = 0, xx = 0, yy = 0;
          for (let i = 0; i < one.length; i += 3) { xy += one[i] * y[i]; xx += one[i] * one[i]; yy += y[i] * y[i]; }
          best = Math.max(best, xy / Math.sqrt(xx * yy + 1e-12));
        }
        return best;
      });
      checks.push({ what: "Double bass: the same D in six bars", meant: "another take each time (likeness under 0.995)", said: list(alike.map((v) => v.toFixed(3))), ok: alike.every((v) => v > 0.3 && v < 0.995) });
      return checks;
    },
  },
  sounds: {
    says: "Every instrument on the page: it sounds, in tune, and about as loud as the others.",
    options: { guitar: "made", path: "/songs.html#new" },
    async run(p) {
      const checks = [];
      await p.pick("countin", "countin", "1 bar");
      await p.tempo(150);
      await write(p, "Am7 | Am7");
      const c = chordOf("Am7");
      const sweep = async (what, chip, group, judge) => {
        const names = (await p.page.locator(`#${group} button`).allTextContents()).map((s) => s.trim());
        const bad = [];
        const loud = [];
        for (const n of names) {
          await p.pick(chip, group, n);
          const { x, at, beat } = await hearBars(p, { bpm: 150, bars: 2 });
          loud.push([n, 20 * Math.log10(level(x, at(0), 8 * beat) + 1e-9)]);
          const wrong = judge?.(x, at, beat);
          if (wrong) bad.push(`${n}: ${wrong}`);
        }
        const mid = loud.map(([, v]) => v).sort((a, b) => a - b)[loud.length >> 1];
        // The jazz kit plays under a piano and a bass, so it is light on purpose. `songbalance` listens to how light.
        for (const [n, v] of loud) if (Math.abs(v - mid) > (n === "Jazz sticks kit" ? 14 : 9)) bad.push(`${n} is ${Math.abs(v - mid).toFixed(0)} dB ${v < mid ? "softer" : "louder"} than the middle one`);
        checks.push({ what: `${names.length} ${what}`, meant: "all sound right", said: bad.join("; ") || "all sound right", ok: !bad.length });
      };
      await p.pick("keys", "comp", "On 1");
      await only(p, { chords: true });
      await sweep("chord instruments", "keys", "keys-sound", (x, at, beat) => {
        const ring = ringing(x, RATE, at(0) + 0.05 * RATE, (3 * beat) / RATE, { hi: 89 });
        const missing = c.must.filter((n) => ring[n] < 0.08);
        return missing.length ? `no ${missing.map((n) => NAMES[n])}` : "";
      });
      await p.pick("bass", "bass-style", "Roots");
      await only(p, { bass: true });
      await sweep("bass sounds", "bass", "bass-sound", (x, at) => {
        const n = bassNote(x, RATE, at(0) + 0.05 * RATE, 0.4);
        return n % 12 === 9 ? "" : `sounds ${NAMES[n % 12]}, not A`;
      });
      await p.pick("drums", "groove", "Boom-bap");
      await only(p, { drums: true });
      await sweep("drum kits", "drums", "kit");
      await p.pick("click", "sound", "Tock");
      await only(p, { click: "On" });
      await sweep("metronome sounds", "click", "sound", (x, at) => {
        const n = struck(strikes(x, RATE, range(8).map((b) => at(b))), 0.05).length;
        return n === 8 ? "" : `${n} of 8 ticks`;
      });
      return checks;
    },
  },
  styles: {
    says: "Each entry of Style: the tempo it sets is the tempo you hear, and all three parts play.",
    options: { guitar: "made", path: "/songs.html#new" },
    async run(p) {
      const bad = [];
      const names = (await p.page.locator("#style option").allTextContents()).slice(1);
      await p.pick("countin", "countin", "1 bar");
      for (const n of names) {
        await p.choose("#style", { label: n });
        // Vinyl dust crackles, and a crackle hides a tick from the player's ear.
        await p.open("drums");
        if ((await p.page.getAttribute("#dust-toggle", "aria-pressed")) === "true") await p.press("#dust-toggle");
        const bpm = Number(await p.page.inputValue("#bpm-mini"));
        const on = await p.page.locator("#harmony-toggle, #bass-toggle, #drums-toggle").evaluateAll((all) => all.filter((b) => b.ariaPressed === "true").length);
        const beats = Number((await p.text("#sentence")).match(/(\d+)\/\d/)?.[1] ?? ({ "Teental (tabla)": 16, "Rupak (7)": 7, "7/8 groove": 7, "5/4 jazz": 5, "Jazz waltz": 3 }[n] ?? 4));
        try {
          const { x, at, beat } = await hearBars(p, { bpm, beats, bars: 1 });
          if (level(x, at(0), beats * beat) < 0.01) bad.push(`${n}: silent`);
          if (on !== 3) bad.push(`${n}: ${on} of 3 parts are on`);
        } catch (err) {
          bad.push(`${n}: ${err.message.slice(0, 90)}`);
          if ((await p.text("#start")) !== "Play") await p.page.click("#start");
          await sleep(500);
        }
      }
      return [{ what: `${names.length} styles`, meant: "each plays, at its tempo and meter", said: bad.join("; ") || "each plays, at its tempo and meter", ok: names.length > 10 && !bad.length }];
    },
  },
};
