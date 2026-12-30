"""What is in the air around a place: the FAA's airspace, how high drones may go there, runways, navaids and fixes, the weather report of the closest airport, and the planes that are flying there right now.

Everything comes from public sources without a key: the FAA's own map service, the National Weather Service, NOAA's model of where sea level is, and adsb.lol, where volunteers put together what their antennas
hear (open data, ODbL). None of them learns where one flies: they are only asked for a square of half a degree, or for a spot rounded to a tenth of one, about seven miles.
"""
import json, math, re, threading, time, urllib.error, urllib.parse

FAA = "https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/arcgis/rest/services/{}/FeatureServer/0/query?"
GEOID = "https://geodesy.noaa.gov/api/geoid/ght?"
METAR = "https://aviationweather.gov/api/data/metar?"
PLANES = {"lol": "https://api.adsb.lol/v2/point/{:.1f}/{:.1f}/{}",  # open data (ODbL), 500 questions a day, more for those who feed it
          "fi": "https://opendata.adsb.fi/api/v3/lat/{:.1f}/lon/{:.1f}/dist/{}"}  # one a second, for personal use. Whoever asks agrees to its terms, so only when somebody has picked it
CHART = "https://tiles.arcgis.com/tiles/ssFJjBXIUyZDrSYZ/arcgis/rest/services/{}/MapServer/tile/{}/{}/{}"
CHARTS = {"vfr": ("VFR_Sectional", 8, 12), "ifr": ("IFR_AreaLow", 7, 11)}  # which levels there are
NEW = 28 * 86400  # so often there are new ones
FOOT = 0.3048
REACH = 0.42  # degrees around the square: some 25 miles, more than a Class B
KEEP = 21 * 86400  # the FAA's charts are good for 56 days, the heights for drones change every few weeks
VERSION = 1
LOCK, FLYING = threading.Lock(), threading.Lock()
_last = {}  # what was asked a moment ago: many pages, one question
_rest = {}  # which service does not want to hear from us before when


class Enough(Exception):
    """A service has had enough of our questions. wait: for so many seconds."""
    def __init__(self, who, wait):
        super().__init__(f"{who} has answered all it answers in a day")
        self.wait = wait


def _ask(get, layer, box, fields, where="1=1", shape=True):
    """Everything of one layer that touches a box, page by page."""
    out = []
    while True:
        q = {"where": where, "geometry": ",".join(f"{v:.4f}" for v in box), "geometryType": "esriGeometryEnvelope", "inSR": 4326, "outSR": 4326, "spatialRel": "esriSpatialRelIntersects", "outFields": fields,
             "returnGeometry": str(shape).lower(), "geometryPrecision": 5, "resultOffset": len(out), "resultRecordCount": 2000, "f": "geojson" if shape else "json"}
        d = json.loads(get(FAA.format(layer) + urllib.parse.urlencode(q), 40_000_000, patience=30)[1])
        if "error" in d:
            raise ValueError(f"The FAA's map service: {d['error'].get('message', 'no answer')}")
        part = d.get("features", [])
        out += part
        if not part or len(out) > 20_000 or not (d.get("exceededTransferLimit") or d.get("properties", {}).get("exceededTransferLimit")):
            return out


def feet(value, unit, code):
    """A limit in meters over sea level, or None when there is none. The surface counts as zero with `ground`."""
    if value is None or value <= -9998:
        return None
    return round(value * (100 if unit == "FL" else 1) * FOOT, 1)


def _polygons(g):
    return [] if not g else [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]


def airspace(features):
    """[{ class, id, name, low, high: meters over sea level, ground: low is over the ground, shapes: [[outline, hole, ...], ...] }]"""
    out = []
    for f in features:
        p = f["properties"]
        kind = p.get("CLASS") or p.get("TYPE_CODE")
        if p.get("LOCAL_TYPE") in ("CLASS_E5", "CLASS_E6", "CLASS_A") or kind == "A":
            continue  # nearly everywhere, and high up
        low, high = (feet(p.get(f"{k}_VAL"), p.get(f"{k}_UOM"), p.get(f"{k}_CODE")) for k in ("LOWER", "UPPER"))
        out.append({"class": kind, "id": p.get("IDENT") or p.get("ICAO_ID"), "name": re.sub(r"\s+", " ", p.get("NAME") or "").strip(), "low": low or 0, "high": high, "ground": p.get("LOWER_CODE") == "SFC" or not low,
                    "shapes": [[[[round(x, 5), round(y, 5)] for x, y, *_ in ring] for ring in poly] for poly in _polygons(f.get("geometry"))]})
    return [a for a in out if a["shapes"] and (a["high"] is None or a["high"] > a["low"])]


