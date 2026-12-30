// Finds buildings in a laser scan, and draws the line around each of them. A roof is a smooth sheet with nothing under it, and a tree is not. Where nobody has drawn a building, the list of the government has one that a program found in an old photo, often with
// its shadow, or two houses as one: the laser knows better. Numbers in, numbers out: scan-worker.js feeds it.
import { areaOf, beside, cover, within } from './real.js';

export const CELL = 0.5;
const S = CELL, W = 2, LOW = 1.9, HIGH = 400; // meters: a cell; cells to each side in a piece of a roof; what is lower is a fence or a car
const FLAT = 0.16, FULL = 8, MOST = 0.8; // meters: so close to a plane are the points of a roof; so many of them a piece needs; and such a part of them has to be that close, the others are chimneys and branches
const GROWS = 6, SMALL = 14, STEP = 1.3; // cells: so far a roof goes on from what is smooth; square meters: what is smaller is no building; meters: a corner in a wall that is smaller is none

/** points: { n, x, z, h, last, fine }: places in steps of 1 / fine meters, heights over the ground in meters, and whether it is the last echo of its flash. soil: for every cell of CELL meters how many flashes met the ground there, row by row. Gives { found: [{ ring: [[x, z], ...], area, high, sheet: how much of it is smooth, turned(way): its outline with walls that run that way, if that fits }], dense: are there many points on a roof,
 *  seen(x, z, own): what the laser says about a spot: 1 the roof of number own, -1 the one of somebody else, up to 0.35 something high, down to -1 the ground or something low, whose(x, z): the number of the one there, or -1 }. */
export function footprints({ n, x: X, z: Z, h: H, last, fine = 1 }, wide, deep, soil) {
  const nx = Math.ceil(wide / S), nz = Math.ceil(deep / S), from = new Uint32Array(nx * nz + 1), top = new Float32Array(nx * nz).fill(-1), one = 1 / fine;
  const cell = (i) => { if ((last && !last[i]) || H[i] < 0.3 || H[i] > HIGH) return -1; const a = Math.floor(X[i] * one / S), b = Math.floor(Z[i] * one / S); return a < 0 || b < 0 || a >= nx || b >= nz ? -1 : b * nx + a; }; // not the first echo of two: that one went on through leaves
  for (let i = 0; i < n; i++) { const k = cell(i); if (k >= 0) { from[k + 1]++; if (H[i] > top[k]) top[k] = H[i]; } }
  for (let k = 0; k < nx * nz; k++) from[k + 1] += from[k];
  const list = new Uint32Array(from[nx * nz]), next = from.slice();
  for (let i = 0; i < n; i++) { const k = cell(i); if (k >= 0) list[next[k]++] = i; } // the points, cell by cell
  const lie = new Float32Array(nx * nz).fill(-1), sure = smooth({ X, Z, H, one, nx, nz, top, from, list, soil }, lie), sheet = sure.slice(), roof = sure.slice(), out = [], done = new Int32Array(nx * nz); // lie: how high the roof is there; done: the number of the building, from 1 on
  const low = lowest({ H, nx, nz, from, list, soil }), over = lie.slice();
  spread(roof, { nx, nz, top, from, list, soil, low, lie: over, H });
  close(roof, nx, nz, top, over);
  close(sure, nx, nz, top, lie);
  let met = 0, size = 0;
  for (let k = 0; k < nx * nz; k++) if (sheet[k]) { met += from[k + 1] - from[k]; size += S * S; }
  const by = Math.max(0, Math.min(0.5, 1.6 * Math.sqrt(size / Math.max(1, met)) - 0.65)); // meters: the last flash on a roof is not at its edge. Where they are far apart that makes a house too small
  const take = (cells, map, lie) => {
    const smoothly = cells.reduce((s, k) => s + sheet[k], 0) / cells.length;
    if (cells.length * S * S < SMALL || smoothly < 0.5 || stands(cells, map, lie, low, nx) < (smoothly > 0.85 ? 0.28 : 0.6)) return false; // trees and hedges may grow right next to what is certainly a roof
    const ring = outline(cells, nx, by);
    if (!ring) return false;
    const high = cells.map((k) => lie[k]).sort((a, b) => a - b);
    out.push({ ring, area: Math.abs(areaOf(ring)), high: high[Math.floor(high.length * 0.95)], sheet: smoothly, turned: (way) => outline(cells, nx, by, way) });
    for (const k of cells) done[k] = out.length;
    return true;
  };
  for (const cells of pieces(roof, nx, nz)) take(cells, roof, over);
  for (let k = 0; k < sure.length; k++) if (done[k]) sure[k] = 0;
  for (const cells of pieces(sure, nx, nz)) take(cells, sure, lie); // it ran on into a tree: then only what is surely a roof
  const near = (map) => { const sum = new Uint16Array(nx * nz); for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i; let s = 0; for (let v = -nx; v <= nx; v += nx) s += map[k + v - 1] + map[k + v] + map[k + v + 1]; sum[k] = s; } return sum; };
  const above = new Uint8Array(nx * nz), under = soil.slice();
  for (let k = 0; k < nx * nz; k++) for (let q = from[k]; q < from[k + 1]; q++) { const m = H[list[q]] < LOW ? under : above; if (m[k] < 255) m[k]++; }
  const up = near(above), down = near(under), seen = (x, z, own = -1) => {
    const a = Math.floor(x / S), b = Math.floor(z / S), k = b * nx + a;
    if (a < 0 || b < 0 || a >= nx || b >= nz) return 0;
    if (done[k]) return done[k] === own + 1 ? 1 : -1;
    const n = up[k] + down[k], v = n ? (up[k] - down[k]) / n : 0; // what the flashes around it met
    return !n ? -0.15 : v > 0 ? 0.35 * v : v;
  };
  return { found: out, seen, dense: met > 3 * size, whose: (x, z) => { const a = Math.floor(x / S), b = Math.floor(z / S); return a < 0 || b < 0 || a >= nx || b >= nz ? -1 : done[b * nx + a] - 1; } };
}

