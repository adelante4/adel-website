"""Writes the small Guitar Pro files that the tests and the simulated player open: test/fixtures/line.gp5 and swing.gp5.

Needs PyGuitarPro (pip install pyguitarpro), a writer of the format that has nothing to do with the reader the page uses.
In Guitar Pro, string 1 is the high E. What the files hold is written down again in test/tabfile.test.mjs.
"""
import os
import guitarpro as gp

OUT = os.path.join(os.path.dirname(__file__), "..", "test", "fixtures")
BAR = 3840  # a bar of 4/4 in Guitar Pro's ticks


def song(title, bars):
    s = gp.Song()
    s.title, s.artist, s.tempo = title, "Simulated player", 120
    for i in range(1, bars):
        s.measureHeaders.append(gp.MeasureHeader(number=i + 1, start=960 + i * BAR))
    track = s.tracks[0]
    track.name = "Jazz Guitar"
    for h in s.measureHeaders[1:]:
        track.measures.append(gp.Measure(track, h))
    return s


def add_track(s, name, strings, channel, drums=False):
    t = gp.Track(s, number=len(s.tracks) + 1, name=name, measures=[])
    t.strings = [gp.GuitarString(i + 1, v) for i, v in enumerate(strings)]
    t.channel = gp.MidiChannel(channel=channel, effectChannel=channel)
    t.isPercussionTrack = drums
    for h in s.measureHeaders:
        t.measures.append(gp.Measure(t, h))
    s.tracks.append(t)
    return t


def fill(track, bar, beats):
    """beats: (string, fret, duration, options). String 0 is a rest. Duration 4 is a quarter, 8 an eighth."""
    voice = track.measures[bar].voices[0]
    for string, fret, value, *more in beats:
        opt = more[0] if more else {}
        b = gp.Beat(voice, duration=gp.Duration(value=value))
        if string:
            b.status = gp.BeatStatus.normal
            b.notes.append(gp.Note(b, value=fret, string=string, type=gp.NoteType.tie if opt.get("tie") else gp.NoteType.normal))
        else:
            b.status = gp.BeatStatus.rest
        if "chord" in opt:
            b.effect.chord = gp.Chord(len(track.strings), name=opt["chord"], sharp=False, add=False, firstFret=1, show=True, newFormat=True)
        voice.beats.append(b)


# line.gp5: four bars of quarter notes, each at a place the page would not choose by itself, with a chord over every bar.
s = song("Tab line", 4)
g = s.tracks[0]
fill(g, 0, [(3, 7, 4, {"chord": "Dm7"}), (2, 6, 4), (2, 10, 4), (1, 8, 4)])
fill(g, 1, [(1, 7, 4, {"chord": "G7"}), (2, 8, 4), (3, 9, 4), (4, 12, 4)])
fill(g, 2, [(4, 10, 4, {"chord": "CM7"}), (3, 9, 4), (2, 8, 4), (1, 7, 4)])
fill(g, 3, [(2, 11, 4, {"chord": "A7(b9)"}), (2, 10, 4), (2, 10, 4, {"tie": True}), (0, 0, 4)])
bass = add_track(s, "Bass", [43, 38, 33, 28], 1)
for i, (string, fret) in enumerate([(2, 0), (1, 0), (3, 3), (3, 0)]):
    fill(bass, i, [(string, fret, 1)])
drums = add_track(s, "Drums", [0, 0, 0, 0, 0, 0], 9, drums=True)
for i in range(4):
    fill(drums, i, [(1, 38, 4)] * 4)
drop = add_track(s, "Drop D", [64, 59, 55, 50, 45, 38], 2)
for i in range(4):
    fill(drop, i, [(6, 0, 1)] if i == 0 else [(0, 0, 1)])
gp.write(s, os.path.join(OUT, "line.gp5"))

# swing.gp5: two bars of eighth notes with the triplet feel, played twice.
s = song("Tab swing", 2)
g = s.tracks[0]
for h in s.measureHeaders:
    h.tripletFeel = gp.TripletFeel.eighth
s.measureHeaders[0].isRepeatOpen = True
s.measureHeaders[1].repeatClose = 1
fill(g, 0, [(3, 7, 8), (3, 9, 8), (2, 8, 8), (2, 10, 8), (1, 7, 8), (1, 8, 8), (1, 10, 8), (1, 8, 8)])
fill(g, 1, [(1, 7, 8), (2, 10, 8), (2, 8, 8), (3, 9, 8), (3, 7, 2)])
gp.write(s, os.path.join(OUT, "swing.gp5"))
print("wrote line.gp5 and swing.gp5")
