// The page Today: the days in a row, the step that comes now, and the path of the tune. It also keeps the path on this device.
import { STEPS, LATER, TUNES, FIRST, cleanPath, tuneOf, nextStep, streak, week } from "./path.js?v=20270102b";
import { el } from "./draw.js?v=20270102b";

const KEY = "adelPath";
const $ = (id) => document.getElementById(id);
const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
};
let kept = cleanPath(read(KEY));

/** What the person did on the path. */
export const path = {
  has: (song) => Object.hasOwn(TUNES, song),
  get: () => kept,
  set(next) {
    kept = next;
    try {
      localStorage.setItem(KEY, JSON.stringify(kept));
    } catch {
      /* storage blocked: it lasts until the page closes */
    }
  },
  /** The day where the person is, not in London. */
  today: () => new Date().toLocaleDateString("sv"),
};

const link = (cls, text, href) => Object.assign(el("a", cls, text), { href });
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function showToday() {
  const song = FIRST;
  const tune = TUNES[song];
  const day = path.today();
  const chops = read("adelChopsSessions")?.days;
  const days = [...kept.days, ...(Array.isArray(chops) ? chops : [])];
  const row = streak(days, day);
  const on = week(days, day);
  $("streak").textContent = row.n ? `${plural(row.n, "day")} in a row. ${on[6].on ? "Today is done." : "Today is still open."} ${row.free ? `${plural(row.free, "day")} off left this month.` : "No days off left this month."}` : "Start your row today.";
  $("days").replaceChildren(
    ...on.map((d, i) => {
      const li = el("li", `${d.on ? "on" : ""}${i === 6 ? " last" : ""}`, d.letter);
      li.setAttribute("aria-label", `${i === 6 ? "Today" : d.day}: ${d.on ? "practised" : "no practice"}`);
      return li;
    }),
  );
  const { passed } = tuneOf(kept, song);
  const next = nextStep(kept, song);
  const at = STEPS.indexOf(next);
  const title = el("h2", "", next ? next.name : "You know the song");
  title.id = "today-step";
  $("today-now").replaceChildren(
    el("p", "kicker", next ? `${tune.name}, step ${at + 1} of ${STEPS.length}` : `${tune.name}, week 1 is done`),
    title,
    el("p", "", next ? next.does : "Play it once more with the band to keep it, or do a step again."),
    link("btn go", next ? "Start" : "Play the song", next ? `#${song}/${next.id}` : `#${song}`),
  );
  $("today-week").textContent = "Week 1: know the song";
  $("today-steps").replaceChildren(
    ...STEPS.map((s, i) => {
      const was = passed[s.id];
      const a = link(was ? "done" : "", "", `#${song}/${s.id}`);
      const words = el("span");
      words.append(el("b", "", s.name), el("small", "", s.does));
      a.append(el("span", "mark", was ? "✓" : String(i + 1)), words, el("small", "", was ? (was.by === "ear" ? "Heard by the page" : "You said so") : s === next ? "Now" : ""));
      const li = el("li");
      li.append(a);
      return li;
    }),
  );
  $("today-later").replaceChildren(
    ...LATER.map((t) => el("p", "", `${t}. Not here yet.`)),
    link("chops", "More time? Practise your Chops", "post.html?slug=practice"),
  );
}
