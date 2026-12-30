"""Two lists of the same buildings made into one. What is drawn in OpenStreetMap counts. The other list, made by a computer that looked at pictures from above, fills in what nobody has
drawn yet: a whole building, or what is left of one next to those that are drawn. Rings are [lon, lat] each, without the first point again at the end."""
import math

STEP = 0.5  # meters: how fine an outline is cut
LARGE = 250  # square meters: below that the two are not compared any closer
THIN = 5  # steps: what is thinner than twice that once the others are taken away is no building, only two outlines that do not fit


def area_of(ring):
    """In square meters."""
    k = 111_320 * math.cos(math.radians(ring[0][1]))
    p = [((x - ring[0][0]) * k, (y - ring[0][1]) * 110_950) for x, y in ring]
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1]))) / 2


def inside(x, y, ring):
    hit = False
    for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
        if (b > y) != (d > y) and x < (c - a) * (y - b) / (d - b) + a:
            hit = not hit
    return hit


def spots_in(ring, n):
    """Points all over it, n times n at most."""
    xs, ys = [p[0] for p in ring], [p[1] for p in ring]
    x0, y0, w, h = min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys)
    return [(x, y) for u in range(n) for v in range(n) if inside(x := x0 + w * (u + 0.5) / n, y := y0 + h * (v + 0.5) / n, ring)]


# ---------------------------------------------------------------- cutting

def _rows(ring, x0, y0, n, m):
    """Which cells of a grid are in it: a number for each of the m rows, with a bit for each of the n cells."""
    out = []
    for j in range(m):
        y, at = y0 + (j + 0.5) * STEP, []
        for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
            if (b > y) != (d > y):
                at.append((c - a) * (y - b) / (d - b) + a)
        at.sort()
        row = 0
        for a, b in zip(at[::2], at[1::2]):
            i, k = max(0, math.ceil((a - x0) / STEP - 0.5)), min(n, math.ceil((b - x0) / STEP - 0.5))
            if k > i:
                row |= (1 << k) - (1 << i)
        out.append(row)
    return out


def _shrunk(rows, all_around):
    """One step less on every side. all_around: also across the corners. Both in turn make something close to a circle."""
    side = [r & r << 1 & r >> 1 for r in rows]
    near = side if all_around else rows
    return [r & a & b for r, a, b in zip(side, [0, *near[:-1]], [*near[1:], 0])]


def _grown(rows, all_around):
    side = [r | r << 1 | r >> 1 for r in rows]
    near = side if all_around else rows
    return [r | a | b for r, a, b in zip(side, [0, *near[:-1]], [*near[1:], 0])]


def _bits(row):
    while row:
        low = row & -row
        yield low.bit_length() - 1
        row ^= low


def _loops(rows):
    """The lines around everything that is set, [column, row] of the corners. Around a hole it goes the other way."""
    after = {}
    for j, row in enumerate(rows):
        under, over = rows[j - 1] if j else 0, rows[j + 1] if j < len(rows) - 1 else 0
        for i in _bits(row & ~under):
            after.setdefault((i, j), []).append((i + 1, j))
        for i in _bits(row & ~over):
            after.setdefault((i + 1, j + 1), []).append((i, j + 1))
        for i in _bits(row & ~(row << 1)):
            after.setdefault((i, j + 1), []).append((i, j))
        for i in _bits(row & ~(row >> 1)):
            after.setdefault((i + 1, j), []).append((i + 1, j + 1))
    out = []
    while after:
        start = at = next(iter(after))
        line, way = [], None
        while True:
            to = after[at]
            # where two corners touch, it turns to the left: then each of them stays by itself
            k = 0 if len(to) == 1 or way is None else max(range(len(to)), key=lambda q: way[0] * (to[q][1] - at[1]) - way[1] * (to[q][0] - at[0]))
            then = to.pop(k)
            if not to:
                del after[at]
            line.append(at)
            way = (then[0] - at[0], then[1] - at[1])
            at = then
            if at == start:
                break
        out.append(line)
    return out


def _turned(line):
    """Twice what it surrounds, less than nothing when it goes around a hole."""
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(line, line[1:] + line[:1]))


