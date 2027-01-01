// The metronome page: wires the controls to the state, and the state to the audio.
//
// Flow: a control changes `state` (choices that tie settings together go through edits.js and apply()),
// commit() cleans it, saves it, redraws, and tells the
// transport. Most changes are read by the click generator on its next pull, so they take
// effect within a fraction of a second. A tempo change calls retempo() so the beat does not
// jump; a change to the bar structure restarts the run so the bar count stays honest.
import { createAudio } from "./audio.js?v=20270101j";
import { createTransport, routeEvents, dueEvents } from "./transport.js?v=20270101j";
import { barPlays } from "./overlay.js?v=20270101j";
import { clampBpm, tempoWord, createTapTempo } from "./tempo.js?v=20270101j";
import { SIGNATURES, groupingOptions, groupingLabel, accentsFromGrouping, matchGrouping } from "./meter.js?v=20270101j";
import { defaultState, normalizeState, encodeShare, decodeShare } from "./share.js?v=20270101j";
import { ROOTS, QUALITIES, PRESETS, parseChord, formatChord, transposeChord, voiceChord } from "./chords.js?v=20270101j";
import { COMP_STYLES } from "./comping.js?v=20270101j";
import { GROOVE_STYLES, GROOVE_NAMES, grooveFits, grooveMeter } from "./groove.js?v=20270101j";
import { BASS_STYLES, BASS_STYLE_NAMES, BASS_STYLE_NOTES } from "./bassline.js?v=20270101j";
import { KEYS, BASSES, KITS } from "./instruments.js?v=20270101j";
import { BAND_STYLES } from "./bands.js?v=20270101j";
import * as edits from "./edits.js?v=20270101j";
import { formPosition, ladderStep } from "./position.js?v=20270101j";
import { createTuneView } from "./tune.js?v=20270101j";
import { formToText, textToForm, loadMine, storeMine, withSaved } from "./mine.js?v=20270101j";
import { initRooms } from "./rooms.js?v=20270101j";
import { initOffline, holdScreen, releaseScreen } from "./offline.js?v=20270101j";
import { initExport } from "./export.js?v=20270101j";
import { initListen } from "./listen.js?v=20270101j";
import { createLinePlayer } from "./lineplayer.js?v=20270101j";
import { initLickRoom } from "./lickroom.js?v=20270101j";
import { initSitDrill } from "./sitview.js?v=20270101j";
import { initFormGame } from "./formgameview.js?v=20270101j";
import { TOP_100 } from "./top100.js?v=20270101j";
import { STANDARDS, MY_STANDARDS } from "./standards.js?v=20270101j";
import { MAX_FORM_BARS } from "./share.js?v=20270101j";

// The Songs page uses this module as its engine: it has the same controls in its panels, and draws the chart itself.
// A part that it leaves out is a spare element that nobody sees.
const inSongs = document.body.dataset.app === "songs";
const spare = {};
const $ = (id) => document.getElementById(id) ?? (inSongs ? (spare[id] ??= document.createElement(["preset", "chord-root", "chord-quality"].includes(id) ? "select" : "div")) : null);
/** What the Songs page wants to know. Empty on the metronome page. */
const hooks = {};
const STORE = "adelMetronome";

// ---- state ----
let state = defaultState();
let linkProblem = false;
let mode = "accent"; // what the beat bars set: "accent" or "chance"
{
  try {
    // A new visitor has no old choice to reset (see below).
    if (!localStorage.getItem(STORE)) localStorage.setItem("adelClickMode2", "1");
  } catch {
    /* storage blocked */
  }
  const hash = inSongs ? null : /^#p=(.+)$/.exec(location.hash);
  if (hash) {
    const fromLink = decodeShare(hash[1]);
    if (fromLink) state = fromLink;
    else linkProblem = true;
  }
  if (!hash || linkProblem) {
    try {
      const saved = localStorage.getItem(STORE);
      const restored = saved ? decodeShare(saved) : null;
      if (restored) {
        state = restored;
        // Earlier versions silenced the click whenever drums played. Reset that once; the choice is now explicit.
        if (!localStorage.getItem("adelClickMode2")) {
          state.mix.autoMute = false;
          localStorage.setItem("adelClickMode2", "1");
        }
      }
    } catch {
      /* storage blocked: start from defaults */
    }
  }
}

// ---- audio and transport ----
const audio = createAudio();
const transport = createTransport(() => state, (from, to) => licks?.knocks(from, to) ?? []);
const tapper = createTapTempo();
let run = null;
let timer = null;
let raf = 0;

const LOOKAHEAD = 0.2; // seconds of clicks queued ahead
const LOOKAHEAD_HIDDEN = 1.1; // background tabs run timers slowly, so queue further ahead

function tick() {
  const ctx = audio.ctx;
  if (!ctx || !run) return;
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  const now = ctx.currentTime;
  const pulled = transport.pullAll(now, document.hidden ? LOOKAHEAD_HIDDEN : LOOKAHEAD);
  audio.play(run, dueEvents(routeEvents(pulled, state), now));
}

let restarting = false;
let asked = 0; // a start that waits for its sounds is dropped when Stop comes first
async function start() {
  if (transport.running) return;
  player.stop();
  if (!restarting) hooks.beforeStart?.();
  const mine = ++asked;
  try {
    await audio.resume();
    // Recorded voices load first, but a slow connection never blocks the start for long.
    await Promise.race([Promise.all([audio.preload(state.pattern.sound), warm()]), new Promise((r) => setTimeout(r, 2500))]);
  } catch (err) {
    notice(err instanceof Error ? err.message : "Could not start audio.");
    return;
  }
  if (mine !== asked || transport.running) return;
  run = audio.createRun(state.mix);
  run.setDust(state.groove.dust, state.mix.groove);
  transport.start(audio.ctx.currentTime, 0.08);
  listen?.onStart();
  licks?.onStart();
  timer = setInterval(tick, 25);
  tick();
  setPlaying(true);
  holdScreen();
  raf = requestAnimationFrame(frame);
}

/** The beat you hear now. */
const beatNow = () => transport.beatAt(audio.ctx.currentTime - audio.outputLatency() - audio.chainDelay);