const REACH = 12; // meters: so far off are the outlines of the government, and a bit more for large ones
const middle = (p) => { let a = 0, x = 0, z = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const c = p[j][0] * p[i][1] - p[i][0] * p[j][1]; a += c; x += (p[j][0] + p[i][0]) * c; z += (p[j][1] + p[i][1]) * c; } return Math.abs(a) > 1e-6 ? [x / 3 / a, z / 3 / a] : p[0]; };
const moved = (p, dx, dz) => p.map(([x, z]) => [x + dx, z + dz]), bounds = (p) => { const X = p.map((c) => c[0]), Z = p.map((c) => c[1]); return [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)]; };
/** Which way the longest wall runs. */
const along = (p) => { let far = 0, way = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > far) { far = l; way = Math.atan2(b[1] - a[1], b[0] - a[0]); } }); return way; };
/** Spots all over an outline, a meter apart. */
const spots = (p, step = 1) => { const out = [], [x0, z0, x1, z1] = bounds(p); cover(p, 1e-9, [x0 + step / 2, z0 + step / 2, step, step], [0, 0, Math.ceil((x1 - x0) / step), Math.ceil((z1 - z0) / step)], (i, k, x, z) => out.push([x, z])); return out; };

/** Puts what the laser found and what is on the lists together. homes: [{ id, poly }], those from the list of the government have an id that begins with f. What people drew stays. Gives { rings: Map of id and outline, for those that lie somewhere else than the list says, or that are two, and with an empty one for those that are nothing but the shadow of a house;
 *  fresh: outlines of those that are on no list }. */
