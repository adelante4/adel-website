// The steps that are played: find a note, a note for each chord, a rhythm, a phrase, a solo. Browser only.
import { h, icon, chordText, sheet } from "./dom.js?v=20270102d";
import { mod, nameOf, pretty, instrumentOf } from "./theory.js?v=20270102d";
import { judgeAlong, judgeRhythm, judgeEcho, judgeSolo, soloWords } from "./judge.js?v=20270102d";
import { createPad } from "./pads.js?v=20270102d";
import { staff } from "./staff.js?v=20270102d";
import { chart } from "./askview.js?v=20270102d";
import * as band from "./band.js?v=20270102d";
import * as input from "./input.js?v=20270102d";

const primary = (text, press) => h("button.primary", { onclick: press }, text);
const second = (text, press) => h("button.second", { onclick: press }, text);
const HOW = { mic: ["mic", "Microphone"], midi: ["midi", "MIDI keyboard"], screen: ["screen", "Screen"] };

/** Lets the player choose how to play. `done` is called when it is settled. */
export function chooseInput(store, done) {
  const ins = instrumentOf(store.get().profile?.instrument);
  const said = h("p.warn", { role: "status" });
  const set = (mode) => {
    store.set({ ...store.get(), settings: { ...store.get().settings, input: mode } });
    done?.(mode);
  };
  return sheet("How do you want to play?", (close) => {
    const pick = (name, title, text, open) =>
      h("button.pick", { onclick: async () => {
        said.textContent = "";
        const wrong = await open();
        if (wrong) said.textContent = wrong;
        else {
          set(name);
          close();
        }
      } }, icon(HOW[name][0]), h("span", {}, h("b", {}, title), h("small", {}, text)));
    return h("div.picks", {},
      pick("mic", ins.id === "voice" ? "Sing" : `Play my ${ins.name.toLowerCase().replace(/ or .*/, "")}`, "The microphone listens. The sound stays on this device. Headphones help.", () => input.openMicrophone()),
      ins.pad === "keys" || ins.id === "guitar" ? pick("midi", "Play a MIDI keyboard", "Connected with a cable or Bluetooth.", () => input.openMidi()) : null,
      pick("screen", "Tap on the screen", ins.pad === "keys" ? "Piano keys on the screen. No instrument needed." : "A neck on the screen. No instrument needed.", () => input.useScreen()),
      said);
  });
}
/** Opens what the player chose before, or asks. */
export async function ready(store) {
  const want = store.get().settings.input;
  if (want === "screen") return true;
  if (want === "mic" && (input.micOpen() || !(await input.openMicrophone()))) return true;
  if (want === "midi" && !(await input.openMidi())) return true;
  return new Promise((ok) => {
    let chosen = false;
    chooseInput(store, () => (chosen = true)).addEventListener("close", () => ok(chosen));
  });
}

/** What all played steps share: the line that says how you play, the pad, and what was heard last. */
function stage(box, store, flats, { pad: wantPad = true } = {}) {
  const ins = instrumentOf(store.get().profile?.instrument);
  const heard = h("span.heard", { "aria-hidden": "true" });
  const how = h("button.how", { "aria-label": "How you play", onclick: () => (band.stop(), chooseInput(store, draw)) });
  const level = h("i.level", {}, h("i"));
  const holder = h("div.pad");
  let pad = null;
  function draw() {
    const mode = input.getMode();
    how.replaceChildren(icon(HOW[mode][0]), h("span", {}, store.get().settings.input ? HOW[mode][1] : "How you play"), mode === "mic" ? level : "");
    holder.replaceChildren();
    pad = null;
    if (mode === "screen" && wantPad) holder.append((pad = createPad(ins, flats)).el);
    document.body.classList.toggle("has-pad", Boolean(pad));
  }
  draw();
  const off = input.onNote((n) => {
    heard.replaceChildren(h("small", {}, "You played"), pretty(nameOf(n.pc, flats)));
    heard.classList.remove("pop");
    void heard.offsetWidth;
    heard.classList.add("pop");
  });
  const timer = setInterval(() => {
    if (input.getMode() === "mic") level.firstChild.style.transform = `scaleX(${Math.max(0, Math.min(1, (input.meter().level + 65) / 50))})`;
  }, 80);
  return { how: h("div.stage-line", {}, how, heard), holder, get pad() { return pad; }, draw, close: () => (off(), clearInterval(timer), document.body.classList.remove("has-pad")) };
}

