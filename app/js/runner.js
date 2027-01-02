// Leads through the steps of a track or a practice, one at a time, and says at the end how it went. Browser only.
import { h, icon, sheet } from "./dom.js?v=20270102c";
import { cat } from "./art.js?v=20270102c";
import { cardView, quizView, orderView, listenView } from "./askview.js?v=20270102c";
import { findView, alongView, rhythmView, echoView, soloView } from "./playview.js?v=20270102c";
import { used, paced, practised, finished, pointsFor, starsFor, streak, today } from "./state.js?v=20270102c";
import * as band from "./band.js?v=20270102c";
import { closeMicrophone } from "./input.js?v=20270102c";
import { tapes } from "./store.js?v=20270102c";

const VIEWS = { card: cardView, quiz: quizView, order: orderView, listen: listenView, find: findView, along: alongView, rhythm: rhythmView, echo: echoView, solo: soloView };

/**
 * `track`: its key when it is one of a tune. `tune`: the tune whose tempo follows the player. `leave(next)` closes the
 * runner. `after`: what comes next, { name, go }.
 */
export function run(root, { title, steps: first, track = "", tune = "", store, leave, after = null }) {
  const steps = first.map((s) => ({ ...s }));
  const scores = [];
  const told = []; // { skill, score }
  let at = 0;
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
    if (e.key === "Enter" && !e.target.closest("button")) foot.querySelector(".primary:not([disabled])")?.click();
    else keys?.(e.key);
  };
  addEventListener("keydown", onKey);
  const hidden = () => (document.hidden ? count() : (since = performance.now()));
  document.addEventListener("visibilitychange", hidden);

  const go = {
    foot: (...kids) => foot.replaceChildren(...kids),
    clear() {
      verdict.replaceChildren();
      el.dataset.verdict = "";
    },
    verdict(ok, head, text) {
      el.dataset.verdict = ok ? "ok" : "no";
      verdict.replaceChildren(cat(ok ? "glad" : "hm"), h("div", {}, h("b", {}, head), text ? h("p", {}, text) : null));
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
        if (step.t === "along" && tune) store.set(paced(store.get(), tune, score));
        // A wrong answer comes back once, at the end.
        if (score < 0.5 && step.t === "quiz" && !step.again) steps.push({ ...step, options: [...step.options].reverse(), again: true });
      }
      at++;
      show();
    },
  };
  function tidy() {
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
    main.focus({ preventScroll: true });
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
    sheet("Stop here?", (shut) => h("div.picks", {}, h("p", {}, "Your minutes count. The track starts from the beginning next time."), h("button.primary", { onclick: () => {
      count();
      store.set(practised(store.get(), today(), { xp: Math.min(10, at), sec: Math.round(sec) }));
      shut();
      close();
    } }, "Stop for now"), h("button.second", { onclick: shut }, "Keep going")));
  }

  function finish() {
    count();
    const day = today();
    const score = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 1;
    const xp = track || scores.length ? pointsFor(score) : 5;
    const stars = starsFor(score);
    const before = streak(store.get().days, day);
    let s = practised(store.get(), day, { xp, sec: Math.round(sec), track: true });
    if (track) s = finished(s, track, score, day);
    store.set(s);
    const now = streak(s.days, day);
    const goal = (s.profile?.goal ?? 10) * 60;
    const done = s.days[day].sec;
    const weak = told.filter((t) => t.score < 0.8 && t.step.t !== "quiz").sort((a, b) => a.score - b.score)[0] ?? told.filter((t) => t.score < 0.8)[0];
    const passed = stars > 0;
    bar.style.width = "100%";
    main.className = "step step-end";
    band.chime("done");
    main.replaceChildren(
      cat(passed ? "glad" : "calm"),
      h("h1", {}, passed ? `${title}: done` : `${title}: not there yet`),
      h("div.stars", { role: "img", "aria-label": `${stars} of 3 stars` }, [1, 2, 3].map((i) => h(`span${i <= stars ? ".on" : ""}`, {}, icon("star")))),
      h("dl.facts", {},
        h("div", {}, h("dt", {}, "Right"), h("dd", {}, `${Math.round(score * 100)}%`)),
        h("div", {}, h("dt", {}, "Points"), h("dd", {}, `+${xp}`)),
        h("div", {}, h("dt", {}, "Today"), h("dd", {}, `${Math.max(1, Math.round(done / 60))} of ${goal / 60} min`))),
      h("p.lead", {}, !before.today ? (now.n === 1 ? "Day 1. Come back tomorrow and it is a run." : `${now.n} days in a row.`) : done >= goal && done - sec < goal ? "That is your goal for today." : ""),
      weak ? h("p.lead", {}, `To work on: ${weak.step.title ?? weak.step.q ?? "finding the notes"}${/[.?!]$/.test(weak.step.title ?? weak.step.q ?? "") ? "" : "."}`) : "",
    );
    go.foot(...(passed && after ? [h("button.second", { onclick: () => close() }, "Done for now"), h("button.primary", { onclick: () => close(after.go) }, `Next: ${after.name}`)] : passed ? [h("button.primary", { onclick: () => close() }, "Done")] : [h("button.second", { onclick: () => close() }, "Done for now"), h("button.primary", { onclick: () => {
      steps.splice(0, steps.length, ...first.map((x) => ({ ...x })));
      scores.length = told.length = at = 0;
      sec = 0;
      show();
    } }, "Play it again")]));
  }
  show();
  return { close };
}