export function match(homes, { found, seen, whose, dense }) {
  const drawn = homes.filter((h) => h.id[0] !== 'f').map((h) => ({ poly: h.poly, box: bounds(h.poly) })), lists = homes.filter((h) => h.id[0] === 'f').map((h) => ({ ...h, box: bounds(h.poly), mid: middle(h.poly), area: Math.abs(areaOf(h.poly)), own: [] })), pairs = [], rings = new Map(), fresh = [];
  const left = found.map((f, k) => ({ ...f, k, box: bounds(f.ring), mid: middle(f.ring), spots: spots(f.ring) })).filter((f) => {
    const near = drawn.filter(({ box: b }) => b[0] < f.box[2] && b[2] > f.box[0] && b[1] < f.box[3] && b[3] > f.box[1]);
    f.on = near.length ? f.spots.filter(([x, z]) => near.some((h) => within(h.poly, x, z))).length / f.spots.length : 0;
    return f.on < 0.25;
  });
  for (const f of left) for (const h of lists) {
    const dx = f.mid[0] - h.mid[0], dz = f.mid[1] - h.mid[1], far = Math.hypot(dx, dz), reach = REACH + 0.25 * Math.sqrt(Math.max(h.area, f.area));
    if (far > reach + 0.7 * Math.sqrt(h.area)) continue;
    const under = f.spots.filter(([x, z]) => within(h.poly, x, z)).length / f.spots.length, same = far < reach ? alike(moved(h.poly, dx, dz), f.ring, 1) : 0;
    if (under > 0.3 || same > 0.45) pairs.push({ f, h, under, same, good: 0.6 * same + 0.6 * under - 0.02 * far });
  }
  for (const { f, h, under } of pairs.sort((a, b) => b.good - a.good)) { if (f.taken || (h.own.length && under < 0.5)) continue; f.taken = true; h.own.push(f); }
  const free = new Map(left.filter((f) => !f.taken).map((f) => [f.k, f]));
  for (const h of lists) { // on none of them: was it the shadow of the house next to it?
    if (h.own.length) continue;
    const all = spots(h.poly), at = all.map(([x, z]) => whose(x, z)), bare = all.filter(([x, z], i) => at[i] < 0 && seen(x, z) < -0.4).length, on = new Map(), [x0, z0, x1, z1] = h.box;
    for (const k of at) if (k >= 0) on.set(k, (on.get(k) ?? 0) + 1);
    for (const f of free.values()) if (!on.has(f.k) && f.box[0] < x1 + 3 && f.box[2] > x0 - 3 && f.box[1] < z1 + 3 && f.box[3] > z0 - 3 && h.poly.some(([x, z]) => beside(f.ring, x, z) < 3)) on.set(f.k, 0);
    const next = [...on].filter(([k]) => free.has(k)).sort((a, b) => b[1] - a[1])[0];
    if (next) { h.own.push(free.get(next[0])); h.ghost = true; free.get(next[0]).taken = true; free.delete(next[0]); } else if (bare > 0.6 * at.filter((k) => k < 0).length && [...on.values()].reduce((a, b) => a + b, 0) > 0.08 * all.length) rings.set(h.id, []); // and that one has its own number already
  }
  for (const h of lists) h.own.sort((a, b) => b.area - a.area).forEach((f, i) => { rings.set(i ? `${h.id}-${i}` : h.id, h.own.length > 1 || h.ghost ? f.ring : better(h, f, seen)); });
  for (const f of left) if (!f.taken && f.on < 0.08 && house(f, dense)) fresh.push(f.ring);
  return { rings, fresh };
}

/** Is it a building, even though it is on no list? Small ones have to look a lot like one: there are vans, trailers, hedges, and trees with a smooth crown. */
function house({ ring, area, high, sheet }, dense) {
  const sides = ring.map((p, i) => Math.hypot(p[0] - ring.at(i - 1)[0], p[1] - ring.at(i - 1)[1])), small = area < 60;
  return area >= 28 && sheet >= (small ? 0.8 : 0.7) + (dense ? 0.09 : 0) && high >= (small ? 3.1 : 2.5) && area / Math.max(...sides) >= 3.6 && 2 * area / sides.reduce((a, b) => a + b) >= (small ? 2.4 : 3.3);
}

