// What a player taps on without an instrument: piano keys, or the neck of a guitar or a bass. Browser only.
import { h } from "./dom.js?v=20270102d";
import { nameOf, pretty, mod } from "./theory.js?v=20270102d";
import { press } from "./input.js?v=20270102d";

/** `ins`: the instrument. Names on the pad are as written for it. Gives { el, show(pcs, kind), lead(midi), clear() }. */
export function createPad(ins, flats = true) {
  const spots = [];
  const spot = (b, sounding, cls) => {
    const pc = mod(sounding + ins.up);
    b.dataset.pc = pc;
    b.dataset.midi = sounding;
    b.setAttribute("aria-label", pretty(nameOf(pc, flats)));
    let up = null;
    const off = () => {
      up?.();
      up = null;
      b.classList.remove("down");
    };
    b.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      b.classList.add("down");
      up = press(sounding);
    });
    for (const t of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(t, off);
    b.addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
        e.preventDefault();
        press(sounding)();
      }
    });
    b.classList.add(cls);
    spots.push(b);
    return b;
  };
  let el;
  if (ins.pad === "keys") {
    el = h("div.keys", { role: "group", "aria-label": "Piano keys" });
    const from = 60; // written middle C
    let white = 0;
    const whites = 10;
    for (let w = from; white < whites; w++) {
      const black = [1, 3, 6, 8, 10].includes(mod(w));
      const b = spot(h("button"), w - ins.up + (ins.at ?? 0), black ? "black" : "white");
      if (black) b.style.left = `calc(${white} * 100% / ${whites})`;
      else {
        b.append(h("span", {}, nameOf(w)));
        white++;
      }
      el.append(b);
    }
  } else {
    const open = ins.pad === "bass" ? [43, 38, 33, 28] : [64, 59, 55, 50, 45, 40];
    const frets = window.innerWidth >= 760 ? 12 : 5;
    el = h("div.neck", { role: "group", "aria-label": `${ins.name} neck`, style: `--frets:${frets}` });
    for (const o of open) {
      const row = h("div.string", {});
      for (let f = 0; f <= frets; f++) row.append(spot(h("button", {}, h("i", {}, f ? "" : pretty(nameOf(o)))), o + f, f ? "fret" : "open"));
      el.append(row);
    }
    const marks = h("div.marks", { "aria-hidden": "true" });
    for (let f = 0; f <= frets; f++) marks.append(h("span", {}, [3, 5, 7, 9, 12].includes(f) ? String(f) : ""));
    el.append(marks);
  }
  return {
    el,
    /** Marks the places of some notes: "hint", "good" or "bad". */
    show(pcs, kind = "hint") {
      for (const b of spots) {
        if (!pcs.includes(Number(b.dataset.pc))) continue;
        b.dataset.mark = kind;
        if (b.classList.contains("fret")) b.firstChild.textContent = b.getAttribute("aria-label");
      }
    },
    /** Lights the one place where a note is easiest to play: the lowest fret, or its key. Another octave serves when the note is not on the pad. */
    lead(midi) {
      this.clear();
      const same = spots.filter((b) => mod(b.dataset.midi - midi) === 0);
      const far = (b) => Math.abs(b.dataset.midi - midi);
      const best = same.sort((a, b) => far(a) - far(b) || [...a.parentNode.children].indexOf(a) - [...b.parentNode.children].indexOf(b))[0];
      if (!best) return;
      best.dataset.mark = "aim";
      if (best.classList.contains("fret")) best.firstChild.textContent = best.getAttribute("aria-label");
    },
    clear() {
      for (const b of spots) {
        delete b.dataset.mark;
        if (b.classList.contains("fret")) b.firstChild.textContent = "";
      }
    },
  };
}