const flatsOf = (step) => !/♯/.test(JSON.stringify(step.slots ?? step.prompts ?? step.notes ?? ""));

// ---- find a note, in your own time ----
export function findView(box, step, go, store) {
  const flats = flatsOf(step);
  const st = stage(box, store, flats);
  let i = 0;
  let tries = 0;
  let helped = false;
  let calm = 0; // notes before this time belong to the last answer
  const scores = [];
  const ask = h("div.ask-big", { role: "status" });
  const say = h("p.say", { role: "status" });
  const dots = h("div.dots", { "aria-hidden": "true" }, step.prompts.map(() => h("i")));
  const word = (t) => ({ 1: "root", 3: "3rd", 4: "4th", 5: "5th", 6: "6th", 7: "7th" })[t.degree];
  const show = h("button.second", { onclick: () => {
    helped = true;
    const p = step.prompts[i];
    say.textContent = `${p.tone.name}`;
    st.pad?.show([p.tone.pc]);
  } }, "Show me");
  function draw() {
    const p = step.prompts[i];
    tries = 0;
    helped = false;
    st.pad?.clear();
    say.textContent = "";
    if (i < (step.guided ?? 0)) {
      // The first ones are shown, so that a new player learns where the notes are before being asked.
      st.pad?.show([p.tone.pc]);
      say.textContent = p.tone.name;
    }
    ask.replaceChildren(h("span", {}, `Play the ${word(p.tone)} of`), h("b", {}, p.label));
  }
  const off = input.onNote((n) => {
    if (i >= step.prompts.length || performance.now() < calm) return;
    const p = step.prompts[i];
    if (n.pc === p.tone.pc) {
      scores.push(helped ? 0.4 : tries === 0 ? 1 : tries < 3 ? 0.75 : 0.5);
      dots.children[i].dataset.on = helped || tries ? "ok" : "good";
      st.pad?.clear();
      st.pad?.show([n.pc], "good");
      band.chime("right");
      say.textContent = `Yes, ${p.tone.name}`;
      i++;
      calm = performance.now() + 900;
      if (i < step.prompts.length) setTimeout(draw, 750);
      else {
        const score = scores.reduce((a, b) => a + b, 0) / scores.length;
        show.hidden = true;
        const first = scores.filter((x) => x === 1).length;
        go.verdict(first * 3 >= scores.length * 2 ? true : "mid", score >= 0.95 ? "All of them, first time" : `Found them all, ${first} of ${scores.length} at the first try`, "");
        go.foot(primary("Continue", () => go.next(score)));
      }
    } else if (n.source !== "mic" || n.pc !== step.prompts[i - 1]?.tone.pc) {
      tries++;
      say.textContent = `That was ${pretty(nameOf(n.pc, flats))}`;
      st.pad?.clear();
      st.pad?.show([n.pc], "bad");
      if (tries === 4) show.click();
    }
  });
  box.append(st.how, ask, say, dots, st.holder);
  go.foot(show);
  go.leave(() => (off(), st.close()));
  draw();
}

/** Starts a step with the band: the button, the tempo, and the count. */
function starter(step, go, { begin, text = "Start" }) {
  const bpm = h("b", {}, String(step.bpm));
  const set = (d) => () => {
    step.bpm = Math.max(44, Math.min(260, step.bpm + d));
    bpm.textContent = String(step.bpm);
  };
  const tempo = h("div.tempo", { role: "group", "aria-label": "Tempo" }, h("button.round", { onclick: set(-5), "aria-label": "Slower" }, icon("minus")), h("span", {}, bpm, h("small", {}, "beats a minute")), h("button.round", { onclick: set(5), "aria-label": "Faster" }, icon("plus")));
  return { show: (again = false) => (go.live(false), go.foot(tempo, primary(again ? "Try again" : text, begin))), tempo };
}
/** Follows the beat while the band plays. */
function follow(each) {
  let raf = 0;
  const run = () => {
    if (!band.playing()) return;
    each(band.beatNow());
    raf = requestAnimationFrame(run);
  };
  run();
  return () => cancelAnimationFrame(raf);
}
const grade = (score) => (score >= 0.8 ? true : score >= 0.5 ? "mid" : false);
const countText = (beat) => (beat < 0 ? String(Math.max(1, Math.min(4, 5 + Math.floor(beat)))) : "");

