// One song on the Songs page: its chart, the band under it, and the notes of each chord on the neck.
import { symbol, keyAt } from "./symbols.js?v=20270101e";
import { bandSetup, bandsOf, bandFor } from "./library.js?v=20270101e";
import { stepsOf, stepAt, stepAfter, barsFrom, scaleAt, pickScale } from "./steps.js?v=20270101e";
import { neckNotes, FRETS } from "./neck.js?v=20270101e";
import { createBand } from "./band.js?v=20270101e";
import { scaleById, scalesFor } from "../metronome/scales.js?v=20270101e";
import { voiceForm } from "../metronome/voicing.js?v=20270101e";
import { detectForm } from "../metronome/sections.js?v=20270101e";
import { clampBpm } from "../metronome/tempo.js?v=20270101e";
import { TUNES } from "../solos/data.js?v=20270101e";
import { linked } from "../solos/core.js?v=20270101e";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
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

/** The neck with the notes of a chord. `coming` are the notes of the next chord, as rings. */
function drawNeck(notes, coming, name) {
  const W = 420, left = 22, top = 14, gap = 21;
  const fret = (W - left - 4) / (FRETS + 1);
  const s = svg("svg", { viewBox: `0 0 ${W} ${top + gap * 5 + 28}`, role: "img", "aria-label": `Guitar neck, ${name}` });
  for (let f = 0; f <= FRETS + 1; f++) s.append(svg("path", { d: `M${left + f * fret} ${top}v${gap * 5}`, class: f === 1 ? "nut" : "fret" }));
  ["E", "B", "G", "D", "A", "E"].forEach((t, k) => s.append(svg("path", { d: `M${left} ${top + k * gap}H${W - 4}`, class: "string" }), svg("text", { x: 2, y: top + k * gap + 4, class: "side" }, t)));
  for (const f of [3, 5, 7, 9, 12]) s.append(svg("text", { x: left + (f + 0.5) * fret, y: top + gap * 5 + 22, class: "side mid" }, f));
  const at = (n) => ({ cx: left + (n.fret + 0.5) * fret, cy: top + n.string * gap });
  for (const n of notes) {
    const p = at(n);
    s.append(svg("circle", { ...p, r: 10, class: n.root ? "dot root" : "dot" }), svg("text", { x: p.cx, y: p.cy + 4, class: `in${n.label.length > 2 ? " small" : ""}${n.root ? " root" : ""}` }, n.label));
  }
  for (const n of coming) s.append(svg("circle", { ...at(n), r: 12.5, class: "ring" }));
  return s;
}

