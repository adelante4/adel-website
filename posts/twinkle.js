// The moving parts of the post "twinkle": one tune that turns into jazz in four steps, and one picture for each step.
import { songs, used, share, solos } from "./twinkle-data.js";

const NS = "http://www.w3.org/2000/svg";
const RED = "#c22a12";
function svg(name, attrs = {}, parent = null, text = "") {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text) e.textContent = text;
  parent?.append(e);
  return e;
}
function html(name, className = "", text = "") {
  const e = document.createElement(name);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
}
const chartOf = (body, id) => body.querySelector(`${id} [data-el="chart"]`);

// --- The tune: "Twinkle, Twinkle, Little Star" (traditional), in eighths. A number is a note, 0 holds the note before it, null is a rest. ---

const TUNE = {
  few: [72, 0, 72, 0, 79, 0, 79, 0, 81, 0, 81, 0, 79, 0, 0, 0, 77, 0, 77, 0, 76, 0, 76, 0, 74, 0, 74, 0, 72, 0, 0, 0],
  many: [72, 71, 72, 76, 79, 78, 79, 83, 81, 80, 81, 84, 79, 80, 79, 75, 77, 76, 77, 74, 76, 79, 76, 73, 74, 75, 74, 73, 72, 71, 72, null],
};
// One chord every two beats: name, bass note, the notes above it.
const CHORDS = {
  plain: [
    ["C", 48, [55, 60, 64]], ["C", 48, [55, 60, 64]], ["F", 41, [57, 60, 65]], ["C", 48, [55, 60, 64]],
    ["F", 41, [57, 60, 65]], ["C", 48, [55, 60, 64]], ["G7", 43, [53, 59, 62]], ["C", 48, [55, 60, 64]],
  ],
  jazz: [
    ["Am9", 45, [55, 59, 64]], ["Em7", 40, [55, 59, 62]], ["F#ø", 42, [57, 60, 64]], ["Fm9", 41, [56, 60, 63]],
    ["Bb13", 46, [56, 62, 67]], ["A7b9", 45, [55, 58, 61]], ["Ab7", 44, [54, 60, 63]], ["C6", 48, [55, 57, 64]],
  ],
};
const BEATS = 16;
const BEAT = 60 / 132;

function events(line) {
  const out = [];
  line.forEach((midi, i) => {
    if (midi) out.push({ i, midi, end: i + 1 });
    else if (midi === 0) out.at(-1).end = i + 1;
  });
  return out;
}
// Where eighth i falls, in beats.
const place = (i, now) => Math.floor(i / 2) + (i % 2 ? now.share / 100 : 0) + now.late / 100;

const PLAIN = { chords: "plain", notes: "few", share: 50, late: 0, band: false };
const JAZZ = { chords: "jazz", notes: "many", share: share.records, late: 7, band: true };
// Each step keeps what the steps before it changed.
const STEPS = {
  "#tw-chords": [["Plain chords", PLAIN], ["Jazz chords", { ...PLAIN, chords: "jazz" }]],
  "#tw-notes": [["Few notes", { ...PLAIN, chords: "jazz" }], ["More notes", { ...PLAIN, chords: "jazz", notes: "many" }]],
  "#tw-swing": [["Straight", { ...JAZZ, share: 50, late: 0 }], ["Records", { ...JAZZ, late: 0 }], ["Textbook", { ...JAZZ, share: share.textbook, late: 0 }]],
  "#tw-late": [["On the beat", { ...JAZZ, late: 0 }], ["Records", JAZZ], ["Too late", { ...JAZZ, late: 25 }]],
  "#tw-all": [["Twinkle", PLAIN], ["Jazz", JAZZ]],
};

// --- Sound ---