// ---- one note for each chord ----
export function alongView(box, step, go, store) {
  const st = stage(box, store, flatsOf(step));
  const two = step.slots.map((s, i) => step.slots.slice(0, i).filter((x) => x.bar === s.bar).length);
  const shown = step.form.map((_, b) => step.slots.filter((s) => s.bar === b).map((s) => ({ label: s.chord, root: s.root, kind: s.kind, want: step.names ? s.want : "" })));
  const c = chart(shown, { small: true });
  const now = h("div.now", { "aria-hidden": "true" });
  const next = h("div.next", { "aria-hidden": "true" });
  let notes = [];
  let stopFollow = null;
  let at = -2;
  let best = null;
  // A microphone hears one note at a time, so there one of the two is enough.
  const both = () => step.both && input.getMode() !== "mic";
  const off = input.onNote((n) => band.playing() && notes.push(n));
  const begin = async () => {
    if (!(await ready(store))) return;
    st.draw();
    notes = [];
    at = -2;
    c.clear();
    go.clear();
    go.live(true);
    go.foot(second("Stop", () => end(true)));
    now.textContent = "";
    if (!(await band.play({ form: step.form, bpm: step.bpm, band: step.band, mute: step.mute, onEnd: () => end(false) }))) return;
    stopFollow = follow((beat) => {
      if (beat < 0) now.replaceChildren(h("span.count", {}, countText(beat)));
      const k = step.slots.findLastIndex((s) => s.start <= beat + 0.02);
      if (k !== at && k >= 0 && beat < step.bars * 4) {
        at = k;
        const s = step.slots[k];
        const n = step.slots[k + 1];
        c.at(s.bar);
        now.replaceChildren(h("span", {}, chordText(s.root, s.kind)), h("b", {}, step.names ? s.want : step.which === "root" ? "" : "?"));
        next.replaceChildren(...(n ? ["next", chordText(n.root, n.kind), step.names ? h("b", {}, n.want) : ""] : []));
        st.pad?.clear();
        if (step.names) st.pad?.show(s.pcs.slice(0, step.which === "voice" ? 2 : 1));
      }
      // Each chord is marked as soon as its time is over.
      const r = judgeAlong(notes, step.slots, step.bpm, both());
      r.marks.forEach((m, i) => {
        const s = step.slots[i];
        if (m === "right" || beat > s.start + Math.min(s.span, 3.2)) c.mark(s.bar, two[i], m);
      });
    });
  };
  const start = starter(step, go, { begin });
  function end(early) {
    stopFollow?.();
    const beat = early ? band.beatNow() : Infinity;
    band.stop();
    st.pad?.clear();
    now.replaceChildren();
    next.replaceChildren();
    c.at(-1);
    const met = step.slots.filter((s) => s.start + 1 < beat);
    if (early && met.length < step.slots.length) {
      c.clear();
      return start.show(true);
    }
    const r = judgeAlong(notes, step.slots, step.bpm, both());
    const right = r.marks.filter((m) => m === "right").length;
    r.marks.forEach((m, i) => c.mark(step.slots[i].bar, two[i], m));
    best = Math.max(best ?? 0, r.score);
    const quiet = r.heard < Math.min(3, step.slots.length / 3);
    const wrong = step.slots.filter((_, i) => r.marks[i] !== "right").map((s) => `${s.chord} (${s.want})`);
    const most = wrong.length > step.slots.length / 2;
    const late = r.offs.filter((x) => x !== null).sort((a, b) => a - b);
    const middle = late.length ? (late[late.length >> 1] * 60) / step.bpm : 0;
    band.chime(r.score >= 0.8 ? "right" : "wrong");
    go.verdict(grade(r.score), quiet ? "I heard almost nothing" : `${right} of ${step.slots.length}`,
      quiet ? (input.getMode() === "mic" ? "Play louder or come closer to the microphone. Or press the button at the top and play on the screen." : "Press one note for each chord while the band plays.") : most ? `Take it slower, and begin with one: ${step.slots[0].want} on ${step.slots[0].chord}.` : wrong.length ? `Look again at ${[...new Set(wrong)].slice(0, 3).join(", ")}.` : middle > 0.35 ? "All right. Try to have each note ready before its chord comes." : "Every chord, in time.", quiet);
    if (r.score < 0.5) step.bpm = Math.max(44, Math.round(step.bpm * 0.88));
    go.foot(start.tempo, second("Try again", begin), primary("Continue", () => go.next(best, { bpm: step.bpm })));
    start.tempo.querySelector("b").textContent = String(step.bpm);
  }
  box.append(h("h1", {}, step.title), st.how, h("div.stage", {}, now, next), c.el, st.holder);
  if (step.mute === "bass") box.querySelector("h1").after(h("p.lead", {}, "The bass player sits this one out. You play the bass part: one note when each chord starts. High or low does not matter."));
  start.show();
  go.leave(() => (stopFollow?.(), off(), st.close()));
}