/** The outline of the laser, or the one from the list moved to where it belongs: whichever explains better what the laser saw. Where the scan is thin the list often has the better shape. */
function better(h, f, seen) {
  const roof = f.spots.filter(([x, z]) => seen(x, z, f.k) === 1), good = (p, list) => (list.reduce((s, [x, z]) => s + seen(x, z, f.k), 0) - roof.filter(([x, z]) => !within(p, x, z)).length) / Math.max(1, roof.length);
  const all = spots(h.poly), [dx, dz] = [0, 1].map((k) => f.mid[k] - h.mid[k]), like = f.turned?.(along(h.poly));
  let best = good(f.ring, f.spots) + 0.06, ring = f.ring;
  if (like) { const g = good(like, spots(like)) + 0.11; if (g > best) { best = g; ring = f.ring = like; } } // the walls on the list run the right way, even where they stand in the wrong place
  for (const step of [1, 0.5]) { const [a, b] = ring === f.ring ? [dx, dz] : [ring[0][0] - h.poly[0][0], ring[0][1] - h.poly[0][1]]; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const u = a + i * step, v = b + j * step, p = moved(h.poly, u, v), g = good(p, moved(all, u, v)); if (g > best) { best = g; ring = p; } } }
  return ring;
}

/** The lowest a flash got in every cell, 0 where it met the ground, and -1 where none was. */
function lowest({ H, nx, nz, from, list, soil }) {
  const low = new Float32Array(nx * nz).fill(-1);
  for (let k = 0; k < nx * nz; k++) { if (soil[k]) { low[k] = 0; continue; } let h = Infinity; for (let q = from[k]; q < from[k + 1]; q++) h = Math.min(h, H[list[q]]); if (h < Infinity) low[k] = h; }
  return low;
}

