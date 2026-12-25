// The transcribe page: opens a recording, runs the loop and the practice aids, draws the keys and keeps the session.
import * as C from "./core.js?v=20261225r";
import { buildPeaks, columns } from "./peaks.js?v=20261225r";
import { noteLevels, topNotes, noteName, midiHz, LOW } from "./spectrum.js?v=20261225r";
import { createEngine } from "./engine.js?v=20261225r";
import { createYouTube } from "./youtube.js?v=20261225r";
import { createTimeline } from "./timeline.js?v=20261225r";
import { isMidi, readSolo } from "./solo.js?v=20261225r";
import { createNotesPlayer } from "./notesplayer.js?v=20261225r";
import { createSoloView } from "./soloview.js?v=20261225r";
import * as B from "./band.js?v=20261225r";
import { isZip, chartFrom } from "./collection.js?v=20261225r";
import { createCollections } from "./collectionview.js?v=20261225r";
import * as store from "./store.js?v=20261225r";

const $ = (id) => document.getElementById(id);
const all = (sel) => [...document.querySelectorAll(sel)];

let engine = null, player = null, yt = null;
let S = C.restore(null), meta = { id: "", kind: "", name: "" };
let channels = null, peaks = null, version = 0, view = [0, 1], knownDur = 0;
let wantPlay = false, waiting = null, reps = 0, lastT = 0, soughtAt = 0, playAt = 0, dragging = false;
let onId = null, levels = null, hintAt = 0, flash = { m: -1, at: -1e9 };

const status = (text = "", err = false) => { $("status").textContent = text; $("status").classList.toggle("err", err); };
const dur = () => (player ? player.dur : 0);
const now = () => (player ? player.time() : 0);
const loop = () => ({ a: S.a, b: S.b, on: S.on });
const active = () => S.on && C.hasLoop(S);

// ---------- transport ----------
function seek(t) {
  if (!player) return;
  t = Math.max(0, Math.min(dur(), t));
  soughtAt = performance.now(); lastT = t;
  player.seek(t);
}
async function play() {
  if (!player || !dur()) return;
  const t = now(), from = C.playFrom(t, loop());
  if (from !== t) seek(from); else if (t >= dur() - 0.05) seek(0);
  wantPlay = true; playAt = soughtAt = performance.now();
  await player.play();
}
function pause() {
  wantPlay = false;
  clearTimeout(waiting); waiting = null;
  if (player) player.pause();
}
const toggle = () => (wantPlay ? pause() : play());

// ---------- settings to the player ----------
function applyLoop() {
  if (!player) return;
  player.setLoop(active() && player.seamless && S.gap === 0 ? loop() : null);
  if (wantPlay && active() && now() >= S.b) seek(S.a);
  reps = 0; ui(); save();
}
function setRate(r) {
  if (!player) return;
  S.rate = C.snapRate(r, player.rates);
  player.setRate(S.rate); ui(); save();
}
function applyPitch() { nameChords(); player.setPitch(S.semis + S.cents / 100); ui(); save(); }
// The names of the chords, in the key that sounds.
function nameChords() { const key = `${S.semis}`; if (chart && key !== chordsFor) { chordsFor = key; chords = B.changes(chart, S.semis); } }
function applyHear() { player.setMode(S.mode); player.setBand(S.lo, S.hi); player.setVolume(S.vol); ui(); save(); }
const snapPoints = () => (S.snap ? [...S.bars, ...S.marks.map((k) => k.t)] : []);
const snapTol = () => (view[1] - view[0]) * 0.012;
const snapped = (t) => C.snapTime(t, snapPoints(), snapTol());
function setPoint(which, t) { Object.assign(S, C.markPoint(loop(), which, snapped(t), dur())); applyLoop(); }
function setLoop(next) { S.a = next.a; S.b = next.b; if ("on" in next) S.on = next.on; applyLoop(); }
function phrase(dir) { setLoop(C.shiftLoop(loop(), dir, dur())); seek(S.a); view = C.followView(view, S.a, dur()); if (S.b > view[1]) view = C.clampView([S.a - (view[1] - view[0]) * 0.1, S.a + (view[1] - view[0]) * 0.9], dur()); }

// Opens a saved loop. While it plays, the music goes on from the start of that loop, also out of a practice silence.
function openLoop(k) {
  if (!k || !player) return;
  onId = k.id;
  setLoop({ a: k.a, b: k.b, on: true }); seek(k.a); showLoop();
  if (waiting) { clearTimeout(waiting); waiting = null; playAt = performance.now(); player.play(); }
}
function showLoop() {
  if (S.a >= view[0] && S.b <= view[1]) return;
  const w = view[1] - view[0];
  view = C.clampView(S.b - S.a < w * 0.8 ? [S.a - w * 0.1, S.a + w * 0.9] : C.loopView(loop(), dur()), dur());
}

