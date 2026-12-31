"""How high sea level is over the ellipsoid, one value every half degree, for sealevel.py: python tools/sea.py <folder>

The folder holds NOAA's grids (public domain), from https://geodesy.noaa.gov/PC_PROD/: GEOID18/Format_unix/g2018u0.bin and g2018p0.bin (the lower 48, Puerto Rico), GEOID12B/Format_unix/g2012ba0.bin and g2012bh0.bin (Alaska,
Hawaii, which the newer model leaves out). NOAA also answers single questions, but mixes up the answers when several come at once."""

import json
import struct
import sys
from pathlib import Path

GRIDS = ("g2018u0", "g2018p0", "g2012bh0", "g2012ba0")


def grid(path):
    raw = path.read_bytes()
    south, west, step, _, rows, cols, _ = struct.unpack(">4d3i", raw[:44])
    each = round(0.5 / step)  # so many of its values to one of ours
    at = lambda r, c: struct.unpack_from(">f", raw, 44 + 4 * (r * cols + c))[0]
    high = [[round(100 * at(r, c)) for c in range(0, cols, each)] for r in range(0, rows, each)]
    return {"south": round(south), "west": round(west) - 360, "cm": high}


if __name__ == "__main__":
    folder, out = Path(sys.argv[1]), Path(__file__).resolve().parent.parent / "sealevel.json"
    lines = []
    for name in GRIDS:
        g = grid(folder / f"{name}.bin")
        rows = ",\n  ".join(json.dumps(r, separators=(",", ":")) for r in g["cm"])
        lines.append(f'{{"grid": "{name}", "south": {g["south"]}, "west": {g["west"]}, "cm": [\n  {rows}]}}')
    out.write_text("[\n" + ",\n".join(lines) + "\n]\n", encoding="utf8", newline="\n")
    print(out, out.stat().st_size, "bytes")
