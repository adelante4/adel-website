// The room the simulated player sits in: a virtual sound card, between the browser and the player.
//
// The browser plays into virtual speakers and opens a virtual microphone, as it would with real ones. This process
// hears the speakers, and writes the microphone: the guitar, the hiss of the room, and (with speakers) the band as a
// small speaker in a room gives it back. The band and the guitar are mixed on one sample clock, so where a note lands
// against the band in the microphone is exact, whatever the browser and the sound card do to the delay.
//
// Needs PulseAudio (apt-get install pulseaudio pulseaudio-utils). Each room starts its own server, so several players
// can play at once.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { createFFT } from "../../assets/js/metronome/fft.js";
import { roomIR, noise } from "../../test/helpers/synth.mjs";
import { RATE } from "./guitar.mjs";

const BLOCK = 1024;
/** Speaker to player, and speaker to microphone: about a metre of air. */
const AIR = Math.round(0.003 * RATE);

/** Convolution that keeps up with live sound, block by block. */
function liveConvolver(ir) {
  const size = 2 * BLOCK;
  const fft = createFFT(size);
  const parts = [];
  for (let at = 0; at < ir.length; at += BLOCK) {
    const re = new Float64Array(size);
    const im = new Float64Array(size);
    re.set(ir.subarray(at, at + BLOCK));
    fft.forward(re, im);
    parts.push({ re, im });
  }
  const past = [];
  let before = new Float32Array(BLOCK);
  return (block) => {
    const re = new Float64Array(size);
    const im = new Float64Array(size);
    re.set(before);
    re.set(block, BLOCK);
    before = block;
    fft.forward(re, im);
    past.unshift({ re, im });
    if (past.length > parts.length) past.pop();
    const yr = new Float64Array(size);
    const yi = new Float64Array(size);
    past.forEach((x, k) => {
      const h = parts[k];
      for (let i = 0; i < size; i++) {
        yr[i] += x.re[i] * h.re[i] - x.im[i] * h.im[i];
        yi[i] += x.re[i] * h.im[i] + x.im[i] * h.re[i];
      }
    });
    fft.inverse(yr, yi);
    return Float32Array.from(yr.subarray(BLOCK));
  };
}

export async function openRoom() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "player-room-"));
  const server = `unix:${dir}/sound`;
  const env = { ...process.env, PULSE_SERVER: server };
  // One rate from end to end, as on most computers.
  fs.writeFileSync(`${dir}/daemon.conf`, `default-sample-rate = ${RATE}\nalternate-sample-rate = ${RATE}\ndefault-sample-channels = 2\n`);
  const sound = spawn(
    "pulseaudio",
    ["-n", "--daemonize=no", "--exit-idle-time=-1", "--use-pid-file=no", `--log-target=file:${dir}/log`]
      .concat(["-L", `module-native-protocol-unix socket=${dir}/sound auth-anonymous=1`])
      .concat(["-L", `module-null-sink sink_name=speakers rate=${RATE}`])
      .concat(["-L", `module-null-sink sink_name=room rate=${RATE} channels=1`])
      .concat(["-L", "module-remap-source source_name=mic master=room.monitor source_properties=device.description=Microphone"]),
    { env: { ...env, HOME: dir, XDG_RUNTIME_DIR: dir, PULSE_CONFIG_PATH: dir, PULSE_CONFIG: `${dir}/daemon.conf` }, stdio: "ignore" },
  );
  const tell = (...a) => execFileSync("pactl", a, { env, stdio: ["ignore", "pipe", "ignore"] });
  for (let tries = 0; ; tries++) {
    try {
      tell("set-default-sink", "speakers");
      tell("set-default-source", "mic");
      break;
    } catch (err) {
      if (tries > 40) throw new Error(`The virtual sound card did not start: ${err.message}`);
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  const raw = (dev, ms) => ["-d", dev, `--rate=${RATE}`, "--channels=1", "--format=float32le", "--raw", `--latency-msec=${ms}`];
  const ears = spawn("parec", raw("speakers.monitor", 20), { env });
  const mic = spawn("pacat", ["-v", ...raw("room", 160)], { env });
  // The sound comes first when the machine is busy: a real microphone never stutters.
  for (const p of [sound, ears, mic, process]) {
    try {
      os.setPriority(p.pid, -15);
    } catch {}
  }
  mic.stderr.resume();
  mic.stdin.on("error", () => {});
  mic.stdin.write(Buffer.alloc(4 * RATE * 0.16));

  const reverb = liveConvolver(roomIR(RATE, { delay: AIR, rt60: 0.35, wet: 0.3, length: 0.2 }));
  const hiss = noise(RATE * 3, 11, 0.0015);
  const highPass = Math.exp((-2 * Math.PI * 180) / RATE);
  let low = 0;
  let bleed = 0;
  let rest = Buffer.alloc(0);
  let now = 0; // samples heard so far
  let heard = []; // blocks from the speakers
  let recording = null; // blocks for the microphone
  let coming = []; // notes: { at, samples }

  ears.stdout.on("data", (d) => {
    rest = Buffer.concat([rest, d]);
    while (rest.length >= BLOCK * 4) {
      const x = new Float32Array(BLOCK);
      for (let i = 0; i < BLOCK; i++) x[i] = rest.readFloatLE(i * 4);
      rest = rest.subarray(BLOCK * 4);
      heard.push(x);
      const speaker = new Float32Array(BLOCK);
      for (let i = 0; i < BLOCK; i++) {
        low = highPass * low + (1 - highPass) * x[i];
        speaker[i] = Math.tanh((x[i] - low) * 1.5) / 1.5;
      }
      const wet = reverb(speaker);
      const out = new Float32Array(BLOCK);
      for (let i = 0; i < BLOCK; i++) out[i] = wet[i] * bleed + hiss[(now + i) % hiss.length];
      for (const n of coming) for (let i = Math.max(0, now - n.at); i < n.samples.length && n.at + i < now + BLOCK; i++) out[n.at + i - now] += n.samples[i];
      coming = coming.filter((n) => n.at + n.samples.length > now + BLOCK);
      recording?.push(out);
      mic.stdin.write(Buffer.from(out.buffer));
      now += BLOCK;
    }
  });

  return {
    server,
    /** The sample the player hears now. */
    get now() {
      return now;
    },
    /** How much of the speakers the microphone hears: 0 with headphones, about 0.5 with speakers. */
    set bleed(x) {
      bleed = x;
    },
    /** What came out of the speakers since `from`. */
    heard(from) {
      const first = Math.floor(from / BLOCK);
      const out = new Float32Array(Math.max(0, now - from));
      for (let b = first; b < heard.length; b++) for (let i = 0; i < BLOCK; i++) if (b * BLOCK + i >= from) out[b * BLOCK + i - from] = heard[b][i];
      return out;
    },
    /** Plays a note so that it begins together with what the speakers gave at sample `at`, as heard at the player. */
    play(at, { samples, start }) {
      const from = Math.round(at) + AIR - start;
      coming.push({ at: from, samples });
      return from >= now;
    },
    hush() {
      coming = [];
    },
    /** Keeps what the microphone hears from now on, for listening to a run afterwards. */
    record() {
      recording = [];
      return () => Buffer.concat(recording.map((b) => Buffer.from(b.buffer)));
    },
    close() {
      for (const p of [ears, mic, sound]) p.kill();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}