function onRepeat() {
  reps++;
  const r = C.trainerRate(S.rate, reps, S.trainer);
  if (r !== S.rate) setRate(r);
  $("reps").textContent = `Repeat ${reps + 1}`;
}

// ---------- the frame loop ----------
function tick() {
  if (player) {
    const t = now(), fresh = performance.now() - soughtAt < 250;
    if (dur() !== knownDur) { knownDur = dur(); view = [0, knownDur || 1]; ui(); }
    if (player.kind === "yt" && performance.now() - playAt > 1500 && !waiting) wantPlay = player.playing;
    if (wantPlay && !waiting) {
      if (active() && !fresh) {
        if (player.seamless && S.gap === 0) { if (C.cameRound(lastT, t, loop())) onRepeat(); }
        else if (C.loopJump(t, loop()) !== null) {
          onRepeat();
          if (S.gap) {
            player.pause(); seek(S.a);
            waiting = setTimeout(() => { waiting = null; if (wantPlay) { soughtAt = playAt = performance.now(); player.play(); } }, (S.gap < 0 ? (S.b - S.a) / S.rate : S.gap) * 1000);
          } else seek(S.a);
        }
      }
      if (!active() && dur() && t >= dur() - 0.03) pause();
      if (!dragging) view = C.followView(view, now(), dur());
    }
    lastT = now();
    const text = C.fmt(lastT);
    if ($("clock").textContent !== text) { $("clock").textContent = text; $("dockClock").textContent = text; }
    const label = wantPlay ? "Pause" : "Play";
    if ($("play").textContent !== label) $("play").textContent = label;
    if (performance.now() - hintAt > 90) { hintAt = performance.now(); hint(lastT); drawPiano(); }
  }
  showChord(lastT); timeline.draw(); soloView.draw();
  requestAnimationFrame(tick);
}

// ---------- timeline ----------
const timeline = createTimeline($("wave"), $("over"), () => ({
  dur: dur() || 1, view, version, t: lastT, loop: loop(), marks: S.marks, bars: S.bars, saved: strips(), on: onId,
  columns: channels ? (v0, v1, w) => columns(channels, peaks, v0, v1, w, engine.rate) : null,
}), {
  seek: (t) => seek(t),
  pick: (id) => openLoop(S.loops.find((k) => k.id === id)),
  select: (a, b) => { dragging = true; S.a = a; S.b = b; S.on = true; ui(); },
  edge: (which, t) => { dragging = true; Object.assign(S, C.setPoint(loop(), which, t, dur())); ui(); },
  done: (fresh) => { dragging = false; S.a = snapped(S.a); S.b = snapped(S.b); applyLoop(); if (fresh) seek(S.a); },
  zoom: (t, f) => (view = C.zoomAt(view, t, f, dur())),
  pan: (dt) => (view = C.clampView([view[0] + dt, view[1] + dt], dur())),
  view: (v) => (view = C.clampView(v, dur())),
});
const zoomMid = (f) => (view = C.zoomAt(view, lastT >= view[0] && lastT <= view[1] ? lastT : (view[0] + view[1]) / 2, f, dur()));

// ---------- a solo on the guitar: tab and hands ----------
let solo = null;
const soloView = createSoloView(() => ({ t: lastT, rate: S.rate, playing: wantPlay && !waiting, loop: loop(), bars: S.bars, chords, cam: S.cam }), {
  seek: (t) => seek(t),
  pick: (t) => { pause(); seek(t + 0.001); },
  locks: (locks) => { S.locks = locks; save(); },
});
const showHands = () => (S.hands ?? meta.kind !== "example");
function renderSolo() {
  const box = $("track"), tracks = solo ? solo.tracks : [];
  box.textContent = ""; $("trackBox").hidden = tracks.length < 2;
  for (const k of tracks) box.append(new Option(`${k.name} (${k.count} notes)`, k.i, false, k.i === solo.track));
  const say = [];
  if (solo && solo.left) say.push(`The file has chords. The page plays the melody and leaves out ${solo.left} note${solo.left > 1 ? "s" : ""}.`);
  if (solo && solo.octaves) say.push(`The line is ${Math.abs(solo.octaves)} octave${Math.abs(solo.octaves) > 1 ? "s" : ""} ${solo.octaves > 0 ? "higher" : "lower"} than in the file, to fit the guitar.`);
  if (solo && solo.moved) say.push(`${solo.moved} note${solo.moved > 1 ? "s are" : " is"} moved by an octave to fit the neck.`);
  $("soloInfo").textContent = say.join(" "); $("soloInfo").hidden = !say.length;
}

