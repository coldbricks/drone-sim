"""The roads around a place: where they run, how many lanes they have and how fast one may go, where there are signals and stop signs, how many cars really drive there, and how high the bare ground lies.

Three public sources, none of them needs a key: OpenStreetMap (ODbL) for the roads, the Federal Highway Administration's HPMS for the counts (AADT: vehicles on an average day, trucks counted on their own, and which part of
them comes in the busiest hour), and the U.S. Geological Survey's 3DEP for the ground. They are only ever asked for a whole square of two hundredths of a degree, more than a mile on a side, never for the spot one flies at.
What they answer is kept in data/roads.
"""
import json, math, re, threading, time, urllib.parse
from array import array

OSM = "https://overpass-api.de/api/interpreter"
HPMS = "https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/HPMS_National_Current/FeatureServer/0/query?"
GROUND = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?"
STEP = 50  # squares per degree
SIDE = 256  # heights along a side of a square, some seven or eight meters apart
BLOCK = 2  # so many squares along a side are asked for at once: the services take their time, but do not mind how much it is
KEEP = 60 * 86400  # roads change now and then
VERSION = 1
KINDS = ("motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street")
MPH = 0.44704
LOCKS = {k: threading.Lock() for k in ("roads", "ground")}
_failed = {}  # what did not answer a moment ago is left alone for a while


def box(row, col, size=1):
    """South, west, north, east of a square."""
    if not (-85 * STEP <= row < 85 * STEP and -180 * STEP <= col < 180 * STEP):
        raise ValueError("There is no such square")
    return row / STEP, col / STEP, (row + size) / STEP, (col + size) / STEP


def split(row, col, ways, signs):
    """What belongs to each of the squares of a block. A road that runs through several of them is in all of them."""
    out = {(r, c): ([], []) for r in range(row, row + BLOCK) for c in range(col, col + BLOCK)}
    for w in ways:
        x, y = [p[0] * STEP for p in w["pts"]], [p[1] * STEP for p in w["pts"]]
        for r in range(max(row, math.floor(min(y))), min(row + BLOCK, math.floor(max(y)) + 1)):
            for c in range(max(col, math.floor(min(x))), min(col + BLOCK, math.floor(max(x)) + 1)):
                out[r, c][0].append(w)
    for g in signs:
        if at := out.get((math.floor(g["at"][1] * STEP), math.floor(g["at"][0] * STEP))):
            at[1].append(g)
    return out


def number(v):
    m = re.match(r"\s*(\d+(?:\.\d+)?)", str(v or ""))
    return float(m[1]) if m else None


def speed(v):
    """A speed limit in meters per second, or None. In OpenStreetMap a plain number is km/h."""
    n = number(v)
    return None if n is None else round(n * MPH if "mph" in str(v) else n / 3.6, 2)


def way(e):
    """One road out of OpenStreetMap, with only what matters for driving on it. pts: [lon, lat] each, nodes: their numbers, where roads meet they have the same."""
    t = e.get("tags", {})
    kind = t.get("highway", "")
    link = kind.endswith("_link")
    kind = kind.removesuffix("_link")
    if kind not in KINDS or t.get("area") == "yes" or t.get("access") in ("no", "private") or t.get("motor_vehicle") in ("no", "private") or len(e.get("geometry", [])) < 2 or len(e["geometry"]) != len(e.get("nodes", [])):
        return None
    one = {"yes": 1, "true": 1, "1": 1, "-1": -1, "reverse": -1}.get(t.get("oneway"), 0) or int((kind == "motorway" and t.get("oneway") != "no") or t.get("junction") in ("roundabout", "circular"))
    out = {"id": e["id"], "kind": kind, "pts": [[round(p["lon"], 7), round(p["lat"], 7)] for p in e["geometry"]], "nodes": e["nodes"]}
    if link:
        out["link"] = 1
    if one:
        out["one"] = one
    for k, v in (("lanes", number(t.get("lanes"))), ("fore", number(t.get("lanes:forward"))), ("back", number(t.get("lanes:backward"))), ("both", number(t.get("lanes:both_ways"))), ("limit", speed(t.get("maxspeed"))), ("turns", t.get("turn:lanes") or t.get("turn:lanes:forward")),
                 ("turnsBack", t.get("turn:lanes:backward")), ("name", (t.get("name") or "")[:60]), ("ref", (t.get("ref") or "")[:24]), ("round", int(t.get("junction") in ("roundabout", "circular"))), ("bridge", int(t.get("bridge", "no") != "no")),
                 ("tunnel", int(t.get("tunnel", "no") not in ("no", "culvert"))), ("layer", int(m[0]) if (m := re.match(r"-?\d+", t.get("layer", "").strip())) else 0)):
        if v:
            out[k] = int(v) if isinstance(v, float) and v == int(v) else v
    return out


