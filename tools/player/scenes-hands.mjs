// What a person does with the hands in 3D: watches them play a phrase from every side, on a computer and on a phone, and looks where the finger is.
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./player.mjs";
import { key, openSolo } from "./scenes-solo.mjs";
import { midiFile } from "../../test/helpers/midi.mjs";

// A line that asks a lot of the hand: one position across the strings, a leap up the neck, a stretch, a long note.
const LINE = [55, 59, 62, 65, 69, 72, 76, 81, 79, 74, 70, 67, 63, 60, 57, 53, 49, 45];
const BEAT = 0.5;
const FILE = Buffer.from(midiFile({ tracks: [{ name: "Solo", channel: 0, notes: LINE.map((midi, i) => [i * 480, 440, midi, 80]) }] }));

/** Watches the canvas while the page draws. Per frame: the time, what the page says of the note, the red badge, how much skin is in the picture and how much of it changed. Keeps some of the pictures. */
export const watch = (page, seconds, keep) =>
  page.evaluate(
    ([seconds, keep]) =>
      new Promise((done) => {
        const cv = document.querySelector("#guitar"), W = 1100, H = Math.round((W * cv.height) / cv.width);
        const small = Object.assign(document.createElement("canvas"), { width: W, height: H }), x = small.getContext("2d", { willReadFrequently: true });
        const frames = [], film = [], began = performance.now();
        let before = null;
        const look = (now) => {
          x.drawImage(cv, 0, 0, W, H);
          const d = x.getImageData(0, 0, W, H).data, red = new Uint8Array(W * H);
          let skin = 0, changed = 0;
          for (let i = 0; i < W * H; i++) {
            const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
            red[i] = r > 225 && g < 110 && b < 90 ? 1 : 0;
            if (r > 120 && r > g * 1.15 && g > b * 1.05 && b > 60) skin++;
            if (before && Math.abs(r - before[i * 4]) + Math.abs(g - before[i * 4 + 1]) > 40) changed++;
          }
          before = d;
          // The badge is a disc; the sounding string is a thin line and drops out here.
          let n = 0, sx = 0, sy = 0;
          for (let v = 2; v < H - 2; v++)
            for (let u = Math.round(W * 0.42); u < W - 2; u++) {
              if (!red[v * W + u]) continue;
              let c = 0;
              for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) c += red[(v + q) * W + u + p];
              if (c >= 16) { n++; sx += u; sy += v; }
            }
          frames.push({ t: (now - began) / 1000, says: document.querySelector("#soloNow").textContent, badge: n > 3 ? [sx / n / W, sy / n / W] : null, skin: skin / (W * H), changed: changed / (W * H) });
          if (film.length < keep && now - began > (film.length / keep) * seconds * 1000) film.push(small.toDataURL("image/jpeg", 0.85));
          now - began < seconds * 1000 ? requestAnimationFrame(look) : done({ frames, film });
        };
        requestAnimationFrame(look);
      }),
    [seconds, keep],
  );

/** Keeps the pictures as one page for a person to look at. No check can say that a hand looks human. */
export function save(name, film) {
  if (!process.env.SHOTS) return;
  fs.mkdirSync(process.env.SHOTS, { recursive: true });
  fs.writeFileSync(path.join(process.env.SHOTS, `${name}.html`), film.map((f) => `<img width="32%" src="${f}">`).join("\n"));
}

/** Least squares of y over the columns of X. Gives the largest miss. */
function worstFit(X, y) {
  const n = X[0].length, A = Array.from({ length: n }, (_, i) => [...Array.from({ length: n }, (_, j) => X.reduce((s, r) => s + r[i] * r[j], 0)), X.reduce((s, r, k) => s + r[i] * y[k], 0)]);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[i][i])) [A[i], A[j]] = [A[j], A[i]];
    for (let j = 0; j < n; j++) if (j !== i) { const m = A[j][i] / A[i][i]; for (let k = i; k <= n; k++) A[j][k] -= m * A[i][k]; }
  }
  const w = A.map((r, i) => r[n] / r[i]);
  return Math.max(...X.map((r, k) => Math.abs(r.reduce((s, v, i) => s + v * w[i], 0) - y[k])));
}

const STRINGS = ["high E", "B", "G", "D", "A", "low E"];

/** The camera of the first view stands still. So the badge at the fingertip must follow the frets of a real neck, where each fret is a twelfth of an octave. The line must use at least `least` frets. */
export function fingertip(seen, least = 5) {
  const X = [], x = [], y = [], frets = new Set();
  for (const { says, badge } of seen) {
    const m = says.match(/: (.+) string, fret (\d+)/);
    if (!m || !badge) continue;
    const f = Number(m[2]);
    frets.add(f);
    // Just behind the fret, and across the neck by string; the strings fan out a little toward the bridge.
    const at = 2 ** (-f / 12) * (1 + 0.36 * (2 ** (1 / 12) - 1)), s = STRINGS.indexOf(m[1]) - 2.5;
    X.push([1, at, s, s * at]);
    x.push(badge[0]);
    y.push(badge[1]);
  }
  const one = 0.0561 * 0.65 * 0.7; // about one fret in the middle of the neck, as a part of the picture
  const across = worstFit(X, y), along = worstFit(X.map((r) => r.slice(0, 2)), x);
  return { what: "The fingertip against the tab, frame by frame", meant: "at the fret and string that the tab says, within a third of a fret and half a string", said: `${X.length} pictures, ${frets.size} frets, off by ${(along / one).toFixed(2)} fret and ${(across / 0.0105).toFixed(2)} string at most`, ok: X.length > 12 && frets.size >= least && along < one / 3 && across < 0.0105 / 2 };
}

export const handScenes = {
  hands: {
    says: "Transcribe: watches the hands play a line in all four views, on a computer and on a phone, and checks the finger against the tab.",
    options: { guitar: "made", path: "/transcribe.html" },
    async run(p) {
      const { page } = p, checks = [];
      await openSolo(p, FILE, "line.mid");
      const seen = {};
      for (const [size, width, height] of [["computer", 1180, 900], ["phone", 390, 844]]) {
        await page.setViewportSize({ width, height });
        await page.locator("#guitar").scrollIntoViewIfNeeded();
        for (const cam of ["both", "hand", "pick", "eyes"]) {
          await page.locator(`[data-cam="${cam}"]`).click();
          await page.locator("#stage3d").scrollIntoViewIfNeeded();
          await key(p, "1"); // the first saved loop: the whole line, from its start
          await sleep(300);
          await key(p, " ");
          const { frames, film } = await watch(page, LINE.length * BEAT - 0.5, 24);
          await key(p, " ");
          save(`hands-${size}-${cam}`, film);
          seen[`${size} ${cam}`] = frames;
          const still = frames.slice(1).filter((f) => f.changed === 0).length / (frames.length - 1), skin = Math.min(...frames.map((f) => f.skin)), rate = frames.length / frames.at(-1).t;
          checks.push({ what: `${size}, ${cam}: the hands while it plays`, meant: "in the picture the whole time, and moving", said: `skin in ${(100 * skin).toFixed(1)}% of the picture or more, moving in ${(100 * (1 - still)).toFixed(0)}% of ${frames.length} pictures (${rate.toFixed(0)} a second here, without a graphics card)`, ok: skin > 0.004 && still < 0.5 && frames.length > 12 });
        }
      }
      checks.push(fingertip(seen["computer both"]));
      return checks;
    },
  },
};