def _plain(line, most):
    """As few corners as possible, and none of them further than that from where the line was."""
    def part(a, b):
        (x, y), (u, v) = line[a], line[b % len(line)]
        long, best, far = math.hypot(u - x, v - y) or 1e-9, None, most
        for i in range(a + 1, b):
            p = line[i]
            d = abs((u - x) * (p[1] - y) - (v - y) * (p[0] - x)) / long
            if d > far:
                best, far = i, d
        return [a] if best is None else part(a, best) + part(best, b)
    if len(line) < 4:
        return line
    one = max(range(len(line)), key=lambda i: math.dist(line[i], line[0]))
    two = max(range(len(line)), key=lambda i: math.dist(line[i], line[one]))
    line = line[one:] + line[:one]
    two = (two - one) % len(line)
    return [line[i] for i in part(0, two) + part(two, len(line))]


def cut(ring, others):
    """What is left of it without the others: [{ ring, yards }], the largest piece first."""
    lon, lat = ring[0]
    k = 111_320 * math.cos(math.radians(lat))
    flat, back = lambda r: [((x - lon) * k, (y - lat) * 110_950) for x, y in r], lambda p: [round(lon + p[0] / k, 7), round(lat + p[1] / 110_950, 7)]
    mine, them = flat(ring), [flat(r) for r in others]
    x0, y0 = min(p[0] for p in mine) - 2 * STEP, min(p[1] for p in mine) - 2 * STEP
    n, m = math.ceil((max(p[0] for p in mine) - x0) / STEP) + 2, math.ceil((max(p[1] for p in mine) - y0) / STEP) + 2
    if n * m > 6_000_000:
        return []
    rows = _rows(mine, x0, y0, n, m)
    for r in them:
        rows = [a & ~b for a, b in zip(rows, _rows(r, x0, y0, n, m))]
    core = rows
    for turn in range(THIN):
        core = _shrunk(core, turn % 2)
    for turn in range(THIN + 1):
        core = _grown(core, turn % 2)
    rows = [a & b for a, b in zip(rows, core)]
    corners, out, holes = [*mine, *(p for r in them for p in r)], [], []
    for line in _loops(rows):
        size = _turned(line) * STEP * STEP / 2
        if abs(size) < 20:
            continue
        points = []
        for x, y in _plain(line, 1.3):
            p = (x0 + x * STEP, y0 + y * STEP)
            near = min(corners, key=lambda q: math.dist(p, q))
            p = near if math.dist(p, near) < 1.1 else p  # a corner that was there before is where it was
            if not points or math.dist(p, points[-1]) > 0.3:
                points.append(p)
        if len(points) > 3 and math.dist(points[0], points[-1]) < 0.3:
            points.pop()
        if len(points) >= 3:
            (out if size > 0 else holes).append((abs(size), points))
    pieces = [{"ring": [back(p) for p in line], "yards": []} for size, line in sorted(out, key=lambda q: -q[0])]
    for size, line in holes:
        yard = [back(p) for p in line]
        home = next((b for b in pieces if inside(*yard[0], b["ring"])), None)
        if home and size >= 40:
            home["yards"].append(yard)
    return pieces


# ---------------------------------------------------------------- one list out of two

def across(other, south, west, north, east):
    """The large ones of the other list that cross the border of a square, as boxes [south, west, north, east]: to judge them one has to know what is drawn on the other side as well."""
    out = []
    for f in other:
        xs, ys = [p[0] for p in f["ring"]], [p[1] for p in f["ring"]]
        box = [min(ys), min(xs), max(ys), max(xs)]
        if (box[0] < south - 2e-5 or box[1] < west - 2e-5 or box[2] > north + 2e-5 or box[3] > east + 2e-5) and area_of(f["ring"]) >= LARGE:
            out.append([round(v, 5) for v in box])
    return out