def from_osm(row, col, get):
    s, w, n, e = box(row, col, BLOCK)
    b = f"({s:.2f},{w:.2f},{n:.2f},{e:.2f})"
    ask = f'[out:json][timeout:25];way["highway"~"^({"|".join(KINDS[:5])})(_link)?$|^({"|".join(KINDS[5:])})$"]{b}->.r;.r out body geom;node(w.r)["highway"~"^(traffic_signals|stop|give_way)$"];out body;'
    found = json.loads(get(OSM, 60_000_000, urllib.parse.urlencode({"data": ask}).encode(), 30)[1])["elements"]
    ways = [r for r in (way(x) for x in found if x["type"] == "way") if r]
    signs = [{"id": x["id"], "at": [round(x["lon"], 7), round(x["lat"], 7)], "kind": x["tags"]["highway"], **({"way": x["tags"]["direction"]} if x["tags"].get("direction") in ("forward", "backward") else {}), **({"all": 1} if x["tags"].get("stop") == "all" else {})}
             for x in found if x["type"] == "node"]
    return ways, signs


def from_hpms(row, col, get):
    """The counts: [{ cars: vehicles on an average day, both directions, single: trucks in one piece, semis, peak: part of a day in its busiest hour, main: part of it in the busier direction, line }]"""
    s, w, n, e = box(row, col, BLOCK)
    out, first = [], 0
    while True:
        q = {"f": "json", "where": "AADT > 0", "geometry": f"{w:.2f},{s:.2f},{e:.2f},{n:.2f}", "geometryType": "esriGeometryEnvelope", "inSR": 4326, "outSR": 4326, "spatialRel": "esriSpatialRelIntersects", "geometryPrecision": 5, "resultOffset": first, "resultRecordCount": 2000,
             "outFields": "AADT,AADT_SINGLE_UNIT,AADT_COMBINATION,K_FACTOR,DIR_FACTOR,FACILITY_TYPE"}
        d = json.loads(get(HPMS + urllib.parse.urlencode(q), 40_000_000, patience=25)[1])
        if "error" in d:
            raise ValueError(d["error"].get("message", "no answer"))
        part = d.get("features", [])
        for f in part:
            a = {k.upper(): v for k, v in f["attributes"].items()}
            for line in f.get("geometry", {}).get("paths", []):
                if len(line) > 1:
                    out.append({"cars": round(a["AADT"]), "single": round(a.get("AADT_SINGLE_UNIT") or 0), "semis": round(a.get("AADT_COMBINATION") or 0), "peak": (a.get("K_FACTOR") or 0) / 100, "main": (a.get("DIR_FACTOR") or 0) / 100, "one": int(a.get("FACILITY_TYPE") == 1), "line": line})
        first += len(part)
        if not part or not d.get("exceededTransferLimit") or first > 20_000:
            return out


def _middle(pts):
    """The spot half way along a line, and which way it goes there: east, north, one meter long."""
    k = math.cos(math.radians(pts[0][1]))
    p = [(x * 111_320 * k, y * 110_950) for x, y in pts]
    long = [math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(p, p[1:])]
    left = sum(long) / 2
    for (a, b), l in zip(zip(p, p[1:]), long):
        if left <= l and l > 0:
            return a[0] + (b[0] - a[0]) * left / l, a[1] + (b[1] - a[1]) * left / l, (b[0] - a[0]) / l, (b[1] - a[1]) / l
        left -= l
    return p[0][0], p[0][1], 1, 0