function stop() {
  asked++;
  if (!transport.running) return;
  const game = formGame.on;
  const drill = licks.onStop(beatNow());
  const sitting = sit.onStop();
  const take = listen.onStop({ drill: drill || game || sitting });
  formGame.onStop();
  clearInterval(timer);
  timer = null;
  cancelAnimationFrame(raf);
  transport.stop();
  if (run) run.stop();
  run = null;
  setPlaying(false);
  if (!inSongs) releaseScreen(); // a chart on a music stand stays lit
  hooks.stopped?.({ take, restarting });
  clearPlayhead();
  renderTempo();
  $("status").textContent = "Ready";
}

async function restart() {
  restarting = true;
  try {
    stop();
    await start();
  } finally {
    restarting = false;
  }
}

function toggle() {
  if (transport.running) stop();
  else start();
}

// ---- changing state ----
function save() {
  if (hooks.save) return hooks.save(state);
  try {
    localStorage.setItem(STORE, encodeShare(state));
  } catch {
    /* ignore */
  }
}

/** kind: "live" (read on the next pull), "tempo" (smooth tempo change), "restart" (new bar structure). */
function commit(kind = "live") {
  state = normalizeState(state);
  save();
  renderAll();
  if (!inSongs || transport.running) warm(); // a chart that is only read loads no sounds
  if (run) {
    run.setMix(state.mix);
    run.setDust(state.groove.dust, state.mix.groove);
  }
  if (!transport.running) return;
  if (kind === "tempo") transport.retempo();
  else if (kind === "restart") restart();
}

function setBpm(bpm) {
  state.pattern.bpm = clampBpm(bpm);
  commit("tempo");
}

// Takes the result of an edit (edits.js): the new setup, what the transport must do, and a line to show.
function apply(r) {
  if (!r) return;
  state = r.setup;
  commit(r.kind);
  if (r.notice) notice(r.notice, r.undo ? () => apply(r.undo(state)) : null);
}

function setMeter(sig) {
  apply(edits.setMeter(state, sig));
}

function setBars(n) {
  apply(edits.setBars(state, n));
}

function setGrouping(index) {
  const p = state.pattern;
  const one = accentsFromGrouping(groupingOptions(p.beats)[index]);
  p.levels = Array.from({ length: p.beats * p.bars }, (_, j) => one[j % p.beats]);
  commit();
}

function setSlot(slot, ratio) {
  const p = state.pattern;
  if (mode === "accent") {
    const level = ratio < 0.2 ? 0 : ratio < 0.65 ? 1 : 2;
    if (p.levels[slot] === level) return;
    p.levels[slot] = level;
  } else {
    const chance = Math.round(ratio * 20) / 20;
    if (p.chances[slot] === chance) return;
    p.chances[slot] = chance;
  }
  commit();
}

function nudgeSlot(slot, dir) {
  const p = state.pattern;
  if (mode === "accent") p.levels[slot] = Math.min(2, Math.max(0, p.levels[slot] + dir));
  else p.chances[slot] = Math.min(1, Math.max(0, Math.round((p.chances[slot] + dir * 0.05) * 20) / 20));
  commit();
}

// ---- controls ----
function makeSeg(el, options, onPick) {
  const key = JSON.stringify(options);
  if (el.dataset.key !== key) {
    el.dataset.key = key;
    el.replaceChildren(
      ...options.map(([value, text]) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "seg";
        b.textContent = text;
        b.dataset.value = JSON.stringify(value);
        b.addEventListener("click", () => onPick(value));
        return b;
      }),
    );
  }
  return (current) => {
    const want = JSON.stringify(current);
    for (const b of el.children) b.setAttribute("aria-pressed", String(b.dataset.value === want));
  };
}

const fillSelect = (el, values, label = (v) => String(v)) => {
  el.replaceChildren(...values.map((v) => Object.assign(document.createElement("option"), { value: String(v), textContent: label(v) })));
};
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

fillSelect($("gap-audible"), range(1, 8));
fillSelect($("gap-silent"), range(1, 8));
fillSelect($("ladder-step"), [1, 2, 3, 4, 5, 8, 10, 15, 20, 30, 40]);
fillSelect($("ladder-every"), [1, 2, 4, 8, 16, 32]);
fillSelect($("ladder-rungs"), range(1, 32));
// What the toggles start from the first time they are switched on.
$("gap-audible").value = "2";
$("gap-silent").value = "2";
$("ladder-step").value = "5";
$("ladder-every").value = "4";
$("ladder-rungs").value = "6";

function swingWord(s) {
  if (s < 0.53) return "straight";
  if (s < 0.62) return "light";
  if (s < 0.7) return "triplet";
  return "hard";
}
const pct = (x) => `${Math.round(x * 100)}%`;
const humanWord = (h) => (h === 0 ? "exact" : pct(h));

// ---- drawing ----
const disc = document.querySelector("#dial .disc");
const els = {
  form: $("form"),
  beats: $("beats"),
  dial: $("dial"),
};

/** Writes the tempo into both number boxes, except the one being typed in. */
function showBpm(bpm) {
  for (const id of ["bpm", "bpm-mini"]) {
    const el = $(id);
    if (document.activeElement !== el) el.value = String(bpm);
  }
}

function renderTempo() {
  const bpm = state.pattern.bpm;
  showBpm(bpm);
  $("tempo-word").textContent = tempoWord(bpm);
  $("bpm-slider").value = String(Math.min(240, bpm));
}

