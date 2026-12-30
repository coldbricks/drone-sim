"""Makes web/noises: what the sim sounds like for whoever has no recordings of their own in web/sounds.

  python tools/noises.py [name ...]     all of them, or only these. Needs numpy and ffmpeg.

Nothing in here is a recording, so nobody has any rights in it. Everything is worked out from how things make sound: a beam that lands rings like a bar of its length and thickness, a shard like a thin
plate, a blast is a wave of pressure with a hollow behind it, and a plane that flies over is heard where it was a moment ago, once straight and once off the ground.
The same call makes the same files.
"""
import re, subprocess, sys, zlib
from pathlib import Path
import numpy as np

RATE, SOUND = 44100, 343.0
OUT = Path(__file__).resolve().parent.parent / "web" / "noises"
BANDS = np.array([31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 15000])
rng = np.random.default_rng(0)
size = lambda s: int(round(s * RATE))
clock = lambda n: np.arange(n) / RATE
strong = lambda x: float(np.sqrt(np.mean(np.square(x)) + 1e-24))
any_ = lambda a, b: float(rng.uniform(a, b))


# ---------------------------------------------------------------- noise

def colored(n, gain, same=0.3):
    """Noise that is gain(f) loud at f hertz, for two ears that partly hear the same. It goes on without a seam after n samples."""
    f = np.fft.rfftfreq(n, 1 / RATE)
    z = rng.normal(size=(3, len(f))) + 1j * rng.normal(size=(3, len(f)))
    x = np.fft.irfft((z[:2] * (1 - same) ** 0.5 + z[2] * same ** 0.5) * gain(f), n)
    return x / strong(x)


around = lambda fc, wide=0.42: lambda f: np.exp(-0.5 * (np.log2(np.maximum(f, 1e-3) / fc) / wide) ** 2)  # an octave around fc


def between(low, high, steep=2):
    return lambda f: 1 / np.sqrt((1 + (low / np.maximum(f, 1e-3)) ** (2 * steep)) * (1 + (f / high) ** (2 * steep)))


def wander(n, hz, much):
    """How loud something is that never keeps still: around 1, about hz times a second."""
    x = colored(n, lambda f: np.exp(-0.5 * (f / hz) ** 2) * (f > 0), 0)[0]
    return np.exp(much * x - much * much / 2)


def octaves(n, louds, course):
    """Noise in octaves, each with its own course: course(k, fc) gives how loud it is over time."""
    return sum(loud * course(k, fc) * colored(n, around(fc)) for k, (fc, loud) in enumerate(zip(BANDS, louds)) if loud)


# ---------------------------------------------------------------- things that are hit

def ring(freqs, lasts, louds):
    """Tones that die away, as one short sound."""
    f, l, a = (np.asarray(v, float) for v in (freqs, lasts, louds))
    keep = (f > 25) & (f < 17000)
    f, l, a = f[keep], l[keep], a[keep]
    if not len(f):
        return np.zeros(1)
    t = clock(size(min(1.5, 6.5 * l.max()) + 0.002))
    return (a[:, None] * np.exp(-t / l[:, None]) * np.sin(2 * np.pi * f[:, None] * t + 0.2 * rng.normal(size=(len(f), 1)))).sum(0)


BAR = np.array([1, 2.757, 5.404, 8.933, 13.34, 18.64])  # the tones of a bar that is held nowhere


def bar(long, thick, speed, loss, touch):
    """A piece of something hits the ground. long, thick: meters, speed: of sound in it, loss: how fast it swallows its own ringing, touch: how many seconds it touches the ground, the softer, the longer."""
    f = 1.028 * thick * speed / long ** 2 * BAR * (1 + 0.03 * rng.normal(size=6))
    return ring(f, 1 / (np.pi * f * loss), np.abs(np.sin(np.pi * (np.arange(6) + 1.5) * any_(0.05, 0.5))) / (1 + (f * touch) ** 2) / (1 + 0.3 * np.arange(6)))


def thud(heavy):
    """What the ground says to it. heavy: 0 to 1."""
    f = any_(55, 80) * (1.9 - heavy)
    return ring([f, 1.7 * f], [0.045 + 0.03 * heavy, 0.02], [heavy, 0.4 * heavy])


def click(long, low, high):
    """Dirt, a chip of brick, a snap."""
    n = max(256, size(6 * long))
    return colored(n, between(low, high), 0)[0] * np.exp(-clock(n) / long) * (1 - np.exp(-clock(n) / 0.0002))


