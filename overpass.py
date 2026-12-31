"""Questions to OpenStreetMap (ODbL). Several people run the same service for everybody. When one of them is down, the next one is asked, and the first is left alone for a while. One that says it has too much to do is not asked at all for some time, even if nobody else is left."""
import json, time, urllib.parse

HOSTS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
REST, BUSY, MOST = 300, 180, 900  # seconds: one that did not answer comes last, one that has too much to do is left alone, and that for how long at most
_down, _busy = {}, {}  # until when


def peace(err):
    """How long somebody who says "too many requests" wants to be left alone, or 0 if that was not the answer. Some of them say it themselves."""
    if getattr(err, "code", 0) != 429:
        return 0
    said = str((getattr(err, "headers", None) or {}).get("Retry-After") or "")
    return min(MOST, max(BUSY, int(said))) if said.isdigit() else BUSY


def ask(get, question, patience=25, most=60_000_000):
    """The elements they know. get: like the one in server.py. Raises what the first one had to say if none of them answers."""
    first, body, now = None, urllib.parse.urlencode({"data": question}).encode(), time.time()
    for host in sorted((h for h in HOSTS if _busy.get(h, 0) <= now), key=lambda h: _down.get(h, 0) > now):  # those that did not answer lately come last
        try:
            said = json.loads(get(host, most, body, patience)[1])
            if "error" in said.get("remark", "").lower():  # it ran out of time or of memory, and what it has found until then looks like an answer
                raise OSError(said["remark"][:200])
            found = said["elements"]
        except (OSError, ValueError, KeyError) as err:
            _down[host], _busy[host] = time.time() + REST, time.time() + peace(err)
            first = first or err
            continue
        _down.pop(host, None)
        return found
    raise first or OSError("The public map services have too much to do right now")
