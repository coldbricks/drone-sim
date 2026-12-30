"""Drone Sim: the small server behind the page. Only this computer can reach it (127.0.0.1).

  pythonw server.py --open     start it, or find it running, and open the page in Chrome ("Drone Sim" shortcut does this)
  python  server.py            the same without a window being opened
  pythonw server.py --vr       the same, in a window for headsets on Virtual Desktop (see show)

Google key: read anew every time from the file it is in (see key_file), handed to our own page only, and never logged. Google counts one page load
as one billable "root tileset request", good for three hours of flying; the first 1,000 a month are free, then $6 per 1,000
(developers.google.com/maps/billing-and-pricing/pricing, read 2026-12-27). This server counts them and stops at CAP, so it cannot cost money.
"""
import base64, json, math, os, re, struct, subprocess, sys, threading, time, urllib.error, urllib.parse, urllib.request, webbrowser
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import roads
import sky

HERE = Path(__file__).resolve().parent
PORT = int(os.environ.get("DRONE_SIM_PORT", 8107))
DATA = Path(os.environ.get("DRONE_SIM_DATA", HERE / "data"))
CAP = 900  # of Google's 1,000 free loads a month; the rest is left for whatever else uses the same key
AGENT = "map-lookup/1.0 (personal use)"
ROOTS = {"/scope/": HERE.parent / "osm_power" / "out", "/models/": DATA / "models", "/": HERE / "web"}
MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json", ".glb": "model/gltf-binary",
        ".png": "image/png", ".jpg": "image/jpeg", ".avif": "image/avif", ".ico": "image/x-icon", ".svg": "image/svg+xml", ".css": "text/css", ".mp3": "audio/mpeg"}
CSP = ("default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; "
       "img-src 'self' blob: data:; font-src data:; connect-src 'self' blob: data: https://tile.googleapis.com; frame-ancestors 'none'")
LOCK = threading.Lock()
GLB = re.compile(r"[\w .()+-]{1,80}\.glb", re.I)
WHICH = re.compile(r"[a-z]{2,12}")


