// The Sit drill on the page: sets the band up, shows the zone while you play, and shows how each step went. Browser only.
import { PLACEMENTS, SIT_LADDER, startBpm, zoneOf, zoneText, runBeats, scoreSit, stepText, sitAdvice, placeText } from "./placement.js?v=20261225p";
import { spreadWord } from "./coach.js?v=20261225p";
import { sitDrill } from "./edits.js?v=20261225p";
import { ladderStep } from "./position.js?v=20261225p";
import { el, button } from "./tabview.js?v=20261225p";

const $ = (id) => document.getElementById(id);
const STORE = "adelSitDrill"; // { target, best: { front, center, back } }: the fastest tempo held to, for each placement
const GAUGE = 60; // ms from the middle of the gauge to its end

export function initSitDrill({ transport, listen, getState, apply, notice, startBand, stopBand, onQuiet }) {
  let run = null; // { target, key, total }
  let back = null; // { setup, key }: the setup from before the drill, and the drill's own
  let last = null;
  let kept = { target: "back", best: {} };
  try {
    const saved = JSON.parse(localStorage.getItem(STORE));
    if (PLACEMENTS.some(([id]) => id === saved?.target)) kept = { target: saved.target, best: { ...saved.best } };
  } catch {}
  const keep = () => {
    try {
      localStorage.setItem(STORE, JSON.stringify(kept));
    } catch {}
  };
  const ui = { targets: $("sit-target"), plan: $("sit-plan"), go: $("sit-go"), ask: $("sit-ask"), now: $("sit-now"), result: $("sit-result") };
  const zone = el("span", "sit-zone");
  zone.hidden = true;
  $("listen-gauge").prepend(zone);

  const wordOf = (id) => PLACEMENTS.find(([x]) => x === id)[1];
  const keyOf = (s) => JSON.stringify([s.pattern, s.practice, s.groove.style, s.harmony.form]);
  const known = () => listen.delay.source !== "estimate";
  const buttons = PLACEMENTS.map(([id, word]) => {
    const b = button(word, () => {
      kept.target = id;
      keep();
      draw();
    }, "seg");
    b.dataset.value = id;
    ui.targets.append(b);
    return b;
  });

  function draw() {
    for (const b of buttons) {
      b.setAttribute("aria-pressed", String(b.dataset.value === kept.target));
      b.disabled = run !== null;
    }
    const bpm = startBpm(getState().pattern.bpm);
    const best = kept.best[kept.target];
    ui.plan.textContent = `Starts at ${bpm} BPM: ${zoneText(kept.target, bpm)}. Then ${SIT_LADDER.step} BPM faster every ${SIT_LADDER.everyBars} bars, ${SIT_LADDER.rungs} steps in all.${best ? ` Your best: ${best} BPM.` : ""}`;
    ui.go.textContent = run ? "Stop the drill" : "Start the drill";
  }

  function askForDelay() {
    const measure = button("Measure the delay", async () => {
      measure.disabled = true;
      await listen.measure();
      measure.disabled = false;
      if (!known()) return;
      ui.ask.replaceChildren(el("b", null, "The delay is measured"), button("Start the drill", () => begin()));
    });
    ui.ask.replaceChildren(
      el("b", null, "Ahead or behind needs the delay"),
      el("p", "note", "Sound takes time to leave the page and come back through the microphone. With headphones, hold one earcup to the microphone and measure it once. With speakers, just start: the page measures it from the band as it plays."),
      measure,
      button("I use speakers, start", () => begin(null, true)),
    );
    ui.ask.hidden = false;
  }

  async function begin(bpm = null, anyway = false) {
    stopBand();
    ui.result.hidden = true;
    ui.ask.hidden = true;
    if (!(await listen.open())) return;
    if (!known() && !anyway) return askForDelay();
    const s = getState();
    const before = back && back.key === keyOf(s) ? back.setup : structuredClone(s);
    apply(sitDrill(s, { bpm: startBpm(bpm ?? s.pattern.bpm), ladder: SIT_LADDER }));
    const now = getState();
    back = { setup: before, key: keyOf(now) };
    run = { target: kept.target, key: back.key, total: runBeats(now), step: undefined };
    onQuiet(true);
    draw();
    await startBand();
    if (!transport.running) return end();
    $("listen-card").scrollIntoView({ block: "center", behavior: "smooth" });
  }

  function end() {
    run = null;
    zone.hidden = true;
    ui.now.hidden = true;
    onQuiet(false);
    draw();
  }

  /** The step that plays: its zone on the gauge, and in words. */
  function showStep(step) {
    const bpm = getState().pattern.bpm + ((step ?? 1) - 1) * SIT_LADDER.step;
    const { lo, hi } = zoneOf(run.target, bpm);
    const at = (ms) => 50 + (Math.max(-GAUGE, Math.min(GAUGE, ms)) / (2 * GAUGE)) * 100;
    zone.style.left = `${at(lo)}%`;
    zone.style.width = `${at(hi) - at(lo)}%`;
    zone.hidden = false;
    ui.now.textContent = `${step ? `Step ${step} of ${SIT_LADDER.rungs}, ${bpm} BPM` : "Count-in"}. ${wordOf(run.target)}: ${zoneText(run.target, bpm)}.`;
    ui.now.hidden = false;
  }

  function results(r, delay) {
    const head = el("div", "panel-head");
    head.append(el("h3", null, r.judged ? `${wordOf(r.target)}: ${r.held} of ${r.steps.length} steps held` : "Placement not read"), button("Close", () => (ui.result.hidden = true)));
    const table = el("table", "lr-table");
    table.innerHTML = "<caption>Your notes on the beat, step by step</caption><thead><tr><th>BPM</th><th>You sat</th><th>Placement</th><th>Spread</th></tr></thead>";
    const body = el("tbody");
    for (const s of r.steps) {
      const tr = el("tr", s.verdict === "held" ? "held" : null);
      const where = el("td", null, s.mean === null ? "?" : placeText(s.mean));
      if (s.mean !== null) where.title = `The true value is between ${Math.round(s.low)} and ${Math.round(s.high)} ms, from ${s.n} notes.`;
      tr.append(el("td", null, String(s.bpm)), where, el("td", null, stepText(s, r.target)), el("td", null, s.spread === null ? "" : `±${Math.round(s.spread)} ms, ${spreadWord(s.spread)}`));
      body.append(tr);
    }
    table.append(body);
    const fine = [`Spread does not change the score: a loose player can sit in the right place.`];
    if (delay.source === "measured") fine.push(`Delay used: ${Math.round(delay.seconds * 1000)} ms, measured ${new Date(delay.at).toLocaleDateString()}. Measure again if you changed speakers or headphones.`);
    else if (delay.source === "speakers") fine.push(`Delay used: ${Math.round(delay.seconds * 1000)} ms, measured from the band as it played.`);
    const row = el("div", "row");
    if (r.judged || delay.source !== "estimate") row.append(button(`Play from ${r.next} BPM`, () => begin(r.next)));
    else row.append(button("Measure the delay", askForDelay));
    const undo = button("Back to my setup", () => {
      if (back && back.key === keyOf(getState())) apply({ setup: structuredClone(back.setup), kind: "restart" });
      back = null;
      undo.remove();
    });
    row.append(undo);
    ui.result.replaceChildren(head, el("p", null, sitAdvice(r)), table, el("p", "lr-fine", fine.join(" ")), row);
    ui.result.hidden = false;
    ui.result.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  ui.go.addEventListener("click", () => (run ? stopBand() : begin()));
  draw();

  return {
    get on() {
      return run !== null;
    },
    /** For the bench: the last result. */
    get last() {
      return last;
    },
    /** The page's setup changed. */
    sync: draw,
    /** Called many times a second while the band plays. */
    follow(beat) {
      if (!run) return;
      if (keyOf(getState()) !== run.key) {
        end();
        return notice("The setup changed, so the drill stopped counting.");
      }
      if (beat > run.total + 0.75) return stopBand();
      const { pattern, practice } = getState();
      const step = ladderStep(practice, Math.floor(beat / pattern.beats));
      if (step === run.step) return;
      run.step = step;
      showStep(step);
    },
    /** The band stops (call before Listen's own onStop). Answers whether this was a run of the drill. */
    onStop() {
      if (!run) return false;
      const { target, key } = run;
      const setup = getState();
      end();
      if (keyOf(setup) !== key) return false;
      const delay = listen.delay;
      last = scoreSit(listen.notes, { target, setup, calibrated: delay.source !== "estimate", bpmAt: (b) => transport.bpmAt(b) });
      if (last.top && last.top > (kept.best[target] ?? 0)) {
        kept.best[target] = last.top;
        keep();
        draw();
      }
      results(last, delay);
      return true;
    },
  };
}
