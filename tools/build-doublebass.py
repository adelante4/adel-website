#!/usr/bin/env python3
"""Cuts the double bass out of D. Smolken's Otto Rubner bass (CC0): every plucked note, soft, medium and hard, up to four takes.

Usage: python3 tools/build-doublebass.py DIR
DIR is a clone of github.com/sfzinstruments/dsmolken.double-bass. Needs numpy, scipy and ffmpeg. Output goes to
assets/audio/inst/doublebass/ as 44.1 kHz mono MP3 with a manifest. Pitches are measured, not read from file names.
"""
import glob, json, os, re, subprocess, sys
import numpy as np
import scipy.io.wavfile as wav
from scipy.signal import butter, resample_poly, sosfilt

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), "..", "assets", "audio", "inst", "doublebass")
NOTE = {"c": 0, "db": 1, "d": 2, "eb": 3, "e": 4, "f": 5, "gb": 6, "g": 7, "ab": 8, "a": 9, "bb": 10, "b": 11}


def read(path):
    sr, x = wav.read(path)
    x = x.astype(float) / (np.iinfo(x.dtype).max if np.issubdtype(x.dtype, np.integer) else 1)
    if x.ndim > 1:
        x = x.mean(axis=1)
    g = np.gcd(SR, sr)
    return resample_poly(x, SR // g, sr // g) if sr != SR else x


def pitch(x, guess):
    """Pitch by autocorrelation near the guess."""
    f = 440 * 2 ** ((guess - 69) / 12)
    s = sosfilt(butter(4, [f * 0.7, f * 3.5], "band", fs=SR, output="sos"), x)[int(0.1 * SR) :][:32768]
    n = len(s)
    ac = np.fft.irfft(abs(np.fft.rfft(s * np.hanning(n), 2 * n)) ** 2)[:n]
    a, b = int(SR / f * 0.93), int(SR / f * 1.07)
    k = a + int(np.argmax(ac[a:b]))
    y = ac[k - 1 : k + 2]
    return 69 + 12 * np.log2(SR / (k + 0.5 * (y[0] - y[2]) / (y[0] - 2 * y[1] + y[2])) / 440)


def cut(x):
    """From just before the pluck until the note is gone, three seconds at most. Every take gets the same loudness."""
    x = x - x.mean()
    env = np.convolve(abs(x), np.ones(88) / 88, "same")
    x = x[max(0, int(np.argmax(env > env.max() * 0.06)) - 60) :][: 3 * SR]
    x *= 0.16 / np.sqrt(np.mean(x[: SR // 2] ** 2))
    env = np.convolve(abs(x), np.ones(2205) / 2205, "same")
    end = min(len(x), int(np.nonzero(env > env.max() * 0.004)[0][-1]) + int(0.1 * SR))
    x = x[:end]
    x[:40] *= np.linspace(0, 1, 40)
    n = min(len(x), int(0.3 * SR))
    x[-n:] *= np.linspace(1, 0, n)
    return x * min(1, 0.95 / abs(x).max())


os.makedirs(OUT, exist_ok=True)
for old in glob.glob(OUT + "/n*.*"):
    os.remove(old)
notes = []
for path in sorted(glob.glob(os.path.join(sys.argv[1], "pizz", "pizz_*.wav"))):
    m = re.match(r"pizz_([a-g]b?)(\d)_([pmf])([a-d])\.wav", os.path.basename(path))
    if not m:
        continue
    midi = 12 * (int(m[2]) + 1) + NOTE[m[1]]
    x = read(path)
    x = cut(x)
    got = float(pitch(x, midi))
    assert abs(got - midi) < 0.5, path
    name = f"n{midi}-{'pmf'.index(m[3])}-{'abcd'.index(m[4]) + 1}.mp3"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-", "-b:a", "96k", os.path.join(OUT, name)], input=(x * 32767).astype("<i2").tobytes(), check=True)
    notes.append({"midi": round(got, 3), "file": name, "layer": "pmf".index(m[3])})
notes.sort(key=lambda n: n["file"])
man = {"id": "doublebass", "name": "Double bass", "kind": "bass", "sampleRate": SR, "release": 0.25, "license": "CC0 1.0", "credit": "D. Smolken, Otto Rubner double bass (pizzicato)", "from": [0, 0.55, 0.88], "notes": notes}
with open(os.path.join(OUT, "manifest.json"), "w") as f:
    json.dump(man, f, indent=1)
print(f"{len(notes)} recordings of {len({round(n['midi']) for n in notes})} pitches")
