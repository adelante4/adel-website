// The player of the post "twinkle": sound, and the notes and chords as a moving picture.
import { place } from "./twinkle-tune.js";

const NS = "http://www.w3.org/2000/svg";
export function svg(name, attrs = {}, parent = null, text = "") {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text) e.textContent = text;
  parent?.append(e);
  return e;
}
export function html(name, className = "", text = "") {
  const e = document.createElement(name);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
}
export function button(text, onClick, className = "") {
  const b = html("button", className, text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}
/** Draws again when the width changes. */
export function onWidth(node, draw) {
  let width = 0;
  const again = () => {
    if (Math.abs(node.clientWidth - width) < 2) return;
    width = node.clientWidth;
    draw(width);
  };
  again();
  new ResizeObserver(again).observe(node);
}

// --- Sound ---

let ctx = null;
let stopOther = null;
const audio = new URL("../assets/audio/", import.meta.url);
const files = new Map();
const once = (key, make) => {
  if (!files.has(key)) files.set(key, make().catch((err) => { files.delete(key); throw err; }));
  return files.get(key);
};
const get = (path) => once(path, async () => ctx.decodeAudioData(await (await fetch(new URL(path, audio))).arrayBuffer()));
// Loads what a tune needs: a list of notes for an instrument, one buffer for a drum.
async function load(names) {
  const list = await Promise.all(names.map(async (name) => {
    if (name.includes("/")) return [name, await get(`kits/${name}`)];
    const man = await once(name, async () => (await fetch(new URL(`inst/${name}/manifest.json`, audio))).json());
    return [name, await Promise.all(man.notes.map(async (n) => ({ midi: n.midi, buffer: await get(`inst/${name}/${n.file}`) })))];
  }));
  return Object.fromEntries(list);
}
function hit(out, buffer, when, gain, rate = 1, seconds = null) {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, when);
  src.connect(g).connect(out);
  src.start(when);
  if (seconds) {
    g.gain.setValueAtTime(gain, when + seconds);
    g.gain.exponentialRampToValueAtTime(0.0001, when + seconds + 0.15);
    src.stop(when + seconds + 0.2);
  }
}
function note(out, set, midi, when, seconds, gain) {
  const best = set.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
  hit(out, best.buffer, when, gain, 2 ** ((midi - best.midi) / 12), seconds);
}

// An electric guitar: the sound goes through a small amp that is turned up too much.
function amp(out) {
  const drive = ctx.createWaveShaper();
  drive.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(((i - 512) / 512) * 12));
  drive.oversample = "4x";
  const box = ctx.createBiquadFilter();
  box.type = "lowpass";
  box.frequency.value = 3200;
  const level = ctx.createGain();
  level.gain.value = 0.2;
  drive.connect(box).connect(level).connect(out);
  return drive;
}

// --- The player ---

const SLOW = 0.6;
// A note of a triplet or of double time is even. Eighths swing.
const inBeats = (e, at, split) => (e.raw ? at / 2 : place(at, split));

/**
 * One player. `show(options, index)` gives it versions: [name, settings], where settings has make() for the tune,
 * share (first eighth, % of the beat), late (% of a beat) and ride (first eighth of the band).
 * hide: a button that hides the notes, so a line is learned by ear. show(..., { hidden: true }) starts with them hidden.
 * rowBars: how many bars fit in one row, [phone, computer]. pageBars: how many bars show at once.
 */
