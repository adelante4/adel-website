// The Licks section: the lick book on the page, the call while the band plays, and how each lick came out. Browser only.
//
// While the band plays, places.js plans where a lick fits and this module shows the next one in a strip above the
// Start button. With the microphone on, lickcheck.js says if it came out. Without it, the player answers after Stop.
// "Practise it" puts a small form in place of the tune and keeps the tune safe, so one press brings it back.
import { loadBook, storeBook, lickFromLink, twinOf, withLick, withoutLick, withChange, withResult, withGrade, withDay, keyCells, rung, rungOf, nextUp, streak, localDay, freeName, CALLS } from "./book.js?v=20270101p";
import { placesFor, planCalls, callAt, knocksIn, moveLick, keyOf, practiceForm, allKeysForm, chordRuns, flatsFor } from "./places.js?v=20270101p";
import { createCheck, judge, strays, groupAnswers, answerText } from "./lickcheck.js?v=20270101p";
import { practiseLick } from "./edits.js?v=20270101p";
import { encodeShare, decodeShare } from "./share.js?v=20270101p";
import { formToText } from "./mine.js?v=20270101p";
import { bandFeel } from "./groove.js?v=20270101p";
import { ROOTS } from "./chords.js?v=20270101p";
import { createReread } from "./reread.js?v=20270101p";
import { createLickEditor } from "./lickeditor.js?v=20270101p";
import { tabView, el, button } from "./tabview.js?v=20270101p";

const $ = (id) => document.getElementById(id);
const RETURN = "adelLickReturn"; // the tune to go back to after practising a lick
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

