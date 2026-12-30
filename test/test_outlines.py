"""Two lists of the same buildings become one: what nobody has drawn yet stays, and nothing stands twice."""
import math
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import outlines
from outlines import LARGE, across, area_of, cut, inside, merge, spots_in

LAT, LON = 42.7, -73.8
K = 111_320 * math.cos(math.radians(LAT))


def at(x, y):
    return [LON + x / K, LAT + y / 110_950]


def box(x, y, w, d):
    return [at(x, y), at(x + w, y), at(x + w, y + d), at(x, y + d)]


def drawn(name, ring, **more):
    return {"id": name, "ring": ring, **more}


def seen(name, ring, h=8, kind="school", yards=()):
    return {"id": name, "ring": ring, "kind": kind, "h": h, "yards": list(yards)}


class Cutting(unittest.TestCase):
    def test_nothing_is_lost_and_corners_stay_where_they_were(self):
        one, = cut(box(0, 0, 60, 40), [])
        self.assertAlmostEqual(area_of(one["ring"]), 2400, delta=30)
        for corner in box(0, 0, 60, 40):
            self.assertLess(min(math.dist((p[0] * K, p[1] * 110_950), (corner[0] * K, corner[1] * 110_950)) for p in one["ring"]), 0.05)

    def test_what_is_drawn_already_is_cut_out(self):
        rest, = cut(box(0, 0, 80, 40), [box(-5, -5, 35, 50)])
        self.assertAlmostEqual(area_of(rest["ring"]), 50 * 40, delta=60)
        self.assertFalse(inside(*at(20, 20), rest["ring"]))
        self.assertTrue(inside(*at(55, 20), rest["ring"]))

    def test_one_in_the_middle_leaves_two_pieces_or_a_yard(self):
        two = cut(box(0, 0, 100, 30), [box(40, -5, 20, 40)])
        self.assertEqual(len(two), 2)
        around, = cut(box(0, 0, 80, 80), [box(30, 30, 20, 20)])
        self.assertEqual(len(around["yards"]), 1)
        self.assertAlmostEqual(area_of(around["yards"][0]), 400, delta=40)

    def test_two_outlines_that_do_not_quite_fit_leave_no_strip(self):
        self.assertEqual(cut(box(0, 0, 60, 40), [box(2, 1, 60, 40)]), [])

    def test_a_giant_does_not_take_the_computer_down(self):
        self.assertEqual(cut(box(0, 0, 3000, 3000), []), [])


class OneList(unittest.TestCase):
    def test_a_school_is_there_although_somebody_drew_the_shed_on_its_edge(self):
        shed, school = drawn("w1", box(-2, 10, 6, 5)), seen("f1", box(0, 0, 120, 60))
        out = merge([shed], [school])
        self.assertIn("f1", {b["id"] for b in out})
        self.assertAlmostEqual(area_of(next(b for b in out if b["id"] == "f1")["ring"]), 7200, delta=120)

    def test_the_wing_nobody_has_drawn_is_there_and_nothing_stands_twice(self):
        half, whole = drawn("w1", box(0, 0, 60, 50), floors=2), seen("f1", box(0, 0, 130, 50))
        out = merge([half], [whole])
        self.assertEqual({b["id"] for b in out}, {"w1", "f1"})
        wing = next(b for b in out if b["id"] == "f1")
        self.assertAlmostEqual(area_of(wing["ring"]), 70 * 50, delta=120)
        self.assertFalse(any(inside(*p, wing["ring"]) for p in spots_in(half["ring"], 7)))

    def test_the_same_house_a_little_to_the_side_is_the_same_house(self):
        out = merge([drawn("w1", box(0, 0, 14, 10))], [seen("f1", box(3, 2, 14, 10), 6, "house")])
        self.assertEqual([b["id"] for b in out], ["w1"])
        self.assertEqual(out[0]["use"], ("house", 6))

    def test_what_a_tower_stands_on_does_not_come_back(self):
        out = merge([drawn("w1", box(20, 20, 40, 40), h=160)], [seen("f1", box(0, 0, 100, 100), 12, "office")])
        self.assertEqual([b["id"] for b in out], ["w1"])

    def test_a_house_alone_among_houses_in_both_lists_is_a_tree(self):
        both = [(drawn(f"w{i}", box(30 * i, 0, 12, 10)), seen(f"f{i}", box(30 * i, 0, 12, 10), 6, "house")) for i in range(9)]
        out = merge([a for a, _ in both], [*(b for _, b in both), seen("f99", box(100, 40, 12, 10), 6, "house")])
        self.assertNotIn("f99", {b["id"] for b in out})
        out = merge([a for a, _ in both], [*(b for _, b in both), seen("f99", box(100, 40, 40, 30), 6)])
        self.assertIn("f99", {b["id"] for b in out}, "no tree is that large")

    def test_a_courtyard_of_the_other_list_stays_open(self):
        out = merge([], [seen("f1", box(0, 0, 90, 90), yards=[box(30, 30, 30, 30)])])
        self.assertEqual(len(out[0]["yards"]), 1)

    def test_what_is_drawn_beyond_the_border_counts_but_is_not_handed_out(self):
        there, large = drawn("w7", box(0, 0, 100, 50)), seen("f1", box(0, 0, 100, 50))
        self.assertEqual(merge([], [large], [there]), [])
        self.assertEqual([b["id"] for b in merge([], [large])], ["f1"])

    def test_only_large_ones_across_the_border_have_to_be_looked_at(self):
        south, west, north, east = *reversed(at(0, 0)), *reversed(at(500, 500))
        self.assertEqual(across([seen("f1", box(-4, 10, 10, 10)), seen("f2", box(50, 50, 40, 40))], south, west, north, east), [])
        one, = across([seen("f3", box(-20, 10, 60, 40))], south, west, north, east)
        self.assertLess(one[1], west)
        self.assertGreater(area_of(box(-20, 10, 60, 40)), LARGE)


if __name__ == "__main__":
    unittest.main()
