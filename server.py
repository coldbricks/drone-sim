"""Drone Sim: the small server behind the page. Only this computer can reach it (127.0.0.1).

  pythonw server.py --open     start it, or find it running, and open the page in Chrome ("Drone Sim" shortcut does this)
  python  server.py            the same without a window being opened
  pythonw server.py --vr       the same, in a window for headsets on Virtual Desktop (see show)

Google key: read anew every time from the file it is in (see key_file), handed to our own page only, and never logged. Google counts one page load
as one billable "root tileset request", good for three hours of flying; the first 1,000 a month are free, then $6 per 1,000
(developers.google.com/maps/billing-and-pricing/pricing, read 2026-12-27). This server counts them and stops at CAP, so it cannot cost money.
"""
import base64, http.client, json, math, os, re, struct, subprocess, sys, threading, time, urllib.error, urllib.parse, urllib.request, webbrowser
from concurrent.futures import Future, ThreadPoolExecutor, wait
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import curb
import fuel
import openmap
import overpass
import roads
import sky
import storms
import towers
from outlines import across, area_of, inside, merge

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
    """What was kept under a name. When the computer went dark while that was written there are only zeros in it: that is put aside, and it counts as if it was not there. Or else the place it is about would be dead for good."""
    try:
        return json.loads((DATA / name).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return default
    except ValueError:
        try:
            if (DATA / name).read_bytes()[:1] in (b"", b"\0"):
                os.replace(DATA / name, DATA / (name + ".broken"))
                print("a file without anything in it:", name, file=sys.stderr)
                return default
        except OSError:
            pass
        raise


def save(name, value, indent=1):
    tmp = DATA / (name + ".tmp")
    tmp.parent.mkdir(parents=True, exist_ok=True)
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps(value, indent=indent, ensure_ascii=False))
        f.flush()
        os.fsync(f.fileno())  # it lies on the disk before it takes the place of the old one
    os.replace(tmp, DATA / name)


class Refused(Exception):
    def __init__(self, status, text, need=None):
        super().__init__(text)
        self.status, self.need = status, need


# ---------------------------------------------------------------- Google key and the count

def key_file():
    """The file that DRONE_SIM_KEY names, or the one the page writes when a key is pasted into it. Whoever keeps the key somewhere else says where in data/key.path, one line."""
    points = DATA / "key.path"
    elsewhere = points.read_text(encoding="utf-8-sig").strip() if points.is_file() else ""
    return next((p for p in (named_key(), DATA / "key.txt", Path(elsewhere) if elsewhere else None) if p and p.is_file()), None)


def named_key():
    return Path(named) if (named := os.environ.get("DRONE_SIM_KEY")) else None


def read_key():
    raw = file.read_bytes() if (file := key_file()) else b""
    text = raw.decode("utf-16" if raw[:2] in (b"\xff\xfe", b"\xfe\xff") else "utf-8-sig").strip()
    if not text:
        named = named_key()
        raise Refused(503, f"DRONE_SIM_KEY names a file that is not there: {named}. A key pasted here is used until it is." if named and not named.is_file() else "Fly right away, or bring your own Google key for Google's 3D world.", need="key")
    return text


def put_key(d):
    """The first start: a key is pasted into the page. It stays in the data folder, which is no part of the repository."""
    key = str(d.get("key", "")).strip()
    if not re.fullmatch(r"[\w-]{30,80}", key):
        raise Refused(400, "That does not look like a Google key. It is about 39 letters and numbers without spaces.")
    DATA.mkdir(parents=True, exist_ok=True)
    (DATA / "key.txt").write_text(key, encoding="utf-8")
    return {"ok": True}


def about():
    """What the page wants to know when it flies over the map without Google. This does not count as a map load."""
    return {"used": load("usage.json", {}).get(time.strftime("%Y-%m"), 0), "cap": CAP, "scope": ROOTS["/scope/"].is_dir(), "sounds": sorted(f.stem for f in (ROOTS["/"] / "sounds").glob("*.mp3"))}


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
    if NUM(a.get("best"), 0, 86400):
        out["best"] = a["best"]
    return out


def areas():
    return load("areas.json", None) or load_first()


def forget_photos():
    """Up to 3.5.3 it was written down where the sun stood in Google's pictures of a place. The page works that out itself every time now, so nothing that was read off them stays here."""
    known = load("areas.json", None)
    if known and any("photo" in a for a in known["areas"]):
        for a in known["areas"]:
            a.pop("photo", None)
        save("areas.json", known)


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


PILOT = re.compile(r"pilot-\d{1,2}|sky")  # sky: the crew of the helicopter from the news, see src/news.js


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


GOOGLE = re.compile(r"([a-z0-9-]+\.)*(google\.[a-z.]{2,6}|goo\.gl)")


class OnlyGoogle(urllib.request.HTTPRedirectHandler):
    """A short link leads to a map, and nowhere else: not to other websites, and not to anything in the own network."""

    def redirect_request(self, req, fp, code, msg, headers, url):
        if not GOOGLE.fullmatch((urllib.parse.urlparse(url).hostname or "").lower()):
            raise Refused(400, "Only Google Maps and Google Earth links")
        return super().redirect_request(req, fp, code, msg, headers, url)


def unfold(link):
    """Where a short link of Google leads."""
    with urllib.request.build_opener(OnlyGoogle).open(urllib.request.Request(link, headers={"User-Agent": AGENT}), timeout=12) as r:
        return r.geturl()


def line(name):
    """The first line of a file somebody has put into the data folder, or None."""
    f = DATA / name
    return (f.read_text(encoding="utf-8-sig").strip().splitlines() or [None])[0] if f.is_file() else None


def place(lat, lon, name):
    lat, lon = float(lat), float(lon)
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise Refused(400, "Those coordinates are not on Earth")
    return {"lat": lat, "lon": lon, "name": name}


ASKED, ASKING, PAUSE = {}, threading.Lock(), 1.1  # what the address search has answered since this program was started. It is written down nowhere


