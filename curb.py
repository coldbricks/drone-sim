"""What stands along the streets: hydrants, street lamps, benches, bus stops, mailboxes, power poles and the wires between them.

Where they stand comes from OpenStreetMap (ODbL), asked for a whole square of two hundredths of a degree, never for the spot one flies at. The answer is kept in data/curb. Which way they look follows from the closest road.
Stop signs and traffic lights are not in here: the traffic knows best where they belong (src/roads.js). The mailboxes, trash carts and hoops in front of houses are made up: nobody has mapped those, but every suburb has them.
So are most power poles and street lights. They stand along nearly every street in America and are hardly on any map: see lines().
"""
import math, re, threading, time, zlib
from array import array

import overpass

SIDE = 100  # squares per degree, the same as those of the houses
BLOCK = 2  # so many along a side are asked for at once
KEEP = 60 * 86400
VERSION = 1
LOCK = threading.Lock()
_failed = {}
NORTH = 110_950
WIDE = {"motorway": 3.7, "trunk": 3.6, "primary": 3.4, "secondary": 3.3, "tertiary": 3.2, "unclassified": 3.1, "residential": 3.0, "living_street": 2.8}  # a lane, in meters
BIG = ("motorway", "trunk", "primary", "secondary", "tertiary")
QUIET = ("residential", "unclassified", "living_street", "tertiary")
STRUNG = ("residential", "unclassified", "tertiary", "secondary", "primary")  # along these there are power poles or street lights
#              the tag and what it may say                                           what it is here
NODES = {"emergency": "fire_hydrant", "highway": "street_lamp|bus_stop|crossing", "amenity": "bench|waste_basket|post_box|waste_disposal|clock|parking_meter", "man_made": "flagpole|street_cabinet", "power": "pole", "barrier": "bollard", "advertising": "billboard"}
PLAIN = {"waste_basket": "bin", "post_box": "mailbox", "waste_disposal": "dumpster", "clock": "clock", "parking_meter": "meter", "flagpole": "flagpole", "street_cabinet": "powerbox", "bollard": "bollard", "billboard": "billboard", "pole": "pole"}


def chance(n, more=0):
    """Always the same number from 0 to 1 for the same thing."""
    x = (int(n) * 2654435761 + more * 40503 + 12345) & 0xFFFFFFFF
    x ^= x >> 15
    x = x * 2246822519 & 0xFFFFFFFF
    return ((x ^ x >> 13) & 0xFFFFFF) / 0x1000000


def width(way):
    """From one edge of a road to the other, in meters."""
    lanes = way.get("lanes") or (way.get("fore", 0) + way.get("back", 0) + way.get("both", 0)) or (1 if way.get("one") and way["kind"] not in BIG[:3] else 2)
    return lanes * WIDE.get(way["kind"], 3.2)


