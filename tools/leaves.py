"""Makes the leaves of the trees: twigs, put together from scanned leaves, all on one picture. The scans are public domain (CC0), from ambientCG.com.
What comes out lies in web/goods already, so nobody has to run this. It needs `pip install pillow numpy`, and loads about 200 MB.  python tools/leaves.py [folder for the scans]"""
import io, math, random, sys, urllib.request, zipfile
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT, SETS = Path(__file__).resolve().parent.parent / "web" / "goods", {"beech": "LeafSet024", "maple": "LeafSet010", "oak": "LeafSet016", "needles": "LeafSet019"}
WIDE, HIGH, BARK = 2048, 1792, 448  # a strip of bark on the left, as high as the picture, so it goes on forever upward; the twigs in four squares beside it
CELL = (WIDE - BARK) // 2


def scans(at):
    for name, source in SETS.items():
        d = at / source
        if not list(d.glob("*_Color.png")):
            d.mkdir(parents=True, exist_ok=True)
            data = urllib.request.urlopen(urllib.request.Request(f"https://ambientcg.com/get?file={source}_2K-PNG.zip", headers={"User-Agent": "drone-sim"}), timeout=120).read()
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                for i in z.namelist():
                    if i.endswith((".png")) and "/" not in i:
                        (d / i).write_bytes(z.read(i))
        get = lambda what, mode: Image.open(next(d.glob(f"*_{what}.png"))).convert(mode)
        yield name, get("Color", "RGB"), get("Opacity", "L"), get("NormalGL", "RGB")


def bark(at):
    d = at / "Bark001"
    if not list(d.glob("*_Color.jpg")):
        d.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(urllib.request.Request("https://ambientcg.com/get?file=Bark001_2K-JPG.zip", headers={"User-Agent": "drone-sim"}), timeout=120).read())) as z:
            for i in z.namelist():
                if i.endswith(".jpg") and "/" not in i:
                    (d / i).write_bytes(z.read(i))
    c, n = (Image.open(next(d.glob(f"*_{what}.jpg"))).convert("RGB") for what in ("Color", "NormalGL"))
    return c, n, c.convert("L").filter(ImageFilter.GaussianBlur(3)).point(lambda v: min(255, 60 + v * 1.5))  # the cracks are dark


def leaves(color, alpha, normal):
    """The single leaves of a scan, each with its stem at the bottom."""
    small = alpha.resize((256, 256)).point(lambda v: 255 if v > 90 else 0)
    a, seen, out = np.array(small) > 0, np.zeros((256, 256), bool), []
    for y, x in zip(*np.nonzero(a)):
        if seen[y, x]:
            continue
        todo, box = [(y, x)], [x, y, x, y]
        seen[y, x], n = True, 0
        while todo:
            j, i = todo.pop()
            n += 1
            box = [min(box[0], i), min(box[1], j), max(box[2], i), max(box[3], j)]
            for q, p in ((j + 1, i), (j - 1, i), (j, i + 1), (j, i - 1)):
                if 0 <= q < 256 and 0 <= p < 256 and a[q, p] and not seen[q, p]:
                    seen[q, p] = True
                    todo.append((q, p))
        if n > 260:
            k = color.width / 256
            b = tuple(int(v * k) for v in (box[0] - 1, box[1] - 1, box[2] + 2, box[3] + 2))
            out.append([im.crop(b) for im in (color, alpha, normal)])
    return out


def turned(leaf, deg, size, tilt):
    """One leaf: turned, made smaller, and tilted toward the light in its own way."""
    c, a, n = leaf
    k = size / max(c.size)
    c, a, n = (im.resize((max(2, int(c.width * k)), max(2, int(c.height * k))), Image.LANCZOS) for im in (c, a, n))
    c, a, n = (im.rotate(deg, Image.BICUBIC, expand=True) for im in (c, a, n))
    v = np.asarray(n, np.float32) / 127.5 - 1
    s, o = math.sin(math.radians(deg)), math.cos(math.radians(deg))
    x, y = v[..., 0] * o + v[..., 1] * s, -v[..., 0] * s + v[..., 1] * o  # what the picture turns to the left turns the way the leaf looks, too
    v = np.stack([x + tilt[0], y + tilt[1], np.maximum(v[..., 2], .2)], -1)
    v /= np.linalg.norm(v, axis=-1, keepdims=True)
    return c, a, Image.fromarray(np.uint8((v + 1) * 127.5))