def search(ask):
    """OpenStreetMap's free address search. Its rules: at most one question a second, and none of them twice."""
    key = urllib.parse.urlencode(ask)
    with ASKING:
        if key not in ASKED:
            time.sleep(max(0, search.free - time.monotonic()))
            try:
                hits = json.loads(get("https://nominatim.openstreetmap.org/search?" + key)[1])
            finally:
                search.free = time.monotonic() + PAUSE
            while len(ASKED) > 300:
                ASKED.pop(next(iter(ASKED)))
            ASKED[key] = hits
        return ASKED[key]


search.free = 0


def find(q, near=None):
    """'lat, lon', a Google Maps link, or an address or name (OpenStreetMap's free search, one question per press of Enter)."""
    q = q.strip()
    if m := re.fullmatch(r"\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*", q):
        return place(m[1], m[2], f"{float(m[1]):.4f}, {float(m[2]):.4f}")
    if re.match(r"https?://", q):
        host = (urllib.parse.urlparse(q).hostname or "").lower()
        if host in ("maps.app.goo.gl", "goo.gl"):
            q = unfold(q)
            host = (urllib.parse.urlparse(q).hostname or "").lower()
        if not GOOGLE.fullmatch(host):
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
        lat, lon = math.floor(2 * near[0]) / 2, math.floor(2 * near[1]) / 2  # in steps of half a degree: from the next street it is the same question
        ask["viewbox"] = f"{lon - .5:.1f},{lat + 1:.1f},{lon + 1:.1f},{lat - .5:.1f}"
    hits = search(ask)
    if not hits:
        raise Refused(404, f"Nothing found for {q!r}. A town behind it helps, or paste a Google Maps link.")
    return place(hits[0]["lat"], hits[0]["lon"], (hits[0].get("name") or hits[0]["display_name"].split(",")[0]).strip() or q)


# ---------------------------------------------------------------- the outlines of real buildings

# Where buildings stand comes from two public lists: OpenStreetMap (every house on its own, some with floors and heights) and USA Structures by FEMA and Oak
# Ridge National Laboratory (what a building is for, many heights). Nothing of it comes from Google. Both are only ever asked for a square of 0.01 degrees,
# about a kilometer, never for the spot one flies at, and the answer is kept in data/buildings.
OSM = overpass.HOSTS[0]
FEMA = "https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/USA_Structures_View/FeatureServer/0/query"
KINDS = {"house": "house detached residential semidetached_house terrace bungalow cabin farm static_caravan", "flats": "apartments dormitory hotel", "shed": "garage garages shed carport barn greenhouse hut farm_auxiliary stable",
         "school": "school university college kindergarten", "church": "church cathedral chapel mosque synagogue temple religious", "office": "office commercial government public civic hospital fire_station train_station library",
         "shop": "retail supermarket kiosk shop", "works": "industrial warehouse manufacture hangar storage_tank service", "parking": "parking"}
KIND = {word: kind for kind, words in KINDS.items() for word in words.split()}
SCANNING, LATCH, LOCKS = threading.Lock(), threading.Lock(), {}
HALF = {}  # squares of which only one of the two lists answered: when, and what it said
TAKING, LOST = threading.BoundedSemaphore(3), {}  # so many photos from above at once: some take long. And those that did not come
FOUR, TIRED = ThreadPoolExecutor(12), {}  # the four parts of each, and which service did not answer, and when
ONWAY = {}  # what may take a minute and is being fetched right now


def soon(key, work, patience=4):
    """Some public services take a minute to answer, and a browser keeps only six connections open to us: what is ready would stand in line behind that. So whoever asks hears after a few seconds that it is on its way, and asks again. In the meantime it goes on."""
    with LOCK:
        job = ONWAY.get(key)
        if job is None:
            job = ONWAY[key] = Future()
            job.wanted = time.time()
            threading.Thread(target=bring, args=(key, job, work), daemon=True).start()
        job.wanted = time.time()
    if not wait([job], patience).done:
        raise Refused(503, "That is on its way")
    return job.result()


def bring(key, job, work):
    """In a thread of its own, so what is there already does not wait for anything. When it is its turn at a public service and nobody has asked for it in the meantime, it is not fetched anymore: the drone is somewhere else by now."""
    overpass.MINE.wanted = lambda: time.time() - job.wanted < 25
    try:
        job.set_result(work())
    except BaseException as e:
        job.set_exception(e)
    finally:
        with LOCK:
            ONWAY.pop(key, None)


def number(v):
    m = re.match(r"\s*(\d+(?:\.\d+)?)", str(v or ""))
    return float(m[1]) if m else None


def rings(e, role="outer"):
    """The outer lines of a building in OpenStreetMap, or those around its courtyards ("inner"); some come in pieces."""
    if e["type"] == "way":
        return [[[p["lon"], p["lat"]] for p in e.get("geometry", [])]] if role == "outer" else []
    parts, out = [[[p["lon"], p["lat"]] for p in m.get("geometry", [])] for m in e.get("members", []) if m.get("role") == role], []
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


def turned(ring):
    """The same line, counterclockwise."""
    return ring if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1])) > 0 else ring[::-1]


def halves(ring, yard, k, part=.5):
    """A house around a courtyard, cut in two through that one: along a line from south to north (k = 0) or from west to east (k = 1). part: how far across the courtyard. None if that does not work out."""
    swap = lambda line: [[p[1], p[0]] for p in line] if k else line
    out, hole = turned(swap(ring)), turned(swap(yard))[::-1]  # so both have the house on their left
    at = min(p[0] for p in hole) * (1 - part) + max(p[0] for p in hole) * part + 1e-9
    meets = lambda line: [(a[1] + (b[1] - a[1]) * (at - a[0]) / (b[0] - a[0]), i) for i, (a, b) in enumerate(zip(line, line[1:] + line[:1])) if (a[0] > at) != (b[0] > at)]
    inner, outer = meets(hole), meets(out)
    if not inner:
        return None
    (low, i), (high, j) = min(inner), max(inner)
    over, under = [m for m in outer if m[0] > high], [m for m in outer if m[0] < low]
    if not over or not under:
        return None
    (top, t), (bottom, b) = min(over), max(under)
    along = lambda line, a, z: [line[(a + 1 + n) % len(line)] for n in range((z - a) % len(line))]  # its corners from one place to the other
    west = [[at, top], *along(out, t, b), [at, bottom], [at, low], *along(hole, i, j), [at, high]]
    east = [[at, bottom], *along(out, b, t), [at, top], [at, high], *along(hole, j, i), [at, low]]
    if abs(area_of(swap(west)) + area_of(swap(east)) + area_of(yard) - area_of(ring)) > 0.02 * area_of(ring):
        return None  # another corner of the house was in the way
    return [[[round(x, 7), round(y, 7)] for x, y in swap(p)] for p in (west, east)]


