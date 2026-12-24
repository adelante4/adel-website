// The moving parts of the post "home-chord": a tune with two sets of chords, a guessing game and a dot plot.
import { top, rest, pairs, bands } from "./home-chord-data.js";

const NS = "http://www.w3.org/2000/svg";
const RED = "#ff3b1f";
function svg(name, attrs = {}, parent = null, text = "") {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text) e.textContent = text;
  parent?.append(e);
  return e;
}
const part = (root, name) => root.querySelector(`[data-el="${name}"]`);
function onSwitch(root, pick) {
  const buttons = [...root.querySelectorAll("[data-set]")];
  const set = (id) => {
    for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.set === id));
    pick(id);
  };
  for (const b of buttons) b.addEventListener("click", () => set(b.dataset.set));
  return set;
}

// --- One tune, two sets of chords. The tune is "Twinkle, Twinkle, Little Star" (traditional). ---

const MELODY = [[72, 1], [72, 1], [79, 1], [79, 1], [81, 1], [81, 1], [79, 2], [77, 1], [77, 1], [76, 1], [76, 1], [74, 1], [74, 1], [72, 2]];
// One chord every two beats: name, bass note, the notes above it.
const CHORDS = {
  plain: [
    ["C", 48, [55, 60, 64]], ["C", 48, [55, 60, 64]], ["F", 41, [57, 60, 65]], ["C", 48, [55, 60, 64]],
    ["F", 41, [57, 60, 65]], ["C", 48, [55, 60, 64]], ["G7", 43, [53, 59, 62]], ["C", 48, [55, 60, 64]],
  ],
  restless: [
    ["Am9", 45, [55, 59, 64]], ["Em7", 40, [55, 59, 62]], ["F#ø", 42, [57, 60, 64]], ["Fm9", 41, [56, 60, 63]],
    ["Bb13", 46, [56, 62, 67]], ["A7b9", 45, [55, 58, 61]], ["Ab7", 44, [54, 60, 63]], ["C6", 48, [55, 57, 64]],
  ],
};
const isHome = (midi) => [0, 4, 7].includes(midi % 12);
const BEAT = 60 / 96;
const BEATS = 16;