def mix(*parts):
    out = np.zeros(max(map(len, parts)))
    for p in parts:
        out[:len(p)] += p
    return out


def wood():
    long = any_(0.25, 1.5)
    return mix(bar(long, any_(0.012, 0.05), any_(3600, 5000), any_(0.03, 0.07), any_(0.0002, 0.001)), 0.13 * thud(min(1, long / 1.5)), 0.5 * click(0.005, 700, 5000)) * (0.4 + 0.6 * long)


def brick():
    return mix(1.2 * bar(any_(0.1, 0.24), any_(0.05, 0.065), any_(2600, 3400), any_(0.02, 0.05), any_(0.00005, 0.0003)), 0.14 * thud(0.4), 0.7 * click(0.004, 900, 7000))


def dirt():
    return 0.55 * click(any_(0.003, 0.018), any_(200, 1500), any_(2000, 7500)) * any_(0.3, 1)


def glass(long=None):
    return mix(0.7 * bar(long or any_(0.03, 0.13), any_(0.003, 0.005), 5300, any_(0.005, 0.016), 0.00003), 0.35 * click(0.002, 2500, 13000))


def tin():
    """A gutter, a car door, a sheet of the roof: many tones that have nothing to do with each other."""
    f = rng.uniform(240, 5200, 22)
    return 0.32 * ring(f, 1 / (np.pi * f * any_(0.012, 0.035)) + 0.012, rng.exponential(1, 22) / (1 + (f / 2600) ** 2))


def beam():
    """Something that needs two people to carry."""
    return mix(1.2 * bar(any_(1.8, 3.6), any_(0.09, 0.2), 4300, 0.07, 0.002), 1.2 * thud(1), 0.7 * click(0.012, 200, 2500))


def snap():
    """Wood breaks: a few fibers, then many, then all of them."""
    n, out, at, gap = size(0.16), np.zeros(size(0.3)), 0.0, any_(0.006, 0.014)
    for k in range(int(any_(4, 11))):
        c = click(any_(0.0012, 0.004), 500, any_(4000, 9000)) * (0.25 + 0.75 * rng.random()) * (0.5 + 0.12 * k)
        i = size(at)
        out[i:i + len(c)] += c[:max(0, len(out) - i)]
        at += gap * any_(0.4, 1.6)
        gap *= 0.86
        if size(at) > n:
            break
    i = min(size(at), len(out) - 1)
    r = bar(any_(0.6, 2.2), any_(0.035, 0.09), 4500, 0.05, 0.0006)[:len(out) - i]
    out[i:i + len(r)] += 1.3 * r
    return out


def wander_at(u):
    return 1 + 0.22 * np.sin(9.3 * u + 1) + 0.14 * np.sin(23.7 * u)


def put(out, x, at, side=0.0, loud=1.0, around_=False):
    """Adds x to the two ears at a time. side: -1 left to 1 right. The farther ear hears it a little later."""
    a = (side + 1) * np.pi / 4
    for ear, g, late in ((0, np.cos(a), max(0, side)), (1, np.sin(a), max(0, -side))):
        i = size(at + 0.0006 * late)
        if around_:
            np.add.at(out[ear], (i + np.arange(len(x))) % out.shape[1], loud * g * x)
        elif i < out.shape[1]:
            m = min(len(x), out.shape[1] - i)
            out[ear, i:i + m] += loud * g * x[:m]


def rain(out, times, kinds, loud=1.0, near=(7, 45)):
    """Things come down at these times, each somewhere else, and jump once or twice. kinds: [what, how often]."""
    makes, often = zip(*kinds)
    often = np.array(often, float) / sum(often)
    for at in times:
        make, far, side = makes[rng.choice(len(makes), p=often)], any_(*near), any_(-0.95, 0.95)
        v, gap = loud * 9 / far * min(2.4, rng.lognormal(0, 0.8)), any_(0.05, 0.28)
        for _ in range(1 + (rng.random() < 0.55) + (rng.random() < 0.3)):
            put(out, make(), at, side, v)
            at, v, gap = at + gap, v * any_(0.3, 0.55), gap * any_(0.4, 0.62)


# ---------------------------------------------------------------- the place

