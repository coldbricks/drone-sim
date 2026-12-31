"""Gas stations. The Environmental Protection Agency keeps a list of all underground fuel tanks of the country (UST Finder, public domain), and under every gas station lie some. The roof over the pumps is on the lists of
buildings, too, but nothing there says that it has no walls. So: where fuel lies in the ground, a flat, plain rectangle about as high and wide as such roofs are, with another building next to it, is one."""
import base64, json, math, re, threading, time, urllib.parse
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as Late

TANKS = "https://services.arcgis.com/cJ9YHowT8TU7DUyn/arcgis/rest/services/UST_Finder_Feature_Layer_2/FeatureServer/0/query?"
VERSION, KEEP, REST = 1, 180 * 86400, 120  # days until it is asked again, and seconds after it did not answer
PAGE = 2000
LOCK, _rest, _asking, ASKING = threading.Lock(), {}, {}, ThreadPoolExecutor(2, "fuel")
SOON = 0.6  # seconds: so long a list of buildings waits for this one, and then it goes without
REACH = 75  # meters: so far from its tank a station may lie, the spots are often those of the address

SELLS = re.compile(r"\b(STEWART|SUNOCO|MOBIL|EXXON|LUKOIL|CITGO|SHELL|GULF|VALERO|BP|SPEEDWAY|CUMBERLAND|XTRA ?MART|FOOD ?MART|MINI ?MART|GAS|HESS|GETTY|MARATHON|CHEVRON|TEXACO|ARCO|AMOCO|CONOCO|PHILLIPS|SINCLAIR|KWIK|QUIK|QUICK|"
                   r"CIRCLE ?K|7.?ELEVEN|WAWA|SHEETZ|CASEY|RACE ?TRAC|QUIKTRIP|MAVERIK|MURPHY|PILOT|LOVE|FLYING ?J|TRAVEL|TRUCK ?STOP|SERVICE ?ST|FILLING|PETRO|FUEL|STATION|CONVENIENCE|EXPRESS|COSTCO|SAM.?S CLUB|BJ.?S|MART|STORE|STOP|MARKET|76)", re.I)
OIL = re.compile(r"^(SUNOCO|MOBIL|EXXON|LUKOIL|CITGO|SHELL|GULF|VALERO|BP|SPEEDWAY|HESS|GETTY|MARATHON|CHEVRON|TEXACO|ARCO|AMOCO|CONOCO|PHILLIPS|SINCLAIR|STEWART)", re.I)
INSIDE = re.compile(r"MART|SHOP|STORE|MARKET|ELEVEN|CAFE|DELI|DUNKIN|PIZZA|MUFFLER|WASH|TIRE|AUTO|BANK|RESTAURANT", re.I)


def read(rows):
    """The places that still sell fuel: [lat, lon, name], as far as their name sounds like it. Hospitals and schools have tanks as well."""
    out = []
    for a in rows:
        lat, lon, name = a.get("Latitude"), a.get("Longitude"), str(a.get("Name") or "")
        if isinstance(lat, (int, float)) and isinstance(lon, (int, float)) and (a.get("Open_USTs") or 0) > 0 and SELLS.search(name):
            out.append([round(lat, 6), round(lon, 6), re.sub(r"\s+", " ", name)[:48]])
    return out


def square(row, col, get, load, save):
    """All of them in a square of a tenth of a degree."""
    name = f"fuel/{row}_{col}.json"
    known = load(name, None)
    rows = []
    try:
        while True:
            q = {"where": "Open_USTs > 0", "geometry": f"{col / 10},{row / 10},{(col + 1) / 10},{(row + 1) / 10}", "geometryType": "esriGeometryEnvelope", "inSR": 4326, "spatialRel": "esriSpatialRelIntersects",
                 "outFields": "Name,Latitude,Longitude,Open_USTs", "returnGeometry": "false", "orderByFields": "OBJECTID", "resultOffset": len(rows), "resultRecordCount": PAGE, "f": "json"}
            d = json.loads(get(TANKS + urllib.parse.urlencode(q), 8_000_000)[1])
            if "features" not in d:
                raise ValueError("no list")
            rows += [f["attributes"] for f in d["features"]]
            if not d["features"] or not d.get("exceededTransferLimit"):
                break
    except (OSError, ValueError, KeyError, TypeError):
        return known["at"] if known else []
    at = read(rows)
    save(name, {"version": VERSION, "read": int(time.time()), "at": at})
    return at


def soon(row, col, get, load, save, wait=SOON):
    """The same without waiting for it: (what is known, will there be more?)"""
    name = f"fuel/{row}_{col}.json"
    known = load(name, None)
    if known and known.get("version") == VERSION and time.time() - known["read"] < KEEP:
        return known["at"], False
    with LOCK:
        job = _asking.get(name)
        if not job and _rest.get(name, 0) < time.time():
            _rest[name] = time.time() + REST
            job = _asking[name] = ASKING.submit(square, row, col, get, load, save)
    if not job:
        return known["at"] if known else [], False
    try:
        return job.result(wait), False
    except Late:
        return known["at"] if known else [], True
    finally:
        if job.done():
            _asking.pop(name, None)


def around(lat, lon, dy, dx, get, load, save, wait=SOON):
    """Those within so many degrees of a spot, and a bit farther, as a tank may lie outside while its roof is inside: (list, will there be more soon?)"""
    dy, dx = dy + 0.001, dx + 0.0014
    out, more = [], False
    for row in range(math.floor((lat - dy) * 10), math.floor((lat + dy) * 10) + 1):
        for col in range(math.floor((lon - dx) * 10), math.floor((lon + dx) * 10) + 1):
            at, later = soon(row, col, get, load, save, wait)
            more = more or later
            out += [s for s in at if abs(s[0] - lat) < dy and abs(s[1] - lon) < dx]
    return out, more