class Roads:
    """Finds the closest road. Places are in meters to the east and to the north of a corner of the square."""

    def __init__(self, lon, lat, ways):
        self.lon, self.lat, self.k, self.cells = lon, lat, math.cos(math.radians(lat)) * 111_320, {}
        for w in ways:
            if w.get("tunnel"):
                continue
            p = [self.put(*q) for q in w["pts"]]
            for a, b in zip(p, p[1:]):
                long = math.hypot(b[0] - a[0], b[1] - a[1])
                if long < 0.3:
                    continue
                for c in {(math.floor((a[0] + (b[0] - a[0]) * t) / 40), math.floor((a[1] + (b[1] - a[1]) * t) / 40)) for t in (i / max(1, int(long // 20)) for i in range(int(long // 20) + 1))}:
                    self.cells.setdefault(c, []).append((a, b, long, w))

    def put(self, lon, lat):
        return (lon - self.lon) * self.k, (lat - self.lat) * NORTH

    def back(self, x, y):
        return round(self.lon + x / self.k, 7), round(self.lat + y / NORTH, 7)

    def near(self, x, y, far=45, kinds=None):
        """(how far, the spot on it, which way it runs there: east and north, the road, how much of this piece lies behind and ahead of that spot), or None"""
        best, i, j = None, math.floor(x / 40), math.floor(y / 40)
        for c in ((i + a, j + b) for a in (-1, 0, 1) for b in (-1, 0, 1)):
            for a, b, long, w in self.cells.get(c, ()):
                if kinds and w["kind"] not in kinds:
                    continue
                ux, uy = (b[0] - a[0]) / long, (b[1] - a[1]) / long
                t = max(0, min(long, (x - a[0]) * ux + (y - a[1]) * uy))
                q = a[0] + ux * t, a[1] + uy * t
                d = math.hypot(x - q[0], y - q[1])
                if d < far:
                    best, far = (d, q, (ux, uy), w, (t, long - t)), d
        return best


def way(dx, dy):
    """Which way that is, in degrees from north."""
    return round(math.degrees(math.atan2(dx, dy)) % 360)


def direction(tag):
    """What somebody has written down: degrees, or one of the names of a compass."""
    names = "N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW".split()
    t = str(tag or "").strip().upper()
    return round(float(t)) % 360 if re.fullmatch(r"\d{1,3}(\.\d+)?", t) else round(names.index(t) * 22.5) if t in names else None


def one(e, roads, lines):
    """What a node of OpenStreetMap is here: a list of [kind, lon, lat, which way it looks or None, a number of its own]"""
    t, lon, lat, n = e.get("tags", {}), round(e["lon"], 7), round(e["lat"], 7), e["id"]
    x, y = roads.put(lon, lat)
    close = roads.near(x, y)
    look = way(close[1][0] - x, close[1][1] - y) if close and close[0] > 0.4 else None  # toward the road
    said = direction(t.get("direction"))
    if t.get("location") in ("underground", "roof", "indoor") or t.get("indoor") == "yes" or t.get("disused") == "yes":
        return []
    if t.get("emergency") == "fire_hydrant":
        return [["hydrant", lon, lat, look, n]] if t.get("fire_hydrant:type", "pillar") == "pillar" else []
    if t.get("power") == "pole":
        line = lines.get((lon, lat))
        return [["pole", lon, lat, line if line is not None else way(*close[2]) if close else None, n]]
    if t.get("highway") == "street_lamp":
        if re.search("wall|ceiling|suspended|ground", t.get("lamp_mount", "") + t.get("support", "")):
            return []
        bent = t.get("lamp_mount") == "bent_mast" or (t.get("lamp_mount") is None and close and close[0] < 11 and close[3]["kind"] in BIG)
        return [["cobra" if bent and close else ("lamp", "globes", "bar")[int(chance(round(lat * 150) * 7919 + round(lon * 110)) * 3)], lon, lat, look, n]]  # those that stand together look the same
    if t.get("highway") == "bus_stop":
        wide = width(close[3]) / 2 if close else 0
        if close and close[0] < wide + 0.6:  # somebody has drawn it on the road itself. It stands on the right, where the drivers get out of the way
            (qx, qy), (ux, uy) = close[1], close[2]
            side = 1 if close[0] < 0.4 else math.copysign(1, (x - qx) * uy - (y - qy) * ux)
            x, y = qx + uy * side * (wide + 1.4), qy - ux * side * (wide + 1.4)
            look = way(qx - x, qy - y)
        out = [["busstop", *roads.back(x, y), look, n]]
        if look is not None:
            bx, by = -math.sin(math.radians(look)), -math.cos(math.radians(look))  # away from the road
            if t.get("shelter") == "yes":
                out.append(["shelter", *roads.back(x + 1.6 * bx - 3.2 * by, y + 1.6 * by + 3.2 * bx), look, n + 1])
            elif t.get("bench") == "yes":
                out.append(["bench2", *roads.back(x + 0.9 * bx - 2 * by, y + 0.9 * by + 2 * bx), look, n + 1])
        return out
    if t.get("highway") == "crossing":  # some of those without a light have a sign in the middle of the road
        marked = t.get("crossing") in ("marked", "uncontrolled", "zebra") and t.get("crossing:signals", "no") == "no"
        return [["crossing", lon, lat, way(*close[2]), n]] if marked and close and close[0] < 1.5 and close[3]["kind"] in ("secondary", "tertiary", "residential", "unclassified") and not close[3].get("one") and chance(n) < 0.3 else []
    if t.get("amenity") == "bench":
        return [["bench2" if t.get("material") == "metal" or t.get("material") is None and chance(round(lat * 400) * 31 + round(lon * 300)) < 0.5 else "bench", lon, lat, said if said is not None else look, n]]
    kind = next((PLAIN[v] for k, v in t.items() if k in NODES and v in PLAIN), None)
    if kind == "clock" and (t.get("display") == "digital" or t.get("support") not in ("pole", "pedestal", "ground", None)):
        return []
    return [[kind, lon, lat, said if said is not None else look, n]] if kind else []


def middle(e):
    p = [(q["lon"], q["lat"]) for q in e.get("geometry", [])]
    if len(p) > 1 and p[0] == p[-1]:
        p = p[:-1]
    return (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p), p) if p else None


def court(e, roads):
    """The two hoops of a basketball court: in the middle of its short ends, looking at each other."""
    got = middle(e)
    if not got or len(got[2]) < 4:
        return []
    p, best = [roads.put(*q) for q in got[2]], None
    (cx, cy), n = roads.put(*got[:2]), len(got[2])
    for i in range(n):  # along the longest side
        a, b = p[i], p[(i + 1) % n]
        long = math.hypot(b[0] - a[0], b[1] - a[1])
        if not best or long > best[0]:
            best = long, (b[0] - a[0]) / max(long, 0.1), (b[1] - a[1]) / max(long, 0.1)
    long, ux, uy = best
    if not 10 < long < 40:
        return []
    r = max((q[0] - cx) * ux + (q[1] - cy) * uy for q in p) - 0.9
    return [["hoop", *roads.back(cx + s * r * ux, cy + s * r * uy), way(-s * ux, -s * uy), e["id"] + (s > 0)] for s in (-1, 1)]


def from_osm(row, col, get, ways):
    """{ things: a list, see one(), wires: [lon, lat, lon, lat] each }"""
    s, w = row / SIDE, col / SIDE
    b = f"({s:.2f},{w:.2f},{s + BLOCK / SIDE:.2f},{w + BLOCK / SIDE:.2f})"
    ask = f'[out:json][timeout:25];({"".join(f"""node["{k}"~"^({v})$"]{b};""" for k, v in NODES.items())}way["power"="minor_line"]{b};way["amenity"="shelter"]["shelter_type"="public_transport"]{b};way["leisure"="pitch"]["sport"="basketball"]{b};);out body geom;'
    found, roads, lines, wires, things = overpass.ask(get, ask, 30), Roads(w, s, ways), {}, [], []
    for e in found:
        if e["type"] == "way" and e.get("tags", {}).get("power") == "minor_line":
            p = [(round(q["lon"], 7), round(q["lat"], 7)) for q in e.get("geometry", [])]
            m = [roads.put(*q) for q in p]
            for i, q in enumerate(p):
                a, z = m[max(0, i - 1)], m[min(len(m) - 1, i + 1)]
                lines.setdefault(q, way(z[0] - a[0], z[1] - a[1]) % 180)
            wires += [[*p[i], *p[i + 1]] for i in range(len(p) - 1) if 8 < math.hypot(m[i + 1][0] - m[i][0], m[i + 1][1] - m[i][1]) < 130]
    poles = {(round(e["lon"], 7), round(e["lat"], 7)) for e in found if e["type"] == "node" and e.get("tags", {}).get("power") == "pole"}
    for e in found:
        t = e.get("tags", {})
        if e["type"] == "node":
            things += one(e, roads, lines)
        elif t.get("leisure") == "pitch":
            things += court(e, roads)
        elif t.get("amenity") == "shelter" and (got := middle(e)):
            x, y = roads.put(*got[:2])
            close = roads.near(x, y)
            things.append(["shelter", round(got[0], 7), round(got[1], 7), way(close[1][0] - x, close[1][1] - y) if close else None, e["id"]])
    things += [["pole", *q, lines[q], round(abs(q[0]) * 1e7) ^ round(q[1] * 1e7)] for q in {q for wire in wires for q in ((wire[0], wire[1]), (wire[2], wire[3]))} - poles]  # a line has a pole at every corner, also where nobody has said so
    return {"things": things, "wires": wires}


def split(row, col, d):
    """What belongs to each of the squares of a block. A wire belongs to where it begins."""
    out = {(r, c): {"things": [], "wires": []} for r in range(row, row + BLOCK) for c in range(col, col + BLOCK)}
    for name, k in (("things", 1), ("wires", 0)):
        for x in d[name]:
            if at := out.get((math.floor(x[k + 1] * SIDE + 1e-9), math.floor(x[k] * SIDE + 1e-9))):
                at[name].append(x)
    return out


def yards(row, col, homes, ways, thursday=False):
    """What stands in front of the houses of a suburb: a mailbox at the road, now and then a hoop, and the trash cart, on Thursdays all of them."""
    roads, out, mid = Roads(col / SIDE, row / SIDE, [w for w in ways if w["kind"] in QUIET and not w.get("bridge")]), [], []
    for b in homes:
        if b.get("kind") not in ("house", "", None) or len(b.get("ring", ())) < 3:
            continue
        p = [roads.put(*q) for q in b["ring"]]
        big = abs(sum(a[0] * z[1] - z[0] * a[1] for a, z in zip(p, p[1:] + p[:1]))) / 2
        if 55 < big < 420:
            mid.append((sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p), int(re.sub(r"\D", "", str(b["id"])) or 0)))
    cells = {}
    for x, y, _ in mid:
        cells.setdefault((math.floor(x / 15), math.floor(y / 15)), []).append((x, y))
    for x, y, n in mid:
        if sum(math.hypot(x - u, y - v) < 13 for a in (-1, 0, 1) for b in (-1, 0, 1) for u, v in cells.get((math.floor(x / 15) + a, math.floor(y / 15) + b), ())) > 2:
            continue  # row houses: the mailman comes to the door
        close = roads.near(x, y, 60)
        if not close or close[0] < 13:
            continue
        d, (qx, qy), (ux, uy), w, (behind, ahead) = close
        side = (x - qx) / d, (y - qy) / d  # from the road to the house
        if abs(side[0] * ux + side[1] * uy) > 0.3:
            continue  # it lies beyond the end of this piece of road
        edge, look = max(width(w) / 2 + 0.55, 4.3), way(-side[0], -side[1])
        s = 1 if chance(n) < 0.5 else -1
        for kind, along, off, much in (("letterbox", 4.5 + 3 * chance(n, 1), 0, 0.78), ("cart", 2 + 1.5 * chance(n, 2), 0.35, 1 if thursday else 0.12), ("hoop", 7.5, 0.7, 0.05)):
            if chance(n, 10 + len(kind)) > much:
                continue
            a = max(-behind + 6, min(ahead - 6, s * along))  # not on a corner
            if behind + ahead < 13:
                continue
            out.append([kind, *roads.back(qx + ux * a + side[0] * (edge + off), qy + uy * a + side[1] * (edge + off)), look, n % 1_000_000_007 * 10 + len(kind)])
    return out


class Walls:
    """Which buildings are close to a spot. Places as in Roads."""

    def __init__(self, roads, homes):
        self.cells = {}
        for b in homes:
            if len(b.get("ring", ())) < 3:
                continue
            p = [roads.put(*q) for q in b["ring"]]
            x, y = [q[0] for q in p], [q[1] for q in p]
            one = p, (min(x), min(y), max(x), max(y)), b.get("h") or 3.2 * (b.get("floors") or 0)
            for i in range(math.floor(min(x) / 60), math.floor(max(x) / 60) + 1):
                for j in range(math.floor(min(y) / 60), math.floor(max(y) / 60) + 1):
                    self.cells.setdefault((i, j), []).append(one)

    def near(self, x, y, far):
        """[how high] of every building that begins closer than that"""
        i, j, out = math.floor(x / 60), math.floor(y / 60), {}
        for c in ((i + a, j + b) for a in (-1, 0, 1) for b in (-1, 0, 1)):
            for p, (x0, y0, x1, y1), h in self.cells.get(c, ()):
                if x0 - far < x < x1 + far and y0 - far < y < y1 + far:
                    out[id(p)] = h
        return list(out.values())

    def hits(self, x, y, r):
        """Is that spot inside of a building, or closer to its wall than r?"""
        for p, (x0, y0, x1, y1), _ in self.cells.get((math.floor(x / 60), math.floor(y / 60)), ()):
            if not (x0 - r < x < x1 + r and y0 - r < y < y1 + r):
                continue
            inside = False
            for (ax, ay), (bx, by) in zip(p, p[1:] + p[:1]):
                if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
                    inside = not inside
                long = (bx - ax) ** 2 + (by - ay) ** 2 or 1
                t = max(0, min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long))
                if math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) < r:
                    return True
            if inside:
                return True
        return False


