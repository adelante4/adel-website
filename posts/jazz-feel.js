// The moving parts of the post "jazz-feel": four guesses with their charts, two more charts and a line you can play two ways.
import { solos, players, tempos, accent, ends, chord, notes } from "./jazz-feel-data.js";

const NS = "http://www.w3.org/2000/svg";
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
const part = (root, name) => root.querySelector(`[data-el="${name}"]`);

// --- Charts ---

// rows: name, value in percent, a note after the number. hot: names in red. line: a mark at this percent.
function bars(holder, rows, { hot = [], line = null, max = 100, guess = null } = {}) {
  const all = guess === null ? rows : [...rows, ["Your guess", guess]];
  holder.replaceChildren(...all.map(([name, v, note], i) => {
    const row = html("div", "jf-bar");
    if (hot.includes(name)) row.classList.add("hot");
    if (guess !== null && i === rows.length) row.classList.add("guess");
    const track = html("span", "jf-track");
    const bar = html("i");
    bar.style.width = `${(v / max) * 100}%`;
    const value = html("b", "", `${v}%${note ? `, ${note}` : ""}`);
    // The number moves right of the line when the two would touch.
    const at = line !== null && v <= line && line - v < 16 ? line : v;
    value.style.left = `${(at / max) * 100}%`;
    track.append(bar, value);
    if (line !== null) {
      const mark = html("u");
      mark.style.left = `${(line / max) * 100}%`;
      track.append(mark);
    }
    row.append(html("span", "", name), track);
    return row;
  }));
}

// Every solo as a dot on a line from straight to triplet.
function strip(root, guess) {
  const holder = part(root, "chart");
  const read = part(root, "read");
  const W = Math.max(260, Math.round(holder.clientWidth));
  const small = W < 480;
  const r = small ? 2.4 : 4;
  const base = small ? 230 : 290;
  const [lo, hi] = [40, 80];
  const X = (v) => ((v - lo) / (hi - lo)) * (W - 16) + 8;
  const s = svg("svg", { viewBox: `0 0 ${W} ${base + 34}`, role: "img", "aria-label": "Every solo sits between 44% and 66%. The middle is 55%. A triplet would be 67%." });
  const marks = [[50, "50%", "straight", 62], [55, "55%", "solos", 14], [66.7, "67%", "triplet", 62]];
  for (const [v, big, name, y] of marks) {
    const red = v === 55;
    svg("line", { x1: X(v), x2: X(v), y1: y + 26, y2: base, stroke: red ? "#c22a12" : "#111", "stroke-width": red ? 2 : 1, "stroke-dasharray": red ? "none" : "3 4" }, s);
    svg("text", { x: X(v), y: y + 4, "text-anchor": "middle", "font-size": red ? 22 : 16, "font-weight": 700, fill: red ? "#c22a12" : "#111" }, s, big);
    svg("text", { x: X(v), y: y + 19, "text-anchor": "middle", "font-size": 12, fill: red ? "#c22a12" : "#111" }, s, name);
  }
  const step = 2 * r + 0.6;
  const stacks = new Map();
  const dots = solos.map(([, , v]) => {
    const bin = Math.round(X(v) / step);
    const n = stacks.get(bin) ?? 0;
    stacks.set(bin, n + 1);
    const at = [bin * step, base - r - 2 - n * step];
    return { at, node: svg("circle", { class: "jf-dot", cx: at[0], cy: at[1], r }, s) };
  });
  svg("line", { x1: 0, x2: W, y1: base, y2: base, stroke: "#111", "stroke-width": 1.5 }, s);
  svg("path", { d: `M${X(guess)} ${base + 3}l6 9h-12z`, fill: "#111" }, s);
  const side = guess > 70 ? "end" : guess < 50 ? "start" : "middle";
  svg("text", { x: X(guess), y: base + 27, "text-anchor": side, "font-size": 12, "font-weight": 700 }, s, `your guess ${guess}%`);
  let on = null;
  const pick = (e) => {
    const box = s.getBoundingClientRect();
    const k = W / box.width;
    const x = (e.clientX - box.left) * k;
    const y = (e.clientY - box.top) * k;
    const far = (d) => Math.hypot(d.at[0] - x, d.at[1] - y);
    const best = dots.reduce((a, b) => (far(b) < far(a) ? b : a));
    if (far(best) > 18) return;
    on?.classList.remove("on");
    on = best.node;
    on.classList.add("on");
    const [player, tune, share] = solos[dots.indexOf(best)];
    read.textContent = `${player}, ${tune}: the first eighth takes ${Math.round(share)}%`;
  };
  s.addEventListener("pointermove", pick);
  s.addEventListener("pointerdown", pick);
  holder.replaceChildren(s);
}

// --- Guess first, then the chart ---

