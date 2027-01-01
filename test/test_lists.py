"""The lists of buildings, the laser scans and the photos, without the net: what the public services answer is made up here."""
import base64, json, math, os, struct, sys, tempfile, threading, time, unittest, urllib.error, urllib.parse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

TMP = tempfile.TemporaryDirectory()
os.environ["DRONE_SIM_DATA"] = TMP.name
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import overpass, server  # noqa: E402

ROW, COL, LAT, LON = 4266, -7380, 42.665, -73.795
box = lambda x, y, w=0.0001, h=0.0001: [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]
geo = lambda ring: [{"lon": x, "lat": y} for x, y in ring]


def way(id, ring, **tags):  # building_levels: a tag with a colon
    return {"type": "way", "id": id, "geometry": geo(ring), "tags": {k if k in ("min_height", "start_date") else k.replace("_", ":"): v for k, v in tags.items()}}


def ring(id, outer, *inner, **tags):
    """A building around courtyards, as OpenStreetMap has it. outer: a line, or a list of pieces of one."""
    lines = outer if isinstance(outer[0][0], list) else [outer]
    return {"type": "relation", "id": id, "members": [{"type": "way", "role": role, "geometry": geo(line)} for role, all_of in (("outer", lines), ("inner", inner)) for line in all_of], "tags": {k.replace("_", ":"): v for k, v in tags.items()}}


def structure(id, ring, cls, use, height=None):
    return {"properties": {"BUILD_ID": id, "HEIGHT": height, "OCC_CLS": cls, "PRIM_OCC": use}, "geometry": {"type": "Polygon", "coordinates": [ring]}}


def settled():
    """Old lists are renewed in the background: until that is done."""
    if server._renewing:
        server._renewing.join(20)


