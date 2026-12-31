import unittest
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import storms

PNG = b"\x89PNG\r\n\x1a\n...."


class Storms(unittest.TestCase):
    def setUp(self):
        storms._kept.clear(); storms._failed.clear()
        self.asked, self.at, self.fails = [], 1000.0, False

    def get(self, url, limit, patience=0):
        self.asked.append(url)
        if self.fails:
            raise OSError("down")
        return url, PNG, {}

    def ask(self, row=21, col=-37):
        return storms.picture(row, col, self.get, lambda: self.at)

    def test_one_square_is_asked_for_once_in_three_minutes(self):
        self.assertEqual(self.ask(), PNG)
        self.assertIn("bbox=-74,42,-72,44&", self.asked[0])
        self.at += 100
        self.ask()
        self.assertEqual(len(self.asked), 1)
        self.at += 100
        self.ask()
        self.assertEqual(len(self.asked), 2)

    def test_when_nobody_answers_the_last_one_does_for_a_while(self):
        self.ask()
        self.at, self.fails = self.at + 200, True
        self.assertEqual(self.ask(), PNG)
        self.assertEqual(self.ask(), PNG)
        self.assertEqual(len(self.asked), 2)  # and it is left alone for a minute
        self.at += 1000
        with self.assertRaises(OSError):
            self.ask()

    def test_only_where_the_radars_look_and_only_pictures(self):
        for row, col in [(12, -20), (30, -37), (21, 3), (11, -37)]:
            with self.assertRaises(ValueError):
                self.ask(row, col)
        with self.assertRaises(OSError):
            storms.picture(21, -37, lambda *a, **k: ("", b"<ServiceException>", {}), lambda: self.at)


if __name__ == "__main__":
    unittest.main()