function renderBars() {
  const p = state.pattern;
  const slots = p.beats * p.bars;
  const key = `${p.beats}x${p.bars}`;
  if (els.beats.dataset.key !== key) {
    els.beats.dataset.key = key;
    els.beats.replaceChildren(
      ...Array.from({ length: slots }, (_, j) => {
        const col = document.createElement("div");
        col.className = "col" + ((j + 1) % p.beats === 0 && j < slots - 1 ? " bar-end" : "");
        const bar = document.createElement("div");
        bar.className = "bar";
        bar.dataset.slot = String(j);
        bar.tabIndex = 0;
        bar.setAttribute("role", "slider");
        bar.append(document.createElement("i"));
        const n = document.createElement("span");
        n.className = "n";
        n.textContent = String((j % p.beats) + 1);
        col.append(bar, n);
        return col;
      }),
    );
  }
  els.beats.querySelectorAll(".bar").forEach((bar) => {
    const j = Number(bar.dataset.slot);
    const level = p.levels[j];
    const chance = p.chances[j];
    const fill = mode === "accent" ? [0, 50, 100][level] : chance * 100;
    bar.firstChild.style.height = `${fill}%`;
    bar.dataset.level = mode === "accent" ? String(level) : chance === 0 ? "0" : "1";
    const barNo = Math.floor(j / p.beats) + 1;
    bar.setAttribute("aria-label", `Beat ${(j % p.beats) + 1}${p.bars > 1 ? ` of bar ${barNo}` : ""}`);
    if (mode === "accent") {
      bar.setAttribute("aria-valuemin", "0");
      bar.setAttribute("aria-valuemax", "2");
      bar.setAttribute("aria-valuenow", String(level));
      bar.setAttribute("aria-valuetext", ["silent", "normal", "accent"][level]);
    } else {
      bar.setAttribute("aria-valuemin", "0");
      bar.setAttribute("aria-valuemax", "100");
      bar.setAttribute("aria-valuenow", String(Math.round(chance * 100)));
      bar.setAttribute("aria-valuetext", pct(chance));
    }
  });
}

function renderAll() {
  renderEverything();
  rooms.sync();
  licks.sync();
  sit.sync();
}

function renderEverything() {
  const p = state.pattern;
  const r = state.practice;
  if (!transport.running) renderTempo();
  else $("bpm-slider").value = String(Math.min(240, p.bpm));

  makeSeg($("meter"), SIGNATURES.map((s) => [s, s]), setMeter)(`${p.beats}/${p.den}`);
  const groups = groupingOptions(p.beats);
  $("grouping-field").hidden = groups.length < 2;
  makeSeg($("grouping"), groups.map((g, i) => [i, groupingLabel(g)]), setGrouping)(matchGrouping(p.levels.slice(0, p.beats), p.beats));
  makeSeg($("bars"), [1, 2, 3, 4].map((n) => [n, String(n)]), setBars)(p.bars);
  makeSeg($("mode"), [["accent", "Accent"], ["chance", "Chance"]], (m) => {
    mode = m;
    renderAll();
  })(mode);
  $("mode-note").textContent =
    mode === "accent"
      ? "Touch a bar at the height you want: tall is an accent, middle is a normal tick, empty is silent."
      : "Touch a bar to set how often that beat sounds. Full height always plays.";

  makeSeg($("subdiv"), [[1, "Quarters"], [2, "Eighths"], [3, "Triplets"], [4, "16ths"]], (v) => {
    state.pattern.subdivision = v;
    commit();
  })(p.subdivision);
  makeSeg($("clickon"), [["all", "All"], ["backbeat", "2 & 4"], ["downbeat", "Downbeat"], ["upbeats", "&"]], (v) => {
    state.pattern.clickOn = v;
    commit();
  })(p.clickOn);
  makeSeg($("sound"), [["tock", "Tock"], ["soft", "Soft"], ["woodblock", "Woodblock"], ["claves", "Claves"], ["log", "Log drum"], ["frame", "Frame drum"], ["brake", "Brake drum"]], (v) => {
    state.pattern.sound = v;
    if (audio.ctx) audio.preload(v);
    commit();
  })(p.sound);

  $("swing").value = String(p.swing);
  $("swing-val").textContent = swingWord(p.swing);
  $("humanize").value = String(p.humanize);
  $("humanize-val").textContent = humanWord(p.humanize);
  $("density").value = String(p.density);
  $("density-val").textContent = pct(p.density);
  $("freeze").setAttribute("aria-pressed", String(p.freeze));

  $("gap-toggle").setAttribute("aria-pressed", String(r.gap !== null));
  if (r.gap) {
    $("gap-audible").value = String(r.gap.audible);
    $("gap-silent").value = String(r.gap.silent);
  }
  $("ladder-toggle").setAttribute("aria-pressed", String(r.ladder !== null));
  if (r.ladder) {
    $("ladder-step").value = String(r.ladder.step);
    $("ladder-every").value = String(r.ladder.everyBars);
    $("ladder-rungs").value = String(r.ladder.rungs);
  }
  makeSeg($("trade"), [[0, "Off"], [4, "Every 4 bars"], [8, "Every 8 bars"]], (v) => {
    state.practice.trade = v;
    commit();
  })(r.trade);
  makeSeg($("countin"), [[0, "Off"], [1, "1 bar"], [2, "2 bars"]], (v) => {
    state.practice.countIn = v;
    commit("restart");
  })(r.countIn);

  renderBars();
  renderHarmony();
}