/** @param {{ store: () => object, save: () => void }} page what the page remembers */
export function createSongView({ store, save }) {
  let song = null;
  let side = ""; // what is open beside the chart: "hand", "band" or nothing
  let steps = [];
  let shapes = [];
  let key = keyAt("C");
  let sel = 0; // the step that shows on the neck
  let left = Infinity; // beats until the next chord, while the band plays
  let from = 0; // the bar where the band started
  let part = null; // the bars to repeat, [first, last]
  let bars = null; // what the band plays now: its bars, and where they are on the chart
  let setup = null;
  let countIn = 1;

  const mine = () => store().songs[song.id] ?? {};
  const shift = () => store().shift[song.id] ?? 0;
  const keep = (change) => {
    const all = { ...mine(), ...change };
    for (const k of Object.keys(all)) if (all[k] === undefined) delete all[k];
    store().songs[song.id] = all;
    save();
  };
  const chord = (i, into = "span", cls = "ch") => {
    const e = el(into, cls);
    const c = symbol(steps[i].text, shift(), key, !song.full);
    if (!c) return e;
    e.append(c.root);
    if (c.kind) e.append(el("sup", "", c.kind));
    if (c.bass) e.append(el("small", "", `/${c.bass}`));
    if (e.textContent.length > 6) e.classList.add("long");
    return e;
  };

  // ---- the band
  function makeSetup() {
    const { on, mix } = store();
    const s = bandSetup(song, { shift: shift(), ...mine() });
    bars = barsFrom(s.harmony.form, from, part);
    s.harmony.form = bars.form;
    s.practice.countIn = countIn;
    s.mix = { ...s.mix, ...mix, click: 0 };
    s.harmony.on = on.chords;
    s.bass.on = on.bass;
    if (!on.drums) s.groove.style = "off";
    setup = s;
  }
  const band = createBand(() => setup, {
    follow(at) {
      if (!at) return;
      const i = stepAt(steps, bars.barOf(at.formBar), at.inBar);
      if (i < 0) return;
      const was = left <= 2;
      left = steps[i].start + steps[i].span - at.inBar;
      if (i === sel && was === (left <= 2)) return;
      sel = i;
      mark();
      showHand();
    },
    state(on) {
      $("play").textContent = on ? "Stop" : "Play";
      $("play").setAttribute("aria-pressed", String(on));
      if (!on) left = Infinity;
    },
    loading: (on) => ($("band-note").textContent = on ? "Loading sounds…" : ""),
  });
  function change(opts) {
    makeSetup();
    showDock();
    band.changed(opts);
  }
  function play(bar = steps[sel].bar, count = 1) {
    if (part && (bar < part[0] || bar > part[1])) bar = part[0];
    from = bar;
    countIn = count;
    sel = stepAt(steps, bar);
    makeSetup();
    mark();
    showHand();
    keepInSight();
    band.start().catch((err) => {
      band.stop();
      $("band-note").textContent = err instanceof Error ? err.message : "The sound could not start.";
    });
  }
  function stop() {
    band.stop();
    sel = stepAt(steps, from);
    mark();
    showHand();
  }

  // ---- drawing
  function showChart() {
    const parts = new Map((detectForm(song.form)?.sections ?? []).map((s) => [s.start, s.label]));
    const numerals = side === "hand" && store().view === "function";
    const rows = song.form.map((_, b) => {
      const own = steps.flatMap((s, i) => (s.bar === b ? [i] : []));
      const e = el("div", `bar${own.length > 2 ? " many" : own.length === 2 ? " n2" : ""}${parts.has(b) ? " part" : ""}${part && (b < part[0] || b > part[1]) ? " out" : ""}`);
      if (parts.has(b)) e.append(el("i", "", parts.get(b)));
      for (const i of own) {
        const c = chord(i, "button");
        c.type = "button";
        c.setAttribute("aria-label", `Bar ${b + 1}, ${c.textContent}`);
        if (numerals) c.append(el("span", "num", steps[i].numeral));
        c.dataset.step = i;
        e.append(c);
      }
      return e;
    });
    $("chart").replaceChildren(...rows);
    mark();
  }
  function mark() {
    const show = side === "hand" || band.playing;
    for (const c of $("chart").querySelectorAll(".ch")) c.classList.toggle("on", show && Number(c.dataset.step) === sel);
    if (!band.playing) return;
    keepInSight();
  }
  /** Brings the marked bar into the part of the screen that is free: above the buttons, and on a phone above the open panel. */
  function keepInSight() {
    const bar = $("chart").querySelector(".on")?.parentNode.getBoundingClientRect();
    if (!bar) return;
    const over = side && getComputedStyle($("side")).position === "fixed";
    const below = $(over ? "side" : "dock").getBoundingClientRect().top;
    if (bar.top < 0 || bar.bottom > below) scrollBy({ top: bar.top - (below - bar.height) / 3 });
  }
  const notesOf = (i) => neckNotes(steps[i].chord, store().view, { scale: store().view === "scale" ? scaleAt(steps, i, mine().scales) : "", shape: shapes[i], flats: key.flats });
  function showHand() {
    if (side !== "hand") return;
    const v = store().view;
    for (const b of $("hand").querySelectorAll("[data-view]")) b.setAttribute("aria-pressed", String(b.dataset.view === v));
    $("more").value = ["guide", "voicing", "function"].includes(v) ? v : "";
    const s = steps[sel];
    const n = stepAfter(steps, sel, part);
    const other = steps[n].chord !== s.chord;
    const scale = scaleAt(steps, sel, mine().scales);
    $("now").replaceChildren(...chord(sel).childNodes);
    $("what").textContent = v === "scale" ? scaleById(scale).name : v === "function" ? s.numeral : "";
    $("next").replaceChildren(...(other ? ["next ", chord(n, "b", "")] : []));
    const near = band.playing && other && left <= Math.min(2, s.span / 2 + 0.01);
    $("neck").replaceChildren(drawNeck(notesOf(sel), near ? notesOf(n) : [], `${$("now").textContent} ${$("what").textContent}`.trim()));
    $("scales").hidden = v !== "scale";
    if (v !== "scale") return;
    const list = scalesFor(s.home, steps[(sel + 1) % steps.length].home, s.numeral);
    const all = list.some((x) => x.id === scale) ? list : [scaleById(scale), ...list];
    const wanted = `${s.home} ${all.map((x) => x.id)}`;
    if ($("choose").dataset.for !== wanted) {
      $("choose").dataset.for = wanted;
      $("choose").replaceChildren(...all.map((x) => Object.assign(el("button", "btn", x.name), { type: "button", value: x.id })));
    }
    for (const b of $("choose").children) b.setAttribute("aria-pressed", String(b.value === scale));
    const on = $("choose").querySelector('[aria-pressed="true"]');
    $("choose").scrollLeft = on.offsetLeft - $("choose").offsetLeft - 40;
    const kind = (x) => x.replace(/^[A-G][#b]?/, "");
    const kin = new Set(steps.filter((x) => kind(x.home) === kind(s.home)).map((x) => x.home));
    $("everywhere-row").hidden = kin.size < 2;
    $("everywhere-text").textContent = `On every ${symbol(`C${kind(s.home)}`).kind || "major"} chord of this song`;
  }
  function showDock() {
    const { on, mix } = store();
    const fits = bandsOf(song);
    const now = fits.find((b) => b.id === mine().band) ?? bandFor(song);
    $("dock").hidden = false;
    if (document.activeElement !== $("bpm")) $("bpm").value = setup.pattern.bpm;
    for (const b of $("parts").querySelectorAll("[data-on]")) b.setAttribute("aria-pressed", String(on[b.dataset.on]));
    $("style").replaceChildren(...fits.map((b) => new Option(b.name, b.id, false, b.id === now.id)));
    $("style").parentNode.hidden = fits.length < 2;
    const drums = fits.length > 0;
    $("parts").querySelector('[data-on="drums"]').hidden = !drums;
    $("mix-drums-row").hidden = !drums;
    for (const k of ["chords", "bass", "groove"]) $(`mix-${k}`).value = mix[k];
  }
  function showParts() {
    const list = detectForm(song.form)?.sections ?? [];
    $("part").hidden = !list.length;
    $("part").replaceChildren(new Option("Whole song", ""), ...list.map((s) => new Option(`Repeat ${s.label}, bars ${s.start + 1}–${s.start + s.bars}`, `${s.start},${s.start + s.bars - 1}`)));
    $("part").value = part ? part.join() : "";
  }
  /** Opens the neck or the band beside the chart, or closes it. The chart stays where it is. */
  function open(what) {
    side = what;
    $("side").hidden = !side;
    $("stage").classList.toggle("open", Boolean(side));
    $("hand").hidden = side !== "hand";
    $("band").hidden = side !== "band";
    $("side-name").textContent = { hand: "On the neck", band: "Band" }[side] ?? "";
    for (const b of $("opens").children) b.setAttribute("aria-expanded", String(b.dataset.open === side));
    showChart();
    showHand();
    if (side === "hand") keepInSight();
  }
  function draw() {
    key = keyAt(song.key, shift());
    steps = stepsOf(song, shift());
    shapes = voiceForm(steps.map((s) => s.chord));
    $("name").textContent = song.name;
    $("key").textContent = key.name;
    $("key").disabled = !shift();
    $("key").setAttribute("aria-label", shift() ? `${key.name}. Back to ${keyAt(song.key).name}` : key.name);
    makeSetup();
    showDock();
    showParts();
    open(side);
    const under = [];
    const tune = linked(TUNES, song.id);
    if (tune?.solos.length) {
      const a = el("a", "", `${tune.solos.length} ${tune.solos.length === 1 ? "solo" : "solos"} on this song`);
      a.href = `solos.html#${tune.id}`;
      under.push(a);
    }
    if (song.beats !== 4 || song.den !== 4) under.push(el("span", "", `${song.beats}/${song.den}`));
    if (song.cut) under.push(el("span", "", "The first 64 bars. The chart is longer."));
    $("under").replaceChildren(...under);
  }

  // ---- choices
  function move(by) {
    const n = (shift() + by + 12) % 12;
    if (by && n) store().shift[song.id] = n;
    else delete store().shift[song.id];
    save();
    draw();
    band.changed();
  }
  const setBpm = (n) => {
    keep({ bpm: clampBpm(n) });
    change({ tempo: true });
  };
  const setView = (v) => {
    store().view = v;
    save();
    showChart();
    showHand();
    keepInSight();
  };
  $("down").addEventListener("click", () => move(-1));
  $("up").addEventListener("click", () => move(1));
  $("key").addEventListener("click", () => move(0));
  $("play").addEventListener("click", () => ($("play").getAttribute("aria-pressed") === "true" ? stop() : play()));
  $("slower").addEventListener("click", () => setBpm(setup.pattern.bpm - 4));
  $("faster").addEventListener("click", () => setBpm(setup.pattern.bpm + 4));
  $("bpm").addEventListener("change", (e) => {
    const n = Number(e.target.value);
    e.target.blur();
    if (n > 0) setBpm(n);
    else showDock();
  });
  $("part").addEventListener("change", (e) => {
    part = e.target.value ? e.target.value.split(",").map(Number) : null;
    if (part && (steps[sel].bar < part[0] || steps[sel].bar > part[1])) sel = stepAt(steps, part[0]);
    showChart();
    showHand();
    if (band.playing) play(part ? part[0] : steps[sel].bar, 0);
  });
  $("parts").addEventListener("click", (e) => {
    const k = e.target.dataset.on;
    if (!k) return;
    store().on[k] = !store().on[k];
    save();
    change();
  });
  /** The address says if the neck is open, so a link can open it. The way back still goes to the list. */
  function turn(what) {
    open(what);
    history.replaceState(history.state, "", `#${song.id}${what === "hand" ? "/play" : ""}`);
  }
  $("opens").addEventListener("click", (e) => e.target.dataset.open && turn(e.target.dataset.open === side ? "" : e.target.dataset.open));
  function close() {
    const from = $("opens").querySelector(`[data-open="${side}"]`);
    turn("");
    from.focus({ preventScroll: true });
  }
  $("side-close").addEventListener("click", close);
  // The chart ends above the buttons and above an open panel.
  const room = new ResizeObserver(() => {
    const root = document.documentElement.style;
    root.setProperty("--dock", `${$("dock").offsetHeight}px`);
    root.setProperty("--side", `${$("side").offsetHeight}px`);
  });
  room.observe($("dock"));
  room.observe($("side"));
  $("style").addEventListener("change", (e) => {
    keep({ band: e.target.value, bpm: undefined }); // a style brings its own tempo
    change({ tempo: true });
  });
  for (const k of ["chords", "bass", "groove"]) {
    $(`mix-${k}`).addEventListener("input", (e) => {
      store().mix[k] = Number(e.target.value);
      save();
      change();
    });
  }
  $("hand").addEventListener("click", (e) => e.target.dataset.view && setView(e.target.dataset.view));
  $("more").addEventListener("change", (e) => setView(e.target.value || "arpeggio"));
  $("choose").addEventListener("click", (e) => {
    if (!e.target.value) return;
    keep({ scales: pickScale(mine().scales, steps[sel].home, e.target.value, $("everywhere").checked && !$("everywhere-row").hidden) });
    showHand();
  });
  // A tap on a chord opens the neck and shows it there. While the band plays, the band goes there too.
  $("chart").addEventListener("click", (e) => {
    const c = e.target.closest(".ch") ?? e.target.closest(".bar")?.querySelector(".ch");
    if (!c) return;
    const i = Number(c.dataset.step);
    if (band.playing) return play(steps[i].bar, 0);
    sel = i;
    if (side !== "hand") return turn("hand");
    mark();
    showHand();
    keepInSight();
  });
  document.addEventListener("keydown", (e) => {
    if (song && side && e.key === "Escape") return close();
    if (!song || e.code !== "Space" || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.("input, select, textarea, button, a")) return;
    e.preventDefault();
    $("play").click();
  });
  window.addEventListener("pagehide", () => band.stop());

  return {
    /** Shows a song. With `neck` the neck is open; without it, a panel that is open stays open for the same song only. */
    show(next, neck) {
      if (next !== song) {
        band.stop();
        song = next;
        sel = 0;
        from = 0;
        part = null;
        side = "";
      }
      if (neck) side = "hand";
      else if (side === "hand") side = "";
      draw();
    },
    hide() {
      band.stop();
      song = null;
      $("dock").hidden = true;
    },
  };
}
