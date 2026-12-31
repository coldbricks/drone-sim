"""What stands along the streets: what the public map says, and what is put there because it stands along every street in America."""
import json, math, sys, unittest
from array import array
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))
import curb

ROW, COL = 4270, -7380
W, S = COL / 100, ROW / 100
K = math.cos(math.radians(S)) * 111_320


def at(x, y):
    return [round(W + x / K, 7), round(S + y / curb.NORTH, 7)]


def street(id, pts, kind="residential", name="Oak Street", nodes=None, **more):
    return {"id": id, "kind": kind, "name": name, "pts": [at(*p) for p in pts], "nodes": nodes or [id * 100 + i for i in range(len(pts))], **more}


def house(id, x, y, w=11, d=9, **more):
    return {"id": f"w{id}", "kind": "house", "ring": [at(x - w / 2, y - d / 2), at(x + w / 2, y - d / 2), at(x + w / 2, y + d / 2), at(x - w / 2, y + d / 2)], "h": None, "floors": None, **more}


def meters(t):
    return (t[1] - W) * K, (t[2] - S) * curb.NORTH


# a street from the west to the east between two others, with houses on both sides
TOWN = [street(1, [(100, 300), (500, 300)], nodes=[11, 12]), street(2, [(100, 0), (100, 300), (100, 600)], "tertiary", "Main Street", nodes=[21, 11, 22]), street(3, [(500, 0), (500, 300), (500, 600)], "tertiary", "Elm Street", nodes=[31, 12, 32])]
HOUSES = [house(i, 130 + 30 * (i % 12), 300 + (24 if i < 12 else -24)) for i in range(24)]


class Lines(unittest.TestCase):
    def line(self, ways=TOWN, homes=HOUSES, have=()):
        d = curb.lines(ROW, COL, ways, homes, have)
        return d, [t for t in d["things"] if abs(meters(t)[1] - 300) < 12 and 108 < meters(t)[0] < 492]

    def test_a_street_has_poles_on_one_side(self):
        d, mine = self.line()
        self.assertGreaterEqual(len(mine), 9)
        self.assertEqual(len({math.copysign(1, meters(t)[1] - 300) for t in mine}), 1)
        x = sorted(meters(t)[0] for t in mine)
        for a, b in zip(x, x[1:]):
            self.assertTrue(30 < b - a < 46, b - a)
        for t in mine:
            self.assertTrue(4.4 < abs(meters(t)[1] - 300) < 7)
            self.assertIn(t[0], ("pole", "pole2", "pole3"))
            self.assertIn(t[3] % 180, (89, 90, 91), "they look along the street")
        self.assertTrue({"pole", "pole2", "pole3"} <= {t[0] for t in mine})

    def test_the_lamp_hangs_over_the_road(self):
        for t in self.line()[1]:
            to_road = math.copysign(1, 300 - meters(t)[1])  # +1: the road is north of it
            left = t[3] - 90  # the arm points to the left of where the pole looks
            self.assertGreater(math.cos(math.radians(left)) * to_road, 0.99)

    def test_wires_go_from_pole_to_pole(self):
        d, mine = self.line()
        spots = {(t[1], t[2]) for t in d["things"]}
        self.assertGreaterEqual(len(d["wires"]), len(mine) - 1)
        for a, b, c, e in d["wires"]:
            self.assertIn((a, b), spots)
            self.assertIn((c, e), spots)
            self.assertLess(math.hypot((a - c) * K, (b - e) * curb.NORTH), 83)

    def test_always_the_same(self):
        self.assertEqual(self.line()[0], self.line()[0])
        numbers = [t[4] for t in self.line()[0]["things"]]
        self.assertEqual(len(numbers), len(set(numbers)))

    def test_no_pole_stands_in_a_house_or_on_a_street(self):
        close = [house(90 + i, 130 + 30 * i, 300 + s * 8, 28, 6) for i in range(6) for s in (-1, 1)]
        d, mine = self.line(homes=HOUSES + close)
        self.assertFalse([t for t in mine if 116 < meters(t)[0] < 294], "a row of houses right at the curb")
        self.assertTrue(mine)
        roads = curb.Roads(W, S, TOWN)
        for t in d["things"]:
            far, *_, w, _ = roads.near(*meters(t))
            self.assertGreater(far, curb.width(w) / 2 + 0.8)

    def test_a_short_street_that_ends_somewhere_has_none(self):
        ways = [*TOWN, street(4, [(300, 300), (300, 420)], name="Ann Court", nodes=[12345, 41])]
        ways[0] = street(1, [(100, 300), (300, 300), (500, 300)], nodes=[11, 12345, 12])
        self.assertFalse([t for t in self.line(ways)[0]["things"] if 285 < meters(t)[0] < 315 and meters(t)[1] > 320])

    def test_tall_buildings_mean_steel_lamps_and_no_wires(self):
        tall = [house(i, 130 + 30 * (i % 12), 300 + (24 if i < 12 else -24), h=30) for i in range(24)]
        d, mine = self.line(homes=tall)
        self.assertEqual({t[0] for t in mine}, {"cobra"})
        self.assertEqual({math.copysign(1, meters(t)[1] - 300) for t in mine}, {1, -1}, "on both sides")
        for t in mine:
            self.assertGreater(math.cos(math.radians(t[3])) * (300 - meters(t)[1]), 0, "they look toward the road")

    def test_what_somebody_has_mapped_counts(self):
        lamps = [["lamp", *at(x, 306), 180, x] for x in range(110, 500, 30)]
        self.assertFalse([t for t in self.line(have=lamps)[1] if t[0] == "pole2"], "there are lamps already")
        poles = [["pole", *at(x, 306), 90, x] for x in range(110, 500, 30)]
        self.assertFalse(self.line(have=poles)[1])

    def test_only_in_america(self):
        far = [{**w, "pts": [[p[0] + 76.2, p[1] + 6] for p in w["pts"]]} for w in TOWN]
        self.assertEqual(curb.lines(ROW + 600, COL + 7620, far, [], ()), {"things": [], "wires": []})

    def test_the_square_next_door_has_the_other_half(self):
        ways = [street(1, [(400, 300), (1240, 300)], nodes=[11, 12]), street(2, [(400, 0), (400, 300), (400, 600)], nodes=[21, 11, 22]), street(3, [(1240, 0), (1240, 300), (1240, 600)], nodes=[31, 12, 32])]
        a, b = curb.lines(ROW, COL, ways, [], ()), curb.lines(ROW, COL + 1, ways, [], ())
        edge = W + 0.01
        self.assertTrue(all(t[1] < edge for t in a["things"]) and all(t[1] >= edge for t in b["things"]))
        self.assertTrue(any(q[0] < edge <= q[2] for q in a["wires"] + b["wires"]), "a wire goes over the border")


