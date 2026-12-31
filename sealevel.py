"""How far sea level is from the ellipsoid of the GPS: NOAA's GEOID18, and GEOID12B in Alaska and Hawaii, one value every half degree (tools/sea.py). NOAA has a service for that, too, but when several questions come at once
it gives one the answer of another."""
import json
from pathlib import Path

NEAR = 2  # degrees: so far outside of a grid its edge still counts, for the last bit of the view
_grids = []


def _corner(row, col):
    """The value at a corner, counted in half degrees, or None where none is known."""
    best = None
    for g in _grids:
        r, c, high = row - 2 * g["south"], col - 2 * g["west"], g["cm"]
        in_r, in_c = min(max(r, 0), len(high) - 1), min(max(c, 0), len(high[0]) - 1)
        off = max(abs(r - in_r), abs(c - in_c))
        if off <= 2 * NEAR and (best is None or off < best[0]):
            best = off, high[in_r][in_c] / 100
    return best and best[1]


def level(lat, lon):
    """How high sea level is over the ellipsoid at a spot, in meters, or None outside of the United States."""
    if not _grids:
        _grids.extend(json.loads((Path(__file__).parent / "sealevel.json").read_text(encoding="utf8")))
    row, col = int(lat * 2 // 1), int(lon * 2 // 1)
    v, u = lat * 2 - row, lon * 2 - col
    four = [(_corner(row + a, col + b), k) for a, b, k in ((0, 0, (1 - v) * (1 - u)), (0, 1, (1 - v) * u), (1, 0, v * (1 - u)), (1, 1, v * u)) if k > 0]
    return None if any(h is None for h, _ in four) else sum(h * k for h, k in four)
