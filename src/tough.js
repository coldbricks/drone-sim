// How a joint gives way. Brick, glass and wood tear after a hair. Steel buckles: a post that is hit folds over and hangs on. Concrete cracks as early as brick, but there are steel bars in it: a slab that broke still
// hangs on them, sags, and swings, until they are torn as well.
import { MADE } from './kit.js';

const { concrete, steel } = MADE;
/** How far, in meters, what is joined slips or opens before it is gone: brick, concrete, wood, steel, plastic, glass, stone, plaster, sheet, and what trees, earth and water are made of. */
export const GIVES = [0.012, 0.012, 0.02, 0.02, 0.02, 0.004, 0.012, 0.01, 0.02, 0.02, 0.02, 0.02, 0.02, 0.02];
/** Bars: how much of what a joint of concrete held they hold, pulled and sideways, and how far they stretch and slip out before they are gone. */
export const BARS = { pull: 0.1, shear: 0.06, give: 0.35 };
const FOLDS = 2.2, BENDS = 1.1, THIN = 0.3; // radians: a thin post folds over, a beam buckles
const PLATE = 0.06; // two of steel that meet across: bolts and welds

const turn = ([x, y, z, w], [a, b, c]) => { const e = 2 * (y * c - z * b), f = 2 * (z * a - x * c), g = 2 * (x * b - y * a); return [a + w * e + y * g - z * f, b + w * f + z * e - x * g, c + w * g + x * f - y * e]; };
/** Which way something long goes, and how thick it is there, or null for what is not long. */
export function long({ s, q = [0, 0, 0, 1] }, much = 1.35) {
  const k = s[0] > s[1] ? (s[0] > s[2] ? 0 : 2) : s[1] > s[2] ? 1 : 2, thick = Math.max(s[(k + 1) % 3], s[(k + 2) % 3]);
  return s[k] < much * thick ? null : { k, thick, way: turn(q, [0, 1, 2].map((i) => (i === k ? 1 : 0))) };
}
const along = (a, b) => Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);

/** One joint: a and b are the two things (b is null for the ground), g is the joint, n in it the way across as a sees it. Above 0: so many meters it gives, and holds on as strong as ever until it tears. Below 0: it cracks after a hair, and what is left are the bars, which give so far. */
export function gives(a, b, g) {
  const least = Math.min(GIVES[a.made], b ? GIVES[b.made] : 9);
  if (g.stiff || a.apart || b?.apart) return least; // that only keeps something from swaying
  if (a.made === concrete && b?.made === concrete) return -BARS.give;
  if (a.made !== steel || (b && b.made !== steel)) return least;
  const n = turn(a.q ?? [0, 0, 0, 1], g.n), x = long(a), y = b ? long(b) : x;
  if (!x || !y || along(x.way, y.way) < 0.9 || along(x.way, n) < 0.9) return b ? PLATE : least;
  const thick = Math.min(x.thick, y.thick);
  return Math.max(PLATE, thick * (thick < THIN ? FOLDS : BENDS)); // the side that is pulled gets longer by its thickness for every radian
}