// ---- band: chords, keys, bass, drums, mix ----
const COMP_NOTES = {
  sustain: "One held chord for each chord. A pad.",
  on1: "A stab on beat 1.",
  charleston: "Beat 1, then the & of 2. The classic jazz comping rhythm.",
  push: "Anticipates each chord by an eighth note, then answers on 3.",
  twofeel: "Beats 1 and 3.",
  bossa: "The bossa guitar clave over two bars: 1, the & of 2 and 4, then 2 and 3. Short, soft stabs.",
  arp: "Eighth notes running up and down through the chord.",
  freddie: "Four short, even chops a bar, like Freddie Green with the Basie band.",
  latepush: "The & of 2 and beat 4. Leaves beat 1 to the bass.",
  anticipate: "Each chord arrives an eighth early and rings over the bar line.",
  bossaclave: "The real bossa clave over two bars: 1, the & of 2 and 4, then 2 and the & of 3.",
  rumba: "Rumba clave 3-2 over two bars: 1, the & of 2 and the & of 4, then 2 and 3.",
  ecm: "Sparse and ringing: a rolled chord on 1, then the & of 3 tied over the bar line.",
  twostep: "Broken UK-garage stabs on 1, the a of 2 and the & of 3, a little behind the grid.",
  hama1: "Sixteenths grouped 3+3+3+3+2+2. Needs 4/4 and a tempo that is not too fast.",
  hama2: "Sixteenths grouped 3+3+2+3+3+2. The 3+3+2 cell twice, the Tigran way.",
  groups: "A stab on each group of 2 or 3 counted beats: 5 is 3+2, 7 is 2+2+3, 10 is 2+3+2+3.",
  hemiola: "A hit every dotted quarter, running through the bar lines. Lines up again after 3 bars of 4/4.",
  dcharleston: "Charleston twice a bar: 1, the & of 2, 3, the & of 4.",
  offbeat: "Every &. The skank and the dub chord.",
  dilla: "Behind the beat: 1, the a of 2 and the e of 4, all late.",
  afro: "The 12/8 bell laid over four beats, as in Afro Blue and Footprints.",
  quint: "A hit every five sixteenths: 5 against 4. Lines up again after 5 bars of 4/4.",
  septet: "A hit every seven sixteenths: 7 against 4. Lines up again after 7 bars of 4/4.",
  mixed: "A different rhythm each bar, chosen by a seeded die. It repeats the same way each time.",
  arc: "No dice. Eight bars that build from sparse to busy, peak, then breathe before the loop turns.",
  cadence: "No dice. Each chord leans by its job: the tonic rests, the minor asks, the dominant pushes toward the next.",
  develop: "No dice in the bars. A motif, then the same again, then shifted an eighth later, then thinned out.",
};
const COMP_LABELS = { sustain: "Sustain", on1: "On 1", charleston: "Charleston", push: "Push", twofeel: "Two-feel", bossa: "Bossa", arp: "Arpeggio", freddie: "Freddie", latepush: "Late push", anticipate: "Anticipate", bossaclave: "Bossa clave", rumba: "Rumba", ecm: "ECM ballad", twostep: "2-step", hama1: "3+3+3+3+2+2", hama2: "3+3+2+3+3+2", groups: "Groups", hemiola: "Hemiola", dcharleston: "Charleston x2", offbeat: "Offbeat", dilla: "Behind", afro: "Afro bell", quint: "5 over 4", septet: "7 over 4", mixed: "Mixed", arc: "Arc", cadence: "Cadence", develop: "Develop" };
const sel = { bar: 0, k: 0 }; // the chord being edited (display only, not saved)

let warming = 0;
/** Starts loading the recordings the band needs. Shows a note only if it takes a moment. */
function warm() {
  const jobs = audio.preloadBand({
    keys: state.harmony.on ? state.harmony.sound : null,
    bass: state.bass.on ? state.bass.sound : null,
    kit: state.groove.style !== "off" ? state.groove.kit : null,
  });
  warming++;
  const t = setTimeout(() => ($("band-status").textContent = "Loading sounds…"), 250);
  return jobs.finally(() => {
    clearTimeout(t);
    if (--warming === 0) $("band-status").textContent = "";
  });
}

function renderHarmony() {
  const h = state.harmony;
  const b = state.bass;
  const g = state.groove;
  const onOff = (id, on) => {
    $(id).setAttribute("aria-pressed", String(on));
    $(id).textContent = on ? "On" : "Off";
  };
  onOff("harmony-toggle", h.on);
  onOff("bass-toggle", b.on);

  makeSeg($("keys-sound"), KEYS.map((k) => [k.id, k.name]), (v) => {
    state.harmony.sound = v;
    commit();
  })(h.sound);
  $("keys-note").textContent = KEYS.find((k) => k.id === h.sound)?.note ?? "";
  makeSeg($("comp"), COMP_STYLES.map((c) => [c, COMP_LABELS[c]]), (v) => {
    state.harmony.comp = v;
    commit();
  })(h.comp);
  $("comp-note").textContent = COMP_NOTES[h.comp];

  makeSeg($("bass-sound"), BASSES.map((x) => [x.id, x.name]), (v) => {
    state.bass.sound = v;
    commit();
  })(b.sound);
  $("bass-note").textContent = BASSES.find((x) => x.id === b.sound)?.note ?? "";
  makeSeg($("bass-style"), BASS_STYLES.map((x) => [x, BASS_STYLE_NAMES[x]]), (v) => {
    state.bass.style = v;
    commit();
  })(b.style);
  $("bass-style-note").textContent = BASS_STYLE_NOTES[b.style];

  makeSeg($("groove"), GROOVE_STYLES.map((x) => [x, GROOVE_NAMES[x]]), (v) => apply(edits.pickGroove(state, v)))(g.style);
  $("groove-note").textContent =
    g.style === "off" || grooveFits(state.pattern, g.style)
      ? ""
      : `${GROOVE_NAMES[g.style]} is written for ${grooveMeter(g.style).join("/")}. Choose that time signature to hear it.`;
  makeSeg($("kit"), KITS.map((x) => [x.id, x.name]), (v) => {
    state.groove.kit = v;
    commit();
  })(g.kit);
  $("kit-note").textContent = KITS.find((x) => x.id === g.kit)?.note ?? "";
  $("dust-toggle").setAttribute("aria-pressed", String(g.dust));
  $("fills-toggle").setAttribute("aria-pressed", String(g.fills));
  $("pocket-toggle").setAttribute("aria-pressed", String(g.pocket));
  $("intensity").value = String(g.intensity);
  $("intensity-val").textContent = g.intensity < 0.3 ? "Sparse" : g.intensity < 0.45 ? "Light" : g.intensity <= 0.55 ? "As written" : g.intensity < 0.8 ? "Busy" : "Full";
  $("intensity-note").textContent = "Lower: ghost notes and subdivisions drop out. Higher: more ghost notes, louder hits, more fills.";
  const clickMode = state.mix.click === 0 ? "off" : state.mix.autoMute ? "auto" : "on";
  makeSeg($("click-mode"), [["on", "On"], ["auto", "Auto"], ["off", "Off"]], setClickMode)(clickMode);
  $("click-note").textContent = {
    on: "The metronome plays all the time, over the band.",
    auto: "The metronome goes quiet while the drums play. It comes back in the count-in and in trade-fours gaps.",
    off: "No metronome. Only the band plays. The count-in is still heard.",
  }[clickMode];
  for (const k of ["click", "chords", "bass", "groove"]) {
    $(`mix-${k}`).value = String(state.mix[k]);
    $(`mix-${k}-val`).textContent = pct(state.mix[k]);
  }

  sel.bar = Math.min(sel.bar, h.form.length - 1);
  sel.k = Math.min(sel.k, h.form[sel.bar].length - 1);
  const wt = $("write-text");
  if (document.activeElement !== wt) wt.value = formToText(h.form);
  $("delete-go").hidden = !currentMine;
  if (currentMine && document.activeElement !== $("save-name")) $("save-name").value = tuneName;
  tuneView.render({ form: h.form, sel, beats: state.pattern.beats, tuneName });
  const cur = parseChord(h.form[sel.bar][sel.k]);
  $("chord-root").value = String(cur.root);
  $("chord-quality").value = cur.quality;
  $("bar-split").textContent = h.form[sel.bar].length === 2 ? "Join bar" : "Split bar";
  $("bar-add").disabled = h.form.length >= MAX_FORM_BARS;
  $("bar-remove").disabled = h.form.length <= 1;
}

