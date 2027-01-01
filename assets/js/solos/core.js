// Pure logic for the Solos page: which tunes and solos a search shows, what the page says about a solo, and its links.

export const INSTRUMENTS = {
  as: "alto sax", ts: "tenor sax", ss: "soprano sax", bs: "baritone sax", tp: "trumpet", cor: "cornet", tb: "trombone",
  cl: "clarinet", bcl: "bass clarinet", fl: "flute", g: "guitar", p: "piano", vib: "vibraphone", "ts-c": "C melody sax",
};

const WEIMAR = "https://jazzomat.hfm-weimar.de/dbformat/synopsis/";

// Letters and digits only, so "round midnight" finds "'Round Midnight" and "A train" finds "Take the "A" Train".
const plain = (s) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9 ]/g, "").replace(/ +/g, " ").trim();

/** The tunes that match, each with the solos that match. A tune's name keeps all its solos, a player's name keeps theirs. */
export function find(tunes, { text = "", instrument = "", all = false, mine = false } = {}) {
  const want = plain(text);
  return tunes.flatMap((t) => {
    if (mine && !t.mine) return [];
    const named = plain(t.name).includes(want);
    const solos = t.solos.filter((s) => (!instrument || s.instrument === instrument) && (named || plain(`${s.player} ${s.tune ?? ""}`).includes(want)));
    if (!solos.length && !(all && named && !instrument && !t.solos.length)) return [];
    return [{ ...t, solos }];
  });
}

/** The tune that an address like solos.html#my-stella names: by its own id, or by its chart in "My standards". */
export const linked = (tunes, id) => tunes.find((t) => t.id === id) ?? tunes.find((t) => t.mine === id);

/** What the filters say as the end of an address, "" when nothing is picked. `asked` reads it back. */
export function address({ text = "", instrument = "", all = false, mine = false } = {}) {
  const q = new URLSearchParams();
  if (text.trim()) q.set("q", text.trim());
  if (instrument) q.set("instrument", instrument);
  if (mine) q.set("mine", "1");
  if (all) q.set("all", "1");
  return q.size ? `?${q}` : "";
}
export function asked(search) {
  const q = new URLSearchParams(search);
  const instrument = q.get("instrument") ?? "";
  return { text: q.get("q") ?? "", instrument: Object.hasOwn(INSTRUMENTS, instrument) ? instrument : "", all: q.get("all") === "1", mine: q.get("mine") === "1" };
}

/** The chart that the band plays for a tune. */
export const chartOf = (t) => (t.rank ? t.id : t.mine);
/** The same tune on the Songs page, where a chart of "My standards" comes before the one of the top 100. */
export const songOf = (t) => t.mine ?? t.id;

/** The instruments that have a solo, the most common first. */
export function instruments(tunes) {
  const n = {};
  for (const s of tunes.flatMap((t) => t.solos)) n[s.instrument] = (n[s.instrument] ?? 0) + 1;
  return Object.keys(n).sort((a, b) => n[b] - n[a]);
}

/** What the page says about a solo, in two short lines. */
export function describe(s) {
  const which = [s.take, s.part ? `solo ${s.part}` : ""].filter(Boolean).join(", ");
  return {
    who: `${s.player}, ${INSTRUMENTS[s.instrument]}${s.year ? `, ${s.year}` : ""}`,
    where: [s.record, which].filter(Boolean).join(", "),
    how: [s.key, s.bpm ? `${s.bpm} BPM` : "", s.choruses ? `${s.choruses} ${s.choruses === 1 ? "chorus" : "choruses"}` : ""].filter(Boolean).join(", "),
  };
}

/** The links of a solo: the notes first, then a search for the record itself. */
export function links(s, tuneName) {
  const search = [s.player, (s.tune ?? tuneName).replace(/\(.*?\)/g, "").trim(), s.year].filter(Boolean).join(" ");
  const record = { text: "Find the record", href: `https://www.youtube.com/results?search_query=${encodeURIComponent(search)}` };
  if (s.weimar) {
    const file = encodeURIComponent(s.file);
    return [
      { text: "Score", href: `${WEIMAR}scores/${file}.pdf` },
      { text: "MIDI", href: `${WEIMAR}midi/${file}.mid` },
      { text: "Listen and changes", href: `${WEIMAR}solo${s.weimar}.html` },
      record,
    ];
  }
  const text = { score: "Score", video: "Video of the transcription", page: "Page with the score", email: "Page with the score (may ask for your email)" }[s.kind];
  const own = s.url ? [{ text, href: s.url }] : [];
  // MuseScore has the MIDI file under Download. For tunes in copyright that can take a paid plan.
  if (s.musescore) own.push({ text: "Score and MIDI on MuseScore (may need a paid plan)", href: s.musescore });
  return [...own, record];
}