function player(root) {
  const W = 720;
  const X = (beat) => 4 + (beat * (W - 8)) / BEATS;
  const s = svg("svg", { viewBox: `0 0 ${W} 250`, role: "img", "aria-label": "The melody as a row of notes with the chords under it" }, part(root, "roll"));
  let at = 0;
  for (const [midi, len] of MELODY) {
    svg("rect", { class: `hc-note${isHome(midi) ? " home" : ""}`, x: X(at) + 3, y: 118 - (midi - 72) * 11, width: X(at + len) - X(at) - 6, height: 18, rx: 9 }, s);
    at += len;
  }
  const cells = CHORDS.plain.map((_, i) => {
    const g = svg("g", { class: "hc-chord" }, s);
    svg("rect", { x: X(i * 2) + 3, y: 168, width: X(2) - X(0) - 6, height: 64 }, g);
    const t = svg("text", { x: X(i * 2 + 1), y: 207, "text-anchor": "middle", "font-size": 19, "font-weight": 700 }, g);
    return { g, t };
  });
  const head = svg("line", { class: "hc-head", x1: 0, x2: 0, y1: 0, y2: 240 }, s);

  let set = "plain";
  const show = onSwitch(root, (id) => {
    set = id;
    CHORDS[id].forEach(([name], i) => {
      cells[i].t.textContent = name;
      cells[i].g.classList.toggle("home", name.startsWith("C"));
    });
  });
  show("plain");

  const button = root.querySelector('[data-act="play"]');
  let ctx = null;
  let piano = null;
  let run = null;

  async function load() {
    const dir = new URL("../assets/audio/inst/upright/", import.meta.url);
    const man = await (await fetch(new URL("manifest.json", dir))).json();
    return Promise.all(man.notes.map(async (n) => ({
      midi: n.midi,
      buffer: await ctx.decodeAudioData(await (await fetch(new URL(n.file, dir))).arrayBuffer()),
    })));
  }
  function note(out, midi, when, seconds, gain) {
    const best = piano.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
    const src = ctx.createBufferSource();
    src.buffer = best.buffer;
    src.playbackRate.value = 2 ** ((midi - best.midi) / 12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, when);
    g.gain.setValueAtTime(gain, when + seconds);
    g.gain.exponentialRampToValueAtTime(0.0001, when + seconds + 0.35);
    src.connect(g).connect(out);
    src.start(when);
    src.stop(when + seconds + 0.4);
  }
  function stop() {
    if (!run) return;
    clearInterval(run.timer);
    cancelAnimationFrame(run.frame);
    run.out.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
    run = null;
    head.style.opacity = 0;
    button.textContent = "Play";
  }
  function start() {
    const out = ctx.createGain();
    out.gain.value = 0.6;
    out.connect(ctx.destination);
    const t0 = ctx.currentTime + 0.12;
    const me = { out, next: 0, timer: 0, frame: 0 };
    run = me;
    const starts = new Map();
    let b = 0;
    for (const [midi, len] of MELODY) {
      starts.set(b, [midi, len]);
      b += len;
    }
    // Chords are read just before they sound, so the switch works while the tune plays.
    me.timer = setInterval(() => {
      while (me.next < BEATS && t0 + me.next * BEAT < ctx.currentTime + 0.12) {
        const when = t0 + me.next * BEAT;
        const m = starts.get(me.next);
        if (m) note(out, m[0], when, m[1] * BEAT * 0.95, 0.75);
        if (me.next % 2 === 0) {
          const [, bass, tones] = CHORDS[set][me.next / 2];
          note(out, bass, when, 2 * BEAT * 0.95, 0.5);
          for (const t of tones) note(out, t, when, 2 * BEAT * 0.95, 0.3);
        }
        me.next++;
      }
      if (ctx.currentTime > t0 + BEATS * BEAT + 0.3) stop();
    }, 30);
    const draw = () => {
      const beat = Math.min(BEATS, Math.max(0, (ctx.currentTime - t0) / BEAT));
      head.setAttribute("transform", `translate(${X(beat)} 0)`);
      head.style.opacity = 1;
      me.frame = requestAnimationFrame(draw);
    };
    draw();
    button.textContent = "Stop";
  }
  button.addEventListener("click", async () => {
    if (run) return stop();
    button.disabled = true;
    try {
      ctx ??= new AudioContext();
      await ctx.resume();
      piano ??= await load();
      start();
    } catch {
      button.textContent = "No sound";
    }
    button.disabled = false;
  });
}

// --- Records: once around is once through the song. ---

function arcs(ring, test, radius) {
  const n = ring.length;
  const p = (i) => {
    const a = (i / n) * 2 * Math.PI - Math.PI / 2;
    return `${(100 + radius * Math.cos(a)).toFixed(2)} ${(100 + radius * Math.sin(a)).toFixed(2)}`;
  };
  let d = "";
  for (let i = 0; i < n; ) {
    if (!test(Number(ring[i]))) { i++; continue; }
    let j = i;
    while (j < n && test(Number(ring[j]))) j++;
    if (j - i === n) return `M${p(0)}A${radius} ${radius} 0 1 1 ${p(n / 2)}A${radius} ${radius} 0 1 1 ${p(n)}`;
    d += `M${p(i)}A${radius} ${radius} 0 ${j - i > n / 2 ? 1 : 0} 1 ${p(j)}`;
    i = j;
  }
  return d;
}
function record(ring) {
  const s = svg("svg", { viewBox: "0 0 200 200", "aria-hidden": "true" });
  svg("circle", { cx: 100, cy: 100, r: 99, fill: "#0d0d0d" }, s);
  for (let r = 34; r < 98; r += 4) svg("circle", { cx: 100, cy: 100, r, fill: "none", stroke: "#262626", "stroke-width": 0.7 }, s);
  svg("path", { d: arcs(ring, (c) => c % 3 === 1, 83), fill: "none", stroke: "#4a4a4a", "stroke-width": 3 }, s);
  svg("path", { d: arcs(ring, (c) => c % 3 === 2, 83), fill: "none", stroke: RED, "stroke-width": 17 }, s);
  svg("path", { d: arcs(ring, (c) => c >= 3, 55), fill: "none", stroke: "#fff", "stroke-width": 25 }, s);
  svg("circle", { class: "center", cx: 100, cy: 100, r: 27, fill: "#f3f3f1" }, s);
  svg("circle", { cx: 100, cy: 100, r: 2.5, fill: "#0d0d0d" }, s);
  return s;
}

