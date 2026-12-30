"""Surfaces nobody gives away: worked out here instead of photographed, so nobody has any rights in them. tools/skins.py packs them like the others.

Each one gives back, as arrays from 0 to 1: color (as a picture has it), lean (which way it faces to the right and up), rough, high, shut (how much light gets into its corners). They repeat without a seam."""
import numpy as np

rng = np.random.default_rng(0)


def smooth(n, size, seed_ways=(1, 1)):
    """Soft noise around 0 that repeats after n pixels. size: how large its spots are, in pixels, ways: how much longer they are across and up."""
    fy, fx = np.fft.fftfreq(n)[:, None], np.fft.rfftfreq(n)[None]
    x = np.fft.irfft2(np.fft.rfft2(rng.normal(size=(n, n))) * np.exp(-2 * (np.pi * size) ** 2 * ((fx * seed_ways[0]) ** 2 + (fy * seed_ways[1]) ** 2)), (n, n))
    return (x / x.std()).astype(np.float32)


def blur(x, size):
    n = len(x)
    fy, fx = np.fft.fftfreq(n)[:, None], np.fft.rfftfreq(n)[None]
    return np.fft.irfft2(np.fft.rfft2(x) * np.exp(-2 * (np.pi * size) ** 2 * (fx ** 2 + fy ** 2)), (n, n)).astype(np.float32)


def leans(high):
    """Which way a relief faces. high: in pixels, like its width."""
    dx = (np.roll(high, -1, 1) - np.roll(high, 1, 1)) / 2
    up = (np.roll(high, 1, 0) - np.roll(high, -1, 0)) / 2  # the first row of a picture is its top
    z = 1 / np.sqrt(1 + dx * dx + up * up)
    return np.dstack([0.5 - 0.5 * dx * z, 0.5 - 0.5 * up * z])


def shuts(high, sizes, much):
    """What lies lower than what is around it gets less light. high and much: in the same unit."""
    dark = sum(np.maximum(0, blur(high, s) - high) for s in sizes) / len(sizes)
    return np.clip(1 - dark / much, 0.15, 1)


def picture(linear):
    linear = np.clip(linear, 0, 1)
    return np.where(linear <= 0.0031308, 12.92 * linear, 1.055 * linear ** (1 / 2.4) - 0.055)


def shingles(n, wide):
    """Laminated asphalt shingles, as most American houses have them: every course is two sheets thick, and of the upper one only irregular teeth are left. wide: meters. Mineral granules a millimeter in size, a dark strip behind the teeth."""
    rows, mm = 14, 1000 * wide / n
    high, tone = np.zeros((n, n), np.float32), np.ones((n, n), np.float32)
    x = np.arange(n) + 0.5
    for j in range(rows):
        lo, hi = round(j * n / rows), round((j + 1) * n / rows)
        t = ((np.arange(lo, hi) + 0.5 - lo) / (hi - lo))[:, None]  # 0 at the lower edge, which lies on the next course, 1 where the next one covers it
        cuts, at = [], 0.0
        while at < 1.0:  # a tooth and a gap, both as they come
            tooth, gap = rng.uniform(0.09, 0.21), rng.uniform(0.05, 0.15)
            cuts.append((at, at + tooth))
            at += tooth + gap
        cuts = [(a / at * n, b / at * n) for a, b in cuts]
        shift, over, shade = rng.uniform(0, n), np.zeros((hi - lo, n), np.float32), np.full((hi - lo, n), 0.66, np.float32)
        for a, b in cuts:
            s0, s1 = rng.uniform(-0.09, 0.09, 2) * (hi - lo)  # their sides are cut at a slant
            u = (x - shift - a + n / 2) % n - n / 2
            inside = np.clip(u - s0 * t + 0.5, 0, 1) * np.clip(b - a + s1 * t - u + 0.5, 0, 1)
            over = np.maximum(over, inside)
            shade += inside * (rng.lognormal(0, 0.13) - 0.66)
        for joint in (shift + rng.uniform(0, n), shift + rng.uniform(0, n) + n / 2):  # where one sheet ends and the next begins
            u = np.abs((x - joint + n / 2) % n - n / 2)[None]
            over -= over * np.clip(2.2 - u * mm, 0, 1)
        band = slice(n - hi, n - lo)
        high[band] = (6.2 * (1 - t) + 3.1 * over)[::-1]
        tone[band] = shade[::-1]
    high += 0.5 * smooth(n, 60) + 0.12 * smooth(n, 9)  # no roof is quite flat
    grain = np.array([0.028, 0.055, 0.092, 0.15, 0.25, 0.46], np.float32)[rng.choice(6, (n, n), p=[0.17, 0.26, 0.27, 0.18, 0.09, 0.03])]
    grain = blur(grain, 0.45)
    warm = blur(rng.normal(size=(n, n)).astype(np.float32), 0.5)[..., None] * np.array([0.10, 0.0, -0.10], np.float32)
    patchy = 1 + 0.07 * smooth(n, 45) + 0.05 * smooth(n, 14, (1, 5))  # color blends, and what the rain took along
    color = (grain * tone * patchy)[..., None] * (1 + warm)
    shut = shuts(high, (3 / mm, 9 / mm), 7.5)
    bumps = 0.34 * blur(rng.normal(size=(n, n)).astype(np.float32), 0.6) / 0.42
    return picture(color * (0.45 + 0.55 * shut[..., None])), leans((high + bumps) / mm), np.clip(0.93 + 0.03 * smooth(n, 1), 0.8, 1), np.clip((high - high.min()) / (high.max() - high.min()), 0, 1), shut


