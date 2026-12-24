// The moving parts of the post "twinkle": one tune that turns into jazz in four steps, then into six styles, and the pictures.
import { songs, used, share, solos, drift, styles } from "./twinkle-data.js";
import { LINES, makeStyle, place } from "./twinkle-styles.js";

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

// --- The four steps. Each one keeps what the steps before it changed. ---

const PLAIN = { style: "plain", share: 50, late: 0, ride: 50 };
const CHORDS = { ...PLAIN, style: "chords" };
const NOTES = { ...PLAIN, style: "notes" };
const JAZZ = { style: "band", share: share.records, late: 7, ride: 62 };
const timing = (id) => {
  const { share: first, late, ride } = styles.find((st) => st.id === id);
  return { style: "band", share: first, late, ride };
};
const STEPS = {
  "#tw-hero": [["Twinkle", PLAIN], ["Jazz", JAZZ]],
  "#tw-chords": [["Plain chords", PLAIN], ["Jazz chords", CHORDS]],
  "#tw-notes": [["Few notes", CHORDS], ["More notes", NOTES]],
  "#tw-swing": [["Straight", { ...JAZZ, share: 50, late: 0, ride: 50 }], ["Records", { ...JAZZ, late: 0 }], ["Textbook", { ...JAZZ, share: share.textbook, late: 0, ride: 67 }]],
  "#tw-late": [["On the beat", { ...JAZZ, late: 0 }], ["Records", JAZZ], ["Too late", { ...JAZZ, late: 25 }]],
  "#tw-timing": [["Swing timing", timing("swing")], ["Hard bop timing", timing("hardbop")]],
};

// --- Sound ---

let ctx = null;
let stopOther = null;
const audio = new URL("../assets/audio/", import.meta.url);
const files = new Map();
const once = (key, make) => {
  if (!files.has(key)) files.set(key, make());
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

function player(root, options, onPick = null) {
  let now = null;
  let tune = null;
  const row = html("div", "tw-row");
  const button = html("button", "btn", "Play");
  button.type = "button";
  const group = html("div", "tw-switch");
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "Version");
  row.append(button, group);
  root.append(row);

  const W = 720;
  const X = (beat) => 4 + (beat * (W - 8)) / tune.beats;
  const s = svg("svg", { viewBox: `0 0 ${W} 232`, role: "img", "aria-label": "The melody as a row of notes with the chords under it" }, root);
  const notes = svg("g", {}, s);
  const cells = svg("g", {}, s);
  const head = svg("line", { class: "tw-head", x1: 0, x2: 0, y1: 0, y2: 232 }, s);
  function draw() {
    const lead = tune.events.filter((e) => e.lead);
    const high = Math.max(84, ...lead.map((e) => e.midi));
    const low = Math.min(71, ...lead.map((e) => e.midi));
    const step = 130 / (high - low);
    notes.replaceChildren(...lead.map((e) => {
      const x = X(place(e.at, now.share) + now.late / 100);
      const end = X(Math.min(tune.beats, place(e.at + e.len, now.share) + now.late / 100));
      // Red is a note that is not in the nursery rhyme.
      return svg("rect", { class: `tw-note${LINES.plain[e.at] === e.midi ? "" : " jazz"}`, x: x + 1.5, y: 4 + (high - e.midi) * step, width: Math.max(4, end - x - 3), height: 15, rx: 7 });
    }));
    let at = 0;
    cells.replaceChildren(...tune.chords.map(([name, beats, home]) => {
      const g = svg("g", { class: `tw-chord${home ? " home" : ""}` });
      svg("rect", { x: X(at) + 3, y: 164, width: X(beats) - X(0) - 6, height: 60 }, g);
      svg("text", { x: X(at + beats / 2), y: 202, "text-anchor": "middle" }, g, name);
      at += beats;
      return g;
    }));
  }

  let run = null;
  let turn = 0;
  function stop() {
    turn++;
    if (!run) return;
    clearInterval(run.timer);
    cancelAnimationFrame(run.frame);
    run.out.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
    run = null;
    stopOther = null;
    head.style.opacity = 0;
    button.textContent = "Play";
  }
  function beat(out, sounds, b, when) {
    const length = 60 / tune.bpm;
    for (const e of tune.events) {
      if (Math.floor(e.at / 2) !== b) continue;
      const split = e.lead ? now.share : now.ride;
      const at = place(e.at, split);
      const t = when + (at - b + (e.lead ? now.late / 100 : 0)) * length;
      if (e.midi) note(out, sounds[e.sound], e.midi, t, (place(e.at + e.len, split) - at) * length * 0.95, e.gain);
      else hit(out, sounds[e.sound], t, e.gain);
    }
  }
  function start(sounds) {
    stopOther?.();
    const out = ctx.createGain();
    out.gain.value = 0.65;
    out.connect(ctx.destination);
    const me = { out, sounds, next: 0, at: ctx.currentTime + 0.12, marks: [], timer: 0, frame: 0 };
    run = me;
    stopOther = stop;
    // One beat is planned at a time, so a switch between two versions of a step is heard on the next beat. The tune loops until Stop.
    me.timer = setInterval(() => {
      while (me.at < ctx.currentTime + 0.12) {
        const b = me.next % tune.beats;
        beat(out, me.sounds, b, me.at);
        me.marks.push([me.at, b]);
        me.at += 60 / tune.bpm;
        me.next++;
      }
    }, 30);
    const move = () => {
      while (me.marks.length > 1 && me.marks[1][0] <= ctx.currentTime) me.marks.shift();
      if (me.marks.length) {
        const [t, b] = me.marks[0];
        head.setAttribute("transform", `translate(${X(b + Math.min(1, Math.max(0, ((ctx.currentTime - t) * tune.bpm) / 60)))} 0)`);
        head.style.opacity = 1;
      }
      me.frame = requestAnimationFrame(move);
    };
    move();
    button.textContent = "Stop";
  }
  async function play() {
    const mine = ++turn;
    button.textContent = "Stop";
    try {
      ctx ??= new AudioContext();
      await ctx.resume();
      const sounds = await load([...new Set(tune.events.map((e) => e.sound))]);
      if (mine === turn) start(sounds);
    } catch {
      if (mine === turn) button.textContent = "No sound";
    }
  }
  button.addEventListener("click", () => (button.textContent === "Stop" ? (stop(), (button.textContent = "Play")) : play()));
  const buttons = options.map(([name, set]) => {
    const b = html("button", "", name);
    b.type = "button";
    b.addEventListener("click", () => {
      const before = tune;
      pick(set);
      // Another band starts from the top. The same band goes on.
      if (run && before !== tune) stop();
      if (!run) play();
    });
    return b;
  });
  const made = new Map();
  function pick(set) {
    now = set;
    if (!made.has(set.style)) made.set(set.style, makeStyle(set.style));
    tune = made.get(set.style);
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(options[i][1] === set)));
    draw();
    onPick?.(set);
  }
  group.append(...buttons);
  pick(options[0][1]);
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
  for (const [name, v] of [["Straight", share.straight], ["Real solos", share.records], ["Textbook", share.textbook]]) holder.append(split(name, [[v], [100 - v]], v === share.records));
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