/** Which cells belong to a smooth piece of a roof: most points of five by five cells lie on one plane, and next to none on the ground. Where a tree hangs over it they do not, but then nothing lies below that plane: a roof lets nothing through. lie: gets how high it is in every cell. */
function smooth({ X, Z, H, one, nx, nz, top, from, list, soil }, lie) {
  const roof = new Uint8Array(nx * nz), P = new Float64Array(3 * 400), K = new Uint32Array(400), good = new Uint8Array(400), first = new Uint16Array(25);
  let dice = 1;
  const fit = (m) => { // the plane closest to all good ones, [u, v, w]: u * x + v * z + w
    let sx = 0, sz = 0, sh = 0, xx = 0, xz = 0, zz = 0, xh = 0, zh = 0, n = 0;
    for (let q = 0; q < m; q++) if (good[q]) { sx += P[3 * q]; sz += P[3 * q + 1]; sh += P[3 * q + 2]; n++; }
    if (n < FULL) return null;
    sx /= n; sz /= n; sh /= n;
    for (let q = 0; q < m; q++) if (good[q]) { const x = P[3 * q] - sx, z = P[3 * q + 1] - sz, h = P[3 * q + 2] - sh; xx += x * x; xz += x * z; zz += z * z; xh += x * h; zh += z * h; }
    const d = xx * zz - xz * xz;
    if (d < 1e-3 * n) return null;
    const u = (xh * zz - zh * xz) / d, v = (zh * xx - xh * xz) / d;
    return [u, v, sh - u * sx - v * sz];
  };
  const below = (m) => { // the plane most points lie on, with next to none under it
    let cells = 0, best = 0, plane = null;
    for (let q = 0; q < m; q++) { if (q && K[q] === K[q - 1]) { if (P[3 * q + 2] < P[3 * first[cells - 1] + 2]) first[cells - 1] = q; } else first[cells++] = q; } // the lowest one of every cell: that is where the roof is
    if (cells < 6) return null;
    let least = 0, next = 1; // the two lowest of them
    for (let q = 1; q < cells; q++) { const h = P[3 * first[q] + 2]; if (h < P[3 * first[least] + 2]) { next = least; least = q; } else if (next === least || h < P[3 * first[next] + 2]) next = q; }
    const most = 0.09 * m;
    for (let round = 0; round < 16; round++) { // one of the lowest is always on it
      const a = 3 * first[round & 1 ? next : least]; dice = (dice * 16807) % 2147483647; const b = 3 * first[dice % cells]; dice = (dice * 16807) % 2147483647; const c = 3 * first[dice % cells], x1 = P[b] - P[a], z1 = P[b + 1] - P[a + 1], h1 = P[b + 2] - P[a + 2], x2 = P[c] - P[a], z2 = P[c + 1] - P[a + 1], h2 = P[c + 2] - P[a + 2], d = x1 * z2 - x2 * z1;
      if (Math.abs(d) < 0.6) continue;
      const u = (h1 * z2 - h2 * z1) / d, v = (x1 * h2 - x2 * h1) / d, w = P[a + 2] - u * P[a] - v * P[a + 1];
      if (u * u + v * v > 1.7) continue;
      let n = 0, under = 0;
      for (let q = 0; q < m && under <= most; q++) { const o = P[3 * q + 2] - w - u * P[3 * q] - v * P[3 * q + 1]; if (o < -FLAT) under++; else if (o < FLAT) n++; }
      if (under <= most && n - 4 * under > best) { best = n - 4 * under; plane = [u, v, w]; }
    }
    if (best < FULL || best < 0.3 * m) return null;
    for (let q = 0; q < m; q++) good[q] = Math.abs(P[3 * q + 2] - plane[2] - plane[0] * P[3 * q] - plane[1] * P[3 * q + 1]) < FLAT ? 1 : 0;
    return fit(m) ?? plane;
  };
  for (let j = W; j < nz - W; j++) for (let i = W; i < nx - W; i++) {
    const k0 = j * nx + i;
    if (top[k0] < LOW && top[k0 - 1] < LOW && top[k0 + 1] < LOW && top[k0 - nx] < LOW && top[k0 + nx] < LOW) continue;
    let m = 0, low = 0;
    for (let b = -W; b <= W; b++) for (let k = k0 + b * nx - W, end = k + 2 * W; k <= end; k++) {
      low += soil[k];
      for (let q = from[k]; q < from[k + 1] && m < 400; q++) { const p = list[q], h = H[p]; if (h < LOW) { low++; continue; } P[3 * m] = X[p] * one; P[3 * m + 1] = Z[p] * one; P[3 * m + 2] = h; K[m++] = k; }
    }
    if (m < FULL || low > 0.12 * m) continue;
    let plane = null, n = 0;
    good.fill(1, 0, m);
    const near = (far, [u, v, w]) => { n = 0; for (let q = 0; q < m; q++) n += good[q] = Math.abs(P[3 * q + 2] - w - u * P[3 * q] - v * P[3 * q + 1]) < far ? 1 : 0; };
    for (let round = 0; round < 3; round++) { // each time without what lies far off
      plane = fit(m);
      if (!plane) break;
      let off = 0, of = 0;
      for (let q = 0; q < m; q++) if (good[q]) { off += (P[3 * q + 2] - plane[2] - plane[0] * P[3 * q] - plane[1] * P[3 * q + 1]) ** 2; of++; }
      near(round < 2 ? Math.max(FLAT, 1.6 * Math.sqrt(off / of)) : FLAT, plane);
    }
    if (!plane || n < FULL || n < MOST * m || plane[0] ** 2 + plane[1] ** 2 > 3.2) { // steeper than 60 degrees: a wall, or a spruce
      plane = below(m);
      if (!plane) continue;
      near(FLAT, plane);
      let under = low;
      for (let q = 0; q < m; q++) if (P[3 * q + 2] < plane[2] + plane[0] * P[3 * q] + plane[1] * P[3 * q + 1] - FLAT) under++;
      if (n < FULL || n < 0.3 * m || under > 0.1 * n) continue;
    }
    const set = (k) => { roof[k] = 1; if (lie[k] < 0) lie[k] = Math.max(0.1, plane[2] + plane[0] * (k % nx + 0.5) * S + plane[1] * (Math.floor(k / nx) + 0.5) * S); };
    for (let q = 0; q < m; q++) if (good[q]) set(K[q]);
    for (let b = -1; b <= 1; b++) for (let k = k0 + b * nx - 1, end = k + 2; k <= end; k++) if (from[k] === from[k + 1]) set(k); // no flash met that cell, and the roof goes on
  }
  return roof;
}

