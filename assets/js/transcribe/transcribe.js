// The transcribe page: opens a recording, runs the loop and the practice aids, draws the keys and keeps the session.
import * as C from "./core.js?v=20270101k";
import { buildPeaks, columns } from "./peaks.js?v=20270101k";
import { noteLevels, topNotes, noteName, midiHz, LOW } from "./spectrum.js?v=20270101k";
import { createEngine } from "./engine.js?v=20270101k";
import { createYouTube } from "./youtube.js?v=20270101k";
import { createTimeline } from "./timeline.js?v=20270101k";
import { isMidi, readMidi, soloFrom, onNeck, writeMidi } from "./solo.js?v=20270101k";
import { heard, soloIn, keyAt, putFound, fixNote, addNote, PLAYED_ON, playedOn } from "./notefinder.js?v=20270101k";
import { tabKind, readTab, chartOfTab } from "./tabfile.js?v=20270101k";
import { createNotesPlayer } from "./notesplayer.js?v=20270101k";
import { createSoloView } from "./soloview.js?v=20270101k";
import * as B from "./band.js?v=20270101k";
import { isZip, chartFrom } from "./collection.js?v=20270101k";
import { createCollections } from "./collectionview.js?v=20270101k";
import * as store from "./store.js?v=20270101k";

const $ = (id) => document.getElementById(id);
const all = (sel) => [...document.querySelectorAll(sel)];

// Inside a song (songs.html) the page knows its song and keeps recordings under it. The song has the buttons to play: see `window.transcribe` below.
const asked = new URLSearchParams(location.search), embed = asked.get("embed") === "1", song = embed ? asked.get("song") || "" : "";
document.body.classList.toggle("embed", embed); document.body.classList.toggle("empty", embed);
if (embed) { // what the page says, the title and the loops stay at the top
  const make = (className, ...inside) => { const el = Object.assign(document.createElement("div"), { className }); el.append(...inside.map((id) => document.getElementById(id) ?? id)); return el; };
  const on = Object.assign(document.createElement("span"), { id: "onPhrase" });
  document.querySelector("main.tr").prepend(make("first", "need", "status", make("head", document.querySelector(".titlebar"), "versions"), make("row phrases", "prevLoop", on, "nextLoop", "loop")));
  document.getElementById("h-speed").textContent = "Pitch";
}
const tell = (what) => { if (embed && parent !== window) parent.postMessage({ from: "transcribe", ...what }, location.origin); };

let engine = null, player = null, yt = null;
let S = C.restore(null), meta = { id: "", kind: "", name: "" };
let channels = null, peaks = null, version = 0, view = [0, 1], knownDur = 0;
let wantPlay = false, waiting = null, reps = 0, lastT = 0, soughtAt = 0, playAt = 0, dragging = false;
let bars = []; // the bar lines of a solo, from its file or its chart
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
  tell({ plays: true });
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
// With no loop set, the button takes the saved loop at the playhead.
function toggleLoop() {
  if (C.hasLoop(S) || !S.loops.length) { S.on = !S.on; return applyLoop(); }
  const t = now(), k = S.loops.find((q) => q.b > t) || S.loops.at(-1);
  onId = k.id; setLoop({ a: k.a, b: k.b, on: true }); showLoop();
}
function setRate(r) {
  if (!player) return;
  S.rate = C.snapRate(r, player.rates);
  player.setRate(S.rate); ui(); save();
}
function applyPitch() { nameChords(); if (solo) showNotes(); player.setPitch(S.semis + S.cents / 100); ui(); save(); }
// The names of the chords, in the key that sounds.
function nameChords() { const key = `${S.semis}`; if (chart && key !== chordsFor) { chordsFor = key; chords = B.changes(chart, S.semis); } }
function applyHear() { player.setMode(S.mode); player.setBand(S.lo, S.hi); player.setVolume(S.vol); ui(); save(); }
// The tab and the hands play what sounds, also in another key. A note that leaves the neck moves by an octave there.
let notesFor = null;
function showNotes() {
  if (notesFor === S.semis) return;
  notesFor = S.semis;
  soloView.set(S.semis ? onNeck(solo.notes.map((n) => ({ ...n, midi: n.midi + S.semis }))).notes : solo.notes, S.locks);
  soloView.show(showHands());
}
const snapPoints = () => (S.snap ? bars : []);
const snapTol = () => (view[1] - view[0]) * 0.012;
const snapped = (t) => C.snapTime(t, snapPoints(), snapTol());
function setPoint(which, t) { Object.assign(S, C.markPoint(loop(), which, snapped(t), dur())); applyLoop(); }
function setLoop(next) { S.a = next.a; S.b = next.b; if ("on" in next) S.on = next.on; applyLoop(); }
function phrase(dir) { setLoop(C.shiftLoop(loop(), dir, dur())); seek(S.a); view = C.followView(view, S.a, dur()); if (S.b > view[1]) view = C.clampView([S.a - (view[1] - view[0]) * 0.1, S.a + (view[1] - view[0]) * 0.9], dur()); }