def outdoors(x, wet=0.3, long=1.6, echoes=()):
    """The ground, the houses and the trees give some of it back, the low tones longest. echoes: [seconds, loud, how dull] of walls farther away."""
    n = size(long)
    t = clock(n)
    back = octaves(n, [0.5, 0.8, 1, 1, 0.9, 0.7, 0.5, 0.3, 0.12, 0.04], lambda k, fc: np.exp(-t / (0.32 * long * (125 / max(fc, 125)) ** 0.22)) * (1 - np.exp(-t / 0.02)))
    back *= wet / np.sqrt(np.sum(back ** 2, 1, keepdims=True))
    for at, loud, dull in echoes:
        m, i = size(0.05 + 0.1 * at), size(at)
        e = colored(m, between(20, dull, 1), 0.1) * np.exp(-clock(m) / (0.012 + 0.035 * at))
        e *= loud / np.sqrt(np.sum(e ** 2, 1, keepdims=True))
        if i + m < n:
            back[:, i:i + m] += e
    k = x.shape[1] + n
    return (x + np.fft.irfft(np.fft.rfft(x, k) * np.fft.rfft(back, k), k)[:, :x.shape[1]])


def drive(x, hard):
    """Louder than the air, or a microphone, can take."""
    return np.tanh(hard * x / np.abs(x).max()) / np.tanh(hard)


def fades(x, start=0.0, end=0.4):
    n = x.shape[1]
    t = clock(n)
    return x * np.clip(t / start, 0, 1) ** 2 * np.clip((n / RATE - t) / end, 0, 1) ** 1.5 if start else x * np.clip((n / RATE - t) / end, 0, 1) ** 1.5


# ---------------------------------------------------------------- the sounds

def blast():
    n = size(7)
    t = clock(n)
    push = lambda at, long: np.where(t >= at, (1 - (t - at) / long) * np.exp(-1.3 * np.maximum(0, t - at) / long), 0)
    shock = push(0.002, 0.024) + 0.7 * push(0.009, 0.03) + 0.3 * push(0.027, 0.045)
    f = 27 + 46 * np.exp(-t / 0.11)
    drop = np.sin(2 * np.pi * np.cumsum(f) / RATE) * np.exp(-t / 0.5) * (1 - np.exp(-t / 0.006))
    lasts = [1.1, 1.05, 0.9, 0.7, 0.5, 0.36, 0.26, 0.18, 0.12, 0.08]
    gas = octaves(n, [0.8, 1.15, 1.2, 1.15, 1.1, 1.0, 0.9, 0.75, 0.55, 0.35], lambda k, fc: (1 - np.exp(-t / (0.009 / (1 + 2 * k)))) * (0.88 * np.exp(-t / lasts[k]) + 0.12 * np.exp(-t / (2.8 * lasts[k]))) * wander(n, 5 + 4 * k, 0.45))
    x = 1.5 * shock + 1.0 * drop + 1.0 * gas
    torn = np.zeros((2, n))
    rain(torn, 0.02 + rng.exponential(0.16, 60), [[snap, 4], [tin, 1], [brick, 2], [dirt, 5]], 0.9)
    x = drive(x, 1.9) + 0.2 * torn / np.abs(torn).max()
    return fades(drive(outdoors(x, 0.3, 3.4, [[0.17, 0.16, 2200], [0.31, 0.18, 1600], [0.52, 0.12, 1100], [0.84, 0.13, 800], [1.35, 0.08, 520], [2.1, 0.06, 360]]), 1.3), end=2)


def debris():
    n = size(10)
    x = np.zeros((2, n))
    fall = lambda many, mean: np.sort(rng.gamma(1.6, mean / 1.6, many))
    rain(x, fall(900, 3.4), [[dirt, 1]], 0.4)  # what flies up at 25 meters a second is back after five
    rain(x, fall(260, 3.7), [[wood, 5], [brick, 5], [glass, 1.2], [tin, 0.6]], 1, (11, 45))
    rain(x, 0.15 + rng.gamma(2, 1.2, 7), [[beam, 1]], 0.5, (15, 40))
    t = clock(n)
    dust = colored(n, between(500, 5000, 1)) * np.exp(-t / 1.6) * wander(n, 6, 0.4) * (1 - np.exp(-t / 0.15))
    return fades(drive(outdoors(x + 0.02 * dust * np.abs(x).max(), 0.2, 1.1), 2.2), end=1.5)


