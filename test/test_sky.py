"""What is in the air: airspace, runways, heights for drones, weather and planes, with answers like the real ones and nobody asked."""
import json, sys, tempfile, time, unittest, urllib.error, urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import sealevel
import sky

RING = lambda x, y, r: [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r], [x - r, y - r]]
shape = lambda *rings: {"type": "Polygon", "coordinates": list(rings)}
SPACE = lambda **p: {"properties": {"IDENT": "XYZ", "NAME": "SOME  FIELD CLASS C", "CLASS": "C", "LOCAL_TYPE": "CLASS_C", "LOWER_VAL": 0, "LOWER_UOM": "FT", "LOWER_CODE": "SFC", "UPPER_VAL": 4300, "UPPER_UOM": "FT", "UPPER_CODE": "MSL", **p}, "geometry": shape(RING(-90.2, 40.2, .1))}
LAYERS = {
    "Class_Airspace": [SPACE(), SPACE(LOWER_VAL=2000, LOWER_CODE="MSL"), SPACE(CLASS="E", LOCAL_TYPE="CLASS_E5", LOWER_VAL=700, UPPER_VAL=-9998), SPACE(CLASS="D", LOCAL_TYPE="CLASS_D", UPPER_VAL=2900), SPACE(CLASS="E", LOCAL_TYPE="CLASS_E2", UPPER_VAL=-9998)],
    "Special_Use_Airspace": [{"properties": {"NAME": "R-1234", "TYPE_CODE": "R", "LOWER_VAL": 0, "LOWER_UOM": "FT", "LOWER_CODE": "SFC", "UPPER_VAL": 180, "UPPER_UOM": "FL", "UPPER_CODE": "STD"}, "geometry": {"type": "MultiPolygon", "coordinates": [[RING(-90, 40, .1)], [RING(-90.4, 40, .1), RING(-90.4, 40, .02)]]}}],
    "FAA_UAS_FacilityMap_Data": [{"attributes": {"CEILING": 100, "LATITUDE": 40.20416667, "LONGITUDE": -90.19583333, "APT1_FAAID": "XYZ"}}, {"attributes": {"CEILING": None, "LATITUDE": 40.2, "LONGITUDE": -90.2}}],
    "US_Airport": [{"properties": {"GLOBAL_ID": "g1", "IDENT": "XYZ", "ICAO_ID": "KXYZ", "NAME": "Some Field", "ELEVATION": 285, "TYPE_CODE": "AD", "PRIVATEUSE": 0}, "geometry": {"type": "Point", "coordinates": [-90.2, 40.2]}}],
    "Runways": [{"properties": {"AIRPORT_ID": "g1", "DESIGNATOR": "01/19", "LENGTH": 8500, "WIDTH": 150}, "geometry": shape([[-90.2002, 40.21], [-90.1998, 40.21], [-90.1988, 40.19], [-90.1992, 40.19], [-90.2002, 40.21]])}, {"properties": {"AIRPORT_ID": "g1", "DESIGNATOR": "H1", "WIDTH": 40}, "geometry": shape(RING(-90.2, 40.2, .0001))}],
    "NAVAIDSystem": [{"properties": {"IDENT": "XYZ", "NAME_TXT": "SOMEWHERE", "CLASS_TXT": "L-VORTACW"}, "geometry": {"type": "Point", "coordinates": [-90.21, 40.22]}}],
    "DesignatedPoints": [{"properties": {"IDENT": "BRICK"}, "geometry": {"type": "Point", "coordinates": [-90.3, 40.3]}}, {"properties": {"IDENT": None}, "geometry": {"type": "Point", "coordinates": [0, 0]}}],
}


class Fake:
    """Stands in for the internet. pages: how many things it hands out at once."""
    def __init__(self, pages=2000, down=False):
        self.asked, self.pages, self.down = [], pages, down

    def __call__(self, url, limit=0, data=None, patience=12):
        self.asked.append(url)
        if self.down:
            raise urllib.error.URLError("no network")
        q = {k: v[0] for k, v in urllib.parse.parse_qs(urllib.parse.urlparse(url).query).items()}
        if "metar" in url:
            return url, json.dumps([{"icaoId": "KFAR", "lat": 41, "lon": -90.9, "altim": 1000, "wdir": 10, "wspd": 5}, {"icaoId": "KXYZ", "lat": 40.2, "lon": -90.2, "altim": 1013.2, "wdir": 280, "wspd": 10, "wgst": 20, "elev": 87, "temp": -3, "rawOb": "METAR KXYZ"}, {"icaoId": "KNOP", "lat": 40.2, "lon": -90.2}]).encode()
        if "adsb" in url:
            return url, json.dumps({"ac": [{"hex": "abc123", "flight": "SWA672  ", "t": "B38M", "lat": 40.1, "lon": -90.1, "alt_geom": 10000, "alt_baro": 9800, "gs": 300, "track": 90, "geom_rate": -600, "squawk": "7600", "seen_pos": .4, "dbFlags": 1},
                                           {"hex": "def456", "lat": 40.2, "lon": -90.2, "alt_baro": "ground", "true_heading": 12}, {"hex": "old", "lat": 1, "lon": 1, "seen_pos": 60}, {"hex": "nowhere"}]}).encode()
        layer = url.split("/services/")[1].split("/")[0]
        from_, features = int(q["resultOffset"]), LAYERS[layer]
        part = features[from_:from_ + self.pages]
        return url, json.dumps({"features": part, "exceededTransferLimit": from_ + self.pages < len(features)}).encode()


