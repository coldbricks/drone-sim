"""Questions to OpenStreetMap (ODbL). Several people run the same service for everybody. When one of them is down or has too much to do, the next one is asked, and the first is left alone for a while."""
import json, time, urllib.parse

HOSTS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
REST = 300  # seconds
_down = {}  # until when


def ask(get, question, patience=25, most=60_000_000):
    """The elements they know. get: like the one in server.py. Raises what the first one had to say if none of them answers."""
    first, body = None, urllib.parse.urlencode({"data": question}).encode()
    for host in sorted(HOSTS, key=lambda h: _down.get(h, 0) > time.time()):  # those that did not answer lately come last
        try:
            said = json.loads(get(host, most, body, patience)[1])
            if "error" in said.get("remark", "").lower():  # it ran out of time or of memory, and what it has found until then looks like an answer
                raise OSError(said["remark"][:200])
            found = said["elements"]
        except (OSError, ValueError, KeyError) as err:
            _down[host] = time.time() + REST
            first = first or err
            continue
        _down.pop(host, None)
        return found
    raise first