def collapse():
    """A house comes down: it cracks, it gives way, and one floor lands on the other."""
    n = size(8)
    t = clock(n)
    course = np.clip(t / 0.5, 0, 1) ** 1.5 * np.where(t < 2.6, 1, np.exp(-(t - 2.6) / 0.9))
    rumble = octaves(n, [0.8, 1.0, 0.95, 0.85, 0.8, 0.75, 0.66, 0.48, 0.28, 0.14], lambda k, fc: course ** (1 + 0.12 * k) * wander(n, 3 + 3 * k, 0.75))
    x = np.zeros((2, n))
    rain(x, rng.gamma(1.6, 0.8, 260), [[snap, 1]], 1.6)
    rain(x, 0.2 + rng.gamma(2, 0.95, 900), [[dirt, 1]], 0.8)
    rain(x, 0.2 + rng.gamma(2, 0.95, 300), [[wood, 5], [brick, 6], [tin, 0.7], [glass, 1]], 1)
    for at in (0.28, 0.72, 1.15, 1.5, 2.1, 2.75):  # one floor after the other
        m = size(1.1)
        s = clock(m)
        put(x, np.sin(2 * np.pi * np.cumsum(32 + 38 * np.exp(-s / 0.07)) / RATE) * np.exp(-s / 0.16) + 0.6 * colored(m, between(60, 1600, 1), 0)[0] * np.exp(-s / 0.12), at + any_(-0.05, 0.05), any_(-0.4, 0.4), 0.9 * any_(0.6, 1))
    return fades(drive(outdoors(0.8 * rumble * strong(x[:, :size(3)]) + x, 0.25, 1.6), 2.4), end=2)


def groan():
    """Wood under more than it can carry: it sticks and slips, dozens of times a second, and the whole beam sings along."""
    n = size(5.6)
    x = np.zeros((2, n))
    for start, long, low, high, big in ((0.05, 1.05, 24, 58, 1.1), (1.25, 0.7, 42, 80, 0.85), (2.05, 1.35, 18, 46, 1.3), (3.55, 0.6, 55, 95, 0.75), (4.2, 1.15, 22, 40, 1.2)):
        m = size(long + 0.5)
        dry, at, stuck = np.zeros(m), 0.0, 1.0
        while at < long:
            u = at / long
            i = size(at)
            k = min(size(any_(0.0015, 0.005)), m - i)
            dry[i:i + k] += stuck * np.sin(np.pi * min(1, 0.06 + u)) ** 0.6 * rng.normal(size=k) * np.exp(-np.arange(k) / (0.3 * k + 1))  # it does not slip in one go: fibers tear
            wait = rng.gamma(9, 1 / 9) / ((low + (high - low) * np.sin(np.pi * u) ** 1.5) * wander_at(u))
            stuck = 0.35 + 0.65 * min(1.6, wait * 45)  # the longer it held, the harder it lets go
            at += wait
        s, body = clock(size(0.25)), 0
        for hz, last, loud in ((172, 0.03, 0.55), (263, 0.026, 0.7), (398, 0.021, 0.9), (571, 0.016, 1), (842, 0.011, 0.9), (1270, 0.008, 0.75), (1890, 0.005, 0.6), (2840, 0.0035, 0.45), (4300, 0.002, 0.3)):
            hz = hz / big * any_(0.92, 1.08)
            body = body + loud * np.exp(-s / last) * np.sin(2 * np.pi * hz * s * (1 + 0.012 * np.sin(2 * np.pi * any_(3, 9) * s)))
        k = m + len(s)
        wet = np.fft.irfft(np.fft.rfft(dry, k) * np.fft.rfft(body, k), k)[:m]
        side = any_(-0.4, 0.4)
        put(x, wet / np.abs(wet).max() + 0.25 * dry / np.abs(dry).max(), start, side, any_(0.6, 1))
    for at in (0.6, 1.12, 1.98, 2.6, 3.42, 4.14, 4.8, 5.2):
        put(x, snap(), at + any_(-0.1, 0.1), any_(-0.5, 0.5), any_(0.25, 0.8))
    return fades(drive(outdoors(x, 0.3, 0.8), 1.6), end=0.3)