def lines(row, col, ways, homes, have):
    """Power poles with their wires along one side of the streets, now and then with a street light or a transformer on them, and between tall buildings steel lamps instead. have: what the map knows about already.
    Streets that end somewhere get none: those are mostly new ones, and there the cables lie under the ground."""
    lat, lon = (row + 0.5) / SIDE, (col + 0.5) / SIDE
    if not (24.4 < lat < 72 and -169 < lon < -52):
        return {"things": [], "wires": []}
    drawn = [w for w in ways if not w.get("tunnel")]
    roads = Roads(col / SIDE, row / SIDE, drawn)
    walls, meet, ends, things, wires = Walls(roads, homes), {}, [], [], []
    for w in drawn:
        for i, n in enumerate(w["nodes"]):
            meet[n] = meet.get(n, 0) + (1 if i in (0, len(w["nodes"]) - 1) else 2)
    known = {}
    for kind, a, b, *_ in have:
        if kind in ("lamp", "globes", "bar", "cobra", "pole"):
            x, y = roads.put(a, b)
            known.setdefault((math.floor(x / 60), math.floor(y / 60)), []).append((x, y, kind == "pole"))

    def mapped(x, y):  # is there a lamp close by that somebody has mapped, or a pole?
        i, j = math.floor(x / 60), math.floor(y / 60)
        return {pole for a in (-1, 0, 1) for b in (-1, 0, 1) for u, v, pole in known.get((i + a, j + b), ()) if math.hypot(x - u, y - v) < 48}

    for w in drawn:
        if w["kind"] not in STRUNG or w.get("bridge") or w.get("round") or w.get("link"):
            continue
        p = [roads.put(*q) for q in w["pts"]]
        parts = [(a, b, math.hypot(b[0] - a[0], b[1] - a[1])) for a, b in zip(p, p[1:])]
        long = sum(c for *_, c in parts)
        if long < 22 or (w["kind"] == "residential" and long < 400 and any(meet[n] < 2 for n in (w["nodes"][0], w["nodes"][-1]))):
            continue
        lucky = zlib.crc32((w.get("name") or w.get("ref") or str(w["id"])).encode())  # the whole street has them on the same side
        turn = 2 * math.pi * chance(lucky)
        nx, ny = p[-1][1] - p[0][1], p[0][0] - p[-1][0]  # to the right of it
        side = 1 if nx * math.cos(turn) + ny * math.sin(turn) > 0 else -1
        off = max(width(w) / 2 + 1.7, 5.3 if w["kind"] in ("residential", "unclassified") else 0)
        spots, step = [], 38
        many = max(1, round((long - 24) / step) + 1) if long > 40 else 1
        at = [12 + (long - 24) * k / (many - 1) for k in range(many)] if many > 1 else [long / 2]
        for k, s in enumerate(at):
            for a, b, c in parts:
                if s <= c or b is parts[-1][1]:
                    break
                s -= c
            t = min(1, s / (c or 1))
            ux, uy = (b[0] - a[0]) / (c or 1), (b[1] - a[1]) / (c or 1)
            x, y = a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])
            tall = walls.near(x, y, 32)
            spots.append((k, x, y, uy, -ux, sum(h > 13.5 for h in tall), len(tall), mapped(x, y)))
        steel = sum(1 for q in spots if q[5]) > 0.4 * len(spots)  # in the middle of a city the cables lie under the street
        last = None
        for k, x, y, rx, ry, _, houses, there in spots:
            s = side if not steel else side * (1 if k % 2 else -1)
            x, y = x + s * off * rx, y + s * off * ry
            close = roads.near(x, y)
            free = not walls.hits(x, y, 1.1) and (not close or close[0] > width(close[3]) / 2 + 0.9) and (False not in there if steel else True not in there)
            if not free:
                last = last if last and not steel and True not in there else None
                continue
            here, look, n = roads.back(x, y), way(-s * rx, -s * ry), w["id"] % 1_000_000_007 * 100 + k % 100
            if steel:
                things.append(["cobra", *here, look, n])
                continue
            light = houses and k % 2 and False not in there
            things.append(["pole2" if light else "pole" if houses and k % 5 == 2 else "pole3", *here, (look + 90) % 360, n])
            if last and math.hypot(x - last[0], y - last[1]) < 82:
                wires.append([*last[2], *here])
            if last is None or k == 0:
                ends.append((x, y, here, lucky))
            last = x, y, here
        if last:
            ends.append((*last, lucky))
    for i, (x, y, here, n) in enumerate(ends):  # on over the corner, where the same street goes on
        for u, v, there, m in ends[i + 1:]:
            if m == n and here != there and 6 < math.hypot(x - u, y - v) < 52 and not any({here, there} == {tuple(q[:2]), tuple(q[2:])} for q in wires[-400:]):
                wires.append([*min(here, there), *max(here, there)])
    mine = lambda lon, lat: math.floor(lat * SIDE + 1e-9) == row and math.floor(lon * SIDE + 1e-9) == col
    return {"things": [t for t in things if mine(t[1], t[2])], "wires": [q for q in wires if mine(q[0], q[1])]}


