// Add a lick: play it, see it as tab, fix a note on the neck, choose its chords, save it. Browser only.
//
// Your hands are on the guitar, so nothing is typed: the page finds the start and the end of the lick by itself
// (line.js), writes the notes, and suggests the chords (lickchords.js).
import { readLine, followLine } from "./line.js?v=20261224f";
import { SHAPES, barsFor, barsNeeded, fitBars, beatsOf, onGrid, guessChords, keyFor } from "./lickchords.js?v=20261224f";
import { flatsFor } from "./places.js?v=20261224f";
import { tab } from "./fretboard.js?v=20261224f";
import { ROOTS } from "./chords.js?v=20261224f";
import { noteName } from "./analysis.js?v=20261224f";
import { MAX_NOTES } from "./book.js?v=20261224f";
import { tabView, neckView, el, button } from "./tabview.js?v=20261224f";

/** Seconds of sound kept from before the first note. */
const LEAD = 0.5;

function join(blocks) {
  const out = new Float32Array(blocks.reduce((n, b) => n + b.length, 0));
  let at = 0;
  for (const b of blocks) {
    out.set(b, at);
    at += b.length;
  }
  return out;
}

/**
 * @param {{box:HTMLElement, listen:object, player:object, getBeats:()=>number, stopBand:()=>void,
 *   onSave:(lick:{name:string, over:string[][], beats:number, bpm:number, notes:object[]})=>void, onClose:()=>void, nextName:()=>string}} o
 */
