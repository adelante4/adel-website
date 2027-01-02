// One song on the Songs page: its chart stays, and everything else opens beside it. The engine is the metronome's (`desk`).
import { keyAt, symbol, signs } from "./symbols.js?v=20270102b";
import { bandSetup, withForm } from "./library.js?v=20270102b";
import { isNear, stepsOf, stepAt, stepAfter, barsFrom, scaleAt, pickScale } from "./steps.js?v=20270102b";
import { editChart, isWritten } from "./changes.js?v=20270102b";
import { byBar, verdict } from "./check.js?v=20270102b";
import { comingNotes, neckNotes } from "./neck.js?v=20270102b";
import { el, drawNeck, chordIn, underChord } from "./draw.js?v=20270102b";
import { layOver, barOf, playedAt, stretchOf } from "./follow.js?v=20270102b";
import { createSolosPanel } from "./solosview.js?v=20270102b";
import { createGuide } from "./guide.js?v=20270102b";
import { desk } from "../metronome/metronome.js?v=20270102b";
import { scaleById, scalesFor, targetFor } from "../metronome/scales.js?v=20270102b";
import { voiceForm, guidesOf, leads, handMove } from "../metronome/voicing.js?v=20270102b";
import { noteName, analyze } from "../metronome/analysis.js?v=20270102b";
import { detectForm, locate } from "../metronome/sections.js?v=20270102b";
import { formPosition } from "../metronome/position.js?v=20270102b";
import { formToText } from "../metronome/mine.js?v=20270102b";
import { transposeChord } from "../metronome/chords.js?v=20270102b";
import { BAND_STYLES } from "../metronome/bands.js?v=20270102b";
import { defaultState, encodeShare, decodeShare } from "../metronome/share.js?v=20270102b";

const $ = (id) => document.getElementById(id);
export const PANELS = ["neck", "band", "practice", "check", "licks", "solos", "more"];
const NAMES = { neck: "On the neck", band: "Band", practice: "Practice", check: "Check my solo", licks: "Licks", solos: "Solos", more: "More" };
// What the click and the licks have to themselves: the page without a chart, and the lick book.
const PLAIN = ["band", "practice", "check", "more"];

