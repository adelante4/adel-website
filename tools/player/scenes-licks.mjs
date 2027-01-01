// Licks in a tune and through the keys: the simulated player reads the strip above Start and plays what it asks for.
import { sleep } from "./player.mjs";
import { RATE } from "./guitar.mjs";
import { between, strikes, chordOf } from "./ear.mjs";
import { write, only, loaded, plainName } from "./scenes-band.mjs";

const LICK = [62, 65, 69, 72, 71, 67, 65, 62, 64];
const WRONG = [60, 61, 60, 59, 60, 61, 63, 61, 60];
const near = (n) => ((((n % 12) + 18) % 12) - 6);
const cells = (p) => p.page.locator("#chart .bar").evaluateAll((all) => all.map((c) => [...c.querySelectorAll(".ch")].map((b) => (b.querySelector(".nm") ?? b).textContent))).then((all) => all.map((bar) => bar.map(plainName)));

/** The same chords, however they are spelled: the strip says Dbm7 where the chart says C#m7. */
const pitch = (name) => name.replace(/^[A-G][b#]?/, () => `${chordOf(name).root} `);
const same = (here, over) => over.every((name, i) => here[i] && pitch(here[i]) === pitch(name));

/** Adds the lick by playing it. Gives the chords that the page saved with it. */
async function addLick(p, seed) {
  await p.press("#lick-add");
  await p.page.getByText("Play your lick").waitFor();
  await sleep(1200);
  const zero = p.room.now + RATE / 2;
  p.play({ at: (b) => zero + b * 0.5 * RATE }, LICK.map((midi, i) => ({ beat: i / 2, midi, kind: i % 2 ? "up" : "down" })), { seed, end: zero + 2.5 * RATE });
  await p.page.locator("#lick-editor .tab").first().waitFor();
  await p.page.locator("#lick-editor").getByRole("button", { name: /^Save/ }).click();
  const card = p.page.locator("#lick-list details").first();
  await card.waitFor();
  return (await card.locator(".lk-over").innerText()).split(" | ").map((b) => b.split(" "));
}

/**
 * Follows the strip above Start for `bars` bars, and plays at each call what `how(n, name)` says: "right", "wrong" or
 * "rest". The player finds the bar of a call from the chords that the strip names and the chart on the page.
 */
async function answer(p, clock, { over, bars, seed, how }) {
  const chart = await cells(p);
  const lead = clock.countIn * 4;
  const secs = (b) => clock.at(lead + b);
  const calls = [];
  const root = chordOf(over[0][0]).root;
  let after = -1;
  while (p.room.now < secs(bars * 4)) {
    await sleep(40);
    const now = (p.room.now - clock.at(lead)) / (clock.at(lead + 1) - clock.at(lead));
    const shown = (await p.page.locator("#call").isVisible()) ? { when: await p.text("#call .call-when"), name: await p.text("#call .call-name"), over: (await p.text("#call .call-over")).split(/\s+/) } : null;
    const last = calls.at(-1);
    if (last && !last.said && now > last.start + over.length * 4 + 3.5) last.said = (await p.page.locator("#call .call-last").textContent()).trim();
    if (!shown || shown.when === "Play") continue;
    // The next bar with these chords, near where the strip says it is.
    const left = /bars/.test(shown.when) ? parseInt(shown.when) * 4 : Number(shown.when);
    let start = null;
    for (let b = Math.max(0, Math.floor(now / 4)); b < now / 4 + chart.length + 1 && start === null; b++) {
      const here = Array.from({ length: over.length }, (_, k) => chart[(b + k) % chart.length]).flat();
      if (b * 4 > now && b * 4 > after && same(here, shown.over)) start = b * 4;
    }
    if (start === null || start - now > 4.2 || start - now < 1 || start >= bars * 4) continue;
    after = start;
    const does = how(calls.length, shown.name);
    calls.push({ start, does, name: shown.name, told: left, at: start - now, said: "" });
    if (does === "rest") continue;
    const shift = near(chordOf(shown.over[0]).root - root);
    p.play(clock, (does === "right" ? LICK : WRONG).map((m, i) => ({ beat: lead + start + i / 2, midi: m + shift, kind: i % 2 ? "up" : "down" })), { seed: seed + start, end: secs(start + 5) });
  }
  return calls;
}

const agree = (calls) => {
  const fits = { right: /All notes|[78] of 9/, wrong: /not there/, rest: /No notes/ };
  return Object.keys(fits).flatMap((does) => {
    const mine = calls.filter((c) => c.does === does && c.said);
    if (!mine.length) return [];
    const good = mine.filter((c) => fits[does].test(c.said));
    return [{ what: `Calls answered with ${{ right: "the lick", wrong: "other notes", rest: "silence" }[does]}`, meant: `${mine.length} times`, said: `${good.length} times${good.length < mine.length ? `; else: ${[...new Set(mine.filter((c) => !good.includes(c)).map((c) => `${c.name}: ${c.said}`))].join(", ")}` : ""}`, ok: good.length === mine.length }];
  });
};

const setUp = async (p, seed) => {
  await p.tempo(120);
  await p.pick("countin", "countin", "2 bars");
  await p.micOn();
  await sleep(800);
  await p.settle();
  return addLick(p, seed);
};

export const lickScenes = {
  calls: {
    says: "The band calls for a saved lick during a tune. The player plays it, plays something else, or rests.",
    options: { guitar: "electric", path: "/songs.html#new" },
    async run(p, { seed }) {
      const over = await setUp(p, seed);
      await write(p, "Dm7 | G7 | Cmaj7 | Cmaj7 | Fm7 | Bb7 | Ebmaj7 | Ebmaj7");
      await only(p, { chords: true, bass: true, click: "Off" });
      await p.reach("#lick-calls");
      await p.page.locator("#lick-calls").getByRole("button", { name: "Every place" }).click();
      await loaded(p);
      const from = p.room.now;
      await p.page.click("#start");
      const clock = { ...(await p.hearCountIn(from, { bpm: 120, countIn: 2 })), countIn: 2 };
      const calls = await answer(p, clock, { over, bars: 24, seed, how: (n) => ["right", "right", "wrong", "right", "rest", "right"][n % 6] });
      await p.page.click("#start");
      await sleep(900);
      // Two knocks on the beats before a call.
      const x = between(p.room.heard(Math.round(clock.zero)), RATE, 1500, 9000);
      const knock = (b) => strikes(x, RATE, [clock.at(8 + b) - Math.round(clock.zero)])[0];
      const knocks = calls.filter((c) => c.start >= 4).flatMap((c) => [knock(c.start - 2), knock(c.start - 1)]);
      const plain = calls.filter((c) => c.start >= 4).map((c) => knock(c.start - 3));
      const mid = (a) => [...a].sort((q, r) => q - r)[a.length >> 1];
      const report = await p.report().catch(() => null);
      const shown = (await p.page.locator(".lk-result").allTextContents()).map((s) => s.replace(/\s+/g, " "));
      const right = calls.filter((c) => c.does === "right").length;
      const counted = shown.map((s) => s.match(/(\d+) of (\d+) came out/)).filter(Boolean).reduce((a, m) => [a[0] + Number(m[1]), a[1] + Number(m[2])], [0, 0]);
      return [
        { what: "Calls in three choruses", meant: "at least 6, 2 a chorus", said: `${calls.length}`, ok: calls.length >= 6 },
        ...agree(calls),
        { what: "Two knocks before each call", meant: "louder than the beat before them", said: `${(mid(knocks) / Math.max(1e-9, mid(plain))).toFixed(1)} times as loud`, ok: mid(knocks) > 2 * mid(plain) },
        { what: "The count after Stop", meant: `${right} of ${calls.length} came out`, said: counted[1] ? `${counted[0]} of ${counted[1]} came out` : `nothing${report ? "" : ", and no report"}`, ok: counted[0] === right && Math.abs(counted[1] - calls.length) <= 0 },
      ];
    },
  },
  "twelve-keys": {
    says: "Practises a lick in one key, then in all twelve, and leaves out two of them.",
    options: { guitar: "electric", path: "/songs.html#new" },
    async run(p, { seed }) {
      const over = await setUp(p, seed);
      await write(p, "Am7 | D7 | Gmaj7 | Gmaj7");
      await only(p, { chords: true, bass: true, click: "Off" });
      await loaded(p);
      const before = JSON.stringify(await cells(p));
      await p.reach("#lick-list");
      const card = p.page.locator("#lick-list details").first();
      if (!(await card.locator(".lk-key").first().isVisible())) await card.locator("summary").click();
      const practise = async (press, bars, how) => {
        const from = p.room.now;
        await press();
        const bpm = Number(await p.page.inputValue("#bpm-mini"));
        const clock = { ...(await p.hearCountIn(from, { bpm, countIn: 2 })), countIn: 2 };
        const calls = await answer(p, clock, { over, bars, seed, how });
        await p.page.click("#start");
        await sleep(900);
        return { calls, rows: (await p.page.locator("#lick-result .lk-result").allTextContents()).map((s) => s.replace(/\s+/g, " ")) };
      };
      const one = await practise(() => card.locator(".lk-key").filter({ hasText: "Eb" }).click(), 12, () => "right");
      const got = one.rows.join(" ").match(/(\d+) of (\d+) came out/);
      const checks = [
        { what: "One key: the call names it", meant: "Eb", said: [...new Set(one.calls.map((c) => c.name))].join(", "), ok: one.calls.length > 1 && one.calls.every((c) => /Eb|on Fm7/.test(c.name)) },
        ...agree(one.calls),
        { what: "One key: the count after Stop", meant: `${one.calls.length} of ${one.calls.length}`, said: got?.[0] ?? "nothing", ok: Boolean(got) && Number(got[1]) === one.calls.length && Number(got[2]) === one.calls.length },
      ];
      const skip = [3, 8];
      const seen = new Set();
      const all = await practise(() => card.getByRole("button", { name: "All 12 keys" }).click(), 12 * (over.length === 1 ? 2 : 4), (n, name) => {
        seen.add(name);
        return skip.includes(n) ? "rest" : "right";
      });
      checks.push({ what: "All keys: different keys called", meant: "12", said: String(seen.size), ok: seen.size === 12 });
      checks.push(...agree(all.calls));
      const yes = all.rows.filter((r) => /1 of 1 came out/.test(r)).length;
      checks.push({ what: "All keys: the count after Stop", meant: "10 of 12 keys", said: `${yes} of ${all.rows.length} keys`, ok: yes === 10 });
      const have = (await card.locator(".lk-have").innerText()).trim();
      checks.push({ what: "The card counts the keys you have", meant: "10 or 11 of 12 keys", said: have, ok: /^1[01] of 12/.test(have) });
      await p.page.locator("#lick-result").getByRole("button", { name: "Back to your tune" }).click();
      await sleep(500);
      checks.push({ what: "Back to your tune", meant: "the same chart as before", said: JSON.stringify(await cells(p)) === before ? "the same chart as before" : (await cells(p)).flat().join(" "), ok: JSON.stringify(await cells(p)) === before });
      return checks;
    },
  },
};
