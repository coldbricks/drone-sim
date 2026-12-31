"""What the map without Google is made of: python -m unittest discover -s test -p "test_*.py" """
import base64
import json
import os
import sys
import tempfile
import threading
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
sys.dont_write_bytecode = True
import openmap

PNG, JPG = b"\x89PNG\r\n\x1a\n" + b"x" * 40, b"\xff\xd8\xff\xe0" + b"x" * 40


class Squares(unittest.TestCase):
    def setUp(self):
        self.room = tempfile.TemporaryDirectory()
        self.folder, self.asked = Path(self.room.name), []

    def tearDown(self):
        self.room.cleanup()

    def get(self, url, limit=0, data=None, patience=0):
        self.asked.append(url)
        return url, PNG if url.endswith(".png") else JPG, {}

    def test_each_square_is_asked_for_once(self):
        for _ in range(3):
            data, mime = openmap.square("photo", 16, 19340, 24167, self.get, self.folder)
            self.assertEqual((data, mime), (JPG, "image/jpeg"))
        self.assertEqual(self.asked, ["https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/16/24167/19340"])
        self.assertEqual(openmap.square("high", 15, 9670, 12083, self.get, self.folder)[1], "image/png")

    def test_only_squares_that_exist(self):
        for kind, z, x, y in (("photo", 17, 0, 0), ("high", 16, 0, 0), ("photo", 3, 8, 0), ("photo", 3, 0, -1), ("../../key", 5, 0, 0), ("photo", 2, 0, 0)):
            with self.assertRaises(ValueError):
                openmap.square(kind, z, x, y, self.get, self.folder)
        self.assertEqual(self.asked, [])

    def test_an_error_page_is_not_kept(self):
        with self.assertRaises(ValueError):
            openmap.square("photo", 16, 1, 1, lambda *a: ("", b"<html>sorry</html>", {}), self.folder)
        self.assertEqual(openmap.square("photo", 16, 1, 1, self.get, self.folder)[0], JPG)

    def test_many_at_once_leave_no_half_files(self):
        threads = [threading.Thread(target=openmap.square, args=("photo", 16, 5, 6, self.get, self.folder)) for _ in range(20)]
        [t.start() for t in threads]
        [t.join() for t in threads]
        self.assertEqual([f.name for f in (self.folder / "photo" / "16").iterdir()], ["5_6.jpg"])


class Sea(unittest.TestCase):
    def test_four_corners_and_each_only_once(self):
        kept, asked = {}, []

        def get(url, *_):
            asked.append(url)
            lat, lon = (float(p.split("=")[1]) for p in url.split("?")[1].split("&"))
            return url, json.dumps({"geoidHeight": -30 + lat / 100 + lon / 1000}).encode(), {}
        load, save = lambda name, other: json.loads(json.dumps(kept.get(name, other))), lambda name, v: kept.update({name: v})
        a = openmap.sea(42.65, -73.75, get, load, save)
        self.assertEqual(a["at"], [42, -74])
        self.assertEqual(a["sea"], [-29.654, -29.653, -29.644, -29.643])
        openmap.sea(42.1, -73.1, get, load, save)
        self.assertEqual(len(asked), 4)
        openmap.sea(42.1, -72.9, get, load, save)
        self.assertEqual(len(asked), 6)
        with self.assertRaises(ValueError):
            openmap.sea(91, 0, get, load, save)


class Skyline(unittest.TestCase):
    def test_large_and_high_ones_with_the_height_the_laser_saw(self):
        with tempfile.TemporaryDirectory() as room:
            os.environ["DRONE_SIM_DATA"] = room
            import server
            was, server.DATA = server.DATA, Path(room)
            try:
                (Path(room) / "buildings").mkdir()
                ring = lambda d: [[-73.755, 42.655], [-73.755 + d, 42.655], [-73.755 + d, 42.655 - d], [-73.755, 42.655 - d]]
                homes = [{"id": "a", "ring": ring(.0001), "kind": "house", "h": 6, "floors": 2, "from": 0}, {"id": "b", "ring": ring(.001), "kind": "works", "h": 6, "floors": None, "from": 0}, {"id": "c", "ring": ring(.0002), "kind": "office", "h": None, "floors": None, "from": 0}]
                server.save("buildings/4265_-7376.json", {"homes": homes, "version": 3})
                server.save("buildings/4265_-7376.scan.json", {"version": 4, "c": {"h": base64.b64encode(bytes([255, 0, 60, 60, 60, 60, 60, 60])).decode(), "u": 0.5}})
                got = server.skyline(4265, -7376)
                self.assertEqual([(b["id"], b["h"]) for b in got], [("b", 6), ("c", 30.0)])
                self.assertEqual(server.skyline(4266, -7376), [])
                self.assertIs(server.skyline(4265, -7376), got)
                (Path(room) / "buildings/4267_-7376.json").write_text('[{"id": "w1"}]', encoding="utf8")  # that is how they looked a long time ago
                self.assertEqual(server.skyline(4267, -7376), [])
            finally:
                server.DATA = was


if __name__ == "__main__":
    unittest.main()
