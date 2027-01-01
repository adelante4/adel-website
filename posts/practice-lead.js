// The part of Chops that leads through a practice: pick the minutes, one drill at a time with a clock, and how it went. The choices are in practice-session.js.
import { DRILLS, nameOf } from "./practice-drills.js";
import { GAPS, MINUTES, WHY, cleanDays, cleanLog, clock, inARow, keyOf, logged, plan, week, withDay } from "./practice-session.js";
import { button, html } from "./twinkle-player.js";

const STORE = "adelChopsSessions";
const MODES = ["Answer", "12 keys", "Listen"];
const STAGES = ["One key", "Twelve keys", "A song"];

function load() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(STORE) ?? "null"); } catch {}
  return { log: cleanLog(raw?.log), days: cleanDays(raw?.days), minutes: MINUTES.includes(raw?.minutes) ? raw.minutes : 10, open: cleanOpen(raw?.open) };
}
// A practice that was left in the middle: the page was closed, or the phone took the tab away.
function cleanOpen(raw) {
  const ok = (s) => s && Object.hasOwn(DRILLS, s.id) && [0, 1, 2].includes(s.i) && s.minutes > 0 && s.why in WHY;
  return Array.isArray(raw?.steps) && raw.steps.length && raw.steps.every(ok) && raw.steps[raw.at] && typeof raw.day === "string"
    ? { day: raw.day, steps: raw.steps, at: raw.at, left: Number(raw.left) || 0, spent: Number(raw.spent) || 0 } : null;
}

/**
 * root     where it goes
 * path     the ids in the order the book teaches them
 * getDone  the ticks of the page
 * tick     (id, i) ticks a drill
 * wordsOf  (id, i) gives { text, links }
 * stage    (holder, onBar) makes a player for an exercise: { show(id, mode), stop() }
 */
