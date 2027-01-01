// A small fretboard for a voicing, and what a tune shares with other tunes ("Shared pieces").
import { analyze } from "./analysis.js?v=20270101k";
import { guideSemis } from "./voicing.js?v=20270101k";
import { buildIndex, sharedPieces, shortName } from "./dna.js?v=20270101k";

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

const STRING_NAMES = [["D", "G", "B", "e"], ["A", "D", "G", "B"]];

/** A small fretboard: four strings, a window of frets, dots for the notes. */
export function fretSvg(v, quality) {
  const first = v.lo <= 2 ? 1 : v.lo;
  const rows = Math.max(4, v.hi - first + 1);
  const x0 = 15;
  const gap = 12;
  const top = 8;
  const fh = 12;
  const w = x0 + 3 * gap + 9;
  const h = top + rows * fh + 3;
  const gt = guideSemis(quality);
  let s = `<svg class="fret" viewBox="0 0 ${w} ${h}" role="img" aria-label="Frets ${v.frets.join(" ")} on strings ${STRING_NAMES[v.set].join(" ")}">`;
  s += `<line class="nut${first === 1 ? " on" : ""}" x1="${x0}" x2="${x0 + 3 * gap}" y1="${top}" y2="${top}"/>`;
  for (let r = 1; r <= rows; r++) s += `<line class="fl" x1="${x0}" x2="${x0 + 3 * gap}" y1="${top + r * fh}" y2="${top + r * fh}"/>`;
  for (let i = 0; i < 4; i++) s += `<line class="st" x1="${x0 + i * gap}" x2="${x0 + i * gap}" y1="${top}" y2="${top + rows * fh}"/>`;
  if (first > 1) s += `<text class="fn" x="${x0 - 5}" y="${top + 9}" text-anchor="end">${first}</text>`;
  v.frets.forEach((f, i) => {
    const cx = x0 + i * gap;
    const cy = top + (f - first) * fh + fh / 2;
    const semis = v.semis[i];
    const kind = semis === 0 ? "root" : semis === gt.third || semis === gt.seventh ? "gt" : "n";
    s += `<circle class="dot ${kind}" cx="${cx}" cy="${cy}" r="4.6"/>`;
  });
  return s + "</svg>";
}

/** Gives the function that draws the shared pieces of a form into `dna`. */
export function createDnaView({ dna, library, loadTune }) {
  const index = buildIndex(library);
  let drawn = "";
  return (form, tuneName) => {
    const key = JSON.stringify([form, tuneName]);
    if (key === drawn) return;
    drawn = key;
    const a = analyze(form);
    const box = el("div", "dna-body");
    const k = el("p", "dna-line");
    k.append(el("b", "", "Key "), `${a.key.name}`);
    if (a.centers.length > 1) k.append(`, also visits ${a.centers.slice(1).join(", ")}`);
    box.append(k);
    if (a.idioms.length) {
      const list = el("div", "dna-chips");
      for (const x of a.idioms) list.append(el("span", "dna-chip", `${x.count} × ${x.label}`));
      box.append(list);
    }
    const pieces = sharedPieces(form, index, tuneName);
    if (pieces.length) {
      box.append(el("p", "dna-head", "Four-bar pieces other tunes share"));
      for (const p of pieces) {
        const row = el("div", "dna-piece");
        const bars = p.starts.map((b) => `${b + 1}–${b + 4}`).join(", ");
        row.append(el("b", "", `Bars ${bars}`), el("code", "", p.chords));
        const who = el("span", "dna-who", "Also in ");
        p.tunes.slice(0, 4).forEach((t, n) => {
          const b = el("button", "dna-tune", shortName(t.name));
          b.type = "button";
          b.addEventListener("click", () => loadTune(t.id));
          who.append(n ? ", " : "", b);
        });
        if (p.tunes.length > 4) who.append(` and ${p.tunes.length - 4} more`);
        row.append(who);
        box.append(row);
      }
    } else if (form.length >= 4) box.append(el("p", "dna-line", "No four-bar piece here matches another tune in the library."));
    dna.replaceChildren(box);
  };
}
