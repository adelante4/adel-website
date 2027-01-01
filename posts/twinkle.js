// The moving parts of the post "twinkle": a deck of tricks for the chords, the notes and the rhythm, one big solo, the styles, and the pictures.
import { songs, share, solos, drift, styles, taste } from "./twinkle-data.js";
import { labelsOfStyle, makeStyle, tricksOfStyle } from "./twinkle-styles.js";
import { CHORD_TRICKS, FULL, NOTE_TRICKS, RHYTHM_TRICKS, SOLO_NAMES, TUNE, makeTune } from "./twinkle-tune.js";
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
const part = ({ line, chords, ...more }, from, to) => ({ ...more, line: line.split(" | ").slice(from, to).join(" | "), chords: chords.split(" | ").slice(from, to).join(" | ") });

// One line for the timing, with eighths almost all the time. Only the feel changes.
const steady = { ...part(FULL.after, 16, 24), bpm: 140 };
const makeSteady = () => makeTune(steady);
const timing = (more) => ({ make: makeSteady, ...FEEL, ...more });
const STEPS = {
  "#tw-swing": [["Straight", timing({ share: 50, late: 0, ride: 50 })], ["Records", timing({ late: 0 })], ["Textbook", timing({ share: share.textbook, late: 0, ride: 67 })]],
  "#tw-late": [["On the beat", timing({ late: 0 })], ["Records", timing({})], ["Too late", timing({ late: 25 })]],
};

// --- The decks ---

// The button to the next one is under the picture. When the top of the deck is off the screen, the page goes back up to it.
function toTop(root) {
  if (root.getBoundingClientRect().top < 0) root.scrollIntoView({ behavior: "smooth" });
}

// The address names the trick or the style that a person picks, so it can be shared: post.html?slug=twinkle#tritone.
// The notes have a trick "diminished" too, so its name there is longer. A style has "style-" in front.
const addressOf = (id, part) => (part === "style" ? `style-${id}` : part === "notes" && id === "diminished" ? "diminished_scale" : id);
const keep = (id, part) => history.replaceState(null, "", `#${addressOf(id, part)}`);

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
    if (move) keep(tricks[i].id, part);
    chips.forEach((c, k) => c.setAttribute("aria-pressed", String(k === i)));
    // Only the list scrolls, not the page.
    if (move) list.scrollTo({ left: chips[i].offsetLeft - list.offsetLeft - 20, behavior: "smooth" });
    const title = html("h3", "", w.name);
    title.prepend(html("small", "", `${i + 1} of ${tricks.length}`));
    card.replaceChildren(title, html("p", "", w.what));
    const { before, after } = tricks[i];
    const [plain, jazz] = w.say ?? ["Twinkle", "With the trick"];
    p.show([[plain, made(before)], [jazz, { ...made(after), ...(part === "chords" && { make: news(after, before) }) }]], 1);
    const next = button(i + 1 < tricks.length ? `Next: ${words[i + 1].name}` : `Again from ${words[0].name}`, () => { pick((i + 1) % tricks.length); toTop(root); }, "btn");
    // The practice book has three drills for this trick.
    const practice = html("a", "tw-practice", "Practice it: 3 drills");
    practice.href = `post.html?slug=practice#${part === "notes" && tricks[i].id === "diminished" ? "diminished_scale" : tricks[i].id}`;
    under.replaceChildren(html("p", "", w.hear), ...(w.percent ? [bigMeter(w.percent, w.of)] : []), practice, next);
  }
  pick(0, false);
  return (id, behavior = "smooth") => {
    pick(tricks.findIndex((t) => t.id === id));
    root.scrollIntoView({ behavior });
  };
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
// Every bar is a button that opens its trick.
function rank(holder, open) {
  RANK.forEach((id, i) => {
    const w = WORDS[id];
    const row = meter(id === "giant" ? "1-2-3-5" : w.name, w.percent, 100, i < 3);
    const b = button("", () => open(id === "diminished_scale" ? "diminished" : id), row.className);
    b.append(...row.childNodes);
    holder.append(b);
  });
}