function game(root) {
  const discs = part(root, "discs");
  const say = part(root, "say");
  const score = part(root, "score");
  // The first pair is a clear one; the others come in random order.
  const first = pairs.findIndex(([t]) => top[t][0] === "Honeysuckle Rose");
  const order = pairs.map((_, i) => i).filter((i) => i !== first);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  order.unshift(first);
  let turn = 0;
  let right = 0;
  let played = 0;

  function deal() {
    const [t, r, ringT, ringR] = pairs[order[turn % order.length]];
    const two = [{ song: top[t], ring: ringT, famous: true }, { song: rest[r], ring: ringR, famous: false }];
    if (Math.random() < 0.5) two.reverse();
    say.textContent = "";
    const buttons = two.map(({ ring }, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "hc-disc";
      b.setAttribute("aria-label", `Record ${i ? "B" : "A"}`);
      const tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = i ? "B" : "A";
      b.append(record(ring), tag);
      b.addEventListener("click", () => reveal(i));
      return b;
    });
    discs.replaceChildren(...buttons);
    function reveal(choice) {
      played++;
      if (two[choice].famous) right++;
      two.forEach(({ song, famous }, i) => {
        const [title, year, rank, melody, chord] = song;
        const b = buttons[i];
        b.disabled = true;
        b.classList.add(famous ? "famous" : "other");
        const name = document.createElement("b");
        name.textContent = title;
        const info = [year || "", rank ? `rank ${rank}` : "not in the top 1,000"].filter(Boolean).join(", ");
        b.lastChild.replaceChildren(name, info, document.createElement("br"), `melody at home ${Math.round(melody)}%, chords ${Math.round(chord)}%`);
        b.setAttribute("aria-label", `${title}, ${info}`);
      });
      say.textContent = two[choice].famous ? "Right." : "No, the other one.";
      score.textContent = `${right} of ${played}`;
    }
  }
  root.querySelector('[data-act="next"]').addEventListener("click", () => { turn++; deal(); });
  deal();
}

// --- Every song as a dot. ---

const median = (list) => {
  const s = [...list].sort((a, b) => a - b);
  return (s[Math.floor((s.length - 1) / 2)] + s[Math.ceil((s.length - 1) / 2)]) / 2;
};