export function createLickEditor({ box, listen, player, getBeats, stopBand, onSave, onClose, nextName }) {
  let phase = "closed"; // closed, asking, wait, hear, edit
  let notes = []; // { midi, beat, dur, string?, sure? }
  let bpm = 120;
  let beats = 4;
  let take = null; // { samples, rate }
  let given = null; // chords from a take with the band
  let tapped = false; // the notes come from the neck, not from the guitar
  let choice = null; // { id, key, over }
  let other = false;
  let sel = null;
  let insert = false;
  let error = "";
  let wasOn = false;
  let name = "";
  let playing = "";
  let round = 0;
  let live = null;
  let shown = "closed";

  const last = () => notes[notes.length - 1].beat;
  const fresh = () => {
    notes = [];
    take = null;
    given = null;
    tapped = false;
    choice = null;
    other = false;
    sel = null;
    insert = false;
    error = "";
  };

  // ---- listening ----
  async function record() {
    const id = ++round;
    player.stop();
    stopBand();
    error = "";
    phase = "asking";
    draw();
    const ok = await listen.open();
    if (id !== round) return;
    if (!ok) {
      error = "The page needs the microphone to hear your guitar. You can also tap the lick on the neck.";
      phase = notes.length ? "edit" : "start";
      return draw();
    }
    phase = "wait";
    draw();
    const follow = followLine();
    let blocks = [];
    let heard = 0; // samples
    let was = "wait";
    const t0 = performance.now();
    listen.tap((block, rate) => {
      if (id !== round) return;
      blocks.push(block);
      heard += block.length;
      // Two looks at each block, so a fast note is seen twice.
      const recent = join(blocks.slice(-4));
      let now = was;
      for (const back of [block.length >> 1, 0]) now = follow.push(recent.subarray(0, recent.length - back), rate, (heard - back) / rate);
      const st = follow.state;
      if (now === "wait") {
        while (blocks.length > 5 && (blocks.length - 1) * block.length > LEAD * 2 * rate) blocks.shift();
      }
      if (now === "done") return read(blocks, rate);
      if (now !== was) {
        phase = now;
        was = now;
        draw();
      }
      if (live) {
        live.meter.value = Math.max(0, Math.min(1, (st.level + 65) / 55));
        if (now === "hear") live.word.textContent = st.midi === null ? "" : noteName(st.midi, true);
        if (now === "wait" && performance.now() - t0 > 7000) live.help.textContent = "No single notes yet. If the bar does not move, check which microphone your browser uses. If it moves, play louder, one note at a time.";
      }
      done = () => read(blocks, rate);
    });
  }
  let done = null;

  function read(blocks, rate) {
    round++;
    listen.tap(null);
    const samples = join(blocks);
    const found = readLine(samples, rate).slice(0, MAX_NOTES);
    if (found.length < 2) {
      error = "That was not a clear line. Play nearer to the microphone, one note at a time.";
      phase = notes.length ? "edit" : "start";
      return draw();
    }
    fresh();
    beats = getBeats() === 3 ? 3 : 4;
    const time = beatsOf(found);
    bpm = Math.max(40, Math.min(300, time.bpm ?? 120));
    const grid = onGrid(time.beats);
    notes = found.map((n, i) => ({ midi: n.midi, beat: grid[i], dur: Math.max(0.1, (n.dur * bpm) / 60), sure: n.sure }));
    const from = Math.max(0, Math.floor((found[0].at - 0.15) * rate));
    take = { samples: samples.slice(from, Math.ceil((found[found.length - 1].at + found[found.length - 1].dur + 0.3) * rate)), rate };
    phase = "edit";
    draw();
  }

  // ---- changing notes ----
  function pickFret(midi, string) {
    player.play([{ midi, beat: 0 }]);
    if (sel !== null && !insert) notes = notes.map((n, i) => (i === sel ? { ...n, midi, string, sure: true } : n));
    else {
      // A new note sits halfway to the next one, or an eighth after the last.
      const i = sel ?? notes.length - 1;
      const a = notes[i];
      const b = notes[i + 1];
      const beat = !a ? 0 : b ? (a.beat + b.beat) / 2 : a.beat + 0.5;
      notes = [...notes.slice(0, i + 1), { midi, string, beat, dur: 0.5, sure: true }, ...notes.slice(i + 1)];
      if (sel !== null) sel++;
    }
    draw();
  }
  function removeNote() {
    const i = sel ?? notes.length - 1;
    player.stop();
    notes = notes.filter((_, k) => k !== i);
    insert = false;
    sel = sel === null || notes.length < 1 ? null : Math.min(i, notes.length - 1);
    draw();
  }
  function startOn(beat) {
    const by = beat - notes[0].beat;
    notes = notes.map((n) => ({ ...n, beat: n.beat + by }));
    draw();
  }

  // ---- drawing ----
  const row = (...kids) => {
    const r = el("div", "row");
    r.append(...kids.filter(Boolean));
    return r;
  };
  const drawKeepingFocus = (key) => {
    draw();
    box.querySelector(`[data-key="${key}"]`)?.focus({ preventScroll: true });
  };

  function drawListening() {
    const words = { asking: "Allow the microphone", wait: "Play your lick", hear: "" };
    const help = { asking: "Your browser asks for it. The sound stays on this device.", wait: "The page starts at your first note and stops when you stop.", hear: "Stop playing when the lick is over." };
    const card = el("div", `lk-ear ${phase}`);
    card.setAttribute("role", "status");
    const word = el("strong", "lk-word", words[phase]);
    const meter = el("progress");
    meter.max = 1;
    meter.value = 0;
    meter.setAttribute("aria-label", "Microphone level");
    const text = el("p", "note", help[phase]);
    live = { word, meter, help: text };
    card.append(word, ...(phase === "asking" ? [] : [meter]), text);
    card.append(row(phase === "hear" && button("Done", () => done?.()), button("Cancel", () => (notes.length ? ((phase = "edit"), round++, listen.tap(null), draw()) : close())), phase !== "hear" && button("Tap it on the neck", tapIt)));
    return card;
  }

  function tapIt() {
    round++;
    listen.tap(null);
    fresh();
    beats = getBeats() === 3 ? 3 : 4;
    bpm = 120;
    tapped = true;
    phase = "edit";
    draw();
  }

  function drawChords() {
    const out = [];
    const ideas = guessChords(notes, { beats });
    if (!choice) choice = given ? { id: "band", over: given } : ideas[0];
    if (!choice) return out;
    const text = (over) => over.map((b) => b.join(" ")).join(" | ");
    out.push(el("span", "label", "Which chords do you play it over?"));
    const list = el("div", "lk-ideas");
    list.setAttribute("role", "group");
    list.setAttribute("aria-label", "Chords");
    const idea = (g, note) => {
      const b = button("", () => {
        other = false;
        choice = g;
        drawKeepingFocus(key);
      }, "lk-idea");
      const key = `chords-${text(g.over)}`;
      b.dataset.key = key;
      b.append(el("b", null, text(g.over)), el("span", null, note));
      b.setAttribute("aria-pressed", String(!other && text(choice.over) === text(g.over)));
      return b;
    };
    if (given) list.append(idea({ id: "band", over: given }, "In your take"));
    for (const g of ideas) if (!given || text(g.over) !== text(given)) list.append(idea(g, g.name));
    const more = button("", () => {
      other = true;
      if (choice.id === "band") choice = ideas[0] ?? { id: "min", key: 2, over: barsFor("min", 2) };
      drawKeepingFocus("chords-other");
    }, "lk-idea");
    more.dataset.key = "chords-other";
    more.append(el("b", null, "Other chords"), el("span", null, "Pick the type and the key"));
    more.setAttribute("aria-pressed", String(other));
    list.append(more);
    out.push(list);
    if (other) {
      const type = el("select");
      type.setAttribute("aria-label", "Type");
      type.dataset.key = "type";
      type.append(...SHAPES.map((s) => Object.assign(el("option", null, s.name), { value: s.id, selected: s.id === choice.id })));
      const key = el("select");
      key.setAttribute("aria-label", "Key");
      key.dataset.key = "key";
      key.append(...ROOTS.map((r, i) => Object.assign(el("option", null, r), { value: String(i), selected: i === choice.key })));
      const set = (id, k, focus) => {
        choice = { id, key: k, over: barsFor(id, k, barsNeeded(last(), beats)) };
        drawKeepingFocus(focus);
      };
      type.addEventListener("change", () => set(type.value, keyFor(notes, type.value, beats), "type"));
      key.addEventListener("change", () => set(choice.id, Number(key.value), "key"));
      const line = el("div", "inline");
      line.append(type, "in", key, el("b", null, text(choice.over)));
      out.push(line);
    }
    // Where the first note falls: only the player knows this for sure.
    const start = el("select");
    start.setAttribute("aria-label", "The first note is on");
    start.dataset.key = "start";
    const at = Math.round(notes[0].beat * 2) / 2;
    const spots = Array.from({ length: beats * 2 }, (_, i) => i / 2);
    const say = (b) => `${Math.floor(((b % beats) + beats) % beats) + 1}${b % 1 ? " and" : ""}`;
    const group = (label, list2) => {
      const g = el("optgroup");
      g.label = label;
      g.append(...list2.map((b) => Object.assign(el("option", null, say(b)), { value: String(b), selected: b === at })));
      return g;
    };
    start.append(group("In the first bar", spots), group("Before the first bar (pick-up)", spots.filter((b) => b >= beats / 2).map((b) => b - beats)));
    start.addEventListener("change", () => {
      startOn(Number(start.value));
      box.querySelector('[data-key="start"]')?.focus({ preventScroll: true });
    });
    const line = el("div", "inline");
    line.append("The first note is on beat", start);
    out.push(line);
    return out;
  }

  function drawEdit() {
    const out = [];
    const flats = choice ? flatsFor(choice.over) : true;
    const unsure = new Map(notes.flatMap((n, i) => (n.sure === false ? [[i, "unsure"]] : [])));
    out.push(el("p", "note", !notes.length ? "Tap the notes in the order of the lick." : insert ? "Tap the new note on the neck." : sel !== null ? "Tap the right place on the neck, or delete this note." : !tapped ? `${unsure.size ? "The page is not sure about the notes with a dashed line. " : ""}Is a note wrong? Tap it in the tab.` : "Tap the next note. To change a note, tap it in the tab."));
    if (notes.length) {
      const strip = tabView(notes, { flats, selected: sel, marks: unsure, markText: "not sure", onPick: (i) => {
        insert = false;
        sel = sel === i ? null : i;
        if (sel !== null) player.play([{ midi: notes[i].midi, beat: 0 }]);
        const x = box.querySelector(".tab").scrollLeft;
        draw();
        const t = box.querySelector(".tab");
        t.scrollLeft = x;
        t.children[i + 1]?.focus({ preventScroll: true });
      } });
      out.push(strip);
      const ended = (b, text) => () => {
        playing = "";
        b.textContent = text;
        strip.light(-1);
      };
      const hear = button("Hear the tab", () => {
        if (playing === "tab") return player.stop();
        player.stop();
        playing = "tab";
        hear.textContent = "Stop";
        player.play(notes, { bpm, onNote: (i) => strip.light(i), onEnd: ended(hear, "Hear the tab") });
      });
      const mine = take && button("Hear my guitar", () => {
        if (playing === "take") return player.stop();
        player.stop();
        playing = "take";
        mine.textContent = "Stop";
        player.recording(take.samples, take.rate, ended(mine, "Hear my guitar"));
      });
      out.push(row(hear, mine, button(take ? "Play it again" : "Play it on the guitar", record)));
    }
    if (sel !== null || tapped) {
      out.push(neckView(sel !== null && !insert ? tab(notes)[sel] : null, pickFret));
      if (notes.length) {
        const add = sel !== null && button("Add a note after it", () => {
          insert = !insert;
          draw();
        });
        if (add) add.setAttribute("aria-pressed", String(insert));
        out.push(row(button(sel === null ? "Delete the last note" : "Delete this note", removeNote), add, sel !== null && button("Finish", () => {
          sel = null;
          insert = false;
          draw();
        })));
      }
    }
    if (notes.length > 2) {
      out.push(...drawChords());
      const label = el("label", "label", "Name");
      const input = el("input", "lk-name");
      input.type = "text";
      input.maxLength = 60;
      input.autocomplete = "off";
      input.placeholder = nextName();
      input.value = name;
      input.addEventListener("input", () => (name = input.value));
      input.addEventListener("keydown", (e) => e.key === "Enter" && save());
      label.append(input);
      out.push(label, row(button("Save this lick", save, "btn lk-main")));
    }
    return out;
  }

  function draw() {
    live = null;
    box.hidden = phase === "closed";
    const moved = (phase === "edit") !== (shown === "edit") || shown === "closed";
    shown = phase;
    if (phase === "closed") return box.replaceChildren();
    const head = el("div", "panel-head");
    head.append(el("h3", null, phase !== "edit" ? "Add a lick" : take ? "Is this your lick?" : tapped ? "Tap your lick" : "Save this phrase"), button("Close", close));
    const body = phase === "edit" ? drawEdit() : phase === "start" ? [row(button("Play it on the guitar", record, "btn lk-main"), button("Tap it on the neck", tapIt))] : [drawListening()];
    const problem = error ? [Object.assign(el("p", "note lk-error", error), { role: "alert" })] : [];
    box.replaceChildren(head, ...problem, ...body);
    // The next step must be on the screen: your hands are on the guitar.
    if (moved) box.scrollIntoView({ block: phase === "edit" ? "start" : "center", behavior: "smooth" });
  }

  function save() {
    if (!choice || notes.length < 3) return;
    player.stop();
    const lick = { name: name.trim(), over: fitBars(choice.over, last(), beats), beats, bpm, notes: notes.map(({ sure, ...n }) => n) };
    name = "";
    phase = "closed";
    draw();
    onSave(lick);
  }
  function close() {
    round++;
    listen.tap(null);
    player.stop();
    fresh();
    phase = "closed";
    draw();
    if (!wasOn) listen.close();
    onClose();
  }

  return {
    get open() {
      return phase !== "closed";
    },
    /** Starts to listen at once. */
    add(called = "") {
      fresh();
      name = called;
      wasOn = listen.on;
      record();
    },
    /** A phrase from a take, with the chords the band played under it. */
    edit(draft) {
      round++;
      listen.tap(null);
      fresh();
      wasOn = true;
      name = "";
      ({ notes, bpm, beats } = draft);
      given = draft.over;
      phase = "edit";
      draw();
    },
    /** The band starts: the microphone hears it, so the lick must wait. */
    bandOn() {
      if (phase === "closed" || phase === "edit" || phase === "start") return;
      round++;
      listen.tap(null);
      phase = notes.length ? "edit" : "start";
      draw();
    },
  };
}