// A player for a long solo. The name of the trick is on top, and the numbers jump to a part.
function longSolo(root) {
  let names = [];
  let jazz = true;
  const title = html("p", "tw-now");
  const jumps = html("div", "tw-jumps");
  const size = 4;
  let parts = [];
  root.append(title);
  const mark = (bar, page) => {
    title.textContent = jazz ? names[bar] : "Just Twinkle";
    parts.forEach((b, i) => b.setAttribute("aria-pressed", String(i === page)));
  };
  const p = player(root, { slow: true, names: true, rowBars: [2, 4], pageBars: size, onBar: mark, onPick: (set, page) => { jazz = !set.plain; mark(page * size, page); } });
  root.append(jumps);
  return (before, [name, after], list) => {
    names = list;
    parts = [...Array(names.length / size).keys()].map((i) => {
      const b = button(`${i * size + 1}-${(i + 1) * size}`, () => p.goTo(i));
      b.setAttribute("aria-label", `Bars ${i * size + 1} to ${(i + 1) * size}`);
      return b;
    });
    jumps.replaceChildren(html("span", "", "Bars"), ...parts);
    p.show([["Twinkle", { ...before, plain: true }], [name, after]], 1);
  };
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

// The word for a trick id, and the deck it is in.
const deckOf = (id) => [["notes", NOTE_TRICKS], ["rhythm", RHYTHM_TRICKS], ["chords", CHORD_TRICKS]].find(([, list]) => list.some((t) => t.id === id))[0];
const nameOf = (id) => wordsOf(id, deckOf(id)).name;

function stylePicker(root, open) {
  const list = html("div", "tw-list");
  list.setAttribute("role", "group");
  list.setAttribute("aria-label", "Styles");
  const card = html("div", "tw-words");
  card.setAttribute("aria-live", "polite");
  const screen = html("figure", "tw-play");
  const under = html("div", "tw-under");
  root.append(list, card, screen, under);
  const show = longSolo(screen);
  const plain = made({ line: TUNE, chords: "C | C | F | C | F | C | G | C", plainBand: true });
  const chips = styles.map((st, i) => button(st.name, () => pick(i)));
  list.append(...chips);
  function pick(i, move = true) {
    const st = styles[i];
    if (move) keep(st.id, "style");
    chips.forEach((c, k) => c.setAttribute("aria-pressed", String(k === i)));
    if (move) list.scrollTo({ left: chips[i].offsetLeft - list.offsetLeft - 20, behavior: "smooth" });
    const title = html("h3", "", st.name);
    title.prepend(html("small", "", st.when));
    card.replaceChildren(title, html("p", "", st.define));
    const tricks = tricksOfStyle(st.id);
    const labels = labelsOfStyle(st.id);
    show(plain, [st.name, { make: () => makeStyle(st.id), share: st.share, late: st.late, ride: st.ride }], tricks.map((id, bar) => labels[bar] ?? (id ? nameOf(id) : "Home")));
    const chart = html("div", "tw-count");
    if (st.what) chart.append(html("p", "tw-what", st.what));
    for (const [name, parts, hot] of st.parts ?? []) chart.append(split(name, parts, hot));
    for (const [name, v, hot] of st.bars ?? []) chart.append(meter(name, v, st.max, hot));
    const uses = html("p", "tw-uses", "Tricks in this one: ");
    [...new Set(tricks.filter(Boolean))].forEach((id, k) => uses.append(k ? ", " : "", button(nameOf(id).toLowerCase(), () => open[deckOf(id)](id))));
    const listen = html("p", "tw-listen", "The real thing: ");
    const link = html("a", "", `${st.who}, ${st.record}`);
    link.href = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${st.who} ${st.record}`)}`;
    listen.append(link);
    const next = styles[(i + 1) % styles.length];
    under.replaceChildren(html("p", "", st.text), ...(st.what ? [chart] : []), uses, listen, button(`Next: ${next.name}`, () => { pick((i + 1) % styles.length); toTop(root); }, "btn"));
  }
  pick(0, false);
  return (id) => {
    pick(styles.findIndex((st) => st.id === id));
    root.scrollIntoView();
  };
}

// Which style uses which trick. The more solos do it, the more red.
function tasteTable(holder) {
  const table = html("table", "tw-taste");
  const top = html("tr");
  top.append(html("td"), ...taste.tricks.map((t) => html("th", "", t)));
  table.append(top);
  for (const [name, values] of taste.rows) {
    const row = html("tr");
    row.append(html("th", "", name));
    for (const v of values) {
      const cell = html("td", "", `${v}%`);
      cell.style.background = `color-mix(in srgb, #ff3b1f ${v}%, #ececea)`;
      row.append(cell);
    }
    table.append(row);
  }
  holder.append(table);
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
  const open = {
    chords: deck(body.querySelector("#tw-chords"), CHORD_TRICKS, "chords", { rowBars: [4, 4] }),
    notes: deck(body.querySelector("#tw-notes"), NOTE_TRICKS, "notes", { rowBars: [2, 4], names: true }),
    rhythm: deck(body.querySelector("#tw-rhythm"), RHYTHM_TRICKS, "rhythm", { rowBars: [2, 4], names: true }),
  };
  rank(chartOf(body, "#tw-rank"), (id) => (id === "giant" ? open.chords : open.notes)(id));
  for (const [id, options] of Object.entries(STEPS)) player(body.querySelector(id)).show(options);
  beats(chartOf(body, "#tw-beat"));
  dots(body.querySelector("#tw-dots"));
  longSolo(body.querySelector("#tw-solo"))(made(FULL.before), ["The solo", made(FULL.after)], SOLO_NAMES);
  const openStyle = stylePicker(body.querySelector("#tw-styles"), open);
  tasteTable(chartOf(body, "#tw-taste"));
  map(body.querySelector("#tw-map"));

  // An address with a trick or a style opens it. The page has its full height only after the pictures are drawn.
  const asked = location.hash.slice(1);
  const all = [["chords", CHORD_TRICKS], ["notes", NOTE_TRICKS], ["rhythm", RHYTHM_TRICKS], ["style", styles]].flatMap(([part, list]) => list.map(({ id }) => ({ id, part })));
  const found = all.find(({ id, part }) => addressOf(id, part) === asked);
  if (found) requestAnimationFrame(() => (found.part === "style" ? openStyle(found.id) : open[found.part](found.id, "instant")));
}
