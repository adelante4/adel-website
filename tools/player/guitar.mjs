// Real recorded guitars, and a few other instruments, for the simulated player. The recordings are fetched once and kept outside the repo.
// They are from tonejs-instruments (github.com/nbrosowsky/tonejs-instruments), CC BY 3.0.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pluck, midiHz } from "../../test/helpers/synth.mjs";

const FROM = "https://raw.githubusercontent.com/nbrosowsky/tonejs-instruments/master/samples";
const DIR = process.env.GUITARS ?? path.join(os.tmpdir(), "player-guitars");
// The names of the files. D5 of the nylon guitar is left out: it sounds a half step above its name.
const FILES = {
  electric: ["E2", "A2", "C3", "A3", "C4", "A4", "C5", "A5", "C6"],
  acoustic: ["D2", "E2", "F2", "G2", "A2", "B2", "C3", "D3", "E3", "F3", "G3", "A3", "B3", "C4", "D4", "E4", "F4", "G4", "A4", "B4", "C5", "D5"],
  saxophone: ["Cs3", "E3", "G3", "B3", "D4", "F4", "G4", "As4", "C5", "Ds5", "F5", "Gs5"],
  trumpet: ["F3", "A3", "C4", "Ds4", "F4", "G4", "As4", "D5", "F5", "A5"],
  trombone: ["F2", "As2", "D3", "F3", "As3", "D4", "F4"],
  flute: ["C4", "E4", "A4", "C5", "E5", "A5", "C6"],
  violin: ["A3", "C4", "E4", "G4", "A4", "C5", "E5", "G5", "A5"],
  piano: ["A2", "C3", "D3", "A3", "C4", "D4", "A4", "C5", "D5", "A5"],
  "bass-electric": ["E1", "G1", "As1", "Cs2", "E2", "G2", "As2", "Cs3"],
  nylon: ["B1", "D2", "E2", "A2", "B2", "D3", "E3", "G3", "A3", "B3", "E4", "A4", "B4", "E5", "G5", "A5"],
};
const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const RATE = 48000;

async function strings(name) {
  const dir = path.join(DIR, name);
  fs.mkdirSync(dir, { recursive: true });
  return Promise.all(
    FILES[name].map(async (file) => {
      const mp3 = path.join(dir, `${file}.mp3`);
      if (!fs.existsSync(mp3)) {
        const r = await fetch(`${FROM}/${["electric", "acoustic", "nylon"].includes(name) ? `guitar-${name}` : name}/${file}.mp3`);
        if (!r.ok) throw new Error(`No recording of ${name} ${file}: ${r.status}`);
        fs.writeFileSync(mp3, Buffer.from(await r.arrayBuffer()));
      }
      const raw = execFileSync("ffmpeg", ["-loglevel", "error", "-i", mp3, "-ac", "1", "-ar", String(RATE), "-f", "f32le", "-"], { maxBuffer: 1 << 28 });
      const x = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + (raw.length & ~3)));
      let peak = 0;
      for (let i = 0; i < Math.min(x.length, RATE / 2); i++) peak = Math.max(peak, Math.abs(x[i]));
      // The note starts where the level first passes a twentieth of the attack.
      let start = 0;
      while (Math.abs(x[start]) < 0.05 * peak) start++;
      return { midi: 12 * (Number(file.at(-1)) + 1) + STEP[file[0]] + (file[1] === "s" ? 1 : 0), x, start, peak };
    }),
  );
}

/**
 * @returns a function (midi, seconds, amp) => { samples, start }: one note, and the sample in it where the note begins.
 */
export async function openGuitar(name) {
  if (name === "made") return (midi, seconds, amp, seed = 1) => ({ samples: pluck(midiHz(midi), seconds, RATE, { amp, seed }), start: 0 });
  const set = await strings(name);
  return (midi, seconds, amp) => {
    const s = set.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
    const pace = 2 ** ((midi - s.midi) / 12);
    const lead = Math.min(s.start, 96); // 2 ms from before the start
    const n = Math.round(seconds * RATE);
    const samples = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const p = s.start - lead + i * pace;
      const k = Math.floor(p);
      if (k + 1 >= s.x.length) break;
      samples[i] = (amp / s.peak) * (s.x[k] + (p - k) * (s.x[k + 1] - s.x[k])) * Math.min(1, (n - i) / 480);
    }
    return { samples, start: Math.round(lead / pace) };
  };
}
