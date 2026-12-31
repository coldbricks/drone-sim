"""How high the masts, towers, chimneys and wind turbines around a place are, and which lights they carry: the FAA's list of everything that stands in the way of airplanes (Digital Obstacle File, public domain, new every 56 days).

The FAA is only asked for a square of half a degree, so it does not learn where exactly one flies.
"""
import json, math, threading, time

import sky

LAYER = "Digital_Obstacle_File"
KINDS = ("TOWER", "POLE", "MET", "ANTENNA", "STACK", "WINDMILL")
LOW = 49  # feet: what is lower is hardly a tower
KEEP = 28 * 86400
VERSION = 1
LOCK = threading.Lock()


def row_of(a):
    """[number, kind, lat, lon, height over the ground, how high the ground is over the sea, light, paint, how many of them, how far off the place may be], heights in meters, or None when that cannot be a tower."""
    try:
        kind, lat, lon, tall, top = str(a["Type_Code"]).strip().upper(), float(a["Lat_DD"]), float(a["Long_DD"]), float(a["AGL"]), float(a["AMSL"])
    except (KeyError, TypeError, ValueError):
        return None
    kind = "WINDMILL" if kind.startswith("WINDMILL") else kind
    if kind not in KINDS or not (abs(lat) <= 90 and abs(lon) <= 180 and LOW <= tall <= 2200 and tall - 400 <= top <= 22_000):
        return None
    code = lambda key: (str(a.get(key) or "").strip().upper() or "U")[0]
    off = {"1": 6, "2": 15, "3": 30, "4": 76, "5": 152, "6": 305, "7": 926, "8": 1852}.get(code("Horizontal"), 400)  # the FAA's own scale
    many = str(a.get("Quantity") or "1").strip()
    return [str(a.get("OAS_Number") or "").strip()[:12], kind, round(lat, 6), round(lon, 6), round(tall * sky.FOOT, 1), round((top - tall) * sky.FOOT, 1), code("Lighting"), code("Marking"), int(many) if many.isdigit() else 1, off]


def listed(features):
    """Everything there is, each of them once, the highest first."""
    out, seen = [], set()
    for f in sorted((r for r in (row_of(f.get("attributes") or f.get("properties") or {}) for f in features) if r), key=lambda r: -r[4]):
        spot = (round(f[2], 4), round(f[3], 4))
        if spot in seen:
            continue
        seen.add(spot)
        out.append(f)
    return out


def square(row, col, get, folder):
    """Half a degree each way: row = floor(2 lat), col = floor(2 lon). What was asked before comes from the disk, and also when the FAA does not answer."""
    if not (-180 <= row < 180 and -360 <= col < 360):
        raise ValueError("There is no such square")
    file = folder / f"{row}_{col}.json"
    with LOCK:
        old = None
        try:
            old = json.loads(file.read_text(encoding="utf-8"))
            if old.get("version") == VERSION and time.time() - old["at"] < KEEP:
                return {"list": old["list"]}
        except (OSError, ValueError, KeyError):
            pass
        kinds = " OR ".join(f"Type_Code LIKE '{k}%'" for k in KINDS)
        try:
            found = sky._ask(get, LAYER, (col / 2, row / 2, col / 2 + 0.5, row / 2 + 0.5), "OAS_Number,Type_Code,Lat_DD,Long_DD,AGL,AMSL,Lighting,Marking,Quantity,Horizontal", where=f"AGL >= {LOW} AND ({kinds})", shape=False)
        except Exception:
            if old and old.get("version") == VERSION:
                return {"list": old["list"], "old": True}
            raise
        d = {"version": VERSION, "at": time.time(), "list": listed(found)}
        folder.mkdir(parents=True, exist_ok=True)
        part = file.with_suffix(".part")
        part.write_text(json.dumps(d, separators=(",", ":")), encoding="utf-8")
        part.replace(file)
        return {"list": d["list"]}
