#!/usr/bin/env python3
"""Cuts the guitar of the Transcribe page out of EGFxSet (CC BY 4.0: the site must name its makers).

Usage: python3 tools/build-guitar.py LIBRARY_DIR
LIBRARY_DIR is a clone of github.com/fannshinnmiinndexi-hub/knifty-guitar, which holds the clean tones of EGFxSet
(Hegel Pedroza, Gerardo Meza and Iran R. Roman, doi.org/10.5281/zenodo.7044411), trimmed and tuned, in bank/strat-neck.
The script reads the files from git itself, so the clone needs no checkout.

A Stratocaster on its neck pickup, recorded directly: every string at every fret, one recording each. Low E at fret 9 does not exist.
The tone is that of a clean, warm amp: full lows, little above 5 kHz. Notes are cut 2 ms before the pick, tuned, and brought to
one loudness. Needs numpy, scipy, soundfile and ffmpeg. Output: assets/transcribe/guitar/, one file per place, "open string-fret".
"""
import io, json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import soundfile as sf
from scipy.signal import butter, lfilter, resample, resample_poly, sosfilt

OUT = os.path.join(os.path.dirname(__file__), "..", "assets", "transcribe", "guitar")
SR = 44100
SECONDS = 4.1


def pitch(x, midi):
    """Cents off the note, from the first two partials."""
    n = 1 << 18
    seg = x[int(0.12 * SR) : int(1.1 * SR)]
    mag = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), n))
    out = []
    for h in (1, 2):
        f = 440 * 2 ** ((midi - 69) / 12) * h
        a, b = int(f * 0.965 * n / SR), int(f * 1.035 * n / SR)
        k = a + int(np.argmax(mag[a:b]))
        out.append((mag[k], 1200 * np.log2(k * SR / n / f)))
    return max(out)[1]


def shelf(x, f, db, high):
    a = 10 ** (db / 40)
    w = 2 * np.pi * f / SR
    c, r, s = np.cos(w), 2 * np.sqrt(a) * np.sin(w) / np.sqrt(2), -1 if high else 1
    num = [a * ((a + 1) - s * (a - 1) * c + r), s * 2 * a * ((a - 1) - s * (a + 1) * c), a * ((a + 1) - s * (a - 1) * c - r)]
    den = [(a + 1) + s * (a - 1) * c + r, -s * 2 * ((a - 1) + s * (a + 1) * c), (a + 1) + s * (a - 1) * c - r]
    return lfilter(np.array(num) / den[0], np.array(den) / den[0], x)


def bell(x, f, db, q):
    a = 10 ** (db / 40)
    w = 2 * np.pi * f / SR
    al, c = np.sin(w) / 2 / q, np.cos(w)
    return lfilter(np.array([1 + al * a, -2 * c, 1 - al * a]) / (1 + al / a), np.array([1 + al / a, -2 * c, 1 - al / a]) / (1 + al / a), x)


def amp(x):
    x = sosfilt(butter(2, 80, "highpass", fs=SR, output="sos"), x)
    x = shelf(bell(shelf(x, 220, 2, False), 1800, -2, 0.8), 2600, -6, True)
    return sosfilt(butter(2, 5500, "lowpass", fs=SR, output="sos"), x)


def loudness(x):
    """The level of the first 0.3 s, with the lows counted less, as the ear does."""
    y = sosfilt(butter(1, 220, "highpass", fs=SR, output="sos"), x[: int(0.3 * SR)])
    return np.sqrt(np.mean(y**2))


def blob(lib, path):
    return subprocess.run(["git", "-C", lib, "cat-file", "blob", f"HEAD:bank/strat-neck/{path}"], capture_output=True, check=True).stdout


def make(lib, note):
    midi, fret = note["n"], note["fr"]
    x, sr = sf.read(io.BytesIO(blob(lib, note["f"])))
    assert sr == 48000 and x.ndim == 1
    x = resample_poly(x, 147, 160)
    on = int(np.argmax(np.abs(x) > 0.08 * np.max(np.abs(x))))
    x = x[max(0, on - int(0.002 * SR)) :]
    cents = pitch(amp(x), midi)
    x = amp(resample(x, int(len(x) * 2 ** (cents / 1200)))[: int(SECONDS * SR)])
    x *= 0.08 / loudness(x)
    x = np.tanh(x * 1.4) / 1.4  # a warm amp rounds the hardest picks
    x *= 0.08 / loudness(x)
    fade = int(0.5 * SR)
    x[-fade:] *= np.linspace(1, 0, fade) ** 2
    x[:44] *= np.linspace(0, 1, 44)
    left = pitch(x, midi)
    name = os.path.join(OUT, f"{midi - fret}-{fret}.mp3")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-q:a", "5", name], input=x.astype("<f4").tobytes(), check=True)
    return midi, fret, cents, left, float(np.max(np.abs(x))), os.path.getsize(name)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for old in os.listdir(OUT):
        if old.endswith(".mp3"):
            os.remove(os.path.join(OUT, old))
    notes = json.loads(blob(sys.argv[1], "bank.json"))["samples"]
    with ThreadPoolExecutor(4) as pool:
        done = list(pool.map(lambda n: make(sys.argv[1], n), notes))
    print("%d notes tuned by up to %.0f cents, now within %.1f; highest peak %.2f; %.1f MB" % (len(done), max(abs(d[2]) for d in done), max(abs(d[3]) for d in done), max(d[4] for d in done), sum(d[5] for d in done) / 1e6))
    for d in done:
        if abs(d[3]) > 5 or d[4] > 0.95:
            print("look at", d)