def _away(a, b):
    """Meters from one [lon, lat] to another, to the east and to the north."""
    return (b[0] - a[0]) * 111_320 * math.cos(math.radians((a[1] + b[1]) / 2)), (b[1] - a[1]) * 110_950


def runway(f):
    """{ name: ["01", "19"], ends: [where 01 begins, where 19 begins], wide } from its outline: the middles of the two short sides."""
    ring = max((r for poly in _polygons(f.get("geometry")) for r in poly[:1]), key=len, default=[])[:-1]
    names = [n.strip() for n in (f["properties"].get("DESIGNATOR") or "").split("/")]
    if len(ring) < 4 or len(names) != 2:
        return None
    far = max(((i, j) for i in range(len(ring)) for j in range(i)), key=lambda q: math.hypot(*_away(ring[q[0]], ring[q[1]])))
    x, y = _away(ring[far[0]], ring[far[1]])
    along = [(sum(u * v for u, v in zip(_away(ring[far[0]], p), (x, y))) / math.hypot(x, y), p) for p in ring]
    middle, ends = (min(along)[0] + max(along)[0]) / 2, []
    for side in (False, True):
        some = [p for t, p in along if (t > middle) == side]
        ends.append([round(sum(p[k] for p in some) / len(some), 6) for k in (0, 1)])
    if m := re.match(r"\d+", names[0]):  # one lands on 01 to the north: its beginning is the southern end
        east, north = _away(*ends)
        if math.cos(math.atan2(east, north) - math.radians(10 * int(m[0]))) < 0:
            ends.reverse()
    return {"name": names, "ends": ends, "wide": round((f["properties"].get("WIDTH") or 100) * FOOT, 1)}


def place(row, col, get):
    """Everything the FAA knows about a square of half a degree and what is around it."""
    south, west = row / 2, col / 2
    box = (west - REACH, south - REACH, west + 0.5 + REACH, south + 0.5 + REACH)
    space = airspace(_ask(get, "Class_Airspace", box, "IDENT,ICAO_ID,NAME,CLASS,LOCAL_TYPE,LOWER_VAL,LOWER_UOM,LOWER_CODE,UPPER_VAL,UPPER_UOM,UPPER_CODE", "CLASS IN ('B','C','D') OR LOCAL_TYPE IN ('CLASS_E2','CLASS_E3','CLASS_E4')"))
    space += airspace(_ask(get, "Special_Use_Airspace", box, "NAME,TYPE_CODE,LOWER_VAL,LOWER_UOM,LOWER_CODE,UPPER_VAL,UPPER_UOM,UPPER_CODE", "TYPE_CODE IN ('R','P')"))
    grid = [[round(a["LONGITUDE"], 5), round(a["LATITUDE"], 5), a["CEILING"], a.get("APT1_FAAID")] for a in (f["attributes"] for f in _ask(get, "FAA_UAS_FacilityMap_Data", box, "CEILING,LATITUDE,LONGITUDE,APT1_FAAID", shape=False)) if None not in (a["LONGITUDE"], a["LATITUDE"], a["CEILING"])]
    fields = {}
    for f in _ask(get, "US_Airport", box, "GLOBAL_ID,IDENT,ICAO_ID,NAME,ELEVATION,TYPE_CODE,PRIVATEUSE", "OPERSTATUS='OPERATIONAL'"):
        p = f["properties"]
        fields[p["GLOBAL_ID"]] = {"id": p["IDENT"], "icao": p.get("ICAO_ID"), "name": p["NAME"], "at": [round(v, 5) for v in f["geometry"]["coordinates"][:2]], "high": round((p.get("ELEVATION") or 0) * FOOT, 1), "pad": p.get("TYPE_CODE") == "HP", "private": bool(p.get("PRIVATEUSE")), "runways": []}
    for f in _ask(get, "Runways", box, "AIRPORT_ID,DESIGNATOR,LENGTH,WIDTH"):
        if (r := runway(f)) and (a := fields.get(f["properties"]["AIRPORT_ID"])):
            a["runways"].append(r)
    points = lambda layer, more: [{"id": f["properties"]["IDENT"], "at": [round(v, 5) for v in f["geometry"]["coordinates"][:2]], **more(f["properties"])} for f in _ask(get, layer, box, "*") if f.get("geometry") and f["properties"].get("IDENT")]
    corners = []
    for lat, lon in ((south, west), (south, west + 0.5), (south + 0.5, west), (south + 0.5, west + 0.5)):
        try:
            corners.append(json.loads(get(GEOID + urllib.parse.urlencode({"lat": lat, "lon": lon}))[1])["geoidHeight"])
        except (OSError, ValueError, KeyError):
            corners = None  # outside of the United States
            break
    return {"version": VERSION, "read": int(time.time()), "airspace": space, "grid": grid, "fields": list(fields.values()), "navaids": points("NAVAIDSystem", lambda p: {"name": p.get("NAME_TXT"), "kind": p.get("CLASS_TXT")}),
            "fixes": points("DesignatedPoints", lambda p: {}), "sea": corners and [round(c, 2) for c in corners]}


