// The steps that need no instrument: a card, a question, bars to put in order, and the tune to hear. Browser only.
//
// Each view gets a box and `go`: go.foot(...) fills the bar at the bottom, go.verdict(ok, title, text) shows how it went
// and go.next(score) ends the step.
import { h, icon, chordText } from "./dom.js?v=20270102c";
import { chordOf, instrumentOf } from "./theory.js?v=20270102c";
import { createPad } from "./pads.js?v=20270102c";
import * as band from "./band.js?v=20270102c";

const primary = (text, press) => h("button.primary", { onclick: press }, text);
export const hear = (what, label = "Hear it") => h("button.hear", { onclick: () => band.sound(what) }, icon("sound"), label);

export function cardView(box, step, go, store) {
  const c = step.chord ? chordOf(step.chord, step.flats) : null;
  box.append(h("h1", {}, step.title), h("p.lead", {}, step.text));
  if (c) {
    const notes = c.tones.map((t) => t.semis);
    const low = 53 + ((chordOf(step.sounds).root - 53 + 120) % 12);
    box.append(h("div.tones", { role: "group", "aria-label": `The notes of ${c.label}` }, h("button.tone.whole", { onclick: () => band.sound({ chord: notes.map((n) => low + n) }) }, chordText(c.name, c.kind), h("small", {}, "all")), c.tones.map((t) => h("button.tone", { onclick: () => band.key(low + t.semis) }, t.name, h("small", {}, t.degree === "1" ? "root" : t.degree)))));
  }
  if (step.pair) box.append(h("div.options.two", {}, step.pair.map((p) => h("button.option.tap", { onclick: () => band.sound({ chord: p.notes }) }, icon("sound"), h("span", {}, p.name)))));
  if (step.places) {
    // Where the note is, on the keys or the neck of this player. It can be tapped and heard.
    const pad = createPad(instrumentOf(store.get().profile?.instrument), step.flats);
    pad.show(step.roots ?? []);
    pad.show(step.places, "aim");
    box.append(h("div.pad", {}, pad.el));
    document.body.classList.add("has-pad");
    go.leave(() => document.body.classList.remove("has-pad"));
  }
  go.foot(primary("Continue", () => go.next(null)));
}

export function quizView(box, step, go) {
  box.append(h("h1", {}, step.q));
  if (step.ear) box.append(h("div.ear", {}, h("button.ear-play", { onclick: () => band.sound(step.sound), "aria-label": "Play it again" }, icon("sound"))));
  let picked = null;
  const check = primary("Check", () => {
    const ok = picked === step.answer;
    for (const b of list.children) {
      b.disabled = true;
      if (b.dataset.v === step.answer) b.dataset.mark = "right";
      else if (b.dataset.v === picked) b.dataset.mark = "wrong";
    }
    band.chime(ok ? "right" : "wrong");
    if (!step.ear) setTimeout(() => band.sound(step.sound), 350);
    go.verdict(ok, ok ? "Right" : `It is ${step.the || /^(root|\d)/.test(step.answer) ? "the " : ""}${step.answer}`, step.why);
    go.foot(primary("Continue", () => go.next(ok ? 1 : 0)));
  });
  check.disabled = true;
  const list = h("div.options", { role: "radiogroup", "aria-label": step.q }, step.options.map((o, i) =>
    h("button.option", { "data-v": o, role: "radio", "aria-checked": "false", onclick: (e) => {
      picked = o;
      for (const b of list.children) b.setAttribute("aria-checked", String(b === e.currentTarget));
      check.disabled = false;
    } }, h("kbd", {}, String(i + 1)), h("span", {}, o))));
  box.append(list);
  go.foot(check);
  go.keys((k) => {
    const b = list.children[Number(k) - 1];
    if (b && !b.disabled) b.click();
  });
  if (step.ear) band.sound(step.sound);
}