/** A roof goes on where no flash comes down to the ground: over hips and dormers, and where the scan is thin. Through a tree in spring some always do, and what they meet there lies at all heights. */
function spread(roof, { H, nx, nz, top, from, list, soil, low, lie }) {
  const up = new Uint8Array(nx * nz), down = new Uint8Array(nx * nz), shut = new Uint8Array(nx * nz);
  for (let k = 0; k < nx * nz; k++) { let a = 0, b = soil[k]; for (let q = from[k]; q < from[k + 1]; q++) if (H[list[q]] < LOW) b++; else a++; up[k] = Math.min(255, a); down[k] = Math.min(255, b); }
  for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i; let a = 0, b = 0, h0 = Infinity, h1 = 0; for (let v = -nx; v <= nx; v += nx) for (let u = -1; u <= 1; u++) { const o = k + u + v; a += up[o]; b += down[o]; if (up[o]) { h0 = Math.min(h0, low[o]); h1 = Math.max(h1, top[o]); } } if (a > 1 && !b && h1 - h0 < 2.2) shut[k] = 1; }
  let edge = [];
  for (let k = nx; k < nx * (nz - 1); k++) if (roof[k]) edge.push(k);
  for (let round = 0; round < GROWS && edge.length; round++) { // so far from what is smooth, and in steps that are not too high
    const next = [];
    for (const k of edge) for (const d of [1, -1, nx, -nx]) { const o = k + d; if (!roof[o] && shut[o] && (top[o] < LOW || Math.abs(low[o] - lie[k]) < 1.6)) { roof[o] = 1; lie[o] = top[o] < LOW ? lie[k] : low[o]; next.push(o); } }
    edge = next;
  }
}

/** Fills what lies between: ridges, chimneys, and cells no flash has met. */
function close(roof, nx, nz, top, lie) {
  for (let round = 0; round < 3; round++) {
    const was = roof.slice(), need = round ? 5 : 4;
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i;
      if (was[k]) continue;
      const sum = was[k - 1] + was[k + 1] + was[k - nx] + was[k + nx] + was[k - nx - 1] + was[k - nx + 1] + was[k + nx - 1] + was[k + nx + 1];
      if (sum > need || (sum > 2 && top[k] > LOW && ((was[k - 1] && was[k + 1]) || (was[k - nx] && was[k + nx])))) { roof[k] = 1; let n = 0, s = 0; for (const d of [-1, 1, -nx, nx, -nx - 1, 1 - nx, nx - 1, nx + 1]) if (was[k + d]) { n++; s += lie[k + d]; } lie[k] = s / n; }
    }
  }
}

/** What hangs together. */
function* pieces(roof, nx, nz) {
  const seen = new Uint8Array(nx * nz);
  for (let s = 0; s < roof.length; s++) {
    if (!roof[s] || seen[s]) continue;
    const cells = [s];
    seen[s] = 1;
    for (let q = 0; q < cells.length; q++) for (const d of [1, -1, nx, -nx]) { const k = cells[q] + d; if (k >= 0 && k < roof.length && roof[k] && !seen[k]) { seen[k] = 1; cells.push(k); } }
    yield cells;
  }
}

/** Around how much of it is there a drop? A bank has none at its ends, and a hedge none toward the next tree. */
function stands(cells, roof, lie, low, nx) {
  let edge = 0, drop = 0;
  for (const k of cells) for (const d of [1, -1, nx, -nx]) {
    if (roof[k + d]) continue;
    let least = Infinity;
    for (let q = 1; q < 6; q++) { const h = low[k + d * q]; if (h >= 0 && h < least) least = h; }
    if (least === Infinity) continue; // nobody knows
    edge++;
    if (least < lie[k] - 1.4) drop++;
  }
  return drop / Math.max(1, edge);
}

