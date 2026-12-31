"""Makes web/noises/blast-1.mp3 and so on: real explosions, each one different, so that forty in a row do not sound like one that is played forty times.

  python tools/film_booms.py "folder with the recordings"     needs numpy, scipy and ffmpeg

They come from old film sound: "Red Library: Explosions", tapes of the USC Optical Sound Effects Library that Craig Smith saved, public domain (CC0), https://archive.org/details/Red_Library_Explosions
What this does to them: cuts out single bangs, takes the hiss of the film out, gives back some of the lows and highs film could not hold, makes all of them equally loud, and lets them fade out.
The deep thump below that is worked out while it plays, see boom() in src/ears.js.
"""
import subprocess, sys, warnings
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import istft, resample_poly, sosfilt, butter, stft

RATE, OUT = 44100, Path(__file__).resolve().parent.parent / "web" / "noises"
# recording, where the bang is, how long it may last. The first ones are large and roll on for long, the last ones short and dry, for a car or a kitchen
CUTS = [
    ("R09-52-Huge Explosion with Long Decay", 0.41, 7.5), ("R11-55-Large Blasts", 0.99, 6.5), ("R30-07-Big Explosions Some Debris", 19.93, 5.4), ("R28-38-Eleven Large Explosions", 62.87, 6.0), ("R29-33-Large Explosion with Metal and Glass Debris", 1.81, 7.0),
    ("R30-06-Big Crisp Explosions", 3.12, 4.5), ("R30-06-Big Crisp Explosions", 9.76, 4.3), ("R30-06-Big Crisp Explosions", 24.68, 4.2), ("R09-48-Huge Explosion with Wood and Sand Debris", 1.11, 4.5), ("R09-53-Huge Explosion", 0.12, 4.1), ("R20-34-Steam Engine Explodes", 0.04, 5.1),
    ("R09-47-Booming Blast", 0.48, 3.9), ("R09-47-Booming Blast", 6.71, 3.9), ("R28-38-Eleven Large Explosions", 2.17, 3.8), ("R28-38-Eleven Large Explosions", 83.31, 3.4), ("R11-53-Explosive Blast", 2.06, 2.6),
    ("R30-07-Big Explosions Some Debris", 4.17, 2.1), ("R30-07-Big Explosions Some Debris", 6.42, 2.2), ("R30-07-Big Explosions Some Debris", 12.54, 2.2), ("R29-59-Three Large Explosions or Shells", 0.14, 1.6), ("R29-59-Three Large Explosions or Shells", 1.85, 1.7), ("R29-59-Three Large Explosions or Shells", 4.50, 1.5),
]


def read(path):
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        rate, x = wavfile.read(path)
    x = x.astype(np.float64) / (2.0 ** 31 if x.dtype == np.int32 else 2.0 ** 15)
    x = x.mean(1) if x.ndim > 1 else x
    return resample_poly(x - x.mean(), RATE, rate)


def hiss(x):
    """How loud each frequency is while nothing happens: the quietest tenth of the recording."""
    _, _, z = stft(x, RATE, nperseg=2048, noverlap=1536)
    p = np.abs(z)
    calm = np.argsort(p.sum(0))[: max(8, p.shape[1] // 10)]
    return p[:, calm].mean(1, keepdims=True)


def clean(x, noise):
    f, _, z = stft(x, RATE, nperseg=2048, noverlap=1536)
    p = np.abs(z)
    k = np.clip(1 - (1.9 * noise / np.maximum(p, 1e-12)) ** 2, 0.004, 1) ** 0.5
    k = np.minimum(1, (np.pad(k, ((1, 1), (2, 2)), mode="edge")[:-2, 2:-2] + k + np.pad(k, ((1, 1), (2, 2)), mode="edge")[2:, 2:-2]) / 3)  # neighbors go together, or it tinkles
    rise = lambda at, wide, db: 10 ** (db / 20 / (1 + np.exp(-np.log2(np.maximum(f, 1) / at) / wide)))
    shape = 10 ** (7 / 20 / (1 + (f / 95) ** 3)) * rise(2600, 0.35, 7) / (1 + (f / 13000) ** 8)  # what film swallowed: below 100 and above 3,000 hertz
    _, y = istft(z * k * shape[:, None], RATE, nperseg=2048, noverlap=1536)
    return y[: len(x)]


def loud(x):
    return float(np.sqrt(np.mean(np.square(x)) + 1e-24))


def main():
    folder, kept = Path(sys.argv[1]), {}
    for k, (name, at, long) in enumerate(CUTS, 1):
        if name not in kept:
            x = read(folder / f"{name}.wav")
            kept[name] = x, hiss(x)
        x, noise = kept[name]
        i, n = int(at * RATE), int(long * RATE)
        pad = min(i, 2048)
        y = clean(x[i - pad: i + n + 2048], noise)[pad: pad + n]
        y = sosfilt(butter(2, 26, "highpass", fs=RATE, output="sos"), y)
        head = np.abs(y[: int(0.25 * RATE)])
        first = max(0, int(np.argmax(head > 0.25 * head.max())) - int(0.004 * RATE))  # it begins with the bang and not with the wait for it
        y = y[first:]
        y *= 10 ** (-14.5 / 20) / (loud(y[: int(0.6 * RATE)]) + 1e-12)  # as loud as blast.mp3
        t = np.arange(len(y)) / len(y)
        y *= np.where(t < 0.45, 1, np.cos(np.pi / 2 * np.clip((t - 0.45) / 0.55, 0, 1)) ** 1.5)
        y[: 64] *= np.linspace(0, 1, 64)
        y = 0.95 * np.tanh(y / 0.95)  # no peak goes through the roof
        to = OUT / f"blast-{k}.mp3"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-map_metadata", "-1", "-c:a", "libmp3lame", "-q:a", "5", str(to)], input=y.astype(np.float32).tobytes(), check=True)
        print(f"{to.name:14} {len(y) / RATE:4.1f} s {to.stat().st_size // 1024:4} KB  {name}")


if __name__ == "__main__":
    main()