def wings(ring, yards):
    """The same house in pieces without a hole in them. A courtyard that cannot be cut open is left out."""
    out, left = [ring], sorted(yards, key=lambda y: -area_of(y))
    holds = lambda piece, yard: all(inside(*p, piece) for p in yard)
    while left:
        yard = left.pop(0)
        for n, piece in enumerate(out):
            if not holds(piece, yard):
                continue
            others = [y for y in left if holds(piece, y)]
            cuts = (halves(piece, yard, k, part) for part in (.5, .3, .7, .1, .9) for k in (0, 1))
            if two := next((c for c in cuts if c and all(any(holds(half, y) for half in c) for y in others)), None):  # not through another courtyard
                out[n:n + 1] = two
            break
    return out


def aged(t):
    """Was it built when walls were still made of stone and brick?"""
    year = re.search(r"\d{4}", t.get("start_date") or t.get("building:start_date") or "")
    return int(year[0]) < 1935 if year else t.get("historic", "no") != "no" or t.get("heritage", "no") != "no"


# What else stands around, by its tags in OpenStreetMap
THINGS = {"power": {"tower": "pylon", "portal": "pylon", "pole": "pole"}, "advertising": {"billboard": "billboard"}, "highway": {"street_lamp": "lamp"}, "generator:source": {"wind": "turbine"},
          "man_made": {"tower": "mast", "communications_tower": "mast", "mast": "mast", "water_tower": "water", "chimney": "chimney", "storage_tank": "tank", "silo": "silo", "flagpole": "flagpole", "crane": "crane"}}


def thing(e, ways):
    """Something that is no building: { kind, at: [lon, lat], h: how high, r: half as wide, way: which way the power line goes there, in degrees from north }. None if it is something else."""
    t = e.get("tags", {})
    kind = next((names[t[key]] for key, names in THINGS.items() if t.get(key) in names), None)
    if not kind or t.get("building") or t.get("location") in ("underground", "roof", "rooftop"):
        return None
    ring = [[p["lon"], p["lat"]] for p in e.get("geometry", [])]
    at = [sum(p[k] for p in ring[1:]) / len(ring[1:]) for k in (0, 1)] if len(ring) > 3 else [e.get("lon"), e.get("lat")]
    if at[0] is None:
        return None
    wide = number(t.get("diameter")) / 2 if number(t.get("diameter")) else math.sqrt(area_of(ring) / math.pi) if len(ring) > 3 else None
    at = [round(v, 7) for v in at]
    return {"kind": kind, "at": at, **({"h": number(t["height"])} if number(t.get("height")) else {}), **({"r": round(wide, 1)} if wide else {}), **({"way": ways[tuple(at)]} if tuple(at) in ways else {})}


def courses(e):
    """Which way a power line goes at each of its towers, in degrees from north."""
    line = [(round(p["lon"], 7), round(p["lat"], 7)) for p in e.get("geometry", [])]
    for i, p in enumerate(line):
        a, b = line[max(0, i - 1)], line[min(len(line) - 1, i + 1)]
        yield p, round(math.degrees(math.atan2((b[0] - a[0]) * math.cos(math.radians(p[1])), b[1] - a[1])) % 180)


def from_osm(south, west, north, east, patience=25):
    """{ homes: the buildings, lots: where cars are parked, things: what else stands around }"""
    box, made = f"({south:.2f},{west:.2f},{north:.2f},{east:.2f})", "|".join(THINGS["man_made"])
    ask = (f'[out:json][timeout:20];(way["building"]{box};way["building:part"]{box};way["amenity"="parking"]{box};way["service"="parking_aisle"]{box};way["man_made"~"^({made})$"]{box};way["power"~"^(line|minor_line)$"]{box};);out tags geom;'
           f'(relation["building"]{box};relation["building:part"]{box};);out body geom;'  # with "tags" a relation would come without its shape
           f'(node["power"~"^(tower|portal|pole)$"]{box};node["man_made"~"^({made})$"]{box};node["advertising"="billboard"]{box};node["highway"="street_lamp"]{box};node["generator:source"="wind"]{box};);out;')
    out, parts, lots, aisles, ways, others = [], [], [], [], {}, []
    for e in overpass.ask(get, ask, patience):
        t = e.get("tags", {})
        if "building" not in t and "building:part" not in t:
            line = [[round(p["lon"], 7), round(p["lat"], 7)] for p in e.get("geometry", [])]
            if t.get("amenity") == "parking":
                if len(line) > 3 and line[0] == line[-1] and t.get("parking", "surface") in ("surface", "street_side", "lane", "layby", "yes") and area_of(line[:-1]) > 40:
                    lots.append({"ring": line[:-1]})
            elif t.get("service") == "parking_aisle":
                aisles.append(line)
            elif t.get("power") in ("line", "minor_line"):
                ways.update(courses(e))
            else:
                others.append(e)
            continue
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
            yards = [y for y in ([[round(x, 7), round(y, 7)] for x, y in (line[:-1] if line and line[0] == line[-1] else line)] for line in rings(e, "inner")) if len(y) >= 3 and area_of(y) >= 40 and all(inside(*p, ring) for p in y)]
            out.append({**({"yards": yards} if yards else {}), "id": f"{e['type'][0]}{e['id']}" + (f"-{i}" if i else ""), "ring": ring, "kind": KIND.get(t.get("building"), ""), "h": number(t.get("height")) or None, "floors": number(t.get("building:levels")) or None, "from": number(t.get("min_height")) or 0,
                        **({"name": t["name"][:60]} if t.get("name") else {}), **({"made": t["building:material"][:20]} if t.get("building:material") else {}), **({"roof": t["roof:shape"][:20]} if t.get("roof:shape") else {}), **({"old": True} if aged(t) else {})})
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
        opened(b)
    for lot in lots:
        if here := [line for line in aisles if any(inside(*p, lot["ring"]) for p in line)]:
            lot["aisles"] = here
    return {"homes": out, "lots": lots, "things": [x for e in others if (x := thing(e, ways)) and south <= x["at"][1] < north and west <= x["at"][0] < east]}


