// The moving parts of the post "twinkle": a deck of tricks for the chords, the notes and the rhythm, one big solo, six styles, and the pictures.
import { songs, share, solos, drift, styles } from "./twinkle-data.js";
import { LINES, makeStyle } from "./twinkle-styles.js";
import { CHORD_TRICKS, FULL, NOTE_TRICKS, RHYTHM_TRICKS, SOLO_NAMES, makeTune } from "./twinkle-tune.js";
import { RANK, WORDS, wordsOf } from "./twinkle-tricks.js";
import { button, html, onWidth, player, svg } from "./twinkle-player.js";

const RED = "#c22a12";
const chartOf = (body, id) => body.querySelector(`${id} [data-el="chart"]`);

// --- Versions of the tune ---

// How the middle solo plays: a little swing, a little late.
const FEEL = { share: share.records, late: 7, ride: 62 };
const straight = { share: 50, late: 0, ride: 50 };
// The chords that are not in the version before get marked.
const news = (version, before) => () => {
  const t = makeTune(version);
  const old = makeTune(before).chords.flatMap(([name, beats]) => Array(beats).fill(name));
  let at = 0;
  return { ...t, chords: t.chords.map(([name, beats, home]) => { const hot = old[at] !== name; at += beats; return [name, beats, home, hot]; }) };
};
const made = (version) => ({ make: () => makeTune(version), ...(version.plainBand ? straight : FEEL) });
// The bands of the styles. A note is grey when the nursery rhyme has it at that moment.
const bands = new Map();
const band = (id) => {
  if (!bands.has(id)) bands.set(id, () => {
    const t = makeStyle(id);
    return { ...t, events: t.events.map((e) => (e.lead ? { ...e, kind: LINES.plain[e.at] === e.midi ? "tune" : "trick" } : e)) };
  });
  return bands.get(id);
};
const timing = (more) => ({ make: band("band"), ...FEEL, ...more });
const part = ({ line, chords, ...more }, from, to) => ({ ...more, line: line.split(" | ").slice(from, to).join(" | "), chords: chords.split(" | ").slice(from, to).join(" | ") });

const STEPS = {
  "#tw-swing": [["Straight", timing({ share: 50, late: 0, ride: 50 })], ["Records", timing({ late: 0 })], ["Textbook", timing({ share: share.textbook, late: 0, ride: 67 })]],
  "#tw-late": [["On the beat", timing({ late: 0 })], ["Records", timing({})], ["Too late", timing({ late: 25 })]],
};

// --- The decks ---

// One deck: the list of tricks, the words, the player, the number, and a button to the next trick.
function deck(root, tricks, part, settings) {
  const list = html("div", "tw-list");
  list.setAttribute("role", "group");
  list.setAttribute("aria-label", "Tricks");
  const card = html("div", "tw-words");
  card.setAttribute("aria-live", "polite");
  const screen = html("figure", "tw-play");
  const under = html("div", "tw-under");
  root.append(list, card, screen, under);
  const p = player(screen, { slow: true, ...settings });
  const words = tricks.map(({ id }) => wordsOf(id, part));
  const chips = words.map((w, i) => button(w.name, () => pick(i)));
  list.append(...chips);
  function pick(i, move = true) {
    const w = words[i];
    chips.forEach((c, k) => c.setAttribute("aria-pressed", String(k === i)));
    // Only the list scrolls, not the page.
    if (move) list.scrollTo({ left: chips[i].offsetLeft - list.offsetLeft - 20, behavior: "smooth" });
    const title = html("h3", "", w.name);
    title.prepend(html("small", "", `${i + 1} of ${tricks.length}`));
    card.replaceChildren(title, html("p", "", w.what));
    const { before, after } = tricks[i];
    const [plain, jazz] = w.say ?? ["Twinkle", "With the trick"];
    p.show([[plain, made(before)], [jazz, { ...made(after), ...(part === "chords" && { make: news(after, before) }) }]], 1);
    const next = button(i + 1 < tricks.length ? `Next: ${words[i + 1].name}` : `Again from ${words[0].name}`, () => pick((i + 1) % tricks.length), "btn");
    under.replaceChildren(html("p", "", w.hear), ...(w.percent ? [bigMeter(w.percent, w.of)] : []), next);
  }
  pick(0, false);
}
// A number as a bar with words under it.
function bigMeter(percent, words) {
  const m = html("div", "tw-big");
  const track = html("div");
  const bar = html("i");
  bar.style.width = `${percent}%`;
  track.append(bar);
  m.append(html("b", "", `${percent}%`), track, html("span", "", words));
  return m;
}
function rank(holder) {
  RANK.forEach((id, i) => {
    const w = WORDS[id];
    holder.append(meter(id === "giant" ? "1-2-3-5" : w.name, w.percent, 100, i < 3));
  });
}

