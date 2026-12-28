"""Drone Sim: the small server behind the page. Only this computer can reach it (127.0.0.1).

  pythonw server.py --open     start it, or find it running, and open the page in Chrome ("Drone Sim" shortcut does this)
  python  server.py            the same without a window being opened

Google key: read from ..\\siteshot\\key.txt (Dave's own key) every time, never copied and never logged. Google counts one page load
as one billable "root tileset request", good for three hours of flying; the first 1,000 a month are free, then $6 per 1,000
(developers.google.com/maps/billing-and-pricing/pricing, read 2026-12-27). This server counts them and stops at CAP, so it cannot cost money.
"""
import json, os, re, subprocess, sys, threading, time, urllib.parse, urllib.request, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
PORT = int(os.environ.get("DRONE_SIM_PORT", 8107))
DATA = Path(os.environ.get("DRONE_SIM_DATA", HERE / "data"))
KEY = Path(os.environ.get("DRONE_SIM_KEY", HERE.parent / "siteshot" / "key.txt"))
CAP = 900  # of Google's 1,000 free loads a month; the rest is left for siteshot, which uses the same key
AGENT = "drone-sim/1.0 (personal use)"
ROOTS = {"/scope/": HERE.parent / "osm_power" / "out", "/models/": DATA / "models", "/": HERE / "web"}
MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json", ".glb": "model/gltf-binary",
        ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml", ".css": "text/css"}
CSP = ("default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; "
       "img-src 'self' blob: data:; font-src data:; connect-src 'self' blob: data: https://tile.googleapis.com; frame-ancestors 'none'")
LOCK = threading.Lock()
GLB = re.compile(r"[\w .()+-]{1,80}\.glb", re.I)


def load(name, default):
    try:
        return json.loads((DATA / name).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return default


def save(name, value):
    DATA.mkdir(parents=True, exist_ok=True)
    tmp = DATA / (name + ".tmp")
    tmp.write_text(json.dumps(value, indent=1, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, DATA / name)


class Refused(Exception):
    def __init__(self, status, text):
        super().__init__(text)
        self.status = status


# ---------------------------------------------------------------- Google key and the count

def read_key():
    try:
        raw = KEY.read_bytes()
    except FileNotFoundError:
        raise Refused(503, f"No Google key found at {KEY}")
    text = raw.decode("utf-16" if raw[:2] in (b"\xff\xfe", b"\xfe\xff") else "utf-8-sig").strip()
    if not text:
        raise Refused(503, f"The Google key file is empty: {KEY}")
    return text


def session():
    key, month = read_key(), time.strftime("%Y-%m")
    with LOCK:
        use = load("usage.json", {})
        if use.get(month, 0) >= CAP:
            raise Refused(429, f"{CAP} map loads used this month. Stopped here so Google cannot bill you. It starts again on the 1st.")
        use[month] = use.get(month, 0) + 1
        save("usage.json", use)
        return {"key": key, "used": use[month], "cap": CAP}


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
    """The areas it comes with. They are only copied once, after that the list is Dave's."""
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
    """Your own drones, and which one flies. now: None is the Mini it comes with."""
    return load("drones.json", {"now": None, "drones": []})


def put_drones(d):
    out = []
    for x in d.get("drones", [])[:40]:
        if not GLB.fullmatch(str(x.get("file", ""))):
            raise Refused(400, "A drone needs the name of its .glb file")
        one = {"file": x["file"], "size": x["size"] if NUM(x.get("size"), 0.1, 3) else 0.5, "turn": x["turn"] if NUM(x.get("turn"), 0, 359) else 0}
        eye = x.get("eye") or {}
        if all(isinstance(eye.get(k), list) and len(eye[k]) == 3 and all(NUM(v, -100, 100) for v in eye[k]) for k in ("lo", "hi", "at")):
            one["eye"] = {k: eye[k] for k in ("lo", "hi", "at")}  # the box around its camera, and where that turns
        out.append(one)
    now = d.get("now") if any(x["file"] == d.get("now") for x in out) else None
    with LOCK:
        save("drones.json", {"now": now, "drones": out})
    return {"now": now, "drones": out}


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


# ---------------------------------------------------------------- finding a place

def get(url, limit=2_000_000):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": AGENT}), timeout=12) as r:
        return r.geturl(), r.read(limit)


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
        """Other websites open in the same browser must not get the key: right address, and asked by our own page."""
        if self.headers.get("Host") not in (f"127.0.0.1:{PORT}", f"localhost:{PORT}"):
            return False
        return not self.path.startswith("/api/") or self.headers.get("X-Drone-Sim") == "1"

    def answer(self):
        size = int(self.headers.get("Content-Length") or 0)
        try:
            if not self.allowed():
                raise Refused(403, "Not for this page")
            if size > 600_000_000:
                raise Refused(413, "Too big")
            body = self.rfile.read(size) if size else b""
            size = 0
            self.send(200, *self.route(body))
        except Refused as e:
            self.close_connection = self.close_connection or size > 0
            self.send(e.status, {"error": str(e)})
        except (ConnectionError, TimeoutError) as e:
            if isinstance(e, TimeoutError):
                self.send(504, {"error": "The search did not answer. Try again."})
        except urllib.error.URLError as e:
            self.send(502, {"error": f"The search is not reachable: {getattr(e, 'reason', e)}"})
        except (ValueError, KeyError, TypeError, AttributeError) as e:
            self.send(400, {"error": f"Not understood: {e}"})

    do_GET = do_HEAD = do_POST = do_DELETE = answer

    def route(self, body):
        url = urllib.parse.urlparse(self.path)
        path, ask = urllib.parse.unquote(url.path), {k: v[0] for k, v in urllib.parse.parse_qs(url.query).items()}
        match self.command, path:
            case "GET", "/api/ping":
                return ({"app": "drone-sim"},)
            case "POST", "/api/session":
                return (session(),)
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
            case "GET", "/api/find":
                return (find(ask.get("q", ""), [float(x) for x in ask["near"].split(",")] if "near" in ask else None),)
            case ("GET" | "HEAD"), _ if not path.startswith("/api/"):
                for prefix, root in ROOTS.items():
                    if path.startswith(prefix):
                        file = (root / (path[len(prefix):] or "index.html")).resolve()
                        if root.resolve() in file.parents and file.is_file() and file.suffix.lower() in MIME:
                            return file.read_bytes(), MIME[file.suffix.lower()], "no-cache"
                        break
        raise Refused(404, "Not here")


def running():
    try:
        ask = urllib.request.Request(f"http://127.0.0.1:{PORT}/api/ping", headers={"X-Drone-Sim": "1"})
        return json.loads(urllib.request.urlopen(ask, timeout=2).read()).get("app") == "drone-sim"
    except Exception:
        return False


def show():
    """Chrome in a window of its own. The DJI controller needs Chrome or Edge, other browsers cannot read it."""
    import winreg
    url = f"http://127.0.0.1:{PORT}/"
    for hive in (winreg.HKEY_LOCAL_MACHINE, winreg.HKEY_CURRENT_USER):
        try:
            exe = winreg.QueryValue(hive, r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe")
            subprocess.Popen([exe, f"--app={url}", "--start-maximized"])
            return
        except OSError:
            pass
    webbrowser.open(url)


if __name__ == "__main__":
    if running():
        if "--open" in sys.argv:
            show()
        sys.exit()
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Page)
    if "--open" in sys.argv:
        threading.Timer(0.2, show).start()
    server.serve_forever()