def around(lat, lon, get, load, save):
    """The square a spot lies in, from the disk or from the FAA. sea: how high sea level is over the ellipsoid of the GPS there, in meters."""
    if not (-85 <= lat <= 85 and -180 <= lon <= 180):
        raise ValueError("Those coordinates are not on Earth")
    row, col = math.floor(lat * 2), math.floor(lon * 2)
    name = f"sky/{row}_{col}.json"
    with LOCK:
        known = load(name, None)
        if not known or known.get("version") != VERSION or time.time() - known["read"] > KEEP:
            try:
                known = place(row, col, get)
                save(name, known)
            except (OSError, ValueError, KeyError):
                if not known or known.get("version") != VERSION:
                    raise
    u, v = lon * 2 - col, lat * 2 - row
    sea = known["sea"] and sum(h * k for h, k in zip(known["sea"], ((1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v)))
    return {**known, "square": [row, col], "sea": sea and round(sea, 2)}


def _again(key, seconds, make):
    """The same answer for everybody who asks within some seconds. While one asks, the others wait."""
    with FLYING:
        if (was := _last.get(key)) and time.time() - was[0] < seconds:
            return was[1]
        out = make()
        _last[key] = (time.time(), out)
        for k in [k for k, (t, _) in _last.items() if time.time() - t > 900]:
            del _last[k]
        return out


def weather(lat, lon, get):
    """The report of the closest airport that has one: wind in meters per second and where it comes from, the pressure, temperature, and the report as it was sent."""
    lat, lon = round(lat, 1), round(lon, 1)

    def read():
        reports = json.loads(get(METAR + urllib.parse.urlencode({"bbox": f"{lat - .7:.1f},{lon - .9:.1f},{lat + .7:.1f},{lon + .9:.1f}", "format": "json"}))[1] or b"[]")
        best = sorted((r for r in reports if r.get("altim")), key=lambda r: math.hypot(*_away([lon, lat], [r["lon"], r["lat"]])) + (0 if r.get("wdir") is not None else 1e5))
        if not best:
            return {}
        r = best[0]
        way = r.get("wdir")
        return {"id": r["icaoId"], "at": [r["lon"], r["lat"]], "high": r.get("elev") or 0, "from": way if isinstance(way, (int, float)) else None, "wind": round((r.get("wspd") or 0) * 0.514444, 1), "gust": round((r.get("wgst") or r.get("wspd") or 0) * 0.514444, 1),
                "temp": r.get("temp"), "dew": r.get("dewp"), "pressure": r["altim"], "sees": r.get("visib"), "clouds": [[c.get("cover"), c.get("base")] for c in r.get("clouds") or []], "rules": r.get("fltCat"), "raw": r.get("rawOb", ""), "time": r.get("obsTime")}
    return _again(("weather", lat, lon), 300, read)


NAMES = {"lol": "adsb.lol", "fi": "adsb.fi", "own": "Your receiver"}


def every(left):
    """So many seconds between two questions: the fewer are left for today, the longer, and they last for an evening. left: None if nobody counts."""
    return 3 if left is None or left > 1500 else 6 if left > 300 else 12 if left > 100 else 24


def planes(lat, lon, get, source=None, own=None, key=None, miles=40):
    """Who flies around there right now. Heights are in meters over the ellipsoid of the GPS, like Google's world, or None with `baro`, the height by air pressure, when a plane does not send the other one.
    source: which service. own: the address of somebody's own receiver (aircraft.json of readsb, tar1090 or dump1090), then nobody else is asked. key: what adsb.lol gives to those who feed it."""
    lat, lon, source = round(lat, 1), round(lon, 1), "own" if own else source if source in PLANES else "lol"

    def read():
        t = time.time()
        if _rest.get(source, 0) > t:
            raise Enough(NAMES[source], _rest[source] - t)
        try:
            _, body, *more = get(own or PLANES[source].format(lat, lon, miles), 6_000_000, patience=8, **({"headers": {"x-api-key": key}} if key and source == "lol" else {}))
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
            wait = next((min(86400, max(5, int(v))) for v in (e.headers.get("Retry-After"), e.headers.get("x-ratelimit-reset")) if v and v.isdigit()), 60)
            _rest[source] = t + wait
            raise Enough(NAMES[source], wait) from None
        d, left, out = json.loads(body), more[0].get("x-ratelimit-remaining") if more else None, []
        for p in d.get("ac") or d.get("aircraft") or []:
            if p.get("lat") is None or p.get("lon") is None or (p.get("seen_pos") or 0) > 25 or math.hypot(p["lat"] - lat, (p["lon"] - lon) * math.cos(math.radians(lat))) * 60 > miles + 1:
                continue
            down = p.get("alt_baro") == "ground"
            number = lambda k: p[k] if isinstance(p.get(k), (int, float)) else None
            rate = number("geom_rate") if number("geom_rate") is not None else number("baro_rate")
            out.append({"hex": p["hex"], "call": (p.get("flight") or "").strip() or None, "type": p.get("t"), "size": p.get("category"), "lat": p["lat"], "lon": p["lon"], "high": round(p["alt_geom"] * FOOT, 1) if number("alt_geom") is not None else None,
                        "baro": round(p["alt_baro"] * FOOT, 1) if number("alt_baro") is not None else None, "down": down, "speed": round((number("gs") or 0) * 0.514444, 2), "way": number("track") if number("track") is not None else number("true_heading"),
                        "rate": round((rate or 0) * FOOT / 60, 2), "squawk": p.get("squawk"), "trouble": p.get("emergency") not in (None, "none", "") or p.get("squawk") in ("7500", "7600", "7700"), "army": bool((p.get("dbFlags") or 0) & 1), "old": round(p.get("seen_pos") or 0, 2)})
        return {"time": t, "miles": miles, "planes": out, "from": source, "every": every(int(left) if left and left.isdigit() else None)}

    ask = ("planes", source, lat, lon)
    d = _again(ask, max(2.4, _last[ask][1]["every"] - 0.5) if ask in _last else 2.4, read)
    return {**d, "ago": round(time.time() - d["time"], 2)}


def chart(kind, z, x, y, get, folder):
    """One square of a sectional or of the low altitude IFR chart, as JPEG. It stays on the disk until there is a new edition."""
    service, low, high = CHARTS[kind]
    if not (low <= z <= high and 0 <= x < 2 ** z and 0 <= y < 2 ** z):
        raise ValueError("There is no such square")
    file = folder / kind / f"{z}_{x}_{y}.jpg"
    if file.exists() and time.time() - file.stat().st_mtime < NEW:
        return file.read_bytes()
    try:
        body = get(CHART.format(service, z, y, x), 600_000)[1]
        if body[:2] != b"\xff\xd8":
            raise ValueError("The FAA's map service sent no picture")
    except (OSError, ValueError):
        if file.exists():
            return file.read_bytes()  # an old one is better than none
        raise
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_bytes(body)
    return body