/** An outline with only right angles, larger by so much on every side. */
function larger(p, by) {
  const s = Math.sign(areaOf(p)), out = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [s * (b[1] - a[1]) / l, -s * (b[0] - a[0]) / l]; };
  return p.map((b, i) => { const [u, v] = out(p.at(i - 1), b), [x, y] = out(b, p[(i + 1) % p.length]); return [b[0] + by * (u + x), b[1] + by * (v + y)]; });
}

/** Walls at right angles around some cells. by: so much farther out than their edge. way: see facing(). */
function outline(cells, nx, by = 0, way = undefined) {
  const own = new Set(cells), M = cells.map((k) => [(k % nx + 0.5) * S, (Math.floor(k / nx) + 0.5) * S]), edge = cells.filter((k) => [1, -1, nx, -nx].some((d) => !own.has(k + d))).map((k) => [(k % nx + 0.5) * S, (Math.floor(k / nx) + 0.5) * S]);
  const cx = M.reduce((s, p) => s + p[0], 0) / M.length, cz = M.reduce((s, p) => s + p[1], 0) / M.length, turn = facing(edge, cx, cz, way), c = Math.cos(turn), s = Math.sin(turn);
  const u = (p) => (p[0] - cx) * c + (p[1] - cz) * s, v = (p) => -(p[0] - cx) * s + (p[1] - cz) * c, back = ([a, b]) => [cx + a * c - b * s, cz + a * s + b * c];
  const U = edge.map(u), V = edge.map(v), u0 = Math.min(...U) - 1.5, v0 = Math.min(...V) - 1.5, w = Math.ceil((Math.max(...U) + 1.5 - u0) / S), h = Math.ceil((Math.max(...V) + 1.5 - v0) / S), grid = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const [x, z] = back([u0 + (i + 0.5) * S, v0 + (j + 0.5) * S]); if (own.has(Math.floor(z / S) * nx + Math.floor(x / S))) grid[j * w + i] = 1; }
  for (let round = 0; round < 2; round++) { // the edge is ragged: every cell does what most around it do
    const was = grid.slice();
    for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { let n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) n += was[(j + b) * w + i + a]; grid[j * w + i] = n > 4 ? 1 : 0; }
  }
  const line = around(grid, w, h);
  if (!line) return null;
  const square = steps(line.map(([a, b]) => [u0 + a * S, v0 + b * S]));
  return square && square.length > 3 && Math.abs(areaOf(square)) > SMALL * 0.8 ? larger(square, by).map(back) : null;
}

/** Which way its walls run: turned that way, most of the edge lies on few lines. way: what somebody else says, that counts as long as it is almost as good. */
function facing(edge, cx, cz, way) {
  let best = -1, turn = 0;
  const good = (a) => { const c = Math.cos(a), s = Math.sin(a), bins = new Map(); for (const [x, z] of edge) { const p = Math.round(((x - cx) * c + (z - cz) * s) / 0.4), q = 100000 + Math.round((-(x - cx) * s + (z - cz) * c) / 0.4); bins.set(p, (bins.get(p) ?? 0) + 1); bins.set(q, (bins.get(q) ?? 0) + 1); } let sum = 0; for (const n of bins.values()) sum += n * n; return sum; };
  for (let d = 0; d < 90; d += 2) { const g = good(d * Math.PI / 180); if (g > best) { best = g; turn = d; } }
  for (const d of [-1.5, -1, -0.5, 0.5, 1, 1.5].map((x) => turn + x)) { const g = good(d * Math.PI / 180); if (g > best) { best = g; turn = d; } }
  if (way !== undefined) {
    const about = ((way * 180 / Math.PI) % 90 + 90) % 90;
    let own = 0.82 * best;
    for (let d = about - 4; d <= about + 4; d++) { const g = good(d * Math.PI / 180); if (g > own) { own = g; turn = d; } }
  }
  return turn * Math.PI / 180;
}