// The whole song. The name of the trick is on top, and the numbers jump to a part.
function wholeSolo(root) {
  const title = html("p", "tw-now", SOLO_NAMES[0]);
  root.append(title);
  const jumps = html("div", "tw-jumps");
  const size = 4;
  const parts = [...Array(SOLO_NAMES.length / size).keys()].map((i) => {
    const b = button(`${i * size + 1}-${(i + 1) * size}`, () => p.goTo(i));
    b.setAttribute("aria-label", `Bars ${i * size + 1} to ${(i + 1) * size}`);
    return b;
  });
  let jazz = true;
  const mark = (bar, page) => {
    title.textContent = jazz ? SOLO_NAMES[bar] : "Just Twinkle";
    parts.forEach((b, i) => b.setAttribute("aria-pressed", String(i === page)));
  };
  const after = made(FULL.after);
  const p = player(root, { slow: true, names: true, rowBars: [2, 4], pageBars: size, onBar: mark, onPick: (set) => { jazz = set === after; } });
  jumps.append(html("span", "", "Bars"), ...parts);
  root.append(jumps);
  p.show([["Twinkle", made(FULL.before)], ["The solo", after]], 1);
  mark(0, 0);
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

function beats(holder) {
  for (const [name, v] of [["Straight", share.straight], ["Real solos", share.records], ["Textbook", share.textbook]]) holder.append(split(name, [[v], [100 - v]], v === share.records));
}

// Every solo as a dot, left or right of the beat.
function dots(root) {
  const holder = root.querySelector('[data-el="chart"]');
  const read = root.querySelector('[data-el="read"]');
  const late = Math.round((100 * solos.filter(([, , v]) => v > 0).length) / solos.length);
  function build(width) {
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
  onWidth(holder, build);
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
  player(body.querySelector("#tw-styles"), { onPick: show, rowBars: [4, 6] }).show(styles.map((st) => [st.name, { make: band(st.id), id: st.id, share: st.share, late: st.late, ride: st.ride }]));
}

// Four styles on one map: how late, and how long the first note is.
function map(root) {
  const holder = root.querySelector('[data-el="chart"]');
  function build(width) {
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
  onWidth(holder, build);
}

export function mount(body) {
  const hero = player(body.querySelector("#tw-hero"), { rowBars: [4, 4] });
  hero.show([["Twinkle", made(part(FULL.before, 0, 8))], ["Jazz", made(part(FULL.after, 0, 8))]]);
  two(chartOf(body, "#tw-home"), songs.map((song) => ({
    kind: song.kind,
    picture: record(song),
    percent: Math.round((100 * song.ring.replaceAll("0", "").length) / song.ring.length),
    name: song.title,
  })));
  deck(body.querySelector("#tw-chords"), CHORD_TRICKS, "chords", { rowBars: [4, 4] });
  deck(body.querySelector("#tw-notes"), NOTE_TRICKS, "notes", { rowBars: [2, 4], names: true });
  rank(chartOf(body, "#tw-rank"));
  deck(body.querySelector("#tw-rhythm"), RHYTHM_TRICKS, "rhythm", { rowBars: [2, 4], names: true });
  for (const [id, options] of Object.entries(STEPS)) player(body.querySelector(id)).show(options);
  beats(chartOf(body, "#tw-beat"));
  dots(body.querySelector("#tw-dots"));
  wholeSolo(body.querySelector("#tw-solo"));
  stylePicker(body);
  map(body.querySelector("#tw-map"));
}