let ctx = null;
let sounds = null;
let stopOther = null;
const audio = new URL("../assets/audio/", import.meta.url);
async function load() {
  const get = async (path) => ctx.decodeAudioData(await (await fetch(new URL(path, audio))).arrayBuffer());
  const inst = async (name) => {
    const man = await (await fetch(new URL(`inst/${name}/manifest.json`, audio))).json();
    return Promise.all(man.notes.map(async (n) => ({ midi: n.midi, buffer: await get(`inst/${name}/${n.file}`) })));
  };
  const [piano, bass, ride, foot] = await Promise.all([inst("upright"), inst("doublebass"), get("kits/bebop/ride-1-1.mp3"), get("kits/bebop/foot-1-1.mp3")]);
  return { piano, bass, ride, foot };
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

function player(root, options) {
  let now = options[0][1];
  const row = html("div", "tw-row");
  const button = html("button", "btn", "Play");
  button.type = "button";
  const group = html("div", "tw-switch");
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "Version");
  row.append(button, group);
  root.append(row);

  const W = 720;
  const X = (beat) => 4 + (beat * (W - 8)) / BEATS;
  const s = svg("svg", { viewBox: `0 0 ${W} 232`, role: "img", "aria-label": "The melody as a row of notes with the chords under it" }, root);
  const notes = svg("g", {}, s);
  const cells = CHORDS.plain.map((_, i) => {
    const g = svg("g", { class: "tw-chord" }, s);
    svg("rect", { x: X(i * 2) + 3, y: 164, width: X(2) - X(0) - 6, height: 60 }, g);
    return { g, t: svg("text", { x: X(i * 2 + 1), y: 202, "text-anchor": "middle" }, g) };
  });
  const head = svg("line", { class: "tw-head", x1: 0, x2: 0, y1: 0, y2: 232 }, s);
  const tune = new Set(TUNE.few.flatMap((m, i) => (m ? [i] : [])));
  function draw() {
    notes.replaceChildren(...events(TUNE[now.notes]).map(({ i, midi, end }) => {
      const x = X(place(i, now));
      // Red is a note that is not in the nursery rhyme.
      return svg("rect", { class: `tw-note${tune.has(i) && TUNE.few[i] === midi ? "" : " jazz"}`, x: x + 1.5, y: 134 - (midi - 71) * 10, width: X(place(end, now)) - x - 3, height: 15, rx: 7 });
    }));
    CHORDS[now.chords].forEach(([name], i) => {
      cells[i].t.textContent = name;
      cells[i].g.classList.toggle("home", name.startsWith("C"));
    });
  }

  let run = null;
  function stop() {
    if (!run) return;
    clearInterval(run.timer);
    cancelAnimationFrame(run.frame);
    run.out.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
    run = null;
    stopOther = null;
    head.style.opacity = 0;
    button.textContent = "Play";
  }
  function beat(out, b, when) {
    const chord = CHORDS[now.chords][Math.floor(b / 2)];
    const next = CHORDS[now.chords][(Math.floor(b / 2) + 1) % 8];
    if (b % 2 === 0) for (const t of chord[2]) note(out, sounds.piano, t, when, BEAT * (now.band ? 0.9 : 1.9), now.band ? 0.18 : 0.28);
    if (now.band) {
      // The bass walks: the root, then a half step above the next root.
      note(out, sounds.bass, b % 2 ? next[1] + 1 : chord[1], when, BEAT * 0.9, 0.7);
      hit(out, sounds.ride, when, b % 2 ? 0.45 : 0.36);
      if (b % 2) {
        hit(out, sounds.foot, when, 0.35);
        hit(out, sounds.ride, when + (BEAT * now.share) / 100, 0.25);
      }
    } else if (b % 2 === 0) note(out, sounds.piano, chord[1], when, BEAT * 1.9, 0.45);
    for (const { i, midi, end } of events(TUNE[now.notes])) {
      if (Math.floor(i / 2) !== b) continue;
      note(out, sounds.piano, midi, when + (place(i, now) - b) * BEAT, (place(end, now) - place(i, now)) * BEAT * 0.95, 0.8);
    }
  }
  function start() {
    stopOther?.();
    const out = ctx.createGain();
    out.gain.value = 0.65;
    out.connect(ctx.destination);
    const t0 = ctx.currentTime + 0.12;
    const me = { out, next: 0, timer: 0, frame: 0 };
    run = me;
    stopOther = stop;
    // One beat is planned at a time, so a switch is heard on the next beat. The tune loops until Stop.
    me.timer = setInterval(() => {
      while (t0 + me.next * BEAT < ctx.currentTime + 0.12) {
        beat(out, me.next % BEATS, t0 + me.next * BEAT);
        me.next++;
      }
    }, 30);
    const move = () => {
      const at = Math.max(0, (ctx.currentTime - t0) / BEAT) % BEATS;
      head.setAttribute("transform", `translate(${X(at)} 0)`);
      head.style.opacity = 1;
      me.frame = requestAnimationFrame(move);
    };
    move();
    button.textContent = "Stop";
  }
  async function play() {
    button.disabled = true;
    try {
      ctx ??= new AudioContext();
      await ctx.resume();
      sounds ??= await load();
      if (!run) start();
    } catch {
      button.textContent = "No sound";
    }
    button.disabled = false;
  }
  button.addEventListener("click", () => (run ? stop() : play()));
  const buttons = options.map(([name, set]) => {
    const b = html("button", "", name);
    b.type = "button";
    b.addEventListener("click", () => {
      pick(set);
      if (!run && !button.disabled) play();
    });
    return b;
  });
  function pick(set) {
    now = set;
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(options[i][1] === set)));
    draw();
  }
  group.append(...buttons);
  pick(now);
}

