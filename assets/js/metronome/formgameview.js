// The form game on the page: hides the chart, takes your taps while the band plays, and shows how you did. Browser only.
import { chorusesFor, formMarks, scoreForm, nearFor } from "./formgame.js?v=20270102b";
import { detectForm } from "./sections.js?v=20270102b";
import { el, button } from "./tabview.js?v=20270102b";

const $ = (id) => document.getElementById(id);

export function initFormGame({ transport, getState, getTuneName, startBand, stopBand, onQuiet, onDone, notice, beatNow }) {
  let game = null; // { marks, taps, total, beats, lead, key }
  const bar = $("form-tap");
  const big = $("form-tap-go");
  const left = $("form-tap-left");
  const resultBox = $("form-result");

  const keyOf = (s) => JSON.stringify([s.harmony.form, s.pattern.beats, s.practice]);
  const words = () => (detectForm(getState().harmony.form)?.sections.length > 1 ? "each new section, and the top" : "the top of each chorus");

  function show(on) {
    document.body.classList.toggle("form-game", on);
    bar.hidden = !on;
    $("tap").disabled = on; // the tempo must not change under the game
    if (on) bar.style.bottom = `${document.querySelector(".transport, .dock").offsetHeight}px`;
  }
  async function begin() {
    const s = getState();
    if (!s.harmony.on && !s.bass.on) return notice("Switch Chords or Bass on first: you need to hear the changes.");
    if (s.harmony.form.length < 8) return notice("Pick a tune with eight bars or more first.");
    stopBand();
    resultBox.hidden = true;
    const { beats } = s.pattern;
    const choruses = chorusesFor(s.harmony.form.length);
    game = { marks: formMarks(s.harmony.form, beats, choruses), taps: [], total: choruses * s.harmony.form.length * beats, beats, lead: s.practice.countIn * beats, key: keyOf(s) };
    onQuiet(true);
    show(true);
    big.textContent = "Tap here";
    left.textContent = `Tap at the start of ${words()}. ${choruses} choruses. The first top is free.`;
    await startBand();
    if (!transport.running) end();
  }
  function end() {
    game = null;
    show(false);
    onQuiet(false);
  }
  function tap() {
    if (!game || !transport.running) return;
    const beat = beatNow() - game.lead;
    if (beat < game.beats / 2) return;
    game.taps.push(beat);
    big.classList.remove("hit");
    void big.offsetWidth;
    big.classList.add("hit");
    left.textContent = `${game.taps.length} tap${game.taps.length === 1 ? "" : "s"}`;
  }
  /** "2 beats late" */
  function away(off, beats) {
    const n = Math.round(Math.abs(off));
    const way = off > 0 ? "late" : "early";
    return n === beats ? `1 bar ${way}` : `${n} beat${n === 1 ? "" : "s"} ${way}`;
  }
  /** Shows how it went, and gives it back. */
  function results({ marks, taps, beats }) {
    const r = scoreForm(marks, taps, beats, nearFor(getState().pattern.bpm));
    const good = r.marks.filter((m) => m.verdict === "right").length;
    const head = el("div", "panel-head");
    head.append(el("h3", null, good === r.marks.length && !r.extra ? "You hear this form" : `${good} of ${r.marks.length} in the right place`), button("Close", () => (resultBox.hidden = true)));
    const list = el("div", "fg-list");
    const choruses = Math.max(...r.marks.map((m) => m.chorus)) + 1;
    for (let c = 0; c < choruses; c++) {
      const row = el("div", "fg-row");
      row.append(el("span", "label", `Chorus ${c + 1}`));
      for (const m of r.marks.filter((x) => x.chorus === c)) {
        const cell = el("span", `fg-mark ${m.verdict}`);
        cell.append(el("b", null, m.label === "Top" ? "Next top" : m.label), el("span", null, m.verdict === "missed" ? "no tap" : m.verdict === "right" ? "right" : away(m.off, beats)));
        row.append(cell);
      }
      list.append(row);
    }
    const first = r.marks.find((m) => m.verdict !== "right");
    const text = r.extra ? `${r.extra} tap${r.extra === 1 ? " was" : "s were"} not near a new section. ` : "";
    const tip = first ? `Listen for ${first.label === "Top" ? "the turn back to the top" : `the start of ${first.label}`} in chorus ${first.chorus + 1}.` : "Next: play a solo while you count the form in your head.";
    const row = el("div", "row");
    row.append(button("Play it again", begin, "btn small"));
    resultBox.replaceChildren(head, list, el("p", "note", text + tip), row);
    resultBox.hidden = false;
    resultBox.scrollIntoView({ block: "center", behavior: "smooth" });
    return r;
  }

  $("form-go").addEventListener("click", begin);
  // Down, not click: a click comes when the finger leaves, which is late.
  big.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    tap();
  });
  document.addEventListener(
    "keydown",
    (e) => {
      if (!game || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key !== "Enter" && e.key !== "t" && e.key !== "T") return;
      e.preventDefault();
      e.stopPropagation();
      tap();
    },
    true,
  );

  return {
    get on() {
      return game !== null;
    },
    /** Called many times a second while the band plays. */
    follow(beat) {
      if (!game) return;
      if (keyOf(getState()) !== game.key) return end(); // another tune: the game is over
      if (beat - game.lead < game.total + game.beats * 0.75) return;
      const done = game;
      stopBand();
      const r = results(done);
      onDone(getTuneName(), r);
    },
    /** The band stopped. */
    onStop() {
      if (game) end();
    },
  };
}
