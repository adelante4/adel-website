// The moving parts of Chops, the post "practice": what you have done so far, and one deck with all the drills.
import { share } from "./twinkle-data.js";
import { CHORD_TRICKS, NOTE_TRICKS, RHYTHM_TRICKS, makeTune } from "./twinkle-tune.js";
import { WORDS } from "./twinkle-tricks.js";
import { button, html, player, svg } from "./twinkle-player.js";
import { lead } from "./practice-lead.js";
import { DRILLS, FIRST, PER_TRICK, bandLink, cleanDone, lickLink, nameOf, nextUp, progress, solosLink, sourcesOf, tuneLink, versionOf } from "./practice-drills.js";

const STORE = "adelPracticeBook";
// The same feel as the solos of the cookbook: a little swing, a little late.
const FEEL = { share: share.records, late: 7, ride: 62 };
const idsOf = (tricks, part) => tricks.map(({ id }) => (part === "notes" && id === "diminished" ? "diminished_scale" : id));
const more = (part) => Object.keys(DRILLS).filter((id) => DRILLS[id].part === part);
export const PARTS = [
  { id: "warmup", name: "Warm-up", ids: more("warmup") },
  { id: "changes", name: "Changes", ids: idsOf(CHORD_TRICKS, "chords") },
  { id: "notes", name: "Notes", ids: [...idsOf(NOTE_TRICKS, "notes"), ...more("notes")] },
  { id: "rhythm", name: "Rhythm", ids: idsOf(RHYTHM_TRICKS, "rhythm") },
  { id: "comping", name: "Comping", ids: more("comping") },
  { id: "ears", name: "Ears", ids: more("ears") },
  { id: "songs", name: "Songs", ids: more("songs") },
];
const ORDER = PARTS.flatMap((p) => p.ids);
// What to do next: the ten to start with, then the rest of the book.
const PATH = [...FIRST, ...ORDER.filter((id) => !FIRST.includes(id))];
const today = () => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

function load() {
  try {
    return cleanDone(JSON.parse(localStorage.getItem(STORE) ?? "null"));
  } catch {
    return {};
  }
}
function save(done) {
  try {
    localStorage.setItem(STORE, JSON.stringify(done));
  } catch {
    /* storage blocked: the ticks last until the page closes */
  }
}

const link = (text, href) => {
  const a = html("a", "", text);
  a.href = href;
  return a;
};

// A ring that fills with what is done, with the percentage in the middle.
function ring(percent) {
  const s = svg("svg", { class: "pb-ring", viewBox: "0 0 120 120", role: "img", "aria-label": `${percent}% of the drills are done` });
  const around = 2 * Math.PI * 50;
  svg("circle", { cx: 60, cy: 60, r: 50, fill: "none", stroke: "#dededa", "stroke-width": 14 }, s);
  svg("circle", { cx: 60, cy: 60, r: 50, fill: "none", stroke: "#ff3b1f", "stroke-width": 14, "stroke-dasharray": `${(around * percent) / 100} ${around}`, transform: "rotate(-90 60 60)" }, s);
  svg("text", { x: 60, y: 69, "text-anchor": "middle", "font-size": 26 }, s, `${percent}%`);
  return s;
}

// A number as a bar with words under it, as in the cookbook.
function bigMeter(percent, words) {
  const m = html("div", "tw-big");
  const track = html("div");
  const bar = html("i");
  bar.style.width = `${percent}%`;
  track.append(bar);
  m.append(html("b", "", `${percent}%`), track, html("span", "", words));
  return m;
}

// The four ways to play an exercise, and what the line over the notes says in each bar.
const KINDS = [["Listen", "listen"], ["Answer", "answer"], ["12 keys", "keys"], ["Band only", "alone"]];
function saysOf(kind, bar, bars) {
  const mine = bar % (2 * bars) >= bars;
  if (kind === "listen") return "Listen";
  if (kind === "alone") return "Your turn";
  if (kind === "answer") return mine ? "Your turn" : "Listen";
  return `Key ${Math.floor(bar / (2 * bars)) + 1} of 12: ${mine ? "your turn" : "listen"}`;
}