/** Marks the chord that is sounding now, and tells the Now/Next strip. */
function markChord(beat) {
  const at = formPosition(state.harmony.form, state.pattern.beats, state.practice.countIn).at(beat);
  if (!at) {
    for (const c of els.form.querySelectorAll(".chord.on")) c.classList.remove("on");
    return;
  }
  const want = `${at.formBar}:${at.slot.k}`;
  for (const c of els.form.querySelectorAll(".chord")) c.classList.toggle("on", `${c.dataset.bar}:${c.dataset.k}` === want);
  tuneView.follow({ bar: at.formBar, k: at.slot.k }, at.beatInSlot);
}

async function audition(text) {
  if (transport.running) return;
  try {
    await audio.resume();
    const sound = state.harmony.sound;
    await Promise.race([audio.preloadBand({ keys: sound }), new Promise((r) => setTimeout(r, 1500))]);
    const r = audio.createRun({ click: 0, chords: 0.9, bass: 0, groove: 0 });
    audio.chord(r, audio.ctx.currentTime + 0.02, voiceChord(text), 1.8, 0.9, sound);
    r.end(4000);
  } catch {
    /* no audio: the chord still changes */
  }
}

/** Sets every layer from a band style. */
function applyBand(id) {
  const style = BAND_STYLES.find((x) => x.id === id);
  if (style) apply(edits.applyBand(state, style));
}

function setPlaying(on) {
  const b = $("start");
  b.textContent = on ? "Stop" : inSongs ? "Play" : "Start";
  b.setAttribute("aria-pressed", String(on));
  hooks.playing?.(on);
}

function clearPlayhead() {
  els.beats.querySelectorAll(".col.on").forEach((c) => c.classList.remove("on"));
  els.form.querySelectorAll(".chord.on").forEach((c) => c.classList.remove("on"));
  tuneView?.follow(null);
  els.dial.style.setProperty("--p", "0");
  // Settle the record back to its starting point instead of snapping.
  disc.classList.add("settle");
  disc.style.setProperty("--rot", "0deg");
}

function frame() {
  if (!transport.running) return;
  const p = state.pattern;
  const pr = state.practice;
  const beat = beatNow();
  if (beat >= 0) {
    const whole = Math.floor(beat);
    const slot = whole % (p.beats * p.bars);
    els.beats.querySelectorAll(".col").forEach((c, j) => c.classList.toggle("on", j === slot));
    els.dial.style.setProperty("--p", Math.max(0, 1 - (beat - whole) * 3).toFixed(3));
    // The record turns once per bar, so the red marker passes the notch on every downbeat.
    disc.classList.remove("settle");
    disc.style.setProperty("--rot", `${(((beat % p.beats) + p.beats) % p.beats / p.beats * 360).toFixed(2)}deg`);
    const bpm = Math.round(transport.bpmAt(beat));
    showBpm(bpm);
    $("tempo-word").textContent = tempoWord(bpm);
    const bar = Math.floor(beat / p.beats);
    markChord(beat);
    hooks.frame?.(beat);
    const parts = [];
    if (bar < pr.countIn) parts.push(`Count-in, bar ${bar + 1} of ${pr.countIn}`);
    else parts.push(`Bar ${bar - pr.countIn + 1}`);
    if (pr.gap && bar >= pr.countIn) parts.push(barPlays(pr, bar).click ? "metronome on" : "metronome off");
    if (pr.ladder && bar >= pr.countIn) parts.push(`step ${ladderStep(pr, bar)} of ${pr.ladder.rungs}`);
    $("status").textContent = parts.join(", ");
  }
  licks.follow(beat);
  formGame.follow(beat);
  sit.follow(beat);
  // The form game stops the band at its end.
  if (!transport.running) return;
  raf = requestAnimationFrame(frame);
}

function notice(text, undo = null, label = "Undo") {
  const el = $("notice");
  el.textContent = text;
  // Lower on the page, the line comes along at the top of the screen.
  el.classList.toggle("toast", inSongs || el.parentElement.getBoundingClientRect().bottom < 60);
  if (undo) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn small undo";
    b.textContent = label;
    b.addEventListener("click", () => {
      undo();
      el.textContent = "";
    });
    el.append(" ", b);
  }
  clearTimeout(notice.t);
  notice.t = setTimeout(() => (el.textContent = ""), undo ? 9000 : 5000);
}