class Around(unittest.TestCase):
    def setUp(self):
        self.disk = {}
        sky._last.clear()

    def ask(self, get, lat=40.21, lon=-90.19):
        return sky.around(lat, lon, get, lambda n, d: self.disk.get(n, d), self.disk.__setitem__)

    def test_airspace(self):
        d = self.ask(Fake())
        self.assertEqual([a["class"] for a in d["airspace"]], ["C", "C", "D", "E", "R"], "Class E from 700 feet up is nearly everywhere")
        surface, shelf, tower, e, r = d["airspace"]
        self.assertTrue(surface["ground"] and not shelf["ground"])
        self.assertAlmostEqual(surface["high"], 4300 * .3048, 1)
        self.assertAlmostEqual(shelf["low"], 2000 * .3048, 1)
        self.assertIsNone(e["high"])
        self.assertAlmostEqual(r["high"], 18000 * .3048, 1, "a flight level is a hundred feet")
        self.assertEqual([len(s) for s in r["shapes"]], [1, 2], "two parts, one with a hole")
        self.assertEqual(surface["name"], "SOME FIELD CLASS C")

    def test_runway_the_right_way_around(self):
        field, = self.ask(Fake())["fields"]
        self.assertEqual(field["icao"], "KXYZ")
        r, = field["runways"]
        self.assertEqual(r["name"], ["01", "19"])
        self.assertLess(r["ends"][0][1], r["ends"][1][1], "one lands on 01 to the north, so it begins in the south")
        self.assertAlmostEqual(r["ends"][0][0], -90.199, 4)

    def test_grid_and_points(self):
        d = self.ask(Fake())
        self.assertEqual(d["grid"], [[-90.19583, 40.20417, 100, "XYZ"]])
        self.assertEqual([p["id"] for p in d["navaids"] + d["fixes"]], ["XYZ", "BRICK"])

    def test_page_by_page(self):
        self.assertEqual(len(self.ask(Fake(pages=1))["airspace"]), 5)

    def test_sea_level_without_asking_anybody(self):
        get = Fake()
        self.assertAlmostEqual(self.ask(get, 40.5, -90.5)["sea"], sealevel.level(40.5, -90.5), 2)
        self.assertFalse([u for u in get.asked if "geo" in u.split("/")[2]])
        self.assertIsNone(self.ask(Fake(), 48.9, 2.3)["sea"])

    def test_nobody_learns_the_spot(self):
        get = Fake()
        self.ask(get, 40.2134567, -90.1987654)
        sky.weather(40.2134567, -90.1987654, get)
        sky.planes(40.2134567, -90.1987654, get)
        for url in get.asked:
            self.assertNotRegex(url, r"40\.21|90\.19", url)

    def test_asked_once_and_good_for_weeks(self):
        get = Fake()
        self.ask(get)
        n = len(get.asked)
        self.ask(get, 40.4, -90.05)
        self.assertEqual(len(get.asked), n, "the same square")
        self.disk["sky/80_-181.json"]["read"] -= 30 * 86400
        self.ask(get)
        self.assertGreater(len(get.asked), n)

    def test_without_network_the_old_one_is_good_enough(self):
        self.ask(Fake())
        self.disk["sky/80_-181.json"]["read"] -= 30 * 86400
        self.assertEqual(len(self.ask(Fake(down=True))["airspace"]), 5)
        self.disk.clear()
        with self.assertRaises(OSError):
            self.ask(Fake(down=True))