/** @param {{ store: () => object, save: () => void, go: (hash: string) => void, songOf: (id: string) => object|null, kept: () => void, path: object }} page */
export function createSongView({ store, save, go, songOf, kept, path }) {
  let song = null; // the song as the list has it
  let chart = null; // what the page shows: the song with its changes, or a lick that is practised
  let side = ""; // what is open beside the chart
  let steps = [];
  let shapes = [];
  let key = keyAt("C");
  let sel = 0; // the step that shows on the neck
  let left = Infinity; // beats until the next chord, while the band plays
  let laps = 0; // chords heard since the start, for the note to land on
  let from = 0; // the bar where the band started
  let part = null; // the bars to repeat, [first, last]
  let bars = null; // what the band plays now, and where its bars are on the chart
  let given = []; // the chords that this page gave to the band. Other chords there are a lick or a drill.
  let groove = "off"; // the drums of this song, also while they are off
  let count = null; // the count-in of the song, while a jump plays without one
  let jump = false;
  let whole = false; // the next start is from the first bar, all of it
  let taken = null; // the last solo that was checked: { bars, text }
  let drawn = "";
  let form = null; // the sections of the chart: { name, sections }
  // A solo that is open beside the chart. Then the buttons at the bottom play it, and the chart and its key follow it.
  let solo = null; // { chart, lay, semis, kind }: `lay` says where the solo is on this chart, null when the page cannot tell
  let spot = -1; // the step that the solo is at
  let loopPart = null; // the part of the song that the solo repeats, { part, a, b }
  let heardTo = 0; // the beat that sounded last
  let bassist = false; // the person plays the bass now, so the bass of the band rests

  const playing = () => desk.playing;
  const plain = () => song?.kind === "metronome";
  const mine = () => store().songs[song.id] ?? {};
  const shift = () => (lent() ? 0 : solo?.lay ? (solo.lay.key + solo.semis + 24) % 12 : store().shift[song.id] ?? 0);
  const marked = () => (solo ? loopPart?.part ?? null : part); // the part that repeats
  const keep = (change) => {
    const all = { ...mine(), ...change };
    for (const k of Object.keys(all)) if (all[k] === undefined) delete all[k];
    store().songs[song.id] = all;
    save();
  };
  /** The band has other chords than this song: a lick is practised. */
  const lent = () => formToText(desk.state.harmony.form) !== formToText(given);
  const own = () => ({ ...song, ...(mine().chart ?? { form: song.form, full: song.full }) });
  const shown = () => own().form.map((bar) => bar.map((c) => transposeChord(c, store().shift[song.id] ?? 0)));
  const chordAt = (bar) => steps.filter((s) => s.bar === bar).map((s) => chordIn("span", "", s.text, { shift: shift(), key, simple: !chart.full }).textContent).join(" ");

  // ---- the setup of a song
  function setupOf() {
    const m = mine();
    const old = m.setup && decodeShare(m.setup);
    const s = old || (plain() ? defaultState() : { ...bandSetup(song, m), practice: { ...defaultState().practice, countIn: 1 } });
    if (plain()) return s;
    if (!old) s.mix.click = 0;
    groove = s.groove.style !== "off" ? s.groove.style : m.groove ?? "off";
    const { on, mix } = store();
    s.harmony.on = on.chords;
    s.bass.on = on.bass;
    s.groove.style = on.drums ? groove : "off";
    Object.assign(s.mix, mix);
    return withForm(s, shown());
  }
  function openSetup() {
    const s = setupOf();
    given = s.harmony.form;
    desk.open(s, { name: plain() ? "" : song.name, mine: song.group === "saved" ? song.id : null });
  }
  desk.hooks.save = (s) => {
    if (!song) return;
    if (plain()) keep({ setup: encodeShare(s) });
    else if (!lent()) {
      if (s.groove.style !== "off") groove = s.groove.style;
      const { on, mix } = store();
      on.chords = s.harmony.on;
      if (!bassist || s.bass.on) on.bass = s.bass.on;
      if (groove !== "off") on.drums = s.groove.style !== "off";
      for (const k of Object.keys(mix)) mix[k] = s.mix[k];
      const t = structuredClone(withForm(s, [["Cmaj7"]]));
      t.groove.style = groove;
      if (count !== null) {
        if (s.practice.countIn) count = null;
        else t.practice.countIn = count;
      }
      keep({ setup: encodeShare(t), bpm: undefined, band: undefined, groove: groove === "off" ? undefined : groove });
    }
    // The setup is on the page after this call, so the page looks at it then.
    queueMicrotask(look);
  };
  /** Draws the chart again when its chords or its meter are others now, and always what the band is set to. */
  function look() {
    if (!song) return;
    const now = JSON.stringify([lent(), lent() && desk.state.harmony.form, desk.state.pattern.beats, song.id]);
    if (now !== drawn) return draw();
    showDock();
  }

  // ---- play
  desk.hooks.beforeStart = () => {
    bars = null;
    if (!song || plain() || lent()) return;
    if (whole) [from, part, whole] = [0, null, false];
    else {
      from = steps[sel]?.bar ?? 0;
      if (desk.listen.on && !jump) from = part ? part[0] : 0; // a solo is read from the top
      if (part && (from < part[0] || from > part[1])) from = part[0];
    }
    bars = barsFrom(shown(), from, part);
    given = bars.form;
    desk.setForm(given);
    sel = stepAt(steps, from);
    laps = 0;
    clearCheck();
    guide.starts();
    showParts();
    mark();
    showNeck();
  };
  desk.hooks.fromTheTop = () => (whole = true);
  desk.hooks.playing = (on) => {
    document.body.classList.toggle("plays", on);
    if (on && song) mark();
  };
  desk.hooks.stopped = ({ take, restarting }) => {
    if (!song || restarting) return;
    if (bassist) bassDone();
    const barOf = bars?.barOf ?? ((b) => b);
    const other = lent();
    if (count !== null) desk.state.practice.countIn = count;
    count = null;
    left = Infinity;
    if (take && !other) showTake(take, barOf);
    if (!plain() && !other) {
      given = shown();
      desk.setForm(given);
      sel = stepAt(steps, from);
    }
    bars = null;
    jump = false;
    mark();
    showNeck();
    showDock();
  };
  desk.hooks.frame = (beat) => {
    if (!song || plain()) return;
    heardTo = beat;
    const s = desk.state;
    const at = formPosition(s.harmony.form, s.pattern.beats, s.practice.countIn).at(beat);
    if (!at) return;
    if (bassist && at.chorus) return desk.stop(); // once through the song is enough
    const i = stepAt(steps, bars ? bars.barOf(at.formBar) : at.formBar, at.inBar);
    if (i < 0) return;
    const was = isNear(left, steps[sel].span);
    left = steps[i].start + steps[i].span - at.inBar;
    if (i === sel && was === isNear(left, steps[i].span)) return;
    if (i !== sel) laps++;
    sel = i;
    mark();
    showNeck();
  };
  /** While the band plays it goes to another bar at once, with no count-in. */
  function jumpTo(i) {
    desk.stop();
    sel = i;
    count = desk.state.practice.countIn;
    desk.state.practice.countIn = 0;
    jump = true;
    desk.start();
  }

  // ---- drawing
  function showChart() {
    $("chart").hidden = plain() || (song.kind === "licks" && !lent());
    if ($("chart").hidden) return $("chart").replaceChildren();
    const parts = new Map((form?.sections ?? []).map((s) => [s.start, s]));
    const view = side === "neck" ? store().view : "";
    const part = marked();
    const heat = side === "check" && taken && !lent() ? taken.bars : new Map();
    let wide = 0; // the widest chord that shares its bar: the others that share one get its size, unless it is a long one
    const rows = chart.form.map((_, b) => {
      const here = steps.flatMap((s, i) => (s.bar === b ? [i] : []));
      const s = parts.get(b);
      const e = el("div", `bar${here.length > 2 ? " many" : here.length === 2 ? " n2" : ""}${s ? " part" : ""}${part && (b < part[0] || b > part[1]) ? " out" : ""}${parts.has(b - (b % 4)) ? " top" : ""}`);
      if (s) {
        const on = part?.[0] === s.start && part[1] === s.start + s.bars - 1;
        const t = el("button", "sec", s.label);
        Object.assign(t, { type: "button", title: on ? "Play the whole song" : `Repeat ${s.label}` });
        t.dataset.part = `${s.start},${s.start + s.bars - 1}`;
        t.setAttribute("aria-pressed", String(on));
        t.setAttribute("aria-label", `Repeat ${s.label}, bars ${s.start + 1} to ${s.start + s.bars}`);
        e.append(t);
      }
      const r = guide.marks.get(b);
      if (r !== undefined) {
        e.classList.add(r ? "got" : "lost");
        e.append(Object.assign(el("span", "pct", r ? "✓" : "✕"), { title: r ? "You played the root" : "No root here" }));
      }
      const h = heat.get(b);
      if (h) {
        e.classList.add("heat");
        e.style.setProperty("--heat", String(h.share));
        e.append(Object.assign(el("span", "pct", `${Math.round(h.share * 100)}%`), { title: `${h.inside} of ${h.n} notes` }));
      }
      for (const i of here) {
        const c = chordIn("button", "ch", steps[i].text, { shift: shift(), key, simple: !chart.full });
        c.type = "button";
        c.setAttribute("aria-label", `Bar ${b + 1}, ${c.textContent}`);
        const more = underChord(view, { step: steps[i], before: steps[i - 1], scale: view === "scale" ? scaleById(scaleAt(steps, i, mine().scales)).name : "", shape: shapes[i], flats: key.flats });
        if (more) {
          const name = el("span", "nm");
          name.append(...c.childNodes);
          c.append(name, more);
        }
        c.dataset.step = i;
        if (here.length > 1) wide = Math.max(wide, Number(c.style.getPropertyValue("--w")));
        e.append(c);
      }
      return e;
    });
    $("chart").dataset.view = view;
    $("chart").style.setProperty("--wide", String(Math.min(2.2, wide)));
    $("chart").replaceChildren(...rows);
    showStrip();
    mark();
  }
  /** The form over the chart, AABA: one button for each section, as wide as it is long. It goes there; the letter on the chart repeats it. */
  function showStrip() {
    const strip = $("form-strip");
    strip.hidden = $("chart").hidden || !form || lent();
    if (strip.hidden) return strip.replaceChildren();
    return strip.replaceChildren(
      el("span", "form-name", form.kind ?? form.name),
      ...form.sections.map((s) => {
        const b = el("button", "btn form-chip", s.label);
        const end = s.start + s.bars;
        b.type = "button";
        b.style.flexGrow = s.bars;
        b.dataset.bar = s.start;
        b.disabled = Boolean(solo && !solo.lay?.at); // the page does not know the bars of this recording
        b.setAttribute("aria-label", `Go to ${s.label}, bars ${s.start + 1} to ${end}`);
        b.append(el("small", "", `${s.start + 1}–${end}`));
        return b;
      }),
    );
  }
  const editing = () => side === "more" && $("more-edit").open && !lent();
  /** The place of a step in the bars of the band, which hold one or two chords. */
  function placeOf(i) {
    const all = steps.filter((s) => s.bar === steps[i].bar);
    const two = chart.form[steps[i].bar].length === 2;
    return { bar: steps[i].bar, k: two && all.indexOf(steps[i]) >= all.length / 2 ? 1 : 0 };
  }
  function mark() {
    const lit = solo ? spot >= 0 : side === "neck" || playing();
    const at = solo ? spot : sel;
    const edit = editing() ? desk.picked : null;
    for (const c of $("chart").querySelectorAll(".ch")) {
      const i = Number(c.dataset.step);
      c.classList.toggle("on", lit && i === at);
      const p = edit && placeOf(i);
      c.classList.toggle("edit", Boolean(p && p.bar === edit.bar && p.k === edit.k));
    }
    const here = steps[at] && locate(form, steps[at].bar);
    [...$("form-strip").querySelectorAll(".form-chip")].forEach((b, i) => b.setAttribute("aria-pressed", String(here?.index === i)));
    if (playing() || (solo && lit)) keepInSight();
  }
  /** Brings the marked bar, and while the band plays the bar after it, into the part of the screen that is free: above the buttons, and on a phone above the open panel. */
  function keepInSight(at) {
    const marked = $("chart").children[at] ?? $("chart").querySelector(".on, .edit")?.closest(".bar");
    if (!marked) return;
    const bar = marked.getBoundingClientRect();
    const end = playing() && marked.nextElementSibling ? marked.nextElementSibling.getBoundingClientRect().bottom : bar.bottom;
    const over = side && getComputedStyle($("side")).position === "fixed";
    const below = $(over ? "side" : "dock").getBoundingClientRect().top;
    if (bar.top < 0 || end > below) scrollBy({ top: bar.top - Math.max(0, below - bar.height) / 3 });
  }
  const notesOf = (i) => neckNotes(steps[i].chord, store().view, { scale: store().view === "scale" ? scaleAt(steps, i, mine().scales) : "", shape: shapes[i], flats: key.flats });
  const pretty = (name) => name.replace(/b$/, "♭").replace(/#$/, "♯");
  const note = (pc) => pretty(noteName(pc, key.flats));
  /** One line of advice for the chord that shows: the note to land on, or how the notes or the hand move on. */
  function tipFor(v, n) {
    const s = steps[sel];
    const next = steps[n];
    if (v === "guide" && leads(s.chord, next.chord) && next.chord !== s.chord) {
      const [a, b] = [note(guidesOf(s.chord).seventh), note(guidesOf(next.chord).third)];
      return a === b ? `${a} stays for the next chord` : `${a} falls to ${b}`;
    }
    if (v === "voicing") return next.chord === s.chord ? "" : `The hand: ${handMove(shapes[sel], shapes[n])}`;
    if (v === "arpeggio" || v === "scale") {
      const t = targetFor(s.chord, key.flats, laps + sel);
      return t ? `Land on the ${t.label}: ${pretty(t.note)}` : "";
    }
    return "";
  }
  function showNeck() {
    if (side !== "neck" || !steps.length) return;
    const v = store().view;
    for (const b of $("pane-neck").querySelectorAll("[data-view]")) b.setAttribute("aria-pressed", String(b.dataset.view === v));
    $("more").value = ["guide", "voicing", "function"].includes(v) ? v : "";
    const s = steps[sel];
    const n = stepAfter(steps, sel, part);
    const other = steps[n].chord !== s.chord;
    const scale = scaleAt(steps, sel, mine().scales);
    const look = { shift: shift(), key, simple: !chart.full };
    $("now").replaceChildren(...chordIn("span", "", s.text, look).childNodes);
    $("what").textContent = v === "scale" ? scaleById(scale).name : v === "function" ? signs(s.numeral) : "";
    $("next").replaceChildren(...(other ? ["next ", chordIn("b", "", steps[n].text, look)] : []));
    const near = playing() && other && isNear(left, s.span);
    const dots = notesOf(sel);
    $("neck").replaceChildren(drawNeck(dots, near ? comingNotes(dots, notesOf(n), v) : [], `${$("now").textContent} ${$("what").textContent}`.trim()));
    $("tip").textContent = tipFor(v, n);
    $("hear").disabled = playing();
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
    const s = desk.state;
    $("solo-transport").hidden = !solo;
    if (!solo) $("solo-parts").hidden = true;
    $("band-transport").hidden = $("parts").hidden = Boolean(solo);
    $("dock").hidden = song.kind === "licks" && !lent();
    const on = { chords: s.harmony.on, bass: s.bass.on, drums: s.groove.style !== "off" };
    for (const b of $("parts").children) b.setAttribute("aria-pressed", String(on[b.dataset.on]));
    $("parts").querySelector('[data-on="drums"]').hidden = !lent() && groove === "off" && !on.drums;
    const { sound, comp } = s.harmony;
    $("style").value = BAND_STYLES.find((b) => b.groove.style === groove && b.keys.sound === sound && b.keys.comp === comp)?.id ?? "";
    const r = s.practice;
    // A dot on a name: something in there is on.
    const lit = { practice: Boolean(r.gap || r.ladder || r.trade || part), check: desk.listen.on, band: s.mix.click > 0 && !plain() };
    for (const b of $("opens").children) b.classList.toggle("lit", Boolean(lit[b.dataset.open]));
    document.body.classList.toggle("tells", Boolean(r.gap || r.ladder));
  }
  function showParts() {
    const list = form?.sections ?? [];
    $("part").parentNode.hidden = !list.length || lent();
    $("part").replaceChildren(new Option("Whole song", ""), ...list.map((s) => new Option(`${s.label}, bars ${s.start + 1}–${s.start + s.bars}`, `${s.start},${s.start + s.bars - 1}`)));
    $("part").value = part ? part.join() : "";
  }
  function setPart(next) {
    part = next;
    const at = part && (steps[sel].bar < part[0] || steps[sel].bar > part[1]) ? stepAt(steps, part[0]) : sel;
    if (playing() && !lent()) jumpTo(part ? stepAt(steps, part[0]) : at);
    else sel = at;
    showParts();
    showChart();
    showNeck();
    showDock();
  }

  // ---- what opens beside the chart
  const solos = createSolosPanel({
    turned(view) {
      if (view === "work") desk.stop();
      $("side").classList.toggle("player", view === "work");
      follow();
    },
  });
  /** Looks at the solo that is open, on every picture of the screen, and brings the buttons and the chart to it. */
  let watching = 0;
  function follow() {
    cancelAnimationFrame(watching);
    if (!song || side !== "solos") return;
    watching = requestAnimationFrame(follow);
    const s = solos.player?.state();
    if (!s) return solo && leaveSolo();
    const other = !solo || solo.chart !== s.chart || solo.kind !== s.kind || solo.id !== s.id || solo.of !== chart.form;
    if (other) {
      // The record keeps the key of the solo that was written down from it, but the page knows no bar lines of it.
      const lay = s.pair && solo?.lay ? { ...solo.lay, at: null } : s.chart && !lent() ? layOver(s.chart, own().form) : null;
      solo = { chart: s.chart, kind: s.kind, id: s.id, lay, semis: s.semis };
      spot = -1;
      loopPart = null;
      solos.player.keyed(Boolean(lay?.at));
      draw();
      solo.of = chart.form;
    } else if (solo.semis !== s.semis) {
      solo.semis = s.semis;
      if (solo.lay) draw();
      solo.of = chart.form;
    }
    showSolo(s);
    if (loopPart && (!s.loop || Math.abs(s.loop.a - loopPart.a) > 0.02 || Math.abs(s.loop.b - loopPart.b) > 0.02)) {
      loopPart = null;
      showChart();
    }
    const at = solo.lay?.at && barOf(s.chart, s.t);
    const now = at ? stepAt(steps, solo.lay.at[at.i], at.into * desk.state.pattern.beats) : -1;
    if (now === spot) return;
    spot = now;
    if (spot >= 0) sel = spot; // the neck opens at this chord
    mark();
  }
  function leaveSolo() {
    solo = loopPart = null;
    spot = -1;
    draw();
  }
  function showSolo(s) {
    const word = s.playing ? "Pause" : "Play";
    if ($("solo-play").textContent !== word) $("solo-play").textContent = word;
    const rate = `${Math.round(s.rate * 100)}%`;
    if (document.activeElement !== $("solo-rate") && $("solo-rate").value !== rate) $("solo-rate").value = rate;
    if ($("solo-parts").hidden !== !s.parts) $("solo-parts").hidden = !s.parts;
    for (const b of $("solo-parts").children) {
      const on = String(Boolean(s.parts?.[b.dataset.soloOn]));
      if (b.getAttribute("aria-pressed") !== on) b.setAttribute("aria-pressed", on);
    }
  }
  /** A bar or a part of the chart, played by the solo. */
  const barNow = () => barOf(solo.chart, solos.player.state().t)?.i ?? 0;
  function soloTo(bar) {
    const i = playedAt(solo.lay.at, bar, barNow());
    if (i >= 0) solos.player.seek(Math.max(0, solo.chart.bars[i].t));
  }
  function soloPart(next) {
    const at = next && stretchOf(solo.chart, solo.lay.at, next, barNow());
    if (next && !at) return;
    solos.player.repeat(at && { ...at, name: $("part").querySelector(`[value="${next}"]`)?.textContent ?? "" });
    loopPart = at && { part: next, ...at };
    showChart();
  }
  function open(what) {
    const was = side;
    side = what;
    if (side !== "solos" && solo) {
      solos.rest();
      return leaveSolo();
    }
    $("side").hidden = !side;
    $("stage").classList.toggle("open", Boolean(side));
    $("stage").classList.toggle("wide", side === "solos");
    for (const p of PANELS) $(`pane-${p}`).hidden = side !== p;
    $("side-name").textContent = NAMES[side] ?? "";
    for (const b of $("opens").children) b.setAttribute("aria-expanded", String(b.dataset.open === side));
    if (side === "solos") {
      solos.show(song);
      if (side !== was) follow();
    } else if (was === "solos") solos.rest();
    $("side").classList.toggle("player", side === "solos" && !$("solo-work").hidden);
    showChart();
    showNeck();
    if (side !== was) $("side").scrollTop = 0;
    if (side === "neck") keepInSight();
  }
  /** The address says what is open, so a link can open it. The way back still goes to the list. */
  function turn(what) {
    open(what);
    history.replaceState(history.state, "", `#${song.id}${what ? `/${what === "neck" ? "play" : what}` : ""}`);
  }
  function close() {
    const b = $("opens").querySelector(`[data-open="${side}"]`);
    turn("");
    b?.focus({ preventScroll: true });
  }

  function draw() {
    const other = lent();
    drawn = JSON.stringify([other, other && desk.state.harmony.form, desk.state.pattern.beats, song.id]);
    const { beats } = desk.state.pattern;
    chart = other ? { name: desk.tune.name, form: desk.state.harmony.form, full: null, key: analyze(desk.state.harmony.form).key.name } : own();
    key = keyAt(chart.key, shift());
    steps = plain() ? [] : stepsOf({ ...chart, beats }, shift());
    shapes = plain() ? [] : voiceForm(steps.map((s) => s.chord));
    form = plain() ? null : detectForm(chart.form);
    sel = Math.max(0, Math.min(sel, steps.length - 1));
    document.body.dataset.view = song.kind ?? "song";
    document.body.classList.toggle("lent", other);
    $("lent").hidden = !other;
    $("lent-text").textContent = other ? desk.tune.name || "A drill" : "";
    $("lent-back").textContent = song.kind === "licks" ? "Back to the licks" : "Back to the song";
    $("name").textContent = song.name;
    const held = other || Boolean(solo?.lay && !solo.lay.at); // a video keeps its key
    $("key").textContent = keyAt(song.key, solo?.lay ? shift() : store().shift[song.id] ?? 0).name;
    $("key").disabled = held || !(solo?.lay ? solo.semis : store().shift[song.id]);
    $("key").title = solo?.lay ? "Back to the key of the record" : "Back to the key of the chart";
    $("down").disabled = $("up").disabled = held;
    $("key").setAttribute("aria-label", solo?.lay?.at ? key.name : shift() ? `${key.name}. Back to ${keyAt(song.key).name}` : key.name);
    $("plain").hidden = !plain();
    place();
    $("chart-back").hidden = !mine().chart;
    const under = plain() ? [] : [beats !== 4 || desk.state.pattern.den !== 4 ? `${beats}/${desk.state.pattern.den}` : "", song.cut && !other ? "The first 64 bars. The chart is longer." : "", mine().chart && !other ? "With your changes" : "", solo?.lay ? (shift() || solo.lay.key ? `The record is in ${keyAt(song.key, solo.lay.key).name}` : "") : solo ? "The chart does not follow this one" : ""];
    $("under").replaceChildren(...(song.kind === "licks" ? [] : under.filter(Boolean).map((t) => el("span", "", t))));
    showDock();
    showParts();
    solos.count(song, $("opens").querySelector('[data-open="solos"]'));
    open(side);
  }
  /** The click has its page to itself: its controls are in the middle there, and in a song they are in the panel Band. */
  function place() {
    const click = $("click-panel");
    if (plain()) {
      $("dialside").append($("speed"));
      $("plain").append(click);
      click.hidden = false;
      $("levels-more").open = true;
    } else if (click.parentNode === $("plain")) {
      $("sec-sound").before($("pane-band").querySelector(".mixer"));
      $("pane-band").querySelector(".mixer").before($("speed"));
      $("detail-sound").prepend(click);
      click.hidden = true;
    }
  }

  // ---- Check my solo
  function showTake({ h }, barOf) {
    $("check-more").hidden = false;
    if (plain()) {
      $("check-more").open = true;
      return turn("check");
    }
    if (!desk.state.harmony.on && !desk.state.bass.on) return;
    const at = byBar(h.rows, barOf);
    const say = verdict(h.rows, at, chordAt, key.flats);
    taken = { bars: say.enough ? at : new Map(), text: say.text };
    $("check-say").textContent = say.text;
    $("check-result").hidden = false;
    $("check-result").querySelector(".lr-legend").hidden = !say.enough;
    if (side !== "check") turn("check");
    else showChart();
  }
  function clearCheck() {
    if (!taken) return;
    taken = null;
    $("check-result").hidden = true;
    if (side === "check") showChart();
  }
  $("check").addEventListener("click", async () => {
    if (playing()) desk.stop();
    if (await desk.listen.open()) await desk.start();
    showDock();
  });

  // ---- a step of the path to learn this song
  const guide = createGuide({
    desk,
    path,
    go,
    openPanel: (what) => side !== what && turn(what),
    playRoots,
    changed: () => song && showChart(),
  });
  desk.hooks.formGame = (result) => guide.formDone(result);
  desk.hooks.drill = () => Boolean(guide.step) && side !== "check"; // it is a step, not a solo to report on
  /** The band without its bass, once through the song, while the microphone listens for the roots. */
  async function playRoots() {
    desk.stop();
    const s = desk.state;
    if (!s.harmony.on && s.groove.style === "off" && !s.mix.click) return desk.notice("Switch Piano or Drums on first: you need something to play with.");
    if (!(await desk.listen.open())) return null;
    bassist = whole = true;
    desk.licks.quiet(true);
    desk.state.bass.on = false;
    desk.commit();
    await desk.start();
    if (!playing()) restBassist();
    return null;
  }
  function restBassist() {
    bassist = false;
    desk.licks.quiet(false);
    desk.state.bass.on = store().on.bass;
    queueMicrotask(() => desk.commit());
  }
  function bassDone() {
    const { pattern, practice } = desk.state;
    guide.rootsDone(desk.listen.notes, { form: bars.form, beats: pattern.beats, countIn: practice.countIn, end: heardTo });
    restBassist();
  }

  // ---- choices
  function move(by) {
    if (solo?.lay) return solos.player.pitch(by ? solo.semis + by : 0);
    const was = store().shift[song.id] ?? 0;
    const n = (was + by + 12) % 12;
    if (by && n) store().shift[song.id] = n;
    else delete store().shift[song.id];
    save();
    given = bars ? barsFrom(shown(), from, part).form : shown();
    desk.setForm(given);
    draw();
  }
  desk.hooks.transpose = move;
  const setView = (v) => {
    store().view = v;
    save();
    showChart();
    showNeck();
    keepInSight();
  };
  $("style").append(new Option("Your own mix", ""), ...BAND_STYLES.map((b) => new Option(b.name, b.id)));
  $("style").addEventListener("change", (e) => {
    const id = e.target.value;
    if (!id) return;
    Object.assign(store().on, { chords: true, bass: true, drums: true });
    desk.applyBand(id);
  });
  for (const id of ["down", "up", "key"]) $(id).addEventListener("click", () => move({ down: -1, up: 1, key: 0 }[id]));
  $("parts").addEventListener("click", (e) => {
    const k = e.target.dataset.on;
    if (k) $({ chords: "harmony-toggle", bass: "bass-toggle", drums: "drums-toggle" }[k]).click();
  });
  $("part").addEventListener("change", (e) => setPart(e.target.value ? e.target.value.split(",").map(Number) : null));
  $("opens").addEventListener("click", (e) => e.target.dataset.open && turn(e.target.dataset.open === side ? "" : e.target.dataset.open));
  $("side-close").addEventListener("click", close);
  $("pane-neck").addEventListener("click", (e) => e.target.dataset.view && setView(e.target.dataset.view));
  $("more").addEventListener("change", (e) => setView(e.target.value || "arpeggio"));
  $("hear").addEventListener("click", () => desk.audition(steps[sel].chord));
  $("choose").addEventListener("click", (e) => {
    if (!e.target.value) return;
    keep({ scales: pickScale(mine().scales, steps[sel].home, e.target.value, $("everywhere").checked && !$("everywhere-row").hidden) });
    showChart();
    showNeck();
  });
  $("lent-back").addEventListener("click", () => {
    desk.licks.back();
    if (lent()) openSetup(); // a drill of another visit
    draw();
  });
  // A tap on a chord shows it on the neck, or picks it for a change. While the band plays, the band goes there too.
  $("chart").addEventListener("click", (e) => {
    const t = e.target.closest(".sec");
    const next = t && (t.getAttribute("aria-pressed") === "true" ? null : t.dataset.part.split(",").map(Number));
    if (solo) {
      const bar = e.target.closest(".bar");
      if (!solo.lay?.at) return;
      if (t) soloPart(next);
      else if (bar) soloTo([...$("chart").children].indexOf(bar));
      return;
    }
    if (t) return setPart(next);
    const c = e.target.closest(".ch") ?? e.target.closest(".bar")?.querySelector(".ch");
    if (!c) return;
    const i = Number(c.dataset.step);
    if (editing()) {
      if (bars) desk.stop();
      const p = placeOf(i);
      desk.pick(p.bar, p.k);
      sel = i;
      mark();
      return desk.audition(chart.form[p.bar] && desk.state.harmony.form[p.bar][p.k]);
    }
    if (playing() && !lent()) return jumpTo(i);
    sel = i;
    if (!side) return turn("neck");
    mark();
    showNeck();
    if (side === "neck") keepInSight();
  });
  $("form-strip").addEventListener("click", (e) => {
    const b = e.target.closest(".form-chip");
    if (!b) return;
    const bar = Number(b.dataset.bar);
    if (solo) {
      if (loopPart && (bar < loopPart.part[0] || bar > loopPart.part[1])) soloPart(null);
      return soloTo(bar);
    }
    const out = part && (bar < part[0] || bar > part[1]);
    if (out) {
      part = null; // it goes there, so the part that was repeated is over
      showParts();
    }
    if (playing()) jumpTo(stepAt(steps, bar));
    else sel = stepAt(steps, bar);
    if (out) showChart();
    mark();
    showNeck();
    showDock();
    keepInSight(bar);
  });
  $("more-edit").addEventListener("toggle", () => {
    mark();
    if (editing()) keepInSight();
  });

  // ---- changing the chart
  desk.hooks.beforeEdit = () => {
    if (lent()) desk.licks.back();
    if (bars) desk.stop(); // the band may have started in the middle of the song
  };
  desk.hooks.edited = (form) => {
    const next = editChart(own(), form, store().shift[song.id] ?? 0);
    keep({ chart: isWritten(next, song) ? undefined : next });
    given = form.map((bar) => [...bar]);
    part = null;
    queueMicrotask(() => {
      draw();
      mark();
      keepInSight();
    });
  };
  $("chart-back").addEventListener("click", () => {
    const was = mine().chart;
    const put = (c) => {
      desk.stop();
      keep({ chart: c });
      given = shown();
      desk.setForm(given);
      draw();
    };
    put(undefined);
    desk.notice("Your changes are out of the chart.", () => put(was));
  });
  desk.hooks.kept = (id) => {
    kept();
    if (id) {
      // The changes are in the new song now, so the first one is as it was.
      if (song.group !== "saved") keep({ chart: undefined });
      go(id);
    } else if (song.group === "saved") go("");
  };
  desk.hooks.shared = () => (plain() || lent() ? desk.state : withForm(desk.state, shown()));
  desk.hooks.reset = () => {
    const before = { song: store().songs[song.id], shift: store().shift[song.id] };
    const put = ({ song: s, shift: n }) => {
      desk.stop();
      if (s) store().songs[song.id] = s;
      else delete store().songs[song.id];
      if (n) store().shift[song.id] = n;
      else delete store().shift[song.id];
      save();
      openSetup();
      draw();
    };
    part = null;
    put(before.song?.chart ? { song: { chart: before.song.chart } } : {});
    desk.notice("Back to the first setup.", () => put(before));
  };
  desk.hooks.loadTune = (id) => {
    const t = songOf(id);
    if (t) go(t.id, side);
  };
  desk.hooks.away = () => !song || $("dock").hidden || Boolean(solo);

  // ---- the buttons of a solo
  $("solo-play").addEventListener("click", () => solos.player?.toggle());
  $("solo-slower").addEventListener("click", () => solos.player?.faster(-1));
  $("solo-faster").addEventListener("click", () => solos.player?.faster(1));
  $("solo-rate").addEventListener("focus", (e) => e.target.select());
  $("solo-rate").addEventListener("keydown", (e) => e.key === "Enter" && e.target.blur());
  $("solo-rate").addEventListener("change", (e) => {
    const n = parseFloat(e.target.value);
    if (n > 0) solos.player?.speed(n / 100);
  });
  $("solo-parts").addEventListener("click", (e) => e.target.dataset.soloOn && solos.player?.part(e.target.dataset.soloOn));
  document.addEventListener("keydown", (e) => {
    if (!solo || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.("textarea, select, input")) return;
    if (!solos.player?.key(e.key, e.shiftKey)) return;
    e.preventDefault();
    if (e.target.tagName === "BUTTON") e.target.blur();
  });

  // The chart ends above the buttons and above an open panel.
  const room = new ResizeObserver(() => {
    const root = document.documentElement.style;
    const calls = ["call", "form-tap"].reduce((n, id) => n + $(id).offsetHeight, 0);
    root.setProperty("--dock", `${$("dock").offsetHeight + calls}px`);
    const side = `${$("side").offsetHeight}px`;
    const grown = root.getPropertyValue("--side") !== side;
    root.setProperty("--side", side);
    fitSide();
    if (grown && $("side").offsetHeight && steps.length) keepInSight(); // now the page is long enough to scroll that far
    if (spot >= 0) requestAnimationFrame(() => keepInSight()); // another window: the bar of the solo stays in it
  });
  /** The panel beside the chart ends above the buttons, wherever the page is scrolled to. It grows as the title scrolls away, but not past the chart: that would make the page longer under the hand that scrolls. */
  function fitSide() {
    if (!song) return;
    const calls = ["call", "form-tap"].reduce((n, id) => n + $(id).offsetHeight, 0);
    const free = innerHeight - $("dock").offsetHeight - calls - 12;
    const top = $("stage").getBoundingClientRect().top;
    const first = free - top - scrollY;
    const root = document.documentElement.style;
    root.setProperty("--first", `${Math.floor(first)}px`);
    root.setProperty("--room", `${Math.floor(Math.max(first, Math.min(free - Math.max(12, top), $("sheet").offsetHeight)))}px`);
  }
  for (const id of ["dock", "side", "call", "form-tap", "sheet", "name"]) room.observe($(id));
  addEventListener("scroll", fitSide, { passive: true });
  addEventListener("resize", fitSide);
  document.addEventListener("keydown", (e) => {
    if (song && side && e.key === "Escape" && !document.querySelector(".side .panel:not([hidden]) :focus")) close();
  });
  window.addEventListener("message", (e) => {
    if (e.origin === location.origin && e.data?.from === "transcribe" && e.data.plays) desk.stop();
  });

  return {
    /** Shows a song, with a panel open beside it, or with a step of the path over the chart. */
    show(next, panel = "", step = "") {
      const allowed = next.kind === "metronome" ? PLAIN : next.kind === "licks" ? ["licks"] : PANELS;
      const fresh = next !== song;
      if (fresh) {
        desk.stop();
        desk.licks.leave();
        song = next;
        sel = from = laps = 0;
        part = bars = taken = null;
        $("check-result").hidden = $("check-more").hidden = true;
        solos.leave();
        solo = loopPart = null;
        openSetup();
      }
      if (guide.step !== step && playing()) desk.stop(); // the band of one step does not play on in the next
      guide.show(next, step);
      side = allowed.includes(panel) ? panel : next.kind === "licks" ? "licks" : "";
      draw();
    },
    hide() {
      desk.stop();
      guide.show(null);
      solos.leave();
      solo = loopPart = null;
      song = null;
      side = "";
      $("dock").hidden = true;
      delete document.body.dataset.view;
    },
    /** A panel with a part of it unfolded: a new progression opens where it is written. */
    write() {
      $("more-edit").open = true;
      $("write-text").focus({ preventScroll: true });
      $("write-text").select();
    },
  };
}
