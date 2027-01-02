// Leads through the steps of a track or a practice, one at a time, and says at the end how it went. Browser only.
import { h, icon, sheet } from "./dom.js?v=20270102d";
import { cat } from "./art.js?v=20270102d";
import { cardView, quizView, orderView, listenView } from "./askview.js?v=20270102d";
import { findView, alongView, rhythmView, echoView, soloView } from "./playview.js?v=20270102d";
import { used, paced, practised, finished, pointsFor, starsFor, streak, today, week, rank, xpOf } from "./state.js?v=20270102d";
import * as band from "./band.js?v=20270102d";
import { closeMicrophone } from "./input.js?v=20270102d";
import { tapes } from "./store.js?v=20270102d";

/** A track that was left in the middle goes on from there, on the same day or the next. */
const resume = {
  key: "sitin.resume",
  read(track) {
    try {
      const r = JSON.parse(localStorage.getItem(this.key));
      return r.track === track && r.v === import.meta.url && Date.now() - r.time < 36 * 3600e3 && r.at < r.steps.length ? r : null;
    } catch {
      return null;
    }
  },
  write(r) {
    try {
      localStorage.setItem(this.key, JSON.stringify({ ...r, v: import.meta.url, time: Date.now() }));
    } catch {}
  },
  drop() {
    try {
      localStorage.removeItem(this.key);
    } catch {}
  },
};
const VIEWS = { card: cardView, quiz: quizView, order: orderView, listen: listenView, find: findView, along: alongView, rhythm: rhythmView, echo: echoView, solo: soloView };

/** What to work on, in the words of a player. */
function weakWords(skill, step) {
  const [a, b] = skill.split(":");
  if (a === "form") return "the order of the chords";
  if (a === "line") return "playing phrases without the notes on the screen";
  if (a === "ear") return b === "kind" ? "hearing what kind of chord it is" : "hearing one note of a chord";
  if (a === "time") return `the rhythm "${step.title}"`;
  if (a === "solo") return "the notes you land on when the chord changes";
  return { root: "the roots", third: "the 3rds", seventh: "the 7ths", voice: "the voice that moves by small steps" }[a === "play" ? b : a] ?? "finding the notes";
}
/**
 * `track`: its key when it is one of a tune. `tune`: the tune whose tempo follows the player. `leave(next)` closes the
 * runner. `after`: what comes next, { name, go }.
 */