def window():
    """The pane cracks, bursts, and its pieces land on the floor."""
    n = size(2.6)
    x = np.zeros((2, n))
    t = clock(n)
    burst = octaves(n, [0, 0, 0.15, 0.3, 0.6, 0.9, 1, 1, 0.9, 0.6], lambda k, fc: (1 - np.exp(-t / 0.0006)) * (np.exp(-t / 0.05) + 0.3 * np.exp(-t / 0.16)) * wander(n, 60, 0.8))
    put(x, click(0.004, 1200, 12000), 0.004, 0, 1.6)
    put(x, mix(*(bar(0.3 * any_(0.6, 1.3), 0.004, 5300, 0.02, 0.00002) for _ in range(5))), 0.005, 0, 0.5)
    rain(x, 0.012 + rng.exponential(0.07, 160), [[glass, 1]], 0.5, (4, 14))
    rain(x, 0.3 + rng.gamma(2, 0.12, 260), [[glass, 3], [lambda: 0.6 * click(any_(0.0008, 0.003), any_(1500, 4000), 14000), 5]], 0.5, (4, 16))
    return fades(drive(outdoors(x + 0.55 * burst, 0.16, 0.6), 1.7), end=0.5)


def fire():
    """Goes round: its end fits its beginning."""
    n = size(24)
    low = colored(n, between(35, 190)) * wander(n, 3.2, 0.55) + 0.32 * colored(n, between(200, 900)) * wander(n, 5, 0.6) + 0.11 * colored(n, between(1500, 7000, 1)) * wander(n, 2, 0.35)
    x = np.zeros((2, n))
    for at in rng.uniform(0, 24, 900):  # sap and steam burst out of the wood
        put(x, click(any_(0.0004, 0.0022), any_(500, 1800), any_(4000, 12000)), at, any_(-0.9, 0.9), 0.24 * rng.lognormal(0, 0.8), True)
    for at in rng.uniform(0, 24, 34):  # now and then a whole knot
        put(x, mix(click(0.006, 300, 5000), 0.8 * bar(any_(0.2, 0.7), 0.03, 4200, 0.06, 0.0005)), at, any_(-0.7, 0.7), any_(0.7, 1.5), True)
        for k in range(int(any_(2, 9))):
            put(x, click(0.001, 900, 9000), at + 0.02 + 0.2 * rng.random(), any_(-0.7, 0.7), any_(0.15, 0.5), True)
    return np.tanh(0.36 * low + 0.6 * x)


def meteor():
    """A rock the size of a house, faster than its own sound: the air tears."""
    n = size(12)
    roar = octaves(n, [1.1, 1.3, 1.15, 0.9, 0.7, 0.5, 0.3, 0.16, 0.07, 0], lambda k, fc: wander(n, 7 + 4 * k, 0.5) * wander(n, 1.1, 0.2))
    tear = colored(n, between(700, 3200)) * np.clip(wander(n, 34, 1.1), 0, 5)
    x = 0.8 * roar + 0.3 * tear
    return fades(drive(x, 1.7), 0.15, 0.4)


def splash():
    """A bomb goes off in a lake: a thump, a wall of water goes up, and all of it comes down again."""
    n = size(6.5)
    t = clock(n)
    f = 24 + 44 * np.exp(-t / 0.09)
    thump = np.sin(2 * np.pi * np.cumsum(f) / RATE) * np.exp(-t / 0.38) * (1 - np.exp(-t / 0.008))
    up = octaves(n, [0.4, 0.7, 0.8, 0.8, 0.85, 0.9, 0.85, 0.7, 0.45, 0.25], lambda k, fc: np.clip(t / (0.05 + 0.012 * k), 0, 1) * np.exp(-t / (0.75 - 0.03 * k)) * wander(n, 9 + 2 * k, 0.4))
    s = np.clip((t - 0.9) / 0.9, 0, None)
    down = octaves(n, [0, 0.1, 0.25, 0.45, 0.65, 0.85, 1, 0.9, 0.6, 0.35], lambda k, fc: s ** 1.4 * np.exp(1.4 * (1 - s)) * wander(n, 14 + 5 * k, 0.6))
    x = 1.7 * thump + 0.8 * up + 0.62 * down
    drops = np.zeros((2, n))
    for at in 1.1 + rng.gamma(3, 0.42, 420):  # every drop leaves a bubble, and a bubble sings: the smaller, the higher
        r = any_(0.0009, 0.007)
        m = size(0.03)
        q = clock(m)
        hz = 3.26 / r * (1 + 1.5 * q)
        put(drops, np.sin(2 * np.pi * np.cumsum(hz) / RATE) * np.exp(-q / (0.004 + 1.6 * r)), at, any_(-0.95, 0.95), any_(0.2, 1) * (r / 0.004) ** 0.6)
    return fades(drive(outdoors(x + 0.35 * drops, 0.3, 1.6), 1.6), end=1.8)