def opened(b):
    """Its courtyards: a building in pieces that stand around them."""
    yards = b.pop("yards", [])
    if yards and "parts" not in b and len(all_of := wings(b["ring"], yards)) > 1:
        b["parts"], b["open"] = [{"ring": p, "from": 0, "to": None} for p in all_of], round(sum(map(area_of, yards)))  # to: as high as the whole house
    return b


def from_fema(south, west, north, east, patience=25):
    ask = {"where": "1=1", "geometry": f"{west:.2f},{south:.2f},{east:.2f},{north:.2f}", "geometryType": "esriGeometryEnvelope", "inSR": 4326, "outFields": "BUILD_ID,HEIGHT,OCC_CLS,PRIM_OCC", "returnGeometry": "true", "outSR": 4326, "f": "geojson"}
    out, said = [], json.loads(get(FEMA + "?" + urllib.parse.urlencode(ask), 60_000_000, None, patience)[1])
    if not isinstance(said.get("features"), list) or said.get("exceededTransferLimit") or (said.get("properties") or {}).get("exceededTransferLimit"):  # it says that something is wrong with a perfectly good 200, and that must not become "nothing stands there"
        raise ValueError("The government's list does not answer")
    for f in said["features"]:
        p, g = f["properties"], f.get("geometry") or {}
        cls, use = str(p.get("OCC_CLS") or ""), str(p.get("PRIM_OCC") or "")
        kind = {"Education": "school", "Industrial": "works", "Government": "office", "Agriculture": "shed", "Utility and Misc": "works", "Assembly": "church" if "Relig" in use else "office",
                "Residential": "house" if "Single" in use or "Manufactured" in use else "flats", "Commercial": "parking" if "Parking" in use else "shop" if "Retail" in use else "office"}.get(cls, "")
        for i, poly in enumerate([g.get("coordinates", [])] if g.get("type") == "Polygon" else g.get("coordinates", [])):
            ring = [[round(x, 7), round(y, 7)] for x, y in (poly[0][:-1] if poly else [])]
            if len(ring) >= 3 and area_of(ring) >= 12:
                yards = [y for y in ([[round(x, 7), round(y, 7)] for x, y in hole[:-1]] for hole in poly[1:]) if len(y) >= 3 and area_of(y) >= 40 and all(inside(*q, ring) for q in y)]
                out.append({**({"yards": yards} if yards else {}), "id": f"f{p['BUILD_ID']}" + (f"-{i}" if i else ""), "ring": ring, "kind": kind, "h": number(p.get("HEIGHT")) or None, "floors": None, "from": 0})
    return out


OVERPASS, GOVERNMENT, ASKED = ThreadPoolExecutor(4), ThreadPoolExecutor(6), {}  # who waits for the two lists, and the squares OpenStreetMap is still thinking about
LIST_VERSION = 3  # goes up when more is found in the public lists: then every square is asked for again when somebody comes by
WAIT = {}  # squares that did not answer a moment ago
QUICK = 3  # seconds: so much longer than the government's list may OpenStreetMap's take where nobody has been yet
STAR = {"f7263582": {"id": "w1298617146", "kind": "office", "floors": 44, "h": 181, "name": "Erastus Corning Tower"}}  # the tower in front of the first flight: as long as OpenStreetMap does not answer there is only the government's list, and that has its outline, but not what it is


def turn(*what):
    """The lock for one thing: several may ask for the same one, and only the first has to fetch it."""
    with LATCH:
        return LOCKS.setdefault(what, threading.Lock())


def listed(row, col):
    """What is known of a square, and whether that is all of it."""
    known = load(f"buildings/{row}_{col}.json", None)
    return (known["homes"], known.get("version") == LIST_VERSION) if isinstance(known, dict) else (known, False)


def over_there(boxes, row, col):
    """What is drawn in OpenStreetMap in these boxes, outside of a square: from the lists next to it as far as they are here already, or else it is asked for."""
    out, ask = {}, []
    for south, west, north, east in boxes:
        lists = [listed(r, c)[0] for r in range(math.floor(south * 100), math.floor(north * 100) + 1) for c in range(math.floor(west * 100), math.floor(east * 100) + 1) if (r, c) != (row, col)]
        if None in lists:
            ask.append(f"({south},{west},{north},{east})")
        for b in (b for known in lists for b in known or [] if b["id"][0] != "f"):
            if min(p[0] for p in b["ring"]) < east and max(p[0] for p in b["ring"]) > west and min(p[1] for p in b["ring"]) < north and max(p[1] for p in b["ring"]) > south:
                out[b["id"]] = {k: b[k] for k in ("id", "ring", "h", "floors") if k in b}
    if ask:
        what = "".join(f'way["building"]{box};relation["building"]{box};' for box in ask[:60])
        for e in overpass.ask(get, f"[out:json][timeout:20];({what});out body geom;", 25):
            t = e.get("tags", {})
            for i, ring in enumerate(rings(e)):
                ring = [[round(x, 7), round(y, 7)] for x, y in (ring[:-1] if len(ring) > 1 and ring[0] == ring[-1] else ring)]
                if len(ring) >= 3 and t.get("building") not in ("no", "roof", "ruins", "construction", "collapsed", "bridge"):
                    key = f"{e['type'][0]}{e['id']}" + (f"-{i}" if i else "")
                    out[key] = {"id": key, "ring": ring, "h": number(t.get("height")) or None, "floors": number(t.get("building:levels")) or None}
    return list(out.values())