// ---------- the band under a solo ----------
let chart = null, chords = [], chordsFor = "", kept = null, sentBand = "";
// The bar lines and chords that belong to these notes, or null. The list loads with the first MIDI file.
const knownSolos = async () => {
  try {
    kept ??= fetch("assets/transcribe/changes.json?v=20261225r").then((r) => { if (!r.ok) throw new Error("no list"); return r.json(); });
    return (await kept).solos;
  } catch { kept = null; return {}; }
};
// A solo from a collection can bring its own bar lines. Then the usual changes of the tune go under it, when they fit.
const findChart = async (read, bytes, grid) => (grid ? chartFrom(grid, bytes, read) : B.chartOf((await knownSolos())[read.id], read));
function renderBand() {
  $("band").hidden = !solo;
  all(".band-on").forEach((el) => (el.hidden = !chart));
  if (!solo) return;
  const pick = $("feel"); pick.textContent = "";
  if (chart) for (const f of B.feelsFor(chart.beats)) pick.append(new Option(f.name, f.id));
  $("bandInfo").textContent = chart?.laid
    ? `${chart.title}, ${chart.player}. The band plays the usual changes of the tune, which may differ from what the trio played. The page worked out the key and the place in the form from the notes. Bar lines: Jazz Trio Database (MIT).`
    : meta.grid ? "The page has the bar lines of this solo, but no changes that surely fit it, so there is no band."
    : chart ? `${chart.title}, ${chart.player}. The band follows the time of the player on the record. Turn the solo down to play it yourself. Chords and bar lines: Weimar Jazz Database (ODbL).`
    : "The page does not know the chords of this file, so there is no band. It knows most solos of the Weimar Jazz Database: open the MIDI file from there as it is.";
}
// Gives the player what the band plays, when that has changed.
function applyBand() {
  if (!solo) return;
  const want = chart && S.band.on ? B.feelOf(chart, S.band.feel).id : "";
  player.setMix(S.band);
  if (want !== sentBand) {
    sentBand = want;
    $("bandWait").textContent = want ? "Loading the band ..." : "";
    const mine = player;
    player.setBacking(want ? B.backing(chart, want) : []).then(() => { if (mine === player && sentBand === want) $("bandWait").textContent = ""; });
  }
}
function showChord(t) {
  if (!chart) return;
  const { now, next } = B.chordAt(chords, t), then = next ? `then ${next}` : "";
  if ($("chordNow").textContent !== now) $("chordNow").textContent = now;
  if ($("chordNext").textContent !== then) $("chordNext").textContent = then;
}

// ---------- piano and note hint ----------
const P0 = 36, P1 = 96, black = (m) => [1, 3, 6, 8, 10].includes(m % 12);
function keyRects(w, h) {
  const whites = []; for (let m = P0; m <= P1; m++) if (!black(m)) whites.push(m);
  const ww = w / whites.length, out = [];
  whites.forEach((m, i) => out.push({ m, x: i * ww, w: ww, h, black: false }));
  for (let m = P0; m <= P1; m++) if (black(m)) out.push({ m, x: (whites.indexOf(m - 1) + 1) * ww - ww * 0.3, w: ww * 0.6, h: h * 0.6, black: true });
  return out;
}
function hint(t) {
  const named = performance.now() - flash.at < 2500; // the name of a key you pressed stays long enough to read
  if (!S.hint || !channels) { levels = null; if (!named && $("heard").textContent) $("heard").textContent = ""; return; }
  levels = noteLevels(channels, engine.rate, t * engine.rate, wantPlay ? 8192 : 16384);
  if (named) return;
  const top = topNotes(levels, 3).map(noteName).join("  ");
  $("heard").textContent = top ? `Strongest: ${top}` : "Silence here";
}
function drawPiano() {
  const cv = $("piano"), r = cv.getBoundingClientRect(), dp = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.round(r.width * dp)), h = Math.max(1, Math.round(r.height * dp));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const g = cv.getContext("2d"), top = levels ? topNotes(levels, 3) : [], lit = performance.now() - flash.at < 350 ? flash.m : -1;
  g.clearRect(0, 0, w, h); g.lineWidth = dp; g.font = `${9 * dp}px Space Mono, monospace`;
  for (const k of keyRects(w, h)) {
    const lv = levels ? levels[k.m - LOW] || 0 : 0;
    g.fillStyle = k.black ? "#111" : "#f3f3f1"; g.fillRect(k.x, 0, k.w, k.h);
    if (lv > 0.12 || k.m === lit) { g.fillStyle = `rgba(255,59,31,${k.m === lit ? 1 : Math.min(1, lv * (top.includes(k.m) ? 1 : 0.55))})`; g.fillRect(k.x, 0, k.w, k.h); }
    g.strokeStyle = "#111"; g.strokeRect(k.x + dp / 2, dp / 2, k.w - dp, k.h - dp);
    if (!k.black && k.m % 12 === 0) { g.fillStyle = "#111"; g.fillText(noteName(k.m), k.x + 2 * dp, h - 4 * dp); }
    if (top.includes(k.m)) { g.fillStyle = k.black ? "#f3f3f1" : "#111"; g.fillRect(k.x + k.w / 2 - 2 * dp, k.h - 22 * dp, 4 * dp, 4 * dp); }
  }
}
$("piano").addEventListener("pointerdown", (e) => {
  const r = e.currentTarget.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, keys = keyRects(r.width, r.height);
  const k = keys.find((q) => q.black && x >= q.x && x < q.x + q.w && y < q.h) || keys.find((q) => !q.black && x >= q.x && x < q.x + q.w);
  if (k && engine) { engine.tone(midiHz(k.m)); flash = { m: k.m, at: performance.now() }; $("heard").textContent = `Played ${noteName(k.m)}`; }
});

