// Writes a phrase on a staff: where each head, rest, tie and beam goes. The layout is pure code; `staff` draws it.
//
// A phrase has eight places to a bar. A note is { beat, dur, midi, name }, midi and name as written for the player.
import { GLYPHS } from "./glyphs.js?v=20270102c";

const LETTERS = "CDEFGAB";
const PITCH = [0, 2, 4, 5, 7, 9, 11];
/** Where a note sits: `step` counts lines and spaces from C0, `acc` is -1, 0 or 1. */
export function place(midi, name) {
  const letter = LETTERS.indexOf(name[0]);
  const acc = name[1] === "♭" ? -1 : name[1] === "♯" ? 1 : 0;
  return { step: Math.round((midi - acc - PITCH[letter]) / 12 - 1) * 7 + letter, acc };
}
/** Cuts a length into values that can be written (in eighths), so that the middle of the bar stays visible. */
export function values(at, long) {
  const out = [];
  let p = at;
  let left = long;
  while (left > 0) {
    const in4 = p % 4;
    const may = in4 === 0 ? [8, 6, 4, 3, 2, 1].filter((x) => x <= 8 - p) : in4 === 2 ? [...(left === 4 && p === 2 ? [4] : []), 2, 1] : in4 === 1 ? [2, 1] : [1];
    const v = may.find((x) => x <= left);
    out.push({ at: p, long: v });
    p += v;
    left -= v;
  }
  return out;
}
/** Bars of signs: [{ signs: [{ at, long, rest?, step, acc ("flat"|"sharp"|"natural"|""), tie, note (index) }] }]. */
export function layout(notes, count) {
  const at = (beat) => Math.round(beat * 2);
  const bars = Array.from({ length: count }, () => ({ signs: [] }));
  const put = (from, to, make) => {
    for (let p = from; p < to; ) {
      const b = Math.floor(p / 8);
      const end = Math.min(to, (b + 1) * 8);
      for (const v of values(p % 8, end - p)) bars[b]?.signs.push({ ...make(v), ...v, tie: b * 8 + v.at + v.long < to });
      p = end;
    }
  };
  let now = 0;
  notes.forEach((n, i) => {
    const from = at(n.beat);
    const to = Math.min(at(n.beat + n.dur), notes[i + 1] ? at(notes[i + 1].beat) : Infinity, count * 8);
    put(now, from, () => ({ rest: true }));
    put(from, to, () => ({ note: i, ...place(n.midi, n.name) }));
    now = to;
  });
  put(now, count * 8, () => ({ rest: true }));
  for (const bar of bars) {
    const held = {};
    for (const s of bar.signs) {
      if (s.rest) {
        s.tie = false;
        continue;
      }
      const was = held[s.step] ?? 0;
      held[s.step] = s.acc;
      s.sign = was === s.acc ? "" : { "-1": "flat", 0: "natural", 1: "sharp" }[s.acc];
    }
    // Two eighths on one beat share a beam.
    bar.signs.forEach((s, i) => {
      const t = bar.signs[i + 1];
      if (t && !s.rest && !t.rest && s.long === 1 && t.long === 1 && s.at % 2 === 0) s.beam = true;
    });
  }
  return bars;
}

