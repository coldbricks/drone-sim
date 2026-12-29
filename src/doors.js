// Where one gets into a house: the driveway in the aerial photo says which side looks to the street and where the garage is, and the laser scan how high the ground stands at every wall. So no door opens
// into a slope, no window looks into the ground, and where a door is higher than the lawn there are steps.
import { within } from './real.js';
import { above, gain, patch, surfaces } from './yard.js';
import { rest } from './slices.js';

const SIDE = 3, STEP = 0.19, DEEP = 0.29, LANDING = 1.1; // meters: how far around the house the ground counts, how high and how deep a step is, and the flat part in front of a door
export const DOOR = 0.95, GARAGES = [4.9, 2.6]; // how wide they are: for two cars, or for one
const between = (v, a, b) => Math.max(a, Math.min(b, v)), mean = (l) => l.reduce((a, b) => a + b, 0) / (l.length || 1);

/** The ground around a house in its own measure, a meter each. s: the plan (real.js), up(x, z): how high it is over the foot of the house, in meters from its first corner (yard.js). */
export function land(s, up) {
  const X = s.poly.map((p) => p[0]), Z = s.poly.map((p) => p[1]), x = Math.min(...X) - SIDE, z = Math.min(...Z) - SIDE, nx = Math.ceil(Math.max(...X) + SIDE - x) + 1, nz = Math.ceil(Math.max(...Z) + SIDE - z) + 1, v = new Float32Array(nx * nz), c = Math.cos(s.turn), n = Math.sin(s.turn);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const u = x + i, w = z + j; v[j * nx + i] = up(s.at[0] + u * c + w * n, s.at[1] + w * c - u * n); }
  return { x, z, nx, nz, v };
}

/** How high it is there. */
export function lies({ x, z, nx, nz, v }) {
  return (a, b) => {
    const u = between(a - x, 0, nx - 1.001), w = between(b - z, 0, nz - 1.001), i = Math.floor(u), j = Math.floor(w), e = u - i, f = w - j, o = j * nx + i;
    return (v[o] * (1 - e) + v[o + 1] * e) * (1 - f) + (v[o + nx] * (1 - e) + v[o + nx + 1] * e) * f;
  };
}

/** A spot at a wall { a, b, l }: t along it, far out of it. Out of a wall is to the left of its way. */
export function spot({ a, b, l }, t, far = 0) { const u = (b[0] - a[0]) / l, v = (b[1] - a[1]) / l; return [a[0] + u * t - v * far, a[1] + v * t + u * far]; }
const outward = ({ a, b, l }) => [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];

/** Where the driveway ends, by the aerial photo. h: the house as the lists know it, s: its plan, taken(x, z): is that a spot of another house? In meters from its first corner. Gives { front: the way out to the street, drive: { x, z, out, wide } or null } in the measure
 *  of the house, or null when the photo does not say. */
export async function approach(h, s, taken = () => false) {
  const look = await above(h, 21);
  if (!look) return null;
  const c = Math.cos(s.turn), n = Math.sin(s.turn), list = [], walls = s.poly.map((a, i) => { const b = s.poly[(i + 1) % s.poly.length]; return { a, b, l: Math.hypot(b[0] - a[0], b[1] - a[1]) }; });
  for (const [i, w] of walls.entries()) if (w.l > 2.4) for (let t = 0.6; t < w.l - 0.4; t += 0.8) for (let far = 1.7; far < 20; far += 1.1) {
    const r = rest();
    if (r) await r;
    const [u, v] = spot(w, t, far), x = s.at[0] + u * c + v * n, z = s.at[1] + v * c - u * n;
    if (within(s.poly, u, v) || taken(x, z)) break; // a roof is as smooth as a road
    list.push({ i, t, far, seen: patch(look, x, z) });
  }
  if (list.length < 20) return null;
  surfaces(list.map((e) => e.seen), gain(h.b.scan, look)).forEach((q, k) => { list[k].hard = q ? 1 - q.grass : 0; });
  return street(walls, list);
}

/** list: [{ i: which wall, t, far: where in front of it, hard: how much that looks like pavement }]. */
export function street(walls, list) {
  const all = [];
  for (const [i, w] of walls.entries()) {
    const near = list.filter((e) => e.i === i && e.far < 8.5);
    for (const wide of GARAGES) for (let t = 0.35; t < w.l - wide - 0.3; t += 0.4) {
      const in0 = near.filter((e) => e.t > t && e.t < t + wide), rows = Math.max(1, Math.floor(wide / 0.8)); // it has to go on for some meters, all of it
      if (in0.length < rows * 6) continue;
      const hard = mean(in0.map((e) => e.hard));
      if (hard > 0.6) all.push({ i, t, wide, good: hard + (wide > 4 ? 0.12 : 0) });
    }
  }
  let drive = null;
  if (all.length) { // the middle of where it fits best
    const top = all.reduce((a, b) => (b.good > a.good ? b : a)), same = all.filter((q) => q.i === top.i && q.wide === top.wide && q.good > top.good - 0.03 && Math.abs(q.t - top.t) < 3), w = walls[top.i], [x, z] = spot(w, mean(same.map((q) => q.t)) + top.wide / 2);
    drive = { x, z, out: outward(w), wide: top.wide };
  }
  if (drive) return { front: drive.out, drive };
  const ways = []; // without one: where a road is
  for (const [i, w] of walls.entries()) { const far = list.filter((e) => e.i === i && e.far > 6), out = outward(w); if (far.length < 8) continue; const same = ways.find((q) => q.out[0] * out[0] + q.out[1] * out[1] > 0.9); if (same) same.all.push(...far); else ways.push({ out, all: far }); }
  for (const q of ways) q.hard = mean(q.all.map((e) => e.hard));
  ways.sort((a, b) => b.hard - a.hard);
  return ways.length && ways[0].hard > 0.22 && ways[0].hard > 1.4 * mean(ways.slice(1).map((q) => q.hard)) ? { front: ways[0].out, drive: null } : null;
}