// ---------- marks and bars ----------
function addMark() { S.marks.push({ id: 1 + S.marks.reduce((m, k) => Math.max(m, k.id), 0), t: now(), label: `Mark ${S.marks.length + 1}`, note: "" }); save(); renderMarks(); }
function jumpMark(dir) { const k = C.neighbour(S.marks, now(), dir); if (k) seek(k.t); }
function renderMarks() {
  const box = $("marks"); box.textContent = "";
  const marks = C.sortMarks(S.marks); $("noMarks").hidden = marks.length > 0;
  for (const k of marks) {
    const row = document.createElement("div"); row.className = "mk";
    const el = (tag, props, text) => Object.assign(document.createElement(tag), props, text != null ? { textContent: text } : {});
    const t = el("button", { className: "btn sm t num", type: "button", title: "Go here" }, C.fmt(k.t)); t.onclick = () => seek(k.t);
    const name = el("input", { type: "text", id: `mark-name-${k.id}`, value: k.label }); name.setAttribute("aria-label", "Mark name"); name.oninput = () => { k.label = name.value; save(); };
    const note = el("textarea", { id: `mark-note-${k.id}`, value: k.note, placeholder: "What you heard, which lick to keep" }); note.setAttribute("aria-label", "Notes"); note.oninput = () => { k.note = note.value; save(); };
    const lp = el("button", { className: "btn sm", type: "button", title: "Loop from here to the next mark" }, "Loop"); lp.onclick = () => { setLoop(C.markLoop(S.marks, k.id, dur())); seek(S.a); };
    const rm = el("button", { className: "btn sm", type: "button" }, "Remove"); rm.onclick = () => { S.marks = S.marks.filter((q) => q !== k); save(); renderMarks(); };
    row.append(t, name, note, lp, rm); box.append(row);
  }
}

// ---------- saved loops ----------
let stripsOf = null, stripsKept = [];
// The saved loops with their number and their row on the waveform. Worked out again only when the list changes.
function strips() {
  if (stripsOf !== S.loops) { stripsOf = S.loops; stripsKept = C.loopRows(S.loops).map((k, i) => ({ ...k, n: i + 1 })); }
  return stripsKept;
}
function saveLoop() {
  if (!C.hasLoop(S)) return status("Set a loop first: drag on the waveform, or press [ and ].");
  const same = C.sameLoop(S.loops, loop());
  if (same) return status(`This loop is already saved as ${same.label || "a loop with no name"}.`);
  const before = S.loops;
  S.loops = C.saveLoop(S.loops, loop());
  onId = S.loops.find((k) => !before.includes(k)).id;
  status(""); save(); renderLoops(); ui();
}
const stepLoop = (dir) => openLoop(C.stepLoop(S.loops, onId, loop(), dir));
function renderLoops() {
  const box = $("loops"); box.textContent = "";
  $("noLoops").hidden = S.loops.length > 0; $("prevLoop").hidden = $("nextLoop").hidden = S.loops.length < 2;
  S.loops.forEach((k, i) => {
    const row = document.createElement("div"); row.className = "lp"; row.dataset.id = k.id;
    const el = (tag, props, text) => Object.assign(document.createElement(tag), props, text != null ? { textContent: text } : {});
    const change = (loops) => { S.loops = loops; save(); renderLoops(); ui(); };
    const go = el("button", { className: "btn sm go-loop num", type: "button", title: "Go to this loop" }, `${i + 1}  ${C.fmt(k.a)} to ${C.fmt(k.b)}`); go.onclick = () => openLoop(k);
    const name = el("input", { type: "text", id: `loop-name-${k.id}`, value: k.label }); name.setAttribute("aria-label", `Name of loop ${i + 1}`);
    name.oninput = () => { k.label = name.value; stripsOf = null; save(); }; name.onkeydown = (e) => { if (e.key === "Enter") name.blur(); };
    const up = el("button", { className: "btn sm update", type: "button", title: "Keep the new start and end in this saved loop" }, "Update"); up.onclick = () => change(C.sortLoops(S.loops.map((q) => (q === k ? { ...k, a: S.a, b: S.b } : q))));
    const rm = el("button", { className: "btn sm", type: "button" }, "Remove"); rm.setAttribute("aria-label", `Remove loop ${i + 1}`); rm.onclick = () => change(S.loops.filter((q) => q !== k));
    row.append(go, name, up, rm); box.append(row);
  });
}
// Shows which saved loop you are on, and offers Update when you have moved its start or end.
function showOnLoop() {
  const on = C.onLoop(S.loops, onId, loop()); onId = on ? on.id : null;
  const moved = on && !C.sameLoop([on], loop());
  for (const row of all("#loops .lp")) {
    const here = on && +row.dataset.id === on.id;
    row.querySelector(".go-loop").setAttribute("aria-pressed", !!here);
    row.querySelector(".update").hidden = !(here && moved);
  }
}
function tapBar() { S.bars = C.addBar(S.bars, now()); ui(); save(); }

