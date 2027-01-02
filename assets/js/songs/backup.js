// One file with everything a person keeps on this device, to open it on another one. Pure code.

/** What goes into the file, by its name in localStorage. */
export const KEPT = ["adelSongs", "adelProgressions", "adelLickBook", "adelMetronome", "adelSitDrill", "adelListenTakes", "adelListenLines", "adelPath", "adelChopsSessions"];
const MARK = "adel-website songs";

/** The text of the file. `sessions` are the loops and settings of recordings, without the sound. */
export function toFile(read, sessions, day) {
  const kept = Object.fromEntries(KEPT.map((k) => [k, read(k)]).filter(([, v]) => typeof v === "string"));
  return JSON.stringify({ file: MARK, version: 1, day, kept, sessions: sessions.map((s) => ({ ...s, hasFile: false })) });
}

/** What a file holds: { kept, sessions, day }, or null when it is another kind of file. */
export function fromFile(text) {
  try {
    const f = JSON.parse(text);
    if (f?.file !== MARK || typeof f.kept !== "object" || f.kept === null) return null;
    const kept = Object.fromEntries(KEPT.filter((k) => typeof f.kept[k] === "string" && readable(f.kept[k], k)).map((k) => [k, f.kept[k]]));
    const sessions = (Array.isArray(f.sessions) ? f.sessions : []).filter((s) => s && typeof s.id === "string" && ["file", "yt"].includes(s.kind) && typeof s.name === "string").map((s) => ({ ...s, hasFile: false }));
    return { kept, sessions, day: typeof f.day === "string" ? f.day.slice(0, 10) : "" };
  } catch {
    return null;
  }
}
// The setup of the metronome is packed text, everything else is JSON.
function readable(text, key) {
  if (key === "adelMetronome") return /^[\w-]+$/.test(text);
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}
