// Writes small MIDI files for the tests and the simulated player, byte by byte from the Standard MIDI File format.
const vlq = (n) => { const b = [n & 127]; while ((n >>= 7)) b.unshift((n & 127) | 128); return b; };
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const chunk = (id, body) => [...Buffer.from(id), ...u32(body.length), ...body];

/**
 * `tracks`: [{ name, channel, notes: [[tick, length, midi, velocity]] }]. `tempos`: [[tick, microseconds a beat]]. `meter`: [beats, unit].
 * With `running`, a status byte that repeats is left out, and a note ends with a note-on of velocity 0, as many programs write it.
 */
export function midiFile({ tracks, ppq = 480, tempos = [[0, 500000]], meter = null, running = false }) {
  const body = (events) => {
    let last = 0, status = null;
    const out = [];
    for (const e of events.sort((a, b) => a.tick - b.tick || a.order - b.order)) {
      out.push(...vlq(e.tick - last));
      last = e.tick;
      const meta = e.bytes[0] === 0xff;
      out.push(...(running && !meta && e.bytes[0] === status ? e.bytes.slice(1) : e.bytes));
      status = meta ? null : e.bytes[0];
    }
    return [...out, 0, 0xff, 0x2f, 0];
  };
  const head = tempos.map(([tick, us]) => ({ tick, order: 0, bytes: [0xff, 0x51, 3, ...u32(us).slice(1)] }));
  if (meter) head.push({ tick: 0, order: 0, bytes: [0xff, 0x58, 4, meter[0], Math.log2(meter[1]), 24, 8] });
  const all = [body(head), ...tracks.map((t) => body([
    { tick: 0, order: 0, bytes: [0xff, 3, t.name.length, ...Buffer.from(t.name)] },
    ...t.notes.flatMap(([tick, len, midi, vel = 90]) => [
      { tick, order: 2, bytes: [0x90 | t.channel, midi, vel] },
      { tick: tick + len, order: 1, bytes: running ? [0x90 | t.channel, midi, 0] : [0x80 | t.channel, midi, 0] },
    ]),
  ]))];
  return Uint8Array.from([...chunk("MThd", [0, 1, 0, all.length, ppq >> 8, ppq & 255]), ...all.flatMap((b) => chunk("MTrk", b))]);
}