// ---------- readouts ----------
function ui() {
  $("aOut").textContent = C.fmt(S.a); $("bOut").textContent = C.fmt(S.b); $("dur").textContent = C.fmt(dur());
  $("lenOut").textContent = C.hasLoop(S) ? `Loop ${(S.b - S.a).toFixed(2)} s.` : "No loop yet. Drag on the waveform, or press [ and ] while it plays.";
  if (!dragging) showOnLoop();
  if (!reps) $("reps").textContent = "";
  $("loop").setAttribute("aria-pressed", S.on);
  $("rate").value = S.rate; $("rateOut").textContent = $("dockRate").textContent = `${Math.round(S.rate * 100)}%`;
  all("[data-rate]").forEach((b) => b.setAttribute("aria-pressed", Math.abs(+b.dataset.rate - S.rate) < 0.001));
  $("pitchOut").textContent = C.pitchText(S.semis, S.cents); $("cents").value = S.cents;
  all("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.mode === S.mode));
  all("[data-band]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.band === `${S.lo},${S.hi}`));
  $("vol").value = S.vol; $("snap").checked = S.snap; $("hint").setAttribute("aria-pressed", S.hint);
  $("gap").value = String(S.gap); $("trOn").checked = S.trainer.on; $("trEvery").value = S.trainer.every; $("trTarget").value = Math.round(S.trainer.target * 100);
  $("beats").value = String(S.beats);
  const bpm = C.tempoOf(S.bars, S.beats);
  $("barInfo").textContent = S.bars.length ? `${S.bars.length} bar line${S.bars.length > 1 ? "s" : ""}${bpm ? `, about ${Math.round(bpm)} BPM` : ""}` : "";
  $("hands").setAttribute("aria-pressed", showHands()); $("hands").textContent = showHands() ? "Hide the hands" : "Show the hands";
  all("[data-cam]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.cam === S.cam));
  $("bandOn").setAttribute("aria-pressed", S.band.on); $("bandOn").textContent = S.band.on ? "Band on" : "Band off";
  if (chart) $("feel").value = B.feelOf(chart, S.band.feel).id;
  all("[data-level]").forEach((el) => (el.value = S.band[el.dataset.level]));
  $("title").textContent = meta.name || "No recording";
  $("kind").textContent = solo ? "Notes, kept on this device" : { file: "File, kept on this device", yt: "YouTube", example: "Example" }[meta.kind] || "";
}

// ---------- sessions ----------
let saveTimer = null;
function save() {
  if (meta.kind !== "file" && meta.kind !== "yt") return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => store.put({ id: meta.id, kind: meta.kind, name: meta.name, ytId: meta.ytId, grid: meta.grid, dur: dur(), hasFile: !!meta.hasFile, state: S, opened: meta.opened }), 400);
}
async function recent() {
  const box = $("recent"); box.textContent = "";
  for (const s of await store.list()) {
    const wrap = document.createElement("span"); wrap.className = "sess";
    const open = document.createElement("button"); open.type = "button";
    const count = (list, word) => { const n = s.state && Array.isArray(s.state[list]) ? s.state[list].length : 0; return n ? ` \u00b7 ${n} ${word}${n > 1 ? "s" : ""}` : ""; };
    open.textContent = `${s.name}${s.dur ? ` \u00b7 ${C.fmt(s.dur).slice(0, -3)}` : ""}${count("loops", "loop")}${count("marks", "mark")}`;
    open.title = s.kind === "yt" ? "Open this YouTube session" : s.hasFile ? "Open this session" : "The audio is not kept. Open the file again and the marks come back.";
    open.onclick = () => openSession(s);
    const del = document.createElement("button"); del.type = "button"; del.textContent = "\u00d7"; del.setAttribute("aria-label", `Forget ${s.name}`);
    del.onclick = async () => { await store.remove(s.id); recent(); };
    wrap.append(open, del); box.append(wrap);
  }
}
function adopt(p, m, saved, defaults, notes = null, found = null) {
  if (yt && p !== yt) { yt.destroy(); yt = null; }
  if (player && player !== p && player.kind === "notes") player.destroy();
  solo = p.solo || null; chart = found; chords = []; chordsFor = sentBand = "";
  player = p; meta = { ...m, opened: Date.now() };
  S = C.restore(saved, defaults); onId = null;
  knownDur = p.dur; view = [0, p.dur || 1]; reps = 0; lastT = 0; wantPlay = false; levels = null; version++;
  document.body.classList.toggle("yt", p.kind === "yt"); document.body.classList.toggle("notes", !!solo); $("video").hidden = p.kind !== "yt";
  S.rate = C.snapRate(S.rate, p.rates); p.setRate(S.rate); p.setPitch(S.semis + S.cents / 100); p.setMode(S.mode); p.setBand(S.lo, S.hi); p.setVolume(S.vol);
  applyLoop(); renderMarks(); renderLoops(); renderSolo(); renderBand(); nameChords(); applyBand(); ui();
  soloView.set(notes, S.locks); soloView.show(showHands());
}
async function openFile(file, id, grid) {
  if (!engine) return status("This browser cannot run the audio engine (no AudioWorklet).", true);
  pause(); status(`Reading ${file.name} ...`);
  if (isZip(new Uint8Array(await file.slice(0, 32).arrayBuffer()))) { status(); return collections.add(file); }
  const bytes = await file.arrayBuffer(), sid = id || store.fileId(file), saved = await store.get(sid);
  const about = { id: sid, kind: "file", name: file.name, hasFile: !!(saved && saved.hasFile), grid: grid ?? saved?.grid ?? null };
  if (isMidi(new Uint8Array(bytes))) {
    try { await openSolo(new Uint8Array(bytes), about, saved && saved.state); }
    catch (e) { return status(e.message, true); }
  } else {
    let buf;
    try { buf = await engine.decode(bytes); }
    catch { return status("This browser cannot read that file. Try MP3, WAV, M4A, FLAC, MP4 or MIDI.", true); }
    channels = await engine.load(buf); peaks = buildPeaks(channels);
    adopt(engine, about, saved && saved.state, {});
  }
  status(saved ? "Your loops, marks and notes are back." : "");
  if (!meta.hasFile) { meta.hasFile = await store.putFile(sid, file); if (!meta.hasFile) status("Opened. The browser has no room to keep this file, so pick it again next time. Your marks are kept."); }
  save(); setTimeout(recent, 600);
}
// A MIDI file: the page plays the notes on a guitar and shows them. The phrases become the saved loops of a new session.
async function openSolo(bytes, about, state) {
  const read = readSolo(bytes, state ? state.track : null), [made, found] = await Promise.all([createNotesPlayer(engine, read), findChart(read, bytes, about.grid)]);
  const lines = found ? found.bars.map((b) => b.t) : about.grid?.lines.map((t) => t + read.shift);
  const bars = lines ? lines.filter((t) => t >= 0 && t < read.dur) : read.bars;
  if (found && state && !state.band && !state.bars?.length) state = { ...state, bars, beats: found.beats }; // a session from before the band
  channels = made.channels; peaks = buildPeaks(channels); soloBytes = bytes;
  adopt(made.player, about, state, { loops: read.phrases, bars, beats: found?.beats ?? about.grid?.beats ?? read.beats, track: read.track }, read.notes, found);
}
let soloBytes = null;
// Another track of the same file: its own phrases and fingering. Marks, speed and the rest stay.
async function setTrack(i) {
  pause(); status("Changing the track ...");
  const { loops, bars, locks, a, b, ...rest } = S;
  try { await openSolo(soloBytes, meta, { ...rest, track: i, loops: readSolo(soloBytes, i).phrases }); status(""); save(); }
  catch (e) { status(e.message, true); renderSolo(); }
}
async function openYT(text) {
  const vid = C.youtubeId(text);
  if (!vid) return status("That is not a YouTube link.", true);
  pause(); status("Loading the video ...");
  if (yt) { yt.destroy(); yt = null; if (player && player.kind === "yt") player = null; }
  $("video").hidden = false;
  let p;
  try { p = await createYouTube($("video"), vid); }
  catch (e) { $("video").hidden = true; if (!player) example(); return status(e.message, true); }
  yt = p; channels = null; peaks = null;
  const saved = await store.get(`yt:${vid}`);
  adopt(p, { id: `yt:${vid}`, kind: "yt", name: p.title || (saved && saved.name) || "YouTube video", ytId: vid }, saved && saved.state, {});
  status(saved ? "Your loops, marks and notes are back." : ""); save(); setTimeout(recent, 600);
}
async function openSession(s) {
  if (s.kind === "yt") return openYT(s.ytId);
  const blob = await store.getFile(s.id);
  if (!blob) return status("The audio for this session is not kept. Open the file again and its marks come back.", true);
  openFile(new File([blob], s.name, { type: blob.type }), s.id);
}
// A short line made in code, so the page has something to play before a file is open.
async function example() {
  const sr = engine.rate, n = 0.3, line = [62, 65, 69, 72, 71, 69, 67, 65, 65, 69, 71, 74, 77, 75, 73, 71, 72, 67, 64, 67, 71, 69, 67, 64, 62, 64, 67, 71, 72], bass = [38, 43, 36, 36];
  const oc = new OfflineAudioContext(2, Math.ceil(sr * (32 * n + 1.2)), sr);
  const note = (m, t, d, type, v) => {
    const o = oc.createOscillator(), g = oc.createGain(); o.type = type; o.frequency.value = midiHz(m);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g).connect(oc.destination); o.start(t); o.stop(t + d + 0.02);
  };
  line.forEach((m, i) => note(m, i * n, i === line.length - 1 ? 1.6 : n * 1.1, "triangle", 0.35));
  bass.forEach((m, i) => note(m, i * 8 * n, 8 * n * 0.95, "sine", 0.3));
  const buf = await oc.startRendering();
  channels = await engine.load(buf); peaks = buildPeaks(channels);
  adopt(engine, { id: "example", kind: "example", name: "A ii-V-I line, made in code. Open your own recording to replace it." }, null,
    { a: 2.4, b: 4.8, bars: [0, 2.4, 4.8, 7.2], marks: [{ id: 1, t: 0, label: "Dm7", note: "" }, { id: 2, t: 2.4, label: "G7", note: "Example note: chromatic line down to the 3rd of C." }, { id: 3, t: 4.8, label: "Cmaj7", note: "" }] },
    line.map((midi, i) => ({ t: i * n, len: i === line.length - 1 ? 1.6 : n, midi, vel: 90 })));
}

const collections = createCollections({ open: (file, grid) => openFile(file, undefined, grid), known: knownSolos });

// ---------- wiring ----------
$("file").onchange = (e) => { if (e.target.files[0]) openFile(e.target.files[0]); e.target.value = ""; };
addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("drop"); });
addEventListener("dragleave", () => document.body.classList.remove("drop"));
addEventListener("drop", (e) => { e.preventDefault(); document.body.classList.remove("drop"); const f = e.dataTransfer.files[0]; if (f) openFile(f); });
$("ytLoad").onclick = () => openYT($("ytUrl").value);
$("ytUrl").onkeydown = (e) => { if (e.key === "Enter") openYT($("ytUrl").value); };
$("play").onclick = toggle; $("back").onclick = () => seek(now() - 2); $("fwd").onclick = () => seek(now() + 2);
$("loop").onclick = () => { S.on = !S.on; applyLoop(); };
$("slower").onclick = () => setRate(C.stepRate(S.rate, -1, player.rates)); $("faster").onclick = () => setRate(C.stepRate(S.rate, 1, player.rates));
$("rate").oninput = (e) => setRate(+e.target.value);
all("[data-rate]").forEach((b) => (b.onclick = () => setRate(+b.dataset.rate)));
$("setA").onclick = () => setPoint("a", now()); $("setB").onclick = () => setPoint("b", now());
all("[data-n]").forEach((b) => (b.onclick = (e) => { Object.assign(S, C.setPoint(loop(), b.dataset.n, S[b.dataset.n] + +b.dataset.d * (e.shiftKey ? 0.1 : 0.01), dur())); applyLoop(); }));
$("half").onclick = () => setLoop(C.scaleLoop(loop(), 0.5, dur())); $("dbl").onclick = () => setLoop(C.scaleLoop(loop(), 2, dur()));
$("prevPh").onclick = () => phrase(-1); $("nextPh").onclick = () => phrase(1);
$("snap").onchange = (e) => { S.snap = e.target.checked; save(); };
$("semDown").onclick = () => { S.semis = Math.max(-12, S.semis - 1); applyPitch(); }; $("semUp").onclick = () => { S.semis = Math.min(12, S.semis + 1); applyPitch(); };
$("octave").onclick = () => { S.semis = S.semis === 12 ? 0 : 12; applyPitch(); }; $("pitchReset").onclick = () => { S.semis = 0; S.cents = 0; applyPitch(); };
$("cents").oninput = (e) => { S.cents = +e.target.value; applyPitch(); };
all("[data-mode]").forEach((b) => (b.onclick = () => { S.mode = b.dataset.mode; applyHear(); }));
all("[data-band]").forEach((b) => (b.onclick = () => { [S.lo, S.hi] = b.dataset.band.split(",").map(Number); applyHear(); }));
$("vol").oninput = (e) => { S.vol = +e.target.value; applyHear(); };
$("gap").onchange = (e) => { S.gap = +e.target.value; applyLoop(); };
$("trOn").onchange = (e) => { S.trainer.on = e.target.checked; reps = 0; save(); };
$("trEvery").onchange = (e) => { S.trainer.every = Math.max(1, Math.round(+e.target.value) || 4); ui(); save(); };
$("trTarget").onchange = (e) => { S.trainer.target = Math.max(0.3, Math.min(1.5, (+e.target.value || 100) / 100)); ui(); save(); };
$("track").onchange = (e) => setTrack(+e.target.value);
$("bandOn").onclick = () => { S.band.on = !S.band.on; applyBand(); ui(); save(); };
$("feel").onchange = (e) => { S.band.feel = e.target.value; applyBand(); ui(); save(); };
all("[data-level]").forEach((el) => (el.oninput = () => { S.band[el.dataset.level] = +el.value; applyBand(); save(); }));
$("hands").onclick = () => { S.hands = !showHands(); soloView.show(S.hands); ui(); save(); };
all("[data-cam]").forEach((b) => (b.onclick = () => { S.cam = b.dataset.cam; soloView.camera(); ui(); save(); }));
$("hint").onclick = () => { S.hint = !S.hint; ui(); save(); };
$("zoomIn").onclick = () => zoomMid(0.5); $("zoomOut").onclick = () => zoomMid(2);
$("zoomFit").onclick = () => (view = [0, dur() || 1]); $("zoomLoop").onclick = () => (view = C.clampView(C.loopView(loop(), dur()), dur()));
$("saveLoop").onclick = saveLoop; $("prevLoop").onclick = () => stepLoop(-1); $("nextLoop").onclick = () => stepLoop(1);
$("addMark").onclick = addMark; $("tapBar").onclick = tapBar;
$("beats").onchange = (e) => { S.beats = +e.target.value; ui(); save(); };
$("barUndo").onclick = () => { S.bars = S.bars.slice(0, -1); ui(); save(); }; $("barClear").onclick = () => { S.bars = []; ui(); save(); };
$("copy").onclick = () => {
  const text = C.notesText(S.marks);
  if (!text) return status("No marks to copy yet.");
  navigator.clipboard.writeText(text).then(() => status("Notes copied."), () => status("The browser did not allow the copy.", true));
};
$("download").onclick = () => {
  const text = C.notesText(S.marks);
  if (!text) return status("No marks to save yet.");
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([`${meta.name}\n\n${text}\n`], { type: "text/plain" })), download: `${(meta.name || "notes").replace(/\.[^.]+$/, "")} notes.txt` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