def load(name, default):
    try:
        return json.loads((DATA / name).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return default


def save(name, value):
    tmp = DATA / (name + ".tmp")
    tmp.parent.mkdir(parents=True, exist_ok=True)
    tmp.write_text(json.dumps(value, indent=1, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, DATA / name)


class Refused(Exception):
    def __init__(self, status, text, need=None):
        super().__init__(text)
        self.status, self.need = status, need


# ---------------------------------------------------------------- Google key and the count

def key_file():
    """The file that DRONE_SIM_KEY names, or the one the page writes when a key is pasted into it. Whoever keeps the key somewhere else says where in data/key.path, one line."""
    named, points = os.environ.get("DRONE_SIM_KEY"), DATA / "key.path"
    if not named and not (DATA / "key.txt").is_file() and points.is_file():
        named = points.read_text(encoding="utf-8-sig").strip()
    return next((p for p in [Path(named) if named else DATA / "key.txt"] if p.is_file()), None)


def read_key():
    raw = file.read_bytes() if (file := key_file()) else b""
    text = raw.decode("utf-16" if raw[:2] in (b"\xff\xfe", b"\xfe\xff") else "utf-8-sig").strip()
    if not text:
        raise Refused(503, "It needs your own Google key to show the real world.", need="key")
    return text


def put_key(d):
    """The first start: a key is pasted into the page. It stays in the data folder, which is no part of the repository."""
    key = str(d.get("key", "")).strip()
    if not re.fullmatch(r"[\w-]{30,80}", key):
        raise Refused(400, "That does not look like a Google key. It is about 39 letters and numbers without spaces.")
    DATA.mkdir(parents=True, exist_ok=True)
    (DATA / "key.txt").write_text(key, encoding="utf-8")
    return {"ok": True}


def session():
    key, month = read_key(), time.strftime("%Y-%m")
    with LOCK:
        use = load("usage.json", {})
        if use.get(month, 0) >= CAP:
            raise Refused(429, f"{CAP} map loads used this month. Stopped here so Google cannot bill you. It starts again on the 1st.")
        use[month] = use.get(month, 0) + 1
        save("usage.json", use)
        return {"key": key, "used": use[month], "cap": CAP, "scope": ROOTS["/scope/"].is_dir(), "sounds": sorted(f.stem for f in (ROOTS["/"] / "sounds").glob("*.mp3"))}


# ---------------------------------------------------------------- areas

NUM = lambda v, lo, hi: isinstance(v, (int, float)) and not isinstance(v, bool) and lo <= v <= hi


def spot(p, what):
    if not (isinstance(p, dict) and NUM(p.get("lat"), -90, 90) and NUM(p.get("lon"), -180, 180) and NUM(p.get("h"), -1000, 12000)):
        raise Refused(400, f"{what} needs lat, lon and h")
    return {k: p[k] for k in ("lat", "lon", "h", "heading", "gimbal", "turn", "scale", "file", "size") if k in p}


def light(a):
    """Which light is on: as in Google's pictures, right now, night, or minutes after midnight. Older areas only knew night."""
    v = a.get("light")
    return v if v in ("photo", "now", "night") or NUM(v, 0, 1440) else "night" if a.get("night") else "photo"


def photo(p):
    """What was read off Google's pictures of a place: where the sun stood, the haze, and how far off the colors are."""
    three = lambda v, lo, hi: isinstance(v, list) and len(v) == 3 and all(NUM(x, lo, hi) for x in v)
    if isinstance(p, dict) and NUM(p.get("azimuth"), 0, 360) and NUM(p.get("height"), 5, 90) and three(p.get("veil"), 0, .2) and three(p.get("white"), .5, 1.6) and NUM(p.get("expose"), .5, 2):
        return {k: p[k] for k in ("azimuth", "height", "veil", "white", "expose")}


def clean(a):
    """Only what an area is made of, checked. Anything else in the message is dropped."""
    name = re.sub(r"\s+", " ", str(a.get("name", ""))).strip()[:60]
    if not name:
        raise Refused(400, "An area needs a name")
    out = {"id": a.get("id") if re.fullmatch(r"[a-z0-9-]{1,60}", str(a.get("id"))) else None, "name": name, "start": spot(a.get("start"), "The start"),
           "rings": [spot(r, "A ring") for r in a.get("rings", [])][:200], "models": [spot(m, "A model") for m in a.get("models", [])][:50],
           "layers": [x for x in a.get("layers", []) if x in ("scope",)], "light": light(a)}
    for m in out["models"]:
        if not GLB.fullmatch(str(m.get("file", ""))):
            raise Refused(400, "A model needs the name of its .glb file")
    if seen := photo(a.get("photo")):
        out["photo"] = seen
    if NUM(a.get("best"), 0, 86400):
        out["best"] = a["best"]
    return out


def areas():
    return load("areas.json", None) or load_first()


def load_first():
    """The areas it comes with. They are only copied once, after that the list belongs to whoever flies here."""
    first = json.loads((HERE / "first_areas.json").read_text(encoding="utf-8"))
    save("areas.json", first)
    return first


def put_area(a):
    a = clean(a)
    with LOCK:
        all_ = areas()
        if not a["id"]:
            base = re.sub(r"[^a-z0-9]+", "-", a["name"].lower()).strip("-")[:50] or "area"
            taken, n = {x["id"] for x in all_["areas"]}, 1
            a["id"] = base
            while a["id"] in taken:
                n += 1
                a["id"] = f"{base}-{n}"
        old = next((i for i, x in enumerate(all_["areas"]) if x["id"] == a["id"]), None)
        if old is None:
            all_["areas"].append(a)
        else:
            all_["areas"][old] = a
        save("areas.json", all_)
    return a


def drop_area(id):
    with LOCK:
        all_ = areas()
        gone = [x for x in all_["areas"] if x["id"] == id]
        if not gone:
            raise Refused(404, "No such area")
        all_["areas"] = [x for x in all_["areas"] if x["id"] != id]
        all_["deleted"] = (gone + all_.get("deleted", []))[:50]  # kept, so a wrong click can be undone by hand
        save("areas.json", all_)
    return {"ok": True}


def drones():
    """Your own drones, and which one flies. now: None is one of the fleet it comes with, kind says which (src/fleet.js)."""
    return load("drones.json", {"now": None, "drones": []})


def put_drones(d):
    out = []
    for x in d.get("drones", [])[:40]:
        if not GLB.fullmatch(str(x.get("file", ""))):
            raise Refused(400, "A drone needs the name of its .glb file")
        one = {"file": x["file"], "size": x["size"] if NUM(x.get("size"), 0.1, 3) else 0.5, "turn": x["turn"] if NUM(x.get("turn"), 0, 359) else 0}
        if WHICH.fullmatch(str(x.get("like", ""))):
            one["like"] = x["like"]  # which one of the fleet it flies like
        eye = x.get("eye") or {}
        if all(isinstance(eye.get(k), list) and len(eye[k]) == 3 and all(NUM(v, -100, 100) for v in eye[k]) for k in ("lo", "hi", "at")):
            one["eye"] = {k: eye[k] for k in ("lo", "hi", "at")}  # the box around its camera, and where that turns
        out.append(one)
    now = d.get("now") if any(x["file"] == d.get("now") for x in out) else None
    all_ = {"now": now, "kind": d["kind"] if WHICH.fullmatch(str(d.get("kind", ""))) else "mini", "drones": out}
    with LOCK:
        save("drones.json", all_)
    return all_


def put_model(name, body):
    name = re.sub(r"[^\w .()+-]", "_", Path(name).name)[:80]
    if not name.lower().endswith(".glb") or body[:4] != b"glTF":
        raise Refused(400, "Only .glb files. In Blender: File, Export, glTF 2.0, format glTF Binary.")
    folder = ROOTS["/models/"]
    folder.mkdir(parents=True, exist_ok=True)
    stem, n = name[:-4], 1
    while (folder / name).exists() and (folder / name).read_bytes() != body:
        n += 1
        name = f"{stem[:70]} ({n}).glb"
    (folder / name).write_bytes(body)
    return {"file": name}


# ---------------------------------------------------------------- somebody's own voice for the radio

LINE = re.compile(r"[a-z0-9]+(-[a-z0-9]+)*")


def voices():
    """Which lines somebody has read on voice.html, and when."""
    return {f.stem: int(f.stat().st_mtime) for f in (DATA / "voice").glob("*.wav")}


def voice(name):
    if not LINE.fullmatch(name) or len(name) > 80:
        raise Refused(400, "No such line")
    return DATA / "voice" / f"{name}.wav"


def bank(who=""):
    """When the store of whole sentences was made, if there is one."""
    f = DATA / "voice_bank" / who / "index.json"
    return int(f.stat().st_mtime) if f.exists() else None


PILOT = re.compile(r"pilot-\d{1,2}")


def crew():
    """The voices of pilots: the same kind of store, one folder each."""
    d = DATA / "voice_bank"
    return {f.name: bank(f.name) for f in sorted(d.iterdir()) if PILOT.fullmatch(f.name) and bank(f.name)} if d.is_dir() else {}


def stored(name, who=""):
    if who and not PILOT.fullmatch(who):
        raise Refused(400, "No such voice")
    f = DATA / "voice_bank" / who / name
    if not f.is_file():
        raise Refused(404, "There is no store of sentences. See tools/voice_store.mjs")
    return f


def cut(a, b, who=""):
    """A piece of it, two bytes a sample."""
    if not 0 <= a < b <= a + 600_000:
        raise Refused(400, "No such piece")
    with stored("voice.raw", who).open("rb") as f:
        f.seek(2 * a)
        return f.read(2 * (b - a))


def hear(body):
    """What is said in a long recording, if this computer has a listener: data\\whisper.path holds the path of a Python with openai-whisper. See tools\\hear.py."""
    f = DATA / "whisper.path"
    python = Path(f.read_text(encoding="utf-8").strip()) if f.exists() else None
    if not python or not python.is_file():
        raise Refused(501, "There is no listener on this computer")
    DATA.mkdir(parents=True, exist_ok=True)
    question = DATA / f"hear_{os.getpid()}_{threading.get_ident()}.bin"
    try:
        question.write_bytes(body)
        r = subprocess.run([str(python), "-I", str(HERE / "tools" / "hear.py"), str(question)], capture_output=True, timeout=240, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except subprocess.TimeoutExpired:
        raise Refused(504, "Listening took too long") from None
    finally:
        question.unlink(missing_ok=True)
    if r.returncode:
        raise Refused(500, "The listener failed: " + r.stderr.decode(errors="replace").strip().splitlines()[-1][:200])
    return json.loads(r.stdout)


def put_voice(name, body):
    f = voice(name)
    if body[:4] != b"RIFF" or body[8:12] != b"WAVE" or not 1000 < len(body) < 3_000_000:
        raise Refused(400, "That is not a line somebody has read")
    f.parent.mkdir(parents=True, exist_ok=True)
    new = f.with_suffix(".new")
    new.write_bytes(body)
    new.replace(f)
    return {"voice": voices()}


# ---------------------------------------------------------------- finding a place

def get(url, limit=2_000_000, data=None, patience=12, headers=None):
    with urllib.request.urlopen(urllib.request.Request(url, data=data, headers={"User-Agent": AGENT, **(headers or {})}), timeout=patience) as r:
        return r.geturl(), r.read(limit), r.headers


def line(name):
    """The first line of a file somebody has put into the data folder, or None."""
    f = DATA / name
    return (f.read_text(encoding="utf-8-sig").strip().splitlines() or [None])[0] if f.is_file() else None


def place(lat, lon, name):
    lat, lon = float(lat), float(lon)
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise Refused(400, "Those coordinates are not on Earth")
    return {"lat": lat, "lon": lon, "name": name}


def find(q, near=None):
    """'lat, lon', a Google Maps link, or an address or name (OpenStreetMap's free search, one question per press of Enter)."""
    q = q.strip()
    if m := re.fullmatch(r"\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*", q):
        return place(m[1], m[2], f"{float(m[1]):.4f}, {float(m[2]):.4f}")
    if re.match(r"https?://", q):
        host = (urllib.parse.urlparse(q).hostname or "").lower()
        if host in ("maps.app.goo.gl", "goo.gl"):
            q = get(q, 1000)[0]
            host = (urllib.parse.urlparse(q).hostname or "").lower()
        if not re.fullmatch(r"([a-z0-9-]+\.)*google\.[a-z.]{2,6}", host):
            raise Refused(400, "Only Google Maps and Google Earth links")
        text = urllib.parse.unquote_plus(q)
        name = (re.search(r"/(?:place|search)/([^/@?]+)", text) or [None, "Shared spot"])[1].strip()[:60]
        if m := re.findall(r"!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)", text) or re.findall(r"@(-?\d+\.\d+),(-?\d+\.\d+)", text):
            return place(*m[-1], name)
        q = (urllib.parse.parse_qs(urllib.parse.urlparse(q).query).get("q") or [name])[0]
        if m := re.fullmatch(r"\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)\s*", q):
            return place(m[1], m[2], "Shared spot")
        if q == "Shared spot":
            raise Refused(400, "No place in that link")
    ask = {"q": q, "format": "jsonv2", "limit": 1}
    if near:  # places close by come first, others are still found
        ask["viewbox"] = f"{near[1] - .6},{near[0] + .45},{near[1] + .6},{near[0] - .45}"
    hits = json.loads(get("https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(ask))[1])
    if not hits:
        raise Refused(404, f"Nothing found for {q!r}. A town behind it helps, or paste a Google Maps link.")
    return place(hits[0]["lat"], hits[0]["lon"], (hits[0].get("name") or hits[0]["display_name"].split(",")[0]).strip() or q)


# ---------------------------------------------------------------- the outlines of real buildings

# Where buildings stand comes from two public lists: OpenStreetMap (every house on its own, some with floors and heights) and USA Structures by FEMA and Oak
# Ridge National Laboratory (what a building is for, many heights). Nothing of it comes from Google. Both are only ever asked for a square of 0.01 degrees,
# about a kilometer, never for the spot one flies at, and the answer is kept in data/buildings.
OSM = "https://overpass-api.de/api/interpreter"
FEMA = "https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/USA_Structures_View/FeatureServer/0/query"
KINDS = {"house": "house detached residential semidetached_house terrace bungalow cabin farm static_caravan", "flats": "apartments dormitory hotel", "shed": "garage garages shed carport barn greenhouse hut farm_auxiliary stable",
         "school": "school university college kindergarten", "church": "church cathedral chapel mosque synagogue temple religious", "office": "office commercial government public civic hospital fire_station train_station library",
         "shop": "retail supermarket kiosk shop", "works": "industrial warehouse manufacture hangar storage_tank service", "parking": "parking"}
KIND = {word: kind for kind, words in KINDS.items() for word in words.split()}
SQUARES, SCANNING = threading.Lock(), threading.Lock()
TAKING = threading.Lock()  # one photo at a time


def number(v):
    m = re.match(r"\s*(\d+(?:\.\d+)?)", str(v or ""))
    return float(m[1]) if m else None


def area_of(ring):
    """In square meters. ring: [lon, lat] each."""
    k = 111_320 * math.cos(math.radians(ring[0][1]))
    p = [((x - ring[0][0]) * k, (y - ring[0][1]) * 110_950) for x, y in ring]
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1]))) / 2


def inside(x, y, ring):
    hit = False
    for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
        if (b > y) != (d > y) and x < (c - a) * (y - b) / (d - b) + a:
            hit = not hit
    return hit


def rings(e):
    """The outer lines of a building in OpenStreetMap; some come in pieces."""
    if e["type"] == "way":
        return [[[p["lon"], p["lat"]] for p in e.get("geometry", [])]]
    parts, out = [[[p["lon"], p["lat"]] for p in m.get("geometry", [])] for m in e.get("members", []) if m.get("role") == "outer"], []
    while parts:
        line = parts.pop()
        while line and line[0] != line[-1]:
            more = next((q for q in parts if q and (q[0] == line[-1] or q[-1] == line[-1])), None)
            if not more:
                break
            parts.remove(more)
            line += (more if more[0] == line[-1] else more[::-1])[1:]
        out.append(line)
    return out


def from_osm(south, west, north, east):
    box = f"({south:.2f},{west:.2f},{north:.2f},{east:.2f})"
    ask = f'[out:json][timeout:20];(way["building"]{box};relation["building"]{box};way["building:part"]{box};relation["building:part"]{box};);out tags geom;'
    out, parts = [], []
    for e in json.loads(get(OSM, 60_000_000, urllib.parse.urlencode({"data": ask}).encode(), 25)[1])["elements"]:
        t = e.get("tags", {})
        if "building" not in t:  # a tall house is often drawn in parts: a base, a tower on it, wings that are lower
            high, low = number(t.get("height")) or (number(t.get("building:levels")) or 0) * 3.9 + (number(t.get("min_height")) or 0), number(t.get("min_height")) or (number(t.get("building:min_level")) or 0) * 3.9
            for ring in rings(e):
                ring = [[round(x, 7), round(y, 7)] for x, y in (ring[:-1] if len(ring) > 1 and ring[0] == ring[-1] else ring)]
                if t["building:part"] not in ("no", "roof") and len(ring) >= 3 and high - low > 3 and area_of(ring) >= 40:
                    parts.append({"ring": ring, "from": low, "to": high})
            continue
        if t.get("building") in ("no", "roof", "ruins", "construction", "collapsed", "bridge") or t.get("location") == "underground":
            continue
        for i, ring in enumerate(rings(e)):
            ring = [[round(x, 7), round(y, 7)] for x, y in (ring[:-1] if len(ring) > 1 and ring[0] == ring[-1] else ring)]
            if len(ring) < 3 or area_of(ring) < 12:
                continue
            out.append({"id": f"{e['type'][0]}{e['id']}" + (f"-{i}" if i else ""), "ring": ring, "kind": KIND.get(t.get("building"), ""), "h": number(t.get("height")) or None, "floors": number(t.get("building:levels")) or None, "from": number(t.get("min_height")) or 0,
                        **({"name": t["name"][:60]} if t.get("name") else {}), **({"made": t["building:material"][:20]} if t.get("building:material") else {}), **({"roof": t["roof:shape"][:20]} if t.get("roof:shape") else {})})
    for p in parts:
        n = len(p["ring"])
        x, y = sum(q[0] for q in p["ring"]) / n, sum(q[1] for q in p["ring"]) / n
        home = min((b for b in out if inside(x, y, b["ring"])), key=lambda b: area_of(b["ring"]), default=None)
        if home:
            home.setdefault("parts", []).append(p)
    for b in out:
        if "parts" in b:
            b["parts"] = sorted(b["parts"], key=lambda p: -area_of(p["ring"]))[:12]
            b["h"] = b["h"] or max(p["to"] for p in b["parts"])
    return out


def from_fema(south, west, north, east):
    ask = {"where": "1=1", "geometry": f"{west:.2f},{south:.2f},{east:.2f},{north:.2f}", "geometryType": "esriGeometryEnvelope", "inSR": 4326, "outFields": "BUILD_ID,HEIGHT,OCC_CLS,PRIM_OCC", "returnGeometry": "true", "outSR": 4326, "f": "geojson"}
    out = []
    for f in json.loads(get(FEMA + "?" + urllib.parse.urlencode(ask), 60_000_000, None, 25)[1]).get("features", []):
        p, g = f["properties"], f.get("geometry") or {}
        cls, use = str(p.get("OCC_CLS") or ""), str(p.get("PRIM_OCC") or "")
        kind = {"Education": "school", "Industrial": "works", "Government": "office", "Agriculture": "shed", "Utility and Misc": "works", "Assembly": "church" if "Relig" in use else "office",
                "Residential": "house" if "Single" in use or "Manufactured" in use else "flats", "Commercial": "parking" if "Parking" in use else "shop" if "Retail" in use else "office"}.get(cls, "")
        for i, poly in enumerate([g.get("coordinates", [])] if g.get("type") == "Polygon" else g.get("coordinates", [])):
            ring = [[round(x, 7), round(y, 7)] for x, y in (poly[0][:-1] if poly else [])]
            if len(ring) >= 3 and area_of(ring) >= 12:
                out.append({"id": f"f{p['BUILD_ID']}" + (f"-{i}" if i else ""), "ring": ring, "kind": kind, "h": number(p.get("HEIGHT")) or None, "floors": None, "from": 0})
    return out


def square(row, col):
    """All buildings of one square, from both lists: an outline from OpenStreetMap where there is one, with what FEMA knows about it."""
    name = f"buildings/{row}_{col}.json"
    with SQUARES:
        if (known := load(name, None)) is not None:
            return known
        box = (row / 100, col / 100, (row + 1) / 100, (col + 1) / 100)
        with ThreadPoolExecutor(2) as pool:
            jobs, found, lost = [pool.submit(f, *box) for f in (from_osm, from_fema)], [], []
            for job in jobs:
                try:
                    found.append(job.result())
                except (OSError, ValueError, KeyError) as e:
                    found.append([])
                    lost.append(e)
        if len(lost) == 2:
            raise Refused(502, "The lists of buildings do not answer")
        osm, fema = found
        cells = {}
        for b in osm:  # to find quickly what stands where
            xs, ys = [p[0] for p in b["ring"]], [p[1] for p in b["ring"]]
            for i in range(math.floor(min(xs) * 2000), math.floor(max(xs) * 2000) + 1):
                for j in range(math.floor(min(ys) * 2000), math.floor(max(ys) * 2000) + 1):
                    cells.setdefault((i, j), []).append(b)
        more, both, most = [], {}, {}  # how much of a house the other list's outline of it covers, so the best one tells what it is
        for f in fema:
            xs, ys = [p[0] for p in f["ring"]], [p[1] for p in f["ring"]]
            spots = [(x, y) for u in range(1, 14, 2) for v in range(1, 14, 2) if inside(x := min(xs) + (max(xs) - min(xs)) * u / 14, y := min(ys) + (max(ys) - min(ys)) * v / 14, f["ring"])]
            hits = {}
            for x, y in spots:
                for b in cells.get((math.floor(x * 2000), math.floor(y * 2000)), []):
                    if inside(x, y, b["ring"]):
                        hits.setdefault(b["id"], [b, 0])[1] += 1
                        break
            for b, n in hits.values():
                if n > most.get(b["id"], 0) and (n > 2 or n > 0.15 * len(spots)):
                    most[b["id"]] = n
                    b["use"] = (f["kind"], f["h"])
            if not hits and not any(inside(*p, f["ring"]) for i in range(math.floor(min(xs) * 2000), math.floor(max(xs) * 2000) + 1) for j in range(math.floor(min(ys) * 2000), math.floor(max(ys) * 2000) + 1) for b in cells.get((i, j), []) for p in b["ring"]):
                more.append(f)  # nobody has drawn it in OpenStreetMap yet
            both.setdefault((math.floor(xs[0] * 400), math.floor(ys[0] * 400)), []).append(f not in more[-1:])
        for f in more:  # where nearly every house is in both lists, what only this one has is a tree, or a house that is drawn next to where it stands
            i, j = math.floor(f["ring"][0][0] * 400), math.floor(f["ring"][0][1] * 400)
            around = [hit for di in (-1, 0, 1) for dj in (-1, 0, 1) for hit in both.get((i + di, j + dj), [])]
            if sum(around) < 0.7 * len(around):
                osm.append(f)
        for b in osm:
            kind, h = b.pop("use", ("", None))
            b["kind"], b["h"] = b["kind"] or kind, b["h"] or (h if not b.get("floors") else None)
        if not lost:
            (DATA / "buildings").mkdir(parents=True, exist_ok=True)
            save(name, osm)
        return osm


# ---------------------------------------------------------------- how high they are, and the color of their roofs

# Two more public sources, both free to use: the laser scans of the whole country by the U.S. Geological Survey (3DEP, kept by Amazon's open data program), and
# aerial photos by the State of New York, elsewhere by the Department of Agriculture (NAIP). They are asked for whole squares, too. The page reads the
# millions of points itself (src/scan-worker.js) and hands back a small answer for every house. That is kept next to the list, the points are not.
SCANS = "https://s3-us-west-2.amazonaws.com/usgs-lidar-public/"
SCAN_LIST = "https://raw.githubusercontent.com/hobuinc/usgs-lidar/master/boundaries/resources.geojson"
NYS = "https://orthos.its.ny.gov/arcgis/rest/services/wms/Latest/MapServer/export"
NAIP = [f"https://imagery.nationalmap.gov/arcgis/rest/services/{name}/ImageServer/exportImage" for name in ("USGSNAIPImagery", "USGSNAIPPlus")]


def known_square(row, col):
    if not (DATA / f"buildings/{row}_{col}.json").exists():
        raise Refused(404, "Nobody has looked at that square yet")


def mercator(lon, lat):
    return 6378137 * math.radians(lon), 6378137 * math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))


