// "Check my solo": how many notes in each bar of the chart are chord tones, and one sentence about it. Pure code.
import { noteName } from "../metronome/analysis.js?v=20270102b";

export const MIN_NOTES = 12; // fewer notes say nothing about a solo
const MIN_BAR = 3; // and fewer than this say nothing about a bar

/** The notes of a take by the bar of the chart they were played in: Map of bar to { n, inside, share }. `barOf` turns a bar of the take into a bar of the chart. */
export function byBar(rows, barOf = (b) => b) {
  const out = new Map();
  for (const r of rows) {
    const bar = barOf(r.slot.bar);
    const t = out.get(bar) ?? { n: 0, inside: 0, slot: r.slot };
    t.n++;
    if (r.kind === "guide" || r.kind === "chord") t.inside++;
    out.set(bar, t);
  }
  for (const t of out.values()) t.share = t.inside / t.n;
  return out;
}

const percent = (x) => `${Math.round(x * 100)}%`;

/** What to say about a take: { text, enough }. `chordAt(bar)` is the name of the chord as the chart shows it. */
export function verdict(rows, bars, chordAt, flats = true) {
  if (rows.length < MIN_NOTES) return { enough: false, text: rows.length ? `Only ${rows.length} clear notes. Play one note at a time, a chorus or more.` : "No clear notes heard. Play one note at a time, closer to the microphone." };
  const share = rows.filter((r) => r.kind === "guide" || r.kind === "chord").length / rows.length;
  const all = [...bars].filter(([, t]) => t.n >= MIN_BAR).sort((a, b) => a[1].share - b[1].share || a[0] - b[0]);
  const text = [`${percent(share)} of your ${rows.length} notes are chord tones.`];
  const [low] = all;
  if (low && low[1].share < 0.7 && low[1].share < share - 0.1) {
    const { slot } = low[1];
    const guides = slot.guides.map((g) => noteName((slot.root + g) % 12, flats));
    text.push(`Fewest in bar ${low[0] + 1}, over ${chordAt(low[0])}: ${percent(low[1].share)}. Aim for ${guides.join(" or ")} there.`);
  }
  return { enough: true, text: text.join(" ") };
}