const library = [...MY_STANDARDS, ...TOP_100, ...STANDARDS];
let tuneName = "";
let currentMine = null;
let mine = loadMine();
let refreshPicker = () => {};
const loadTune = (id) => {
  if (hooks.loadTune) return hooks.loadTune(id);
  $("preset").value = id;
  $("preset").dispatchEvent(new Event("change"));
  return null;
};
/** The band for a game or a drill: from the first bar of the song. */
const startWhole = () => {
  hooks.fromTheTop?.();
  return start();
};
const tuneView = createTuneView({
  chart: els.form,
  nowNext: $("now-next"),
  lensBar: $("lens"),
  lensNote: $("lens-note"),
  dna: $("dna"),
  formStrip: $("form-strip"),
  pickBar: (b) => {
    sel.bar = Math.min(b, state.harmony.form.length - 1);
    sel.k = 0;
    renderAll();
  },
  library,
  loadTune: (id) => {
    loadTune(id);
    if (!inSongs) notice("Loaded.");
  },
});
// A drill from the Listen report: a few settings laid over the current ones.
function applyPatch(patch) {
  apply(edits.applyDrill(state, patch));
}
var player = createLinePlayer({ audio, transport, notice });
var listen = initListen({
  audio, transport, getState: () => state, applyPatch, notice, player,
  onNote: (n) => licks.onNote(n),
  saveLick: (draft) => licks.save(draft),
  lickRows: () => licks.resultRows(),
});
var licks = initLickRoom({
  transport, listen, player, apply, library, notice,
  getState: () => state,
  getTune: () => ({ name: tuneName, mine: currentMine }),
  setTune: (t) => {
    tuneName = t.name;
    currentMine = t.mine;
    sel.bar = 0;
    sel.k = 0;
    $("preset-note").textContent = "";
  },
  startBand: start,
  stopBand: stop,
  loadTune: (id) => {
    loadTune(id);
    // The page calls for a lick over chords, so they must sound.
    state.harmony.on = true;
    state.bass.on = true;
    commit();
    if (!inSongs) $("tune").scrollIntoView({ block: "start", behavior: "smooth" });
  },
});
var formGame = initFormGame({
  transport, notice, beatNow,
  getState: () => state,
  getTuneName: () => tuneName,
  startBand: startWhole,
  stopBand: stop,
  onQuiet: (on) => licks.quiet(on),
  onDone: () => licks.practisedToday(),
});
var sit = initSitDrill({
  transport, listen, apply, notice,
  getState: () => state,
  startBand: startWhole,
  stopBand: stop,
  onQuiet: (on) => licks.quiet(on),
});
// For the listening bench (tools/listen-live.cjs): a way in for a simulated player. Only with ?bench in the address.
if (new URLSearchParams(location.search).has("bench")) window.__bench = { audio, transport, listen, licks, formGame, sit, getState: () => state, applyPatch };
const rooms = initRooms({ getState: () => state, apply, getTuneName: () => tuneName });

// ---- wiring ----
$("start").addEventListener("click", toggle);
// A ? opens and closes the words under a name.
document.addEventListener("click", (e) => {
  const q = e.target.closest(".q");
  if (!q?.hasAttribute("aria-controls")) return;
  const words = $(q.getAttribute("aria-controls"));
  words.hidden = !words.hidden;
  q.setAttribute("aria-expanded", String(!words.hidden));
});
$("tap").addEventListener("click", () => {
  const bpm = tapper.tap(performance.now() / 1000);
  if (bpm) setBpm(bpm);
});
$("bpm-down").addEventListener("click", () => setBpm(state.pattern.bpm - 1));
$("bpm-up").addEventListener("click", () => setBpm(state.pattern.bpm + 1));
// Type a tempo: Enter or leaving the box applies it, Escape puts the old one back, arrows nudge by 1 (Shift: 5).
for (const id of ["bpm", "bpm-mini"]) {
  const el = $(id);
  el.addEventListener("focus", () => el.select());
  el.addEventListener("change", () => {
    const n = Math.round(Number(el.value.replace(/[^0-9.]/g, "")));
    if (Number.isFinite(n) && n > 0) setBpm(n);
    el.value = String(state.pattern.bpm);
  });
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter") el.blur();
    else if (e.key === "Escape") {
      el.value = String(state.pattern.bpm);
      el.blur();
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      setBpm(state.pattern.bpm + (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 5 : 1));
    }
  });
}
$("bpm-slider").addEventListener("input", (e) => setBpm(Number(e.target.value)));

$("swing").addEventListener("input", (e) => {
  state.pattern.swing = Number(e.target.value);
  commit();
});
$("humanize").addEventListener("input", (e) => {
  state.pattern.humanize = Number(e.target.value);
  commit();
});
$("density").addEventListener("input", (e) => {
  state.pattern.density = Number(e.target.value);
  commit();
});
$("freeze").addEventListener("click", () => {
  state.pattern.freeze = !state.pattern.freeze;
  commit();
});

const gapFromControls = () => ({ audible: Number($("gap-audible").value), silent: Number($("gap-silent").value) });
$("gap-toggle").addEventListener("click", () => {
  state.practice.gap = state.practice.gap ? null : gapFromControls();
  commit("restart");
});
for (const id of ["gap-audible", "gap-silent"]) {
  $(id).addEventListener("change", () => {
    if (state.practice.gap) {
      state.practice.gap = gapFromControls();
      commit("restart");
    }
  });
}
const ladderFromControls = () => ({
  step: Number($("ladder-step").value),
  everyBars: Number($("ladder-every").value),
  rungs: Number($("ladder-rungs").value),
});
$("ladder-toggle").addEventListener("click", () => {
  state.practice.ladder = state.practice.ladder ? null : ladderFromControls();
  commit("restart");
});
for (const id of ["ladder-step", "ladder-every", "ladder-rungs"]) {
  $(id).addEventListener("change", () => {
    if (state.practice.ladder) {
      state.practice.ladder = ladderFromControls();
      commit("restart");
    }
  });
}