def fetched(row, col, known, patience):
    """Asks both lists for a square, and keeps the answer when it is all of it. Returns the buildings, or the ones that are known when something is missing."""
    name, box, found, lost = f"buildings/{row}_{col}.json", (row / 100, col / 100, (row + 1) / 100, (col + 1) / 100), [], []
    jobs = [ASKED.pop((row, col), None) or OVERPASS.submit(from_osm, *box, patience), GOVERNMENT.submit(from_fema, *box, patience)]
    if known is None:  # somebody is there right now. The government's list takes a second or two and is good enough to begin with, OpenStreetMap's may take minutes: that one comes later, see renew()
        wait(jobs[1:], patience)
        if not wait(jobs[:1], QUICK).done:
            ASKED[row, col] = jobs[0]
    for job in jobs:
        try:
            if known is None and not job.done():
                raise OSError("They are still looking")
            found.append(job.result())
        except (OSError, ValueError, KeyError) as e:
            found.append([])
            lost.append(e)
    if lost and known is not None and not (found[1] and any(b["id"][0] != "f" for b in known)):  # better the old one than half a new one
        return known
    if len(lost) == 2:
        raise Refused(502, "The lists of buildings do not answer")
    about, fema, there = found[0] or {"homes": []}, found[1], []
    if lost and known is not None:  # OpenStreetMap does not answer, but the old list has what was drawn there
        was = load(name, None)
        about = {**(was if isinstance(was, dict) else {}), "homes": [b for b in known if b["id"][0] != "f"]}
    if about["homes"] and fema:
        try:
            there = over_there(across(fema, *box), row, col)
        except (OSError, ValueError, KeyError) as e:
            lost.append(e)
            fema = [f for f in fema if not across([f], *box)]
    homes = [opened(b) for b in merge(about["homes"], fema, there)]
    for b in homes:
        kind, h = b.pop("use", ("", None))
        b["kind"], b["h"] = b["kind"] or kind, b["h"] or (h if not b.get("floors") else None)
    if lost and known is None and not homes:
        return homes
    for b in homes if lost else []:
        b.update(STAR.get(b["id"], {}))
    with KEEPING:  # half of it is kept, too: the picture and what breaks in it have to be about the same houses, and only what is kept gets its heights
        (DATA / "buildings").mkdir(parents=True, exist_ok=True)
        save(name, {**about, "version": 0 if lost else LIST_VERSION, "homes": homes})  # 0: better than it was, but not all of it
        old, scans = {b["id"] for b in known or []}, load(f"buildings/{row}_{col}.scan.json", None)
        if known is not None and scans and any(b["id"] not in old and area_of(b["ring"]) > 60 for b in homes):  # their roofs were taken for trees: the laser scan has to be read again
            save(f"buildings/{row}_{col}.scan.json", {**scans, "version": 0})
    return homes


LATER, KEEPING = {}, threading.Lock()  # squares with an old list that are asked for again, and nobody else writes meanwhile
_renewing = None


def renew():
    """One square after the other, the last one first: that is where somebody is right now."""
    while LATER:
        row, col = next(reversed(LATER))
        known, whole = listed(row, col)
        try:
            if not whole:
                fetched(row, col, known, 45)
                if not listed(row, col)[1]:
                    WAIT[row, col] = time.time() + 600
        except Exception as e:  # whatever it is, the old list is still there
            print("a list that was to be renewed", type(e).__name__, file=sys.stderr)
            WAIT[row, col] = time.time() + 600
        LATER.pop((row, col), None)


def square(row, col, patience=4):
    """All buildings of one square, from both lists: an outline from OpenStreetMap where there is one, with what FEMA knows about it. An old list is good enough to begin with: the new one is
    fetched in the background."""
    global _renewing
    known, whole = listed(row, col)
    if whole:
        return known
    if known is not None:
        with KEEPING:
            if (row, col) not in LATER and time.time() >= WAIT.get((row, col), 0):
                LATER[row, col] = True
                if not (_renewing and _renewing.is_alive()):
                    _renewing = threading.Thread(target=renew, daemon=True)
                    _renewing.start()
        return known
    when, said = HALF.get((row, col), (0, None))
    return json.loads(said) if said and time.time() - when < 90 else soon(("list", row, col), lambda: first(row, col), patience)


def first(row, col):
    """A square nobody has been to. Whoever waits for it only does so for a moment, see soon()."""
    homes = fetched(row, col, None, 25)
    if homes and listed(row, col)[0] is None:
        HALF[row, col] = time.time(), json.dumps(homes)
    return homes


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
        try:
            known = load("scans.json", None)
        except ValueError:  # somebody switched the computer off while it was written: it is only a copy
            known = None
        if not known:
            known = []
            for f in json.loads(get(SCAN_LIST, 60_000_000, None, 40)[1])["features"]:
                g = f["geometry"]
                known.append([f["properties"]["name"], [[[round(x, 3), round(y, 3)] for x, y, *_ in poly[0]] for poly in (g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]) if len(poly[0]) > 3]])
            save("scans.json", known, None)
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
    """The square from above with a little of what is around it, as JPEGs in the measure of web maps, a pixel for every 30 cm in New York and 60 elsewhere. It is kept: the yards get their colors from it (yard.js), and the map without Google is made of it."""
    if not (17 * 100 <= row < 72 * 100 and -180 * 100 <= col < -64 * 100):
        raise Refused(404, "There are only aerial photos of the United States")
    kept = DATA / f"buildings/{row}_{col}.jpg"  # up to 3.20 it was one
    if not kept.exists():
        kept = kept.with_suffix(".photo")
    if not kept.exists():
        with turn("photo", row, col):
            if not kept.exists():
                if time.time() < LOST.get((row, col), 0):
                    raise Refused(502, "That photo did not come a moment ago")
                try:
                    with TAKING:
                        picture = from_above(row, col)
                except Refused:
                    LOST[row, col] = time.time() + 50
                    raise
                tmp = kept.with_suffix(".tmp")
                tmp.parent.mkdir(parents=True, exist_ok=True)
                tmp.write_bytes(picture)
                tmp.replace(kept)
    return kept.read_bytes()