// --- Styles ---

// One row: a name and a bar cut into parts, each with its percentage.
function split(name, parts, hot) {
  const row = html("div", `tw-beat${hot ? " jazz" : ""}`);
  const bar = html("div");
  for (const [v, label] of parts) {
    // A part with the same name as the first one gets its colour.
    const i = html("i", label && label === parts[0][1] ? "same" : "", `${v}%`);
    if (label) i.append(html("small", "", label));
    i.style.flex = `${v} 1 0`;
    bar.append(i);
  }
  row.append(html("span", "", name), bar);
  return row;
}
// One row: a name and a bar with its percentage next to it.
function meter(name, v, max, hot) {
  const row = html("div", `tw-meter${hot ? " jazz" : ""}`);
  const track = html("div");
  const bar = html("i");
  bar.style.width = `${(v / max) * 80}%`;
  track.append(bar, html("b", "", `${v}%`));
  row.append(html("span", "", name), track);
  return row;
}

function stylePicker(body) {
  const card = body.querySelector("#tw-card");
  const show = ({ id }) => {
    const st = styles.find((x) => x.id === id);
    const top = html("p", "tw-when", st.when);
    const define = html("p", "tw-define", st.define);
    const listen = html("p", "tw-listen", "Listen to: ");
    const link = html("a", "", `${st.who}, ${st.record}`);
    link.href = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${st.who} ${st.record}`)}`;
    listen.append(link);
    const text = html("p", "", st.text);
    const chart = html("div");
    if (st.parts) for (const [name, parts, hot] of st.parts) chart.append(split(name, parts, hot));
    if (st.bars) for (const [name, v, hot] of st.bars) chart.append(meter(name, v, st.max, hot));
    card.replaceChildren(top, define, text, chart);
    card.append(html("p", "tw-what", st.what), listen);
  };
  player(body.querySelector("#tw-styles"), styles.map((st) => [st.name, { style: st.id, id: st.id, share: st.share, late: st.late, ride: st.ride }]), show);
}

// Four styles on one map: how late, and how long the first note is.
function map(root) {
  const holder = root.querySelector('[data-el="chart"]');
  let width = 0;
  function build() {
    width = holder.clientWidth;
    const W = Math.max(240, Math.round(width));
    const small = W < 480;
    const H = small ? 300 : 380;
    const left = 12;
    const X = (late) => left + 8 + ((late - 3) / (small ? 10.5 : 9)) * (W - left - 20);
    const Y = (v) => 46 + ((58.6 - v) / 6) * (H - 90);
    const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": drift.map(([n, f, l]) => `${n}: first note ${f}%, ${l}% late`).join(". ") });
    svg("path", { d: `M${left} 30V${H - 34}H${W}`, fill: "none", stroke: "#111", "stroke-width": 1.5 }, s);
    svg("text", { x: 0, y: 16, "font-size": 12 }, s, "\u2191 more swing");
    svg("text", { x: W, y: H - 12, "font-size": 12, "text-anchor": "end" }, s, "later \u2192");
    svg("path", { d: `M${drift.map(([, f, l]) => `${X(l)} ${Y(f)}`).join("L")}`, fill: "none", stroke: "#111", "stroke-width": 1.5, "stroke-dasharray": "3 5" }, s);
    for (const [name, first, late] of drift) {
      const hot = name === "Hard bop" || name === "Swing";
      svg("circle", { cx: X(late), cy: Y(first), r: hot ? 11 : 7, fill: hot ? "#ff3b1f" : "#8a8a86" }, s);
      svg("text", { x: X(late) + 14, y: Y(first) - (small ? 21 : 24), "font-size": small ? 13 : 16, "font-weight": 700 }, s, name);
      svg("text", { x: X(late) + 14, y: Y(first) - 7, "font-size": small ? 11 : 13 }, s, `${Math.round(first)}%, ${Math.round(late)}% late`);
    }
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
  stylePicker(body);
  map(body.querySelector("#tw-map"));
}
