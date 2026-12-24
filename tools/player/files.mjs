// Opens the files that the page gives, from the published formats and not with the page's own code.
import zlib from "node:zlib";

/** The files in a zip: { name: Buffer }. */
export function unzip(b) {
  const end = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  let at = b.readUInt32LE(end + 16);
  const out = {};
  for (let i = 0; i < b.readUInt16LE(end + 10); i++) {
    const [method, crc, size, , nameLen, extra, comment] = [b.readUInt16LE(at + 10), b.readUInt32LE(at + 16), b.readUInt32LE(at + 20), 0, b.readUInt16LE(at + 28), b.readUInt16LE(at + 30), b.readUInt16LE(at + 32)];
    const head = b.readUInt32LE(at + 42);
    const name = b.toString("utf8", at + 46, at + 46 + nameLen);
    const from = head + 30 + b.readUInt16LE(head + 26) + b.readUInt16LE(head + 28);
    const raw = b.subarray(from, from + size);
    out[name] = method === 8 ? zlib.inflateRawSync(raw) : raw;
    if (zlib.crc32 && zlib.crc32(out[name]) !== crc) throw new Error(`${name} in the zip is damaged.`);
    at += 46 + nameLen + extra + comment;
  }
  return out;
}

/** A WAV: { rate, bits, channels: Float32Array[] }. */
export function readWav(b) {
  if (b.toString("latin1", 0, 4) !== "RIFF" || b.toString("latin1", 8, 12) !== "WAVE") throw new Error("Not a WAV.");
  let f = null;
  for (let at = 12; at + 8 <= b.length; ) {
    const id = b.toString("latin1", at, at + 4);
    const size = b.readUInt32LE(at + 4);
    at += 8;
    if (id === "fmt ") f = { n: b.readUInt16LE(at + 2), rate: b.readUInt32LE(at + 4), bits: b.readUInt16LE(at + 14) };
    if (id === "data") {
      const wide = f.bits / 8;
      const frames = Math.floor(Math.min(size, b.length - at) / wide / f.n);
      const channels = Array.from({ length: f.n }, (_, c) => Float32Array.from({ length: frames }, (_, i) => b.readIntLE(at + (i * f.n + c) * wide, wide) / 2 ** (f.bits - 1)));
      return { rate: f.rate, bits: f.bits, channels };
    }
    at += size + (size % 2);
  }
  throw new Error("The WAV has no sound.");
}

/** A MIDI file: { ppq, bpm, meter, tracks: [{ name, notes: [{ beat, midi, velocity, channel, beats }] }] }. */
export function readMidi(b) {
  const out = { ppq: b.readUInt16BE(12), bpm: null, meter: null, tracks: [] };
  let at = 14;
  for (let t = 0; t < b.readUInt16BE(10); t++) {
    const end = at + 8 + b.readUInt32BE(at + 4);
    at += 8;
    const length = () => {
      let v = 0;
      for (;;) {
        const c = b[at++];
        v = v * 128 + (c & 127);
        if (c < 128) return v;
      }
    };
    const track = { name: "", notes: [] };
    const open = new Map();
    let tick = 0;
    let status = 0;
    while (at < end) {
      tick += length();
      if (b[at] >= 128) status = b[at++];
      if (status === 255) {
        const type = b[at++];
        const n = length();
        if (type === 3) track.name = b.toString("utf8", at, at + n);
        if (type === 0x51) out.bpm = 60e6 / b.readUIntBE(at, 3);
        if (type === 0x58) out.meter = `${b[at]}/${2 ** b[at + 1]}`;
        at += n;
      } else if (status >= 0xf0) at += length();
      else {
        const kind = status >> 4;
        const a = b[at++];
        const v = kind === 12 || kind === 13 ? 0 : b[at++];
        const key = `${status & 15}:${a}`;
        if (kind === 9 && v) {
          const note = { beat: tick / out.ppq, midi: a, velocity: v, channel: status & 15, beats: 0 };
          track.notes.push(note);
          open.set(key, note);
        } else if (kind === 8 || kind === 9) {
          const note = open.get(key);
          if (note) note.beats = tick / out.ppq - note.beat;
          open.delete(key);
        }
      }
    }
    out.tracks.push(track);
  }
  return out;
}