export function initLickRoom({ transport, listen, player, getState, apply, getTune, setTune, startBand, stopBand, loadTune, library, notice }) {
  let book = loadBook();
  let practice = null; // { lickId, key (null for all keys), form (as text), graded, setup, tune }
  let plan = null; // { key, at, total, places } for the setup that plays now
  let check = null;
  let asked = new Map(); // "lick:shift" to { call, times }: what the page called for in this take
  let running = false;
  let drill = false; // this take practises one lick
  let quiet = false; // the form game plays: no calls
  const reread = createReread();
  let resultBox = null;
  let openCard = null;

  const lickOf = (id) => book.licks.find((l) => l.id === id);
  const setBook = (next) => {
    if (next === book) return;
    book = next;
    if (!storeBook(book)) notice("Could not save your licks: this browser blocks storage.");
  };
  try {
    practice = JSON.parse(localStorage.getItem(RETURN) ?? "null");
  } catch {}
  const keepPractice = () => {
    try {
      if (practice) localStorage.setItem(RETURN, JSON.stringify(practice));
      else localStorage.removeItem(RETURN);
    } catch {}
  };

  const chordText = (over) => over.map((b) => b.join(" ")).join(" | ");
  /** "in Eb", or "on Fm7" for a lick over one chord. */
  function where(lick, shift) {
    const runs = chordRuns(moveLick(lick, shift).over, lick.beats);
    if (runs.length === 1) return `on ${runs[0].chord}`;
    return `in ${ROOTS[(keyOf(lick) + shift + 24) % 12]}${runs[0].kind === "hdim" ? " minor" : ""}`;
  }
  const shiftTo = (lick, key) => ((key - keyOf(lick) + 18) % 12) - 6;

  // ---- the plan ----
  const practising = () => practice && formToText(getState().harmony.form) === practice.form;
  function makePlan() {
    const s = getState();
    const on = !quiet && (s.harmony.on || s.bass.on);
    const only = practising() ? practice.lickId : null;
    const licks = only ? [lickOf(only)].filter(Boolean) : book.licks.filter((l) => l.use);
    const density = only ? "all" : book.calls;
    const key = JSON.stringify([on, s.harmony.form, s.pattern.beats, density, licks.map((l) => l.id)]);
    if (plan?.key === key) return plan;
    const { beats } = s.pattern;
    const places = on && density ? licks.flatMap((l) => placesFor(l, s.harmony.form, beats)) : [];
    const done = new Map(licks.map((l) => [l.id, l.keys]));
    const used = (id, shift) => done.get(id)?.[(keyOf(lickOf(id)) + shift + 24) % 12]?.[0] ?? 0;
    plan = { key, places, at: planCalls(places, density || 1, beats, used), total: s.harmony.form.length * beats };
    return plan;
  }
  const formBeat = (beat) => beat - getState().practice.countIn * getState().pattern.beats;

  // ---- the strip above the transport ----
  const strip = $("call");
  const ui = { when: el("b", "call-when"), name: el("b", "call-name"), over: el("span", "call-over"), last: el("span", "call-last"), tab: el("div", "call-tab") };
  let tabOpen = false;
  const tabButton = button("Tab", () => {
    tabOpen = !tabOpen;
    drawTab();
  });
  let shownCall = null;
  {
    const line = el("div", "call-line");
    const words = el("div", "call-words");
    words.append(ui.name, ui.over);
    line.append(ui.when, words, ui.last, tabButton);
    strip.append(line, ui.tab);
  }
  const put = (e, text) => {
    if (e.textContent !== text) e.textContent = text;
  };
  function drawTab() {
    tabButton.setAttribute("aria-pressed", String(tabOpen));
    ui.tab.hidden = !tabOpen || !shownCall;
    if (ui.tab.hidden) return;
    const moved = moveLick(lickOf(shownCall.lickId), shownCall.shift);
    ui.tab.replaceChildren(tabView(moved.notes, { flats: flatsFor(moved.over), label: `Tab of ${moved.name}` }));
  }
  function drawStrip(next, beat) {
    strip.hidden = !next;
    document.body.classList.toggle("has-call", Boolean(next));
    if (!next) return;
    strip.style.bottom = `${document.querySelector(".transport, .dock").offsetHeight}px`;
    const { call, start, now } = next;
    const { beats } = getState().pattern;
    const left = start - beat;
    strip.classList.toggle("now", now);
    put(ui.when, now ? "Play" : left > beats ? `${Math.ceil(left / beats)} bars` : String(Math.ceil(left)));
    const lick = lickOf(call.lickId);
    put(ui.name, `${lick.name} ${where(lick, call.shift)}`);
    put(ui.over, call.chords.join(" "));
    const key = `${call.lickId}:${call.shift}`;
    if (!shownCall || `${shownCall.lickId}:${shownCall.shift}` !== key) {
      shownCall = call;
      drawTab();
    }
    // The tab follows the band, so a long lick scrolls by itself.
    if (!ui.tab.hidden) ui.tab.firstChild.light(now ? lick.notes.reduce((k, n, i) => (n.beat <= beat - start + 0.1 ? i : k), 0) : beat > start - 4 ? 0 : -1);
  }
  const flash = (a) => {
    ui.last.className = `call-last ok${a.ok}`;
    put(ui.last, `${a.ok === 2 ? "✓ " : ""}${answerText(a)}`);
  };

  // ---- a take ----
  /** The sound around a call, for a second reading. */
  function pieceOf(a) {
    const { countIn } = getState().practice;
    const lead = countIn * getState().pattern.beats;
    return listen.piece(lead + a.start - 1.5, lead + a.start + a.call.span + 2);
  }
  /** Takes the second reading when it is better. */
  function second(a, line) {
    a.twice = true;
    const lick = lickOf(a.call.lickId);
    if (!lick) return;
    const b = judge(line.map((n) => ({ ...n, beat: formBeat(n.beat) })), lick, a.call, a.start);
    if (b.ok > a.ok || (b.ok === a.ok && b.right > a.right)) Object.assign(a, b);
  }
  /** An answer while the band plays: a lick that did not come out is read again before the page says so. */
  function answer(a) {
    const piece = a.ok < 2 ? pieceOf(a) : null;
    if (!piece) return flash(a);
    const take = check;
    reread.later(piece, (line) => {
      if (check !== take) return; // the take is over, and it was read again there
      second(a, line);
      flash(a);
    });
  }

  function onStart() {
    running = true;
    drill = Boolean(practising());
    editor.bandOn();
    makePlan();
    asked = new Map();
    shownCall = null;
    put(ui.last, "");
    tabOpen = Boolean(practising());
    check = listen.on && plan.places.length + book.licks.length ? createCheck(lickOf) : null;
    resultBox.hidden = true;
  }
  /** Called many times a second while the band plays. */
  function follow(beat) {
    if (!running) return;
    const { at, total, places } = makePlan();
    if (!places.length) return drawStrip(null);
    const b = formBeat(beat);
    const next = callAt(at, total, b);
    if (next?.now) {
      const id = `${next.call.lickId}:${next.call.shift}`;
      const seen = asked.get(id) ?? { call: next.call, starts: new Set() };
      seen.starts.add(next.start);
      asked.set(id, seen);
      check?.ask(next.call, next.start);
    }
    // The ear hands a note over about a tenth of a second late, and the sound takes time to come back.
    for (const a of check?.settle(b - 0.5) ?? []) answer(a);
    drawStrip(next, b);
  }
  function onNote(note) {
    check?.hear({ beat: formBeat(note.beat), midi: note.midi });
  }
  /** Call before the transport stops. Answers whether this was a drill, so Listen does not read it as a solo. */
  function onStop(beat) {
    if (!running) return false;
    running = false;
    drawStrip(null);
    const bpm = transport.bpmAt(Math.max(0, beat));
    let groups = [];
    let free = [];
    if (check) {
      check.finish(formBeat(beat));
      for (const a of check.answers) {
        const piece = a.ok < 2 && !a.twice ? pieceOf(a) : null;
        if (piece) second(a, reread.now(piece));
      }
      groups = groupAnswers(check.answers).filter((g) => lickOf(g.lickId));
      if (!drill) free = strays(check.line.filter((n) => n.midi !== null), book.licks, check.answers);
      if (!check.heard) groups = [];
      let next = book;
      for (const g of groups) next = withResult(next, { lickId: g.lickId, shift: g.shift, yes: g.yes, tries: g.tries.length, bpm });
      for (const f of free) next = withResult(next, { lickId: f.lickId, shift: f.shift, yes: 1, tries: 1, bpm });
      if (check.heard >= 8) next = withDay(next);
      setBook(next);
      if (drill && practice && groups.length) grade(groups.flatMap((g) => g.tries.map((t) => t.ok)), bpm);
    }
    const listened = Boolean(check?.heard);
    check = null;
    results({ drill, groups, free, bpm, listened });
    draw();
    return drill;
  }

  /** Moves a lick that is due to its next day. One try says too little. */
  function grade(oks, bpm) {
    const lick = lickOf(practice.lickId);
    if (!lick || practice.key === null || lick.due > localDay() || oks.length < 2) return;
    const yes = oks.filter((ok) => ok === 2).length;
    setBook(withGrade(book, lick.id, yes * 2 >= oks.length ? 2 : oks.some(Boolean) ? 1 : 0, localDay(), rungOf(lick, practice.key, bpm)));
    practice.graded = true;
  }

  // ---- how it went ----
  let lastResult = null;
  function results(r) {
    lastResult = r;
    const rows = resultRows(true);
    // With the microphone on, the report in Listen shows the licks of a solo.
    resultBox.hidden = !rows || (r.listened && !r.drill);
    if (resultBox.hidden) return;
    const head = el("div", "panel-head");
    head.append(el("h3", null, r.listened || !r.drill ? "How your licks went" : "How did it go?"), button("Close", () => (resultBox.hidden = true)));
    resultBox.replaceChildren(head, rows);
    if (r.drill && practice) {
      const lick = lickOf(practice.lickId);
      const row = el("div", "row");
      row.append(button("Again", () => startBand(), "btn lk-main"));
      const up = nextUp(book);
      if (up && !(up.lick.id === lick?.id && up.key === practice.key)) row.append(button(`Next: ${up.lick.name} ${where(up.lick, shiftTo(up.lick, up.key))}`, () => practise(up.lick, up.key, up.bpm)));
      row.append(button("Back to your tune", backToTune));
      resultBox.append(row);
      if (practice.graded && lick) resultBox.append(el("p", "note", nextTime(lick)));
      practice.graded = false;
      resultBox.scrollIntoView({ block: "center", behavior: "smooth" });
    } else if (!r.drill) notice("The page called for your licks.", () => resultBox.scrollIntoView({ block: "center", behavior: "smooth" }), "How did they go?");
  }
  function nextTime(lick) {
    const { bpm, key } = rung(lick);
    if (lick.due <= localDay()) return `It comes back today, ${where(lick, shiftTo(lick, key))} at ${bpm} BPM.`;
    const days = Math.round((new Date(lick.due) - new Date(localDay())) / 864e5);
    return `Next time: ${days === 1 ? "tomorrow" : `in ${days} days`}, ${where(lick, shiftTo(lick, key))} at ${bpm} BPM.`;
  }
  /** One line for each lick and key of the last take, or null. The Listen report shows the same lines. */
  function resultRows(full = false) {
    const r = lastResult;
    if (!r) return null;
    const box = el("div", "lk-results");
    for (const g of r.groups) {
      const lick = lickOf(g.lickId);
      if (!lick) continue;
      const row = el("div", `lk-result ok${g.ok}`);
      row.append(el("b", null, `${lick.name} ${where(lick, g.shift)}`), el("span", "lk-score", `${g.yes} of ${g.tries.length} came out`));
      const worst = g.tries.filter((t) => t.ok < 2).sort((a, b) => b.right - a.right)[0];
      if (worst) {
        row.append(el("p", "note", `One time: ${answerText(worst).replace(/^\D/, (c) => c.toLowerCase())}.${worst.ok && worst.right < worst.of ? " The notes you missed have a dashed line." : ""}`));
        const moved = moveLick(lick, g.shift);
        const missed = new Map(worst.hits.flatMap((hit, i) => (hit ? [] : [[i, "missed"]])));
        if (worst.ok && missed.size) row.append(tabView(moved.notes, { flats: flatsFor(moved.over), marks: missed, markText: "missed" }));
        if (!r.drill) row.append(button("Practise it", () => practise(lick, (keyOf(lick) + g.shift + 24) % 12, Math.max(40, Math.round(r.bpm * 0.8)))));
      }
      box.append(row);
    }
    for (const f of r.free) {
      const lick = lickOf(f.lickId);
      if (!lick) continue;
      const row = el("div", "lk-result ok2");
      row.append(el("b", null, `${lick.name} ${where(lick, f.shift)}`), el("span", "lk-score", "came out by itself"));
      box.append(row);
    }
    // Nobody listened, so the player answers.
    if (full && !r.listened) {
      for (const { call, starts } of asked.values()) {
        const lick = lickOf(call.lickId);
        if (!lick) continue;
        const row = el("div", "lk-result");
        const say = el("div", "segs");
        say.setAttribute("role", "group");
        say.setAttribute("aria-label", `Did ${lick.name} come out?`);
        const answer = (ok) => {
          setBook(withDay(withResult(book, { lickId: lick.id, shift: call.shift, yes: ok === 2 ? 1 : 0, tries: 1, bpm: r.bpm })));
          if (r.drill && practice) {
            grade([ok, ok], r.bpm);
            if (practice.graded) row.append(el("p", "note", nextTime(lickOf(lick.id))));
            practice.graded = false;
          }
          say.replaceWith(el("span", "lk-score", ["Not yet", "Almost", "Yes"][ok]));
          draw();
        };
        say.append(...["Not yet", "Almost", "Yes"].map((t, ok) => button(t, () => answer(ok), "seg")));
        row.append(el("b", null, `${lick.name} ${where(lick, call.shift)}`), el("span", "lk-score", plural(starts.size, "call")), say);
        box.append(row);
      }
      if (box.children.length) box.append(el("p", "note", "Turn the microphone on, and the page checks this for you."));
    }
    return box.children.length ? box : null;
  }

  // ---- practising one lick ----
  function practise(lick, key, bpm) {
    const form = key === null ? allKeysForm(lick) : practiceForm(lick, key);
    if (!form) return;
    stopBand();
    const back = practice ?? { setup: encodeShare(getState()), tune: getTune() };
    practice = { lickId: lick.id, key, form: formToText(form), setup: back.setup, tune: back.tune };
    keepPractice();
    player.stop();
    resultBox.hidden = true;
    setTune({ name: key === null ? `${lick.name}, all keys` : `${lick.name} ${where(lick, shiftTo(lick, key))}`, mine: null });
    apply(practiseLick(getState(), { form, beats: lick.beats, bpm }));
    startBand();
  }
  function backToTune(quietly = false) {
    if (!practice) return;
    stopBand();
    const setup = decodeShare(practice.setup);
    const tune = practice.tune;
    practice = null;
    keepPractice();
    resultBox.hidden = true;
    setTune(tune ?? { name: "", mine: null });
    if (setup) apply({ setup, kind: "restart" });
    if (quietly !== true) notice(tune?.name ? `Back to ${tune.name}.` : "Back to your tune.");
  }

  // ---- the section ----
  function hearLick(lick, strip2, btn) {
    const s = getState();
    if (btn.textContent === "Stop") return player.stop();
    btn.textContent = "Stop";
    player.play(lick.notes, { bpm: lick.bpm, swing: bandFeel(s.groove, s.pattern), onNote: (i) => strip2.light(i), onEnd: () => {
      strip2.light(-1);
      btn.textContent = "Hear it";
    } });
  }
  function card(lick) {
    const cells = keyCells(lick);
    const have = cells.filter((c) => c.yes).length;
    const box = el("details", "more lk-card");
    box.open = openCard === lick.id;
    const sum = el("summary");
    const title = el("span", "lk-title");
    title.append(el("b", null, lick.name), el("span", "lk-over", chordText(lick.over)));
    sum.append(title, el("span", "lk-have", `${have} of 12 keys`));
    box.append(sum);
    const body = el("div", "more-body");
    const fill = () => {
      if (body.children.length) return;
      const strip2 = tabView(lick.notes, { flats: flatsFor(lick.over), label: `Tab of ${lick.name}` });
      const row = el("div", "row");
      const hear = button("Hear it", () => hearLick(lick, strip2, hear));
      row.append(button("Practise it", () => practise(lick, keyOf(lick), lick.bpm), "btn small lk-go"), hear);
      if (allKeysForm(lick)) row.append(button("All 12 keys", () => practise(lick, null, lick.bpm)));
      const grid = el("div", "lk-keys");
      grid.setAttribute("role", "group");
      grid.setAttribute("aria-label", "Practise in a key");
      for (const c of cells) {
        const b = button("", () => practise(lick, c.key, c.yes || !c.tries ? lick.bpm : Math.round(lick.bpm * 0.75)), "lk-key");
        b.append(el("b", null, ROOTS[c.key]), el("span", null, c.yes ? `${c.yes}×` : c.tries ? "not yet" : "new"));
        b.classList.toggle("have", c.yes > 0);
        b.style.setProperty("--heat", String(Math.min(1, c.yes / 8)));
        b.setAttribute("aria-label", `${ROOTS[c.key]}: ${c.yes ? `came out ${plural(c.yes, "time")}, fastest ${c.bpm} BPM` : c.tries ? "did not come out yet" : "not played yet"}. Practise it here.`);
        b.title = c.yes ? `Fastest: ${c.bpm} BPM` : "";
        grid.append(b);
      }
      body.append(strip2, row, el("span", "label", "Practise it in a key"), grid, tunesField(lick), manage(lick));
    };
    box.append(body);
    if (box.open) fill();
    box.addEventListener("toggle", () => {
      if (box.open) {
        openCard = lick.id;
        fill();
      } else if (openCard === lick.id) openCard = null;
    });
    return box;
  }
  function tunesField(lick) {
    const list = library.map((t) => ({ t, n: placesFor(lick, t.form, t.beats ?? 4).length })).filter((x) => x.n).sort((a, b) => b.n - a.n || (a.t.name < b.t.name ? -1 : 1));
    const field = el("div", "field");
    if (!list.length) {
      field.append(el("p", "note", "No tune in the library has these chords."));
      return field;
    }
    const pick = el("select");
    pick.setAttribute("aria-label", `Tunes where ${lick.name} fits`);
    pick.append(Object.assign(el("option", null, `Play it in a tune (${list.length} fit)`), { value: "" }), ...list.map(({ t, n }) => Object.assign(el("option", null, `${t.name} (${plural(n, "place")})`), { value: t.id })));
    pick.addEventListener("change", () => {
      if (!pick.value) return;
      const id = pick.value;
      backToTune(true);
      if (book.calls === 0) setBook({ ...book, calls: 2 });
      if (!lickOf(lick.id).use) setBook(withChange(book, lick.id, { use: true }));
      loadTune(id);
    });
    field.append(pick);
    return field;
  }
  function manage(lick) {
    const row = el("div", "inline");
    const name = el("input", "lk-name");
    name.type = "text";
    name.maxLength = 60;
    name.value = lick.name;
    name.setAttribute("aria-label", "Name of the lick");
    name.addEventListener("change", () => {
      if (!name.value.trim()) return (name.value = lick.name);
      setBook(withChange(book, lick.id, { name: name.value.trim() }));
      draw();
    });
    const use = button("Call for it with the band", () => {
      setBook(withChange(book, lick.id, { use: !lick.use }));
      draw();
    });
    use.setAttribute("aria-pressed", String(lick.use));
    const gone = button("Delete", () => {
      const before = book;
      if (practice?.lickId === lick.id) backToTune();
      setBook(withoutLick(book, lick.id));
      draw();
      notice(`Deleted ${lick.name}.`, () => {
        setBook({ ...book, licks: before.licks.filter((l) => l.id === lick.id || lickOf(l.id)) });
        draw();
      });
    });
    row.append(name, use, gone);
    return row;
  }

  function drawNext() {
    const box = $("lick-next");
    const up = nextUp(book);
    const days = streak(book.days, localDay());
    const today = $("today");
    today.hidden = !up;
    box.hidden = !book.licks.length;
    if (!book.licks.length) return;
    const row = el("div", "row");
    if (up) {
      const label = `${up.lick.name} ${where(up.lick, shiftTo(up.lick, up.key))}`;
      const why = { due: up.lick.step || Object.keys(up.lick.keys).length ? "It is time to play this one again." : "It starts at half the tempo, and gets faster from there.", again: "It did not come out in this key yet, so it is a little slower.", new: "A new key for a lick you have." }[up.why];
      box.replaceChildren(el("span", "lr-k", `Practise next${days > 1 ? ` · ${days} days in a row` : ""}`), el("b", null, `${label} at ${up.bpm} BPM`), el("p", "note", why), row);
      row.append(button("Practise it", () => practise(up.lick, up.key, up.bpm), "btn small lk-go"));
      put(today, `Today: ${label}`);
    } else box.replaceChildren(el("span", "lr-k", "Practise next"), el("b", null, "Every lick is in all twelve keys"), el("p", "note", "Add a new one."), row);
    if (practice && !running) row.append(button("Back to your tune", backToTune));
  }
  function drawCalls() {
    const field = $("lick-calls-field");
    field.hidden = !book.licks.length;
    if (field.hidden) return;
    const seg = $("lick-calls");
    const words = { 0: "Off", 1: "Once a chorus", 2: "Twice a chorus", all: "Every place" };
    seg.replaceChildren(
      ...CALLS.map((c) => {
        const b = button(words[c], () => {
          setBook({ ...book, calls: c });
          draw();
          seg.querySelector('[aria-pressed="true"]')?.focus();
        }, "seg");
        b.setAttribute("aria-pressed", String(book.calls === c));
        return b;
      }),
    );
    $("lick-knock").setAttribute("aria-pressed", String(book.knock));
    drawFit();
  }
  let fitKey = "";
  function drawFit() {
    const s = getState();
    const fits = book.licks.filter((l) => l.use).map((l) => [l.name, placesFor(l, s.harmony.form, s.pattern.beats).length]);
    const yes = fits.filter((f) => f[1]);
    const text = practising()
      ? "You practise one lick now. Your tune is safe."
      : !(s.harmony.on || s.bass.on)
        ? "Switch Chords or Bass on: the page calls for a lick over the chords of the tune."
        : yes.length
          ? `In this tune: ${yes.map(([n, k]) => `${n} fits in ${plural(k, "place")}`).join(", ")}.`
          : "None of your licks fits the chords of this tune. Open a lick to find a tune for it.";
    put($("lick-fit"), text);
  }
  function draw() {
    drawNext();
    drawCalls();
    $("lick-list").replaceChildren(...book.licks.map(card));
  }

  resultBox = $("lick-result");
  const editor = createLickEditor({
    box: $("lick-editor"),
    listen,
    player,
    stopBand,
    getBeats: () => getState().pattern.beats,
    nextName: () => freeName(book),
    onSave(lick) {
      setBook(withDay(withLick(book, lick)));
      const mine = book.licks[book.licks.length - 1];
      openCard = mine.id;
      draw();
      $("lick-add").focus({ preventScroll: true });
      notice(`Saved ${mine.name}.`);
    },
    onClose: () => $("lick-add").focus({ preventScroll: true }),
  });
  $("lick-add").addEventListener("click", () => {
    resultBox.hidden = true;
    editor.add();
  });
  $("today").addEventListener("click", () => {
    const up = nextUp(book);
    if (up) practise(up.lick, up.key, up.bpm);
  });
  $("lick-knock").addEventListener("click", () => {
    setBook({ ...book, knock: !book.knock });
    drawCalls();
  });
  draw();

  return {
    onStart,
    onStop,
    onNote,
    follow,
    resultRows,
    /** A lick from a link of another page, such as the practice book. It is added once. */
    addFromLink(text) {
      const lick = lickFromLink(text);
      if (!lick) return notice("That lick could not be read.");
      const twin = twinOf(book, lick);
      if (!twin) setBook(withLick(book, lick));
      openCard = (twin ?? book.licks[book.licks.length - 1]).id;
      draw();
      notice(twin ? `${twin.name} is in your licks already.` : `Added ${lick.name} to your licks.`);
    },
    /** The page's setup changed. */
    sync() {
      const s = getState();
      const key = JSON.stringify([s.harmony.form, s.harmony.on, s.bass.on, s.pattern.beats]);
      if (key === fitKey) return;
      fitKey = key;
      drawFit();
      drawNext();
    },
    /** Another tune was picked: there is nothing to go back to. */
    newTune() {
      practice = null;
      keepPractice();
    },
    /** Another song is on the page. A lick that was practised stays behind, and nothing comes back. */
    leave() {
      practice = null;
      keepPractice();
      resultBox.hidden = true;
    },
    /** Back to the tune from before practising a lick. */
    back: backToTune,
    /** Beats where the page knocks, for the transport. */
    knocks(from, to) {
      if (!running || !book.knock) return [];
      const { at, total, places } = makePlan();
      if (!places.length) return [];
      const lead = getState().practice.countIn * getState().pattern.beats;
      return knocksIn(at, total, from - lead, to - lead).map((b) => b + lead);
    },
    quiet(on) {
      quiet = on;
    },
    practisedToday() {
      setBook(withDay(book));
      drawNext();
    },
    /** A phrase from a Listen report. */
    save(draft) {
      resultBox.hidden = true;
      editor.edit(draft);
    },
    add(name) {
      editor.add(name);
    },
    get book() {
      return book;
    },
    get plan() {
      return makePlan();
    },
  };
}