class Now(unittest.TestCase):
    def setUp(self):
        sky._last.clear()
        sky._rest.clear()

    def test_weather_of_the_closest(self):
        w = sky.weather(40.2, -90.2, Fake())
        self.assertEqual((w["id"], w["from"]), ("KXYZ", 280))
        self.assertAlmostEqual(w["wind"], 5.1, 1)
        self.assertAlmostEqual(w["gust"], 10.3, 1)

    def test_planes(self):
        d = sky.planes(40.2, -90.2, Fake())
        a, b = d["planes"]
        self.assertEqual((a["call"], a["type"], a["trouble"], a["army"]), ("SWA672", "B38M", True, True))
        self.assertAlmostEqual(a["high"], 3048, 0)
        self.assertAlmostEqual(a["speed"], 154.3, 1)
        self.assertAlmostEqual(a["rate"], -3.05, 2)
        self.assertTrue(b["down"] and b["high"] is None and b["way"] == 12 and b["call"] is None)

    def test_many_pages_one_question(self):
        get = Fake()
        for _ in range(5):
            sky.planes(40.2, -90.2, get)
        self.assertEqual(len(get.asked), 1)
        sky._last[("planes", "lol", 40.2, -90.2)] = (time.time() - 5, sky._last[("planes", "lol", 40.2, -90.2)][1])
        self.assertGreater(sky.planes(40.2, -90.2, Fake())["ago"], -.1)

    def test_so_many_a_day(self):
        """The service counts, and says how many are left. The fewer, the longer it takes until the next one."""
        asked = []

        def get(url, limit=0, patience=0, headers=None):
            asked.append((url, headers))
            if left[0] == 0:
                raise urllib.error.HTTPError(url, 429, "Too Many Requests", {"x-ratelimit-reset": "7200"}, None)
            return url, b'{"ac": []}', {"x-ratelimit-remaining": str(left[0])}
        for left, pause in (([6000], 3), ([499], 6), ([250], 12), ([7], 24)):
            sky._last.clear()
            self.assertEqual(sky.planes(40.2, -90.2, get)["every"], pause)
        key = ("planes", "lol", 40.2, -90.2)
        sky._last[key] = (time.time() - 20, sky._last[key][1])
        sky.planes(40.2, -90.2, get)
        self.assertEqual(len(asked), 4, "somebody else asks too soon and gets the same answer")
        sky._last.clear()
        left = [0]
        for _ in range(3):
            with self.assertRaises(sky.Enough) as e:
                sky.planes(40.2, -90.2, get)
            self.assertAlmostEqual(e.exception.wait, 7200, delta=2)
        self.assertEqual(len(asked), 5, "it is left alone until it wants to hear from us again")
        sky.planes(40.2, -90.2, lambda url, *a, **k: (asked.append((url, None)), b'{"aircraft": []}')[::1], "fi")
        self.assertIn("adsb.fi", asked[-1][0], "another service can be asked meanwhile")

    def test_own_receiver_and_key(self):
        asked = []

        def get(url, limit=0, patience=0, headers=None):
            asked.append((url, headers))
            return url, json.dumps({"now": 1, "aircraft": [{"hex": "a", "lat": 40.3, "lon": -90.1, "alt_baro": 3000, "gs": 100, "track": 90}, {"hex": "far", "lat": 42, "lon": -90.1, "alt_baro": 3000}]}).encode()
        d = sky.planes(40.2, -90.2, get, "lol", own="http://10.0.0.7/data/aircraft.json")
        self.assertEqual(([p["hex"] for p in d["planes"]], d["from"], asked[0][0]), (["a"], "own", "http://10.0.0.7/data/aircraft.json"))
        sky.planes(40.2, -90.2, get, key="K")
        self.assertEqual(asked[1][1], {"x-api-key": "K"})



class Charts(unittest.TestCase):
    def test_a_square_is_fetched_once_and_kept(self):
        with tempfile.TemporaryDirectory() as folder:
            asked, picture = [], b"\xff\xd8picture"

            def get(url, limit=0, data=None, patience=12):
                asked.append(url)
                return url, picture
            for _ in range(2):
                self.assertEqual(sky.chart("vfr", 10, 302, 377, get, Path(folder)), picture)
            self.assertEqual(len(asked), 1)
            self.assertTrue(asked[0].endswith("VFR_Sectional/MapServer/tile/10/377/302"))
            for no in (("vfr", 13, 1, 1), ("vfr", 10, 1024, 1), ("ifr", 7, -1, 0)):
                with self.assertRaises(ValueError):
                    sky.chart(*no, get, Path(folder))
            with self.assertRaises(KeyError):
                sky.chart("../..", 10, 1, 1, get, Path(folder))
            with self.assertRaises(ValueError):
                sky.chart("ifr", 9, 1, 1, lambda *a, **k: ("", b"<html>"), Path(folder))


if __name__ == "__main__":
    unittest.main()