// A player for one exercise at a time. onBar(round) is called at every bar, and round says that the exercise starts over there.
function stage(screen, onBar = null) {
  const now = html("p", "tw-now", "Listen");
  screen.append(now);
  let bars = 4;
  let set = null;
  const say = (bar) => { now.textContent = saysOf(set.kind, bar, bars); };
  const p = player(screen, { slow: true, hide: true, names: true, rowBars: [2, 4], pageBars: 4, onBar: (bar) => { if (set) say(bar); onBar?.(bar % (["answer", "keys"].includes(set?.kind) ? 2 * bars : bars) === 0); }, onPick: (picked, page) => { set = picked; say(page * 4); } });
  return {
    stop: p.stop,
    show(id, mode = "Listen") {
      bars = DRILLS[id].chords.split(" | ").length;
      p.show(KINDS.map(([name, kind]) => {
        const version = versionOf(id, kind);
        return [name, { make: () => makeTune(version), ...FEEL, kind }];
      }), KINDS.findIndex(([name]) => name === mode), { hidden: Boolean(DRILLS[id].ear) });
    },
  };
}

// The three drills of an exercise: what to do, and where it leads.
function wordsOf(id, i) {
  const d = DRILLS[id];
  const [, song, where] = d.tune;
  if (i === 0) return { text: d.ear ? d.one : `${d.one} Press Answer and play it back. Slow is fine.`, links: [] };
  if (i === 1) return { text: d.say?.[1] ?? "The same thing in every key, a fourth up each time. Don't write it down. Find the first note of the new key and the rest comes.", links: [link("Take this band to the metronome", bandLink(id))] };
  return {
    text: `${d.say?.[2] ?? (d.part ? `Now ${song}.` : `Now only this trick, over ${song}.`)} ${where}`,
    links: [link(`Play ${song} with the band`, tuneLink(id)), ...(solosLink(id) ? [link("Find a solo on it", solosLink(id))] : []), ...(d.more ?? []).map(([text, href]) => link(text, href))],
  };
}

