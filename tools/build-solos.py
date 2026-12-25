"""Builds assets/js/solos/data.js: free transcriptions of recorded solos on the top 100 standards and "My standards", as links.

Usage: python3 tools/build-solos.py <wjazzd.db>

The database comes from https://jazzomat.hfm-weimar.de/download/download.html (Weimar Jazz Database, ODbL).
Only facts about each solo go into the file (player, record, year, key, tempo), never its notes.
tools/solos-more.txt holds the links to other sites.
"""
import json
import re
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Titles that the database writes another way than top100.txt.
ALIASES = {"stardust": "star dust", "no greater love": "there is no greater love", "cherokee ii": "cherokee", "day and nite": "night and day"}
# Tunes on the changes of a standard that the database does not mark as such.
SAME_CHANGES = {"Donna Lee": "Indiana (Back Home Again in Indiana)", "Marshmallow": "Cherokee (Indian Love Song)", "Skippy": "Tea for Two"}
# The tunes of the metronome's "My standards" (standards.js) that are in the top 100: the chart, and the name in top100.txt.
MINE = {
    "my-all-of-me": "All of Me",
    "my-never-another-you": "There Will Never Be Another You",
    "my-igr": "I Got Rhythm",
    "my-stella": "Stella By Starlight",
    "my-autumn-leaves": "Autumn Leaves (Les Feuilles Mortes)",
    "my-tunisia": "Night in Tunisia",
}
# The ones that are not: the address on the page, the name, and the chart that the band plays.
MORE = [
    ("my-softly", "Softly, as in a Morning Sunrise", "my-softly"),
    ("my-blue-monk", "Blue Monk", "my-blue-monk"),
    ("my-manha", "Manhã de Carnaval (Black Orpheus)", "my-manha"),
    ("my-wave", "Wave", "my-wave"),
    ("my-so-what", "So What", "my-so-what"),
    ("my-maiden-voyage", "Maiden Voyage", "my-maiden-voyage"),
    ("my-days-of-wine", "Days of Wine and Roses", "my-days-of-wine"),
    ("my-anthropology", "Anthropology", "my-igr"),
    ("my-oleo", "Oleo", "my-igr"),
]
KEYS = {"maj": "major", "min": "minor", "dor": "dorian", "mix": "mixolydian", "blues": "blues"}


def plain(s):
    s = re.sub(r"\(.*?\)", "", (s or "").lower()).replace("&", "and")
    s = " ".join(re.sub(r"[^a-z0-9 ]", "", s).split())
    s = ALIASES.get(s, s)
    return re.sub(r"\b(the|a|an) ", "", s)


def key_name(k):
    root, _, mode = (k or "").partition("-")
    return f"{root} {KEYS[mode]}" if mode in KEYS else ""


def main(db):
    names = (ROOT / "tools/top100.txt").read_text().strip().split("\n")
    ids = re.findall(r'\["(top-[^"]+)"', (ROOT / "assets/js/metronome/top100.js").read_text())
    assert len(names) == len(ids) == 100
    assert set(MINE.values()) <= set(names)
    names += [name for _, name, _ in MORE]
    by_title = {plain(n): i for i, n in enumerate(names)}
    solos = [[] for _ in names]

    con = sqlite3.connect(db)
    con.row_factory = sqlite3.Row
    rows = con.execute(
        "select s.*, c.template, r.recordtitle, t.recordingdate, i.filename_sv from solo_info s "
        "join composition_info c using (compid) join record_info r using (recordid) "
        "join track_info t on t.trackid = s.trackid join transcription_info i on i.melid = s.melid order by s.melid"
    )
    for r in rows:
        own = by_title.get(plain(r["title"]))
        base = own if own is not None else by_title.get(plain(SAME_CHANGES.get(r["title"], r["template"])))
        if base is None:
            continue
        # The label says the solo number and the take, when a record has more than one.
        solo = {
            "player": r["performer"],
            "instrument": r["instrument"],
            "year": int(re.search(r"(?:19|20)\d\d", r["recordingdate"]).group()),
            "record": " ".join(r["recordtitle"].split()),
            "key": key_name(r["key"]),
            "bpm": round(r["avgtempo"]),
            "choruses": r["chorus_count"],
            "part": r["solopart"],
            "take": " ".join(r["titleaddon"].split()).lower(),
            "tune": "" if own is not None else r["title"],
            "weimar": r["melid"],
            "file": r["filename_sv"].removesuffix(".sv"),
        }
        solos[base].append({k: v for k, v in solo.items() if v not in ("", None) and not (k == "part" and v == 1)})

    for line in (ROOT / "tools/solos-more.txt").read_text().splitlines():
        if not line or line.startswith("#"):
            continue
        tune, player, instrument, year, record, kind, url = [x.strip() for x in line.split("|")]
        solo = {"player": player, "instrument": instrument, "year": int(year) if year else None, "record": record, "kind": kind, "url": url.replace(" ", "%20")}
        solo = {k: v for k, v in solo.items() if v not in ("", None)}
        # A MuseScore link joins the row of the same solo, when there is one.
        if kind == "musescore":
            del solo["kind"]
            solo["musescore"] = solo.pop("url")
            facts = ("player", "year", "record")
            same = next((s for s in solos[names.index(tune)] if "url" in s and all(s.get(k) == solo.get(k) for k in facts)), None)
            if same:
                same["musescore"] = solo["musescore"]
                continue
        solos[names.index(tune)].append(solo)

    # By year, and the ones without a year last.
    for s in solos:
        s.sort(key=lambda x: x.get("year", 9999))
    lines = [
        "// Free transcriptions of recorded solos on the top 100 standards and \"My standards\", as links (built by tools/build-solos.py).",
        "// `mine` is the chart in \"My standards\" (standards.js).",
        "// Facts only, no notes. Rows with \"weimar\" come from the Weimar Jazz Database, (c) The Jazzomat Research Project,",
        "// and are made available here under the same licence, the ODbL: https://opendatacommons.org/licenses/odbl/1-0/",
        "export const TUNES = [",
    ]
    for i, name in enumerate(names):
        if i < 100:
            mine = next((k for k, v in MINE.items() if v == name), None)
            head = f"rank: {i + 1}, id: {json.dumps(ids[i])}"
        else:
            tune_id, _, mine = MORE[i - 100]
            head = f"id: {json.dumps(tune_id)}"
        lines.append(f"  {{ {head}, name: {json.dumps(name, ensure_ascii=False)},{f' mine: {json.dumps(mine)},' if mine else ''} solos: [")
        lines += [f"    {json.dumps(s, ensure_ascii=False)}," for s in solos[i]]
        lines.append("  ] },")
    lines.append("];")
    (ROOT / "assets/js/solos/data.js").write_text("\n".join(lines) + "\n")
    print(sum(any("tune" not in x for x in s) for s in solos[:100]), "of the top 100 with a solo on the tune itself;", sum(bool(s) for s in solos[:100]), "with any;", sum(map(len, solos)), "solos on all tunes")


if __name__ == "__main__":
    main(sys.argv[1])
