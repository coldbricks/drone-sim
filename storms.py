"""Rain, snow and storms as NOAA's radars see them right now (MRMS, public domain, no key): pictures of two degrees by two degrees, a dot is half a mile. src/storms.js knows what their colors mean."""
import threading, time

URL = "https://opengeo.ncep.noaa.gov/geoserver/conus/conus_bref_qcd/ows?service=WMS&version=1.1.1&request=GetMap&layers=conus_bref_qcd&styles=&srs=EPSG:4326&format=image/png&transparent=true"
SIZE, DOTS = 2, 240  # degrees, and dots along a side
KEEP, REST, MOST = 170, 60, 60  # seconds: a picture is good for so long, and one that did not come is left alone for so long. So many are kept
SOUTH, NORTH, WEST, EAST = 24, 50, -126, -66  # where the radars look
LOCK = threading.Lock()
_kept, _failed = {}, {}


def picture(row, col, get, now=time.time):
    """The picture of one square, as a PNG. row, col: degrees north and east, divided by SIZE."""
    south, west = row * SIZE, col * SIZE
    if not (SOUTH <= south and south + SIZE <= NORTH and WEST <= west and west + SIZE <= EAST):
        raise ValueError("NOAA's radars do not look there")
    key = (row, col)
    with LOCK:  # one after the other: two windows ask for the same
        had = _kept.get(key)
        if had and now() - had[0] < KEEP:
            return had[1]
        if now() < _failed.get(key, 0):
            if had and now() - had[0] < 900:
                return had[1]
            raise OSError("NOAA did not answer a moment ago")
        try:
            data = get(f"{URL}&bbox={west},{south},{west + SIZE},{south + SIZE}&width={DOTS}&height={DOTS}", 2_000_000, patience=8)[1]
            if data[:8] != b"\x89PNG\r\n\x1a\n":  # an error comes as a text
                raise OSError("NOAA sent no picture")
        except OSError:
            _failed[key] = now() + REST
            if had and now() - had[0] < 900:
                return had[1]
            raise
        _failed.pop(key, None)
        while len(_kept) >= MOST:
            _kept.pop(min(_kept, key=lambda k: _kept[k][0]))
        _kept[key] = (now(), data)
        return data