def flyby():
    """A plane with four propellers, 100 meters up at 75 meters a second, right overhead after 5.7 seconds. Heard from two places as far apart as two ears of a giant, straight and off the ground."""
    n = size(14)
    t = clock(n)
    speed, high, passes = 75.0, 100.0, 5.7 - 100 / SOUND
    out = np.zeros((2, n))
    early = 4.0  # so far back the source begins: what is heard at first was on its way for a while
    m = n + size(early)
    te = clock(m) - early
    for side, hz in ((-10.2, 67.6), (-5.1, 68.3), (5.0, 67.9), (10.1, 68.6)):
        turn = 2 * np.pi * hz * te * 1.0 + 0.25 * np.cumsum(colored(m, lambda f: np.exp(-0.5 * (f / 0.6) ** 2), 0)[0]) / RATE * 2 * np.pi
        tone = sum(k ** -0.75 * np.sin(k * turn + any_(0, 6.28)) for k in range(1, 15))
        chop = 1 + 0.55 * np.cos(turn + any_(0, 6.28))
        bands = [(tone + 0.9 * colored(m, between(60, 420), 0)[0] * chop, 0.00035), (0.95 * colored(m, between(420, 1500), 0)[0] * chop, 0.0016), (0.6 * colored(m, between(1500, 6500), 0)[0] * chop, 0.0085)]
        for ear in (0, 1):
            for up, back in ((high - 1.7, 1.0), (high + 1.7, 0.72)):  # straight, and what the ground gives back
                x = speed * (te - passes)
                far = np.sqrt(x * x + up * up + (side + 14 + (ear - 0.5) * 0.7) ** 2)
                sent = np.interp(t, te + far / SOUND, te)
                i = (sent + early) * RATE
                j = np.clip(i.astype(int), 0, m - 2)
                w = np.clip(i - j, 0, 1)
                d = np.interp(sent, te, far)
                for band, swallow in bands:
                    out[ear] += back * (band[j] * (1 - w) + band[j + 1] * w) * np.exp(-swallow * d) * high / d
    return fades(drive(out, 1.3), 0.6, 1.5)


SOUNDS = {"blast": blast, "debris": debris, "collapse": collapse, "beam": groan, "window": window, "fire": fire, "meteor": meteor, "splash": splash, "flyby": flyby}
LOUD = {"blast": -18, "debris": -21, "collapse": -16, "beam": -18, "window": -17, "fire": -22, "meteor": -16, "splash": -17, "flyby": -25}  # how loud each is, in LUFS


def measure(x):
    """How loud people hear it (EBU R 128)."""
    said = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "-", "-af", "ebur128=framelog=quiet", "-f", "null", "-"], input=x.T.astype(np.float32).tobytes(), capture_output=True).stderr.decode("utf-8", "replace")
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", said)[-1])


def main():
    global rng
    OUT.mkdir(exist_ok=True)
    for name in sys.argv[1:] or SOUNDS:
        rng = np.random.default_rng(zlib.crc32(name.encode()))
        x = SOUNDS[name]()
        f = np.fft.rfftfreq(x.shape[1], 1 / RATE)
        x = np.fft.irfft(np.fft.rfft(x) * (1 / np.sqrt(1 + (24 / np.maximum(f, 1e-3)) ** 6)), x.shape[1])  # nobody hears below that, it only takes room
        x *= 0.5 / np.abs(x).max()
        x *= 10 ** ((LOUD[name] - measure(x)) / 20)
        x = np.where(np.abs(x) > 0.7, np.sign(x) * (0.7 + 0.25 * np.tanh((np.abs(x) - 0.7) / 0.25)), x)  # the highest peaks bend, nothing is cut off
        file = OUT / f"{name}.mp3"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "-", "-c:a", "libmp3lame", "-q:a", "5", "-map_metadata", "-1", str(file)], input=x.T.astype(np.float32).tobytes(), check=True)
        print(f"{name:9} {x.shape[1] / RATE:5.1f} s  {file.stat().st_size / 1000:4.0f} KB")


if __name__ == "__main__":
    main()
