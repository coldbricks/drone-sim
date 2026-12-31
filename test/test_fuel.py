"""Which roof is the one over the pumps: python -m unittest discover -s test -p "test_*.py" """
import base64
import json
import math
import sys
import threading
import time
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
sys.dont_write_bytecode = True
import fuel

LAT, LON = 41.7501, -89.8501


def box(id, east, north, long, wide, high=None, flat=1.0, **more):
    """A building so many meters beside the station. high: what the laser saw, flat: how much of the roof lies at that height."""
    kx = 111_320 * math.cos(math.radians(LAT))
    ring = [[LON + (east + x * long / 2) / kx, LAT + (north + y * wide / 2) / 110_950] for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    b = {"id": id, "ring": ring, "kind": "office", "h": None, "floors": None, **more}
    if high:
        n = 100
        b["scan"] = {"u": 0.1, "h": base64.b64encode(bytes(round(10 * high) if i < flat * n else 14 + i % 30 for i in range(n))).decode()}
    return b


SHOP = box("w1", 0, 22, 20, 15, 4.2, name="Food Mart")


class Roof(unittest.TestCase):
    def marks(self, *homes, name="STEWART'S SHOP #1"):
        return fuel.mark(homes, [[LAT, LON, name]])

    def test_the_slim_flat_one_and_not_the_shop(self):
        self.assertEqual(self.marks(box("f2", 0, 0, 27, 7, 5.1), SHOP), {"f2": "STEWART'S SHOP #1"})

    def test_cars_and_pumps_seen_under_its_edges_do_not_matter(self):
        self.assertIn("f2", self.marks(box("f2", 0, 0, 27, 7, 5.1, flat=0.67), SHOP))

    def test_no_house_no_tower_and_nothing_low(self):
        for b in (box("f2", 0, 0, 14, 9, 5.5, flat=0.25), box("f2", 0, 0, 27, 7, 9.5), box("f2", 0, 0, 27, 7, 3.1), box("w2", 0, 0, 27, 7, 5.1, kind="house"), box("w2", 0, 0, 27, 7, 5.1, floors=3), box("w2", 0, 0, 27, 7, 5.1, name="Dunkin'")):
            self.assertEqual(self.marks(b, SHOP), {}, b)

    def test_not_without_a_shop_and_not_far_away(self):
        self.assertEqual(self.marks(box("f2", 0, 0, 27, 7, 5.1)), {})
        self.assertEqual(self.marks(box("f2", 90, 0, 27, 7, 5.1), box("w1", 90, 22, 20, 15, 4.2)), {})

    def test_before_the_laser_was_read_only_what_carries_the_name(self):
        self.assertEqual(self.marks(box("w2", 0, 0, 20, 9), SHOP), {"w2": "STEWART'S SHOP #1"} if fuel.good(box("w2", 0, 0, 20, 9), fuel.shape(box("w2", 0, 0, 20, 9)["ring"])) >= 1.4 else {})
        self.assertIn("w2", self.marks(box("w2", 0, 0, 20, 9, name="Sunoco"), SHOP))

    def test_two_lists_that_contradict_each_other(self):
        self.assertEqual(self.marks(box("w2", 0, 0, 15, 8, 5.1), box("f3", 1, 0, 42, 15.5, 5.1, flat=0.3), SHOP), {})


class List(unittest.TestCase):
    ROWS = [{"Name": "SUNOCO  #7", "Latitude": LAT, "Longitude": LON, "Open_USTs": 3}, {"Name": "ST. MARY HOSPITAL", "Latitude": LAT, "Longitude": LON, "Open_USTs": 2}, {"Name": "GULF", "Latitude": LAT, "Longitude": LON, "Open_USTs": 0}]

    def setUp(self):
        self.kept, self.asked = {}, []
        fuel._rest.clear(), fuel._asking.clear()

    def load(self, name, other):
        return json.loads(json.dumps(self.kept.get(name, other)))

    def save(self, name, value):
        self.kept[name] = value

    def test_only_those_that_sell_fuel_and_page_by_page(self):
        def get(url, limit=0):
            self.asked.append(url)
            first = "resultOffset=0" in url
            return url, json.dumps({"features": [{"attributes": a} for a in (self.ROWS[:2] if first else self.ROWS[2:])], **({"exceededTransferLimit": True} if first else {})}).encode()
        out, more = fuel.around(LAT, LON, 0.002, 0.002, get, self.load, self.save)
        self.assertEqual((out, more), ([[LAT, LON, "SUNOCO #7"]], False))
        self.assertEqual(len(self.asked), 2)
        fuel.around(LAT, LON, 0.002, 0.002, get, self.load, self.save)
        self.assertEqual(len(self.asked), 2)  # kept

    def test_nobody_waits_for_it(self):
        go = threading.Event()

        def get(url, limit=0):
            self.asked.append(url)
            go.wait(5)
            return url, json.dumps({"features": [{"attributes": a} for a in self.ROWS]}).encode()
        t = time.time()
        self.assertEqual(fuel.around(LAT, LON, 0.002, 0.002, get, self.load, self.save), ([], True))
        self.assertLess(time.time() - t, 1.5)
        go.set()
        time.sleep(0.2)
        self.assertEqual(fuel.around(LAT, LON, 0.002, 0.002, get, self.load, self.save)[0], [[LAT, LON, "SUNOCO #7"]])
        self.assertEqual(len(self.asked), 1)

    def test_when_it_does_not_answer_it_is_left_alone(self):
        def get(url, limit=0):
            self.asked.append(url)
            raise OSError("no")
        for _ in range(4):
            self.assertEqual(fuel.around(LAT, LON, 0.002, 0.002, get, self.load, self.save)[0], [])
        self.assertEqual(len(self.asked), 1)


if __name__ == "__main__":
    unittest.main()