// Beat bars: touch, or drag across several, to set them.
let painting = false;
function paint(e) {
  const bar = document.elementFromPoint(e.clientX, e.clientY)?.closest?.(".bar");
  if (!bar) return;
  const rect = bar.getBoundingClientRect();
  const ratio = Math.min(1, Math.max(0, 1 - (e.clientY - rect.top) / rect.height));
  setSlot(Number(bar.dataset.slot), ratio);
}
els.beats.addEventListener("pointerdown", (e) => {
  if (!e.target.closest(".bar")) return;
  painting = true;
  els.beats.setPointerCapture(e.pointerId);
  paint(e);
  e.preventDefault();
});
els.beats.addEventListener("pointermove", (e) => painting && paint(e));
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) els.beats.addEventListener(type, () => (painting = false));
els.beats.addEventListener("keydown", (e) => {
  const bar = e.target.closest?.(".bar");
  if (!bar) return;
  const slot = Number(bar.dataset.slot);
  const dir = e.key === "ArrowUp" || e.key === "ArrowRight" ? 1 : e.key === "ArrowDown" || e.key === "ArrowLeft" ? -1 : 0;
  if (!dir) return;
  e.preventDefault();
  nudgeSlot(slot, dir);
  els.beats.querySelector(`.bar[data-slot="${slot}"]`)?.focus();
});

// Chords
fillSelect($("chord-root"), range(0, 11), (i) => ROOTS[i]);
fillSelect($("chord-quality"), QUALITIES.map((q) => q.id), (id) => QUALITIES.find((q) => q.id === id).label);
{
  const group = (label, list) => {
    const g = document.createElement("optgroup");
    g.label = label;
    g.append(...list.map((p) => Object.assign(document.createElement("option"), { value: p.id, textContent: p.name })));
    return g;
  };
  const preset = $("preset");
  const everything = () => [...mine, ...PRESETS, ...MY_STANDARDS, ...TOP_100, ...STANDARDS];
  const buildPicker = () => {
    preset.replaceChildren(
      Object.assign(document.createElement("option"), { value: "", textContent: "Choose one…" }),
      ...(mine.length ? [group("My progressions", mine)] : []),
      group("Progressions", PRESETS),
      group("My standards", MY_STANDARDS),
      group("Top 100", TOP_100),
      ...(STANDARDS.length ? [group("Standards", STANDARDS)] : []),
    );
  };
  refreshPicker = buildPicker;
  buildPicker();
  preset.addEventListener("change", () => {
    const p = everything().find((x) => x.id === preset.value);
    preset.value = "";
    if (!p) return;
    tuneName = p.name;
    currentMine = p.mine ? p.id : null;
    sel.bar = 0;
    sel.k = 0;
    $("preset-note").textContent = p.mine
      ? `${p.name}: your progression, ${p.form.length} bars.`
      : STANDARDS.includes(p) || MY_STANDARDS.includes(p) || TOP_100.includes(p)
        ? `${p.name}: typical changes, ${p.form.length} bars. Check them against your own chart.`
        : "";
    if (TOP_100.includes(p) || MY_STANDARDS.includes(p)) $("preset-note").append(" ", Object.assign(document.createElement("a"), { href: `solos.html#${p.id}`, textContent: "Solos on this tune" }));
    licks.newTune();
    apply(edits.loadChart(state, p));
  });
}
$("band-style").replaceChildren(
  Object.assign(document.createElement("option"), { value: "", textContent: "Choose a style…" }),
  ...BAND_STYLES.map((x) => Object.assign(document.createElement("option"), { value: x.id, textContent: x.name })),
);
$("band-style").addEventListener("change", () => {
  const id = $("band-style").value;
  $("band-style").value = "";
  applyBand(id);
});
$("harmony-toggle").addEventListener("click", () => {
  state.harmony.on = !state.harmony.on;
  commit();
});
$("bass-toggle").addEventListener("click", () => {
  state.bass.on = !state.bass.on;
  commit();
});
els.form.addEventListener("click", (e) => {
  const btn = e.target.closest(".chord");
  if (!btn) return;
  sel.bar = Number(btn.dataset.bar);
  sel.k = Number(btn.dataset.k);
  renderAll();
  audition(state.harmony.form[sel.bar][sel.k]);
});
/** The chart was changed by hand. The band plays on, unless it started in the middle of the song. */
const edited = () => {
  if (hooks.edited) hooks.edited(state.harmony.form);
  commit();
};
const editChord = () => {
  hooks.beforeEdit?.();
  const text = formatChord({ root: Number($("chord-root").value), quality: $("chord-quality").value });
  state.harmony.form[sel.bar][sel.k] = text;
  edited();
  audition(text);
};
$("chord-root").addEventListener("change", editChord);
$("chord-quality").addEventListener("change", editChord);
$("chord-hear").addEventListener("click", () => audition(state.harmony.form[sel.bar][sel.k]));
$("bar-split").addEventListener("click", () => {
  hooks.beforeEdit?.();
  const bar = state.harmony.form[sel.bar];
  state.harmony.form[sel.bar] = bar.length === 2 ? [bar[0]] : [bar[0], bar[0]];
  sel.k = 0;
  edited();
});
$("bar-add").addEventListener("click", () => {
  hooks.beforeEdit?.();
  const f = state.harmony.form;
  if (f.length >= MAX_FORM_BARS) return;
  f.push([...f[f.length - 1]]);
  sel.bar = f.length - 1;
  sel.k = 0;
  edited();
});
$("bar-remove").addEventListener("click", () => {
  hooks.beforeEdit?.();
  const f = state.harmony.form;
  if (f.length <= 1) return;
  f.splice(sel.bar, 1);
  sel.bar = Math.min(sel.bar, f.length - 1);
  sel.k = 0;
  edited();
});
const transposeForm = (n) => {
  if (hooks.transpose) return hooks.transpose(n);
  state.harmony.form = state.harmony.form.map((bar) => bar.map((c) => transposeChord(c, n)));
  commit();
};
$("key-down").addEventListener("click", () => transposeForm(-1));
$("key-up").addEventListener("click", () => transposeForm(1));
$("key-fourth").addEventListener("click", () => transposeForm(5));

