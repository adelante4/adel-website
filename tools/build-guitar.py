#!/usr/bin/env python3
"""Cuts the guitar of the Transcribe page out of the CC0 library Black And Green Guitars (Karoryfer Samples).

Usage: python3 tools/build-guitar.py LIBRARY_DIR
LIBRARY_DIR is a clone of github.com/sfzinstruments/karoryfer.black-and-green-guitars.
The library's .gitattributes rewrites line ends inside the WAV files when they are checked out, which turns them into
noise. So this script reads the files from git itself, and a plain clone is enough.

Takes the green hollow-body electric: every note from low E to C6, medium and hard, two takes each. The sound goes
through a small amp in code: a little drive, and the dull top of a jazz guitar speaker. Notes are cut 2 ms before the
pick, tuned, and brought to one loudness. Needs numpy, scipy, soundfile and ffmpeg. Output: assets/transcribe/guitar/.
"""
import io, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt, resample

OUT = os.path.join(os.path.dirname(__file__), "..", "assets", "transcribe", "guitar")
NAMES = ["c", "db", "d", "eb", "e", "f", "gb", "g", "ab", "a", "bb", "b"]
SR = 44100
LOW, HIGH, SECONDS = 40, 84, 4.0


def pitch(x, midi):
    """Cents off the note, from the first two partials."""
    n = 1 << 18
    seg = x[int(0.15 * SR) : int(1.15 * SR)]
    mag = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), n))
    out = []
    for h in (1, 2):
        f = 440 * 2 ** ((midi - 69) / 12) * h
        a, b = int(f * 0.965 * n / SR), int(f * 1.035 * n / SR)
        k = a + int(np.argmax(mag[a:b]))
        out.append((mag[k], 1200 * np.log2(k * SR / n / f)))
    return max(out)[1]


def amp(x):
    x = sosfilt(butter(2, 70, "highpass", fs=SR, output="sos"), x)
    x = x / np.max(np.abs(x))
    x = np.tanh(1.3 * x) / np.tanh(1.3)
    x = sosfilt(butter(2, 3200, "lowpass", fs=SR, output="sos"), x)
    return sosfilt(butter(1, 5000, "lowpass", fs=SR, output="sos"), x)


def make(lib, midi, layer, take):
    path = f"Samples/green/ord/twang_{NAMES[midi % 12]}{midi // 12}_{layer}_rr{take}.wav"
    raw = subprocess.run(["git", "-C", lib, "cat-file", "blob", f"HEAD:{path}"], capture_output=True, check=True).stdout
    x, sr = sf.read(io.BytesIO(raw))
    assert sr == SR and x.ndim == 1
    on = int(np.argmax(np.abs(x) > 0.1 * np.max(np.abs(x))))
    x = x[max(0, on - int(0.002 * SR)) :]
    cents = pitch(x, midi)
    x = resample(x, int(len(x) * 2 ** (cents / 1200)))[: int(SECONDS * SR)]
    x = amp(x)
    x *= 0.09 / np.sqrt(np.mean(x[: int(0.4 * SR)] ** 2))
    fade = int(0.5 * SR)
    x[-fade:] *= np.linspace(1, 0, fade) ** 2
    x[:44] *= np.linspace(0, 1, 44)
    left = pitch(x, midi)
    name = os.path.join(OUT, f"{midi}-{layer}-{take}.mp3")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-q:a", "6", name], input=x.astype("<f4").tobytes(), check=True)
    return midi, layer, take, cents, left, float(np.max(np.abs(x))), os.path.getsize(name)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    jobs = [(m, l, t) for m in range(LOW, HIGH + 1) for l in ("mf", "f") for t in (1, 2)]
    with ThreadPoolExecutor(4) as pool:
        done = list(pool.map(lambda j: make(sys.argv[1], *j), jobs))
    print("notes tuned by up to %.0f cents, now within %.1f; highest peak %.2f; %.1f MB" % (max(abs(d[3]) for d in done), max(abs(d[4]) for d in done), max(d[5] for d in done), sum(d[6] for d in done) / 1e6))
    for d in done:
        if abs(d[4]) > 5 or d[5] > 0.95:
            print("look at", d)