export function lead(root, { path, getDone, tick, wordsOf, stage, today }) {
  const state = load();
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* storage blocked: it lasts until the page closes */ } };
  let run = null;
  let timer = 0;
  let band = null;

  // The screen of a phone stays on while the clock runs.
  let awake = null;
  const wake = async () => { try { awake ??= (await navigator.wakeLock?.request("screen")) ?? null; awake?.addEventListener("release", () => { awake = null; }); } catch {} };
  const sleep = () => { awake?.release().catch(() => {}); awake = null; };
  document.addEventListener("visibilitychange", () => { if (run?.since && document.visibilityState === "visible") wake(); });

  const top = () => root.scrollIntoView({ behavior: "smooth" });
  const draw = (...parts) => root.replaceChildren(...parts.filter(Boolean));
  const stepName = ({ id, i }) => {
    const line = html("span", "", nameOf(id));
    line.append(html("small", "", STAGES[i]));
    return line;
  };

  function weekRow() {
    const row = html("div", "pb-week");
    const days = week(state.days, today());
    for (const { letter, on } of days) row.append(html("i", on ? "on" : "", letter));
    const n = inARow(state.days, today());
    const count = days.filter((d) => d.on).length;
    row.append(html("span", "", n > 1 ? `${n} days in a row` : `${count} of the last 7 days`));
    return row;
  }

  // --- Before ---
  function before() {
    const left = state.open?.day === today() ? state.open : null;
    const pick = html("div", "pb-minutes");
    pick.setAttribute("role", "group");
    pick.setAttribute("aria-label", "Minutes");
    for (const m of MINUTES) {
      const b = button(`${m} min`, () => { state.minutes = m; save(); before(); root.querySelector('.pb-minutes [aria-pressed="true"]').focus({ preventScroll: true }); });
      b.setAttribute("aria-pressed", String(m === state.minutes));
      pick.append(b);
    }
    const steps = plan(state.minutes, { done: getDone(), log: state.log, path, day: today() });
    const list = html("ol", "pb-plan");
    for (const s of steps) {
      const row = html("li");
      row.append(html("b", "", `${s.minutes} min`), stepName(s), html("em", "", WHY[s.why]));
      list.append(row);
    }
    const go = html("div", "pb-go");
    go.append(button(`Practice for ${state.minutes} minutes`, () => begin({ day: today(), steps, at: 0, left: steps[0].minutes * 60, spent: 0 }), "btn pb-main"));
    if (left) go.append(button("Go on where you stopped", () => begin(left), "btn"));
    draw(pick, list, go, state.days.length ? weekRow() : null);
  }

  // --- One drill at a time ---
  function begin(from) {
    run = { ...from, results: [] };
    state.open = from;
    save();
    step();
    top();
  }
  const used = () => (run.since ? (Date.now() - run.since) / 1000 : 0);
  const leftNow = () => run.left - used();
  function hold() {
    const s = used();
    run.left -= s;
    run.spent += s;
    run.since = null;
  }
  function keep() {
    state.open = { day: run.day, steps: run.steps, at: run.at, left: leftNow(), spent: run.spent + used() };
    save();
  }
  function step() {
    const s = run.steps[run.at];
    clearInterval(timer);
    band?.stop();
    run.over = false;
    const head = html("div", "pb-head");
    const bar = html("div", "pb-steps");
    run.steps.forEach((x, k) => {
      const i = html("i", k < run.at ? "on" : "");
      i.style.flex = `${x.minutes} 1 0`;
      bar.append(i);
    });
    const time = html("b", "pb-clock", clock(Math.ceil(run.left)));
    time.setAttribute("role", "timer");
    const pause = button("Pause", () => {
      if (run.since) { hold(); keep(); band.stop(); sleep(); pause.textContent = "Go on"; } else { run.since = Date.now(); wake(); pause.textContent = "Pause"; }
    }, "btn");
    const close = button("Stop here", finish, "btn");
    head.append(time, pause, close);

    const title = html("h3", "", nameOf(s.id));
    title.tabIndex = -1;
    title.prepend(html("small", "", `Drill ${run.at + 1} of ${run.steps.length}. ${WHY[s.why]}.`));
    const { text, links } = wordsOf(s.id, s.i);
    const words = html("div", "tw-words");
    words.append(title, html("p", "pb-goal", STAGES[s.i]), html("p", "", text));
    if (links.length) {
      const line = html("p", "pb-links");
      // The clock goes on here, so these open beside the page.
      for (const a of links) { a.target = "_blank"; a.rel = "noopener"; a.addEventListener("click", () => band.stop()); }
      line.append(...links);
      words.append(line);
    }

    const over = html("p", "pb-over", "");
    over.setAttribute("aria-live", "polite");
    const ask = html("div", "pb-ask");
    ask.append(button("That went well", () => rate(true), "btn"), button("Not yet", () => rate(false), "btn"), button("Skip", () => rate(null), "pb-skip"));
    const screen = html("figure", "tw-play");
    draw(bar, head, words, screen, over, ask);
    // When the time is over, the band stops by itself at the end of its round. That is the sign for somebody who looks at the strings.
    band = stage(screen, (round) => { if (run?.over && round) band.stop(); });
    band.show(s.id, MODES[s.i]);

    run.since = Date.now();
    wake();
    const fill = bar.children[run.at];
    let kept = 0;
    const look = () => {
      const left = leftNow();
      time.textContent = clock(Math.ceil(left));
      const part = Math.min(100, 100 - (100 * left) / (s.minutes * 60));
      fill.style.background = `linear-gradient(to right, var(--accent) ${part}%, #dededa ${part}%)`;
      if (left <= 0 && !run.over) {
        run.over = true;
        over.textContent = "Time's up. How did it go?";
      }
      // Behind another page nothing draws, so the end of the round never comes.
      if (run.over && document.hidden) band.stop();
      // A note of where you are, every five seconds.
      if (run.since && Date.now() - kept > 5000) { kept = Date.now(); keep(); }
    };
    look();
    timer = setInterval(look, 250);
    title.focus({ preventScroll: true });
  }
  function rate(good) {
    const s = run.steps[run.at];
    if (run.since) hold();
    if (good !== null) {
      state.log = logged(state.log, s, good, today());
      state.days = withDay(state.days, today());
      if (good) tick(s.id, s.i);
      run.results.push({ ...s, good });
    }
    run.at++;
    if (run.at >= run.steps.length) { finish(); return; }
    run.left = run.steps[run.at].minutes * 60;
    keep();
    step();
    top();
  }

  // --- After ---
  function finish() {
    clearInterval(timer);
    band?.stop();
    sleep();
    if (run.since) hold();
    const { results, spent, at, steps } = run;
    // Stopped in the middle: the rest waits until the end of the day.
    if (at < steps.length) keep(); else state.open = null;
    save();
    run = null;
    if (!results.length) { before(); return; }
    const title = html("h3", "", `${Math.max(1, Math.round(spent / 60))} ${Math.round(spent / 60) > 1 ? "minutes" : "minute"}, ${results.length} ${results.length > 1 ? "drills" : "drill"}`);
    title.tabIndex = -1;
    const list = html("ol", "pb-plan");
    for (const r of results) {
      const days = GAPS[state.log[keyOf(r.id, r.i)].level];
      const row = html("li");
      row.append(html("b", "", r.good ? "\u2713" : "Again"), stepName(r), html("em", "", days === 1 ? "Comes back tomorrow" : `Comes back in ${days} days`));
      list.append(row);
    }
    const go = html("div", "pb-go");
    go.append(button("Practice more", before, "btn"));
    draw(title, list, weekRow(), go);
    title.focus({ preventScroll: true });
    top();
  }

  before();
  return {
    /** The ticks changed elsewhere on the page. */
    refresh() { if (!run && root.querySelector(".pb-minutes")) before(); },
    forget(id, i) { delete state.log[keyOf(id, i)]; save(); },
  };
}