/** The line around the largest piece of a grid, along the edges of its cells: only right angles. */
function around(grid, w, h) {
  let best = null;
  const seen = new Uint8Array(w * h);
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    if (!grid[j * w + i] || grid[(j - 1) * w + i] || seen[j * w + i]) continue; // the upper edge of something
    const line = [], is = (a, b) => a >= 0 && b >= 0 && a < w && b < h && grid[b * w + a];
    let x = i, y = j, d = 0, n = 0; // it runs along the upper edge to the right, with the cells on its right, until it is back there and runs the same way
    do {
      if (d === 0) seen[y * w + x] = 1;
      x += [1, 0, -1, 0][d]; y += [0, 1, 0, -1][d];
      const [ahead, side] = [[is(x, y), is(x, y - 1)], [is(x - 1, y), is(x, y)], [is(x - 1, y - 1), is(x - 1, y)], [is(x, y - 1), is(x - 1, y - 1)]][d];
      if (side && ahead) { line.push([x, y]); d = (d + 3) % 4; } else if (!ahead) { line.push([x, y]); d = (d + 1) % 4; }
    } while ((x !== i || y !== j || d !== 0) && n++ < 40000);
    if (line.length > 3 && (!best || Math.abs(areaOf(line)) > Math.abs(areaOf(best)))) best = line;
  }
  return best;
}

/** Takes the small steps out of a line that has only right angles: two walls that are almost in line become one, where most of them was. */
function steps(p) {
  p = p.map((q) => q.slice());
  for (let round = 0; round < 4000 && p.length > 4; round++) {
    let k = -1, least = STEP;
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], l = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]); if (l < least) { least = l; k = i; } }
    if (k < 0) break;
    const n = p.length, o = (i) => p[(k + i + n) % n], a = o(-1), b = o(0), c = o(1), d = o(2), across = Math.abs(b[0] - c[0]) > Math.abs(b[1] - c[1]) ? 0 : 1; // b to c is the small step, along this axis; a to b and c to d run the other way
    const first = Math.abs(a[1 - across] - b[1 - across]), next = Math.abs(d[1 - across] - c[1 - across]), same = (b[1 - across] - a[1 - across]) * (d[1 - across] - c[1 - across]) > 0;
    if (same) { const m = (b[across] * first + c[across] * next) / (first + next || 1); a[across] = m; d[across] = m; } else if (first < next) { c[1 - across] = a[1 - across]; } else { b[1 - across] = d[1 - across]; } // a bump or a notch: gone
    p = same ? p.filter((q) => q !== b && q !== c) : first < next ? p.filter((q) => q !== a && q !== b) : p.filter((q) => q !== c && q !== d);
    p = plain(p);
  }
  return p.length > 3 ? p : null;
}

/** Without corners in the middle of a wall, and without two in one spot. */
function plain(p) {
  for (let i = 0; i < p.length && p.length > 3;) {
    const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length];
    if ((Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(b[0] - c[0]) < 1e-6) || (Math.abs(a[1] - b[1]) < 1e-6 && Math.abs(b[1] - c[1]) < 1e-6) || (Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6)) { p.splice(i, 1); i = Math.max(0, i - 2); } else i++;
  }
  return p;
}

/** How much two outlines have in common, as a part of what both of them cover: 1 is the same. */
export function alike(p, q, step = 0.5) {
  const all = [...p, ...q], X = all.map((c) => c[0]), Z = all.map((c) => c[1]);
  let both = 0, any = 0;
  for (let z = Math.min(...Z) + step / 2; z < Math.max(...Z); z += step) for (let x = Math.min(...X) + step / 2; x < Math.max(...X); x += step) { const a = within(p, x, z), b = within(q, x, z); if (a || b) any++; if (a && b) both++; }
  return any ? both / any : 0;
}