const NS = "http://www.w3.org/2000/svg";
const el = (tag, attrs, ...kids) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...kids);
  return e;
};
/** The picture. `clef`: "treble" or "bass". `chords`: their names, bar by bar. Every head carries data-note, the number of its note, so it can be marked. */
export function staff(notes, count, clef = "treble", chords = []) {
  const low = clef === "bass" ? 18 : 30; // the step of the bottom line: G2 or E4
  const y = (step) => 40 - (step - low) * 5;
  const bars = layout(notes, count);
  const steps = bars.flatMap((b) => b.signs.filter((s) => !s.rest).map((s) => y(s.step)));
  const top = Math.min(-18, ...steps.map((v) => v - 38)) - (chords.length ? 18 : 0);
  const LEFT = 58;
  const high = Math.max(62, ...steps.map((v) => v + 38)) - top;
  const COL = 27;
  const WIDE = 8 * COL + 16;
  const svg = [];
  const glyph = (name, x, at, extra = {}) => el("path", { d: GLYPHS[name], transform: `translate(${x} ${at})`, ...extra });
  for (let row = 0; row * 2 < count; row++) {
    const g = el("g", { transform: `translate(0 ${row * high - top})` });
    const mine = bars.slice(row * 2, row * 2 + 2);
    const end = LEFT + mine.length * WIDE;
    for (let i = 0; i < 5; i++) g.append(el("path", { d: `M0 ${i * 10}H${end}`, class: "staff-line" }));
    g.append(glyph(clef, 4, clef === "bass" ? 10 : 30));
    if (!row) g.append(glyph("four", 34, 10), glyph("four", 34, 30));
    let tied = null;
    mine.forEach((bar, b) => {
      const x = (at) => LEFT + b * WIDE + 16 + at * COL;
      g.append(el("path", { d: `M${LEFT + (b + 1) * WIDE} 0V40`, class: "staff-line" }));
      (chords[row * 2 + b] ?? []).forEach((c, k, all) => g.append(el("text", { x: x((k * 8) / all.length), y: top + 13, class: "staff-chord" }, c)));
      let beam = null;
      for (const s of bar.signs) {
        if (s.rest) {
          g.append(glyph(`rest${s.long === 6 ? 4 : s.long === 3 ? 2 : s.long}`, x(s.at) + (s.long === 8 ? 3.3 * COL : 0), s.long === 8 ? 10 : 20));
          if (s.long === 6 || s.long === 3) g.append(el("circle", { cx: x(s.at) + 16, cy: 15, r: 2 }));
          tied = null;
          continue;
        }
        const at = y(s.step);
        const one = el("g", { "data-note": s.note });
        for (let l = -10; l >= at; l -= 10) one.append(el("path", { d: `M${x(s.at) - 4} ${l}h20`, class: "staff-line" }));
        for (let l = 50; l <= at; l += 10) one.append(el("path", { d: `M${x(s.at) - 4} ${l}h20`, class: "staff-line" }));
        if (s.sign) one.append(glyph(s.sign, x(s.at) - 12, at));
        one.append(glyph(s.long === 8 ? "whole" : s.long === 4 || s.long === 6 ? "half" : "black", x(s.at), at));
        if (s.long === 3 || s.long === 6) one.append(el("circle", { cx: x(s.at) + 17, cy: at % 10 ? at : at - 5, r: 2 }));
        const mate = s.beam ? bar.signs[bar.signs.indexOf(s) + 1] : null;
        const up = beam ? beam.up : (mate ? (at + y(mate.step)) / 2 : at) > 20;
        if (s.long < 8) {
          const sx = x(s.at) + (up ? 11.2 : 0.6);
          const tip = beam ? beam.tip : mate ? (up ? Math.min(at, y(mate.step)) - 32 : Math.max(at, y(mate.step)) + 32) : at + (up ? -35 : 35);
          one.append(el("path", { d: `M${sx} ${at + (up ? -1.5 : 1.5)}V${tip}`, class: "stem" }));
          if (mate) beam = { up, tip, x: sx };
          else if (beam) {
            g.append(el("path", { d: `M${beam.x - 0.6} ${tip + (up ? 2.5 : -2.5)}H${sx + 0.6}`, class: "beam" }));
            beam = null;
          } else if (s.long === 1) one.append(glyph(up ? "flagUp" : "flagDown", sx - 0.6, tip));
        }
        const from = tied;
        if (from !== null) {
          const bow = up ? 9 : -9;
          g.append(el("path", { d: `M${from + 8} ${at + bow}Q${(from + x(s.at)) / 2 + 6} ${at + bow * 2} ${x(s.at) + 4} ${at + bow}`, class: "tie" }));
        }
        tied = s.tie ? x(s.at) : null;
        g.append(one);
      }
    });
    svg.push(g);
  }
  return el("svg", { viewBox: `0 0 ${LEFT + Math.min(2, count) * WIDE + 1} ${high * Math.ceil(count / 2)}`, class: "staff", role: "img", "aria-label": `The phrase on a staff: ${notes.map((n) => n.name).join(", ")}` }, ...svg);
}