// Opens a saved loop. While it plays, the music goes on from the start of that loop, also out of a practice silence.
function openLoop(k) {
  if (!k || !player) return;
  onId = k.id; named = null;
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
  dur: dur() || 1, view, version, t: lastT, loop: loop(), bars, saved: strips(), on: onId,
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
const soloView = createSoloView(() => ({ t: lastT, rate: S.rate, playing: wantPlay && !waiting, loop: loop(), bars, chords, cam: S.cam, draft: !!S.draft && canWrite() }), {
  seek: (t) => seek(t),
  pick: (t) => { pause(); seek(t + 0.001); },
  locks: (locks) => { S.locks = locks; save(); },
  fix: (i, by) => fixDraft(i, by),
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
  if (solo && solo.tab) say.push(solo.written === solo.notes.length ? "String and fret are the ones written in the file." : solo.written ? `String and fret are the ones written in the file, but the page placed ${solo.notes.length - solo.written} note${solo.notes.length - solo.written > 1 ? "s" : ""} itself.` : "The file gives no string and fret that fit this guitar, so the page chose them.");
  $("soloInfo").textContent = say.join(" "); $("soloInfo").hidden = !say.length;
}

// ---------- the notes of a recording, written down by the page ----------
let finder = null, finding = null, draftRev = 0, noteSound = null, soundKey = "record", soundRun = 0;
const canWrite = () => player === engine && meta.kind === "file" && !!channels;
// The draft as the guitar shows it: a line too high or too low for the neck moves by octaves. The MIDI file keeps the notes as heard.
const shownDraft = () => (canWrite() && S.draft && S.draft.length ? onNeck(S.draft).notes : null);
function renderDraft() {
  $("write").hidden = !canWrite();
  const n = canWrite() && S.draft ? S.draft.length : 0;
  $("draftBox").hidden = !n;
  $("find").textContent = finding ? "Listening ..." : active() ? "Find the notes in the loop" : n ? "Find the notes again" : "Find the notes";
  $("find").disabled = !!finding; $("findStop").hidden = !finding;
  $("playedOn").value = playedOn(S.playedOn).id;
  if (n) $("draftInfo").textContent = `${n} note${n > 1 ? "s" : ""} in the draft.`;
  all("[data-sound]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.sound === S.sound));
}
function showDraft(pick = null) {
  draftRev++;
  soloView.set(shownDraft(), S.locks, pick); soloView.show(showHands());
  renderDraft(); applySound(); save();
}
async function findNotes() {
  if (finding || !canWrite()) return;
  const [a, b] = active() ? [S.a, S.b] : [0, dur()], rate = engine.rate, mine = (finding = { stop: false }), id = meta.id, of = channels;
  const say = (text) => ($("findWait").textContent = text), same = () => !mine.stop && meta.id === id && channels === of;
  renderDraft();
  try {
    say("Loading the note finder (2 MB) ...");
    finder ??= import("./notemodel.js?v=20270101k");
    const model = await finder;
    await model.ready();
    const answer = same() && (await model.listen(heard(of.map((c) => c.subarray(Math.floor(a * rate), Math.ceil(b * rate))), rate, S.mode), (part) => { say(`Listening ... ${Math.round(part * 100)}%`); return same(); }));
    if (answer && same()) {
      const found = soloIn(answer, S.playedOn, a);
      S.draft = putFound(S.draft, found, a, b); S.locks = {};
      say(found.length ? "" : "The page heard no notes here.");
      showDraft();
    } else say("");
  } catch {
    finder = null;
    say("The note finder did not load or cannot run in this browser. Check the connection and try again.");
  }
  if (finding === mine) finding = null;
  renderDraft();
}
// Note i of the draft: by semitones, or out (null). The note stays chosen, and the new pitch sounds.
function fixDraft(i, by) {
  if (!S.draft || !S.draft[i]) return;
  const next = fixNote(S.draft, S.locks, i, by == null ? null : S.draft[i].midi + by);
  S.draft = next.notes; S.locks = next.locks;
  if (by != null && !wantPlay) engine.tone(midiHz(S.draft[i].midi), 0.5);
  showDraft(by == null ? null : i);
}
// A new note at the playhead: the key that the note model is surest of there, else the note before it.
async function addDraftNote() {
  if (!canWrite() || !S.draft || finding) return;
  pause();
  const t = now(), rate = engine.rate, from = Math.max(0, t - 0.4), id = meta.id, of = channels;
  let midi = [...S.draft].reverse().find((n) => n.t <= t)?.midi ?? 60;
  try {
    finder ??= import("./notemodel.js?v=20270101k");
    const answer = await (await finder).listen(heard(of.map((c) => c.subarray(Math.floor(from * rate), Math.ceil((from + 1.6) * rate))), rate, S.mode));
    const key = keyAt(answer, t - from, S.playedOn);
    if (key.sure >= 0.3) midi = key.midi;
  } catch { finder = null; } // without the model the note before it stands in
  if (meta.id !== id || channels !== of || !S.draft) return;
  const next = addNote(S.draft, S.locks, t, midi);
  S.draft = next.notes; S.locks = next.locks;
  if (engine) engine.tone(midiHz(midi), 0.5);
  showDraft(next.i);
}
// What sounds: the record, the notes on a guitar, or both. The notes are mixed into the sound that the engine plays, so speed, pitch and loop stay in step.
async function applySound() {
  if (player !== engine || !channels) return;
  const want = shownDraft() ? S.sound : "record", key = want === "record" ? "record" : `${want} ${draftRev}`;
  if (key === soundKey) return;
  const run = ++soundRun, of = channels, rev = draftRev;
  let next = of;
  if (want !== "record") {
    try {
      if (!noteSound || noteSound.rev !== rev || noteSound.of !== of) {
        $("soundWait").textContent = "Loading the guitar ...";
        const made = await createNotesPlayer(engine, { notes: S.draft, dur: dur() });
        made.player.destroy();
        noteSound = { rev, of, x: made.channels[0] };
      }
    } catch { if (run === soundRun) $("soundWait").textContent = "The guitar sound did not load, so the record plays alone."; return; }
    if (run !== soundRun || of !== channels) return;
    const x = noteSound.x;
    next = want === "notes" ? [x.length === of[0].length ? x : Float32Array.from({ length: of[0].length }, (_, i) => x[i] ?? 0)] : of.map((c) => { const out = Float32Array.from(c), n = Math.min(out.length, x.length); for (let i = 0; i < n; i++) out[i] += x[i]; return out; });
  }
  $("soundWait").textContent = "";
  soundKey = key;
  await engine.swap(next);
}
function saveMidi() {
  if (!S.draft || !S.draft.length) return;
  const base = (meta.name || "solo").replace(/\.[^.]+$/, "");
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([writeMidi(S.draft, base)], { type: "audio/midi" })), download: `${base}.mid` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- the band under a solo ----------
let chart = null, chords = [], chordsFor = "", kept = null, sentBand = "";
// The bar lines and chords that belong to these notes, or null. The list loads with the first MIDI file.
const knownSolos = async () => {
  try {
    kept ??= fetch("assets/transcribe/changes.json?v=20270101k").then((r) => { if (!r.ok) throw new Error("no list"); return r.json(); });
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
  $("bandInfo").textContent = chart?.own
    ? `${[chart.title, chart.player].filter(Boolean).join(", ")}. The band plays the chords that are written in the file. Turn the solo down to play it yourself.`
    : solo.tab ? "This file names no chords, so there is no band."
    : chart?.laid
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
function hint(t) {
  const named = performance.now() - flash.at < 2500; // the name of a key you pressed stays long enough to read
  if (!S.hint || !channels) { levels = null; if (!named && $("heard").textContent) $("heard").textContent = ""; return; }
  levels = noteLevels(channels, engine.rate, t * engine.rate, wantPlay ? 8192 : 16384);
  if (named) return;
  const top = topNotes(levels, 3).map(noteName).join("  ");
  $("heard").textContent = top ? `Strongest: ${top}` : "Silence here";
}
// A phone shows the piano in two rows, so a key is wide enough for a finger. The style sheet makes it taller there.
const pianoRows = (r) => (r.height > 120 ? 2 : 1);
function drawPiano() {
  const cv = $("piano"), r = cv.getBoundingClientRect(), dp = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.round(r.width * dp)), h = Math.max(1, Math.round(r.height * dp));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const g = cv.getContext("2d"), top = levels ? topNotes(levels, 3) : [], lit = performance.now() - flash.at < 350 ? flash.m : -1;
  g.clearRect(0, 0, w, h); g.lineWidth = dp; g.font = `${9 * dp}px Space Mono, monospace`;
  for (const k of C.pianoKeys(w, h, pianoRows(r))) {
    const lv = levels ? levels[k.m - LOW] || 0 : 0;
    g.fillStyle = k.black ? "#111" : "#f3f3f1"; g.fillRect(k.x, k.y, k.w, k.h);
    if (lv > 0.12 || k.m === lit) { g.fillStyle = `rgba(255,59,31,${k.m === lit ? 1 : Math.min(1, lv * (top.includes(k.m) ? 1 : 0.55))})`; g.fillRect(k.x, k.y, k.w, k.h); }
    g.strokeStyle = "#111"; g.strokeRect(k.x + dp / 2, k.y + dp / 2, k.w - dp, k.h - dp);
    if (!k.black && k.m % 12 === 0) { g.fillStyle = "#111"; g.fillText(noteName(k.m), k.x + 2 * dp, k.y + k.h - 4 * dp); }
    if (top.includes(k.m)) { g.fillStyle = k.black ? "#f3f3f1" : "#111"; g.fillRect(k.x + k.w / 2 - 2 * dp, k.y + k.h - 22 * dp, 4 * dp, 4 * dp); }
  }
}
$("piano").addEventListener("pointerdown", (e) => {
  const r = e.currentTarget.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, keys = C.pianoKeys(r.width, r.height, pianoRows(r));
  const on = (q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h, k = keys.find((q) => q.black && on(q)) || keys.find(on);
  if (k && engine) { engine.tone(midiHz(k.m)); flash = { m: k.m, at: performance.now() }; $("heard").textContent = `Played ${noteName(k.m)}`; }
});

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
  const made = S.loops.find((k) => !before.includes(k));
  onId = made.id;
  if (named?.name && C.sameLoop([named], loop())) made.label = named.name; // a part of the song keeps its name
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

// Inside a song: which loop plays, in words.
let named = null; // a part of the song that repeats
function showPhrase() {
  if (active() && named && C.sameLoop([named], loop())) return void ($("onPhrase").textContent = named.name);
  const k = active() && S.loops.find((q) => q.id === onId), n = S.loops.length, i = S.loops.indexOf(k) + 1;
  $("onPhrase").textContent = k ? (k.label === `Phrase ${i}` ? `Phrase ${i} of ${n}` : k.label || `Loop ${i} of ${n}`) : active() ? `${C.fmt(S.a).slice(0, -3)} to ${C.fmt(S.b).slice(0, -3)}` : solo ? "The whole solo" : "The whole recording";
}

// ---------- readouts ----------
function ui() {
  $("aOut").textContent = C.fmt(S.a); $("bOut").textContent = C.fmt(S.b); $("dur").textContent = C.fmt(dur());
  $("lenOut").textContent = C.hasLoop(S) ? `Loop ${(S.b - S.a).toFixed(2)} s.` : "No loop yet. Drag on the waveform, or press [ and ] while it plays.";
  if (!dragging) showOnLoop();
  if (!reps) $("reps").textContent = "";
  $("loop").setAttribute("aria-pressed", embed ? active() : S.on);
  if (embed) showPhrase();
  $("rate").value = S.rate; $("rateOut").textContent = $("dockRate").textContent = `${Math.round(S.rate * 100)}%`;
  all("[data-rate]").forEach((b) => b.setAttribute("aria-pressed", Math.abs(+b.dataset.rate - S.rate) < 0.001));
  $("pitchOut").textContent = C.pitchText(S.semis, S.cents); $("cents").value = S.cents;
  all("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.mode === S.mode));
  all("[data-band]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.band === `${S.lo},${S.hi}`));
  $("vol").value = S.vol; $("snap").checked = S.snap; $("snapBox").hidden = !bars.length; $("hint").setAttribute("aria-pressed", S.hint);
  $("gap").value = String(S.gap); $("trOn").checked = S.trainer.on; $("trEvery").value = S.trainer.every; $("trTarget").value = Math.round(S.trainer.target * 100);
  $("hands").setAttribute("aria-pressed", showHands()); $("hands").textContent = showHands() ? "Hide the hands" : "Show the hands";
  all("[data-cam]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.cam === S.cam));
  $("bandOn").setAttribute("aria-pressed", S.band.on); $("bandOn").textContent = S.band.on ? "Band on" : "Band off";
  if (chart) $("feel").value = B.feelOf(chart, S.band.feel).id;
  all("[data-level]").forEach((el) => (el.value = S.band[el.dataset.level]));
  renderDraft();
  $("title").textContent = (embed && meta.kind === "file" ? meta.name.replace(/\.[a-z0-9]{2,8}$/i, "") : meta.name) || "No recording";
  $("kind").textContent = solo ? "Notes, kept on this device" : { file: "File, kept on this device", yt: "YouTube", example: "Example" }[meta.kind] || "";
}

// ---------- sessions ----------
// A session from before the marks were taken off the page: they stay in it, and this gives them back as a text file.
function renderOldNotes() {
  const n = S.marks.length;
  $("oldNotesBox").hidden = !n;
  if (n) $("oldNotesInfo").textContent = `This session has ${n} mark${n > 1 ? "s" : ""} from before. The page no longer shows them.`;
}
const record = () => ({ id: meta.id, kind: meta.kind, name: meta.name, ytId: meta.ytId, grid: meta.grid, song: meta.song, original: meta.original, guitar: meta.guitar, dur: dur(), hasFile: !!meta.hasFile, state: S, opened: meta.opened });
let saveTimer = null;
function save() {
  if (meta.kind !== "file" && meta.kind !== "yt") return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => store.put(record()), 400);
}
async function recent() {
  if (embed) return; // the song lists them
  const box = $("recent"); box.textContent = "";
  for (const s of await store.list()) {
    const wrap = document.createElement("span"); wrap.className = "sess";
    const open = document.createElement("button"); open.type = "button";
    const count = (list, word) => { const n = s.state && Array.isArray(s.state[list]) ? s.state[list].length : 0; return n ? ` \u00b7 ${n} ${word}${n > 1 ? "s" : ""}` : ""; };
    open.textContent = `${s.name}${s.dur ? ` \u00b7 ${C.fmt(s.dur).slice(0, -3)}` : ""}${count("loops", "loop")}`;
    open.title = s.kind === "yt" ? "Open this YouTube session" : s.hasFile ? "Open this session" : "The audio is not kept. Open the file again and your loops come back.";
    open.onclick = () => openSession(s);
    const del = document.createElement("button"); del.type = "button"; del.textContent = "\u00d7"; del.setAttribute("aria-label", `Forget ${s.name}`);
    del.onclick = async () => { await store.remove(s.id); recent(); };
    wrap.append(open, del); box.append(wrap);
  }
}
function adopt(p, m, saved, defaults, notes = null, found = null, lines = []) {
  if (yt && p !== yt) { yt.destroy(); yt = null; }
  if (player && player !== p && player.kind === "notes") player.destroy();
  solo = p.solo || null; chart = found; bars = lines; chords = []; chordsFor = sentBand = "";
  player = p; meta = { ...m, song: song || m.song, opened: Date.now() };
  document.body.classList.remove("empty", "shelf"); $("need").hidden = true;
  S = C.restore(saved, defaults); onId = null;
  knownDur = p.dur; view = [0, p.dur || 1]; reps = 0; lastT = 0; wantPlay = false; levels = null; version++;
  document.body.classList.toggle("yt", p.kind === "yt"); document.body.classList.toggle("notes", !!solo); $("video").hidden = p.kind !== "yt";
  S.rate = C.snapRate(S.rate, p.rates); p.setRate(S.rate); p.setPitch(S.semis + S.cents / 100); p.setMode(S.mode); p.setBand(S.lo, S.hi); p.setVolume(S.vol);
  if (finding) finding.stop = true;
  soundKey = "record"; noteSound = null; $("findWait").textContent = $("soundWait").textContent = "";
  if (embed) scrollTo(0, 0);
  renderVersions(); applyLoop(); renderOldNotes(); renderLoops(); renderSolo(); renderBand(); nameChords(); applyBand(); ui();
  notesFor = null;
  if (solo) showNotes(); else { soloView.set(notes ?? shownDraft(), S.locks); soloView.show(showHands()); }
  applySound();
}
async function openFile(file, id, grid) {
  if (!engine) return status("This browser cannot run the audio engine (no AudioWorklet).", true);
  pause(); status(`Reading ${file.name} ...`);
  // Guitar Pro 7 and packed MusicXML are zip files too, so the tab is asked first.
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer()), tab = tabKind(head, file.name);
  if (!tab && isZip(head)) { status(); if (embed) shelf(); else $("collection").scrollIntoView({ block: "start" }); return collections.add(file); }
  const bytes = await file.arrayBuffer(), sid = id || store.fileId(file), saved = await store.get(sid);
  const about = { id: sid, kind: "file", name: file.name, hasFile: !!(saved && saved.hasFile), grid: grid ?? saved?.grid ?? null, song: saved?.song, original: saved?.original };
  if (tab || isMidi(new Uint8Array(bytes))) {
    try { await openSolo(tab ? await tabFile(new Uint8Array(bytes)) : readMidi(new Uint8Array(bytes)), new Uint8Array(bytes), about, saved && saved.state); }
    catch (e) { return status(e.message, true); }
  } else {
    let buf;
    try { buf = await engine.decode(bytes); }
    catch { return status("This browser cannot read that file. Try MP3, WAV, M4A, FLAC, MP4, MIDI, Guitar Pro or MusicXML.", true); }
    channels = await engine.load(buf); peaks = buildPeaks(channels);
    adopt(engine, about, saved && saved.state, {});
  }
  status(saved && !embed ? "Your loops and settings are back." : "");
  if (!meta.hasFile) { meta.hasFile = await store.putFile(sid, file); if (!meta.hasFile) status("Opened. The browser has no room to keep this file, so pick it again next time. Your loops are kept."); }
  save(); setTimeout(recent, 600);
}
// A Guitar Pro or MusicXML file. The reader is large, so it loads with the first such file.
let reader = null;
async function tabFile(bytes) {
  status("Loading the tab reader ...");
  try { reader ??= import("../vendor/alphatab/alphaTab.core.min.mjs?v=20270101k"); await reader; }
  catch { reader = null; throw new Error("The tab reader did not load. Check the connection and open the file again."); }
  return readTab(await reader, bytes);
}
// A solo as notes, from a MIDI file or a tab: the page plays the notes on a guitar and shows them. The phrases become the saved loops of a new session.
// `raw` is what readMidi or readTab gives. A tab brings its own bar lines, and its chords for the band.
async function openSolo(raw, bytes, about, state) {
  const read = { ...soloFrom(raw, state ? state.track : null), tab: !!raw.measures };
  const [made, found] = await Promise.all([createNotesPlayer(engine, read), read.tab ? chartOfTab(raw, read) : findChart(read, bytes, about.grid)]);
  const known = found ? found.bars.map((b) => b.t) : about.grid?.lines.map((t) => t + read.shift);
  const lines = known ? known.filter((t) => t >= 0 && t < read.dur) : read.bars;
  channels = made.channels; peaks = buildPeaks(channels); soloRaw = raw; soloBytes = bytes;
  adopt(made.player, about, state, { loops: read.phrases, track: read.track }, read.notes, found, lines);
}
let soloRaw = null, soloBytes = null;
// Another track of the same file: its own phrases and fingering. Speed and the rest stay.
async function setTrack(i) {
  pause(); status("Changing the track ...");
  const { loops, locks, a, b, ...rest } = S;
  try { await openSolo(soloRaw, soloBytes, meta, { ...rest, track: i, loops: soloFrom(soloRaw, i).phrases }); status(""); save(); }
  catch (e) { status(e.message, true); renderSolo(); }
}
// A solo from a file has a place for the YouTube link of the record. Then one switch changes between the guitar and the original, and each keeps its own loops and speed.
let linking = false;
function renderVersions() {
  const onYT = player?.kind === "yt"; if (onYT) linking = false;
  const pair = onYT ? !!meta.guitar : !!meta.original;
  $("versions").hidden = !(onYT ? meta.guitar : solo && meta.kind === "file");
  $("which").hidden = !pair; $("linkBox").hidden = !linking && (pair || embed); $("linkEdit").hidden = (!pair && !embed) || linking || onYT;
  $("linkEdit").textContent = pair ? "Change the link" : "Add the record";
  $("asGuitar").setAttribute("aria-pressed", !onYT); $("asRecord").setAttribute("aria-pressed", onYT);
  $("original").value = meta.original ? `https://youtu.be/${meta.original}` : "";
}
async function addOriginal() {
  const text = $("original").value.trim(), vid = C.youtubeId(text);
  if (text && !vid) return status("That is not a YouTube link.", true);
  meta.original = vid || undefined; linking = false; renderVersions(); save();
  status(vid ? "The link is kept with this solo. Press Original to hear the record." : "");
}
async function toOriginal() {
  if (player?.kind === "yt") return;
  const from = meta.id, vid = meta.original;
  await store.put(record());
  return openYT(vid, from);
}
async function toGuitar() {
  const s = meta.guitar && (await store.get(meta.guitar));
  if (!s) return status("The solo on the guitar is not kept any more. Open its file again.", true);
  return openSession(s);
}
async function openYT(text, guitar) {
  const vid = C.youtubeId(text);
  if (!vid) return status("That is not a YouTube link.", true);
  pause(); status("Loading the video ...");
  if (yt) { yt.destroy(); yt = null; if (player && player.kind === "yt") player = null; }
  $("video").hidden = false;
  let p;
  try { p = await createYouTube($("video"), vid); }
  catch (e) { $("video").hidden = true; if (!player && !embed) example(); return status(e.message, true); }
  yt = p; channels = null; peaks = null;
  const saved = await store.get(`yt:${vid}`);
  adopt(p, { id: `yt:${vid}`, kind: "yt", name: p.title || (saved && saved.name) || "YouTube video", ytId: vid, song: saved?.song, guitar: guitar ?? saved?.guitar }, saved && saved.state, {});
  status(saved && !embed ? "Your loops and settings are back." : ""); save(); setTimeout(recent, 600);
}
async function openSession(s) {
  if (s.kind === "yt") return openYT(s.ytId);
  const blob = await store.getFile(s.id);
  if (!blob) return status("The audio for this session is not kept. Open the file again and its loops come back.", true);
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
    { a: 2.4, b: 4.8 },
    line.map((midi, i) => ({ t: i * n, len: i === line.length - 1 ? 1.6 : n, midi, vel: 90 })), null, [0, 1, 2, 3].map((k) => k * 8 * n));
}

const collections = createCollections({ open: (file, grid) => openFile(file, undefined, grid), known: knownSolos, added: () => { if (needed) setTimeout(() => openNeeded(needed), 0); } });
// A solo that the song asks for: from a collection on this device, or the way to get one.
let needed = null;
async function openNeeded(want) {
  needed = null;
  if (await collections.openNamed(want.file)) return;
  needed = want;
  pause(); if (embed) empty(); $("need").hidden = false; $("needWho").textContent = want.who; $("needMidi").href = want.midi;
  if (!embed) $("need").scrollIntoView({ block: "nearest" });
}
$("needZip").onchange = (e) => { const f = e.target.files[0]; if (f) collections.add(f); e.target.value = ""; };
$("linkGo").onclick = addOriginal; $("original").onkeydown = (e) => { if (e.key === "Enter") addOriginal(); };
$("linkEdit").onclick = () => { linking = true; renderVersions(); $("original").select(); };
$("asRecord").onclick = toOriginal; $("asGuitar").onclick = toGuitar;

// ---------- inside a song ----------
const empty = () => document.body.classList.add("empty");
function shelf() { pause(); empty(); $("need").hidden = true; document.body.classList.add("shelf"); }
// The level of a part of the sound: off, or what it was.
const levelWas = {};
function togglePart(part) {
  const b = S.band, others = ["chords", "bass", "groove"].filter((k) => k !== part);
  if (part !== "solo" && !b.on) { b.on = true; for (const k of others) { levelWas[k] = b[k]; b[k] = 0; } b[part] ||= 0.6; }
  else if (b[part] > 0) { levelWas[part] = b[part]; b[part] = 0; }
  else b[part] = levelWas[part] || C.DEFAULTS.band[part];
  applyBand(); ui(); save();
}
// What the song calls. It calls straight from the click: a phone lets sound start only inside one.
if (embed) window.transcribe = {
  async open({ file, url, session, solo: want, collection }) {
    document.body.classList.remove("shelf"); $("need").hidden = true; status();
    if (collection) return shelf();
    pause(); empty();
    if (file) return openFile(file);
    if (url) return openYT(url);
    if (want) return openNeeded(want);
    const s = await store.get(session);
    return s && openSession(s);
  },
  /** Takes the recording off the page, so that it is not kept again. */
  close() { pause(); clearTimeout(saveTimer); meta = { id: "", kind: "", name: "" }; empty(); },
  toggle, pause, part: togglePart,
  key: (k, shift) => press(k, shift),
  faster: (dir) => player && setRate(C.stepRate(S.rate, dir, player.rates)),
  speed: setRate,
  pitch: (n) => { S.semis = Math.max(-12, Math.min(12, n)); applyPitch(); },
  /** Goes to a time. A loop around another place ends. */
  seek: (t) => { if (active() && (t < S.a - 0.01 || t >= S.b)) { S.on = false; applyLoop(); } seek(t); },
  /** Repeats a stretch, or nothing. */
  repeat: (k) => { if (!k) { S.on = false; return applyLoop(); } onId = null; named = { ...k, b: Math.min(k.b, dur()) }; setLoop({ a: k.a, b: Math.min(k.b, dur()), on: true }); if (now() < S.a || now() >= S.b) seek(S.a); showLoop(); },
  keyed: (yes) => document.body.classList.toggle("keyed", yes),
  state: () => ({
    id: meta.id, loaded: !!player && !document.body.classList.contains("empty"), kind: solo ? "notes" : player?.kind, pair: player?.kind === "yt" && !!meta.guitar,
    playing: wantPlay, t: now(), rate: S.rate, semis: S.semis, chart, loop: active() ? { a: S.a, b: S.b } : null,
    parts: solo && chart ? { solo: S.band.solo > 0, ...Object.fromEntries(["chords", "bass", "groove"].map((k) => [k, S.band.on && S.band[k] > 0])) } : null,
  }),
};

// ---------- wiring ----------
$("file").onchange = (e) => { if (e.target.files[0]) openFile(e.target.files[0]); e.target.value = ""; };
addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("drop"); });
addEventListener("dragleave", () => document.body.classList.remove("drop"));
addEventListener("drop", (e) => { e.preventDefault(); document.body.classList.remove("drop"); const f = e.dataTransfer.files[0]; if (f) openFile(f); });
$("ytLoad").onclick = () => openYT($("ytUrl").value);
$("ytUrl").onkeydown = (e) => { if (e.key === "Enter") openYT($("ytUrl").value); };
$("play").onclick = toggle; $("back").onclick = () => seek(now() - 2); $("fwd").onclick = () => seek(now() + 2);
$("loop").onclick = toggleLoop;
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
for (const p of PLAYED_ON) $("playedOn").append(new Option(p.name, p.id));
$("playedOn").onchange = (e) => { S.playedOn = e.target.value; save(); };
$("find").onclick = findNotes; $("findStop").onclick = () => { if (finding) finding.stop = true; };
all("[data-sound]").forEach((b) => (b.onclick = () => { S.sound = b.dataset.sound; renderDraft(); applySound(); save(); }));
$("addNote").onclick = addDraftNote; $("saveMidi").onclick = saveMidi;
$("dropDraft").onclick = () => { S.draft = null; S.sound = "record"; S.locks = {}; showDraft(); };
$("zoomIn").onclick = () => zoomMid(0.5); $("zoomOut").onclick = () => zoomMid(2);
$("zoomFit").onclick = () => (view = [0, dur() || 1]); $("zoomLoop").onclick = () => (view = C.clampView(C.loopView(loop(), dur()), dur()));
$("saveLoop").onclick = saveLoop; $("prevLoop").onclick = () => stepLoop(-1); $("nextLoop").onclick = () => stepLoop(1);
$("oldNotes").onclick = () => {
  const text = C.notesText(S.marks);
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([`${meta.name}\n\n${text}\n`], { type: "text/plain" })), download: `${(meta.name || "notes").replace(/\.[^.]+$/, "")} notes.txt` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

// Does what a key stands for. Answers whether it stands for something.
function press(key, shift) {
  const step = shift ? 0.2 : 2, k = key.length === 1 ? key.toLowerCase() : key;
  const fn = {
    " ": toggle, ArrowLeft: () => seek(now() - step), ArrowRight: () => seek(now() + step),
    "[": () => setPoint("a", now()), "]": () => setPoint("b", now()), l: () => $("loop").click(), r: () => seek(S.a),
    ",": () => phrase(-1), ".": () => phrase(1), "-": () => $("slower").click(), "=": () => $("faster").click(), "+": () => $("faster").click(),
    s: saveLoop, p: () => stepLoop(-1), n: () => stepLoop(1),
    z: () => $("zoomLoop").click(), a: () => $("zoomFit").click(), h: () => $("hint").click(),
  }[k] || (/^[1-9]$/.test(k) && S.loops[k - 1] && (() => openLoop(S.loops[k - 1])));
  if (!fn || !player || (embed && document.body.classList.contains("empty"))) return false;
  fn();
  return true;
}
addEventListener("keydown", (e) => {
  const tag = e.target.tagName;
  if (e.metaKey || e.ctrlKey || e.altKey || tag === "TEXTAREA" || tag === "SELECT" || (tag === "INPUT" && !/range|checkbox/.test(e.target.type))) return;
  if (!press(e.key, e.shiftKey)) return;
  e.preventDefault();
  if (tag === "BUTTON" || tag === "INPUT") e.target.blur();
});
addEventListener("pagehide", () => { if (meta.kind === "file" || meta.kind === "yt") store.put(record()); });

// ---------- start ----------
(async () => {
  ui(); requestAnimationFrame(tick);
  if (embed) status("Loading ...");
  // An iPhone on silent plays this page only when it says that it plays music.
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
  try { engine = await createEngine(); }
  catch { return status("This browser cannot run the audio engine (no AudioWorklet). A current Chrome, Firefox or Safari works.", true); }
  if (embed) return tell({ ready: true }); // the song says what to open
  const last = (await store.list())[0];
  recent();
  if (last && last.kind === "file" && last.hasFile) { const blob = await store.getFile(last.id); if (blob) return openFile(new File([blob], last.name, { type: blob.type }), last.id); }
  await example();
})();