function ask(root, { min = 0, max = 100, start = 50, truth, says, draw }) {
  const row = html("div", "jf-row");
  const input = html("input");
  Object.assign(input, { type: "range", min, max, value: start });
  input.setAttribute("aria-label", "Your guess in percent");
  const out = html("output", "", `${start}%`);
  const button = html("button", "btn", "Show me");
  button.type = "button";
  row.append(input, out, button);
  part(root, "guess").append(row);
  let open = false;
  const show = () => {
    const guess = Number(input.value);
    out.textContent = `${guess}%`;
    if (!open) return;
    const near = Math.abs(guess - truth) <= 3 ? "Good guess." : `You said ${guess}%.`;
    part(root, "say").textContent = `${near} It's ${truth}%. ${says}`;
    draw(guess);
  };
  input.addEventListener("input", show);
  button.addEventListener("click", () => {
    open = true;
    part(root, "answer").hidden = false;
    button.hidden = true;
    show();
  });
  // The dot plot is drawn to the width of the page.
  let width = 0;
  new ResizeObserver(() => {
    if (open && Math.abs(root.clientWidth - width) > 2) show();
    width = root.clientWidth;
  }).observe(root);
}

const FEW = ["Chet Baker", "Stan Getz", "Clifford Brown", "Miles Davis", "Dizzy Gillespie", "Sonny Rollins", "John Coltrane", "Cannonball Adderley", "Lester Young", "Charlie Parker", "Coleman Hawkins"];

function questions(body) {
  const at = (id) => body.querySelector(id);
  const swing = at("#jf-swing");
  ask(swing, {
    min: 40, max: 80, start: 60, truth: 55,
    says: "Not one of the 239 solos gets to a real triplet.",
    draw: (guess) => strip(swing, guess),
  });

  const loud = at("#jf-accent");
  let all = false;
  let last = 50;
  const drawLoud = (guess) => {
    last = guess;
    const rows = players.filter(([name]) => all || FEW.includes(name));
    bars(part(loud, "chart"), [["Everyone together", accent], ...rows], { hot: ["Everyone together"], line: 50, guess });
  };
  ask(loud, { truth: accent, says: "Closer to a coin flip than a rule. Chet Baker really does it, Charlie Parker mostly doesn't.", draw: drawLoud });
  const more = loud.querySelector('[data-act="all"]');
  more.addEventListener("click", () => {
    all = !all;
    more.textContent = all ? "Show fewer" : `Show all ${players.length} players`;
    drawLoud(last);
  });

  const hot = ["Jazz solos"];
  ask(at("#jf-ends"), {
    truth: ends[1][1],
    says: "But rock singers do it just as much, so this can't be what makes it jazz.",
    draw: (guess) => bars(part(at("#jf-ends"), "chart"), ends, { hot, guess }),
  });
  ask(at("#jf-chord"), {
    truth: chord[2][1],
    says: "About half. Shuffle the notes of the same solo and you still get 41%.",
    draw: (guess) => bars(part(at("#jf-chord"), "chart"), chord, { hot, guess }),
  });
  bars(part(at("#jf-late"), "chart"), tempos.map(([name, , late, ms]) => [name, late, `${ms} ms`]), { hot: tempos.map(([name]) => name), max: 12 });
  bars(part(at("#jf-notes"), "chart"), notes, { hot });
}

// --- One line, played two ways. The line is written for this post. ---

const LINE = [
  [74, 77, 81, 84, 83, 81, 79, 78],
  [77, 81, 80, 77, 76, 74, 71, 68],
  [67, 71, 74, 76, 79, 76, null, 73],
  [70, 73, 76, 79, 77, 76, 73, null],
];
const CHORDS = ["Dm7", "G7", "C", "A7"];
const BASS = [38, 41, 45, 44, 43, 47, 50, 49, 48, 52, 55, 46, 45, 49, 52, 39];
// How loud each eighth is when nothing is accented on purpose. The "and" wins 6 of 14 pairs.
const LEVEL = [0.62, 0.55, 0.6, 0.72, 0.7, 0.58, 0.52, 0.6, 0.66, 0.74, 0.7, 0.6, 0.62, 0.52, 0.5, 0.56, 0.6, 0.54, 0.56, 0.68, 0.74, 0.56, 0, 0.6, 0.56, 0.62, 0.66, 0.6, 0.64, 0.52, 0.58, 0];
const SETS = { book: { share: 67, late: 0, accent: true }, record: { share: 56, late: 9, accent: false } };
const BEAT = 60 / 160;
const BEATS = 16;