def high(things, row, col, ground, n=256):
    """Every one of them with how high the bare ground is there, in meters over sea level, or None. ground(): the heights of the larger square around, see roads.ground()."""
    try:
        y = array("f", ground())
    except (OSError, ValueError):
        y = None
    known = y is not None and any(y[i] for i in range(0, len(y), 97))  # outside of the United States it is zero everywhere
    r, c = row // 2, col // 2

    def at(lon, lat):
        u = min(n - 1.001, max(0, (lon * SIDE / 2 - c) * n - 0.5))
        v = min(n - 1.001, max(0, (1 - (lat * SIDE / 2 - r)) * n - 0.5))
        i, j = int(u), int(v)
        a, b, o = u - i, v - j, int(v) * n + i
        return round((y[o] * (1 - a) + y[o + 1] * a) * (1 - b) + (y[o + n] * (1 - a) + y[o + n + 1] * a) * b, 2)

    return [[*t, at(t[1], t[2]) if known else None] for t in things]


def square(row, col, get, load, save, ways, ground, homes=(), thursday=False):
    """{ things, wires } of one square, and later: true if the public map does not answer right now: then there is only what stands along every street. ways: gives the roads there, see roads.square(), ground: the heights. homes: the houses that are known already."""
    if not (-85 * SIDE <= row < 85 * SIDE and -180 * SIDE <= col < 180 * SIDE):
        raise ValueError("There is no such square")
    name, first = f"curb/{row}_{col}.json", (row // BLOCK * BLOCK, col // BLOCK * BLOCK)
    with LOCK:
        d, streets, later = load(name, None), None, False
        if not d or d.get("version") != VERSION or time.time() - d["at"] > KEEP:
            try:
                if time.time() < _failed.get(first, 0):
                    raise ValueError("It did not answer a moment ago")
                streets = ways()
                for (r, c), part in split(*first, from_osm(*first, get, streets)).items():
                    save(f"curb/{r}_{c}.json", {"version": VERSION, "at": round(time.time()), **part})
                d = load(name, None)
            except (OSError, ValueError, KeyError):
                _failed[first] = max(_failed.get(first, 0), time.time() + 30)
                later = not d
                d = d or {"things": [], "wires": []}
    streets = streets or ways()
    along = lines(row, col, streets, homes, d["things"])
    return {"things": high(d["things"] + along["things"] + (yards(row, col, homes, streets, thursday) if homes else []), row, col, ground), "wires": d["wires"] + along["wires"], **({"later": True} if later else {})}