// ---- a rhythm ----
export function rhythmView(box, step, go, store) {
  const st = stage(box, store, true, { pad: false });
  const long = step.bars * 4;
  let taps = [];
  let stopFollow = null;
  const cells = Array.from({ length: 8 }, (_, i) => h(`i${step.hits.includes(i / 2) ? ".hit" : ""}`, {}, i % 2 ? "and" : String(i / 2 + 1)));
  const phase = h("p.phase", { role: "status" });
  const grid = h("div.grid", { role: "img", "aria-label": `Hits on ${step.hits.map((x) => (x % 1 ? `the and of ${Math.floor(x) + 1}` : x + 1)).join(", ")}` }, cells);
  const pad = h("button.tap-pad", { onpointerdown: (e) => (e.preventDefault(), hit()), "aria-label": "Tap the rhythm here" }, "Tap");
  const flash = () => (pad.classList.remove("pop"), void pad.offsetWidth, pad.classList.add("pop"));
  const hit = () => (input.tap(), flash());
  const off = input.onStrike((x) => (band.playing() && taps.push(x.beat), x.source !== "screen" && flash()));
  const key = (e) => {
    if (e.key === " " && band.playing() && !e.repeat) {
      e.preventDefault();
      hit();
    }
  };
  addEventListener("keydown", key);
  const hitsIn = (from) => Array.from({ length: step.bars }, (_, b) => step.hits.map((x) => from + b * 4 + x)).flat();
  let best = null;
  const begin = async () => {
    if (!(await ready(store))) return;
    st.draw();
    taps = [];
    go.clear();
    go.live(true);
    go.foot(second("Stop", () => (stopFollow?.(), band.stop(), (phase.textContent = ""), start.show(true))));
    const hits = hitsIn(0).flatMap((b) => [67, 72, 76].map((midi) => ({ beat: b, dur: 0.4, midi })));
    if (!(await band.play({ form: step.form, bpm: step.bpm, band: step.band, mute: "chords", choruses: 2, lines: [{ at: 0, notes: hits, gain: 0.6 }], onEnd: end }))) return;
    stopFollow = follow((beat) => {
      phase.textContent = beat < 0 ? countText(beat) : beat < long - 1 ? "Listen" : beat < long ? "Your turn" : "You";
      phase.dataset.me = beat >= long - 1 ? "yes" : "";
      const at = Math.floor((((beat % 4) + 4) % 4) * 2);
      cells.forEach((c, i) => c.classList.toggle("on", beat >= 0 && i === at));
    });
  };
  const start = starter(step, go, { begin });
  function end() {
    stopFollow?.();
    phase.textContent = "";
    for (const c of cells) c.classList.remove("on");
    const want = hitsIn(long).map((b) => band.swung(b));
    const r = judgeRhythm(taps.filter((t) => t > long - 0.5), want, step.bpm);
    best = Math.max(best ?? 0, r.score);
    const right = r.marks.filter((m) => m === "right").length;
    band.chime(r.score >= 0.8 ? "right" : "wrong");
    go.verdict(grade(r.score), `${right} of ${want.length} in time`, !taps.length ? "Tap the big pad, press the space bar, or hit a note." : r.extra > 2 ? `${r.extra} hits too many. Leave the other beats empty.` : r.score >= 0.95 ? "Right in the pocket." : r.score >= 0.8 ? "Good time." : "Hear the piano once more and say the rhythm out loud. Then play what you say.", !taps.length);
    if (r.score < 0.5) step.bpm = Math.max(44, Math.round(step.bpm * 0.88));
    start.tempo.querySelector("b").textContent = String(step.bpm);
    go.foot(start.tempo, second("Try again", begin), primary("Continue", () => go.next(best)));
  }
  box.append(h("h1", {}, step.title), h("p.lead", {}, step.why), st.how, grid, phase, pad);
  start.show();
  go.leave(() => (stopFollow?.(), off(), st.close(), removeEventListener("keydown", key)));
}