// Writing and saving progressions
const writeNote = (text) => ($("write-note").textContent = text);
$("write-apply").addEventListener("click", () => {
  const r = textToForm($("write-text").value);
  if (r.error) return writeNote(r.error);
  hooks.beforeEdit?.();
  licks.newTune();
  state.harmony.form = r.form;
  sel.bar = 0;
  sel.k = 0;
  if (!inSongs) {
    tuneName = "";
    currentMine = null;
  }
  edited();
  writeNote(`${r.form.length} bar${r.form.length === 1 ? "" : "s"} set.`);
});
$("tune-new").addEventListener("click", () => {
  licks.newTune();
  state.harmony.form = [["Cmaj7"], ["Cmaj7"], ["Cmaj7"], ["Cmaj7"]];
  sel.bar = 0;
  sel.k = 0;
  tuneName = "";
  currentMine = null;
  $("preset-note").textContent = "";
  commit();
  rooms.open("write");
  $("write-text").focus();
  $("write-text").select();
});
$("save-go").addEventListener("click", () => {
  const name = $("save-name").value.trim();
  if (!name) return ($("save-note").textContent = "Give it a name first.");
  mine = withSaved(mine, name, state.harmony.form, state.pattern.beats === 3 ? 3 : 4);
  currentMine = mine[0].id;
  tuneName = name;
  $("save-note").textContent = storeMine(mine) ? `Saved "${name}" on this device. Find it under My progressions.` : "Could not save: this browser blocks storage.";
  refreshPicker();
  commit();
  hooks.kept?.(currentMine);
});
$("delete-go").addEventListener("click", () => {
  const p = mine.find((x) => x.id === currentMine);
  if (!p) return;
  mine = mine.filter((x) => x !== p);
  storeMine(mine);
  currentMine = null;
  $("save-note").textContent = `Deleted "${p.name}".`;
  refreshPicker();
  commit();
  hooks.kept?.(null);
});

// Drums and mix
$("dust-toggle").addEventListener("click", () => {
  state.groove.dust = !state.groove.dust;
  commit();
});
$("fills-toggle").addEventListener("click", () => {
  state.groove.fills = !state.groove.fills;
  commit();
});
$("pocket-toggle").addEventListener("click", () => {
  state.groove.pocket = !state.groove.pocket;
  commit();
});
$("intensity").addEventListener("input", (e) => {
  state.groove.intensity = Number(e.target.value);
  commit();
});
let lastClickLevel = 1;
function setClickMode(mode) {
  const m = state.mix;
  if (mode === "off") {
    if (m.click > 0) lastClickLevel = m.click;
    m.click = 0;
  } else {
    if (m.click === 0) m.click = lastClickLevel || 1;
    m.autoMute = mode === "auto";
  }
  commit();
}
for (const k of ["click", "chords", "bass", "groove"]) {
  $(`mix-${k}`).addEventListener("input", (e) => {
    state.mix[k] = Number(e.target.value);
    commit();
  });
}

// Share
$("share-copy").addEventListener("click", async () => {
  const url = `${location.origin}${location.pathname}#p=${encodeShare(hooks.shared?.() ?? state)}`;
  const input = $("share-url");
  input.value = url;
  input.hidden = false;
  try {
    await navigator.clipboard.writeText(url);
    notice("Link copied.");
  } catch {
    input.select();
    notice("Select the link and copy it.");
  }
});
$("reset").addEventListener("click", () => {
  if (hooks.reset) return hooks.reset();
  state = defaultState();
  mode = "accent";
  commit("restart");
  notice("Back to the defaults.");
});
window.addEventListener("hashchange", () => {
  if (inSongs) return;
  const hash = /^#p=(.+)$/.exec(location.hash);
  if (!hash) return;
  const next = decodeShare(hash[1]);
  if (next) {
    state = next;
    commit("restart");
  } else notice("That link could not be read.");
});

// Keyboard
document.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || hooks.away?.()) return;
  if (e.target.closest?.("a, input, select, textarea, button, [role=slider]")) return;
  if (e.code === "Space") {
    e.preventDefault();
    toggle();
  } else if (e.key === "t" || e.key === "T") {
    const bpm = tapper.tap(performance.now() / 1000);
    if (bpm) setBpm(bpm);
  }
});

// Stop cleanly if the page is closed or hidden for good.
window.addEventListener("pagehide", () => transport.running && stop());

renderAll();
if (!inSongs) warm();
if (linkProblem) notice("That shared link could not be read, so your last setup is shown.");

// metronome.html?tune=top-body-and-soul loads that tune, once: a reload keeps what the player changed since.
if (!inSongs) {
  const id = new URLSearchParams(location.search).get("tune");
  if (id && library.some((t) => t.id === id)) {
    $("preset").value = id;
    $("preset").dispatchEvent(new Event("change"));
    history.replaceState(null, "", location.pathname);
    $("tune").scrollIntoView({ block: "start" });
  }
}

// metronome.html?lick=... adds a lick to the lick book, once. The practice book makes such links.
if (!inSongs) {
  const text = new URLSearchParams(location.search).get("lick");
  if (text) {
    licks.addFromLink(text);
    history.replaceState(null, "", location.pathname);
    $("licks").scrollIntoView({ block: "start" });
  }
}

initOffline();
initExport({ getState: () => state, getTuneName: () => tuneName });

/** The way in for the Songs page. */
export const desk = {
  hooks,
  audio,
  transport,
  licks,
  listen,
  start,
  stop,
  toggle,
  setBpm,
  apply,
  commit,
  notice,
  audition,
  applyBand,
  get state() {
    return state;
  },
  get playing() {
    return transport.running;
  },
  /** A whole setup with the name of its song. Nothing is kept: the page that gives it has it already. */
  open(setup, { name = "", mine: id = null } = {}) {
    const keep = hooks.save;
    hooks.save = () => {};
    state = setup;
    tuneName = name;
    currentMine = id;
    sel.bar = 0;
    sel.k = 0;
    if (setup.groove.style !== "off") rooms.remember(setup.groove.style);
    commit();
    hooks.save = keep;
  },
  /** Other chords in the same setup: the song from another bar, or in another key. */
  setForm(form) {
    const keep = hooks.save;
    hooks.save = () => {};
    state.harmony.form = form.map((bar) => [...bar]);
    commit();
    hooks.save = keep;
  },
  /** The chord that the editor changes. */
  pick(bar, k) {
    sel.bar = bar;
    sel.k = k;
    renderAll();
  },
  get picked() {
    return { ...sel };
  },
  get tune() {
    return { name: tuneName, mine: currentMine };
  },
};
