"""What the map without Google is made of, apart from the lists of buildings: aerial photos and heights in the squares of all web maps, and how far sea level is from the ellipsoid of the GPS.
Everything is kept in the data folder, so a place is only asked for once. All of it is free to use: the photos and most of the heights are from the U.S. Geological Survey, the
squares with the heights are kept by Amazon's open data program (https://registry.opendata.aws/terrain-tiles/)."""
import json, math, threading
from concurrent.futures import ThreadPoolExecutor

PHOTO = "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export?bbox={w:.3f},{s:.3f},{e:.3f},{n:.3f}&bboxSR=3857&imageSR=3857&size={px},{px}&format=jpg&f=image"
HIGH = "https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png"
GEOID = "https://geodesy.noaa.gov/api/geoid/ght?lat={lat}&lon={lon}"
KINDS = {"photos": (PHOTO, 16, ".jpg", "image/jpeg", b"\xff\xd8"), "high": (HIGH, 15, ".png", "image/png", b"\x89PNG")}  # where from, how fine there is, and how such a file begins
BLOCK, HALF = 4, 20037508.342789244  # photos come in blocks, so many squares wide and high: the service gives 16 in one picture as fast as four alone, and only some 15 single ones a second. HALF: half the width of the map, in its meters
BLANK = 30_000  # bytes: a block that small is white all over, there is no photo
ASKING = {"photos": threading.BoundedSemaphore(8), "high": threading.BoundedSemaphore(12), "sea": threading.BoundedSemaphore(6)}  # so many at once: these are public services
KEEPING, SEA = threading.Lock(), threading.Lock()
_coming = {}  # a lock for each one that is being fetched: whoever wants the same waits for it
_corners, CORNERS = {}, ThreadPoolExecutor(6, "sea")
POOL, SLOW, _trip = ThreadPoolExecutor(16, "ahead"), ThreadPoolExecutor(4, "slow"), [0]  # which trip it is: what belongs to the one before is not needed anymore
PATIENCE = {"photos": (9, 25), "high": (3, 20), "sea": (3, 20)}  # seconds
REACH = {"high": 2.6, "photos": 4.6}  # so many squares around a spot are needed on every level


def address(kind, z, x, y):
    if kind == "high":
        return HIGH.format(z=z, x=x, y=y)
    wide = 2 * HALF / 2 ** z * BLOCK
    return PHOTO.format(w=x * wide - HALF, e=(x + 1) * wide - HALF, n=HALF - y * wide, s=HALF - (y + 1) * wide, px=256 * BLOCK)


def asked(kind, url, get):
    """One now and then hangs for a quarter of a minute, and the same question once more is answered right away."""
    for patience in PATIENCE[kind]:
        try:
            with ASKING[kind]:
                return get(url, 6_000_000, None, patience)[1]
        except TimeoutError as err:
            lost = err
        except OSError as err:
            if not isinstance(getattr(err, "reason", None), TimeoutError):  # that is how urllib wraps it
                raise
            lost = err
    raise lost


def square(kind, z, x, y, get, folder):
    """One square as the file it comes in, and what kind of file that is. Of the photos it is a whole block: x and y count those."""
    if kind not in KINDS:
        raise ValueError("No such thing")
    _, finest, end, mime, begins = KINDS[kind]
    n = 2 ** z // (BLOCK if kind == "photos" else 1)
    if not (3 <= z <= finest and 0 <= x < n and 0 <= y < n):
        raise ValueError("There is no such square")
    kept = folder / kind / str(z) / f"{x}_{y}{end}"
    if not kept.exists():
        with KEEPING:
            one = _coming.setdefault(kept, threading.Lock())
        try:
            with one:
                if not kept.exists():
                    data = asked(kind, address(kind, z, x, y), get)
                    if not data.startswith(begins):
                        raise ValueError("That is no picture")
                    kept.parent.mkdir(parents=True, exist_ok=True)
                    tmp = kept.with_suffix(f".{threading.get_ident()}.tmp")
                    tmp.write_bytes(data)
                    tmp.replace(kept)
        finally:
            _coming.pop(kept, None)
    data = kept.read_bytes()
    if kind == "photos" and len(data) < BLANK:
        raise ValueError("There is no photo of that")
    return data, mime


def around(lat, lon, z, reach):
    """The squares of a level around a spot, the closest first."""
    n = 2 ** z
    x, y = (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    far = lambda q: max(abs(q[0] + .5 - x), abs(q[1] + .5 - y))
    return [(i % n, j) for i, j in sorted(((i, j) for i in range(int(x - reach) - 1, int(x + reach) + 2) for j in range(int(y - reach) - 1, int(y + reach) + 2) if 0 <= j < n), key=far) if far((i, j)) < reach]


def ahead(lat, lon, get, folder, more=()):
    """Somebody goes there: what that place is made of is fetched right away, the coarse things first and many at once. The page finds out level by level what it needs, and a browser asks for no more than six things at a time.
    more: other things that take longer, (function, what it wants) for each. Gives how many squares there are."""
    _trip[0] += 1
    trip = _trip[0]

    def one(what, *which):
        if _trip[0] == trip:
            what(*which)  # if it fails nobody hears of it: the page asks for it once more, and gets to hear why

    todo = [("high", z, x, y) for z in range(10, 16) for x, y in around(lat, lon, z, REACH["high"])] + [("photos", z, x, y) for z in range(11, 17) for x, y in dict.fromkeys((i // BLOCK, j // BLOCK) for i, j in around(lat, lon, z, REACH["photos"]))]
    todo.sort(key=lambda q: q[1])
    todo = [q for q in todo if not (folder / q[0] / str(q[1]) / f"{q[2]}_{q[3]}{KINDS[q[0]][2]}").exists()]
    for q in todo:
        POOL.submit(one, square, *q, get, folder)
    for q in more:
        SLOW.submit(one, *q)
    return len(todo)


def geoid(lat, lon):
    """Where NOAA says how high sea level is. Its newest model leaves out Alaska and Hawaii, there the one before counts."""
    return GEOID.format(lat=lat, lon=lon) + ("&model=13" if lat > 50 or lon < -130 else "")


def sea(lat, lon, get, load, save):
    """How high sea level is over the ellipsoid, in meters, at the four corners of the degree a spot is in: [[south, west], heights in the order south west, south east, north west, north east]."""
    row, col = int(lat // 1), int(lon // 1)
    if not (-90 <= row < 90 and -180 <= col < 180):
        raise ValueError("That is not on Earth")
    with SEA:
        known = load("open/sea.json", {})
        jobs = {}
        for a, b in ((row, col), (row, col + 1), (row + 1, col), (row + 1, col + 1)):
            name = f"{a}_{b}"
            if name not in known and name not in _corners:  # somebody else may have asked for it
                _corners[name] = CORNERS.submit(lambda a, b: round(float(json.loads(asked("sea", geoid(a, b), get))["geoidHeight"]), 3), a, b)
            jobs[name] = _corners.get(name)
    try:
        new = {name: job.result() for name, job in jobs.items() if job and name not in known}
    finally:
        with SEA:
            for name in jobs:
                _corners.pop(name, None)
    if new:
        with SEA:
            known = {**load("open/sea.json", {}), **new}
            save("open/sea.json", known)
    out = [known[name] for name in jobs]
    return {"at": [row, col], "sea": out}