class Cell:
    def __init__(self, n):
        self.n, self.c, self.a, self.m, self.d = n, Image.new("RGB", (n, n), (60, 80, 30)), Image.new("L", (n, n)), Image.new("RGB", (n, n), (128, 128, 255)), Image.new("L", (n, n), 255)

    def twig(self, points, wide, tone=(74, 60, 44)):
        for im, fill in ((self.c, tone), (self.a, 255), (self.m, (128, 128, 255))):
            d = ImageDraw.Draw(im)
            for (p, q), w in zip(zip(points, points[1:]), wide):
                d.line([p, q], fill=fill, width=max(2, int(w)))

    def put(self, leaf, x, y, deg, size, light, tilt, stem=0.5):
        """x, y: where its stem is."""
        c, a, n = turned(leaf, deg, size, tilt)
        r = 0.5 * size * leaf[0].height / max(leaf[0].size)
        X, Y = int(x - math.sin(math.radians(deg)) * r - c.width / 2), int(y - math.cos(math.radians(deg)) * r - c.height / 2)
        shade = Image.new("L", (self.n, self.n))
        shade.paste(a, (X + int(size * .05), Y + int(size * .07)))
        shade = shade.filter(ImageFilter.GaussianBlur(size * .045)).point(lambda v: v * .5)
        self.d = Image.composite(self.d.point(lambda v: v * .45), self.d, shade)  # it takes the light from those under it
        g = np.asarray(c, np.float32) * light
        self.c.paste(Image.fromarray(np.uint8(np.clip(g, 0, 255))), (X, Y), a)
        self.m.paste(n, (X, Y), a)
        self.d.paste(255, (X, Y), a)
        self.a.paste(255, (X, Y), a)


def bough(kind, all, n, rnd, many, size):
    """A twig with side twigs, full of leaves: from the bottom up, wide in the middle."""
    cell, spots = Cell(n), []
    line = [(n * .5 + n * .03 * math.sin(i * 1.3 + 1) * i / 9, n * (.985 - .1 * i)) for i in range(9)]
    cell.twig(line, [n * .013 * (1 - .09 * i) for i in range(9)])
    for i in range(1, 9):
        for side in (-1, 1):
            x, y = line[i]
            l, a = n * (.36 if 1 < i < 7 else .2) * rnd.uniform(.75, 1.05), math.radians(rnd.uniform(38, 66) - 3 * i) * side
            path = [(x + math.sin(a + side * .12 * t) * l * t / 4, y - math.cos(a + side * .12 * t) * l * t / 4) for t in range(5)]
            cell.twig(path, [n * .006 * (1 - .18 * t) for t in range(5)])
            spots += [(p, math.degrees(a), t) for t, p in enumerate(path) if t]
    spots += [(p, 0, i / 2) for i, p in enumerate(line) if i > 1]
    rnd.shuffle(spots)
    for k in range(many):
        (x, y), a, t = spots[k % len(spots)]
        layer = k / many
        d = -a + rnd.gauss(0, 42)
        r = size * n * rnd.uniform(.75, 1.15)
        m = r * 1.02
        u, v = math.sin(math.radians(d)), math.cos(math.radians(d))
        x, y = min(max(x + rnd.gauss(0, n * .012), m * (max(0, u) + .45 * abs(v)) + 6), n - 6 - m * (max(0, -u) + .45 * abs(v))), max(min(y, n - 8 - .45 * m * abs(u)), m * (max(0, v) + .45 * abs(u)) + 6)
        cell.put(rnd.choice(all), x, y, d, r, rnd.uniform(.8, 1.12) * (.72 + .3 * layer), (rnd.gauss(0, .3), rnd.gauss(0, .3)))
    return cell


