"""The roads: what OpenStreetMap, the highway administration's counts and the survey's heights turn into, with answers like the real ones and nobody asked."""
import json, struct, sys, tempfile, time, unittest, urllib.error, urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import overpass, roads

ROW, COL = 2000, -4501  # from 40.00 north, 90.02 west: with its three neighbors to the north and the west it is asked for at once
NODES = {1: (-90.015, 40.010), 2: (-90.010, 40.010), 3: (-90.005, 40.010), 4: (-90.010, 40.005), 5: (-90.010, 40.015), 6: (-90.015, 40.0108), 7: (-90.005, 40.0108)}


def road(number, nodes, **tags):
    return {"type": "way", "id": number, "nodes": nodes, "geometry": [{"lon": NODES[n][0], "lat": NODES[n][1]} for n in nodes], "tags": {k.replace("_", ":") if k.startswith(("lanes_", "turn_")) else k: v for k, v in tags.items()}}


OSM = [road(1, [1, 2, 3], highway="motorway", lanes="3", maxspeed="65 mph", ref="I 1"), road(2, [7, 6], highway="motorway", lanes="3", maxspeed="65 mph"), road(3, [4, 2, 5], highway="residential", name="Elm Street"), road(4, [1, 4], highway="motorway_link", lanes="1"),
       road(5, [1, 2], highway="service"), road(6, [1, 5], highway="primary", access="private"), road(7, [4, 5], highway="secondary", lanes_forward="2", lanes_backward="1", turn_lanes="left|through", maxspeed="50", oneway="-1", bridge="yes", layer="-2"),
       {"type": "node", "id": 2, "lon": -90.01, "lat": 40.01, "tags": {"highway": "traffic_signals"}}, {"type": "node", "id": 4, "lon": -90.01, "lat": 40.005, "tags": {"highway": "stop", "direction": "backward", "stop": "all"}}]
line = lambda cars, a, b, **p: {"attributes": {"AADT": cars, "AADT_SINGLE_UNIT": 6260, "AADT_COMBINATION": 7689, "K_FACTOR": 10, "DIR_FACTOR": 57, "FACILITY_TYPE": 2, **p}, "geometry": {"paths": [[list(NODES[a]), list(NODES[b])]]}}
HPMS = [line(105000, 1, 3), line(700, 4, 5, AADT_SINGLE_UNIT=None, K_FACTOR=None, FACILITY_TYPE=1)]