export function mount(body) {
  let done = load();
  const top = body.querySelector('#pb-progress [data-el="chart"]');
  const first = body.querySelector("#pb-first");
  for (const a of body.querySelectorAll("a[data-setup]")) {
    const setup = a.dataset.setup === "backbeat" ? { v: 1, p: { bpm: 100, clickOn: "backbeat" } } : { v: 1, p: { bpm: 120 }, r: { gap: { audible: 2, silent: 2 } }, h: { on: true, form: [["Dm7"], ["G7"], ["Cmaj7"], ["Cmaj7"]] }, b: { on: true }, g: { style: "jazz", kit: "bebop" } };
    a.href = `metronome.html#p=${btoa(JSON.stringify(setup)).replace(/=+$/, "")}`;
  }

  // --- The deck ---
  const root = body.querySelector("#pb-book");
  const parts = html("div", "pb-parts");
  parts.setAttribute("role", "group");
  parts.setAttribute("aria-label", "Parts");
  const list = html("div", "tw-list");
  list.setAttribute("role", "group");
  list.setAttribute("aria-label", "Exercises");
  const card = html("div", "tw-words");
  card.setAttribute("aria-live", "polite");
  const screen = html("figure", "tw-play");
  const under = html("div", "tw-under");
  root.append(parts, list, card, screen, under);

  const p = stage(screen);

  let open = null;
  let chips = new Map();
  const partOf = (id) => PARTS.find((x) => x.ids.includes(id));
  const count = (id) => (done[id] ?? []).filter(Boolean).length;

  function drawTop() {
    const { count: n, all, percent } = progress(done, ORDER);
    const next = nextUp(done, PATH);
    const words = html("div");
    const line = html("p", "", `${n} of ${all} drills done`);
    line.append(html("small", "", next ? `Next: ${nameOf(next)}` : "That's all of them. Now play songs."));
    words.append(line);
    if (next) words.append(button(n ? "Go on" : "Start", () => { pick(next); root.scrollIntoView({ behavior: "smooth" }); }, "btn"));
    top.replaceChildren(ring(percent), words);
    first.replaceChildren(...FIRST.map((id) => {
      const b = button(nameOf(id), () => { pick(id); root.scrollIntoView({ behavior: "smooth" }); });
      b.classList.toggle("done", count(id) === PER_TRICK);
      return b;
    }));
  }
  function drawParts() {
    const mine = partOf(open);
    parts.replaceChildren(...PARTS.map((part) => {
      const b = button(part.name, () => pick(nextUp(done, part.ids) ?? part.ids[0]));
      b.append(html("small", "", `${progress(done, part.ids).percent}% done`));
      b.setAttribute("aria-pressed", String(part === mine));
      return b;
    }));
    chips = new Map(mine.ids.map((id) => [id, button(nameOf(id), () => pick(id))]));
    list.replaceChildren(...chips.values());
    markChips();
  }
  function markChips() {
    for (const [id, chip] of chips) {
      chip.setAttribute("aria-pressed", String(id === open));
      chip.classList.toggle("done", count(id) === PER_TRICK);
    }
  }

  function drill(id, i, title, time) {
    const { text, links } = wordsOf(id, i);
    const row = html("li");
    const tick = button("\u2713", () => {
      const mine = Array.from({ length: PER_TRICK }, (_, k) => done[id]?.[k] || false);
      mine[i] = mine[i] ? false : today();
      done = { ...done, [id]: mine };
      save(done);
      if (!mine[i]) room.forget(id, i);
      room.refresh();
      tick.setAttribute("aria-pressed", String(Boolean(mine[i])));
      drawTop();
      drawParts();
    }, "pb-tick");
    tick.setAttribute("aria-pressed", String(Boolean(done[id]?.[i])));
    tick.setAttribute("aria-label", `${title}: done`);
    const words = html("div");
    const head = html("h4", "", title);
    head.append(html("small", "", time));
    words.append(head, html("p", "", text));
    if (links.length) {
      const line = html("p", "pb-links");
      line.append(...links);
      words.append(line);
    }
    row.append(tick, words);
    return row;
  }

  function pick(id, move = true) {
    const part = partOf(id);
    const changed = part !== partOf(open);
    open = id;
    if (changed) drawParts();
    else markChips();
    // A picked trick goes into the address, so it can be shared and survives a reload. The first one does not.
    if (move) history.replaceState(null, "", `#${id}`);
    if (move) list.scrollTo({ left: chips.get(id).offsetLeft - list.offsetLeft - 20, behavior: "smooth" });

    const w = WORDS[id] ?? {};
    const d = DRILLS[id];
    const title = html("h3", "", nameOf(id));
    title.prepend(html("small", "", `${part.name}, ${part.ids.indexOf(id) + 1} of ${part.ids.length}`));
    card.replaceChildren(title, html("p", "pb-goal", d.goal), ...(w.percent ? [bigMeter(w.percent, w.of)] : []));

    p.show(id);

    const drills = html("ol", "pb-drills");
    drills.append(
      drill(id, 0, "One key", "5 minutes"),
      drill(id, 1, "Twelve keys", "10 minutes"),
      drill(id, 2, "A song", "5 minutes"),
    );
    // The lick book holds lines. Chords have no place in it.
    const keep = [];
    if (lickLink(id)) {
      keep.push(html("p", "pb-keep", "To keep it: "));
      keep[0].append(link("add it to my licks", lickLink(id)), ". The lick book brings it back after some days, and the band calls for it while you play a song.");
    }
    const src = html("p", "pb-src", "Where I took this from: ");
    sourcesOf(id).forEach(([name, href], k) => src.append(k ? ", " : "", link(name, href)));
    const at = ORDER.indexOf(id);
    const after = ORDER[(at + 1) % ORDER.length];
    const next = button(`Next: ${nameOf(after)}`, () => { pick(after); if (root.getBoundingClientRect().top < 0) root.scrollIntoView({ behavior: "smooth" }); }, "btn");
    under.replaceChildren(drills, ...keep, src, next);
  }

  const room = lead(body.querySelector("#pb-room"), {
    path: PATH,
    getDone: () => done,
    wordsOf,
    stage,
    today,
    tick(id, i) {
      if (done[id]?.[i]) return;
      done = { ...done, [id]: Array.from({ length: PER_TRICK }, (_, k) => (k === i ? today() : done[id]?.[k] || false)) };
      save(done);
      drawTop();
      pick(open, false);
      drawParts();
    },
  });

  // post.html?slug=practice#halfstep opens that trick. The cookbook links here like that.
  const asked = decodeURIComponent(location.hash.slice(1));
  drawTop();
  if (DRILLS[asked]) {
    pick(asked, false);
    requestAnimationFrame(() => root.scrollIntoView());
  } else pick(nextUp(done, PATH) ?? PATH[0], false);
}