def merge(drawn, other, beyond=()):
    """drawn: the buildings of OpenStreetMap, other: those of the other list, { id, ring, kind, h, yards } each. beyond: what is drawn on the other side of the border, see across(). Gives back
    all of them once, but for the ones beyond, and those that are in both have "use": what the other list says about them."""
    here = {b["id"] for b in drawn}
    beyond = [b for b in beyond if b["id"] not in here]
    drawn = [*drawn, *beyond]
    cells, size, more, both, most, gone = {}, {}, [], {}, {}, set()
    for b in drawn:  # to find quickly what stands where
        size[b["id"]] = area_of(b["ring"])
        xs, ys = [p[0] for p in b["ring"]], [p[1] for p in b["ring"]]
        for i in range(math.floor(min(xs) * 2000), math.floor(max(xs) * 2000) + 1):
            for j in range(math.floor(min(ys) * 2000), math.floor(max(ys) * 2000) + 1):
                cells.setdefault((i, j), []).append(b)
    for f in other:
        ring, large = f["ring"], area_of(f["ring"])
        xs, ys = [p[0] for p in ring], [p[1] for p in ring]
        spots, hits = spots_in(ring, max(7, min(24, round(math.sqrt(large) / 5)))), {}
        for x, y in spots:
            for b in cells.get((math.floor(x * 2000), math.floor(y * 2000)), []):
                if inside(x, y, b["ring"]):
                    hits.setdefault(b["id"], [b, 0])[1] += 1
                    break
        for b, n in hits.values():  # how much of it a building covers: the best one tells what it is
            if n > most.get(b["id"], 0) and (n > 2 or n > 0.15 * len(spots)):
                most[b["id"]] = n
                b["use"] = (f["kind"], f["h"])
        near = {b["id"]: b for i in range(math.floor(min(xs) * 2000), math.floor(max(xs) * 2000) + 1) for j in range(math.floor(min(ys) * 2000), math.floor(max(ys) * 2000) + 1) for b in cells.get((i, j), []) if b["id"] in hits or any(inside(*p, ring) for p in b["ring"])}
        left = _rest(f, large, sum(n for _, n in hits.values()) / max(1, len(spots)), list(near.values()), size, gone) if near else [f]
        more += left
        both.setdefault((math.floor(xs[0] * 400), math.floor(ys[0] * 400)), []).append(not left)
    out = [b for b in drawn if b["id"] in here and b["id"] not in gone]
    for f in more:  # where nearly every house is in both lists, what only this one has is a tree, or a house that is drawn next to where it stands
        i, j = math.floor(f["ring"][0][0] * 400), math.floor(f["ring"][0][1] * 400)
        around = [hit for di in (-1, 0, 1) for dj in (-1, 0, 1) for hit in both.get((i + di, j + dj), [])]
        if sum(around) < 0.7 * len(around) or area_of(f["ring"]) > 400:  # no tree is that large
            out.append(f)
    return out


def _rest(f, large, covered, near, size, gone):
    """What of f nobody has drawn yet, when some of what stands there is drawn. gone: gets the ones that are only a small part of it."""
    huge = large > 1500  # two outlines of the same small house may be some meters apart, and what sticks out is no other house
    if large < LARGE or covered > (0.92 if huge else 0.6) or large * (1 - covered) < 200:
        return []
    high = lambda b: b.get("h") or 3.5 * (b.get("floors") or 0)
    share = {b["id"]: sum(inside(*p, f["ring"]) for p in spots) / len(spots) for b in near if (spots := spots_in(b["ring"], 7))}
    for b in near:
        if not huge and share.get(b["id"], 0) > 0.25 and 0.4 < size[b["id"]] / large < 2.5:
            return []  # the same building, drawn a little further to the side
        if share.get(b["id"], 0) > 0.5 and high(b) > (f["h"] or 6) + 12:
            return []  # that is only what a tower stands on
    small = {b["id"] for b in near if share.get(b["id"], 0) > 0.3 and size[b["id"]] < max(60, 0.02 * large)}
    others = [b["ring"] for b in near if b["id"] not in small]
    pieces = cut(f["ring"], others) if others else [{"ring": f["ring"], "yards": []}]
    pieces = [p for p in pieces if area_of(p["ring"]) - sum(map(area_of, p["yards"])) > 120]
    if pieces:
        gone |= small
    yards = f.get("yards", [])
    return [{**f, "id": f["id"] + (f"-{i}" if i else ""), "ring": p["ring"], "yards": [*p["yards"], *(y for y in yards if all(inside(*q, p["ring"]) for q in y) and not any(inside(*q, r) for r in others for q in y))]} for i, p in enumerate(pieces[:6])]
