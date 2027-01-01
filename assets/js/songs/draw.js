// The pictures of one song: a bar of the chart, and the neck with the notes of a chord. Browser only.
import { signs, symbol, widthOf } from "./symbols.js?v=20270101p";
import { FRETS } from "./neck.js?v=20270101p";
import { fretSvg } from "../metronome/tune.js?v=20270101p";
import { guidesOf, leads } from "../metronome/voicing.js?v=20270101p";
import { noteName } from "../metronome/analysis.js?v=20270101p";

export const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const svg = (tag, attrs, text) => {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  return e;
};

/** The neck with the notes of a chord. `coming` are the places that the next chord adds, as rings. */
export function drawNeck(notes, coming, name) {
  const W = 420, left = 22, top = 14, gap = 21;
  const fret = (W - left - 4) / (FRETS + 1);
  const s = svg("svg", { viewBox: `0 0 ${W} ${top + gap * 5 + 28}`, role: "img", "aria-label": `Guitar neck, ${name}` });
  for (let f = 0; f <= FRETS + 1; f++) s.append(svg("path", { d: `M${left + f * fret} ${top}v${gap * 5}`, class: f === 1 ? "nut" : "fret" }));
  ["E", "B", "G", "D", "A", "E"].forEach((t, k) => s.append(svg("path", { d: `M${left} ${top + k * gap}H${W - 4}`, class: "string" }), svg("text", { x: 2, y: top + k * gap + 4, class: "edge" }, t)));
  for (const f of [3, 5, 7, 9, 12]) s.append(svg("text", { x: left + (f + 0.5) * fret, y: top + gap * 5 + 22, class: "edge mid" }, f));
  const at = (n) => ({ cx: left + (n.fret + 0.5) * fret, cy: top + n.string * gap });
  for (const n of notes) {
    const p = at(n);
    s.append(svg("circle", { ...p, r: 10, class: n.root ? "dot root" : "dot" }), svg("text", { x: p.cx, y: p.cy + 4, class: `in${n.label.length > 2 ? " small" : ""}${n.root ? " root" : ""}` }, n.label));
  }
  for (const n of coming) s.append(svg("circle", { ...at(n), r: 12.5, class: "ring" }));
  return s;
}

/** A chord symbol in an element of its own. */
export function chordIn(into, cls, text, { shift, key, simple }) {
  const e = el(into, cls);
  const c = symbol(text, shift, key, simple);
  if (!c) return e;
  e.append(c.root);
  if (c.kind) e.append(el("sup", "", c.kind));
  if (c.bass) e.append(el("small", "", `/${c.bass}`));
  e.style.setProperty("--w", widthOf(c).toFixed(2));
  return e;
}

/** What a chord of the chart shows under its name: its job, its guide tones, its scale or a shape on four strings. */
export function underChord(view, { step, before, scale, shape, flats }) {
  if (view === "function") {
    const e = el("span", "fnum", signs(step.numeral));
    if (step.cadence) e.dataset.cad = step.cadence;
    if (step.away) e.append(el("b", "", ` in\u00a0${signs(step.away)}`));
    return e;
  }
  if (view === "guide") {
    const g = guidesOf(step.chord);
    const e = el("span", "gpair");
    e.append(el("span", before && leads(before.chord, step.chord) ? "tie" : "", signs(noteName(g.third, flats))), el("span", "", signs(noteName(g.seventh, flats))));
    return e;
  }
  if (view === "scale") return el("span", "scl", signs(scale).replace(/(?<=Mixo)(?=lydian)|(?<=Phry)(?=gian)|(?<=domi)(?=nant)|(?<=dimi)(?=nished)|(?<=penta)(?=tonic)|(?<=har)(?=monic)/gi, "\u00ad")); // long words may break in a small box;
  if (view === "voicing" && shape) {
    const e = el("span", "fretbox");
    e.innerHTML = fretSvg(shape, guidesOf(step.chord).quality);
    return e;
  }
  return null;
}