def fan(all, n, rnd):
    """A branch of a spruce: flat, feathers of needles on both sides, the older ones near the trunk."""
    cell = Cell(n)
    branches = [[im.rotate(90, expand=True) for im in leaf] for leaf in all]  # in the scan their stems are on the right
    for leaf in branches:  # and turning the picture turns the way the needles look
        v = np.asarray(leaf[2], np.float32)
        leaf[2] = Image.fromarray(np.uint8(np.clip(np.stack([255 - v[..., 1], v[..., 0], v[..., 2]], -1), 0, 255)))
        if leaf[0].width > leaf[0].height: leaf[0], leaf[1], leaf[2] = (im.rotate(90, expand=True) for im in leaf)
    line = [(n * .5, n * (.99 - .105 * i)) for i in range(9)]
    cell.twig(line, [n * .016 * (1 - .1 * i) for i in range(9)], (58, 45, 34))
    for i in range(9):
        for side in (-1, 1):
            x, y = line[i]
            for layer in range(2):
                a, l = (64 - 4.2 * i + rnd.gauss(0, 5)) * side, n * (.47 - .034 * i) * rnd.uniform(.85, 1.02) * (1 if layer else .86)
                cell.put(rnd.choice(branches), x, y - layer * n * .035, -a, l, rnd.uniform(.82, 1.08) * (.8 + .25 * layer), (rnd.gauss(0, .22), rnd.gauss(0, .22)))
    cell.put(max(branches, key=lambda b: b[0].height), n * .5, n * .36, 0, n * .34, 1.05, (0, 0))
    return cell


def usual(cell, light):
    """Scans are as bright as they can be. Leaves are not: they send back a tenth of the light, conifers less."""
    c = np.asarray(cell.c, np.float32) / 255
    on = np.asarray(cell.a) > 128
    c = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
    gray = c.mean(-1, keepdims=True)
    c = (gray + (c - gray) * .86) * light / c[on].mean()
    cell.c = Image.fromarray(np.uint8(np.clip(np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055), 0, 1) * 255))
    return cell


def main():
    at = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / "data" / "leaves"
    all, rnd = {name: leaves(c, a, n) for name, c, a, n in scans(at)}, random.Random(4)
    print({k: len(v) for k, v in all.items()})
    cells = [usual(c, light) for c, light in ((bough("beech", all["beech"], CELL, rnd, 125, .165), .078), (bough("maple", all["maple"], CELL, rnd, 80, .23), .075), (bough("oak", all["oak"], CELL, rnd, 100, .19), .085), (fan(all["needles"], CELL, rnd), .05))]
    color, more = Image.new("RGBA", (WIDE, HIGH)), Image.new("RGB", (WIDE, HIGH), (128, 128, 255))
    c, n, shade = bark(at)
    k = HIGH // 2  # twice, one over the other
    c, n, shade = (im.crop((0, 0, im.width // 2, im.height)).resize((BARK, k), Image.LANCZOS) for im in (c, n, shade))
    for y in (0, k):
        color.paste(c.convert("RGBA"), (0, y))
        more.paste(Image.merge("RGB", (*n.split()[:2], shade)), (0, y))
    for i, c in enumerate(cells):
        x, y = BARK + CELL * (i % 2), CELL * (i // 2)
        full = c.c.copy()
        for r in (40, 16, 6):  # the color goes on beside the leaves, or their rims get dark from far away
            soft, w = Image.composite(c.c, Image.new("RGB", c.c.size), c.a).filter(ImageFilter.GaussianBlur(r)), c.a.filter(ImageFilter.GaussianBlur(r))
            a, b = np.asarray(soft, np.float32), np.asarray(w, np.float32)[..., None] / 255
            full = Image.composite(full, Image.fromarray(np.uint8(np.clip(a / np.maximum(b, .02), 0, 255))), c.a) if r == 40 else Image.composite(full, Image.composite(Image.fromarray(np.uint8(np.clip(a / np.maximum(b, .02), 0, 255))), full, w.point(lambda v: 255 if v > 40 else 0)), c.a)
        color.paste(Image.merge("RGBA", (*full.split(), c.a)), (x, y))
        nm = np.asarray(c.m, np.uint8)
        more.paste(Image.fromarray(np.stack([nm[..., 0], nm[..., 1], np.asarray(c.d)], -1)), (x, y))  # blue: how much light gets there past the leaves over it
    return color, more


if __name__ == "__main__":
    color, more = main()
    OUT.mkdir(exist_ok=True)
    color.save(OUT / "leaves_c.avif", quality=62, subsampling="4:2:0", speed=4)
    more.save(OUT / "leaves_n.avif", quality=54, subsampling="4:4:4", speed=4)
