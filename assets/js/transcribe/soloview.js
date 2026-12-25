// The section "On the guitar": the scrolling tab, the choice of another string for a note, and the 3D hands, which load only when they show.
import { fingering, placesOf, upper, clamp, STRING_NAMES } from "./hands.js?v=20261225y";

const $ = (id) => document.getElementById(id);
const NAMES = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];
const TOP = 40, ROW = 25, HEIGHT = 214;

/**
 * `get()` gives { t, rate, playing, loop, bars, chords, cam, draft }. `on` hears seek(t), locks(locks) and, for a draft, fix(note, semitones or null).
 * Gives { set, show, camera, draw }.
 */
export function createSoloView(get, on) {
  const cv = $("tab"), x = cv.getContext("2d");
  let notes = [], way = [], starts = [], xs = [], locks = {}, sel = null, now = "";
  let view = null, loading = null, shown = false, turn = { az: 0, el: 0 }, key = "", sharp = 1, seen3d = true;

  // ---- the tab: notes are spread by time, but close notes keep room for their numbers ----
  const xOf = (t) => {
    const i = upper(starts, t);
    if (!i) return (t - starts[0]) * 120;
    if (i === starts.length) return xs[i - 1] + (t - starts[i - 1]) * 90;
    return xs[i - 1] + ((xs[i] - xs[i - 1]) * (t - starts[i - 1])) / (starts[i] - starts[i - 1]);
  };
  const tOf = (p) => {
    const i = upper(xs, p);
    if (!i) return starts[0] + p / 120;
    if (i === xs.length) return starts[i - 1] + (p - xs[i - 1]) / 90;
    return starts[i - 1] + ((starts[i] - starts[i - 1]) * (p - xs[i - 1])) / (xs[i] - xs[i - 1]);
  };
  const head = () => Math.min(cv.clientWidth * 0.38, 400);
  // The note that sounds or sounded last, and if it still does.
  const current = (t) => { const i = upper(starts, t + 1e-4) - 1; return { i, on: i >= 0 && t < notes[i].t + Math.max(notes[i].len, 0.12) + 0.05 }; };

  function drawTab(s) {
    const w = cv.clientWidth, dp = Math.min(devicePixelRatio || 1, 2);
    if (!w) return;
    if (cv.width !== Math.round(w * dp)) { cv.width = Math.round(w * dp); cv.height = HEIGHT * dp; }
    x.setTransform(dp, 0, 0, dp, 0, 0);
    x.fillStyle = "#f3f3f1"; x.fillRect(0, 0, w, HEIGHT);
    const left = head() - xOf(s.t), bottom = TOP + 5 * ROW, has = s.loop.on && s.loop.b > s.loop.a;
    if (has) { const a = xOf(s.loop.a) + left; x.fillStyle = "#f9cdc3"; x.fillRect(a, 0, xOf(s.loop.b) + left - a, HEIGHT); }
    x.strokeStyle = "#8a8a86"; x.lineWidth = 1;
    for (let k = 0; k < 6; k++) { x.beginPath(); x.moveTo(0, TOP + k * ROW + 0.5); x.lineTo(w, TOP + k * ROW + 0.5); x.stroke(); }
    x.textBaseline = "middle"; x.textAlign = "left"; x.font = "11px Space Mono, monospace"; x.fillStyle = "#5a5a55";
    s.bars.forEach((t, i) => { const p = xOf(t) + left - 12; if (p < -30 || p > w) return; x.fillRect(p, TOP, 1.5, 5 * ROW + 1); x.fillText(String(i + 1), p + 2, 10); });
    // The chords, between the bar numbers and the strings. Where two would run into each other, the later one waits for its bar to come round.
    x.font = "700 13px Space Mono, monospace";
    let free = -Infinity;
    s.chords.forEach((c, i) => {
      const p = xOf(c.t) + left - 10, sounds = c.t <= s.t && !(s.chords[i + 1]?.t <= s.t);
      if (!c.name || p < -90 || p > w || p < free) return;
      x.fillStyle = sounds ? "#b3200c" : "#111"; x.fillText(c.name, p, 24);
      free = p + x.measureText(c.name).width + 6;
    });
    const cur = current(s.t);
    x.textAlign = "center";
    way.forEach((g, i) => {
      const p = xs[i] + left;
      if (p < -20 || p > w + 20) return;
      const y = TOP + g.s * ROW, lit = i === cur.i && cur.on;
      x.fillStyle = lit ? "#ff3b1f" : has && g.on >= s.loop.a && g.on < s.loop.b ? "#f9cdc3" : "#f3f3f1";
      if (lit || i === sel) { x.beginPath(); x.arc(p, y, 13, 0, 7); x.fill(); } else x.fillRect(p - (g.f > 9 ? 11 : 7), y - 9, g.f > 9 ? 22 : 14, 18);
      if (i === sel) { x.strokeStyle = "#111"; x.lineWidth = 2; x.stroke(); }
      x.fillStyle = i < cur.i ? "#5a5a55" : "#111";
      x.font = "700 16px Space Mono, monospace"; x.fillText(g.f, p, y + 1);
      if (locks[i] != null) x.fillRect(p - 7, y + 9, 14, 2);
      x.font = "12px Space Mono, monospace"; x.fillText(NAMES[notes[i].midi % 12], p, bottom + 24); x.fillText(g.k, p, bottom + 40);
    });
    x.fillStyle = "#ff3b1f"; x.fillRect(head() - 1, TOP - 12, 2, 5 * ROW + 24);
  }

  const say = (i) => `${NAMES[notes[i].midi % 12]}: ${STRING_NAMES[way[i].s]} string, ${way[i].f ? `fret ${way[i].f}, finger ${way[i].k}` : "open"}`;
  function words(s) {
    const cur = current(s.t), text = sel != null && !s.playing ? say(sel) : cur.i >= 0 ? say(cur.i) : "";
    if (text !== now) $("soloNow").textContent = now = text;
  }
  function spots() {
    const box = $("spots");
    box.textContent = "";
    if (sel == null) return;
    const button = (label, pressed, act) => { const b = Object.assign(document.createElement("button"), { type: "button", className: "btn sm", textContent: label }); b.setAttribute("aria-pressed", pressed); b.onclick = act; box.append(b); };
    const all = placesOf(notes[sel].midi);
    for (const k of all) button(`${STRING_NAMES[k.s]}, ${k.f ? `fret ${k.f}` : "open"}`, way[sel].s === k.s, () => change({ ...locks, [sel]: k.s }));
    if (locks[sel] != null) button(notes[sel].s != null ? "As written in the file" : "Let the page choose", false, () => { const { [sel]: _, ...rest } = locks; change(rest); });
    if (Object.keys(locks).length > 1) button("Undo all moved notes", false, () => change({}));
    // A draft that the page heard: the note itself can be wrong.
    if (get().draft) for (const [label, by] of [["Lower", -1], ["Higher", 1], ["Octave down", -12], ["Octave up", 12], ["Take this note out", null]]) button(label, false, () => on.fix(sel, by));
  }
  function finger() { way = fingering(notes, locks); view?.set(notes, way); key = ""; spots(); }
  function change(next) { locks = next; on.locks(locks); finger(); }

  // ---- the hands ----
  async function load() {
    const say = (text) => ($("handsWait").textContent = text);
    say("Loading the guitar and the hands ...");
    try {
      const [{ createGuitarView }, models] = await Promise.all([
        import("./guitarview.js?v=20261225y"),
        fetch("assets/transcribe/hands.json?v=20261225y").then((r) => { if (!r.ok) throw new Error("no hands"); return r.json(); }),
      ]);
      view = createGuitarView($("guitar"), models);
      view.set(notes, way); key = "";
      say("");
    } catch (e) {
      loading = null; // the button can try again
      say(/webgl/i.test(e.message) ? "The 3D view needs WebGL, which this browser has turned off. The tab and the sound still work." : "The hands did not load. The tab and the sound still work.");
    }
  }
  let last = 0, frames = 0, spent = 0;
  // A slow device gets a picture with fewer points, so the hands keep moving.
  function pace(playing) {
    const now = performance.now(), d = now - last;
    last = now;
    if (!playing || d > 400) { frames = spent = 0; return; }
    spent += d;
    if (++frames < 45) return;
    if (spent / frames > 27 && sharp > 0.45) sharp *= 0.78;
    frames = spent = 0;
  }
  function drawHands(s) {
    if (!view || !shown || !seen3d) return;
    pace(s.playing);
    const w = $("stage3d").clientWidth, h = $("stage3d").clientHeight, dp = Math.max(0.6, Math.min(devicePixelRatio || 1, 2) * sharp);
    const size = [w, h, dp].join(), next = [size, s.t, s.rate, s.cam, turn.az, turn.el].join("|");
    if (!w || (next === key && !s.playing)) return;
    if (!key.startsWith(`${size}|`)) view.size(w, h, dp);
    key = next;
    view.draw({ t: s.t, rate: s.rate, playing: s.playing, cam: s.cam, ...turn });
  }
  new IntersectionObserver((e) => (seen3d = e[e.length - 1].isIntersecting)).observe($("stage3d"));

  // ---- pointer: a drag moves, a tap picks ----
  function drag(el, move, tap) {
    let at = null, far = 0;
    el.addEventListener("pointerdown", (e) => { at = [e.clientX, e.clientY]; far = 0; el.setPointerCapture(e.pointerId); });
    el.addEventListener("pointermove", (e) => {
      if (!at) return;
      const dx = e.clientX - at[0], dy = e.clientY - at[1];
      far += Math.abs(dx) + Math.abs(dy); at = [e.clientX, e.clientY];
      if (far > 6) move(dx, dy, e);
    });
    el.addEventListener("pointerup", (e) => { if (at && far <= 6) tap?.(e); at = null; });
    el.addEventListener("pointercancel", () => (at = null));
  }
  drag(cv, (dx) => on.seek(Math.max(0, tOf(xOf(get().t) - dx))), (e) => {
    const p = e.clientX - cv.getBoundingClientRect().left - head() + xOf(get().t);
    const near = xs.reduce((b, v, i) => (Math.abs(v - p) < Math.abs(xs[b] - p) ? i : b), 0);
    if (Math.abs(xs[near] - p) > 24) sel = null; else { sel = near; on.pick(starts[near]); }
    spots();
  });
  drag($("guitar"), (dx, dy, e) => { turn = { az: clamp(turn.az - dx * 0.006, -1.1, 1.1), el: e.pointerType === "mouse" ? clamp(turn.el - dy * 0.005, -0.7, 0.7) : turn.el }; });

  return {
    /** The notes to show, or null for none. `pick` is the note that stays chosen. */
    set(list, moved, pick = null) {
      notes = list || []; locks = { ...moved }; sel = pick != null && pick < notes.length ? pick : null; starts = notes.map((n) => n.t);
      xs = [0];
      for (let i = 1; i < notes.length; i++) xs[i] = xs[i - 1] + clamp((starts[i] - starts[i - 1]) * 170, 30, 150);
      $("solo").hidden = !notes.length;
      finger();
    },
    /** Shows or hides the hands. */
    show(yes) {
      shown = yes && notes.length > 0;
      $("stage3d").hidden = $("cams").hidden = !shown;
      if (shown && !loading) loading = load();
      key = "";
    },
    camera() { turn = { az: 0, el: 0 }; view?.forget(); key = ""; },
    draw() { if (!notes.length) return; const s = get(); drawTab(s); words(s); drawHands(s); },
  };
}
