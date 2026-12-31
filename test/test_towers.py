"""The FAA's list of towers: what becomes of a line of it, and that nobody asks twice."""
import json, sys, tempfile, time, unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))
import towers

LINE = {"OAS_Number": "17-000055 ", "Type_Code": "TOWER             ", "Lat_DD": "41.234167", "Long_DD": "-89.660833", "AGL": 372, "AMSL": 692, "Lighting": "R", "Marking": "P", "Quantity": "3", "Horizontal": "2"}


class Lines(unittest.TestCase):
    def test_a_line_becomes_meters(self):
        self.assertEqual(towers.row_of(LINE), ["17-000055", "TOWER", 41.234167, -89.660833, 113.4, 97.5, "R", "P", 3, 15])

    def test_what_is_no_tower_is_left_out(self):
        for wrong in ({"Type_Code": "BLDG"}, {"Type_Code": "UTILITY POLE"}, {"AGL": 30}, {"AGL": None}, {"AGL": 9000}, {"AMSL": -4000}, {"Lat_DD": "x"}, {"Lat_DD": "141.2"}):
            self.assertIsNone(towers.row_of({**LINE, **wrong}), wrong)

    def test_what_it_does_not_say_is_unknown(self):
        r = towers.row_of({**LINE, "Lighting": None, "Marking": " ", "Quantity": "", "Horizontal": None})
        self.assertEqual(r[6:], ["U", "U", 1, 400])

    def test_each_of_them_once_the_highest_first(self):
        low, high = {**LINE, "AGL": 100, "Lat_DD": "41.3"}, {**LINE, "OAS_Number": "17-9"}
        self.assertEqual([r[0] + str(r[4]) for r in towers.listed([{"attributes": a} for a in (low, LINE, high, {"Type_Code": "TOWER"})])], ["17-000055113.4", "17-00005530.5"])


class Squares(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.dir.cleanup)
        self.folder, self.asked, self.down = Path(self.dir.name) / "towers", [], False

    def get(self, url, *_, **__):
        self.asked.append(url)
        if self.down:
            raise OSError("no answer")
        return 200, json.dumps({"features": [{"attributes": LINE}]}).encode()

    def test_asked_once_and_only_for_a_large_square(self):
        first = towers.square(82, -180, self.get, self.folder)
        self.assertEqual(len(first["list"]), 1)
        self.assertEqual(towers.square(82, -180, self.get, self.folder), first)
        self.assertEqual(len(self.asked), 1)
        self.assertIn("geometry=-90.0000%2C41.0000%2C-89.5000%2C41.5000", self.asked[0])

    def test_an_old_list_is_better_than_none(self):
        towers.square(82, -180, self.get, self.folder)
        file = self.folder / "82_-180.json"
        d = json.loads(file.read_text(encoding="utf-8"))
        file.write_text(json.dumps({**d, "at": time.time() - 60 * 86400}), encoding="utf-8")
        self.down = True
        self.assertEqual(towers.square(82, -180, self.get, self.folder), {"list": d["list"], "old": True})
        with self.assertRaises(OSError):
            towers.square(80, -180, self.get, self.folder)

    def test_there_are_only_so_many_squares(self):
        for wrong in ((180, 0), (-181, 0), (0, 360), (0, -361)):
            with self.assertRaises(ValueError):
                towers.square(*wrong, self.get, self.folder)
        self.assertEqual(self.asked, [])


if __name__ == "__main__":
    unittest.main()
