// One step of the path, over the chart of its song: what to do, the button that starts it, and how it went. Browser only.
import { STEPS, TUNES, ENOUGH, tuneOf, nextStep, pass, practised, hear, checkRoots, listed } from "./path.js?v=20270102b";
import { parseChord } from "../metronome/chords.js?v=20270102b";
import { el } from "./draw.js?v=20270102b";

const $ = (id) => document.getElementById(id);
const button = (text, press) => {
  const b = el("button", "btn", text);
  b.type = "button";
  b.addEventListener("click", press);
  return b;
};
const away = (text, href) => Object.assign(el("a", "btn", text), { href, target: "_blank", rel: "noopener" });

/**
 * `path` keeps what is passed (today.js), `playRoots` starts the band without its bass, `openPanel` opens a panel beside
 * the chart, and `changed` is called when the marks on the chart are others.
 */
export function createGuide({ desk, path, go, openPanel, playRoots, changed }) {
  let song = null;
  let step = null;
  let told = null; // how the last try went: { text, more, passed }
  let marks = new Map(); // bar on the chart: were its roots there
  const box = $("guide");
  const is = (id) => step?.id === id;

  function done(by) {
    path.set(pass(path.get(), song, step.id, path.today(), by));
  }
  /** The way to say that the page heard it wrong, or that this was no news. */
  const own = (text) =>
    button(text, () => {
      desk.stop();
      done("me");
      told = { text: "Good. This step is done.", passed: true };
      draw();
    });

  const body = {
    listen() {
      const list = el("ul", "records");
      const { heard } = tuneOf(path.get(), song);
      const tune = TUNES[song];
      for (const r of tune.records) {
        const q = encodeURIComponent(`${tune.name} ${r.who.replace(" with ", " ").replace(" and ", " ")} ${r.record}`);
        const what = el("div", "what");
        what.append(el("b", "", r.who), el("small", "", `${r.record}, ${r.year}`), el("span", "", r.ear));
        const tick = Object.assign(el("input"), { type: "checkbox", checked: heard.includes(r.id) });
        const label = el("label", "everywhere");
        label.append(tick, "Heard it");
        tick.addEventListener("change", () => {
          path.set(hear(path.get(), song, r.id, tick.checked));
          const all = tune.records.every((x) => tuneOf(path.get(), song).heard.includes(x.id));
          if (all) done("me");
          else if (tick.checked) path.set(practised(path.get(), path.today()));
          told = all ? { text: "Three players, one tune. This step is done.", passed: true } : null;
          draw();
          box.querySelectorAll(".records input")[tune.records.indexOf(r)]?.focus({ preventScroll: true });
        });
        const links = el("div", "line");
        links.append(away("Spotify", `https://open.spotify.com/search/${q}`), away("YouTube", `https://www.youtube.com/results?search_query=${q}`), label);
        const li = el("li");
        li.append(what, links);
        list.append(li);
      }
      return [el("p", "", "Listen to all three, whole. Follow the chart below while they play. Some play it in another key."), list];
    },
    melody() {
      const hidden = document.body.classList.contains("no-chart");
      const row = el("div", "line");
      const hide = button(hidden ? "Show the chart" : "Hide the chart", () => {
        document.body.classList.toggle("no-chart");
        draw();
        box.querySelector("[aria-pressed]").focus({ preventScroll: true });
      });
      hide.setAttribute("aria-pressed", String(hidden));
      row.append(button("Open your recording", () => openPanel("solos")), hide, own("I played it without the chart"));
      return [
        el("p", "", "Sing the melody with a record until you need no help. Then find it on the neck, one part at a time: a letter on the chart repeats its part. At the end, hide the chart and play all of it with the band."),
        el("p", "note", "This page has no notes of the melody, so you are the judge here."),
        row,
      ];
    },
    form() {
      const row = el("div", "line");
      row.append(button(told ? "Try again" : "Start", () => $("form-go").click()));
      if (told && !told.passed) row.append(own("I hear it, go on"));
      return [el("p", "", "The chart hides and the band plays the song twice. Tap when a new part starts, and at each new top."), row];
    },
    roots() {
      const row = el("div", "line");
      const go = button(told ? "Try again" : "Start", async () => {
        if (!desk.playing) go.disabled = true;
        await playRoots();
        go.disabled = false;
      });
      row.append(go);
      if (told && !told.passed) row.append(own("I played it right"));
      return [el("p", "", "The bass player of the band rests, and you take over. Play the root when each chord starts, once through the song. Any octave is fine. Make it slower with the minus at the bottom if you like."), el("p", "note", "The page listens through the microphone. The sound stays on this device."), row];
    },
  };

  function draw() {
    box.hidden = !step;
    if (!step) return box.replaceChildren();
    const at = STEPS.indexOf(step);
    const title = el("h2", "", step.name);
    title.id = "guide-name";
    const passed = tuneOf(path.get(), song).passed[step.id];
    const parts = [el("p", "kicker", `Step ${at + 1} of ${STEPS.length}${passed ? ", done" : ""}`), title, ...body[step.id]()];
    const say = el("div");
    say.setAttribute("role", "status");
    if (told) {
      say.append(el("p", "told", told.text));
      if (told.more) say.append(el("p", "plain", told.more));
    }
    parts.push(say);
    if (passed) {
      const next = nextStep(path.get(), song);
      const row = el("div", "line");
      if (next) row.append(button(`Next: ${next.name}`, () => go(song, next.id)));
      row.append(button("Back to Today", () => go("today")));
      parts.push(row);
    }
    return box.replaceChildren(...parts);
  }
  /** A try is over: it counts for the day, and passes the step when it was good. */
  function tell(result) {
    if (result.passed) done("ear");
    else if (result.counts) path.set(practised(path.get(), path.today()));
    told = result;
    draw();
    box.scrollIntoView({ block: "nearest" });
  }

  return {
    get step() {
      return step?.id ?? "";
    },
    get marks() {
      return marks;
    },
    show(next, id = "") {
      const s = next && path.has(next.id) ? STEPS.find((x) => x.id === id) ?? null : null;
      if (s !== step || next?.id !== song) {
        told = null;
        marks = new Map();
        document.body.classList.remove("no-chart");
      }
      song = next?.id ?? null;
      step = s;
      draw();
    },
    /** The band starts: what was said about the last try goes. */
    starts() {
      if (!step || (!told && !marks.size)) return;
      if (is("form") || is("roots")) told = null;
      marks = new Map();
      draw();
    },
    formDone({ marks: all, extra }) {
      if (!is("form")) return;
      const right = all.filter((m) => m.verdict === "right").length;
      const passed = right === all.length && !extra;
      const off = all.filter((m) => m.verdict !== "right").map((m) => `${m.label === "Top" ? "the next top" : m.label} in chorus ${m.chorus + 1}`);
      tell({
        passed,
        counts: true,
        text: passed ? "You hear this form. This step is done." : `${right} of ${all.length} in the right place.`,
        more: passed ? "" : [off.length ? `Listen again for ${listed(off.slice(0, 3))}.` : "", extra ? `${extra} ${extra === 1 ? "tap was" : "taps were"} not near a new part.` : ""].filter(Boolean).join(" "),
      });
    },
    rootsDone(notes, { form, beats, countIn, end }) {
      if (!is("roots")) return;
      const read = notes.filter((n) => Number.isFinite(n.midi));
      const r = checkRoots(read, { form, beats, countIn, end, rootOf: (c) => parseChord(c)?.root });
      const n = r.chords.length;
      if (r.heard < 3) {
        tell({ text: "The page heard almost nothing.", more: "Is the right microphone on, and is the guitar loud enough?" });
        return;
      }
      marks = new Map();
      for (const c of r.chords) if (c.reached) marks.set(c.bar, (marks.get(c.bar) ?? true) && c.right);
      const off = [...marks].filter(([, ok]) => !ok).map(([bar]) => bar + 1);
      const where = off.length > 6 ? "The marks on the chart show where." : off.length ? `Look at ${off.length === 1 ? "bar" : "bars"} ${listed(off)}.` : "";
      tell({
        passed: r.passed,
        counts: true,
        text: r.passed ? `${r.right} of ${n} roots. This step is done.` : `${r.right} of ${n} roots. You need ${Math.ceil(ENOUGH * n)}.`,
        more: [r.chords.every((c) => c.reached) ? "" : "You stopped before the end.", where].filter(Boolean).join(" "),
      });
      changed();
    },
  };
}