class Answers(unittest.TestCase):
    def test_what_a_node_means(self):
        roads = curb.Roads(W, S, TOWN)
        say = lambda **tags: curb.one({"lon": at(200, 306)[0], "lat": at(200, 306)[1], "id": 5, "tags": tags}, roads, {})
        self.assertEqual(say(emergency="fire_hydrant")[0][0], "hydrant")
        self.assertEqual(say(emergency="fire_hydrant")[0][3], 180, "it looks at the road")
        self.assertEqual(say(emergency="fire_hydrant", **{"fire_hydrant:type": "underground"}), [])
        self.assertEqual(say(amenity="bench", location="indoor"), [])
        self.assertEqual(say(amenity="post_box")[0][0], "mailbox")

    def test_directions(self):
        self.assertEqual([curb.direction(x) for x in ("90", "NW", "sw", "", None, "up")], [90, 315, 225, None, None, None])
        self.assertEqual([curb.way(*v) for v in ((0, 1), (1, 0), (0, -1), (-1, 0))], [0, 90, 180, 270])

    def test_heights(self):
        n = 256
        north = array("f", [100 + 50 * (1 - (j + 0.5) / n) for j in range(n) for _ in range(n)]).tobytes()
        got = curb.high([["pole", *at(300, 0), 0, 1], ["pole", *at(300, 555), 0, 2]], ROW, COL, lambda: north)
        self.assertAlmostEqual(got[0][5], 100 + 50 * (0 if ROW % 2 == 0 else 0.5), delta=0.4)
        self.assertGreater(got[1][5], got[0][5] + 10)
        self.assertIsNone(curb.high([["pole", *at(300, 0), 0, 1]], ROW, COL, lambda: array("f", [0] * n * n).tobytes())[0][5], "outside of the country nobody knows")

        def lost():
            raise OSError("no answer")

        self.assertIsNone(curb.high([["pole", *at(300, 0), 0, 1]], ROW, COL, lost)[0][5])

    def test_yards(self):
        out = curb.yards(ROW, COL, HOUSES, TOWN)
        boxes = [t for t in out if t[0] == "letterbox"]
        self.assertGreater(len(boxes), 12)
        for t in boxes:
            self.assertTrue(3.5 < abs(meters(t)[1] - 300) < 6 or abs(meters(t)[0] - 100) < 8 or abs(meters(t)[0] - 500) < 8)
        self.assertGreater(sum(t[0] == "cart" for t in curb.yards(ROW, COL, HOUSES, TOWN, True)), 3 * sum(t[0] == "cart" for t in out))

    def test_an_answer_is_kept(self):
        kept, asked = {}, []
        answer = {"elements": [{"type": "node", "id": 7, "lat": at(200, 306)[1], "lon": at(200, 306)[0], "tags": {"emergency": "fire_hydrant"}}]}

        def get(url, *a, **k):
            asked.append(url)
            return 200, json.dumps(answer).encode()

        curb._failed.clear()
        run = lambda: curb.square(ROW, COL, get, lambda n, e: kept.get(n, e), kept.__setitem__, lambda: TOWN, lambda: b"", HOUSES)
        first = run()
        self.assertTrue(any(t[0] == "hydrant" for t in first["things"]))
        self.assertTrue(any(t[0].startswith("pole") for t in first["things"]))
        n = len(asked)
        run()
        self.assertEqual(len(asked), n)
        curb._failed.clear()
        kept.clear()

        def lost(*a, **k):
            asked.append("lost")
            raise OSError("It hung up")

        for _ in range(2):  # then there is at least what stands along every street, and it says so
            now = curb.square(ROW, COL, lost, lambda n, e: kept.get(n, e), kept.__setitem__, lambda: TOWN, lambda: b"", HOUSES)
            self.assertTrue(now["later"] and now["wires"] and any(t[0].startswith("pole") for t in now["things"]))
        self.assertEqual(asked.count("lost"), len(curb.overpass.HOSTS), "each was asked once, and is left alone for a while")
        self.assertFalse(kept)
        self.assertNotIn("later", first)
        with self.assertRaises(ValueError):
            curb.square(99999, 0, get, lambda n, e: e, kept.__setitem__, lambda: [], lambda: b"")


if __name__ == "__main__":
    unittest.main()