def threads(n, long, swirl, seeds):
    """Fine hair: noise that is smeared along ways that wind through the picture."""
    way = np.pi * swirl * smooth(n, n / 14) + np.pi * rng.random()
    dx, dy = np.cos(way).astype(np.float32), np.sin(way).astype(np.float32)
    dust = (rng.random((n, n)) < seeds).astype(np.float32)
    y0, x0 = np.meshgrid(np.arange(n, dtype=np.float32), np.arange(n, dtype=np.float32), indexing="ij")
    out = np.zeros((n, n), np.float32)
    for sign in (1, -1):
        x, y = x0.copy(), y0.copy()
        for _ in range(long):
            i, j = np.rint(y).astype(np.int32) % n, np.rint(x).astype(np.int32) % n
            out += dust[i, j]
            x += sign * dx[i, j]
            y += sign * dy[i, j]
    return out / max(1e-6, float(np.percentile(out, 99.7)))


def wool(n, wide):
    """Pink fiberglass, as it lies between the studs: loose glass hair in tufts."""
    mm = 1000 * wide / n
    hair = np.zeros((n, n), np.float32)
    for k in range(4):
        hair = np.maximum(hair * 0.86, np.clip(threads(n, 46, 0.9, 0.02), 0, 1.3))
    tufts = 0.6 * smooth(n, 22 / mm) + 0.45 * smooth(n, 7 / mm)
    high = 5.0 * tufts + 3.2 * blur(hair, 0.7) + 1.2 * smooth(n, 2 / mm)
    shut = shuts(high, (3 / mm, 10 / mm), 14)
    light = 0.30 + 0.42 * hair + 0.05 * tufts
    pink = np.array([1.0, 0.44, 0.52], np.float32) + 0.05 * smooth(n, 30 / mm)[..., None] * np.array([0, 1, 0.8], np.float32)
    return picture(light[..., None] * np.clip(pink, 0.2, 1) * (0.4 + 0.6 * shut[..., None])), leans(blur(high, 0.8) / mm * 0.5), np.full((n, n), 0.97, np.float32), np.clip((high - np.percentile(high, 0.5)) / (np.percentile(high, 99.5) - np.percentile(high, 0.5)), 0, 1), shut


OWN = {"shingles": shingles, "wool": wool}


def make(name, n, wide):
    global rng
    rng = np.random.default_rng(sum(map(ord, name)))
    return OWN[name](n, wide)