addEventListener("keydown", (e) => {
  const tag = e.target.tagName;
  if (e.metaKey || e.ctrlKey || e.altKey || tag === "TEXTAREA" || tag === "SELECT" || (tag === "INPUT" && !/range|checkbox/.test(e.target.type))) return;
  const step = e.shiftKey ? 0.2 : 2, k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const fn = {
    " ": toggle, ArrowLeft: () => seek(now() - step), ArrowRight: () => seek(now() + step),
    "[": () => setPoint("a", now()), "]": () => setPoint("b", now()), l: () => $("loop").click(), r: () => seek(S.a),
    ",": () => phrase(-1), ".": () => phrase(1), "-": () => $("slower").click(), "=": () => $("faster").click(), "+": () => $("faster").click(),
    s: saveLoop, p: () => stepLoop(-1), n: () => stepLoop(1), m: addMark, b: tapBar, ArrowUp: () => jumpMark(-1), ArrowDown: () => jumpMark(1),
    z: () => $("zoomLoop").click(), a: () => $("zoomFit").click(), h: () => $("hint").click(),
  }[k] || (/^[1-9]$/.test(k) && S.loops[k - 1] && (() => openLoop(S.loops[k - 1])));
  if (!fn || !player) return;
  e.preventDefault();
  if (tag === "BUTTON" || tag === "INPUT") e.target.blur();
  fn();
});
addEventListener("pagehide", () => { if (meta.kind === "file" || meta.kind === "yt") store.put({ id: meta.id, kind: meta.kind, name: meta.name, ytId: meta.ytId, grid: meta.grid, dur: dur(), hasFile: !!meta.hasFile, state: S, opened: meta.opened }); });

// ---------- start ----------
(async () => {
  ui(); requestAnimationFrame(tick);
  try { engine = await createEngine(); }
  catch { return status("This browser cannot run the audio engine (no AudioWorklet). A current Chrome, Firefox or Safari works.", true); }
  const sessions = await store.list(), last = sessions[0];
  recent();
  if (last && last.kind === "file" && last.hasFile) { const blob = await store.getFile(last.id); if (blob) return openFile(new File([blob], last.name, { type: blob.type }), last.id); }
  await example();
})();