/** Where its doors are. walls: for every storey a list of { a, b, l }. Gives { entry: { f, w, at, x, z, out, high }, garage: { f, w, at, wide, x, z, out, high } }, each null if there is no place for it: f, w: which wall of which storey, at: how far along it,
 *  x, z: its middle, high: its sill over the foot of the house. */
export function doors({ base = 0.25, H, land: ground, way, kind }, walls) {
  const lie = ground ? lies(ground) : () => 0, out = { entry: null, garage: null }, level = (f) => base + f * H, place = (f, i, at, wide) => { const w = walls[f][i], [x, z] = spot(w, at + wide / 2); return { f, w: i, at, wide, x, z, out: outward(w), high: level(f) }; };
  if (kind === 'shed') return out;
  if (way?.drive) {
    let best = 0.8; // more than that nobody drives up into a garage
    for (const [f, all] of walls.entries()) for (const [i, w] of all.entries()) {
      const o = outward(w), dx = way.drive.x - w.a[0], dz = way.drive.z - w.a[1], t = dx * o[1] - dz * o[0], far = dx * o[0] + dz * o[1];
      if (o[0] * way.drive.out[0] + o[1] * way.drive.out[1] < 0.95 || Math.abs(far) > 0.6) continue;
      for (const wide of GARAGES) {
        if (wide > way.drive.wide || w.l < wide + 0.7) continue;
        const at = between(t - wide / 2, 0.35, w.l - wide - 0.35), off = Math.max(...[0, 0.5, 1].map((k) => Math.abs(lie(...spot(w, at + wide * k, 0.8)) - level(f))));
        if (Math.abs(at + wide / 2 - t) < 2 && off < best) { best = off; out.garage = place(f, i, at, wide); }
        break;
      }
    }
  }
  let least = Infinity;
  for (const [f, all] of walls.entries()) for (const [i, w] of all.entries()) {
    const o = outward(w), side = way?.front ? 1 - (o[0] * way.front[0] + o[1] * way.front[1]) : 0, g = out.garage;
    if (w.l < 1.8) continue;
    for (let at = 0.4; at <= w.l - DOOR - 0.4; at += 0.2) {
      if (g && g.f === f && g.w === i && at < g.at + g.wide + 0.4 && at + DOOR > g.at - 0.4) continue;
      const up = level(f) - Math.max(lie(...spot(w, at, 0.6)), lie(...spot(w, at + DOOR, 0.6)));
      if (up < -0.12 || up > 1.75) continue;
      const cost = 0.9 * Math.abs(up - 0.2) + 2.5 * side + (g ? 0.04 * Math.hypot(spot(w, at)[0] - g.x, spot(w, at)[1] - g.z) : 0.04 * Math.abs(at - 0.42 * w.l) - (way?.front ? 0.05 : 0.3) * Math.min(w.l, 20)) + 0.1 * f;
      if (cost < least) { least = cost; out.entry = place(f, i, at, DOOR); }
    }
  }
  return out;
}

/** How high the ground stands at a hole in a wall over the floor of that storey. */
export function dug(lie, w, at, wide, floor) { return Math.max(...[0, 0.5, 1].map((k) => lie(...spot(w, at + wide * k, 0.5)))) - floor; }

/** The steps in front of a door: boxes { x, z, wide, deep, high } in the measure of the house, one behind the other, the first one is the landing. low: how high the ground is there. */
export function steps(entry, low) {
  const up = entry.high - 0.02 - low;
  if (up < 0.1) return [];
  const n = Math.max(1, Math.ceil(up / STEP)), list = [];
  for (let k = 0, far = 0; k < n; k++) { const deep = k ? DEEP : LANDING; list.push({ x: entry.x + entry.out[0] * (far + deep / 2), z: entry.z + entry.out[1] * (far + deep / 2), wide: 1.7, deep, high: low + up * (n - k) / n }); far += deep; }
  return list;
}

/** What the ground does for doors: in front of a garage it goes up or down to its floor, and where steps are it counts as high as they are. ramps: [{ x, z, out, half, high, long, flat }], high is over the same zero as h. Gives the new height of a spot, and how much of that is theirs. */
export function ramped(ramps, x, z, h) {
  for (const r of ramps) {
    const dx = x - r.x, dz = z - r.z, far = dx * r.out[0] + dz * r.out[1], side = Math.abs(dz * r.out[0] - dx * r.out[1]) - r.half;
    if (far < -0.75 || far > r.long || side > r.soft) continue; // a bit into the house, so its edge lies behind the wall
    const t = between((far - r.flat) / Math.max(0.01, r.long - r.flat), 0, 1), k = (r.soft > 0.1 ? 1 - t * t * (3 - 2 * t) : 1 - t) * (1 - between(side / r.soft, 0, 1));
    if (k > 0) h += (r.high - h) * k;
  }
  return h;
}