// --- Pictures ---

// Two pictures next to each other, each with a big number under it.
function two(holder, items) {
  const box = html("div", "tw-two");
  for (const { kind, picture, percent, name } of items) {
    const side = html("div", kind);
    const p = html("p");
    p.append(html("b", "", `${percent}%`), name);
    side.append(picture, p);
    box.append(side);
  }
  holder.append(box);
}

function record({ ring, kind }) {
  const s = svg("svg", { viewBox: "0 0 200 200", "aria-hidden": "true" });
  svg("circle", { cx: 100, cy: 100, r: 99, fill: "#0d0d0d" }, s);
  for (let r = 34; r < 98; r += 4) svg("circle", { cx: 100, cy: 100, r, fill: "none", stroke: "#2b2b2b", "stroke-width": 0.7 }, s);
  const p = (i) => {
    const a = (i / ring.length) * 2 * Math.PI - Math.PI / 2;
    return `${(100 + 66 * Math.cos(a)).toFixed(2)} ${(100 + 66 * Math.sin(a)).toFixed(2)}`;
  };
  let d = "";
  for (const m of ring.matchAll(/1+/g)) d += `M${p(m.index)}A66 66 0 ${m[0].length > ring.length / 2 ? 1 : 0} 1 ${p(m.index + m[0].length)}`;
  svg("path", { d, fill: "none", stroke: "#fff", "stroke-width": 46 }, s);
  svg("circle", { cx: 100, cy: 100, r: 27, fill: kind === "jazz" ? "#ff3b1f" : "#a9a9a4" }, s);
  svg("circle", { cx: 100, cy: 100, r: 2.5, fill: "#0d0d0d" }, s);
  return s;
}

function keys(lit, colour) {
  const s = svg("svg", { viewBox: "0 0 213 130", "aria-hidden": "true" });
  [0, 2, 4, 5, 7, 9, 11].forEach((k, i) => svg("rect", { x: 1.5 + i * 30, y: 1.5, width: 30, height: 127, fill: lit.includes(k) ? colour : "#fff", stroke: "#111", "stroke-width": 1.5 }, s));
  [[1, 1], [3, 2], [6, 4], [8, 5], [10, 6]].forEach(([k, i]) => svg("rect", { x: i * 30 - 8, y: 1.5, width: 19, height: 78, fill: lit.includes(k) ? colour : "#111", stroke: "#111", "stroke-width": 1.5 }, s));
  return s;
}

function beats(holder) {
  for (const [name, v] of [["Straight", share.straight], ["Real solos", share.records], ["Textbook", share.textbook]]) {
    const row = html("div", `tw-beat${v === share.records ? " jazz" : ""}`);
    const bar = html("div");
    for (const part of [v, 100 - v]) {
      const i = html("i", "", `${part}%`);
      i.style.flex = `${part} 1 0`;
      bar.append(i);
    }
    row.append(html("span", "", name), bar);
    holder.append(row);
  }
}

