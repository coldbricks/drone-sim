// A row of bombs out of a big plane that comes over low: which way the row goes, where each of them is let go, and where the plane is meanwhile. Everything in meters and seconds; x and z are flat on the ground, y is up.
import { drops, gets } from './fall.js';

export const RUN = {
  many: 9, gap: 20, // so many bombs, and so far apart: each of them has its own cloud, and they walk down the whole street
  speed: 75, high: 150, push: 40, // how fast the plane is, how high over the middle of the row, and how fast the bombs leave it, downward
  first: 1.4, // when the first one goes
  close: 26, // none of them falls closer than that to the one who looks
};

/** So far does a row go to each side of its middle. */
export const half = ({ many, gap } = RUN) => (many - 1) / 2 * gap;
/** The spots of a row through a place. aim: [x, z], a: which way it goes, in radians. */
export function row([x, z], a, { many, gap } = RUN) { return Array.from({ length: many }, (_, k) => { const d = (k - (many - 1) / 2) * gap; return [x + d * Math.cos(a), z + d * Math.sin(a)]; }); }

/** The best way for it: where it hits the most, and across the picture if that is all the same. aim: what one looks at, eye: from where, [x, z] each. hits(x, z): what stands there, as a list of { id, worth }. Gives { a, spots, worth }. */
export function lane(aim, eye, hits, run = RUN) {
  const look = Math.atan2(aim[1] - eye[1], aim[0] - eye[0]), ways = Math.max(12, Math.round(Math.PI * half(run) / 10)); // from one way to the next its ends move on by about a house
  let best = null;
  for (let k = 0; k < ways; k++) {
    const a = look + Math.PI / 2 - k * Math.PI / ways, spots = row(aim, a, run), all = new Map();
    for (const [x, z] of spots) for (const { id, worth } of hits(x, z)) all.set(id, worth);
    const near = spots.filter(([x, z]) => Math.hypot(x - eye[0], z - eye[1]) < run.close).length, worth = [...all.values()].reduce((s, w) => s + w, 0) + 0.8 * Math.abs(Math.sin(a - look)) - 6 * near;
    if (!best || worth > best.worth + 1e-9) best = { a, spots, worth };
  }
  return best;
}

/** What a cluster bomb lays down: a long strip, as it still had its speed when it opened. STRIP is its row for lane(). */
export const STRIP = { many: 9, gap: 10, close: 26 };
/** Where the small ones come down, and how much earlier or later than the middle: it runs along the strip from one end to the other. mid: [x, z], a: which way, n: how many, long, wide: how far it goes to each end and each side. Gives a list of { x, z, late }. */
export function strip([x, z], a, { n, long, wide, roll }, luck = Math.random) {
  const c = Math.cos(a), s = Math.sin(a);
  return Array.from({ length: n }, (_, k) => { // as evenly as the seeds of a sunflower, and then a bit of luck
    const q = 2.39996 * k + 0.5 * luck(), far = Math.sqrt((k + 0.5) / n) * (0.88 + 0.24 * luck()), u = far * Math.cos(q), w = far * Math.sin(q);
    return { x: x + long * u * c - wide * w * s, z: z + long * u * s + wide * w * c, late: roll * u + 0.1 * (luck() - 0.5) };
  });
}

/** How long one falls from the plane down to a height y. top: how high the plane is. */
export const falls = (top, y, { push } = RUN) => drops(Math.max(0, top - y), -push);

/** Where the plane lets go of the one for a spot, and when, counted from the call. spot: [x, y, z], k: which one it is, top: how high the plane is, a: which way it goes. Gives { from, v, at, hit }. */
export function drop([x, y, z], k, top, a, run = RUN) {
  const { speed, push, gap, first } = run, long = falls(top, y, run), c = Math.cos(a), s = Math.sin(a), lead = speed * gets(long);
  return { from: [x - lead * c, top, z - lead * s], v: [speed * c, -push, speed * s], at: first + k * gap / speed, hit: first + k * gap / speed + long };
}

/** Where the plane is, seconds after the call: right over every spot when its bomb gets there, and a little ahead, as the air holds back the bomb but not the plane. mid: the middle of the row, [x, z], y: how high the ground is there. */
export function plane(t, [x, z], y, a, run = RUN) {
  const top = y + run.high, over = run.first + (run.many - 1) / 2 * run.gap / run.speed + gets(falls(top, y, run)), d = run.speed * (t - over);
  return { at: [x + d * Math.cos(a), top + 0.045 * Math.max(0, d) + (d > 0 ? 0.00012 * d * d : 0), z + d * Math.sin(a)], over, climb: d > 0 ? Math.min(9, 0.03 * d) : 0 }; // when it is through it climbs away
}