def count(ways, counts):
    """Gives every road the count of the line that runs along it: in the same direction, less than 25 meters away from its middle."""
    if not ways or not counts:
        return
    k, cells = math.cos(math.radians(ways[0]["pts"][0][1])), {}
    for c in counts:
        p = [(x * 111_320 * k, y * 110_950) for x, y in c["line"]]
        for a, b in zip(p, p[1:]):
            l = math.hypot(b[0] - a[0], b[1] - a[1])
            if l < 0.5:
                continue
            for i in range(int(l // 40) + 1):  # into every cell it passes
                t = min(1, (i * 40 + 20) / l)
                cells.setdefault((math.floor((a[0] + (b[0] - a[0]) * t) / 60), math.floor((a[1] + (b[1] - a[1]) * t) / 60)), []).append((a, b, l, c))
    for w in ways:
        k2 = math.cos(math.radians(w["pts"][0][1]))
        x, y, dx, dy = _middle(w["pts"])
        x *= k / k2
        best, near = None, 25
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                for a, b, l, c in cells.get((math.floor(x / 60) + i, math.floor(y / 60) + j), []):
                    ux, uy = (b[0] - a[0]) / l, (b[1] - a[1]) / l
                    if abs(ux * dx + uy * dy) < 0.86:  # it goes elsewhere
                        continue
                    t = max(0, min(l, (x - a[0]) * ux + (y - a[1]) * uy))
                    far = math.hypot(x - a[0] - ux * t, y - a[1] - uy * t)
                    if far < near:
                        best, near = c, far
        if best and not (w.get("link") and best["cars"] > 30_000):  # what is right beside a motorway but not it has no count of its own
            w["count"] = [best["cars"], best["single"], best["semis"], round(best["peak"], 3), round(best["main"], 2), best["one"]]


def _wait(name):
    if time.time() < _failed.get(name, 0):
        raise ValueError("It did not answer a moment ago")


def square(row, col, get, load, save):
    """{ ways, signs, counted: whether the counts are in it }"""
    box(row, col)
    name = f"roads/{row}_{col}.json"
    with LOCKS["roads"]:
        old = load(name, None)
        if old and old.get("version") == VERSION and time.time() - old["at"] < KEEP and (old["counted"] or time.time() - old["at"] < 3600):
            return old
        first = row // BLOCK * BLOCK, col // BLOCK * BLOCK
        try:
            _wait(first)
            ways, signs = from_osm(*first, get)
        except (OSError, ValueError, KeyError) as e:
            _failed[first] = max(_failed.get(first, 0), time.time() + 20)
            if old:
                return old
            raise
        counted = True
        try:
            count(ways, from_hpms(*first, get))
        except (OSError, ValueError, KeyError, TypeError):
            counted = False
        for (r, c), (w, g) in split(*first, ways, signs).items():
            save(f"roads/{r}_{c}.json", {"version": VERSION, "at": round(time.time()), "counted": counted, "ways": w, "signs": g})
        return load(name, None)


def ground(row, col, get, folder):
    """How high the bare ground is, in meters over sea level: SIDE by SIDE numbers of four bytes, rows from north to south, the middles of equal cells. Water, trees, houses and bridges are not in it. Outside the United States it says zero."""
    box(row, col)
    file, side = lambda r, c: folder / f"{r}_{c}.f32", BLOCK * SIDE
    r0, c0 = row // BLOCK * BLOCK, col // BLOCK * BLOCK
    with LOCKS["ground"]:
        if not file(row, col).exists():
            _wait(file(r0, c0))
            s, w, n, e = box(r0, c0, BLOCK)
            q = {"bbox": f"{w:.2f},{s:.2f},{e:.2f},{n:.2f}", "bboxSR": 4326, "imageSR": 4326, "size": f"{side},{side}", "format": "bsq", "pixelType": "F32", "interpolation": "RSP_BilinearInterpolation", "f": "image"}
            try:
                high = array("f", get(GROUND + urllib.parse.urlencode(q), 20_000_000, patience=60)[1][:4 * side * side])
                if len(high) < side * side:
                    raise ValueError("That is no ground")
            except (OSError, ValueError):
                _failed[file(r0, c0)] = time.time() + 60
                raise
            folder.mkdir(parents=True, exist_ok=True)
            for i in range(BLOCK):  # the first rows are the ones in the north
                for j in range(BLOCK):
                    part = array("f")
                    for k in range(SIDE):
                        a = ((BLOCK - 1 - i) * SIDE + k) * side + j * SIDE
                        part.extend(high[a:a + SIDE])
                    if not all(-500 < v < 9000 for v in part):  # out at sea it says that it does not know, with a very large number
                        part = array("f", (v if -500 < v < 9000 else 0 for v in part))
                    file(r0 + i, c0 + j).write_bytes(part.tobytes())
        return file(row, col).read_bytes()