class Fake:
    """Stands in for the internet. down: what does not answer."""
    def __init__(self, *down, pages=2000, high=lambda x, y: 86.5):
        self.asked, self.down, self.pages, self.high = [], down, pages, high

    def __call__(self, url, limit=0, data=None, patience=12):
        what = "osm" if "overpass" in url else "hpms" if "HPMS" in url else "ground"
        self.asked.append((what, url if data is None else data.decode()))
        if what in self.down:
            raise urllib.error.URLError("no network")
        if what == "osm":
            return url, json.dumps({"elements": OSM}).encode()
        if what == "ground":
            n = 2 * roads.SIDE
            return url, struct.pack(f"<{n * n}f", *(self.high(i % n, i // n) for i in range(n * n))) + b"more"
        first = int(urllib.parse.parse_qs(urllib.parse.urlparse(url).query)["resultOffset"][0])
        return url, json.dumps({"features": HPMS[first:first + self.pages], "exceededTransferLimit": first + self.pages < len(HPMS)}).encode()


class Roads(unittest.TestCase):
    def setUp(self):
        self.disk = {}
        roads._failed.clear()
        overpass._down.clear()

    def ask(self, get):
        return roads.square(ROW, COL, get, lambda n, d: self.disk.get(n, d), self.disk.__setitem__)

    def test_ways(self):
        d = self.ask(Fake())
        w = {x["id"]: x for x in d["ways"]}
        self.assertEqual(sorted(w), [1, 2, 3, 4, 7], "No driveways and nothing private")
        self.assertEqual((w[1]["one"], w[1]["lanes"], w[1]["ref"]), (1, 3, "I 1"), "A motorway goes one way without saying so")
        self.assertAlmostEqual(w[1]["limit"], 65 * .44704, 2)
        self.assertAlmostEqual(w[7]["limit"], 50 / 3.6, 2)
        self.assertEqual((w[7]["fore"], w[7]["back"], w[7]["turns"], w[7]["one"], w[7]["bridge"], w[7]["layer"]), (2, 1, "left|through", -1, 1, -2))
        self.assertEqual((w[4]["kind"], w[4]["link"]), ("motorway", 1))
        self.assertNotIn("one", w[3])
        self.assertEqual(d["signs"], [{"id": 2, "at": [-90.01, 40.01], "kind": "traffic_signals"}, {"id": 4, "at": [-90.01, 40.005], "kind": "stop", "way": "backward", "all": 1}])

    def test_counts(self):
        for pages in (2000, 1):
            self.disk.clear()
            w = {x["id"]: x for x in self.ask(Fake(pages=pages))["ways"]}
            self.assertEqual(w[1]["count"], [105000, 6260, 7689, .1, .57, 0])
            self.assertEqual(w[3]["count"], [700, 0, 7689, 0, .57, 1], "What is not known is zero")
            self.assertNotIn("count", w[2], "That line runs 90 meters away")
            self.assertNotIn("count", w[4])

    def test_only_a_square_is_asked_for(self):
        get = Fake()
        self.ask(get)
        self.assertIn("(40.00,-90.04,40.04,-90.00)", urllib.parse.unquote_plus(get.asked[0][1]))
        self.assertIn("-90.04,40.00,-90.00,40.04", urllib.parse.unquote(get.asked[1][1]))

    def test_kept(self):
        get = Fake()
        self.assertEqual(self.ask(get), self.ask(get))
        self.assertEqual([a for a, _ in get.asked], ["osm", "hpms"])
        self.assertEqual(sorted(self.disk), [f"roads/{r}_{c}.json" for r in (2000, 2001) for c in (-4501, -4502)])
        self.assertEqual([len(self.disk[f"roads/{r}_{c}.json"]["ways"]) for r, c in ((2000, -4502), (2001, -4501), (2001, -4502))], [0, 0, 0], "None of them gets that far")
        self.disk[f"roads/{ROW}_{COL}.json"]["at"] -= roads.KEEP + 1
        self.assertEqual(len(self.ask(Fake("osm"))["ways"]), 5, "An old answer is better than none")

    def test_without_counts(self):
        d = self.ask(Fake("hpms"))
        self.assertFalse(d["counted"])
        self.assertEqual(len(d["ways"]), 5)
        self.disk[f"roads/{ROW}_{COL}.json"]["at"] -= 3601
        self.assertTrue(self.ask(Fake())["counted"], "An hour later it asks again")

    def test_down(self):
        get = Fake("osm")
        for _ in range(2):
            self.assertRaises((OSError, ValueError), self.ask, get)
        self.assertEqual(len(get.asked), len(overpass.HOSTS), "They are left alone for a moment")
        self.assertRaises(ValueError, roads.square, 9999, 0, get, None, None)

    def test_ground(self):
        with tempfile.TemporaryDirectory() as t:
            get, all_ = Fake(high=lambda x, y: -3.4e38 if x < 9 else x + y / 1000), {}
            for r in (ROW, ROW + 1):
                for c in (COL - 1, COL):
                    a = roads.ground(r, c, get, Path(t) / "ground")
                    self.assertEqual(a, roads.ground(r, c, get, Path(t) / "ground"))
                    all_[r - ROW, c - COL] = struct.unpack(f"<{roads.SIDE ** 2}f", a)
            self.assertEqual(len(get.asked), 1, "One question for four squares")
            self.assertEqual((all_[1, -1][0], all_[1, -1][8], all_[1, -1][9]), (0, 0, 9), "Where nobody knows it is zero")
            self.assertAlmostEqual(all_[0, 0][0], 256.256, 3)
            self.assertAlmostEqual(all_[1, 0][-1], 511.255, 3)
            self.assertRaises(OSError, roads.ground, ROW, COL + 1, Fake("ground"), Path(t) / "ground")


if __name__ == "__main__":
    unittest.main()