export function run(root, { title, steps: first, track = "", tune = "", store, leave, after = null, prize = null }) {
  const free = store.get().settings.free;
  const kept = track ? resume.read(track) : null;
  // Hands free there are only steps that an instrument can answer.
  const own = free ? first.filter((s) => !["quiz", "order"].includes(s.t)) : first;
  const steps = kept?.steps ?? (own.length ? own : first).map((s) => ({ ...s }));
  const scores = [...(kept?.scores ?? [])];
  const told = []; // { skill, score }
  let at = kept?.at ?? 0;
  const save = () => track && at > 0 && at < steps.length && resume.write({ track, at, steps, scores });
  let leaving = null;
  let keys = null;
  let since = performance.now();
  let sec = 0;
  const bar = h("i");
  const main = h("main.step", { tabindex: "-1" });
  const verdict = h("div.verdict", { role: "status" });
  const foot = h("div.foot-in");
  const el = h("div.run", {}, h("header.run-top", {}, h("button.round", { "aria-label": "Leave", onclick: quit }, icon("close")), h("div.progress", { role: "progressbar", "aria-label": "Progress", "aria-valuemin": "0", "aria-valuemax": "100" }, bar)), main, h("footer.foot", {}, verdict, foot));
  root.replaceChildren(el);
  document.body.classList.add("running");

  // Time counts while the page is open and something happens: a phone that lies in a corner does not practise.
  const count = () => {
    const t = performance.now();
    sec += Math.min(90, (t - since) / 1000);
    since = t;
  };
  const clock = setInterval(() => !document.hidden && (band.playing() ? count() : 0), 5000);
  el.addEventListener("pointerdown", count);
  const onKey = (e) => {
    if (e.target.closest?.("dialog")) return;
    if (["Enter", "PageDown", "ArrowRight"].includes(e.key) && !e.target.closest("button")) foot.querySelector(".primary:not([disabled])")?.click();
    else keys?.(e.key);
  };
  addEventListener("keydown", onKey);
  const hidden = () => (document.hidden ? count() : (since = performance.now()));
  document.addEventListener("visibilitychange", hidden);

  // Hands free: the next button is pressed by itself after a while. The seconds show on the button.
  let wait = 0;
  const calmDown = () => clearInterval(wait);
  function soon(sec, which = ".primary") {
    calmDown();
    const b = foot.querySelector(which);
    if (!b) return;
    const text = b.textContent;
    let left = sec;
    b.textContent = `${text} (${left})`;
    wait = setInterval(() => {
      if (!b.isConnected || document.querySelector("dialog[open]")) return calmDown();
      b.textContent = `${text} (${--left})`;
      if (left <= 0) calmDown(), b.click();
    }, 1000);
  }
  let hits = 0;
  let quiet = 0;
  const autoStart = () => steps[at].t !== "listen" && soon(steps[at].t === "card" ? 12 : 5);

  const go = {
    live: (on) => el.classList.toggle("live", on),
    foot: (...kids) => foot.replaceChildren(...kids),
    clear() {
      verdict.replaceChildren();
      el.dataset.verdict = "";
    },
    /** `silent`: nothing was played. Hands free that is one more try, and after two the app waits for the player. */
    verdict(ok, head, text, silent = false) {
      el.classList.remove("live");
      el.dataset.verdict = ok === "mid" ? "mid" : ok ? "ok" : "no";
      hits = ok === true ? hits + 1 : 0;
      quiet = silent ? quiet + 1 : 0;
      if (free && quiet < 2) setTimeout(() => soon(7, silent ? ".second" : ".primary"));
      setTimeout(() => foot.querySelector(".primary")?.focus({ preventScroll: true }));
      // What went wrong comes into view: on a small screen the answer covers part of it.
      setTimeout(() => el.querySelector(".step .chart [data-mark=wrong], .step .chart [data-mark=missed]")?.scrollIntoView({ block: "nearest" }));
      verdict.replaceChildren(cat(ok === "mid" ? "calm" : ok ? "glad" : "hm"), h("div", {}, h("b", {}, head), hits > 2 ? h("span.combo", {}, `${hits} in a row`) : null, text ? h("p", {}, text) : null));
    },
    keys: (f) => (keys = f),
    leave: (f) => (leaving = f),
    next(score) {
      count();
      const step = steps[at];
      if (score !== null) {
        // What is played counts more than a question.
        if (!step.again) scores.push(...Array(step.t === "quiz" ? 1 : 3).fill(score));
        if (step.skill) {
          store.set(used(store.get(), step.skill, score, today()));
          told.push({ skill: step.skill, score, step });
        }
        // After a hard run the next one is no faster.
        if (step.t === "along" && score < 0.8) for (const x of steps.slice(at + 1)) if (x.t === "along") x.bpm = Math.min(x.bpm, step.bpm);
        if (step.t === "along" && tune) store.set(paced(store.get(), tune, score));
        // A wrong answer comes back once, at the end.
        if (score < 0.5 && step.t === "quiz" && !step.again) steps.push({ ...step, options: [...step.options].reverse(), again: true });
      }
      at++;
      show();
    },
  };
  function tidy() {
    calmDown();
    go.live(false);
    leaving?.();
    leaving = keys = null;
    band.stop();
    band.hush();
    go.clear();
  }
  function show() {
    tidy();
    const share = Math.round((at / steps.length) * 100);
    bar.style.width = `${share}%`;
    bar.parentElement.setAttribute("aria-valuenow", String(share));
    if (at >= steps.length) return finish();
    main.replaceChildren();
    main.className = `step step-${steps[at].t}`;
    if (steps[at].again) main.append(h("p.again", {}, "One more time"));
    VIEWS[steps[at].t](main, steps[at], go, store, { keep });
    save();
    if (free) autoStart();
    // With a keyboard the first thing to press is ready. Nothing is ringed for a finger or a mouse.
    (main.querySelector(".options button, .order-tiles button, .ask-big ~ .pad button") ?? foot.querySelector(".primary:not([disabled])") ?? main).focus({ preventScroll: true });
    main.scrollTo(0, 0);
  }
  /** A solo is kept with its sound, so a player can hear a year of them. */
  async function keep({ step, tape, sec: long, inside }) {
    const id = `take-${Date.now()}`;
    let sound = false;
    if (tape) {
      try {
        await tapes.put(id, tape);
        sound = true;
      } catch {}
    }
    const s = store.get();
    store.set({ ...s, takes: [...s.takes, { id, tune: step.tune, name: step.name, day: today(), sec: long, sound, inside, bpm: step.bpm }] });
  }
  function close(next) {
    tidy();
    clearInterval(clock);
    removeEventListener("keydown", onKey);
    document.removeEventListener("visibilitychange", hidden);
    closeMicrophone();
    document.body.classList.remove("running");
    leave(next);
  }
  function quit() {
    if (at === 0 || at >= steps.length) return close();
    band.stop();
    sheet("Stop here?", (shut) => h("div.picks", {}, h("p", {}, track ? "Your minutes count, and the track goes on from here next time." : "Your minutes count."), h("button.primary", { onclick: () => {
      count();
      // A day counts when something was answered or played.
      const did = scores.length - (kept?.scores.length ?? 0);
      store.set(practised(store.get(), today(), { xp: Math.min(10, did), sec: did ? Math.round(sec) : 0 }));
      shut();
      close();
    } }, "Stop for now"), h("button.second", { onclick: shut }, "Keep going")));
  }

  function finish() {
    count();
    resume.drop();
    const day = today();
    const score = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 1;
    const xp = track || scores.length ? pointsFor(score) : 5;
    // The first week is for getting to know a tune: whoever plays a track to its end has done it.
    const least = /\/(meet|melody|roots)$/.test(track) ? 1 : 0;
    const stars = Math.max(least, starsFor(score));
    const before = streak(store.get().days, day);
    let s = practised(store.get(), day, { xp, sec: Math.round(sec), track: true });
    if (track) s = finished(s, track, score, day, least);
    store.set(s);
    const now = streak(s.days, day);
    const goal = (s.profile?.goal ?? 10) * 60;
    const done = s.days[day].sec;
    const was = rank(xpOf(s) - xp);
    const level = rank(xpOf(s));
    const weak = told.filter((t) => t.score < 0.8 && t.step.t !== "quiz").sort((a, b) => a.score - b.score)[0] ?? told.filter((t) => t.score < 0.8)[0];
    const passed = stars > 0;
    bar.style.width = "100%";
    main.className = "step step-end";
    band.chime("done");
    main.replaceChildren(
      cat(passed ? "glad" : "calm"),
      h("h1", {}, passed ? `${title}: done` : `${title}: not there yet`),
      h("div.stars", { role: "img", "aria-label": `${stars} of 3 stars` }, [1, 2, 3].map((i) => h(`span${i <= stars ? ".on" : ""}`, {}, icon("star")))),
      !before.today ? h("div.week.big", { "aria-hidden": "true" }, week(s.days, day).map((d, i) => h(`i${d.on ? ".on" : ""}${i === 6 ? ".now" : ""}`, {}, d.letter))) : "",
      level.name !== was.name ? h("p.rank", {}, h("small", {}, "New rank"), h("b", {}, level.name)) : "",
      h("dl.facts", {},
        ...(steps.every((x) => x.t === "solo") ? [] : [h("div", {}, h("dt", {}, "Right"), h("dd", {}, `${Math.round(score * 100)}%`))]),
        h("div", {}, h("dt", {}, "Points"), h("dd", {}, `+${xp}`)),
        h("div", {}, h("dt", {}, "Today"), h("dd", {}, `${Math.max(1, Math.round(done / 60))} of ${goal / 60} min`))),
      h("p.lead", {}, !before.today ? (now.n === 1 ? "First day done. Play tomorrow too and you have two in a row." : `${now.n} days in a row!`) : done >= goal && done - sec < goal ? "That is your goal for today." : ""),
passed && prize ? prize() : "",
      level.next ? h("p.lead", {}, `${level.left} more points to your next rank: ${level.next}.`) : "",
      stars && stars < 3 ? h("p.note", {}, `${["", "Two stars from 80%", "Three stars from 95%"][stars]}. Play it again any time.`) : "",
      weak && weak.score < 0.8 ? h("p.lead", {}, `Still to work on: ${weakWords(weak.skill, weak.step)}.`) : "",
    );
    go.foot(...(passed && after ? [h("button.second", { onclick: () => close() }, "Done for now"), h("button.primary", { onclick: () => close(after.go) }, `Next: ${after.name}`)] : passed ? [h("button.primary", { onclick: () => close() }, "Done")] : [h("button.second", { onclick: () => close() }, "Done for now"), h("button.primary", { onclick: () => {
      steps.splice(0, steps.length, ...first.map((x) => ({ ...x })));
      scores.length = told.length = at = 0;
      sec = 0;
      show();
    } }, "Play it again")]));
    if (free && quiet < 2 && passed) soon(12);
  }
  show();
  return { close };
}