function player(root) {
  const now = { ...SETS.book };
  const level = (i) => (now.accent ? (i % 2 ? 0.95 : 0.45) : LEVEL[i]);
  const place = (i) => Math.floor(i / 2) + now.late / 100 + (i % 2 ? now.share / 100 : 0);

  const W = 720;
  const X = (beat) => 64 + beat * 158;
  const s = svg("svg", { viewBox: `0 0 ${W} 216`, role: "img", "aria-label": "Four bars of eighth notes, placed where they are played" }, part(root, "roll"));
  const dots = [];
  LINE.forEach((bar, row) => {
    const y = 27 + row * 54;
    svg("text", { x: 0, y: y + 5, "font-size": 14, fill: "#c9c9c5" }, s, CHORDS[row]);
    for (let b = 0; b < 4; b++) svg("line", { x1: X(b), x2: X(b), y1: y - 21, y2: y + 21, stroke: "#6b6b6b", "stroke-width": 1.5 }, s);
    bar.forEach((midi, j) => { if (midi) dots[row * 8 + j] = svg("circle", { class: `jf-note${j % 2 ? " and" : ""}`, cy: y }, s); });
  });
  const draw = () => dots.forEach((d, i) => {
    d.setAttribute("cx", X(place(i) - Math.floor(i / 8) * 4));
    d.setAttribute("r", 3 + level(i) * 14);
  });

  const share = part(root, "share");
  const late = part(root, "late");
  const loud = part(root, "accent");
  const buttons = [...root.querySelectorAll("[data-set]")];
  function show() {
    share.value = now.share;
    late.value = now.late;
    loud.checked = now.accent;
    part(root, "share-out").textContent = `${now.share}%`;
    part(root, "late-out").textContent = `${now.late}%`;
    for (const b of buttons) {
      const set = SETS[b.dataset.set];
      b.setAttribute("aria-pressed", String(Object.keys(set).every((k) => set[k] === now[k])));
    }
    draw();
  }
  for (const b of buttons) b.addEventListener("click", () => { Object.assign(now, SETS[b.dataset.set]); show(); });
  share.addEventListener("input", () => { now.share = Number(share.value); show(); });
  late.addEventListener("input", () => { now.late = Number(late.value); show(); });
  loud.addEventListener("change", () => { now.accent = loud.checked; show(); });
  show();

  const button = root.querySelector('[data-act="play"]');
  let ctx = null;
  let sounds = null;
  let run = null;
  const audio = new URL("../assets/audio/", import.meta.url);
  const get = async (path) => ctx.decodeAudioData(await (await fetch(new URL(path, audio))).arrayBuffer());
  async function inst(name) {
    const man = await (await fetch(new URL(`inst/${name}/manifest.json`, audio))).json();
    return Promise.all(man.notes.map(async (n) => ({ midi: n.midi, buffer: await get(`inst/${name}/${n.file}`) })));
  }
  async function load() {
    const [piano, bass, ride, foot] = await Promise.all([inst("upright"), inst("doublebass"), get("kits/bebop/ride-1-1.mp3"), get("kits/bebop/foot-1-1.mp3")]);
    return { piano, bass, ride, foot };
  }
  function hit(buffer, when, gain, rate = 1, seconds = null) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, when);
    src.connect(g).connect(run.out);
    src.start(when);
    if (seconds) {
      g.gain.setValueAtTime(gain, when + seconds);
      g.gain.exponentialRampToValueAtTime(0.0001, when + seconds + 0.12);
      src.stop(when + seconds + 0.15);
    }
  }
  function note(set, midi, when, seconds, gain) {
    const best = set.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
    hit(best.buffer, when, gain, 2 ** ((midi - best.midi) / 12), seconds);
  }
  function stop() {
    if (!run) return;
    clearInterval(run.timer);
    cancelAnimationFrame(run.frame);
    run.out.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
    run = null;
    for (const d of dots) d?.classList.remove("on");
    button.textContent = "Play";
  }
  function start() {
    const out = ctx.createGain();
    out.gain.value = 0.7;
    out.connect(ctx.destination);
    const t0 = ctx.currentTime + 0.15;
    const me = { out, next: 0, timer: 0, frame: 0, lit: [] };
    run = me;
    // One beat is planned at a time, so a change is heard on the next beat. The line loops until Stop.
    me.timer = setInterval(() => {
      while (t0 + me.next * BEAT < ctx.currentTime + 0.12) {
        const when = t0 + me.next * BEAT;
        const b = me.next % BEATS;
        note(sounds.bass, BASS[b], when, BEAT * 0.9, 0.75);
        hit(sounds.ride, when, b % 2 ? 0.5 : 0.4);
        if (b % 2) {
          hit(sounds.foot, when, 0.4);
          hit(sounds.ride, when + BEAT * (2 / 3), 0.28);
        }
        for (const i of [b * 2, b * 2 + 1]) {
          const midi = LINE.flat()[i];
          if (!midi) continue;
          const t = when + (place(i) - b) * BEAT;
          const long = (i % 2 ? 1 - now.share / 100 : now.share / 100) * BEAT;
          note(sounds.piano, midi, t, long * 0.95, level(i) * 1.1);
          me.lit.push([t, t + long, dots[i]]);
        }
        me.next++;
      }
    }, 30);
    const light = () => {
      const t = ctx.currentTime;
      for (const [a, z, d] of me.lit) d.classList.toggle("on", t >= a && t < z);
      me.lit = me.lit.filter(([, z]) => t < z);
      me.frame = requestAnimationFrame(light);
    };
    light();
    button.textContent = "Stop";
  }
  button.addEventListener("click", async () => {
    if (run) return stop();
    button.disabled = true;
    try {
      ctx ??= new AudioContext();
      await ctx.resume();
      sounds ??= await load();
      start();
    } catch {
      button.textContent = "No sound";
    }
    button.disabled = false;
  });
}

export function mount(body) {
  questions(body);
  player(body.querySelector("#jf-play"));
}