export function player(root, { rowBars = [4, 4], pageBars = 0, names = false, slow = false, hide = false, onPick = null, onBar = null } = {}) {
  let options = [];
  let buttons = [];
  let now = null;
  let tune = null;
  let page = 0;
  let speed = 1;
  let rows = null;

  const row = html("div", "tw-row");
  const play = button("Play", () => (play.textContent === "Stop" ? stop() : start()), "btn");
  const group = html("div", "tw-switch");
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "Version");
  row.append(play, group);
  if (slow) {
    const b = button("Slow", () => {
      speed = speed === 1 ? SLOW : 1;
      b.setAttribute("aria-pressed", String(speed !== 1));
    }, "tw-slow");
    b.setAttribute("aria-pressed", "false");
    row.append(b);
  }
  // Hidden for this list only, or for every list when the person asked for it.
  let hidden = false;
  let always = false;
  let forced = false;
  const hider = button("Hide notes", () => {
    hidden = !hidden;
    if (!forced) always = hidden;
    markHidden();
    draw();
  }, "tw-slow");
  const markHidden = () => {
    hider.textContent = hidden ? "Show notes" : "Hide notes";
  };
  if (hide) row.append(hider);
  const holder = html("div", "tw-score");
  root.append(row, holder);

  const pages = () => (pageBars ? Math.ceil(tune.beats / 4 / pageBars) : 1);
  function draw() {
    const W = Math.max(240, holder.clientWidth);
    const per = Math.min(rowBars[W < 520 ? 0 : 1], tune.beats / 4);
    const first = page * pageBars;
    const count = Math.min(pageBars || tune.beats / 4, tune.beats / 4 - first);
    const lead = tune.events.filter((e) => e.lead || e.second);
    // Chords need more room between two notes than a line does.
    const stacked = lead.some((e, i) => lead[i + 1]?.at === e.at && e.lead);
    const high = Math.max(...lead.map((e) => e.midi), stacked ? 0 : 81);
    const low = Math.min(...lead.map((e) => e.midi), stacked ? high - 18 : 71);
    const pill = stacked ? 15 : names ? 17 : 13;
    const tall = stacked ? Math.min(230, (high - low) * 8) : Math.max(names ? 74 : 56, Math.min(W < 520 ? 92 : 120, (high - low) * 6));
    const H = tall + pill + 46;
    const wide = (W - 2) / (per * 4);
    const X = (beat) => 1 + beat * wide;
    const Y = (midi) => 2 + ((high - midi) * tall) / (high - low);
    // Two notes of a chord that are a half step apart would cover each other, so the upper one moves up until both can be read.
    const top = new Map();
    lead.forEach((e, i) => {
      const under = stacked && lead[i - 1]?.at === e.at ? top.get(lead[i - 1]) : Infinity;
      top.set(e, Math.min(Y(e.midi), under - pill - 1));
    });
    rows = [];
    holder.replaceChildren();
    for (let from = first; from < first + count; from += per) {
      const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, height: H, role: "img", "aria-label": `Bars ${from + 1} to ${Math.min(from + per, first + count)}: ${hidden ? "the chords. The notes are hidden" : "the melody as a row of notes with the chords under it"}` }, holder);
      const start = from * 4;
      const end = start + per * 4;
      for (const e of hidden ? [] : lead) {
        const a = inBeats(e, e.at, now.share) + (e.lead ? now.late / 100 : 0);
        const b = Math.min(tune.beats, inBeats(e, e.at + e.len, now.share) + (e.lead ? now.late / 100 : 0));
        if (b <= start + 0.2 || a >= end - 0.05) continue;
        const x = X(Math.max(a, start) - start);
        const w = Math.max(3, X(Math.min(b, end) - start) - x - 2);
        const g = svg("g", { class: `tw-note ${e.kind ?? "trick"}${e.tune ? " both" : ""}` }, s);
        svg("rect", { x: x + 1, y: top.get(e), width: w, height: pill, rx: Math.min(pill, w) / 2 }, g);
        const size = W < 520 ? 10 : 11;
        if (names && e.name && a >= start && w >= e.name.length * size * 0.6 + 1) svg("text", { x: x + 1 + Math.min(w, 24) / 2, y: top.get(e) + pill / 2 + size * 0.35, "font-size": size, "text-anchor": "middle" }, g, e.name);
      }
      let at = 0;
      for (const [name, beats, home, hot] of tune.chords) {
        const a = Math.max(at, start);
        const b = Math.min(at + beats, end);
        at += beats;
        if (b <= a) continue;
        const g = svg("g", { class: `tw-chord${home ? " home" : ""}${hot ? " hot" : ""}` }, s);
        const w = X(b) - X(a) - 3;
        svg("rect", { x: X(a - start) + 1.5, y: H - 32, width: w, height: 30 }, g);
        svg("text", { x: X(a - start) + 1.5 + w / 2, y: H - 12.5, "text-anchor": "middle", "font-size": Math.min(15, (w - 4) / (name.length * 0.61)) }, g, name);
      }
      const head = svg("line", { class: "tw-head", x1: 0, x2: 0, y1: 0, y2: H }, s);
      rows.push({ start, end, head, X });
    }
  }
  const putHead = (b) => {
    for (const r of rows) {
      const on = b >= r.start && b < r.end;
      r.head.style.opacity = on ? 1 : 0;
      if (on) r.head.setAttribute("transform", `translate(${r.X(b - r.start)} 0)`);
    }
  };

  let run = null;
  let turn = 0;
  function stop() {
    turn++;
    play.textContent = "Play";
    if (!run) return;
    clearInterval(run.timer);
    cancelAnimationFrame(run.frame);
    run.out.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
    run = null;
    stopOther = null;
    putHead(-1);
  }
  function beat(out, sounds, b, when, length) {
    for (const e of tune.events) {
      if (Math.floor(e.at / 2 + 1e-6) !== b) continue;
      const split = e.lead ? now.share : now.ride;
      const at = inBeats(e, e.at, split);
      const t = when + (at - b + (e.lead ? now.late / 100 : 0)) * length;
      if (e.midi) note(e.drive ? run.amp : out, sounds[e.sound], e.midi, t, (inBeats(e, e.at + e.len, split) - at) * length * 0.95, e.gain);
      else hit(out, sounds[e.sound], t, e.gain);
    }
  }
  function go(sounds, from) {
    stopOther?.();
    const out = ctx.createGain();
    out.gain.value = 0.65;
    out.connect(ctx.destination);
    const me = { out, amp: tune.events.some((e) => e.drive) ? amp(out) : null, next: from, at: ctx.currentTime + 0.12, marks: [], timer: 0, frame: 0, bar: -1 };
    run = me;
    stopOther = stop;
    // One beat is planned at a time, so a change of timing or speed is heard on the next beat. The tune loops until Stop.
    me.timer = setInterval(() => {
      while (me.at < ctx.currentTime + 0.12) {
        const b = me.next % tune.beats;
        const length = 60 / (tune.bpm * speed);
        beat(out, sounds, b, me.at, length);
        me.marks.push([me.at, b, length]);
        me.at += length;
        me.next++;
      }
    }, 30);
    const move = () => {
      while (me.marks.length > 1 && me.marks[1][0] <= ctx.currentTime) me.marks.shift();
      if (me.marks.length) {
        const [t, b, length] = me.marks[0];
        const bar = Math.floor(b / 4);
        if (pageBars && Math.floor(bar / pageBars) !== page) { page = Math.floor(bar / pageBars); draw(); }
        if (bar !== me.bar) { me.bar = bar; onBar?.(bar, page); }
        putHead(b + Math.min(0.999, Math.max(0, (ctx.currentTime - t) / length)));
      }
      me.frame = requestAnimationFrame(move);
    };
    move();
    play.textContent = "Stop";
  }
  async function start(from = page * pageBars * 4) {
    const mine = ++turn;
    play.textContent = "Stop";
    try {
      // An iPhone on silent plays the band only when the page says that it plays music.
      try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
      ctx ??= new AudioContext();
      await ctx.resume();
      const sounds = await load([...new Set(tune.events.map((e) => e.sound))]);
      if (mine === turn) go(sounds, from);
    } catch {
      if (mine === turn) play.textContent = "No sound";
    }
  }
  const made = new Map();
  function pick(i) {
    now = options[i][1];
    if (!made.has(now.make)) made.set(now.make, now.make());
    tune = made.get(now.make);
    if (page >= pages()) page = 0;
    buttons.forEach((b, k) => b.setAttribute("aria-pressed", String(k === i)));
    draw();
    onPick?.(now, page);
  }
  /** New versions. While it plays, it goes on with the new one from the top. */
  function show(list, index = 0, { hidden: byEar = false } = {}) {
    forced = byEar;
    hidden = byEar || always;
    markHidden();
    // "Stop" is on the button while the sounds still load, too.
    const playing = play.textContent === "Stop";
    if (playing) stop();
    options = list;
    page = 0;
    buttons = options.map(([name], i) => button(name, () => {
      const before = tune;
      pick(i);
      // Another band starts from the top. The same band goes on.
      if (run && before !== tune) stop();
      if (!run) start();
    }));
    group.replaceChildren(...buttons);
    pick(index);
    if (playing) start();
  }
  function goTo(p) {
    const playing = play.textContent === "Stop";
    stop();
    page = p;
    draw();
    onBar?.(p * pageBars, p);
    if (playing) start();
  }
  onWidth(holder, () => { if (tune) draw(); });
  return { show, goTo, stop };
}
