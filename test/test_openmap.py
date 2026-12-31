"""What the map without Google is made of: python -m unittest discover -s test -p "test_*.py" """
import base64
import json
import os
import re
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
sys.dont_write_bytecode = True
import openmap

PNG, JPG = b"\x89PNG\r\n\x1a\n" + b"x" * 40, b"\xff\xd8\xff\xe0" + b"x" * 40_000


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
            data, mime = openmap.square("photos", 16, 4835, 6041, self.get, self.folder)
            self.assertEqual((data, mime), (JPG, "image/jpeg"))
        self.assertEqual(len(self.asked), 1)
        w, s, e, n = map(float, re.search(r"bbox=([^&]+)", self.asked[0])[1].split(","))
        self.assertAlmostEqual((w + openmap.HALF) / (e - w), 4835, 3)
        self.assertAlmostEqual((openmap.HALF - n) / (n - s), 6041, 3)
        self.assertAlmostEqual((e - w) / 1024, 2 * openmap.HALF / 2 ** 16 / 256, 6)  # as fine as the map is on that level
        self.asked.clear()
        self.assertEqual(openmap.square("high", 15, 9670, 12083, self.get, self.folder)[1], "image/png")

    def test_only_squares_that_exist(self):
        for kind, z, x, y in (("photos", 17, 0, 0), ("high", 16, 0, 0), ("photos", 3, 2, 0), ("photos", 3, 0, -1), ("../../key", 5, 0, 0), ("photos", 2, 0, 0)):
            with self.assertRaises(ValueError):
                openmap.square(kind, z, x, y, self.get, self.folder)
        self.assertEqual(self.asked, [])

    def test_an_error_page_is_not_kept(self):
        with self.assertRaises(ValueError):
            openmap.square("photos", 16, 1, 1, lambda *a: ("", b"<html>sorry</html>", {}), self.folder)
        self.assertEqual(openmap.square("photos", 16, 1, 1, self.get, self.folder)[0], JPG)

    def test_a_white_block_is_no_photo_and_is_asked_for_only_once(self):
        def white(url, *_):
            self.asked.append(url)
            return url, b"\xff\xd8" + bytes(29_297), {}
        for _ in range(3):
            with self.assertRaises(ValueError):
                openmap.square("photos", 16, 7, 7, white, self.folder)
        self.assertEqual(len(self.asked), 1)

    def test_one_that_hangs_is_asked_for_once_more(self):
        said = []

        def get(url, limit, data, patience):
            said.append(patience)
            if len(said) == 1:
                raise TimeoutError("hangs")
            return url, PNG, {}
        self.assertEqual(openmap.square("high", 15, 3, 3, get, self.folder)[0], PNG)
        self.assertEqual(said, list(openmap.PATIENCE["high"]))

        def gone(url, *_):
            said.append(0)
            raise OSError("404")
        said.clear()
        with self.assertRaises(OSError):
            openmap.square("high", 15, 3, 4, gone, self.folder)
        self.assertEqual(said, [0], "but not when it said no")

    def test_many_at_once_leave_no_half_files(self):
        threads = [threading.Thread(target=openmap.square, args=("photos", 16, 5, 6, self.get, self.folder)) for _ in range(20)]
        [t.start() for t in threads]
        [t.join() for t in threads]
        self.assertEqual([f.name for f in (self.folder / "photos" / "16").iterdir()], ["5_6.jpg"])


    def test_the_server_runs_ahead_coarse_things_first_and_only_what_is_not_there(self):
        lat, lon, slow = 41.234167, -89.660833, []
        many = openmap.ahead(lat, lon, self.get, self.folder, [(slow.append, 7)])
        self.settled()
        self.assertGreater(many, 150)
        self.assertEqual((len(self.asked), len(set(self.asked)), slow), (many, many, [7]))
        level = [int(re.search(r"/(\d+)/\d+/\d+\.png$", u)[1]) for u in self.asked if u.endswith(".png")]
        self.assertEqual({min(level), max(level)}, {10, 15})
        self.assertLess(sum(level[:40]) / 40, sum(level[-40:]) / 40, "what is seen from afar comes first")
        self.assertEqual(openmap.ahead(lat, lon, self.get, self.folder), 0, "and nothing twice")

    def test_who_goes_somewhere_else_does_not_wait_for_the_first_place(self):
        door, asked = threading.Event(), []

        def get(url, *_):
            asked.append(url)
            door.wait(5)
            return url, PNG if url.endswith(".png") else JPG, {}
        openmap.ahead(41.2, -89.6, get, self.folder)
        openmap.ahead(31.2, -99.6, get, self.folder)
        door.set()
        self.settled()
        first = {f"/{z}/{x}/{y}.png" for z in range(10, 16) for x, y in openmap.around(41.2, -89.6, z, 3)}
        self.assertLess(sum(any(u.endswith(f) for f in first) for u in asked), 40)
        self.assertGreater(len(asked), 150)

    def settled(self):
        for pool in (openmap.POOL, openmap.SLOW):
            for f in [pool.submit(lambda: time.sleep(0.01)) for _ in range(40)]:
                f.result()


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


class Geoid(unittest.TestCase):
    def test_alaska_and_hawaii_have_the_older_model(self):
        self.assertNotIn("model", openmap.geoid(42, -90))
        self.assertNotIn("model", openmap.geoid(18, -67))  # Puerto Rico has the new one
        for lat, lon in ((61, -151), (21, -158)):
            self.assertTrue(openmap.geoid(lat, lon).endswith("&model=13"))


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
