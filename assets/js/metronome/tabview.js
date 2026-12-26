// Draws a line of notes as guitar tab, and a neck to pick a note from. Browser only.
import { STRINGS, FRETS, tab } from "./fretboard.js?v=20261226a";
import { noteName } from "./analysis.js?v=20261226a";

const LETTERS = ["E", "A", "D", "G", "B", "e"];
const ROWS = [5, 4, 3, 2, 1, 0]; // the high e on top, as tab is written
const DOTS = [3, 5, 7, 9, 12, 15, 17, 19];

export const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
export function button(text, onClick, cls = "btn small") {
  const b = el("button", cls, text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

/**
 * Tab for a line. `marks` maps a note's place to a class ("unsure", "missed"); `markText` says that class in words.
 * With `onPick`, each note is a button. The element has `light(i)`, which shows the note that sounds now.
 */
export function tabView(notes, { flats = true, selected = null, marks = new Map(), markText = "", onPick = null, label = "Tab" } = {}) {
  const spots = tab(notes);
  const box = el("div", "tab");
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", label);
  const names = el("div", "tab-col tab-names");
  names.setAttribute("aria-hidden", "true");
  names.append(...ROWS.map((s) => el("span", null, LETTERS[s])), el("b"));
  const cols = notes.map((n, i) => {
    const col = el(onPick ? "button" : "div", `tab-col${marks.has(i) ? ` ${marks.get(i)}` : ""}`);
    const name = noteName(n.midi, flats);
    for (const s of ROWS) {
      const line = el("span");
      if (spots[i]?.string === s) line.append(el("i", null, String(spots[i].fret)));
      col.append(line);
    }
    col.append(el("b", null, name));
    const place = spots[i] ? `string ${6 - spots[i].string}, fret ${spots[i].fret}` : "not on the neck";
    col.setAttribute("aria-label", `${name}, ${place}${marks.has(i) && markText ? `, ${markText}` : ""}`);
    if (onPick) {
      col.type = "button";
      col.setAttribute("aria-pressed", String(selected === i));
      col.addEventListener("click", () => onPick(i));
    } else col.setAttribute("role", "img");
    return col;
  });
  box.append(names, ...cols);
  box.light = (i) => {
    cols.forEach((c, k) => c.classList.toggle("live", k === i));
    // Scrolls the tab only, never the page.
    const c = cols[i];
    if (c && (c.offsetLeft < box.scrollLeft + 40 || c.offsetLeft + c.offsetWidth > box.scrollLeft + box.clientWidth)) box.scrollLeft = c.offsetLeft - 60;
  };
  return box;
}

/** The neck. Tap a place to pick it: `onPick(midi, string)`. `spot` is the place in use. */
export function neckView(spot, onPick) {
  const box = el("div", "neck");
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", "Guitar neck");
  for (const s of ROWS) {
    const row = el("div", "neck-string");
    for (let f = 0; f <= FRETS; f++) {
      const midi = STRINGS[s] + f;
      const on = spot?.string === s && spot.fret === f;
      const b = el("button", f === 0 ? "neck-open" : "");
      b.type = "button";
      b.setAttribute("aria-label", `String ${6 - s}, fret ${f}, ${noteName(midi, true)}`);
      b.setAttribute("aria-pressed", String(on));
      if (on) b.append(el("i", null, noteName(midi, true)));
      else if (f === 0) b.textContent = LETTERS[s];
      b.addEventListener("click", () => onPick(midi, s));
      row.append(b);
    }
    box.append(row);
  }
  const dots = el("div", "neck-string neck-dots");
  dots.setAttribute("aria-hidden", "true");
  for (let f = 0; f <= FRETS; f++) dots.append(el("span", null, DOTS.includes(f) ? String(f) : ""));
  box.append(dots);
  requestAnimationFrame(() => {
    const w = box.scrollWidth / (FRETS + 1);
    box.scrollLeft = Math.max(0, ((spot?.fret ?? 7) + 0.5) * w - box.clientWidth / 2);
  });
  return box;
}