// ---- a phrase, played back ----
export function echoView(box, step, go, store) {
  const flats = flatsOf(step);
  const st = stage(box, store, flats);
  const long = step.bars * 4;
  const rounds = 2;
  // On a guitar the light goes to the open position, an octave lower, when the whole phrase lies there.
  const down = instrumentOf(store.get().profile?.instrument).id === "guitar" && step.notes.every((n) => n.midi >= 52) ? 12 : 0;
  let heard = [];
  let stopFollow = null;
  let best = null;
  let named = false;
  let peeked = false; // the notes were on the screen while the answer was played
  const lo = Math.min(...step.notes.map((n) => n.midi));
  const hi = Math.max(...step.notes.map((n) => n.midi));
  const line = h("div.line", { role: "img", "aria-label": "The shape of the phrase" }, step.notes.map((n) => h("i", { style: `left:${(n.beat / long) * 100}%;width:${Math.max(5, (n.dur / long) * 100 - 0.6)}%;bottom:calc(${((n.midi - lo) / Math.max(5, hi - lo)).toFixed(3)} * (100% - 52px))` }, h("span", {}, n.name))));
  // The same phrase on a staff, for a player who reads.
  const page = staff(step.notes.map((n) => ({ ...n, midi: n.staff })), step.bars, step.clef, step.chords);
  const paper = h("div.paper-line", { hidden: true }, page);
  const reads = h("button.hear", { onclick: () => {
    store.set({ ...store.get(), settings: { ...store.get().settings, staff: !store.get().settings.staff } });
    reveal(named);
  } });
  const phase = h("p.phase", { role: "status" });
  const names = h("button.hear", { onclick: () => ((peeked ||= !named), reveal(!named)) }, "Show the notes");
  function reveal(on) {
    named = on;
    const written = on && store.get().settings.staff;
    line.hidden = written;
    paper.hidden = !written;
    reads.hidden = !on;
    reads.textContent = store.get().settings.staff ? "As blocks" : "On a staff";
    line.classList.toggle("named", on);
    names.textContent = on ? "Hide the notes" : "Show the notes";
  }
  const off = input.onNote((n) => band.playing() && heard.push(n));
  const mark = (marks) => {
    [...line.children].forEach((e, i) => (marks ? (e.dataset.mark = marks[i]) : delete e.dataset.mark));
    for (const e of page.querySelectorAll("[data-note]")) marks ? (e.dataset.mark = marks[e.dataset.note]) : delete e.dataset.mark;
  };
  const answer = (k) => judgeEcho(heard.filter((n) => n.beat >= (2 * k + 1) * long - 0.6 && n.beat < (2 * k + 2) * long - 0.1).map((n) => n.pc), step.notes.map((n) => n.pc));
  const begin = async () => {
    if (!(await ready(store))) return;
    st.draw();
    if (step.hint) st.pad?.lead(step.notes[0].midi - down);
    let lit = -1;
    let lead = step.lead;
    heard = [];
    mark(null);
    peeked = named;
    go.clear();
    go.live(true);
    go.foot(second("Stop", () => (stopFollow?.(), band.stop(), (phase.textContent = ""), start.show(true))));
    if (!(await band.play({ form: step.form, bpm: step.bpm, band: step.band, choruses: 2 * rounds, lines: Array.from({ length: rounds }, (_, k) => ({ at: 2 * k * long, notes: step.notes })), onEnd: end }))) return;
    let told = -1;
    stopFollow = follow((beat) => {
      const k = Math.floor(beat / long);
      phase.textContent = beat < 0 ? countText(beat) : k % 2 ? "You" : beat % long > long - 1 ? "Your turn" : "Listen";
      phase.dataset.me = beat >= 0 && (k % 2 || beat % long > long - 1) ? "yes" : "";
      [...line.children].forEach((e, i) => e.classList.toggle("on", beat >= 0 && beat % long >= step.notes[i].beat && beat % long < step.notes[i].beat + step.notes[i].dur));
      if (lead && beat >= 0) {
        // While the app plays, the light goes along. Then it waits on the next note until the player has it.
        const mine = k % 2 || beat % long > long - 0.6;
        let i = step.notes.findLastIndex((n) => n.beat <= beat % long + 0.05);
        if (mine) {
          const from = (k % 2 ? k : k + 1) * long - 0.6;
          i = 0;
          for (const n of heard) if (n.beat >= from && n.pc === step.notes[i]?.pc) i++;
        }
        i = i < 0 ? 0 : i;
        const key = `${mine}${i}`;
        if (key !== lit) {
          lit = key;
          step.notes[i] ? st.pad?.lead(step.notes[i].midi - down) : st.pad?.clear();
        }
      }
      if (k >= 2 && k % 2 === 0 && told < k) {
        told = k;
        const r = answer(k / 2 - 1);
        mark(r.marks);
        if (r.score < 0.6) {
          reveal(true);
          if (step.hint) lead = true;
        }
      } else if (k % 2 === 1 && told < k) {
        told = k;
        mark(null);
      }
    });
  };
  const start = starter(step, go, { begin, text: "Listen and answer" });
  function end() {
    stopFollow?.();
    phase.textContent = "";
    const all = Array.from({ length: rounds }, (_, k) => answer(k));
    const r = all.reduce((a, b) => (b.score > a.score ? b : a));
    // By ear is worth more than from the page.
    best = Math.max(best ?? 0, peeked ? Math.min(0.75, r.score) : r.score);
    const read = peeked && r.score >= 0.75;
    mark(r.marks);
    reveal(true);
    const right = r.marks.filter((m) => m === "right").length;
    band.chime(r.score >= 0.75 ? "right" : "wrong");
    go.verdict(r.score >= 0.75 ? true : r.heard ? grade(r.score) : false, !r.heard ? "I heard no answer" : r.score >= 0.95 ? "That is the phrase" : `${right} of ${step.notes.length} notes`, !r.heard ? "When it says You, play the phrase back." : r.score >= 0.75 ? (read ? "You read it. Hide the notes and try it once by ear." : step.why) : "Hear it again, slower, and look at the red notes.", !r.heard);
    if (r.score < 0.5) step.bpm = Math.max(44, Math.round(step.bpm * 0.85));
    start.tempo.querySelector("b").textContent = String(step.bpm);
    go.foot(start.tempo, second("Try again", begin), primary("Continue", () => go.next(Math.min(1, best))));
  }
  box.append(h("h1", {}, step.title), h("p.lead", {}, `Hear it over ${[...new Set(step.chords.flat())].join(", ")}, then play it back. You get two turns.${step.lead ? " The light shows where each note is: follow it." : step.hint ? ` It starts on ${step.notes[0].name}.` : ""}`), st.how, line, paper, h("div.row", {}, phase, h("span.pair-of", {}, reads, names)), st.holder);
  reveal(false);
  start.show();
  go.leave(() => (stopFollow?.(), off(), st.close()));
}

