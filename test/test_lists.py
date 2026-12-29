"""The lists of buildings, the laser scans and the photos, without the net: what the public services answer is made up here."""
import base64, json, os, struct, sys, tempfile, unittest
from pathlib import Path

TMP = tempfile.TemporaryDirectory()
os.environ["DRONE_SIM_DATA"] = TMP.name
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import server  # noqa: E402

ROW, COL, LAT, LON = 4266, -7380, 42.665, -73.795
box = lambda x, y, w=0.0001, h=0.0001: [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]
geo = lambda ring: [{"lon": x, "lat": y} for x, y in ring]


def way(id, ring, **tags):  # building_levels: a tag with a colon
    return {"type": "way", "id": id, "geometry": geo(ring), "tags": {k if k == "min_height" else k.replace("_", ":"): v for k, v in tags.items()}}


def structure(id, ring, cls, use, height=None):
    return {"properties": {"BUILD_ID": id, "HEIGHT": height, "OCC_CLS": cls, "PRIM_OCC": use}, "geometry": {"type": "Polygon", "coordinates": [ring]}}


class Lists(unittest.TestCase):
    def setUp(self):
        self.asked, self.answers, self.get = [], {}, server.get

        def get(url, limit=0, data=None, patience=0):
            self.asked.append(url)
            for start, answer in self.answers.items():
                if url.startswith(start):
                    if isinstance(answer, Exception):
                        raise answer
                    return url, answer if isinstance(answer, bytes) else json.dumps(answer).encode()
            raise OSError("no net")
        server.get = get
        for f in Path(TMP.name).rglob("*.j*"):
            f.unlink()

    def tearDown(self):
        server.get = self.get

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

    def test_one_list_alone_is_not_kept(self):
        self.answers = {server.OSM: {"elements": [way(1, box(LON, LAT), building="house")]}}
        self.assertEqual(len(server.square(ROW, COL)), 1)
        self.assertFalse((Path(TMP.name) / f"buildings/{ROW}_{COL}.json").exists())
        self.answers = {}
        with self.assertRaises(server.Refused):
            server.square(ROW, COL)

    def test_a_tower_gets_its_parts(self):
        self.answers = {server.OSM: {"elements": [way(1, box(LON, LAT, .0006, .0006), building="office"), way(2, box(LON + .0001, LAT + .0001, .0003, .0003), building_part="yes", height="90", min_height="12"), way(3, box(LON + .0001, LAT + .0001, .0003, .0003), building_part="roof", height="95")]}, server.FEMA: {"features": []}}
        (b,) = server.square(ROW, COL)
        self.assertEqual([(p["from"], p["to"]) for p in b["parts"]], [(12, 90)])
        self.assertEqual(b["h"], 90)

    def test_the_newest_scan_that_covers_the_spot(self):
        square = [box(LON - .1, LAT - .1, .2, .2)]
        self.answers = {server.SCAN_LIST: {"features": [{"properties": {"name": n}, "geometry": {"type": "Polygon", "coordinates": c}} for n, c in (("NY_Old_2008", square), ("NY_New_2_2018", square), ("NY_Elsewhere_2022", [box(LON + 3, LAT, .2, .2)]), ("NY_NoYear", square))]}}
        self.assertEqual(server.scans_at(LON, LAT), ["NY_New_2_2018", "NY_Old_2008", "NY_NoYear"])
        server.scans_at(LON, LAT)
        self.assertEqual(len(self.asked), 1)

    def test_only_whole_squares_that_were_asked_for_are_fetched(self):
        for f in (server.scan, server.aerial):
            with self.assertRaises(server.Refused):
                f(ROW, COL)
        self.assertEqual(self.asked, [])
        self.answers = {server.OSM: {"elements": [way(1, box(LON, LAT), building="house")]}, server.FEMA: {"features": []}, server.NYS: b"\xff\xd8" + bytes(70_000)}
        server.square(ROW, COL)
        self.assertEqual(server.aerial(ROW, COL)[:2], b"\xff\xd8")
        self.assertIn("-73.8004%2C42.6596%2C-73.7896%2C42.6704", self.asked[-1])  # the corners of the square, not of what one looks at
        before = len(self.asked)
        self.assertEqual(server.aerial(ROW, COL)[:2], b"\xff\xd8")
        self.assertEqual(len(self.asked), before)  # it is kept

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


if __name__ == "__main__":
    unittest.main()