def shape(ring):
    """The smallest box around an outline: { x, y: its middle in degrees, long, wide, area, full: how much of the box is filled }"""
    lat = ring[0][1]
    kx, ky = 111_320 * math.cos(math.radians(lat)), 110_950
    p = [((x - ring[0][0]) * kx, (y - lat) * ky) for x, y in ring]
    area = abs(sum(p[i][0] * p[i - 1][1] - p[i - 1][0] * p[i][1] for i in range(len(p)))) / 2
    best = None
    for i in range(len(p)):
        dx, dy = p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]
        far = math.hypot(dx, dy)
        if far < 0.5:
            continue
        c, s = dx / far, dy / far
        u, v = [x * c + y * s for x, y in p], [y * c - x * s for x, y in p]
        w, h = max(u) - min(u), max(v) - min(v)
        if best is None or w * h < best[0]:
            m, n = (max(u) + min(u)) / 2, (max(v) + min(v)) / 2
            best = w * h, max(w, h), min(w, h), ring[0][0] + (m * c - n * s) / kx, lat + (m * s + n * c) / ky
    return best and {"x": best[3], "y": best[4], "long": best[1], "wide": best[2], "area": area, "full": area / (best[0] or 1)}


def top(b):
    """How high its roof is, in meters, and how much of it lies at that height, or None when no laser has seen it. At the edges the laser looks under it, at cars and pumps, so some of it is always lower."""
    s = b.get("scan")
    if not s or "h" not in s:
        return None
    v = sorted(x * s["u"] for x in base64.b64decode(s["h"]) if x < 255)
    v = [x for x in v if x > 1.2]
    if len(v) < 12:
        return None
    best, high, i = 0, 0, 0
    for k, x in enumerate(v):  # the half meter most of them are in
        while x - v[i] > 0.5:
            i += 1
        if k - i + 1 > best:
            best, high = k - i + 1, v[(i + k) // 2]
    return high, best / len(v)


def good(b, s):
    """How much an outline looks like such a roof, or None when it cannot be one."""
    if not s or s["full"] < 0.88 or not 3.9 <= s["wide"] <= 17 or not 5.6 <= s["long"] <= 62 or not 34 <= s["area"] <= 800 or len(b["ring"]) > 12 or b.get("parts") or (b.get("floors") or 1) > 1:
        return None
    name, mine = b.get("name") or "", b["id"][0] == "w"  # drawn by people
    if INSIDE.search(name) or (name and not OIL.search(name)) or (mine and b.get("kind") in ("house", "flats", "school", "church", "shed", "parking", "garage")):
        return None
    out = 1.5 if name else 0.0
    if roof := top(b):
        high, flat = roof
        if not 3.9 <= high <= 7.6 or flat < 0.4:
            return None
        out += (1.5 if 4.5 <= high <= 6.6 else 0) + (2 if flat > 0.75 else 1.2 if flat > 0.55 else 0.3)
    elif (b.get("h") and not 3.9 <= b["h"] <= 7.6) or s["wide"] < 5.2:
        return None
    if 6 <= s["wide"] <= 13.5:
        out += 0.7
    if s["full"] > 0.97:
        out += 0.4
    out += min(1.2, 0.8 * (s["long"] / s["wide"] - 1))  # shops are deeper
    if b.get("kind") in ("house", "flats"):
        out -= 1
    return out


def across(s, ring):
    """Is the middle of a box inside an outline?"""
    x, y, hit = s["x"], s["y"], False
    for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
        if (b > y) != (d > y) and x < (c - a) * (y - b) / (d - b) + a:
            hit = not hit
    return hit


def mark(homes, spots):
    """Gives the roofs over pumps among these buildings: { id: name of the station }"""
    known = [(b, shape(b["ring"])) for b in homes if len(b["ring"]) > 2]
    out = {}
    for lat, lon, name in spots:
        kx = 111_320 * math.cos(math.radians(lat))
        near = [(math.hypot((s["x"] - lon) * kx, (s["y"] - lat) * 110_950), b, s) for b, s in known if s]
        near = [q for q in near if q[0] < REACH + 60]
        best = []
        for far, b, s in near:
            if far > REACH or any(c is not b and o["area"] > 0.8 * s["area"] and across(s, c["ring"]) for _, c, o in near):  # two lists that contradict each other
                continue
            mark = good(b, s)
            if mark is not None:
                best.append((mark - far / 40, far, b, s))
        best.sort(key=lambda q: -q[0])

        def sells(q, but=()):  # what sells the coffee stands next to it
            _, _, b, s = q
            return any(c is not b and c["id"] not in but and o["area"] > 40 and not (c["id"][0] == "w" and c.get("kind") in ("house", "flats", "church", "shed")) and math.hypot((o["x"] - s["x"]) * kx, (o["y"] - s["y"]) * 110_950) < 0.5 * s["long"] + 45 for _, c, o in near)
        best = [q for q in best if sells(q)]
        if best and best[0][0] >= 1.4:
            first = best[0]
            out[first[2]["id"]] = name
            for q in best[1:3]:  # large ones have a second roof, for trucks
                if q[0] > first[0] - 0.8 and q[0] >= 2.6 and sells(q, (first[2]["id"],)) and sells(first, (q[2]["id"],)):
                    out[q[2]["id"]] = name
                    break
    return out
