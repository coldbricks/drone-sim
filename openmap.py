"""What the map without Google is made of, apart from the lists of buildings: aerial photos and heights in the squares of all web maps, and how far sea level is from the ellipsoid of the GPS.
Everything is kept in the data folder, so a place is only asked for once. All of it is free to use: the photos and most of the heights are from the U.S. Geological Survey, the
squares with the heights are kept by Amazon's open data program (https://registry.opendata.aws/terrain-tiles/)."""
import json
import threading

PHOTO = "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}"
HIGH = "https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png"
GEOID = "https://geodesy.noaa.gov/api/geoid/ght?lat={lat}&lon={lon}"
KINDS = {"photo": (PHOTO, 16, ".jpg", "image/jpeg", (b"\xff\xd8", b"\x89PNG")), "high": (HIGH, 15, ".png", "image/png", (b"\x89PNG",))}  # where from, how fine there is, and how such a file begins
ASKING = threading.BoundedSemaphore(8)  # so many at once: these are public services
KEEPING, SEA = threading.Lock(), threading.Lock()


def square(kind, z, x, y, get, folder):
    """One square as the file it comes in, and what kind of file that is."""
    if kind not in KINDS:
        raise ValueError("No such thing")
    url, finest, end, mime, begins = KINDS[kind]
    if not (3 <= z <= finest and 0 <= x < 2 ** z and 0 <= y < 2 ** z):
        raise ValueError("There is no such square")
    kept = folder / kind / str(z) / f"{x}_{y}{end}"
    if not kept.exists():
        with ASKING:
            data = get(url.format(z=z, x=x, y=y), 3_000_000, None, 20)[1]
        if not data.startswith(begins):
            raise ValueError("That is no picture")
        with KEEPING:  # several may have asked for the same one
            if not kept.exists():
                kept.parent.mkdir(parents=True, exist_ok=True)
                tmp = kept.with_suffix(".tmp")
                tmp.write_bytes(data)
                tmp.replace(kept)
    data = kept.read_bytes()
    return data, "image/png" if data.startswith(b"\x89PNG") else mime


def sea(lat, lon, get, load, save):
    """How high sea level is over the ellipsoid, in meters, at the four corners of the degree a spot is in: [[south, west], heights in the order south west, south east, north west, north east]."""
    row, col = int(lat // 1), int(lon // 1)
    if not (-90 <= row < 90 and -180 <= col < 180):
        raise ValueError("That is not on Earth")
    with SEA:
        known = load("open/sea.json", {})
        out = []
        for a, b in ((row, col), (row, col + 1), (row + 1, col), (row + 1, col + 1)):
            name = f"{a}_{b}"
            if name not in known:
                known[name] = round(float(json.loads(get(GEOID.format(lat=a, lon=b))[1])["geoidHeight"]), 3)
                save("open/sea.json", known)
            out.append(known[name])
    return {"at": [row, col], "sea": out}