def from_above(row, col):
    """In four parts at the same time: for all of it in one piece the State of New York takes 19 seconds, like this five. Gives b"4JPG", how long each part is, and the parts from the northwest to the southeast. fromabove.js puts them together."""
    lat, lon, room, lost = row / 100, col / 100, 0.0004, None
    (x0, y0), (x1, y1) = mercator(lon - room, lat - room), mercator(lon + 0.01 + room, lat + 0.01 + room)
    x, y, ours = (x0 + x1) / 2, (y0 + y1) / 2, 40.4 < lat < 45.1 and -79.8 < lon < -71.8
    for url, wide, patience in ([(NYS, 2700, 45)] if ours else []) + sorted(((u, 1800, 90) for u in NAIP), key=lambda s: TIRED.get(s[0], 0)):  # the ones for the whole country may take a minute, and who did not answer last time is asked last
        size = f"{wide // 2},{round(wide * (y1 - y0) / (x1 - x0) / 2)}"

        def part(box):
            ask = {"bbox": ",".join(f"{v:.2f}" for v in box), "bboxSR": 3857, "imageSR": 3857, "size": size, "format": "jpg", "f": "image"}
            picture = get(url + "?" + urllib.parse.urlencode(ask), 20_000_000, None, patience)[1]
            if picture[:2] != b"\xff\xd8":
                raise OSError("That is no picture")
            return picture
        try:
            four = list(FOUR.map(part, ((x0, y, x, y1), (x, y, x1, y1), (x0, y0, x, y), (x, y0, x1, y))))
            if sum(map(len, four)) > 60_000:  # over the border it is all white
                return b"4JPG" + struct.pack("<4I", *map(len, four)) + b"".join(four)
        except OSError as e:
            lost, TIRED[url] = e, time.time()
    raise Refused(502 if lost else 404, "No aerial photo of that square")


SCAN_VERSION = 4  # goes up when scan-worker.js finds out more: then every square is read again


def put_scan(d):
    """What the page found out about the houses of a square, on a grid for each: how high the roof is over the ground (h), what color it has (p), and how high the bare ground is around it (g)."""
    row, col = int(d["row"]), int(d["col"])
    known_square(row, col)
    ids, out = {b["id"] for b in listed(row, col)[0] or []}, {"version": SCAN_VERSION}
    spot = lambda p: isinstance(p, list) and len(p) == 2 and NUM(p[0], col / 100 - .002, col / 100 + .012) and NUM(p[1], row / 100 - .002, row / 100 + .012)
    if isinstance(rings := d.get("rings"), dict) and len(rings) < 9000:  # where they really stand
        out["rings"] = {id: r for id, r in rings.items() if (id in ids or re.fullmatch(r"f\d{1,12}-\d{1,2}|l-?\d{1,8}_-?\d{1,8}", id)) and isinstance(r, list) and (3 < len(r) < 500 or (not r and id in ids)) and all(map(spot, r))}
        ids |= out["rings"].keys()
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
    return {"ok": True, "homes": sum(1 for k, v in out.items() if isinstance(v, dict) and k != "rings")}


def moved(homes, rings):
    """The outlines as the laser scan has them (footprint.js). FEMA's often lie beside the house, on its shadow; some are two houses in one, some are nothing but a shadow (an empty outline), and some houses are on no list."""
    if not rings:
        return homes
    known = {b["id"]: b for b in homes}
    out = [{**{k: v for k, v in b.items() if k not in ("parts", "open", "yards")}, "ring": rings[b["id"]], "moved": True} if b["id"] in rings else b for b in homes if rings.get(b["id"]) != []]
    for id, ring in rings.items():
        like = known.get(id.split("-")[0]) if id[0] == "f" else {"kind": ""}
        if id not in known and like and ring:  # and not when that one is on a better list by now
            out.append({"id": id, "ring": ring, "kind": like["kind"], "h": None, "floors": None, "from": 0, "moved": True})
    return out


def trees(text, row, col, lat, lon, dy, dx):
    """The trees within dy and dx (degrees) of a spot, from what scan-worker.js wrote down for a square: [lon, lat, how high, how wide, where the crown begins, which kind]."""
    out = []
    for u, v, h, r, base, kind in struct.iter_unpack(">HHBBBB", base64.b64decode(text)):
        x, y = col / 100 + (u + .5) / 6_553_600, row / 100 + .01 - (v + .5) / 6_553_600
        if abs(x - lon) < dx and abs(y - lat) < dy:
            out.append([round(x, 7), round(y, 7), h / 4, r / 10, base / 5, kind])
    return out


def crosses(ring, lon, lat, dx, dy):
    """Does an outline reach into a box around a spot? Also when all of its corners are outside: a long wall may go right through."""
    for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
        t0, t1 = 0., 1.
        for a, b, mid, far in ((ax, bx, lon, dx), (ay, by, lat, dy)):
            if a == b:
                if abs(a - mid) > far:
                    break
                continue
            u, v = sorted(((mid - far - a) / (b - a), (mid + far - a) / (b - a)))
            t0, t1 = max(t0, u), min(t1, v)
        else:
            if t0 <= t1:
                return True
    return inside(lon, lat, ring)


def buildings(lat, lon, reach=180):
    """What stands within reach (meters) of a spot, from the squares around it. new: squares whose laser scan nobody has read yet."""
    if not (-85 <= lat <= 85 and -180 <= lon <= 180):
        raise Refused(400, "Those coordinates are not on Earth")
    return among(lat, lon, reach / 110_950, reach / 111_320 / math.cos(math.radians(lat)))