// Every solo as a dot, left or right of the beat.
function dots(root) {
  const holder = root.querySelector('[data-el="chart"]');
  const read = root.querySelector('[data-el="read"]');
  const late = Math.round((100 * solos.filter(([, , v]) => v > 0).length) / solos.length);
  let width = 0;
  function build() {
    width = holder.clientWidth;
    const W = Math.max(240, Math.round(width));
    const small = W < 480;
    const r = small ? 3 : 5;
    const H = small ? 270 : 280;
    const X = (v) => 8 + ((v + 8) / 28) * (W - 16);
    const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${late}% of the solos are behind the beat, ${100 - late}% are ahead of it` });
    const big = small ? 28 : 40;
    svg("text", { x: X(0) + 14, y: big, "font-size": big, "font-weight": 700, fill: RED }, s, `${late}%`);
    svg("text", { x: X(0) + 14, y: big + 20, "font-size": 13, fill: RED }, s, "late");
    svg("text", { x: X(0) - 14, y: big, "font-size": small ? 18 : 24, "font-weight": 700, "text-anchor": "end", fill: "#6b6b66" }, s, `${100 - late}%`);
    svg("text", { x: X(0) - 14, y: big + 20, "font-size": 13, "text-anchor": "end", fill: "#6b6b66" }, s, "early");
    const base = H - 34;
    svg("line", { x1: 0, x2: W, y1: base, y2: base, stroke: "#111", "stroke-width": 1.5 }, s);
    for (const v of small ? [10] : [5, 10, 15]) svg("text", { x: X(v), y: H - 10, "font-size": 12, "text-anchor": "middle" }, s, v === 10 ? "10% of a beat" : `${v}%`);
    svg("text", { x: X(0), y: H - 10, "font-size": 12, "font-weight": 700, "text-anchor": "middle" }, s, "the beat");
    const step = 2 * r + 0.8;
    const stacks = new Map();
    const all = solos.map(([, , v]) => {
      const bin = Math.floor((X(v) - X(0)) / step);
      const n = stacks.get(bin) ?? 0;
      stacks.set(bin, n + 1);
      const at = [X(0) + (bin + 0.5) * step, base - r - 2 - n * step];
      return { at, node: svg("circle", { class: `tw-dot${v > 0 ? "" : " early"}`, cx: at[0], cy: at[1], r }, s) };
    });
    svg("line", { x1: X(0), x2: X(0), y1: 0, y2: base + 6, stroke: "#111", "stroke-width": 2 }, s);
    let on = null;
    const pick = (e) => {
      const box = s.getBoundingClientRect();
      const x = ((e.clientX - box.left) * W) / box.width;
      const y = ((e.clientY - box.top) * W) / box.width;
      const far = (d) => Math.hypot(d.at[0] - x, d.at[1] - y);
      const best = all.reduce((a, b) => (far(b) < far(a) ? b : a));
      if (far(best) > 18) return;
      on?.classList.remove("on");
      on = best.node;
      on.classList.add("on");
      const [name, title, v] = solos[all.indexOf(best)];
      read.textContent = `${name}, ${title}: ${Math.abs(v)}% of a beat ${v > 0 ? "late" : "early"}`;
    };
    s.addEventListener("pointermove", pick);
    s.addEventListener("pointerdown", pick);
    holder.replaceChildren(s);
  }
  build();
  new ResizeObserver(() => { if (Math.abs(holder.clientWidth - width) > 2) build(); }).observe(holder);
}

export function mount(body) {
  for (const [id, options] of Object.entries(STEPS)) player(body.querySelector(id), options);
  two(chartOf(body, "#tw-home"), songs.map((song) => ({
    kind: song.kind,
    picture: record(song),
    percent: Math.round((100 * song.ring.replaceAll("0", "").length) / song.ring.length),
    name: song.title,
  })));
  two(chartOf(body, "#tw-keys"), [
    { kind: "rock", picture: keys([0, 2, 4, 7, 9], "#a9a9a4"), percent: used.rock, name: "Rock singers" },
    { kind: "jazz", picture: keys([0, 3, 4, 5, 7, 9, 10, 11], "#ff3b1f"), percent: used.jazz, name: "Jazz solos" },
  ]);
  beats(chartOf(body, "#tw-beat"));
  dots(body.querySelector("#tw-dots"));
}