class Lists(unittest.TestCase):
    def setUp(self):
        self.asked, self.asks, self.answers, self.get = [], [], {}, server.get

        def get(url, limit=0, data=None, patience=0):
            self.asked.append(url)
            self.asks += [urllib.parse.unquote_plus(data.decode())] if data else []
            for start, answer in self.answers.items():
                if url.startswith(start):
                    if isinstance(answer, Exception):
                        raise answer
                    return url, answer if isinstance(answer, bytes) else json.dumps(answer).encode()
            raise OSError("no net")
        server.get = get
        overpass._down.clear()
        overpass._busy.clear()
        server.HALF.clear()
        for f in Path(TMP.name).rglob("*.j*"):
            f.unlink()

    def tearDown(self):
        server.get = self.get

    def test_when_the_map_service_is_down_another_one_is_asked(self):
        first, second, *_ = overpass.HOSTS
        house = {"elements": [way(1, box(LON, LAT), building="house")]}
        self.answers = {first: OSError("handshake"), second: house, server.FEMA: {"features": []}}
        self.assertEqual([b["id"] for b in server.square(ROW, COL)], ["w1"])
        self.asked.clear()
        self.assertEqual([b["id"] for b in server.square(ROW, COL + 1)], ["w1"])
        self.assertEqual([u for u in self.asked if "overpass" in u], [second], "the one that is down is left alone for a while")
        overpass._down.clear()
        self.answers[first] = {"remark": "runtime error: Query timed out", "elements": []}  # that is no empty place
        self.assertEqual([b["id"] for b in server.square(ROW, COL + 2)], ["w1"])
        overpass._down.clear()
        self.answers[second] = OSError("busy")
        self.answers[server.FEMA] = OSError("busy")
        with self.assertRaises(server.Refused):
            server.square(ROW, COL + 3)
        self.answers[first] = house  # and when both are resting they are asked all the same
        self.assertEqual([b["id"] for b in server.square(ROW, COL + 3)], ["w1"])

    def test_when_nobody_answers_the_next_one_hears_so_at_once(self):
        asked = []

        def get(url, *_, **__):
            asked.append(url)
            raise OSError("handshake")
        for _ in range(3):
            with self.assertRaises(OSError):
                overpass.ask(get, "?")
        self.assertEqual(asked, overpass.HOSTS, "and nobody waits for them again")
        overpass._down["all"] = time.time() - 1
        self.assertEqual(overpass.ask(lambda *_, **__: (None, b'{"elements": [1]}', None), "?"), [1])

    def test_who_has_too_much_to_do_is_left_in_peace(self):
        self.addCleanup(overpass._busy.clear)
        said, asked = {}, []

        def get(url, *_, **__):
            asked.append(url)
            raise urllib.error.HTTPError(url, 429, "Too Many Requests", said, None)
        for headers, wait in (({}, overpass.BUSY), ({"Retry-After": "400"}, 400), ({"Retry-After": "5"}, overpass.BUSY), ({"Retry-After": "99999"}, overpass.MOST), ({"Retry-After": "Wed, 21 Oct 2026 07:28:00 GMT"}, overpass.BUSY)):
            overpass._busy.clear()
            asked.clear()
            said = headers
            with self.assertRaises(OSError):
                overpass.ask(get, "?")
            self.assertEqual(asked, overpass.HOSTS)
            with self.assertRaises(OSError):
                overpass.ask(get, "?")
            self.assertEqual(asked, overpass.HOSTS, "nobody is asked a second time")
            for until in overpass._busy.values():
                self.assertAlmostEqual(until - time.time(), wait, delta=3)
        first, *_ = overpass.HOSTS
        overpass._busy[first] = time.time() - 1  # its time is over
        self.assertEqual(overpass.ask(lambda *_, **__: (None, b'{"elements": [1]}', None), "?"), [1])

    def test_what_was_read_off_googles_pictures_is_not_kept(self):
        plain = {"areas": [{"id": "a", "name": "A"}, {"id": "b", "name": "B", "light": 960}]}
        server.save("areas.json", {"areas": [{**x, "photo": {"azimuth": 211, "height": 52}} for x in plain["areas"]]})  # an older version wrote it down
        server.forget_photos()
        self.assertEqual(server.load("areas.json", None), plain)

    def test_the_address_search_is_asked_politely(self):
        asked, real, wait = [], server.get, server.PAUSE
        def get(url, *_, **__):
            asked.append((time.monotonic(), urllib.parse.parse_qs(urllib.parse.urlparse(url).query)))
            return 200, json.dumps([{"lat": "42.6484", "lon": "-73.7596", "name": "Corning Tower", "display_name": "Corning Tower, Albany"}]).encode(), "application/json"
        server.get, server.PAUSE = get, .25
        server.ASKED.clear()
        try:
            first = server.find("corning tower", (42.65, -73.75))
            self.assertEqual(server.find("corning tower", (42.66, -73.76)), first, "from a few streets away it is the same question")
            self.assertEqual(len(asked), 1)
            server.find("the egg", (42.65, -73.75))
            self.assertGreaterEqual(asked[1][0] - asked[0][0], .24, "one after the other")
            west, north, east, south = map(float, asked[0][1]["viewbox"][0].split(","))
            self.assertTrue(west < -74.2 and east > -73.3 and north > 43 and south < 42.2, "half a degree in every direction, or more")
        finally:
            server.get, server.PAUSE = real, wait
            server.ASKED.clear()

    def test_an_error_is_no_empty_neighborhood(self):
        house = {"elements": [way(1, box(LON, LAT), building="house")]}
        for wrong in ({"error": {"code": 504, "message": "busy"}}, {"features": [], "exceededTransferLimit": True}, {"features": [], "properties": {"exceededTransferLimit": True}}):  # all of them with a perfectly good 200
            self.setUp()
            self.answers = {server.OSM: {"elements": []}, server.FEMA: wrong}
            self.assertEqual(server.square(ROW, COL), [])
            self.assertFalse(server.listed(ROW, COL)[1], "that is not all of it, so it is asked for again")
            self.answers = {server.OSM: house, server.FEMA: {"features": []}}
            self.assertEqual([b["id"] for b in server.square(ROW, COL)], ["w1"])

    def test_a_square_without_a_house_has_a_scan_too(self):
        self.answers = {server.OSM: {"elements": []}, server.FEMA: {"features": []}}
        self.assertIn([ROW, COL], server.buildings(LAT, LON)["new"], "there are trees in a forest")
        server.put_scan({"row": ROW, "col": COL, "homes": {}, "trees": None, "rings": {}})
        self.assertNotIn([ROW, COL], server.buildings(LAT, LON)["new"], "and once is enough")

    def test_a_long_wall_that_goes_right_through(self):
        dy, dx = 180 / 110_950, 180 / 111_320 / math.cos(math.radians(LAT))
        at = lambda *ring: [[LON + x * dx, LAT + y * dy] for x, y in ring]
        for ring, there in ((at((-1.2, .01), (1.2, .01), (1.2, .1), (-1.2, .1)), True), (at((-1.5, -.2), (.2, 1.5), (.3, 1.4), (-1.4, -.3)), True), (at((-2, -2), (2, -2), (2, 2), (-2, 2)), True), (at((-.1, -.1), (.1, -.1), (.1, .1)), True),
                            (at((1.1, -1), (1.3, -1), (1.3, 1), (1.1, 1)), False), (at((-1.5, .7), (-.7, 1.5), (-1.5, 1.5)), False), (at((-3, 1.2), (3, 1.2), (3, 1.3), (-3, 1.3)), False)):
            self.assertEqual(server.crosses(ring, LON, LAT, dx, dy), there, ring)
        self.answers = {server.OSM: {"elements": [way(1, [*at((-1.2, .01), (1.2, .01), (1.2, .1), (-1.2, .1), (-1.2, .01))], building="warehouse")]}, server.FEMA: {"features": []}}
        self.assertEqual([b["id"] for b in server.buildings(LAT, LON)["buildings"]], ["w1"])

    def test_both_lists_become_one(self):
        self.answers = {server.OSM: {"elements": [way(1, box(LON, LAT), building="house"), way(2, box(LON + .001, LAT), building="yes", building_levels="3", name="Works"), way(3, box(LON, LAT + .001), building="roof")]},
                        server.FEMA: {"features": [structure("a", box(LON + .00001, LAT), "Residential", "Single Family Dwelling", 7.5), structure("b", box(LON + .001, LAT), "Commercial", "Retail Trade", 12), structure("c", box(LON + .002, LAT), "Education", "School")]}}
        homes = {b["id"]: b for b in server.square(ROW, COL)}
        self.assertEqual(homes["w1"]["kind"], "house")
        self.assertEqual(homes["w1"]["h"], 7.5)  # what only one of them knows
        self.assertEqual((homes["w2"]["kind"], homes["w2"]["floors"], homes["w2"]["h"]), ("shop", 3, None))
        self.assertNotIn("w3", homes)
        self.assertEqual(len([u for u in self.asked if u.startswith(server.OSM)]), 1)
        server.square(ROW, COL)
        self.assertEqual(len(self.asked), 2, "it is kept, not asked again")

    def test_one_list_alone_will_do_until_the_other_one_answers(self):
        with self.assertRaises(server.Refused):
            server.square(ROW, COL)  # neither of them
        house = {"elements": [way(1, box(LON, LAT), building="house")]}
        server.WAIT.clear()
        overpass._down.clear()
        self.answers = {server.OSM: house}
        self.assertEqual([b["id"] for b in server.square(ROW, COL)], ["w1"])
        self.assertFalse(server.listed(ROW, COL)[1], "it is known that this is not all of it")
        self.answers = {}
        self.assertEqual([b["id"] for b in server.square(ROW, COL)], ["w1"], "whoever asks next gets the same one: what one sees is what breaks")
        settled()
        server.WAIT.clear()
        overpass._down.clear()
        self.answers = {server.OSM: house, server.FEMA: {"features": [structure("a", box(LON, LAT), "Residential", "Single Family Dwelling", 7.5), structure("b", box(LON + .001, LAT), "Commercial", "Retail Trade", 12)]}}
        server.square(ROW, COL)
        settled()
        self.assertEqual(len(server.square(ROW, COL)), 2)
        self.assertTrue(server.listed(ROW, COL)[1])

    def test_the_tower_of_the_first_flight_is_itself_with_half_a_list_and_stands_there_once_with_all_of_it(self):
        tower = {"features": [structure(7263582, box(LON, LAT), "Government", "General Services", 161)]}
        self.answers = {server.FEMA: tower}
        self.assertEqual([(b["id"], b["kind"], b["floors"], b["h"]) for b in server.square(ROW, COL)], [("w1298617146", "office", 44, 181)])
        settled()
        server.WAIT.clear()
        overpass._down.clear()
        self.answers = {server.OSM: {"elements": [way(1298617146, box(LON, LAT), building="office", building_levels="44")]}, server.FEMA: tower}
        server.square(ROW, COL)
        settled()
        self.assertEqual([b["id"] for b in server.square(ROW, COL)], ["w1298617146"])
        self.assertTrue(server.listed(ROW, COL)[1])

    def test_a_tower_gets_its_parts(self):
        self.answers = {server.OSM: {"elements": [way(1, box(LON, LAT, .0006, .0006), building="office"), way(2, box(LON + .0001, LAT + .0001, .0003, .0003), building_part="yes", height="90", min_height="12"), way(3, box(LON + .0001, LAT + .0001, .0003, .0003), building_part="roof", height="95")]}, server.FEMA: {"features": []}}
        (b,) = server.square(ROW, COL)
        self.assertEqual([(p["from"], p["to"]) for p in b["parts"]], [(12, 90)])
        self.assertEqual(b["h"], 90)

    def test_a_building_around_a_courtyard_is_there_and_the_courtyard_stays_open(self):
        whole, yard, far = box(LON, LAT, .0012, .0008), box(LON + .0004, LAT + .0002, .0003, .0003), box(LON + .0009, LAT + .0003, .0002, .0002)
        self.answers = {server.OSM: {"elements": [ring(7, [whole[:3], whole[2:]], yard, far, building="public", name="Capitol", height="40")]}, server.FEMA: {"features": []}}
        (b,) = server.square(ROW, COL)
        self.assertIn("relation", self.asks[0])
        self.assertNotRegex(self.asks[0], r"relation[^;]*;\)*;?out tags geom;$", "that way it comes without its shape")
        self.assertEqual((b["id"], b["name"], b["h"], len(b["ring"])), ("r7", "Capitol", 40, 4))
        self.assertAlmostEqual(b["open"], server.area_of(yard[:-1]) + server.area_of(far[:-1]), delta=1)
        self.assertEqual(len(b["parts"]), 3)
        self.assertAlmostEqual(sum(server.area_of(p["ring"]) for p in b["parts"]), server.area_of(whole[:-1]) - b["open"], delta=5)
        for x, y, inside in ((LON + .0001, LAT + .0004, 1), (LON + .00055, LAT + .0006, 1), (LON + .00055, LAT + .0001, 1), (LON + .0008, LAT + .0004, 1), (LON + .00055, LAT + .00035, 0), (LON + .001, LAT + .0004, 0)):
            self.assertEqual(sum(server.inside(x, y, p["ring"]) for p in b["parts"]), inside, (x - LON, y - LAT))

    def test_what_is_old_is_known_to_be(self):
        for tags, old in (({"start_date": "1899"}, True), ({"start_date": "~1912-05"}, True), ({"start_date": "1973", "historic": "yes"}, False), ({"historic": "building"}, True), ({"historic": "no"}, False), ({"heritage": "2"}, True), ({}, False)):
            self.assertEqual(server.aged(tags), old, tags)
        self.answers = {server.OSM: {"elements": [way(1, box(LON, LAT), building="office", start_date="1883"), way(2, box(LON + .001, LAT), building="office")]}, server.FEMA: {"features": []}}
        self.assertEqual([b.get("old", False) for b in server.square(ROW, COL)], [True, False])

    def test_a_shape_like_an_h_around_two_yards(self):
        x, y = lambda v: LON + v * 1e-5, lambda v: LAT + v * 1e-5
        house = [[x(a), y(b)] for a, b in ((0, 0), (80, 0), (80, 30), (60, 30), (60, 50), (80, 50), (80, 90), (0, 90), (0, 50), (20, 50), (20, 30), (0, 30))]
        two = server.wings(house, [[[x(a), y(b)] for a, b in q] for q in (((30, 10), (50, 10), (50, 20), (30, 20)), ((30, 60), (50, 60), (55, 75), (30, 75)))])
        self.assertEqual(len(two), 3)
        self.assertAlmostEqual(sum(map(server.area_of, two)), server.area_of(house) - 200 * server.area_of([[x(0), y(0)], [x(1), y(0)], [x(1), y(1)], [x(0), y(1)]]) - 337.5 * server.area_of([[x(0), y(0)], [x(1), y(0)], [x(1), y(1)], [x(0), y(1)]]), delta=5)

    def test_nobody_waits_for_a_map_service_that_hangs(self):
        """The morning of January 1: OpenStreetMap took minutes, all connections of the page waited for that, and nobody could even ask who stands downtown."""
        door, quick = threading.Event(), server.QUICK
        self.addCleanup(setattr, server, "QUICK", quick)
        server.QUICK = .05
        server.WAIT.clear()
        server.ASKED.clear()
        fast = server.get

        def get(url, *more, **how):
            if url in overpass.HOSTS:
                door.wait(10)
            return fast(url, *more, **how)
        server.get = get
        server.save(f"buildings/{ROW}_{COL + 1}.json", {"homes": [{"id": "w9", "ring": box(LON + .01, LAT), "kind": "house", "h": None}], "version": server.LIST_VERSION})
        self.answers = {**{h: {"elements": [way(1, box(LON, LAT), building="house"), way(2, box(LON + .001, LAT), building="house")]} for h in overpass.HOSTS}, server.FEMA: {"features": [structure("a", box(LON, LAT), "Residential", "Single Family Dwelling", 7.5)]}}
        t = time.time()
        there = server.buildings(LAT, LON, 100)
        self.assertLess(time.time() - t, 2)
        self.assertEqual([[b["id"] for b in there["buildings"]], "missing" in there], [["fa"], False], "what the government knows is good enough to begin with")
        self.assertFalse(server.listed(ROW, COL)[1])
        self.assertTrue(server.buildings(LAT, LON, 100)["later"], "a better one is on its way")
        self.assertFalse(server.buildings(LAT, LON + .01, 100)["later"], "but not for the square next to it")
        door.set()
        settled()
        self.assertEqual(sorted(b["id"] for b in server.buildings(LAT, LON, 100)["buildings"]), ["w1", "w2"])

    def test_a_square_nobody_knows_yet_does_not_hide_the_one_next_to_it(self):
        door = threading.Event()
        self.addCleanup(door.set)
        server.ASKED.clear()
        fast = server.get

        def get(url, *more, **how):
            door.wait(10)
            return fast(url, *more, **how)
        server.get = get
        self.answers = {**{h: {"elements": [way(3, box(LON, LAT + .01), building="house")]} for h in overpass.HOSTS}, server.FEMA: {"features": []}}
        server.save(f"buildings/{ROW}_{COL}.json", {"homes": [{"id": "w1", "ring": box(LON, LAT + .0047), "kind": "house", "h": None}], "version": server.LIST_VERSION})
        t = time.time()
        there = server.among(LAT + .005, LON, .001, .001, patience=.1)  # right at the border to the next one
        self.assertLess(time.time() - t, 1)
        self.assertEqual([[b["id"] for b in there["buildings"]], there["missing"], there["later"]], [["w1"], [[ROW + 1, COL]], True])
        door.set()
        for _ in range(300):
            if not server.ONWAY:
                break
            time.sleep(.01)
        self.assertNotIn("missing", server.among(LAT + .005, LON, .001, .001))

    def test_a_file_full_of_zeros_counts_as_none(self):
        """That is what is left of it when the computer goes dark right after it was written."""
        name = f"buildings/{ROW}_{COL}.json"
        server.save(name, {"homes": [], "version": 3})
        (server.DATA / name).write_bytes(b"\0" * 300)
        self.assertEqual(server.load(name, "nothing"), "nothing")
        self.assertFalse((server.DATA / name).exists())
        (server.DATA / name).write_text("{ half of it", encoding="utf-8")
        with self.assertRaises(ValueError):  # somebody wrote in there by hand: that is not thrown away
            server.load(name, None)

    def test_a_list_from_before_is_completed_and_kept_when_nobody_answers(self):
        name, old = f"buildings/{ROW}_{COL}.json", [{"id": "w1", "ring": box(LON, LAT)[:-1], "kind": "house", "h": None, "floors": None, "from": 0}]
        server.save(name, old)
        server.save(f"buildings/{ROW}_{COL}.scan.json", {"version": server.SCAN_VERSION, "w1": {"x": 1}, "trees": ""})
        server.WAIT.clear()
        self.assertEqual(server.square(ROW, COL), old)  # no net
        settled()
        asked = len(self.asked)
        self.assertEqual(server.square(ROW, COL), old)
        settled()
        self.assertEqual(len(self.asked), asked, "not again right away")
        server.WAIT.clear()
        overpass._down.clear()
        self.answers = {server.OSM: {"elements": [way(1, box(LON, LAT), building="house"), ring(7, box(LON + .001, LAT, .0008, .0008), building="hospital")]}, server.FEMA: {"features": []}}
        self.assertEqual(server.square(ROW, COL), old, "nobody waits for the new one")
        settled()
        self.assertEqual([b["id"] for b in server.square(ROW, COL)], ["w1", "r7"])
        scans = server.load(f"buildings/{ROW}_{COL}.scan.json", None)
        self.assertEqual((scans["version"], scans["w1"]), (0, {"x": 1}), "its roofs were taken for trees, so the laser scan is read again, and what is known stays until then")
        asked = len(self.asked)
        server.square(ROW, COL)
        self.assertEqual(len(self.asked), asked)

    def test_an_old_list_is_there_at_once_and_a_better_one_a_moment_later(self):
        server.save(f"buildings/{ROW}_{COL}.json", {"homes": [{"id": "w1", "ring": box(LON, LAT), "kind": "house", "h": None}], "version": 1})
        self.answers = {**{h: {"elements": [way(1, box(LON, LAT), building="house"), way(2, box(LON + .001, LAT), building="house")]} for h in overpass.HOSTS}, server.FEMA: {"features": []}}
        server.WAIT.clear()
        first = server.buildings(LAT, LON, 100)
        self.assertEqual([[b["id"] for b in first["buildings"]], first["later"]], [["w1"], True])
        settled()
        then = server.buildings(LAT, LON, 100)
        self.assertEqual([sorted(b["id"] for b in then["buildings"]), bool(then.get("later"))], [["w1", "w2"], False])
        asked = len(self.asked)
        server.buildings(LAT, LON, 100)
        settled()
        self.assertEqual(len(self.asked), asked, "and then nobody is asked anymore")

    def test_nothing_stands_twice_at_the_border_of_two_squares(self):
        edge = COL / 100 + .01  # the next square begins here
        here, there = box(edge - .0005, LAT, .00049, .0004), box(edge - .00048, LAT + .00001, .0005, .0004)

        def get(url, limit=0, data=None, patience=0):
            east = f"{edge:.2f}" in urllib.parse.unquote(data.decode() if data else url).split(",")[1 if data else 0]
            return url, json.dumps({"elements": [] if east else [way(1, here, building="office")]} if data else {"features": [structure("9", there, "Commercial", "Office")] if east else []}).encode()
        server.get = get
        self.assertEqual([b["id"] for b in server.buildings(LAT, edge - .0002)["buildings"]], ["w1"])

    def test_what_only_the_government_knows_counts_when_it_is_large(self):
        houses = [box(LON + .0003 * k, LAT) for k in range(8)]
        self.answers = {server.OSM: {"elements": [way(k, r, building="house") for k, r in enumerate(houses)]}, server.FEMA: {"features": [*(structure(k, r, "Residential", "Single Family Dwelling") for k, r in enumerate(houses)), structure("tree", box(LON, LAT + .0004), "Residential", "Single Family Dwelling"), structure("hall", box(LON + .001, LAT + .0004, .0004, .0004), "Government", "Hall")]}}
        self.assertEqual({b["id"] for b in server.square(ROW, COL)} - {f"w{k}" for k in range(8)}, {"fhall"})

    def test_the_newest_scan_that_covers_the_spot(self):
        square = [box(LON - .1, LAT - .1, .2, .2)]
        self.answers = {server.SCAN_LIST: {"features": [{"properties": {"name": n}, "geometry": {"type": "Polygon", "coordinates": c}} for n, c in (("NY_Old_2008", square), ("NY_New_2_2018", square), ("NY_Elsewhere_2022", [box(LON + 3, LAT, .2, .2)]), ("NY_NoYear", square))]}}
        self.assertEqual(server.scans_at(LON, LAT), ["NY_New_2_2018", "NY_Old_2008", "NY_NoYear"])
        server.scans_at(LON, LAT)
        self.assertEqual(len(self.asked), 1)

    def test_only_whole_squares_that_were_asked_for_are_fetched(self):
        with self.assertRaises(server.Refused):
            server.scan(ROW, COL)  # nobody has looked at it yet
        for row, col in ((4885, 235), (99999, COL), (ROW, 99999)):  # Paris, and places that do not exist
            with self.assertRaises(server.Refused):
                server.aerial(row, col)
        self.assertEqual(self.asked, [])
        self.answers = {server.OSM: {"elements": [way(1, box(LON, LAT), building="house")]}, server.FEMA: {"features": []}, server.NYS: b"\xff\xd8" + bytes(70_000)}
        server.square(ROW, COL)
        self.assertEqual(server.aerial(ROW, COL)[:4], b"4JPG")
        boxes = [[float(v) for v in urllib.parse.parse_qs(urllib.parse.urlparse(u).query)["bbox"][0].split(",")] for u in self.asked if u.startswith(server.NYS)]
        (west, south), (east, north) = server.mercator(-73.8004, 42.6596), server.mercator(-73.7896, 42.6704)  # the corners of the square, not of what one looks at
        self.assertEqual(len(boxes), 4, "in four parts at the same time")
        for got, want in zip((min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes)), (west, south, east, north)):
            self.assertAlmostEqual(got, want, delta=.02)
        self.assertAlmostEqual(sum((b[2] - b[0]) * (b[3] - b[1]) for b in boxes), (east - west) * (north - south), delta=100)  # without a gap, and nothing twice
        before = len(self.asked)
        self.assertEqual(server.aerial(ROW, COL)[:4], b"4JPG")
        self.assertEqual(len(self.asked), before)  # it is kept

    def test_what_takes_long_is_on_its_way_and_is_only_asked_for_once(self):
        begun, door = [], threading.Event()

        def work():
            begun.append(1)
            door.wait(5)
            return "there"
        for _ in range(3):
            with self.assertRaises(server.Refused) as no:
                server.soon(("test", 1), work, .02)
            self.assertEqual(no.exception.status, 503)
        door.set()
        for _ in range(200):
            if not server.ONWAY:
                break
            time.sleep(.01)
        self.assertEqual((len(begun), server.ONWAY), (1, {}))
        self.assertEqual(server.soon(("test", 1), work, 2), "there")

        def tired():
            raise TimeoutError("they did not answer")
        with self.assertRaises(TimeoutError):  # it gave up by itself: that is an answer, too
            server.soon(("test", 2), tired, 2)

    def test_what_is_there_does_not_wait_and_what_nobody_wants_anymore_is_not_asked_for(self):
        self.addCleanup(overpass._down.clear)
        door, asked = threading.Event(), []

        def get(url, *_, **__):
            asked.append(url)
            door.wait(5)
            return None, b'{"elements": [1]}', None
        late = lambda: overpass.ask(get, "?")
        for k in range(6):  # two at a time are asked for, and the others stand in line
            with self.assertRaises(server.Refused):
                server.soon(("late", k), late, .01)
        t = time.time()
        self.assertEqual(server.soon(("there", 1), lambda: "there", 2), "there")
        self.assertLess(time.time() - t, .5)
        for k, job in list(server.ONWAY.items()):
            job.wanted -= 0 if k == ("late", 5) else 60  # only the last one is asked for again and again
        jobs = list(server.ONWAY.values())
        door.set()
        for job in jobs:
            job.exception(5)
        self.assertEqual(len(asked), 3, "the two that were on their way already, and the one that somebody still waits for")

    def test_a_page_that_says_sorry_is_not_the_fault_of_whoever_asked(self):
        self.addCleanup(overpass._down.clear)
        with self.assertRaises(OSError):
            overpass.ask(lambda *_, **__: (None, b"<html>The server is probably too busy</html>", None), "?")

    def test_the_four_parts_in_order_and_who_did_not_answer_is_asked_last(self):
        asked, (a, b) = [], server.NAIP

        def get(url, limit=0, data=None, patience=0, headers=None):
            service = url.split("?")[0]
            asked.append(service)
            if service == a:
                raise TimeoutError("busy")
            x0, y0, x1, y1 = (float(v) for v in urllib.parse.parse_qs(urllib.parse.urlparse(url).query)["bbox"][0].split(","))
            return url, b"\xff\xd8" + struct.pack("<2d", x0, y1) + bytes(20_000), {}
        real, server.get = server.get, get
        self.addCleanup(setattr, server, "get", real)
        self.addCleanup(server.TIRED.clear)
        got = server.from_above(4188, -8766)  # Chicago
        long = struct.unpack("<4I", got[4:20])
        self.assertEqual((got[:4], long, len(got)), (b"4JPG", (20_018,) * 4, 20 + sum(long)))
        corners = [struct.unpack("<2d", got[20 + k * 20_018 + 2:20 + k * 20_018 + 18]) for k in range(4)]
        self.assertTrue(corners[0][0] == corners[2][0] < corners[1][0] == corners[3][0] and corners[0][1] == corners[1][1] > corners[2][1] == corners[3][1], "northwest, northeast, southwest, southeast")
        self.assertIn(a, asked)
        asked.clear()
        server.from_above(4189, -8766)
        self.assertEqual(set(asked), {b}, "the other one is not even tried again")

    def test_a_slow_photo_does_not_hold_up_the_others_and_comes_only_once(self):
        now, most, asked, door = [0], [0], [], threading.Lock()

        def slow(row, col):
            with door:
                asked.append((row, col)); now[0] += 1; most[0] = max(most[0], now[0])
            time.sleep(0.05)
            with door:
                now[0] -= 1
            if col == COL + 9:
                raise server.Refused(502, "down")
            return b"\xff\xd8" + bytes(9)
        real, server.from_above = server.from_above, slow
        self.addCleanup(setattr, server, "from_above", real)
        self.addCleanup(server.LOST.clear)
        with ThreadPoolExecutor(12) as pool:
            got = list(pool.map(lambda c: server.aerial(ROW + 5, c), [COL + k % 6 for k in range(12)]))
        self.assertEqual({g[:2] for g in got}, {b"\xff\xd8"})
        self.assertEqual(sorted(asked), [(ROW + 5, COL + k) for k in range(6)], "each of them once")
        self.assertEqual(most[0], 3, "three at a time")
        for _ in range(3):
            with self.assertRaises(server.Refused):
                server.aerial(ROW + 5, COL + 9)
        self.assertEqual(asked.count((ROW + 5, COL + 9)), 1, "one that did not come is left alone for a moment")

    def test_the_ground_around_a_house_is_checked_and_what_was_read_before_that_is_read_again(self):
        self.answers = {server.OSM: {"elements": [way(1, box(LON, LAT), building="house"), way(2, box(LON + .0004, LAT), building="house")]}, server.FEMA: {"features": []}}
        server.square(ROW, COL)
        roof, g = {"x": -.5, "z": -.5, "s": .6, "nx": 4, "nz": 3, "u": .1, "h": "AAAAAAAAAAAAAAAA"}, {"x": -25, "z": -25, "s": 3, "nx": 2, "nz": 2, "v": "ZGRkZA=="}
        server.save(f"buildings/{ROW}_{COL}.scan.json", {"w1": roof})  # by the version before
        r = server.buildings(LAT, LON)
        self.assertEqual([r["new"][0], next(b for b in r["buildings"] if b["id"] == "w1")["scan"]], [[ROW, COL], roof])  # good enough until then
        server.put_scan({"row": ROW, "col": COL, "homes": {"w1": {**roof, "g": {**g, "evil": 1}}, "w2": {**roof, "g": {**g, "v": "<b>"}}}})
        r = server.buildings(LAT, LON)
        self.assertNotIn([ROW, COL], r["new"])
        self.assertEqual({b["id"]: b["scan"] for b in r["buildings"]}, {"w1": {**roof, "g": g}, "w2": roof})

    def test_what_the_page_found_out_is_checked_and_handed_back(self):
        self.answers = {server.OSM: {"elements": [way(1, box(LON, LAT), building="house"), way(2, box(LON + .0004, LAT), building="house")]}, server.FEMA: {"features": []}}
        self.assertEqual(server.buildings(LAT, LON)["new"][0], [ROW, COL])
        good = {"x": -.5, "z": -.5, "s": .6, "nx": 4, "nz": 3, "u": .1, "h": "AAAAAAAAAAAAAAAA"}
        r = server.put_scan({"row": ROW, "col": COL, "homes": {"w1": {**good, "evil": "<script>"}, "w2": {**good, "h": "<b>"}, "w9": good}})
        self.assertEqual(r["homes"], 1)
        r = server.buildings(LAT, LON)
        self.assertNotIn([ROW, COL], r["new"])
        self.assertEqual({b["id"]: b.get("scan") for b in r["buildings"]}, {"w1": good, "w2": None})

    def test_the_laser_knows_better_where_the_houses_of_the_government_stand(self):
        off = lambda k, dx=.00005, dy=-.00004: box(LON + .0004 * k + dx, LAT + dy)
        self.answers = {server.OSM: {"elements": [way(1, box(LON + .002, LAT), building="house")]}, server.FEMA: {"features": [structure(k, box(LON + .0004 * k, LAT), "Residential", "Single Family Dwelling", 7.5) for k in range(4)]}}
        server.buildings(LAT, LON)
        roof = {"x": -.5, "z": -.5, "s": .6, "nx": 4, "nz": 3, "u": .1, "h": "AAAAAAAAAAAAAAAA"}
        new, rings = "l4266510_-7379300", {"f0": off(0), "f1": off(1), "f1-1": off(1, .0002), "f2": [], "l4266510_-7379300": off(3, .0006)}
        r = server.put_scan({"row": ROW, "col": COL, "homes": {k: roof for k in ("f0", "f1-1", new, "f9")}, "rings": rings})
        self.assertEqual(r["homes"], 3)  # nobody knows an f9
        got = {b["id"]: b for b in server.buildings(LAT, LON)["buildings"]}
        self.assertEqual(set(got), {"w1", "f0", "f1", "f1-1", "f3", new})  # two houses in one outline are two now, and f2 was a shadow
        self.assertEqual([got["f0"]["ring"], got["f0"]["scan"], got["f0"]["kind"], got["f0"]["moved"]], [off(0), roof, "house", True])
        self.assertEqual([got["f1-1"]["ring"], got["f1-1"]["kind"], got[new]["ring"], got[new]["kind"]], [off(1, .0002), "house", off(3, .0006), ""])
        self.assertEqual([got[k]["ring"] for k in ("f3", "w1")], [box(LON + .0012, LAT)[:4], box(LON + .002, LAT)[:4]])
        self.assertNotIn("moved", got["f3"])

    def test_outlines_from_the_page_are_checked(self):
        self.answers = {server.OSM: {"elements": [way(1, box(LON, LAT), building="house")]}, server.FEMA: {"features": [structure(7, box(LON + .0004, LAT), "Residential", "Single Family Dwelling")]}}
        server.buildings(LAT, LON)
        good = box(LON + .0005, LAT)
        for rings in ({"f7": good[:3]}, {"f7": [[LON + 1, LAT]] * 5}, {"f7": [[LON, "1"]] * 5}, {"f7": "x"}, {"<b>": good}, {"l1_1<": good}, {"f8": good}, {"l4266510_-7379300": []}, [good], "x", {"f7": [[LON, LAT]] * 900}):
            server.put_scan({"row": ROW, "col": COL, "homes": {}, "rings": rings})
            self.assertEqual({b["id"]: b["ring"] for b in server.buildings(LAT, LON)["buildings"]}, {"w1": box(LON, LAT)[:4], "f7": box(LON + .0004, LAT)[:4]}, rings)

    def test_what_only_the_laser_saw_gives_way_at_the_border_of_two_squares(self):
        edge = COL / 100 + .01
        there = box(edge - .00012, LAT)  # by the list it stands on this side

        def get(url, limit=0, data=None, patience=0):
            east = f"{edge:.2f}" in urllib.parse.unquote(data.decode() if data else url).split(",")[1 if data else 0]
            return url, json.dumps({"elements": []} if data else {"features": [] if east else [structure(9, there, "Residential", "Single Family Dwelling")]}).encode()
        server.get = get
        server.buildings(LAT, edge)
        really, id = box(edge - .00002, LAT - .00003), "l4266502_-7378997"
        server.put_scan({"row": ROW, "col": COL, "homes": {}, "rings": {"f9": really}})
        server.put_scan({"row": ROW, "col": COL + 1, "homes": {}, "rings": {id: box(edge - .00003, LAT - .00003)}})  # the square next door has it on no list
        self.assertEqual([(b["id"], b["ring"]) for b in server.buildings(LAT, edge)["buildings"]], [("f9", really)])

    def test_the_trees_come_back_where_they_stand_and_only_in_whole_pieces(self):
        self.answers = {server.OSM: {"elements": [way(1, box(LON, LAT), building="house")]}, server.FEMA: {"features": []}}
        server.square(ROW, COL)
        u, v = round((LON - COL / 100) * 6_553_600), round((ROW / 100 + .01 - LAT) * 6_553_600)
        wood = base64.b64encode(struct.pack(">HHBBBB", u, v, 50, 34, 9, 2) + struct.pack(">HHBBBB", 60000, 60000, 40, 30, 5, 0)).decode()
        server.put_scan({"row": ROW, "col": COL, "homes": {}, "trees": wood})
        r = server.buildings(LAT, LON)
        self.assertNotIn([ROW, COL], r["new"])
        ((lon, lat, *rest),) = r["trees"]  # the other one is too far away
        self.assertLess(abs(lon - LON) + abs(lat - LAT), 1e-6)
        self.assertEqual(rest, [12.5, 3.4, 1.8, 2])
        for bad in (wood[:-4], "<script>", 7, wood + "!"):
            server.put_scan({"row": ROW, "col": COL, "homes": {}, "trees": bad})
            self.assertEqual(server.buildings(LAT, LON)["trees"], [])

    def test_parking_and_what_else_stands_around(self):
        node = lambda id, x, y, **tags: {"type": "node", "id": id, "lon": x, "lat": y, "tags": {k.replace("_", ":") if k == "generator_source" else k: v for k, v in tags.items()}}
        line = [[LON - 0.001, LAT], [LON, LAT], [LON + 0.001, LAT]]
        self.answers = {server.OSM: {"elements": [
            way(1, box(LON, LAT), building="yes"),
            {"type": "way", "id": 2, "geometry": geo(box(LON + 0.0003, LAT, 0.0006, 0.0004)), "tags": {"amenity": "parking"}},
            {"type": "way", "id": 3, "geometry": geo(box(LON - 0.0009, LAT, 0.0006, 0.0004)), "tags": {"amenity": "parking", "parking": "underground"}},
            {"type": "way", "id": 4, "geometry": geo([[LON + 0.0004, LAT + 0.0002], [LON + 0.0008, LAT + 0.0002]]), "tags": {"service": "parking_aisle"}},
            {"type": "way", "id": 5, "geometry": geo(line), "tags": {"power": "line"}},
            {"type": "way", "id": 6, "geometry": geo(box(LON + 0.0011, LAT + 0.0002, 0.0002, 0.00015)), "tags": {"man_made": "water_tower", "height": "41 m"}},
            node(7, LON, LAT, power="tower", height="38"), node(8, LON + 0.0005, LAT - 0.0004, power="pole"), node(9, LON, LAT + 0.0007, man_made="flagpole"),
            node(10, LON + 0.0002, LAT - 0.0006, highway="crossing"), node(11, LON - 0.0004, LAT - 0.0006, generator_source="wind"), node(12, LON + 0.0011, LAT, man_made="storage_tank", location="underground")]}, server.FEMA: {"features": []}}
        r = server.buildings(LAT, LON)
        self.assertEqual([b["id"] for b in r["buildings"]], ["w1"])
        self.assertEqual(len(r["lots"]), 1, "nobody sees the cars below the ground")
        self.assertEqual(len(r["lots"][0]["ring"]), 4)
        self.assertEqual(r["lots"][0]["aisles"], [[[round(LON + 0.0004, 7), round(LAT + 0.0002, 7)], [round(LON + 0.0008, 7), round(LAT + 0.0002, 7)]]])
        by = {x["kind"]: x for x in r["things"]}
        self.assertEqual(sorted(by), ["flagpole", "pole", "pylon", "turbine", "water"])
        self.assertEqual((by["pylon"]["h"], by["pylon"]["way"]), (38, 90), "its arms stand across the line, and that goes east")
        self.assertEqual(by["water"]["h"], 41)
        self.assertAlmostEqual(by["water"]["r"], math.sqrt(16.4 * 16.6 / math.pi), delta=0.4)
        self.assertNotIn("way", by["pole"])
        self.assertEqual(server.buildings(LAT, LON)["things"], r["things"], "the second time they come from here")
        self.assertEqual(sum(u.startswith(server.OSM) for u in self.asked), 1)


if __name__ == "__main__":
    unittest.main()