def among(lat, lon, dy, dx, wait=fuel.SOON, patience=4):
    """The same within so many degrees to the north and south, and to the east and west. wait: so many seconds for the list of the gas stations."""
    out, new, wood, lots, things, missing, late = {}, [], [], {}, {}, [], False
    near = lambda x, y: abs(x - lon) < dx and abs(y - lat) < dy
    squares = [(row, col) for row in range(math.floor((lat - dy) * 100), math.floor((lat + dy) * 100) + 1) for col in range(math.floor((lon - dx) * 100), math.floor((lon + dx) * 100) + 1)]
    for row, col in squares:
        name = f"buildings/{row}_{col}.json"
        about = load(name, None)
        try:
            homes = square(row, col, patience)
        except Refused as no:  # nobody knows yet who stands there. The houses next to it do not wait for that, and whoever asked hears that there is something missing
            missing.append([row, col])
            if len(missing) == len(squares) and no.status != 503:
                raise
        else:
            about, scans = about or load(name, None), load(f"buildings/{row}_{col}.scan.json", None)
            whole = isinstance(about, dict) and about.get("version") == LIST_VERSION
            late = late or (not whole and time.time() >= WAIT.get((row, col), 0))  # it is asked for again right now, or that has just been done
            if isinstance(about, dict):
                lots.update((str(x["ring"][0]), x) for x in about.get("lots", []) if crosses(x["ring"], lon, lat, dx, dy))
                things.update((str(x["at"]), x) for x in about.get("things", []) if near(*x["at"]))
            if (scans or {}).get("version") != SCAN_VERSION:
                new.append([row, col])
            homes = moved(homes, (scans or {}).get("rings"))
            if (scans or {}).get("trees"):
                wood += trees(scans["trees"], row, col, lat, lon, dy, dx)
            for b in homes:
                if scans and b["id"] in scans:
                    b["scan"] = scans[b["id"]]
                if crosses(b["ring"], lon, lat, dx, dy):
                    if (was := out.get(b["id"])) and "parts" in was:  # it stands in two squares, and each knows some of its parts
                        b = {**b, "parts": was["parts"] + [p for p in b.get("parts", []) if p not in was["parts"]], "h": max(was["h"] or 0, b["h"] or 0) or None}
                    if was and "moved" in was and "moved" not in b:  # the square next door knows better where it stands
                        continue
                    if was and "scan" in was and "scan" not in b:
                        b = {**b, "scan": was["scan"]}
                    out[b["id"]] = b
    known = [({"l": 2, "f": 1}.get(b["id"][0], 0), area_of(b["ring"]), b) for b in out.values()]  # who knows best: people (0), then the list of the government, then what only the laser saw
    for rank, size, b in known:  # nobody had compared what stands on the border of two squares
        x, y = (sum(p[k] for p in b["ring"]) / len(b["ring"]) for k in (0, 1))
        if rank and any(r < rank and s > 0.3 * size and inside(x, y, o["ring"]) for r, s, o in known):
            del out[b["id"]]
    spots, more = fuel.around(lat, lon, dy, dx, get, load, save, wait)
    for id, name in fuel.mark(out.values(), spots).items() if spots else ():  # the roof over the pumps is no house
        out[id] = {**out[id], "kind": "canopy", "fuel": name}
    return {"buildings": list(out.values()), "trees": wood, "lots": list(lots.values()), "things": list(things.values()), "later": late or more or bool(missing), **({"missing": missing} if missing else {}), "new": sorted(new, key=lambda s: abs(s[0] + 0.5 - lat * 100) + abs(s[1] + 0.5 - lon * 100))}


_skylines = {}


def homes_in(row, col):
    """The buildings of a square as they were read, if somebody has been there."""
    known = load(f"buildings/{row}_{col}.json", {})
    return known.get("homes", []) if isinstance(known, dict) else []  # the oldest of these files are plain lists: they are read again when somebody gets there