export function orderView(box, step, go) {
  const slots = step.answer.map(() => null);
  const row = h("div.order-slots");
  const pool = h("div.order-tiles");
  const draw = () => {
    row.replaceChildren(...slots.map((s, i) => h(`button.tile.slot${s === null ? ".empty" : ""}`, { disabled: s === null, "aria-label": s === null ? `Bar ${i + 1}, empty` : `Bar ${i + 1}, ${step.tiles[s]}. Take it out`, onclick: () => ((slots[i] = null), draw()) }, h("small", {}, String(step.from + i + 1)), s === null ? "" : step.tiles[s])));
    pool.replaceChildren(...step.tiles.map((t, i) => h("button.tile", { disabled: slots.includes(i), onclick: (e) => {
      slots[slots.indexOf(null)] = i;
      draw();
      // With a keyboard the next chord is ready, and after the last one the Check button.
      if (e.detail === 0) ([...pool.children].find((b, k) => k > i && !b.disabled) ?? pool.querySelector(":not(:disabled)") ?? check).focus();
    } }, t)));
    check.disabled = slots.includes(null);
  };
  const check = primary("Check", () => {
    const said = slots.map((i) => step.tiles[i]);
    const right = said.filter((x, i) => x === step.answer[i]).length;
    const ok = right === step.answer.length;
    band.stop();
    [...row.children].forEach((b, i) => ((b.disabled = true), (b.dataset.mark = said[i] === step.answer[i] ? "right" : "wrong")));
    for (const b of pool.children) b.disabled = true;
    band.chime(ok ? "right" : "wrong");
    go.verdict(ok, ok ? "Right" : "Not yet", ok ? "" : `It goes ${step.answer.join(", ")}.`);
    go.foot(primary("Continue", () => go.next(right / step.answer.length)));
  });
  box.append(h("h1", {}, step.q), h("button.hear", { onclick: () => band.playing() ? band.stop() : band.play({ form: step.form, bpm: step.bpm, band: step.band }) }, icon("sound"), "Hear these four bars"), row, pool);
  draw();
  go.foot(check);
}

/** The chart of a tune, four bars to a line. Gives { el, at(bar), mark(bar, kind) }. */
export function chart(shown, { parts = [], small = false } = {}) {
  const el = h(`div.chart${small ? ".small" : ""}`, { role: "img", "aria-label": `Chart: ${shown.map((b) => b.map((c) => c.label).join(" ")).join(", ")}` });
  const cells = shown.map((bar, i) => {
    const part = parts.find(([from]) => from === i);
    return h(`div.bar${bar.length > 1 ? ".two" : ""}`, {}, part ? h("span.part", {}, part[1]) : null, bar.map((c) => h("span.ch", {}, chordText(c.root, c.kind), c.want ? h("em", {}, c.want) : null)));
  });
  el.append(...cells);
  let on = -1;
  return {
    el,
    at(bar) {
      if (bar === on) return;
      cells[on]?.classList.remove("on");
      on = bar;
      const c = cells[bar];
      if (!c) return;
      c.classList.add("on");
      const box = el.getBoundingClientRect();
      const me = c.getBoundingClientRect();
      if (me.bottom > box.bottom || me.top < box.top) el.scrollTo({ top: c.offsetTop - el.offsetTop - 8, behavior: "smooth" });
    },
    /** `k`: which chord of the bar. */
    mark(bar, k, kind) {
      const c = cells[bar]?.querySelectorAll(".ch")[k];
      if (c) c.dataset.mark = kind;
    },
    clear() {
      for (const c of el.querySelectorAll("[data-mark]")) delete c.dataset.mark;
    },
  };
}

export function listenView(box, step, go, store) {
  const c = chart(step.shown, { parts: step.parts });
  let raf = 0;
  const label = () => button.replaceChildren(icon(band.playing() ? "stop" : "play"), band.playing() ? "Stop" : "Play the tune");
  const button = h("button.big-play", { onclick: async () => {
    if (band.playing()) band.stop();
    else {
      await band.play({ form: step.form, bpm: step.bpm, band: step.band, lines: step.head ? [{ at: 0, notes: step.head }] : [], onEnd: () => (label(), c.at(-1), store.get().settings.free && go.next(null)) });
      cancelAnimationFrame(raf);
      const follow = () => {
        if (!band.playing()) return;
        c.at(Math.floor(band.beatNow() / 4));
        raf = requestAnimationFrame(follow);
      };
      follow();
    }
    label();
  } });
  label();
  const free = store.get().settings.free;
  const wait = free ? setTimeout(() => !band.playing() && button.click(), 3000) : 0;
  box.append(h("h1", {}, step.title), h("p.lead", {}, step.head ? "Hear it once through. Follow the chords with your eyes and hum the melody." : "Hear the band play your chart once through. Follow the chords with your eyes.", step.written ? ` The chords and the notes are written for ${step.written}.` : ""), button, c.el);
  go.foot(primary("Continue", () => go.next(null)));
  go.leave(() => (cancelAnimationFrame(raf), clearTimeout(wait)));
}