def scans_at(lon, lat):
    """The names of the laser scans that cover a spot, the newest first."""
    with SCANNING:
        if not (known := load("scans.json", None)):
            known = []
            for f in json.loads(get(SCAN_LIST, 60_000_000, None, 40)[1])["features"]:
                g = f["geometry"]
                known.append([f["properties"]["name"], [[[round(x, 3), round(y, 3)] for x, y, *_ in poly[0]] for poly in (g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]) if len(poly[0]) > 3]])
            DATA.mkdir(parents=True, exist_ok=True)
            (DATA / "scans.json").write_text(json.dumps(known), encoding="utf-8")
    here = [name for name, polys in known if any(inside(lon, lat, ring) for ring in polys)]
    return sorted(here, key=lambda name: max([int(y) for y in re.findall(r"(?:19|20)\d\d", name)] or [0]), reverse=True)


def scan(row, col, fine=0.6, most=400):
    """All laser points of a square, as the files they come in: the length of each in four bytes, then the file (LAZ). fine: closer together than that (in meters) they are not needed."""
    known_square(row, col)
    lat, lon, room = row / 100, col / 100, 0.0004
    for name in scans_at(lon + 0.005, lat + 0.005)[:3]:
        root = SCANS + urllib.parse.quote(name) + "/"
        about = json.loads(get(root + "ept.json", patience=20)[1])
        if about.get("dataType") != "laszip" or str(about.get("srs", {}).get("horizontal")) != "3857":
            continue
        (x0, y0), (x1, y1), b, sizes, found = mercator(lon - room, lat - room), mercator(lon + 0.01 + room, lat + 0.01 + room), about["bounds"], {}, []
        wide = b[3] - b[0]
        branch = lambda key: sizes.update(json.loads(get(f"{root}ept-hierarchy/{key}.json", 20_000_000, None, 20)[1]))
        branch("0-0-0-0")
        todo = [(0, 0, 0, 0)]
        while todo and len(found) < most:
            d, x, y, z = todo.pop(0)
            key, s = f"{d}-{x}-{y}-{z}", wide / 2 ** d
            if key not in sizes or b[0] + x * s > x1 or b[0] + (x + 1) * s < x0 or b[1] + y * s > y1 or b[1] + (y + 1) * s < y0 or s / about["span"] * math.cos(math.radians(lat)) < fine:
                continue
            if sizes[key] == -1:
                branch(key)
            if sizes.get(key, 0) > 0:
                found.append((key, sizes[key]))
            todo += [(d + 1, 2 * x + i, 2 * y + j, 2 * z + k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
        if sum(n for _, n in found if n) < 200_000:
            continue
        with ThreadPoolExecutor(16) as pool:
            files = list(pool.map(lambda f: get(f"{root}ept-data/{f[0]}.laz", 20_000_000, None, 40)[1], found))
        return b"".join(len(f).to_bytes(4, "little") + f for f in files)
    raise Refused(404, "No laser scan of that square")


def aerial(row, col):
    """The square from above with a little of what is around it, as a JPEG in the measure of web maps, a pixel for every 30 cm in New York and 60 elsewhere. It is kept: the yards get their colors from it (yard.js)."""
    known_square(row, col)
    kept = DATA / f"buildings/{row}_{col}.jpg"
    with TAKING:
        if not kept.exists():
            tmp = kept.with_suffix(".tmp")
            tmp.write_bytes(from_above(row, col))
            tmp.replace(kept)
        return kept.read_bytes()


def from_above(row, col):
    lat, lon, room, lost = row / 100, col / 100, 0.0004, None
    (x0, y0), (x1, y1) = mercator(lon - room, lat - room), mercator(lon + 0.01 + room, lat + 0.01 + room)
    for url, wide in ([(NYS, 2700)] if 40.4 < lat < 45.1 and -79.8 < lon < -71.8 else []) + [(u, 1800) for u in NAIP]:
        ask = {"bbox": f"{lon - room:.4f},{lat - room:.4f},{lon + 0.01 + room:.4f},{lat + 0.01 + room:.4f}", "bboxSR": 4326, "imageSR": 3857, "size": f"{wide},{round(wide * (y1 - y0) / (x1 - x0))}", "format": "jpg", "f": "image"}
        try:
            picture = get(url + "?" + urllib.parse.urlencode(ask), 40_000_000, None, 45)[1]  # the one for the whole country takes half a minute
            if picture[:2] == b"\xff\xd8" and len(picture) > 60_000:  # over the border it is all white
                return picture
        except OSError as e:
            lost = e
    raise Refused(502 if lost else 404, "No aerial photo of that square")


SCAN_VERSION = 3  # goes up when scan-worker.js finds out more: then every square is read again


def put_scan(d):
    """What the page found out about the houses of a square, on a grid for each: how high the roof is over the ground (h), what color it has (p), and how high the bare ground is around it (g)."""
    row, col = int(d["row"]), int(d["col"])
    known_square(row, col)
    ids, out = {b["id"] for b in load(f"buildings/{row}_{col}.json", [])}, {"version": SCAN_VERSION}
    for id, s in d["homes"].items():
        one = {}
        if id in ids and isinstance(s, dict):
            if all(NUM(s.get(k), *r) for k, r in {"x": (-2000, 2000), "z": (-2000, 2000), "s": (0.2, 20), "nx": (1, 400), "nz": (1, 400), "u": (0.05, 4)}.items()):
                one = {k: s[k] for k in ("x", "z", "s", "nx", "nz", "u")}
                one |= {k: s[k] for k in ("h", "p") if isinstance(s.get(k), str) and re.fullmatch(r"[A-Za-z0-9+/=]{4,12000}", s[k])}
                if len(one) == 6:
                    one = {}
                g = s.get("g")
                if one and isinstance(g, dict) and all(NUM(g.get(k), *r) for k, r in {"x": (-2000, 2000), "z": (-2000, 2000), "s": (1, 40), "nx": (1, 100), "nz": (1, 100)}.items()) and isinstance(g.get("v"), str) and re.fullmatch(r"[A-Za-z0-9+/=]{4,14000}", g["v"]):
                    one["g"] = {k: g[k] for k in ("x", "z", "s", "nx", "nz", "v")}
        if one:
            out[id] = one
    if isinstance(trees := d.get("trees"), str) and len(trees) < 600_000 and re.fullmatch(r"(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?", trees) and len(base64.b64decode(trees)) % 8 == 0:  # eight bytes for each tree
        out["trees"] = trees
    with LOCK:
        tmp = DATA / f"buildings/{row}_{col}.scan.tmp"
        tmp.write_text(json.dumps(out), encoding="utf-8")
        os.replace(tmp, DATA / f"buildings/{row}_{col}.scan.json")
    return {"ok": True, "homes": sum(1 for v in out.values() if isinstance(v, dict))}


def trees(text, row, col, lat, lon, dy, dx):
    """The trees within dy and dx (degrees) of a spot, from what scan-worker.js wrote down for a square: [lon, lat, how high, how wide, where the crown begins, which kind]."""
    out = []
    for u, v, h, r, base, kind in struct.iter_unpack(">HHBBBB", base64.b64decode(text)):
        x, y = col / 100 + (u + .5) / 6_553_600, row / 100 + .01 - (v + .5) / 6_553_600
        if abs(x - lon) < dx and abs(y - lat) < dy:
            out.append([round(x, 7), round(y, 7), h / 4, r / 10, base / 5, kind])
    return out


def buildings(lat, lon, reach=180):
    """What stands within reach (meters) of a spot, from the squares around it. new: squares whose laser scan nobody has read yet."""
    if not (-85 <= lat <= 85 and -180 <= lon <= 180):
        raise Refused(400, "Those coordinates are not on Earth")
    dy, dx = reach / 110_950, reach / 111_320 / math.cos(math.radians(lat))
    out, new, wood = {}, [], []
    for row in range(math.floor((lat - dy) * 100), math.floor((lat + dy) * 100) + 1):
        for col in range(math.floor((lon - dx) * 100), math.floor((lon + dx) * 100) + 1):
            homes, scans = square(row, col), load(f"buildings/{row}_{col}.scan.json", None)
            if (scans or {}).get("version") != SCAN_VERSION and homes:
                new.append([row, col])
            if (scans or {}).get("trees"):
                wood += trees(scans["trees"], row, col, lat, lon, dy, dx)
            for b in homes:
                if scans and b["id"] in scans:
                    b["scan"] = scans[b["id"]]
                if any(abs(x - lon) < dx and abs(y - lat) < dy for x, y in b["ring"]) or inside(lon, lat, b["ring"]):
                    if (was := out.get(b["id"])) and "parts" in was:  # it stands in two squares, and each knows some of its parts
                        b = {**b, "parts": was["parts"] + [p for p in b.get("parts", []) if p not in was["parts"]], "h": max(was["h"] or 0, b["h"] or 0) or None}
                    if was and "scan" in was and "scan" not in b:
                        b = {**b, "scan": was["scan"]}
                    out[b["id"]] = b
    return {"buildings": list(out.values()), "trees": wood, "new": sorted(new, key=lambda s: abs(s[0] + 0.5 - lat * 100) + abs(s[1] + 0.5 - lon * 100))}


def page_file(path):
    """The file of the page behind a path, if there is one and it is meant to be seen. A surface that tools/skins.py did not make yet is the small one the program comes with."""
    for prefix, root in ROOTS.items():
        if path.startswith(prefix):
            for name in (path[len(prefix):] or "index.html", re.sub(r"^/skins/(\w+)\.jpg$", r"surfaces/\1.avif", path).lstrip("/")):
                file = (root / name).resolve()
                if root.resolve() in file.parents and file.is_file() and file.suffix.lower() in MIME:
                    return file
            return None



# ---------------------------------------------------------------- the server

class Page(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    log_message = lambda *a: None

    def send(self, status, body, kind="application/json", cache="no-store"):
        if not isinstance(body, bytes):
            body = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(status)
        for k, v in (("Content-Type", kind), ("Content-Length", len(body)), ("Cache-Control", cache), ("X-Content-Type-Options", "nosniff"), ("Referrer-Policy", "no-referrer")):
            self.send_header(k, str(v))
        if kind.startswith("text/html"):
            self.send_header("Content-Security-Policy", CSP)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def allowed(self):
        """Other websites open in the same browser must not get the key, and must not change anything here either: right address, and whatever is more than looking at a file has to come from our own page.
        No other page can send that header along without asking first, and nobody answers that question."""
        here = (f"127.0.0.1:{PORT}", f"localhost:{PORT}")
        if self.headers.get("Host") not in here or self.headers.get("Origin") not in (None, *(f"http://{h}" for h in here)):
            return False
        return self.headers.get("X-Drone-Sim") == "1" or (self.command in ("GET", "HEAD") and not self.where().startswith("/api/"))

    def where(self):
        """The path that is asked for, in plain letters. There is only this one way to read it, or /%61pi/ gets past the guard."""
        return urllib.parse.unquote(urllib.parse.urlparse(self.path).path)

    def answer(self):
        size = 0
        try:
            size = int(self.headers.get("Content-Length") or 0)
            if not self.allowed():
                raise Refused(403, "Not for this page")
            if not 0 <= size <= 600_000_000:
                size = 1  # nobody reads the rest
                raise Refused(413, "Too big")
            body = self.rfile.read(size) if size else b""
            size = 0
            self.send(200, *self.route(body))
        except Refused as e:
            self.close_connection = self.close_connection or size > 0
            self.send(e.status, {"error": str(e)} | ({"need": e.need} if e.need else {}))
        except sky.Enough as e:
            self.send(429, {"error": str(e), "again": round(e.wait)})
        except (ConnectionError, TimeoutError) as e:
            if isinstance(e, TimeoutError):
                self.send(504, {"error": "The search did not answer. Try again."})
        except urllib.error.URLError as e:
            self.send(502, {"error": "Too many are asking that service right now, the next try comes soon." if getattr(e, "code", 0) == 429 else f"The service is not reachable: {getattr(e, 'reason', e)}"})
        except (ValueError, KeyError, TypeError, AttributeError) as e:
            self.send(400, {"error": f"Not understood: {e}"})

    do_GET = do_HEAD = do_POST = do_DELETE = answer

    def route(self, body):
        url = urllib.parse.urlparse(self.path)
        path, ask = self.where(), {k: v[0] for k, v in urllib.parse.parse_qs(url.query).items()}
        match self.command, path:
            case "GET", "/api/ping":
                return ({"app": "drone-sim"},)
            case "POST", "/api/session":
                return (session(),)
            case "POST", "/api/vr":
                if sys.platform != "win32":
                    raise Refused(501, "Only Windows needs that")
                show(vr=True)
                return ({"ok": True},)
            case "POST", "/api/key":
                return (put_key(json.loads(body)),)
            case "GET", "/api/areas":
                with LOCK:
                    return ({"areas": areas()["areas"]},)
            case "POST", "/api/areas":
                return (put_area(json.loads(body)),)
            case "DELETE", _ if path.startswith("/api/areas/"):
                return (drop_area(path[len("/api/areas/"):]),)
            case "GET", "/api/drones":
                return (drones(),)
            case "POST", "/api/drones":
                return (put_drones(json.loads(body)),)
            case "POST", "/api/models":
                return (put_model(ask.get("name", ""), body),)
            case "GET", "/api/voice" if "from" in ask:
                return cut(int(ask["from"]), int(ask["to"]), ask.get("who", "")), "application/octet-stream"
            case "GET", "/api/voice" if "bank" in ask:
                return stored("index.json", ask.get("who", "")).read_bytes(), "application/json"
            case "GET", "/api/voice":
                return (voice(ask["name"]).read_bytes(), "audio/wav") if "name" in ask else ({"voice": voices(), "bank": bank(), "crew": crew(), "rooms": [n for n in ("cab", "tracon") if (ROOTS["/"] / "sounds" / f"{n}.mp3").exists()]},)
            case "POST", "/api/voice":
                return (put_voice(ask.get("name", ""), body),)
            case "POST", "/api/hear":
                return (hear(body),)
            case "GET", "/api/find":
                return (find(ask.get("q", ""), [float(x) for x in ask["near"].split(",")] if "near" in ask else None),)
            case "GET", "/api/sky":
                return (sky.around(float(ask["lat"]), float(ask["lon"]), get, load, save),)
            case "GET", "/api/weather":
                return (sky.weather(float(ask["lat"]), float(ask["lon"]), get),)
            case "GET", "/api/planes":
                return (sky.planes(float(ask["lat"]), float(ask["lon"]), get, ask.get("from"), own=line("planes.url"), key=line("adsb.key")),)
            case "GET", "/api/chart":
                return sky.chart(ask["kind"], int(ask["z"]), int(ask["x"]), int(ask["y"]), get, DATA / "sky" / "charts"), "image/jpeg", "max-age=86400"
            case "GET", "/api/roads":
                return (roads.square(int(ask["row"]), int(ask["col"]), get, load, save),)
            case "GET", "/api/ground":
                return roads.ground(int(ask["row"]), int(ask["col"]), get, DATA / "roads" / "ground"), "application/octet-stream"
            case "GET", "/api/buildings":
                return (buildings(float(ask["lat"]), float(ask["lon"])),)
            case "GET", "/api/square":
                known_square(int(ask["row"]), int(ask["col"]))
                return ({"buildings": square(int(ask["row"]), int(ask["col"]))},)
            case "GET", "/api/scan":
                return scan(int(ask["row"]), int(ask["col"])), "application/octet-stream"
            case "GET", "/api/aerial":
                return aerial(int(ask["row"]), int(ask["col"])), "image/jpeg"
            case "POST", "/api/scan":
                return (put_scan(json.loads(body)),)
            case ("GET" | "HEAD"), _ if not path.startswith("/api/"):
                if file := page_file(path):
                    return file.read_bytes(), MIME[file.suffix.lower()], "no-cache"
        raise Refused(404, "Not here")


def running():
    try:
        ask = urllib.request.Request(f"http://127.0.0.1:{PORT}/api/ping", headers={"X-Drone-Sim": "1"})
        return json.loads(urllib.request.urlopen(ask, timeout=2).read()).get("app") == "drone-sim"
    except Exception:
        return False


def show(vr=False):
    """Chrome, or else Edge, in a window of its own. The DJI controller needs Chrome or Edge, other browsers cannot read it.
    vr: for headsets on Virtual Desktop. Its driver does not work inside of the sandbox where Chrome keeps such drivers, so this window has none. It has a profile of its own, without passwords and without other pages, and the
    rules of our page (CSP) let it talk to nobody but this server and Google's tiles. Still: use it for nothing else."""
    url, more = f"http://127.0.0.1:{PORT}/{'?vr' if vr else ''}", ["--no-sandbox", f"--user-data-dir={DATA / 'chrome-vr'}", "--no-first-run", "--no-default-browser-check"] if vr else []
    if sys.platform != "win32":
        return webbrowser.open(url)
    import winreg
    for name in ("chrome.exe", "msedge.exe"):
        for hive in (winreg.HKEY_LOCAL_MACHINE, winreg.HKEY_CURRENT_USER):
            try:
                exe = winreg.QueryValue(hive, rf"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\{name}")
                subprocess.Popen([exe, *more, f"--app={url}", "--start-maximized"])
                return
            except OSError:
                pass
    webbrowser.open(url)


if __name__ == "__main__":
    if running():
        if "--open" in sys.argv or "--vr" in sys.argv:
            show("--vr" in sys.argv)
        sys.exit()
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Page)
    if "--open" in sys.argv or "--vr" in sys.argv:
        threading.Timer(0.2, show, ["--vr" in sys.argv]).start()
    server.serve_forever()