def along(row, col):
    """What stands along the streets of a square. See curb.py."""
    ways = lambda: roads.square(row // 2, col // 2, get, load, save)["ways"]  # those squares are twice as wide
    ground = lambda: roads.ground(row // 2, col // 2, get, DATA / "roads" / "ground")
    return curb.square(row, col, get, load, save, ways, ground, homes_in(row, col), time.localtime().tm_wday == 3)


def skyline(row, col):
    """What one sees of a square from far away: its large and its high buildings, as far as somebody has been there already. Only outlines and heights, so it is quick."""
    file, scans = DATA / f"buildings/{row}_{col}.json", DATA / f"buildings/{row}_{col}.scan.json"
    if not file.exists():
        return []
    age = (file.stat().st_mtime, scans.stat().st_mtime if scans.exists() else 0)
    if _skylines.get((row, col), (None,))[0] != age:
        seen, out = load(f"buildings/{row}_{col}.scan.json", None) or {}, []
        for b in moved(homes_in(row, col), seen.get("rings")):
            s, h = seen.get(b["id"]), b.get("h")
            if s and s.get("h"):
                known = sorted(v for v in base64.b64decode(s["h"]) if v < 255)
                if known:
                    h = max(known[int(0.85 * len(known))] * s["u"], 2.4) if not (b.get("floors") or 0) > 5 else h
            if (h or 0) > 9 or area_of(b["ring"]) > 700:
                out.append({**{k: b[k] for k in ("id", "ring", "kind", "made", "floors", "from", "parts") if b.get(k)}, "h": h})
        _skylines[row, col] = (age, out)
    return _skylines[row, col][1]


def page_file(path):
    """The file of the page behind a path, if there is one and it is meant to be seen. A surface that tools/skins.py did not make yet is the small one the program comes with."""
    if re.search(r"[\\:\x00-\x1f]|//", path):  # \\server\share is another computer: Windows would knock there with your name before anybody could say no
        return None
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
    timeout = 120  # seconds: whoever says nothing for that long is not there anymore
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
        if self.headers.get("Sec-Fetch-Site") in ("cross-site", "same-site") and (self.headers.get("Sec-Fetch-Mode"), self.headers.get("Sec-Fetch-Dest")) != ("navigate", "document"):  # a link to us is fine, our pictures in somebody else's page are not
            return False
        return self.headers.get("X-Drone-Sim") == "1" or (self.command in ("GET", "HEAD") and not self.where().startswith("/api/"))

    def where(self):
        """The path that is asked for, in plain letters. There is only this one way to read it, or /%61pi/ gets past the guard."""
        return urllib.parse.unquote(urllib.parse.urlparse(self.path).path)

    def answer(self):
        """Whatever goes wrong, the page gets to know it: it waits as long as nobody says anything."""
        try:
            self.send(*self.reply())
        except (ConnectionError, TimeoutError):  # the page itself is gone
            self.close_connection = True

    def reply(self):
        """What to send: status, body, and what else send() takes."""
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
            return 200, *self.route(body)
        except Refused as e:
            self.close_connection = self.close_connection or size > 0
            return e.status, {"error": str(e)} | ({"need": e.need} if e.need else {})
        except sky.Enough as e:
            return 429, {"error": str(e), "again": round(e.wait)}
        except TimeoutError:
            return 504, {"error": "The search did not answer. Try again."}
        except (OSError, http.client.HTTPException) as e:  # somebody out there hung up in the middle of it, or is not there at all
            return 502, {"error": "Too many are asking that service right now, the next try comes soon." if getattr(e, "code", 0) == 429 else f"The service is not reachable: {getattr(e, 'reason', None) or e or type(e).__name__}"}
        except (ValueError, KeyError, TypeError, AttributeError) as e:
            return 400, {"error": f"Not understood: {e}"}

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
                show(vr=True, plain=json.loads(body or b"{}").get("open") is True)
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
            case "GET", "/api/storms":
                return storms.picture(int(ask["row"]), int(ask["col"]), get), "image/png", "max-age=60"
            case "GET", "/api/planes":
                return (sky.planes(float(ask["lat"]), float(ask["lon"]), get, ask.get("from"), own=line("planes.url"), key=line("adsb.key")),)
            case "GET", "/api/chart":
                return sky.chart(ask["kind"], int(ask["z"]), int(ask["x"]), int(ask["y"]), get, DATA / "sky" / "charts"), "image/jpeg", "max-age=86400"
            case "GET", "/api/roads":
                row, col = int(ask["row"]), int(ask["col"])
                return (soon(("roads", row, col), lambda: roads.square(row, col, get, load, save)),)
            case "GET", "/api/curb":
                row, col = int(ask["row"]), int(ask["col"])
                return (soon(("curb", row, col), lambda: along(row, col)),)
            case "GET", "/api/towers":
                return (towers.square(int(ask["row"]), int(ask["col"]), get, DATA / "towers"),)
            case "GET", "/api/spans":
                row, col = int(ask["row"]), int(ask["col"])
                return ([w for w in soon(("roads", row, col), lambda: roads.square(row, col, get, load, save))["ways"] if w.get("bridge") and not w.get("tunnel")],)
            case "GET", "/api/ground":
                return roads.ground(int(ask["row"]), int(ask["col"]), get, DATA / "roads" / "ground"), "application/octet-stream"
            case "GET", "/api/buildings":
                return (buildings(float(ask["lat"]), float(ask["lon"])),)
            case "GET", "/api/square":
                known_square(int(ask["row"]), int(ask["col"]))
                return ({"buildings": square(int(ask["row"]), int(ask["col"]))},)
            case "GET", "/api/scan":
                return scan(int(ask["row"]), int(ask["col"])), "application/octet-stream"
            case "GET", "/api/about":
                return (about(),)
            case "GET", "/api/open/homes":
                row, col = int(ask["row"]), int(ask["col"])
                return (among(row / 100 + 0.005, col / 100 + 0.005, 0.00499, 0.00499, wait=5, patience=12),)  # this map is drawn once, so better a moment later
            case "GET", "/api/open/skyline":
                return ([b for s in ask["squares"].split(",")[:80] for b in skyline(*map(int, s.split("_")))],)
            case "GET", "/api/open/ahead":
                lat, lon = float(ask["lat"]), float(ask["lon"])
                if not (-85 < lat < 85 and -180 <= lon < 180):
                    raise ValueError("That is not on Earth")
                near = sorted(((row, col) for row in range(int(lat * 100 // 1) - 2, int(lat * 100 // 1) + 3) for col in range(int(lon * 100 // 1) - 2, int(lon * 100 // 1) + 3)), key=lambda q: math.hypot(q[0] + .5 - lat * 100, q[1] + .5 - lon * 100))
                return ({"squares": openmap.ahead(lat, lon, get, DATA / "open", [(square, *q) for q in near] + [(aerial, *q) for q in near[:9]])},)
            case "GET", "/api/open/sea":
                return (openmap.sea(float(ask["lat"]), float(ask["lon"])),)
            case "GET", ("/api/open/photos" | "/api/open/high"):
                return *openmap.square(path.rsplit("/", 1)[1], int(ask["z"]), int(ask["x"]), int(ask["y"]), get, DATA / "open"), "max-age=864000"
            case "GET", "/api/aerial":
                return aerial(int(ask["row"]), int(ask["col"])), "application/octet-stream"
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


ALONE = "MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost, EXCLUDE tile.googleapis.com"  # whom the window without the sandbox can find


def show(vr=False, plain=False):
    """Chrome, or else Edge, in a window of its own. The DJI controller needs Chrome or Edge, other browsers cannot read it.
    plain: over the map without Google. vr: for headsets on Virtual Desktop. Its driver does not work inside of the sandbox where Chrome keeps such drivers, so this window has none. It has a profile of its own, without passwords and without other pages, and the
    rules of our page (CSP) let it talk to nobody but this server and Google's tiles. It finds no other computer either: every other name leads nowhere, whatever somebody clicks on or types in."""
    url, more = f"http://127.0.0.1:{PORT}/{('?vr&open' if plain else '?vr') if vr else ''}", ["--no-sandbox", f"--user-data-dir={DATA / 'chrome-vr'}", f"--host-resolver-rules={ALONE}", "--no-first-run", "--no-default-browser-check", "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding"] if vr else []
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
    forget_photos()
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Page)
    if "--open" in sys.argv or "--vr" in sys.argv:
        threading.Timer(0.2, show, ["--vr" in sys.argv]).start()
    server.serve_forever()