function dots(root) {
  const holder = part(root, "plot");
  const say = part(root, "say");
  const read = part(root, "read");
  const songs = [...top.map((s) => ({ s, famous: true })), ...rest.map((s) => ({ s, famous: false }))];
  const SAY = { melody: "Look at the melody and you can't tell them apart.", chords: "Look at the chords and the top 100 moves away from home." };
  let mode = "melody";
  let layout = null;
  let on = null;

  function build() {
    const W = Math.max(260, Math.round(holder.clientWidth));
    const r = W < 480 ? 2.2 : 3.8;
    const small = W < 480;
    const H = small ? 330 : 440;
    const rows = { true: small ? 78 : 96, false: small ? 212 : 290 };
    const half = { true: small ? 34 : 50, false: small ? 74 : 112 };
    const X = (v) => 6 + (v / 90) * (W - 12);
    const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Two rows of dots. By melody the rows line up. By chords the top 100 sits further left." });
    svg("text", { x: 0, y: 14, "font-size": 13, "font-weight": 700 }, s, "Top 100");
    svg("text", { x: 0, y: rows.true + half.true + 14, "font-size": 13, "font-weight": 700, fill: "#6b6b66" }, s, "Less played");
    for (const v of [0, 20, 40, 60, 80]) {
      svg("line", { x1: X(v), x2: X(v), y1: H - 30, y2: H - 24, stroke: "#111" }, s);
      svg("text", { x: X(v), y: H - 9, "font-size": 12, "text-anchor": v ? "middle" : "start" }, s, `${v}%`);
    }
    svg("line", { x1: 6, x2: W - 6, y1: H - 30, y2: H - 30, stroke: "#111" }, s);
    const marks = [true, false].map((famous) => {
      const g = svg("g", { class: "hc-median" }, s);
      svg("line", { x1: 0, x2: 0, y1: rows[famous] - half[famous], y2: rows[famous] + half[famous], stroke: RED, "stroke-width": 2 }, g);
      const t = svg("text", { x: 6, y: rows[famous] - half[famous] + 10, "font-size": 13, "font-weight": 700, fill: "#c22a12" }, g);
      return { g, t, famous };
    });
    const nodes = songs.map(({ famous }) => svg("circle", { class: `hc-dot${famous ? " famous" : ""}`, r }, s));
    s.addEventListener("pointermove", (e) => pick(e));
    s.addEventListener("pointerdown", (e) => pick(e));
    holder.replaceChildren(s);
    layout = { W, H, r, rows, X, s, marks, nodes, places: [] };
    place();
  }
  function place() {
    const { r, rows, X, nodes, marks } = layout;
    const col = mode === "melody" ? 3 : 4;
    const step = 2 * r + 0.6;
    const stacks = new Map();
    layout.places = [];
    songs.map((d, i) => ({ d, i })).sort((a, b) => a.d.s[col] - b.d.s[col]).forEach(({ d, i }) => {
      const bin = Math.round(X(d.s[col]) / step);
      const key = `${d.famous}${bin}`;
      const n = stacks.get(key) ?? 0;
      stacks.set(key, n + 1);
      const x = bin * step;
      const y = rows[d.famous] + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * step;
      layout.places[i] = [x, y];
      nodes[i].style.transform = `translate(${x}px, ${y}px)`;
    });
    for (const { g, t, famous } of marks) {
      const m = median(songs.filter((d) => d.famous === famous).map((d) => d.s[col]));
      g.style.transform = `translate(${X(m)}px, 0)`;
      t.textContent = `${Math.round(m)}%`;
    }
    say.textContent = SAY[mode];
  }
  function pick(e) {
    const box = layout.s.getBoundingClientRect();
    const k = layout.W / box.width;
    const px = (e.clientX - box.left) * k;
    const py = (e.clientY - box.top) * k;
    let best = -1;
    let far = 18;
    layout.places.forEach(([x, y], i) => {
      const d = Math.hypot(x - px, y - py);
      if (d < far) { far = d; best = i; }
    });
    if (best < 0) return;
    on?.classList.remove("on");
    on = layout.nodes[best];
    on.classList.add("on");
    const [title, year, , melody, chord] = songs[best].s;
    read.textContent = `${title}${year ? `, ${year}` : ""}: melody at home ${Math.round(melody)}%, chords ${Math.round(chord)}%`;
  }
  const set = onSwitch(root, (id) => {
    mode = id;
    if (layout) place();
  });
  build();
  new ResizeObserver(() => {
    if (Math.abs(holder.clientWidth - layout.W) > 2) build();
  }).observe(holder);
  // The first time the plot comes into view it moves from melody to chords by itself.
  let touched = false;
  root.addEventListener("click", () => { touched = true; });
  const seen = new IntersectionObserver((list) => {
    if (!list.some((x) => x.isIntersecting)) return;
    seen.disconnect();
    setTimeout(() => { if (!touched) set("chords"); }, 2200);
  }, { threshold: 0.7 });
  seen.observe(holder);
}

function bars(root) {
  const max = Math.max(...bands.map(([, v]) => v));
  part(root, "bars").replaceChildren(...bands.map(([name, v]) => {
    const row = document.createElement("div");
    row.className = "hc-bar";
    const label = document.createElement("span");
    label.textContent = name;
    const value = document.createElement("span");
    const bar = document.createElement("i");
    bar.style.width = `${(v / max) * 82}%`;
    value.append(bar, `${v}%`);
    row.append(label, value);
    return row;
  }));
}

export function mount(body) {
  player(body.querySelector("#hc-play"));
  game(body.querySelector("#hc-game"));
  dots(body.querySelector("#hc-dots"));
  bars(body.querySelector("#hc-bars"));
}