// ---- a solo ----
export function soloView(box, step, go, store, { keep = null } = {}) {
  const st = stage(box, store, flatsOf(step));
  const long = step.bars * 4;
  const total = long * step.choruses;
  const c = chart(step.form.map((_, b) => step.slots.filter((s) => s.bar === b && s.start < long).map((s) => ({ label: s.chord, root: s.root, kind: s.kind }))), { small: true });
  const now = h("div.now", { "aria-hidden": "true" });
  const next = h("div.next", { "aria-hidden": "true" });
  const phase = h("p.phase", { role: "status" });
  const mine = (beat) => !step.trade || Math.floor(beat / (step.trade * 4)) % 2 === 1;
  let notes = [];
  let stopFollow = null;
  let stopTape = null;
  const off = input.onNote((n) => band.playing() && n.beat > -0.5 && notes.push(n));
  const begin = async () => {
    if (!(await ready(store))) return;
    st.draw();
    notes = [];
    c.clear();
    go.clear();
    go.live(true);
    go.foot(second("Stop", () => end(true)));
    if (!(await band.play({ form: step.form, bpm: step.bpm, band: step.band, choruses: step.choruses, lines: step.calls ?? [], onEnd: () => end(false) }))) return;
    stopTape = step.take ? input.record() : null;
    let at = -2;
    stopFollow = follow((beat) => {
      if (beat < 0) return void now.replaceChildren(h("span.count", {}, countText(beat)));
      const k = step.slots.findLastIndex((s) => s.start <= beat + 0.02);
      phase.textContent = step.trade ? (mine(beat) ? "You" : mine(beat + 2) ? "Your turn" : "The band") : step.choruses > 1 ? `${Math.min(step.choruses, Math.floor(beat / long) + 1)} of ${step.choruses}` : "";
      phase.dataset.me = step.trade && mine(beat + 2) ? "yes" : "";
      if (k === at || beat >= total) return;
      at = k;
      const s = step.slots[k];
      const n = step.slots[k + 1];
      c.at(s.bar);
      now.replaceChildren(h("span", {}, chordText(s.root, s.kind)), h("b.tones-of", {}, s.names.map((x, i) => h(`i${i === 1 ? ".third" : ""}`, {}, x))));
      next.replaceChildren(...(n ? ["next", chordText(n.root, n.kind), h("b", {}, n.want)] : []));
      st.pad?.clear();
      st.pad?.show(step.lit ?? s.tones);
      st.pad?.show([s.tones[1]], "aim");
    });
  };
  const start = starter(step, go, { begin, text: step.take ? "Count me in" : "Start" });
  async function end(early) {
    stopFollow?.();
    const beat = early ? Math.max(0, band.beatNow()) : total;
    band.stop();
    st.pad?.clear();
    now.replaceChildren();
    next.replaceChildren();
    phase.textContent = "";
    c.at(-1);
    const tape = stopTape ? await stopTape() : null;
    stopTape = null;
    const slots = step.slots.filter((s) => mine(s.start) && s.start < beat);
    const took = notes.filter((n) => mine(n.beat + 0.5) && n.beat < beat);
    const r = judgeSolo(took, slots, step.trade ? beat / 2 : beat);
    if (early && r.notes < 4) return start.show(true);
    const w = soloWords(r, step.goal, slots);
    band.chime(w.ok === false ? "wrong" : "right");
    slots.forEach((s, i) => r.landed[i] !== undefined && c.mark(s.bar, slots.filter((x) => x.bar === s.bar && x.start < s.start && s.start - x.start < 4).length, !r.landed[i] ? "missed" : w.missed.includes(s) ? "wrong" : "right"));
    const again = [...new Set(w.missed.filter(Boolean).map((s) => `${s.chord} (${s.want})`))].slice(0, 3);
    go.verdict(w.ok, w.good, `${w.next}${again.length && w.ok !== true && step.goal !== "space" ? ` Look again at ${again.join(", ")}.` : ""}`, r.notes < 4);
    const sec = Math.round((beat * 60) / step.bpm);
    if (step.take && r.notes >= 4) keep?.({ step, tape, sec, inside: r.inside });
    go.foot(start.tempo, second("Play again", begin), primary("Continue", () => go.next(w.score, { bpm: step.bpm, tape, sec })));
  }
  box.append(h("h1", {}, step.title), ...(step.text ? [h("p.lead", {}, step.text)] : []), st.how, h("div.stage", {}, now, next, phase), c.el, st.holder);
  start.show();
  go.leave(() => (stopFollow?.(), stopTape?.(), off(), st.close()));
}
