// Real buildings: the lists on the server know the outline of a house, how high it is and what it is for. From that this builds everything one cannot see
// from outside: floors, columns, stairs, rooms, and walls in the way such houses are built. Google's picture stays in front of it until something
// breaks. Nothing in here comes from Google: only the outlines (OpenStreetMap, FEMA's USA Structures) and what is usual for a building of that kind.
import { aisles, minster } from './church.js';
import { doors, dug, lies, spot } from './doors.js';
import { LANDMARKS, egg, facesOut, landmark } from './landmarks.js';
import { canopy, overPumps } from './fuel.js';
import { circle, tank, vat } from './tanks.js';
import { build } from './vehicles.js';
import { cap, BACK, FURNITURE, chimney, dice, framed, joists, lean, trusses } from './house.js';
import { Kit, MADE, SKIN, kit } from './kit.js';
import { joined, level, shaded, over, paints, roofs, spots, strips } from './roof.js';
import { span } from './spans.js';
import { tiers } from './tiers.js';
import { fitted, laser } from './fitted.js';

const { concrete, wood, steel, glass, brick, plaster, sheet, stone } = MADE;
const BUDGET = 9000; // so many pieces at most per part of a building
const LONGEST = 5.5; // the physics looks for what touches in its cells, and takes anything longer for something else
const paint = (tint, m = plaster, more = {}) => ({ m, skin: SKIN.paint, tint, ...more });

// ------------------------------------------------ outlines

const cross2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
export const areaOf = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
/** Is a spot inside an outline? */
export const within = (p, x, z) => { let hit = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [c, d] = p[j]; if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) hit = !hit; } return hit; };
/** How far a spot is from the line of an outline. */
export const beside = (p, x, z) => { let best = Infinity; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[j], [c, d] = p[i], l = (c - a) ** 2 + (d - b) ** 2, t = l ? Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / l)) : 0, u = x - a - t * (c - a), v = z - b - t * (d - b); best = Math.min(best, u * u + v * v); } return Math.sqrt(best); };
/** within() for many spots, of which whole rows have the same z: it goes along the walls only once for each row. A school has a hundred corners. */
export function rows(p) {
  const known = new Map();
  return (x, z) => {
    let l = known.get(z);
    if (!l) { l = []; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [c, d] = p[j]; if ((b > z) !== (d > z)) l.push((c - a) * (z - b) / (d - b) + a); } known.set(z, l); }
    let hit = false;
    for (const v of l) if (x < v) hit = !hit;
    return hit;
  };
}
/** The spot on an outline that is closest to another spot. */
export const onto = (p, x, z) => { let best = Infinity, at = [x, z]; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[j], [c, d] = p[i], l = (c - a) ** 2 + (d - b) ** 2, t = l ? Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / l)) : 0, u = a + t * (c - a), v = b + t * (d - b), far = Math.hypot(x - u, z - v); if (far < best) { best = far; at = [u, v]; } } return at; };
/** How far apart two outlines are, if neither lies in the other: where they are closest one of them always has a corner. */
export const apart = (p, q) => Math.min(...p.map(([x, z]) => beside(q, x, z)), ...q.map(([x, z]) => beside(p, x, z)));
/** Which cells of a grid an outline covers: f(i, k, x, z, far) for each whose middle lies inside of it (far is 0) or less than rim outside, row by row. at: [x, z] the middle of cell (0, 0) and how far apart they are, box: only cells i0 to i1 and k0 to k1.
 *  The same as within() and beside() for every one of them, but it goes along the walls: a school has a hundred corners and stands on ten thousand cells. */
export function cover(p, rim, [x0, z0, dx, dz], [i0, k0, i1, k1], f) {
  const w = i1 - i0 + 1, h = k1 - k0 + 1, E = 1e-6;
  if (w < 1 || h < 1) return;
  const far = new Float64Array(w * h).fill(Infinity), cuts = Array.from({ length: h }, () => []), one = (v) => (v > 0 ? (v < 1 ? v : 1) : 0);
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[j], [c, d] = p[i], u = c - a, v = d - b, l = u * u + v * v;
    for (let k = Math.max(k0, Math.ceil((Math.min(b, d) - rim - z0) / dz - E)), last = Math.min(k1, Math.floor((Math.max(b, d) + rim - z0) / dz + E)); k <= last; k++) {
      const z = z0 + k * dz, o = (k - k0) * w - i0, s = v ? a + u * one((z - rim - b) / v) : a, t = v ? a + u * one((z + rim - b) / v) : c; // so much of the wall can be close to this row
      if ((d > z) !== (b > z)) cuts[k - k0].push((a - c) * (z - d) / (b - d) + c);
      for (let q = Math.max(i0, Math.ceil((Math.min(s, t) - rim - x0) / dx - E)), end = Math.min(i1, Math.floor((Math.max(s, t) + rim - x0) / dx + E)); q <= end; q++) {
        const x = x0 + q * dx, m = l ? one(((x - a) * u + (z - b) * v) / l) : 0, e = x - a - m * u, g = z - b - m * v, r = e * e + g * g;
        if (r < far[o + q]) far[o + q] = r;
      }
    }
  }
  for (let k = 0; k < h; k++) {
    const row = cuts[k].sort((a, b) => a - b), z = z0 + (k + k0) * dz;
    for (let q = 0, past = 0; q < w; q++) {
      const x = x0 + (q + i0) * dx;
      while (past < row.length && row[past] <= x) past++;
      const d = (row.length - past) % 2 ? 0 : Math.sqrt(far[k * w + q]);
      if (d < rim) f(q + i0, k + k0, x, z, d);
    }
  }
}

/** The same, but only the cells outside of it, less than rim from the wall. What lies inside costs nothing. */
export function fringe(p, rim, [x0, z0, dx, dz], [i0, k0, i1, k1], f) {
  const w = i1 - i0 + 1, h = k1 - k0 + 1, E = 1e-6;
  if (w < 1 || h < 1) return;
  const far = new Float32Array(w * h), some = [], cuts = Array.from({ length: h }, () => []), one = (v) => (v > 0 ? (v < 1 ? v : 1) : 0); // far: one more than how far it is, squared
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[j], [c, d] = p[i], u = c - a, v = d - b, l = u * u + v * v;
    for (let k = Math.max(k0, Math.ceil((Math.min(b, d) - rim - z0) / dz - E)), last = Math.min(k1, Math.floor((Math.max(b, d) + rim - z0) / dz + E)); k <= last; k++) {
      const z = z0 + k * dz, o = (k - k0) * w - i0, s = v ? a + u * one((z - rim - b) / v) : a, t = v ? a + u * one((z + rim - b) / v) : c;
      if ((d > z) !== (b > z)) cuts[k - k0].push((a - c) * (z - d) / (b - d) + c);
      for (let q = Math.max(i0, Math.ceil((Math.min(s, t) - rim - x0) / dx - E)), end = Math.min(i1, Math.floor((Math.max(s, t) + rim - x0) / dx + E)); q <= end; q++) {
        const x = x0 + q * dx, m = l ? one(((x - a) * u + (z - b) * v) / l) : 0, e = x - a - m * u, g = z - b - m * v, r = e * e + g * g + 1, was = far[o + q];
        if (r >= rim * rim + 1) continue;
        if (!was) some.push(o + q);
        if (!was || r < was) far[o + q] = r;
      }
    }
  }
  for (const c of some) {
    const q = c % w, k = (c - q) / w, x = x0 + (q + i0) * dx;
    let past = 0;
    for (const u of cuts[k]) if (u > x) past++;
    if (past % 2 === 0) f(q + i0, k + k0, x, z0 + (k + k0) * dz, Math.sqrt(Math.max(0, far[c] - 1)));
  }
}

/** Without corners that are none: never farther than `off` from where the line really runs (Douglas and Peucker), and without edges too short to matter. */
function tidy(p, least = 0.7, off = 0.25) {
  const n = p.length, far = (a, b, c) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return l ? Math.abs(cross2(a, b, c)) / l : Math.hypot(c[0] - a[0], c[1] - a[1]); }, keep = new Uint8Array(n);
  let one = 0, two = 0;
  p.forEach((a, i) => { if (Math.hypot(a[0] - p[0][0], a[1] - p[0][1]) > Math.hypot(p[one][0] - p[0][0], p[one][1] - p[0][1])) one = i; });
  p.forEach((a, i) => { if (Math.hypot(a[0] - p[one][0], a[1] - p[one][1]) > Math.hypot(p[two][0] - p[one][0], p[two][1] - p[one][1])) two = i; });
  keep[one] = keep[two] = 1;
  const part = (a, b) => { let best = off, at = -1; for (let i = (a + 1) % n; i !== b; i = (i + 1) % n) { const d = far(p[a], p[b], p[i]); if (d > best) { best = d; at = i; } } if (at >= 0) { keep[at] = 1; part(a, at); part(at, b); } };
  if (one !== two) { part(one, two); part(two, one); }
  let q = p.filter((_, i) => keep[i]).map((x) => [...x]);
  for (let again = true; again && q.length > 4;) {
    again = false;
    for (let i = 0; i < q.length && q.length > 4; i++) {
      const b = q[i], c = q[(i + 1) % q.length];
      if (Math.hypot(b[0] - c[0], b[1] - c[1]) >= least) continue;
      const m = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
      if (i + 1 < q.length) q.splice(i, 2, m); else { q.pop(); q[0] = m; }
      again = true;
      break;
    }
  }
  return q;
}

/** Which way a building stands: the right angles that fit its walls best. */
function facing(p) {
  let c = 0, s = 0;
  p.forEach((a, i) => { const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = 4 * Math.atan2(b[1] - a[1], b[0] - a[0]); c += l * Math.cos(t); s += l * Math.sin(t); });
  return Math.atan2(s, c) / 4;
}

/** Walls that are nearly at right angles become exactly so, as long as nothing moves farther than `most`. */
function square(p, tilt = 0.16, most = 0.5) {
  const n = p.length, out = p.map((x) => [...x]), loose = new Set();
  for (let again = true; again;) { // walls that would have to move too far stay slanted
    again = false;
    const root = [0, 1].map(() => p.map((_, i) => i)), top = (r, i) => { while (r[i] !== i) i = r[i]; return i; };
    p.forEach((a, i) => { const j = (i + 1) % n, b = p[j], dx = Math.abs(b[0] - a[0]), dz = Math.abs(b[1] - a[1]); if (loose.has(i)) return; if (dz < tilt * dx && dz < 2 * most) root[1][top(root[1], i)] = top(root[1], j); else if (dx < tilt * dz && dx < 2 * most) root[0][top(root[0], i)] = top(root[0], j); });
    for (const k of [0, 1]) { const sum = new Map(); p.forEach((a, i) => { const r = top(root[k], i), s = sum.get(r) ?? [0, 0]; s[0] += a[k]; s[1]++; sum.set(r, s); }); p.forEach((_, i) => { const s = sum.get(top(root[k], i)); out[i][k] = s[0] / s[1]; }); }
    const bad = p.findIndex((a, i) => Math.hypot(out[i][0] - a[0], out[i][1] - a[1]) > most);
    if (bad >= 0) { for (const i of [bad, (bad + n - 1) % n]) if (!loose.has(i)) { loose.add(i); again = true; } if (!again) return p; }
  }
  return out;
}

/** A tall house needs its real corners, and not one for every bay window: each of them costs a post in every storey, and all the floors get cut at it. So many at most: the shortest walls go first, and the longer one of their neighbors goes on in its line. */
export function plainer(p, most) {
  let q = p.map((x) => [...x]);
  const line = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l]; };
  while (q.length > most) {
    const n = q.length, at = (k) => q[(k + n) % n];
    let i = 0, least = Infinity;
    for (let k = 0; k < n; k++) { const l = line(at(k), at(k + 1))[2]; if (l < least) { least = l; i = k; } }
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], u = line(a, b), v = line(c, d), same = u[0] * v[0] + u[1] * v[1], put = (k, x) => { q[(k + n) % n] = x; };
    let gone = [i, (i + 1) % n];
    if (same > 0.9) { // a step: both walls go on in one line
      if (u[2] >= v[2]) { const t = (d[0] - a[0]) * u[0] + (d[1] - a[1]) * u[1]; put(i + 2, [a[0] + t * u[0], a[1] + t * u[1]]); } else { const t = (a[0] - d[0]) * v[0] + (a[1] - d[1]) * v[1]; put(i - 1, [d[0] + t * v[0], d[1] + t * v[1]]); }
    } else if (same > -0.9) { // a corner that is cut off: where the two walls would meet, if that is close
      const k = u[0] * v[1] - u[1] * v[0], m = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2], w = ((c[0] - a[0]) * v[1] - (c[1] - a[1]) * v[0]) / (k || 1), x = [a[0] + w * u[0], a[1] + w * u[1]];
      put(i, Math.abs(k) > 0.2 && Math.hypot(x[0] - m[0], x[1] - m[1]) < 1.5 * least + 1 ? x : m);
      gone = [(i + 1) % n];
    } // and what only sticks out, or in, goes as a whole
    const left = q.filter((_, k) => !gone.includes(k)), next = tidy(left, 0.3, 0.15);
    q = next.length < 4 ? left : next;
    if (q.length < 5) break;
  }
  return Math.abs(areaOf(q)) > 0.8 * Math.abs(areaOf(p)) && Math.abs(areaOf(q)) < 1.2 * Math.abs(areaOf(p)) ? q : p;
}

/** The same outline, d meters further in. */
function inset(p, d) {
  const n = p.length, line = p.map((a, i) => { const b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return { a: [a[0] + u[1] * d, a[1] - u[0] * d], u }; });
  return p.map((b, i) => { const s = line[(i + n - 1) % n], t = line[i], k = s.u[0] * t.u[1] - s.u[1] * t.u[0]; if (Math.abs(k) < 0.05) return [...t.a]; const w = ((t.a[0] - s.a[0]) * t.u[1] - (t.a[1] - s.a[1]) * t.u[0]) / k; return [s.a[0] + s.u[0] * w, s.a[1] + s.u[1] * w]; });
}

/** The walls along an outline, t thick, so that they meet at the corners without getting into each other. posts: what goes into square outer corners, as [x, z, along x, along z of one side]; otherwise one wall runs on to the end there. */
function sides(p, t, posts = null) {
  const n = p.length, way = p.map((a, i) => { const b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }), long = p.map((a, i) => { const b = p[(i + 1) % n]; return Math.hypot(b[0] - a[0], b[1] - a[1]); });
  const corner = p.map((b, i) => { const u = way[(i + n - 1) % n], v = way[i], out = u[0] * v[1] - u[1] * v[0] < 0, square = out && Math.abs(u[0] * v[0] + u[1] * v[1]) < 0.3 && Math.min(long[i], long[(i + n - 1) % n]) > 2.5 * t; if (posts && square) posts.push([b[0] + (v[0] - u[0]) * t / 2, b[1] + (v[1] - u[1]) * t / 2, v[0], v[1]]); else if (posts && !out) posts.push([b[0] + (u[0] + u[1]) * t / 2, b[1] + (u[1] - u[0]) * t / 2, v[0], v[1]]); return { out, post: posts && square }; });
  return p.map((a, i) => {
    const b = p[(i + 1) % n], u = way[i], c = corner[i], d = corner[(i + 1) % n], from = c.out ? t : 0, to = d.post ? t : d.out || posts ? 0 : -t;
    return { a: [a[0] + u[0] * from, a[1] + u[1] * from], b: [b[0] - u[0] * to, b[1] - u[1] * to], l: long[i] - from - to, i };
  }).filter((s) => s.l > 0.25);
}

/** The largest upright rectangles that fit into an outline, one after the other: [x0, z0, x1, z1]. */
function rectangles(p, most = 4, least = 7, thin = 2, box = null) { // box: only what lies in there
  const lines = (k) => [...new Set([...p.map((a) => Math.round(a[k] * 20) / 20), ...(box ? [box[k], box[k + 2]].map((v) => Math.round(v * 20) / 20) : [])])].filter((v) => !box || (v > box[k] - 0.03 && v < box[k + 2] + 0.03)).sort((a, b) => a - b), X = lines(0), Z = lines(1), out = [];
  const free = Z.slice(1).map((_, j) => X.slice(1).map((_, i) => within(p, (X[i] + X[i + 1]) / 2, (Z[j] + Z[j + 1]) / 2)));
  while (out.length < most) {
    let best = null;
    for (let j = 0; j < free.length; j++) for (let i = 0; i < free[j].length; i++) if (free[j][i]) for (let w = free[j].length, h = j; h < free.length; h++) {
      let k = i;
      while (k < w && free[h][k]) k++;
      w = k;
      if (w <= i) break;
      const a = X[w] - X[i], b = Z[h + 1] - Z[j];
      if (Math.min(a, b) >= thin && a * b > (best?.a ?? least)) best = { a: a * b, i, j, w, h };
    }
    if (!best) break;
    for (let h = best.j; h <= best.h; h++) for (let k = best.i; k < best.w; k++) free[h][k] = false;
    out.push([X[best.i], Z[best.j], X[best.w], Z[best.h + 1]]);
  }
  return out;
}

/** Pieces of a floor that fill an outline: [x, z, w, d], none larger than c. What sticks out over a slanted wall is cut shorter. box: only what lies in there. */
function tiles(p, c, box = null) {
  const lines = (k) => { const v = [...new Set(p.map((a) => Math.round(a[k] * 50) / 50)), ...(box ? [box[k], box[k + 2]] : [])].sort((a, b) => a - b), out = [v[0]]; for (const x of v.slice(1)) { if (x - out.at(-1) < Math.max(0.5, 0.3 * c) && x !== v.at(-1)) continue; const from = out.at(-1), n = Math.max(1, Math.ceil((x - from) / c - 0.02)); for (let i = 1; i <= n; i++) out.push(from + (x - from) * i / n); } return out; }, X = lines(0), Z = lines(1), out = [];
  const at = new Map(), cells = [], W = X.length, has = rows(p); // which piece lies in which field of the grid, and the other way round
  let i0 = 1, i1 = W;
  if (box) { while (i0 < W && (X[i0 - 1] + X[i0]) / 2 < box[0]) i0++; while (i1 > i0 && (X[i1 - 2] + X[i1 - 1]) / 2 > box[2]) i1--; } // only these lie in the box
  for (let j = 1; j < Z.length; j++) if (!box || ((Z[j - 1] + Z[j]) / 2 >= box[1] && (Z[j - 1] + Z[j]) / 2 <= box[3])) for (let i = i0; i < i1; i++) {
    let a = X[i - 1], b = Z[j - 1], d = X[i], e = Z[j];
    const x = (a + d) / 2, z = (b + e) / 2;
    if (!has(x, z)) continue;
    for (let k = 0; k < 6 && Math.min(d - a, e - b) > 0.35; k++) { // corners that lie outside
      const bad = [[a, b], [d, b], [d, e], [a, e]].map(([u, v]) => !has(u + 0.02 * Math.sign(x - u), v + 0.02 * Math.sign(z - v)));
      if (!bad.some(Boolean)) break;
      const s = 0.15 * (d - a), t = 0.15 * (e - b);
      if (bad[0] || bad[3]) a += s;
      if (bad[1] || bad[2]) d -= s;
      if (bad[0] || bad[1]) b += t;
      if (bad[2] || bad[3]) e -= t;
    }
    if (d - a > 0.2 && e - b > 0.2) { at.set(j * W + i, out.length); cells.push(i, j); out.push([(a + d) / 2, (b + e) / 2, d - a, e - b]); }
  }
  const held = ([x, z, w, d], n) => { for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const i = cells[2 * n] + u, m = (u || v) && i > 0 && i < W ? at.get((cells[2 * n + 1] + v) * W + i) : undefined; if (m === undefined) continue; const [a, b, c, e] = out[m], p = (w + c) / 2 - Math.abs(a - x), q = (d + e) / 2 - Math.abs(b - z); if (Math.min(p, q) > -0.02 && Math.max(p, q) > 0.15) return true; } return false; }; // whoever touches it is right beside it in the grid
  return out.length < 3 ? out : out.filter(held); // none that hangs in the air by itself
}

/** The parts of a line that lie inside an outline and a box: pairs of [from, to] along it. */
function cutLine(p, a, b, box) {
  const at = [0, 1], d = [b[0] - a[0], b[1] - a[1]];
  p.forEach((q, i) => { const r = p[(i + 1) % p.length], e = [r[0] - q[0], r[1] - q[1]], k = d[0] * e[1] - d[1] * e[0]; if (Math.abs(k) < 1e-9) return; const t = ((q[0] - a[0]) * e[1] - (q[1] - a[1]) * e[0]) / k, s = ((q[0] - a[0]) * d[1] - (q[1] - a[1]) * d[0]) / k; if (t > 0 && t < 1 && s >= 0 && s <= 1) at.push(t); });
  if (box) for (const k of [0, 1]) for (const v of [box[k], box[k + 2]]) if (Math.abs(d[k]) > 1e-9) { const t = (v - a[k]) / d[k]; if (t > 0 && t < 1) at.push(t); }
  at.sort((x, y) => x - y);
  const out = [];
  for (let i = 1; i < at.length; i++) { const m = (at[i - 1] + at[i]) / 2, x = a[0] + d[0] * m, z = a[1] + d[1] * m; if (at[i] - at[i - 1] < 1e-6 || !within(p, x, z) || (box && (x < box[0] || x > box[2] || z < box[1] || z > box[3]))) continue; if (out.length && Math.abs(out.at(-1)[1] - at[i - 1]) < 1e-9) out.at(-1)[1] = at[i]; else out.push([at[i - 1], at[i]]); }
  return out;
}

// ------------------------------------------------ what the lists say, and what is usual

const chance = (text) => { let h = 2166136261; for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const WALLS = 0.151, GATES = [0xc9c6bb, 0xb9b7ae, 0xa9a394, 0xcfcdc6, 0x8d8a82, 0x6d5a48]; // how thick an outer wall is, and garage doors
const STOREY = { house: 2.75, flats: 3.05, office: 3.9, school: 4, shop: 4.6, church: 9, works: 7.5, shed: 2.7, parking: 3.1 };

/** A building in its own measure. ring: its outline in the frame of the smashing, [x, z] in meters. Gives where it stands, how it is turned, and what the parts of it need to be built. */
export function survey(b, ring, pieces = []) { // pieces: the parts of a tall house, { ring, from, to }, when it is not the same all the way up, or the wings around a courtyard, all as high as the house (to: null)
  const said = trimmed(shaped(b, ring, pieces), b);
  if (!said?.step || said.own || !pieces.length || pieces.every((q) => q.to === null) || ['house', 'shed', 'church', 'canopy', 'tank'].includes(said.kind)) return said;
  const seen = trimmed(shaped(b, ring, []), b), all = spots(b.scan); // somebody drew these parts by eye, and wrote down what they took them for: many are ten meters off. The laser saw the steps themselves, unless most of it was built later
  return seen && wrong(seen, all, b.from || 0) < 0.75 * wrong(said, all, b.from || 0) && hanging(seen.layers) < Math.max(60, hanging(said.layers) + 1) ? crowned(seen, pieces, all, b.from || 0) : said;
}

/** How many meters of the walls of the upper steps have nothing under them, each counted once for every storey it is high: what hangs like that comes down by itself. */
export function hanging(layers) {
  const all = (layers ?? []).map((q) => ({ ...q, is: rows(q.poly) }));
  let sum = 0;
  for (const q of all) {
    if (!q.from || q.hall) continue;
    const under = all.filter((o) => o !== q && o.from < q.from && o.to >= q.from);
    for (const [i, [a, b]] of q.poly.entries()) { const [c, d] = q.poly[(i + 1) % q.poly.length], l = Math.hypot(c - a, d - b) || 1, u = (c - a) / l, v = (d - b) / l; for (let t = 0.5; t < l; t++) if (!under.some((o) => o.is(a + u * t + 0.35 * v, b + v * t - 0.35 * u))) sum += q.to - q.from; }
  }
  return sum;
}

/** The upper floors may be smaller than the ones they stand on, and what stands next to them is another house. So each of these steps is held against the laser by itself: lower than half of it is not it. */
function trimmed(plan, b) {
  const from = b.from || 0, eye = plan?.layers && !plan.own && b.scan?.h ? laser(b.scan, from) : null;
  if (!eye) return plan;
  const c = Math.cos(plan.turn), s = Math.sin(plan.turn), at = (u, v) => eye.at(u * c + v * s + plan.at[0], v * c - u * s + plan.at[1]);
  const layers = plan.layers.map((q) => { if (q.hall || q.a < 150 || q.y1 < 9) return q; const poly = fitted(q.poly, at, Math.max(eye.floor, from + q.y0 + 0.45 * (q.y1 - q.y0)), eye); return poly === q.poly ? q : { ...q, poly, a: Math.abs(areaOf(poly)) }; });
  return hanging(layers) > hanging(plan.layers) + 12 ? plan : { ...plan, layers }; // but what carries a floor stays
}

/** A bell tower or a dome is too narrow for the steps the laser finds (tiers.js). If it saw something that high there, the one on the list stands there. */
function crowned(plan, pieces, seen, from) {
  const c = Math.cos(plan.turn), s = Math.sin(plan.turn), own = ([x, z]) => { const u = x - plan.at[0], v = z - plan.at[1]; return [u * c - v * s, u * s + v * c]; }, top = plan.floors * plan.H, more = [];
  for (const q of pieces) {
    let p = tidy(q.ring);
    if (areaOf(p) > 0) p.reverse();
    p = tidy(square(p.map(own)), 0.5, 0.12);
    const a = Math.abs(areaOf(p));
    if (p.length < 3 || a < 12 || a > 0.35 * plan.size || q.to - from < top + 5) continue;
    const is = rows(p), cells = seen.map(([x, z, h]) => [...own([x, z]), h - from]).filter((e) => is(e[0], e[1])), high = cells.map((e) => e[2]).sort((x, y) => y - x);
    if (high.length < 3 || high[Math.floor(0.2 * high.length)] < top + 4) continue;
    more.push({ poly: inset(p, 0.12), a, y1: Math.min(q.to - from, high[0] + 2), cells });
  }
  const tall = more.filter((q, i) => q.poly.length > 2 && !more.some((o, j) => j < i && Math.abs(o.a - q.a) < 2 && Math.abs(o.y1 - q.y1) < 2)).flatMap((q) => narrowing(q.poly, q.cells, q.y1, top).map((o) => ({ ...o, a: Math.abs(areaOf(o.poly)) })));
  if (!tall.length) return plan;
  const base = (plan.layers ?? [{ poly: plan.poly, y0: 0, y1: top, a: plan.size }]).map(({ poly, y0, y1, a, hall }) => ({ poly, y0, y1, a, hall })), low = (q) => Math.max(0, ...base.filter((o) => rows(o.poly)(...middle(q.poly))).map((o) => o.y1)), floors = Math.max(plan.floors, ...tall.map((q) => Math.round(q.y1 / plan.H)));
  return { ...plan, floors, tall: plan.tall + (floors - plan.floors) * plan.H, layers: stacked([...base, ...tall.map((q) => ({ ...q, y0: q.y0 || low(q) }))], plan.H, floors), parts: parts(plan.poly, plan.kind, floors, plan.size) };
}
/** The way up such a tower: the laser saw where it gets narrower, and each of these steps stands on the one before. cells: [x, z, height] of what it saw there, top: the roof the tower stands on. */
export function narrowing(poly, cells, y1, top) {
  const out = [{ poly, y0: 0, y1 }];
  let left = cells.filter((e) => e[2] > top + 2), [a, b, c, d] = [0, 1].map((k) => Math.min(...poly.map((p) => p[k]))).concat([0, 1].map((k) => Math.max(...poly.map((p) => p[k]))));
  for (let k = 0; k < 3; k++) {
    const h = left.map((e) => e[2]).sort((p, q) => p - q), high = h[Math.floor(0.2 * h.length)], more = left.filter((e) => e[2] > high + 3), m = Math.floor(0.08 * more.length); // nearly all of it is that high
    if (more.length < 6) break;
    const [X, Z] = [0, 1].map((i) => more.map((e) => e[i]).sort((p, q) => p - q)), box = [Math.max(a + 0.3, X[m] - 0.5), Math.max(b + 0.3, Z[m] - 0.5), Math.min(c - 0.3, X[X.length - 1 - m] + 0.5), Math.min(d - 0.3, Z[Z.length - 1 - m] + 0.5)];
    if (box[2] - box[0] < 2.4 || box[3] - box[1] < 2.4 || (box[2] - box[0]) * (box[3] - box[1]) > 0.8 * (c - a) * (d - b)) break; // too thin to stand, or hardly narrower
    out[out.length - 1].y1 = high;
    out.push({ poly: [[box[0], box[3]], [box[2], box[3]], [box[2], box[1]], [box[0], box[1]]], y0: high, y1: Math.min(y1, h[h.length - 1] + 0.5), spire: true });
    [a, b, c, d] = box;
    left = more;
  }
  return out;
}
const middle = (p) => [0, 1].map((k) => p.reduce((sum, q) => sum + q[k], 0) / p.length);

/** How far off a plan is from what the laser saw, in meters, on the average. */
function wrong({ at, turn, poly, floors, H, layers }, seen, from) {
  const has = (layers ?? [{ poly, to: floors }]).map((q) => ({ is: rows(q.poly), top: from + q.to * H })).sort((a, b) => b.top - a.top), c = Math.cos(turn), s = Math.sin(turn);
  return seen.reduce((sum, [x, z, h]) => { const u = x - at[0], v = z - at[1]; return sum + Math.min(25, Math.abs(h - (has.find((q) => q.is(u * c - v * s, u * s + v * c))?.top ?? from))); }, 0) / Math.max(1, seen.length);
}

/** The same with just these parts. */
function shaped(b, ring, pieces) {
  if (LANDMARKS[b.id]) return landmark(b, ring);
  const disc = !pieces.length && (b.farm > 1 || !b.kind || b.kind === 'works' || b.kind === 'shed') && !(b.floors > 1) ? circle(ring) : null;
  if (disc && disc.r > 2.2 && disc.r < 60) { const top = b.scan?.h ? level(spots(b.scan), 0.85) : 0; return vat(b, disc, top > 1.6 ? top : b.h ? Math.max(2.4, b.h - (b.from || 0)) : null, chance(b.id)); }
  const yard = pieces.length > 0 && pieces.every((q) => q.to === null), eye = b.scan?.h && Math.abs(areaOf(ring)) > 250 ? laser(b.scan, b.from || 0) : null;
  if (eye) { // somebody drew the terrace around it, too
    ring = fitted(ring, eye.at, eye.floor, eye);
    pieces = pieces.map((q) => ({ ...q, ring: fitted(q.ring, eye.at, q.to ? Math.max(eye.floor, 0.45 * Math.min(eye.high, q.to - (b.from || 0))) : eye.floor, eye) })); // a tower does not stand on all of the floors below it
  }
  let p = tidy(ring);
  if (p.length < 3 || Math.abs(areaOf(p)) < 9) return null;
  if (areaOf(p) > 0) p.reverse(); // from now on inside is to the right of the way
  const a = facing(p), c = Math.cos(a), s = Math.sin(a), mid = [0, 1].map((k) => (Math.min(...p.map((x) => x[k])) + Math.max(...p.map((x) => x[k]))) / 2);
  const own = ([x, z]) => { const u = x - mid[0], v = z - mid[1]; return [u * c + v * s, v * c - u * s]; };
  p = square(p.map(own));
  p = tidy(p, 0.5, 0.12);
  const size = Math.abs(areaOf(p)), seed = chance(b.id), roll = dice(seed);
  let seen = b.scan?.h ? spots(b.scan).map(([x, z, h]) => [...own([x, z]), h - (b.from || 0)]) : null; // how high the laser saw it
  if (seen && level(seen, 0.6) < 1.6) seen = null; // it was not there yet
  if (b.kind === 'canopy') { const high = seen?.map((q) => q[2]).filter((y) => y > 3.6).sort((x, y) => x - y); return overPumps(b, p, mid, a, high?.length > 6 ? high[high.length >> 1] : b.h, seed); }
  const under = seen && !pieces.length && !(b.floors > 5) && Math.abs(areaOf(p)) < 400 && (!b.kind || ['house', 'shed', 'flats'].includes(b.kind)) ? shaded(seen, b.h - (b.from || 0), b.kind === 'house') : null; // a tree stands over it
  if (under) { seen = seen.filter((q) => q[2] < under + 2.5); b = { ...b, h: under + (b.from || 0) }; } else if (seen) { const top = level(seen, 0.85) + (b.from || 0), near = b.h && Math.abs(top - b.h) < 0.25 * b.h; b = { ...b, h: (pieces.length && !yard) || (b.floors > 5 && !near) ? b.h : top, floors: b.floors > 5 ? b.floors : null }; } // the lists are off by a storey or two
  let kind = b.kind || (size < 45 ? 'shed' : size < 330 && !(b.h > 13) && !(b.floors > 3) ? 'house' : size > 2500 && !(b.h > 14) ? 'works' : 'office');
  if (kind === 'flats' && (seen ? size < 420 && b.h < 13.5 : size < 320 && !(b.h > 10.5)) && !(b.floors > 3)) kind = 'house';
  if (kind === 'house' && (size > 520 || b.h > 14.5 || b.floors > 4)) kind = 'flats';
  if (kind === 'shed' && size > 160) kind = 'works';
  if (kind === 'works' && (b.h > 17 || b.floors > 3)) kind = 'office'; // the lists call some towers industrial
  let H = STOREY[kind], floors, rise = 0; // rise: how high the roof is over the walls
  const h = b.h ? Math.max(2.4, b.h - (b.from || 0)) : null, X = Math.max(...p.map((x) => x[0])), Z = Math.max(...p.map((x) => x[1]));
  if (kind === 'house' || kind === 'shed') {
    rise = Math.min(kind === 'shed' ? 1.4 : 3.2, 0.36 * Math.min(2 * X, 2 * Z));
    floors = kind === 'shed' ? 1 : b.floors ? Math.max(1, Math.round(b.floors)) : h ? Math.max(1, Math.min(3, Math.round((h - rise * 0.6) / 2.9))) : size > 150 && roll() < 0.6 ? 1 : 2;
  } else if (kind === 'church') { floors = 1; H = h ? Math.max(4, Math.min(h * 0.62, 5 + 0.4 * Math.min(2 * X, 2 * Z))) : H; rise = Math.min(8, 0.5 * Math.min(2 * X, 2 * Z)); } else if (kind === 'works') { floors = 1; H = h ? Math.max(3.5, Math.min(14, h)) : H; } else {
    floors = b.floors ? Math.max(1, Math.round(b.floors)) : h ? Math.max(1, Math.round((h - 0.6) / H)) : { flats: 3, office: size > 1500 ? 3 : 2, school: 2, shop: 1, parking: 4 }[kind] ?? 2;
    if (h) H = Math.max(2.7, Math.min(6.5, (h - 0.6) / floors));
    else if (floors > 12) H *= 1.03;
  }
  if (kind === 'church' && seen) { const v = seen.map((q) => q[2]).filter((y) => y > 1.8).sort((x, y) => x - y); H = Math.max(2.4, v[Math.floor(0.2 * v.length)] ?? H); rise = Math.max(1, (v.at(-1) ?? H) - H); } // about: see measured()
  let layers = null;
  if (yard) pieces = pieces.map((q) => ({ ...q, from: b.from || 0, to: (b.from || 0) + floors * H }));
  const base = b.from || (pieces.length ? Math.min(...pieces.map((q) => q.from)) : 0), top = Math.max(...pieces.map((q) => q.to));
  if (pieces.length && !['house', 'shed', 'church', 'works', ...(yard ? [] : ['parking'])].includes(kind) && (yard || top - base > 7)) {
    layers = pieces.map((q) => { let o = tidy(q.ring); if (areaOf(o) > 0) o.reverse(); o = tidy(square(o.map(own)), 0.5, 0.12); return { poly: inset(o, 0.12), y0: Math.max(0, q.from - base), y1: q.to - base, a: Math.abs(areaOf(o)) }; }).filter((q) => q.poly.length > 2 && q.a > 40).sort((x, y) => y.a - x.a);
    layers = layers.filter((q, i) => !layers.some((o, j) => j < i && o.y0 <= q.y0 + 1 && o.y1 >= q.y1 - 1 && q.poly.every(([x, z]) => within(o.poly, x, z) || beside(o.poly, x, z) < 0.5))); // none inside of another
    const has = layers.map((q) => rows(q.poly));
    if (tiles(p, 4).reduce((sum, [x, z, w, d]) => sum + (has.some((f) => f(x, z)) ? w * d : 0), 0) < 0.55 * (size - (b.open ?? 0))) layers = null; // they do not make up the whole of it
    else { floors = Math.max(1, Math.round((top - base) / H)); H = (top - base) / floors; layers = stacked(layers, H, floors); }
  }
  const halls = yard && layers ? pieces.map((q) => { const o = q.ring.map(own).filter((a, i, l) => Math.hypot(a[0] - l.at(i - 1)[0], a[1] - l.at(i - 1)[1]) > 1e-4); return areaOf(o) > 0 ? o.reverse() : o; }) : null, high = { step: b.scan?.s, high: STOREY[kind], said: b.floors > 5 ? b.floors : 0 };
  const sorted = seen && (halls || !pieces.length) && size > 250 && ['office', 'flats', 'school', 'shop'].includes(kind) ? (q) => (halls ? tiers(q, seen, { ...high, wings: halls, inside: ((has) => (x, z) => has.some((f) => f(x, z)))(halls.map(rows)) }) : tiers(inset(q, 0.12), seen, { ...high, inside: rows(q) })) : null;
  let parted = sorted?.(p); // not as high all over
  if (parted && !halls && p.length > 36 && parted.floors > 8) parted = sorted(p = plainer(p, parted.floors > 24 ? 26 : 36)) ?? null;
  if (parted) {
    ({ H, floors } = parted);
    const [low, ...rest] = parted.layers, flush = (o) => { const q = inset(tidy(square(o), 0.5, 0.12), 0.12); return q.length > 2 && areaOf(q) < 0 && Math.abs(areaOf(q)) > 0.7 * Math.abs(areaOf(o)) ? q : o; };
    layers = stacked(halls ? [...layers.map((q) => ({ poly: q.poly, a: q.a, y0: 0, y1: low.y1 })), ...rest.map((q) => ({ ...q, poly: flush(q.poly) }))] : parted.layers, H, floors); // around a courtyard every wing begins at the ground
  }
  if (floors > 8 && !parted) { p = plainer(p, floors > 24 ? 26 : 36); if (layers) layers = layers.map((q) => (q.poly.length > 26 ? { ...q, poly: plainer(q.poly, 26) } : q)); }
  p = inset(p, kind === 'house' ? 0.4 : kind === 'shed' ? 0.25 : 0.12); // outlines are drawn along the roof
  return { id: b.id, name: b.name, kind, at: mid, turn: -a, poly: p, floors, H, rise, tall: floors * H + rise + (rise ? 0.4 : 0.8), base: 0.25, dye: b.scan?.p ? { x: b.scan.x, z: b.scan.z, s: b.scan.s, nx: b.scan.nx, nz: b.scan.nz, p: b.scan.p } : null, seen: seen && ['house', 'shed', 'church'].includes(kind) ? seen : null, step: b.scan?.s ?? 0, size, seed, made: b.made ?? '', old: Boolean(b.old), layers, firm: kind === 'house' || kind === 'shed' ? 2 : 1, parts: parts(p, kind, floors, size) };
}

/** The same building with the roofs the laser saw. This takes some milliseconds, so it is only done for a house that is about to be opened. */
export function measured({ seen, ...s }) {
  if (s.kind === 'church') {
    const holy = seen && aisles(s.poly, seen, s.step, (x, z) => within(s.poly, x, z), rectangles(s.poly, 5, 14));
    if (!holy) return s;
    const H = Math.min(...holy.wings.map((w) => w.eave)), top = Math.max(...holy.wings.map((w) => w.eave + w.rise), ...holy.towers.map((q) => q.top));
    return { ...s, holy, H, rise: top - H, tall: top + 0.4 };
  }
  const gate = s.kind === 'house' && s.land && s.way?.drive ? lies(s.land)(s.way.drive.x + 0.8 * s.way.drive.out[0], s.way.drive.z + 0.8 * s.way.drive.out[1]) : null, w = seen && wingsOf(s.poly, seen, s.kind, gate), all = w ? { ...s, ...w } : s;
  if (all.sink) all.land = { ...all.land, v: all.land.v.map((h) => h + all.sink) };
  return s.kind === 'house' || s.kind === 'shed' ? { ...all, doors: doors(all, storeyWalls(all)) } : all;
}

/** Nobody has measured it: a roof as is usual. */
function usual(p, floors, rise) {
  const boxes = rectangles(p, 7, 1.2, 0.6);
  if (!boxes.length) boxes.push([Math.min(...p.map((a) => a[0])), Math.min(...p.map((a) => a[1])), Math.max(...p.map((a) => a[0])), Math.max(...p.map((a) => a[1]))]);
  return boxes.map((box, n) => { const w = box[2] - box[0], d = box[3] - box[1]; return { box, floors, kind: 'gable', way: w >= d ? 0 : 1, rise: Math.min(rise, 0.36 * Math.min(w, d)) - 0.05 * n }; });
}

/** The outlines of every storey of a house, and its outer walls. */
const storeyPlans = (p, rooms) => Array.from({ length: Math.max(...rooms.map((w) => w.floors)) }, (_, f) => (!f || rooms.every((w) => w.floors > f) ? [p] : outlines(rooms.filter((w) => w.floors > f).map((w) => w.box))));
const storeyWalls = ({ poly: p, floors, rise, wings, rooms }) => storeyPlans(p, rooms ?? wings ?? usual(p, floors, rise)).map((all) => all.flatMap((q) => sides(q, WALLS)));

/** The boxes a house is made of, each with the storeys and the roof the laser saw there. gate: how high the driveway is at its end, if there is one. */
function wingsOf(p, seen, kind, gate = null) {
  const mid = level(seen), clear = seen.filter(([, , h]) => h < mid + 4.5), plain = joined(clear, roofs(clear, p, (x, z) => within(p, x, z), kind === 'shed' ? 3 : 8)), more = strips(clear, plain);
  const [a, b] = [plain, more.length > plain.length || more.some((w, i) => w.box.some((v, k) => v !== plain[i].box[k])) ? joined(clear, more) : null].map((list) => list && partsOf(p, seen, kind, list, mid, clear, gate));
  const { off, ...best } = (b && b.off + 0.012 * (b.wings.length - a.wings.length) < a.off ? b : a) ?? {}; // the one that is closer to what the laser saw
  return best.wings ? best : null;
}

/** A house out of its roofs: how many floors are under each, where they meet, where a chimney stands. off: how far that is from what the laser saw. */
function partsOf(p, seen, kind, roofs, mid, clear, gate = null) {
  const list = roofs.map((w) => ({ ...w, ...(w.roof ? { roof: { ...w.roof } } : {}), a: (w.box[2] - w.box[0]) * (w.box[3] - w.box[1]) }));
  if (!list.some((w) => w.roof?.eave > 1.7)) { if (mid < 2.2) return null; for (const w of list) w.roof = { kind: 'flat', way: 0, eave: mid, rise: 0, off: 1 }; } // only a few spots: black roofs swallow the light of the laser, and they are flat
  const main = list.filter((w) => w.roof?.eave > 1.7).sort((x, y) => y.a - x.a)[0];
  let e = main.roof.eave + 0.03, floors = kind === 'shed' ? 1 : Math.max(1, Math.min(3, Math.round((e - 0.5) / 2.85))), base = Math.max(0.25, Math.min(1.3, e - floors * Math.max(2.5, Math.min(3.05, (e - 0.45) / floors)))), H = Math.max(kind === 'shed' ? 2.1 : 2.35, Math.min(3.5, (e - base) / floors)), sink = 0; // what is left over goes under it: many stand on a cellar that looks out of the ground
  if (gate !== null && gate > -0.3 && e - gate > 2.5) { // the floor behind the garage door is as high as the driveway. Is that far over the lowest ground, then there is a storey under it, half in the slope: the house stands as much deeper as that needs
    const cellar = gate > 0.95 ? 1 : 0, up = Math.max(1, Math.min(3 - cellar, Math.round((e - gate - 0.1) / 2.85))), h = Math.max(2.35, Math.min(3.5, (e - gate - 0.1) / up));
    sink = cellar ? Math.max(0, 0.15 + h - gate) : 0;
    base = cellar ? Math.max(0.25, gate + 0.1 - h) : Math.max(0.12, gate + 0.1);
    floors = up + cellar;
    H = h;
    e += sink;
    if (sink) { for (const w of list) if (w.roof) w.roof.eave += sink; const deeper = (l) => l.map(([x, z, h]) => [x, z, h + sink]); seen = deeper(seen); clear = deeper(clear); }
  }
  for (const w of list) {
    const r = w.roof ?? list.filter((o) => o.roof).sort((x, y) => Math.hypot(x.box[0] + x.box[2] - w.box[0] - w.box[2], x.box[1] + x.box[3] - w.box[1] - w.box[3]) - Math.hypot(y.box[0] + y.box[2] - w.box[0] - w.box[2], y.box[1] + y.box[3] - w.box[1] - w.box[3]))[0].roof;
    Object.assign(w, { floors: kind === 'shed' ? 1 : Math.max(1, Math.min(floors + 1, Math.round((r.eave + 0.03 - base) / H))), kind: w.roof ? r.kind : 'flat', way: w.roof ? r.way : 0, rise: 0 });
    if (w.kind !== 'flat') w.rise = Math.max(0.4, Math.min(kind === 'shed' ? 2.2 : 6, r.eave + 0.03 + r.rise - base - w.floors * H)); // its top stays as high as it is, so roofs meet where they really do. What is higher on a shed is a tree over it
  }
  for (const w of list) if (w.kind === 'lean') { // does it lean on something that is as high as it is? Then no wall is needed there
    const [x0, z0, x1, z1] = w.box, at = [[x1 + 0.3, (z0 + z1) / 2], [x0 - 0.3, (z0 + z1) / 2], [(x0 + x1) / 2, z1 + 0.3], [(x0 + x1) / 2, z0 - 0.3]][w.way], top = base + w.floors * H + w.rise, next = list.find((o) => o !== w && at[0] > o.box[0] && at[0] < o.box[2] && at[1] > o.box[1] && at[1] < o.box[3]);
    w.held = Boolean(next && over({ kind: next.kind, way: next.kind === 'hip' ? 0 : next.way, eave: base + next.floors * H, rise: next.rise }, next.box, ...at) > top - 0.5);
  }
  const top = (w, x, z) => over({ kind: w.kind, way: w.kind === 'hip' || w.kind === 'flat' ? 0 : w.way, eave: base + w.floors * H, rise: w.rise }, w.box, x, z), at = (x, z, not) => list.find((o) => o !== not && x > o.box[0] && x < o.box[2] && z > o.box[1] && z < o.box[3]);
  for (const w of list) w.shut = [0, 1, 2, 3].map((i) => [0.15, 0.5, 0.85].filter((t) => { // on which sides (x0, z0, x1, z1) does another roof go on that is as high?
    const k = i % 2, p = [0, 0], out = i < 2 ? -0.3 : 0.3;
    p[k] = w.box[i] + out;
    p[1 - k] = w.box[1 - k] + t * (w.box[3 - k] - w.box[1 - k]);
    const o = at(...p, w), q = [...p];
    q[k] = w.box[i] - out / 3;
    return o && top(o, ...p) > top(w, ...q) - 0.35;
  }).length > 1);
  for (const w of list) w.on = w.shut.map((shut, i) => { // a gable that runs into another roof goes on until it meets its slope, or one would look in under it
    const k = i % 2, m = [0, 1].map((q) => (w.box[q] + w.box[q + 2]) / 2), high = w.rise > 0.4 && base + w.floors * H + w.rise;
    if (!shut || w.kind !== 'gable' || w.way !== k) return 0;
    for (let far = 0, was = -Infinity; far < 7; far += 0.1) { const p = [...m]; p[k] = w.box[i] + (i < 2 ? -far - 0.05 : far + 0.05); const o = at(...p, w), y = o ? top(o, ...p) : -Infinity; if (y > high - 0.05) return far && far + 0.15; if (y < was - 0.02 || !o) return far > 0.3 ? far : 0; was = y; }
    return 0;
  });
  const stacks = []; // something small that stands out of a roof is a chimney
  for (const { box, roof } of list) if (roof && roof.off < 0.3) {
    const high = seen.filter(([x, z, h]) => x > box[0] && x < box[2] && z > box[1] && z < box[3] && h - over(roof, box, x, z) > 0.55 && h - over(roof, box, x, z) < 2.6);
    for (const [x, z, h] of high) {
      const near = seen.filter((q) => Math.hypot(q[0] - x, q[1] - z) < 2 && q[0] > box[0] && q[0] < box[2] && q[1] > box[1] && q[1] < box[3]), some = near.filter((q) => high.includes(q)), calm = near.filter((q) => Math.abs(q[2] - over(roof, box, q[0], q[1])) < 0.4);
      if (some.length < 5 && some.every((q) => q[2] <= h) && calm.length > 0.7 * (near.length - some.length) && near.length > 7 && !stacks.some((q) => Math.hypot(q.x - x, q.z - z) < 2) && ![[-1.3, 0], [1.3, 0], [0, -1.3], [0, 1.3]].some(([a, b]) => { const o = list.find((q) => q.box !== box && x + a > q.box[0] && x + a < q.box[2] && z + b > q.box[1] && z + b < q.box[3]); return o && top(o, x + a, z + b) > over(roof, box, x, z) + 0.5; })) stacks.push({ x: some.reduce((n, q) => n + q[0], 0) / some.length, z: some.reduce((n, q) => n + q[1], 0) / some.length, y: over(roof, box, x, z), up: Math.max(0.7, h - over(roof, box, x, z)), wide: some.length > 2 ? 0.95 : 0.74 });
    }
  }
  const wide = [0, 1].map((k) => Math.max(...p.map((a) => a[k])) - Math.min(...p.map((a) => a[k]))), miss = clear.map(([x, z, h]) => { const o = at(x, z); return o ? Math.min(1.5, Math.abs(h - top(o, x, z))) : null; }).filter((v) => v !== null);
  return { off: miss.reduce((a, v) => a + v, 0) / (miss.length || 1), sink, row: floors > 1 && Math.min(...wide) < 8.6 && ['flat', 'lean'].includes(main.kind), wings: list.map(({ roof, a, low, ...w }) => w), rooms: list.flatMap((w) => rectangles(p, 5, 1.2, 0.5, w.box).map((box) => ({ box, floors: w.floors }))), stacks: stacks.sort((x, y) => y.up - x.up).slice(0, 2), floors: main.floors, base, H, rise: main.rise, tall: Math.max(...list.map((w) => base + w.floors * H + w.rise + 0.4)) };
}

/** The outlines of some upright boxes together, inside to the right of the way like everywhere. */
function outlines(boxes) {
  const lines = (a, b) => [...new Set(boxes.flatMap((q) => [q[a], q[b]]))].sort((x, y) => x - y), X = lines(0, 2), Z = lines(1, 3), full = (i, j) => i >= 0 && j >= 0 && i < X.length - 1 && j < Z.length - 1 && boxes.some((q) => q[0] <= X[i] && q[2] >= X[i + 1] && q[1] <= Z[j] && q[3] >= Z[j + 1]), next = new Map(), out = [];
  for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < X.length - 1; i++) if (full(i, j)) for (const [di, dj, a, b, c, d] of [[-1, 0, i, j, i, j + 1], [0, 1, i, j + 1, i + 1, j + 1], [1, 0, i + 1, j + 1, i + 1, j], [0, -1, i + 1, j, i, j]]) if (!full(i + di, j + dj)) next.set(`${a},${b}`, [...(next.get(`${a},${b}`) ?? []), [c, d]]);
  while (next.size) {
    const [start] = next.keys(), way = [];
    for (let at = start; next.has(at);) { const to = next.get(at), q = to.pop(); if (!to.length) next.delete(at); const [i, j] = at.split(',').map(Number); way.push([X[i], Z[j]]); at = q.join(); }
    const p = way.filter((b, k) => Math.abs(cross2(way[(k + way.length - 1) % way.length], b, way[(k + 1) % way.length])) > 1e-6);
    if (p.length > 3 && areaOf(p) < 0) out.push(p);
  }
  return out;
}

/** The parts of a tall house in storeys, `from` up to `to`, each carried by what is under it. What hangs over an open space gets a hall of glass under it, a few steps back. */
function stacked(list, H, floors) {
  const has = new Map(list.map((q) => [q.poly, rows(q.poly)])), out = list.map((q) => { const from = Math.min(floors - 1, Math.round(q.y0 / H)); return { ...q, from, to: Math.min(floors, Math.max(from + 1, Math.round(q.y1 / H))) }; });
  for (const q of [...out]) if (q.from) {
    const spots = tiles(q.poly, 3), held = (f) => (f ? spots.filter(([x, z]) => out.some((o) => o !== q && o.from < f && o.to >= f && has.get(o.poly)(x, z))).length / spots.length : 1);
    let f = q.from;
    while (held(f) <= 0.35) f--;
    for (let g = f - 1; g >= Math.max(0, q.from - 2); g--) if (held(g) > held(f) + 0.2) f = g; // right on top of what is under it
    if (q.from - f > 2) { const less = inset(q.poly, 1.4); has.set(less, rows(less)); const a = Math.abs(areaOf(less)); if (areaOf(less) < 0 && a > 0.3 * q.a && a < q.a) { out.push({ poly: less, a, from: f, to: q.from, hall: true }); continue; } }
    q.from = f;
  }
  return out.sort((x, y) => y.a - x.a).map((q) => ({ ...q, y0: q.from * H, y1: q.to * H }));
}

/** Very large ones are cut into parts that stand on their own: boxes [x0, z0, x1, z1]. */
function parts(p, kind, floors, size) {
  if (kind === 'house' || kind === 'shed' || kind === 'church') return [null];
  const [x0, z0, x1, z1] = [0, 1].map((k) => Math.min(...p.map((a) => a[k]))).concat([0, 1].map((k) => Math.max(...p.map((a) => a[k])))), room = Math.max(floors > 8 ? 700 : 500, Math.min(floors > 12 ? 2800 : 1200, 5200 / floors ** 0.5)); // a tower falls as one if it can
  if (size < room * 1.3 || (floors > 12 && size * floors < 130000)) return [null];
  const s = Math.sqrt(room), nx = Math.max(1, Math.round((x1 - x0) / s)), nz = Math.max(1, Math.round((z1 - z0) / s)), out = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const box = [x0 + (x1 - x0) * i / nx, z0 + (z1 - z0) * j / nz, x0 + (x1 - x0) * (i + 1) / nx, z0 + (z1 - z0) * (j + 1) / nz]; if (tiles(p, 4, box).length > 3) out.push(box); }
  return out.length ? out : [null];
}

/** What is gone from Google's picture once a piece is not in its place anymore: [x, y, z, half sizes] in the building's own measure, and 1 when it stands so close behind the
 *  picture that the two could get in each other's way. Pictures never fit to the centimeter: walls open outward, roofs upward. */
export function openings(r, blocks) {
  const out = new Float32Array(7 * blocks.length), { poly: p, floors, H, layers } = r, eaves = (r.base ?? 0.25) - 0.25 + (r.wings ? Math.min(...r.wings.map((w) => w.floors)) : floors) * H - 0.6, line = (layers ?? [{ poly: p, y0: -1, y1: 1e9 }]).flatMap(({ poly, y0, y1 }) => poly.map((a, i) => { const b = poly[(i + 1) % poly.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, l, u: [(b[0] - a[0]) / l, (b[1] - a[1]) / l], y0: y0 - 1, y1: y1 + 1 }; }));
  blocks.forEach((b, i) => {
    const q = b.q, h = b.s.map((x) => x / 2), e = q ? [0, 1, 2].map((k) => { const [x, y, z, w] = q, m = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]][k]; return Math.abs(m[0]) * h[0] + Math.abs(m[1]) * h[1] + Math.abs(m[2]) * h[2]; }) : h;
    const lo = b.p.map((x, k) => x - e[k] - 0.35), hi = b.p.map((x, k) => x + e[k] + 0.35);
    let near = 0;
    if (r.own) { near = facesOut(b, lo, hi); out.set([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2, (hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2, near], 7 * i); return; }
    for (const { a, u, l, y0, y1 } of line) { // how far it is from every wall
      if (b.p[1] < y0 || b.p[1] > y1) continue;
      const x = b.p[0] - a[0], z = b.p[2] - a[1], along = x * u[0] + z * u[1], reach = Math.abs(u[0]) * e[0] + Math.abs(u[1]) * e[2], deep = x * u[1] - z * u[0] - Math.abs(u[1]) * e[0] - Math.abs(u[0]) * e[2];
      if (along < -reach - 0.8 || along > l + reach + 0.8 || deep > 0.9 || deep < -4) continue;
      near = 1;
      for (const [k, n] of [[0, -u[1]], [2, u[0]]]) if (n > 0.2) hi[k] += 1.6 * n; else if (n < -0.2) lo[k] += 1.6 * n;
    }
    if (b.p[1] + e[1] > eaves || layers?.some((q) => b.p[1] > q.y1 - 0.8 && b.p[1] < q.y1 + 3 && within(q.poly, b.p[0], b.p[2]))) { hi[1] += r.rise ? 4 : 9; near = 1; } else if (e[1] < 0.3 && Math.min(e[0], e[2]) > 0.3) { lo[1] -= H / 2; hi[1] += H / 2; } // where Google's roof lies lower than this one
    out.set([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2, (hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2, near], 7 * i);
  });
  return out;
}

const BOARDS = new Set([SKIN.siding, SKIN.brick, SKIN.stucco]), FACES = new Set([SKIN.brick, SKIN.oldbrick, SKIN.palebrick, SKIN.panels, SKIN.stucco, SKIN.ashlar, SKIN.fieldstone, SKIN.ribs, SKIN.front]);
/** Does this piece get the color the walls of its building have in Google's picture, see hues.js? The last layer of a wooden house, and the front of everything larger, unless that is of glass. */
export const outer = (b, house) => (house ? b.lay === 2 && BOARDS.has(b.skin) : b.dress ?? (b.out === 4 && FACES.has(b.skin) && !(b.skin === SKIN.front && b.m === sheet)));

/** The blocks of one part, as fine as there is room for. least: how large its panels are at least, in meters, and most: how many pieces it has at most, when it is broken far away or among many others. */
export function raise(r, part = 0, least = 0, most = BUDGET) {
  if (r.kind === 'house' || r.kind === 'shed') return painted(fit(kit((k) => { k.wide = least > 1.8 ? 2 : least > 1.2 ? 1.5 : 1; home(k, r); })()), r);
  if (r.kind === 'egg') return kit((k) => egg(k, r, { tiles }))(); // every piece of it fits already
  if (r.kind === 'bridge') return kit((k) => span(k, r))();
  if (r.kind === 'canopy') return kit((k) => canopy(k, r, (k2, ...what) => { const from = k2.list.length; build(k2, ...what); for (const b of k2.list.slice(from)) b.ride = true; }))();
  if (r.kind === 'tank') { const list = kit((k) => tank(k, r))(), lids = list.filter((b) => b.lid); for (const b of lids) b.skin = SKIN.bitumen; painted(list, r); for (const b of lids) b.skin = SKIN.paint; return list; } // the photo knows what color it is from above
  let last = null;
  for (const c of [1.15, 1.5, 2, 2.7, 3.6, 4.6, 5.35]) {
    if (c < least || (r.size * r.floors / (r.parts.length * c * c) > most * 0.7 && c < 5)) continue;
    last = kit((k) => (r.kind === 'works' ? hall : r.kind === 'church' ? church : storeys)(k, r, r.parts[part], c))();
    if (last.length < most) break;
  }
  return painted(fit(last), r);
}

const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Roofs run into each other, a table stands in a wall: what is built into something else is sawn off there, or left out. Pieces that share the same space would tear each other apart. */
export function fit(all, least = 0.012) {
  const list = Object.assign(all.flatMap((b) => { const k = b.s.indexOf(Math.max(...b.s)), n = Math.ceil(b.s[k] / LONGEST); if (n < 2) return [b]; const t = [0, 1, 2].map((i) => (i === k ? 1 : 0)), d = b.q ? (() => { const u = cross3(b.q, t).map((x) => 2 * x), v = cross3(b.q, u); return t.map((x, i) => x + b.q[3] * u[i] + v[i]); })() : t; return Array.from({ length: n }, (_, i) => ({ ...b, s: b.s.map((x, j) => (j === k ? x / n : x)), p: b.p.map((x, j) => x + d[j] * b.s[k] * ((i + 0.5) / n - 0.5)) })); }), { links: all.links ?? [] });
  const n = list.length, out = new Uint8Array(n), gone = new Set(), cell = 1.6, cells = new Map(), base = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const axes = list.map((b) => (b.q ? base.map((v) => { const t = cross3(b.q, v).map((x) => 2 * x), u = cross3(b.q, t); return v.map((x, i) => x + b.q[3] * t[i] + u[i]); }) : base)), wide = (i, d) => { const { s } = list[i], A = axes[i]; return (s[0] * Math.abs(dot3(A[0], d)) + s[1] * Math.abs(dot3(A[1], d)) + s[2] * Math.abs(dot3(A[2], d))) / 2; };
  const corners = list.map((b, i) => { // pieces with slanted ends are no boxes
    if (!b.slant) return null;
    const [X, Y, Z] = axes[i], [w, h, t] = b.s.map((v) => v / 2), [l, r] = b.slant.map((v) => v / 2), at = (x, y, z) => b.p.map((v, q) => v + X[q] * x + Y[q] * y + Z[q] * z), side = (x, y) => { const n = Math.hypot(x, y); return X.map((v, q) => (v * x + Y[q] * y) / n); };
    return { all: [-t, t].flatMap((z) => [at(-w - l, -h, z), at(w + r, -h, z), at(w - r, h, z), at(-w + l, h, z)]), out: [Y, Z, side(-h, l), side(h, r)], along: [X, Z, side(l, h), side(-r, h)] };
  }), from = (i, d) => { const c = corners[i]; if (c) { let a = Infinity, b = -Infinity; for (const p of c.all) { const v = dot3(p, d); if (v < a) a = v; if (v > b) b = v; } return [a, b]; } const m = dot3(list[i].p, d), r = wide(i, d); return [m - r, m + r]; };
  const deeper = (i, j) => { // the same as deep() for all shapes
    let best = Infinity;
    const all = (d) => { const [a, b] = from(i, d), [c, e] = from(j, d), s = Math.min(b - c, e - a); if (s < best) best = s; return best > least; }, [A, B] = [i, j].map((q) => corners[q] ?? { out: axes[q], along: axes[q] });
    if (![...A.out, ...B.out].every(all)) return 0;
    for (const x of A.along) for (const y of B.along) { const c = cross3(x, y), l = Math.hypot(...c); if (l > 0.05 && !all(c.map((z) => z / l))) return 0; }
    return best;
  };
  const deep = (i, j) => { // how far two are in each other, the shortest way
    if (corners[i] || corners[j]) return deeper(i, j);
    const A = axes[i], B = axes[j], d = [0, 1, 2].map((k) => list[i].p[k] - list[j].p[k]);
    let best = Infinity;
    for (const x of [...A, ...B]) { const s = wide(i, x) + wide(j, x) - Math.abs(dot3(d, x)); if (s < best) best = s; if (best <= least) return 0; }
    for (const x of A) for (const y of B) { const c = cross3(x, y), l = Math.hypot(...c); if (l < 0.05) continue; const v = c.map((z) => z / l), s = wide(i, v) + wide(j, v) - Math.abs(dot3(d, v)); if (s < best) best = s; if (best <= least) return 0; }
    return best;
  };
  const saw = (i, j) => { // what it costs to cut i off where j begins: the cheapest side
    const b = list[i], v = b.s[0] * b.s[1] * b.s[2];
    let best = null;
    for (let k = 0; k < 3; k++) { const x = axes[i][k], c = dot3(b.p, x), r = from(j, x); for (const e of [-1, 1]) { const cut = b.s[k] / 2 - (e > 0 ? r[0] - c : c - r[1]) + 0.001, part = cut / b.s[k]; if (part > 0 && part < 0.72 && (!best || part * v < best.cost)) best = { i, k, e, cut, cost: part * v }; } }
    return best;
  };
  const last = list.map((b, i) => (b.item ? 3 : b.late ? 1 + +b.late : axes[i].some((a) => Math.abs(a[1]) > 0.995) ? 0 : 1)); // where a roof runs into a wall, the roof ends
  const order = list.map((_, i) => i).sort((a, b) => last[a] - last[b] || list[b].s[0] * list[b].s[1] * list[b].s[2] - list[a].s[0] * list[a].s[1] * list[a].s[2]); // the building first, large pieces first, furniture last
  for (const i of order) {
    const b = list[i];
    if (gone.has(b.item)) { out[i] = 1; continue; }
    if (b.round || b.bend) continue;
    for (let again = 0; again < 6; again++) {
      const lo = [0, 1, 2].map((k) => Math.floor((b.p[k] - wide(i, base[k])) / cell)), hi = [0, 1, 2].map((k) => Math.floor((b.p[k] + wide(i, base[k])) / cell)), seen = new Set();
      let hit = -1;
      search: for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) for (const j of cells.get(x * 4e6 + y * 2e3 + z) ?? []) { if (out[j] || seen.has(j) || (b.item && b.item === list[j].item) || (b.slant && list[j].slant)) continue; seen.add(j); if (deep(i, j)) { hit = j; break search; } }
      if (hit < 0) { for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = x * 4e6 + y * 2e3 + z, l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]); } break; }
      if (b.item) { gone.add(b.item); out[i] = 1; break; }
      const a = saw(i, hit), c = b.slant ? null : a; // what is cut at a slant stays as it is or goes
      if (!c || again === 5 || Math.min(...b.s.map((s, k) => (k === c.k ? s - c.cut : s))) < 0.012) { out[i] = 1; break; }
      b.s = b.s.map((s, k) => (k === c.k ? s - c.cut : s));
      b.p = b.p.map((x, q) => x - c.e * axes[i][c.k][q] * c.cut / 2);
    }
  }
  return Object.assign(list.filter((b, i) => !out[i] && !gone.has(b.item)), { links: list.links ?? [] });
}

// ------------------------------------------------ houses of wood

const SIDINGS = [0xb9b7ae, 0xb7b1a0, 0xb4b3ac, 0xb9b7ae, 0xb5ad97, 0xa3abad, 0xa9a79c, 0xaba089, 0x9ba596, 0x9aa5ad, 0xa79b88, 0x9fa58f], ROOFS = [0x3a3c40, 0x4a3f36, 0x35383a, 0x4c4a47];

/** A spot of an outline, or close outside of it, moved in until it is d away from the line. */
function inward(p, x, z, d) {
  let best = Infinity, at = [x, z];
  p.forEach((a, i) => { const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = (b[0] - a[0]) / l, v = (b[1] - a[1]) / l, t = Math.max(0, Math.min(l, (x - a[0]) * u + (z - a[1]) * v)), q = [a[0] + t * u, a[1] + t * v], far = Math.hypot(x - q[0], z - q[1]); if (far < best) { best = far; at = [q[0] + v * d, q[1] - u * d]; } });
  return best < d || !within(p, x, z) ? at : [x, z];
}

const linear = (c) => (c / 255) ** 2.2, round8 = (v) => Math.max(8, Math.min(236, Math.round(255 * Math.max(0, v) ** (1 / 2.2)))), half = (l) => l.sort((a, b) => a - b)[l.length >> 1];

/** Gives every piece of a roof the color it has in the aerial photo, right there. The sun shines on one side of a roof and not on the other, so the sides are made equal; what is far darker than the rest is a shadow, what is green a tree. */
function painted(list, r) {
  if (!r.dye) return list;
  const look = paints(r.dye), c = Math.cos(r.turn), s = -Math.sin(r.turn), sides = new Map(), out = [], wings = new Map(), spot = (x, z) => { const [a, b] = inward(r.poly, x, z, 0.8); return look(a * c - b * s + r.at[0], a * s + b * c + r.at[1]); };
  for (const b of list) if (b.skin === SKIN.shingles || b.skin === SKIN.bitumen) {
    const rgb = spot(b.p[0], b.p[2])?.map(linear), n = [0, 1, 2].map((i) => axis(b, b.s.indexOf(Math.min(...b.s)))[i]), up = n[1] < 0 ? n.map((v) => -v) : n, key = `${b.wing ?? 0}|${Math.round(up[0] * 3)}|${Math.round(up[2] * 3)}`;
    if (!rgb) continue;
    const light = 0.3 * rgb[0] + 0.59 * rgb[1] + 0.11 * rgb[2], side = sides.get(key) ?? { wing: b.wing ?? 0, up, list: [] };
    side.list.push({ b, light, rgb: rgb.map((v) => v / Math.max(light, 1e-4)), tree: rgb[1] > 1.16 * rgb[0] && rgb[1] > 1.16 * rgb[2] });
    sides.set(key, side);
  }
  for (const side of sides.values()) {
    const some = side.list.filter((q) => !q.tree), of = some.length > 0.3 * side.list.length ? some : side.list;
    side.light = half(of.map((q) => q.light));
    side.rgb = [0, 1, 2].map((k) => half(of.map((q) => q.rgb[k])));
  }
  const all = [...sides.values()], many = all.filter((o) => o.list.length > 7), best = (l, or) => l.reduce((a, o) => (o.light > a.light ? o : a), or), sunny = many.filter((o) => o.light < 0.6).length ? best(many.filter((o) => o.light < 0.6), many.find((o) => o.light < 0.6)) : null, blue = (o) => o.rgb[2] / Math.max(o.rgb[0], 1e-3);
  for (const side of all) { // what color it would have in the sun. The light in the shade is blue and weak, so a side there is like the one across from it, or like the rest of the house
    const mine = best(many.filter((o) => o.wing === side.wing), side);
    side.sun = side.light < 0.45 * mine.light ? mine : sunny && side.light < 0.35 * sunny.light && blue(side) > 1.8 * blue(sunny) ? sunny : side;
  }
  for (const side of all) { const w = wings.get(side.wing) ?? [0, 0]; wings.set(side.wing, [w[0] + side.sun.light * side.list.length, w[1] + side.list.length]); }
  const sum = [...wings.values()].reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]), whole = sum[0] / sum[1], tint = (rgb, light) => rgb.map((v) => round8((1 + (v - 1) * 1.35) * 0.78 * light ** 1.3)).reduce((n, v) => n * 256 + v, 0);
  for (const side of all) {
    const { sun } = side, dim = sun !== side, [a, n] = wings.get(side.wing), own = a / n, light = Math.abs(Math.log(own / whole)) < 0.7 ? whole : own; // parts that are about the same are the same, a white roof next to a dark one is not
    if (dim) side.rgb = sun.rgb;
    const warm = dim ? [] : side.list.filter((q) => !q.tree && q.rgb[2] / q.rgb[0] < 1.6), base = warm.length > 0.2 * side.list.length ? [0, 1, 2].map((k) => half(warm.map((q) => q.rgb[k]))) : side.rgb, bright = warm.length > 0.2 * side.list.length ? half(warm.map((q) => q.light)) : side.light; // what the roof itself is like, without what lies on it
    for (const q of side.list) {
      const k = q.light / bright, odd = q.tree || k < 0.42 || k > 2.2; // the photo lies a step beside the outline: at the edges it shows the lawn
      q.blue = !dim && !q.tree && q.light > 0.22 * sun.light && q.rgb[2] / q.rgb[0] > 1.7 * base[2] / base[0] && q.rgb[2] / q.rgb[0] > 1.5;
      q.b.tint = tint(base.map((v, i) => (odd || dim || q.blue ? v : v + (Math.max(0.8 * v, Math.min(1.25 * v, q.rgb[i])) - v) * 0.6)), light * (odd || q.blue ? 1 : Math.max(0.72, Math.min(1.35, k ** 0.8))));
    }
    if (r.kind !== 'church' && side.list.filter((q) => q.blue).length > 7 && side.up[1] < 0.995) out.push(...solar(side, (x, z) => { const v = spot(x, z)?.map(linear); return v && v[2] / v[0] > 1.35 * base[2] / base[0] && v[2] / v[0] > 1.25; }));
  }
  return Object.assign([...list, ...out], { links: list.links ?? [] });
}

/** Which way one of its sides looks. */
const axis = (b, k) => { const v = [0, 1, 2].map((i) => (i === k ? 1 : 0)); if (!b.q) return v; const t = cross3(b.q, v).map((x) => 2 * x), u = cross3(b.q, t); return v.map((x, i) => x + b.q[3] * t[i] + u[i]); };

/** Solar panels, where the photo shows them: rows of them, a hand's breadth over the shingles. */
function solar({ up: N, list }, blue) {
  const l = Math.hypot(N[0], N[2]), X = [N[2] / l, 0, -N[0] / l], U = [-N[0] * N[1] / l, l, -N[2] * N[1] / l], at = (b, v) => dot3(b.p, v), some = list.filter((q) => q.blue).map((q) => q.b), off = Math.max(...list.map((q) => at(q.b, N))) + 0.09, W = 1.02, H = 1.68, out = []; // U runs up the slope
  const u0 = Math.min(...some.map((b) => at(b, X))) - 0.4, u1 = Math.max(...some.map((b) => at(b, X))) + 0.4, v0 = Math.min(...some.map((b) => at(b, U))) - 0.2, v1 = Math.max(...some.map((b) => at(b, U))) + 0.2, q = new Kit().turnBy(X, U, [X[1] * U[2] - X[2] * U[1], X[2] * U[0] - X[0] * U[2], X[0] * U[1] - X[1] * U[0]]);
  const lo = [X, U].map((v) => Math.min(...list.map((o) => at(o.b, v)))), hi = [X, U].map((v) => Math.max(...list.map((o) => at(o.b, v)))), put = (u, v, n) => [0, 1, 2].map((i) => X[i] * u + U[i] * v + N[i] * n);
  for (let v = v0; v + H <= v1 + 0.5; v += H + 0.02) for (let u = u0; u + W <= u1 + 0.4; u += W + 0.02) {
    if (u < lo[0] - 0.3 || u + W > hi[0] + 0.3 || v < lo[1] - 0.1 || v + H > hi[1] + 0.1) continue; // none that stands out over the roof
    const hits = [[0.25, 0.2], [0.75, 0.2], [0.25, 0.5], [0.75, 0.5], [0.25, 0.8], [0.75, 0.8]].filter(([a, b]) => { const p = put(u + a * W, v + b * H, off); return blue(p[0], p[2]); }).length;
    if (hits > 2) out.push({ p: put(u + W / 2, v + H / 2, off), s: [W, H, 0.035], q, m: glass, skin: SKIN.paint, tint: 0x101a30, tie: true, nail: [3e4, 6e4], lay: 3, few: 4, out: 4 });
  }
  return out.length > 3 ? out : [];
}

function home(k, { poly: p, floors, H, rise, seed, kind, made, base = 0.25, wings, rooms, stacks = [], row, land, way, doors: at0, sink = 0 }) {
  const roll = dice(seed), pick = (l) => l[Math.floor(roll() * l.length)], deck = 0.28, inner = H - deck, S = WALLS, bricks = /brick/i.test(made) || roll() < (row ? 0.65 : 0.16), shed = kind === 'shed'; // narrow ones with a flat roof stand in rows in the old parts of a town
  const side = { tint: pick(SIDINGS), trim: 0xb9b7ae, ...(bricks ? { m: brick, skin: SKIN.brick, row: 0.2, long: 0.9, nail: [4e4, 9e4], tint: 0 } : {}) }, roof = pick(ROOFS), door = 0x4a2f26;
  wings ??= usual(p, floors, rise);
  rooms ??= wings;
  const plans = storeyPlans(p, rooms), { entry, garage } = at0 ?? doors({ base, H, land, way, kind }, plans.map((all) => all.flatMap((q) => sides(q, S)))), lie = land ? lies(land) : null, gate = GATES[seed % GATES.length]; // the walls of every storey, and where one gets in
  for (const [x, z, w, d] of tiles(p, 1.7)) k.one([x, base / 2, z], [w, base, d], { m: concrete, skin: SKIN.formed, firm: 1.5 });
  if (!bricks) plans.forEach((all, f) => all.forEach((q) => q.forEach((b, i) => { // boards on the outer corners
    const a = q[(i + q.length - 1) % q.length], c = q[(i + 1) % q.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.hypot(c[0] - b[0], c[1] - b[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], v = [(c[0] - b[0]) / m, (c[1] - b[1]) / m];
    if (u[0] * v[1] - u[1] * v[0] > -0.7 || Math.min(l, m) < 0.6) return;
    const o = { m: wood, skin: SKIN.paint, tint: side.trim, nail: [1.5e4, 3e4], lay: 3, few: 4 }, y0 = base + f * H - (f ? deck : 0), y1 = base + f * H + inner, y = (y0 + y1) / 2, h = y1 - y0 - 0.004;
    k.one([b[0] + v[0] * (S - 0.024) / 2 - v[1] * 0.012, y, b[1] + v[1] * (S - 0.024) / 2 + v[0] * 0.012], [S + 0.024, h, 0.024], { q: k.turnTo([v[0], 0, v[1]]), ...o });
    k.one([b[0] - u[0] * 0.05 - u[1] * 0.012, y, b[1] - u[1] * 0.05 + u[0] * 0.012], [0.1, h, 0.024], { q: k.turnTo([u[0], 0, u[1]]), ...o });
  })));
  plans.forEach((all, f) => {
    const y = base + f * H, walls = all.flatMap((q) => sides(q, S)), long = walls.reduce((a, b) => (b.l > a.l ? b : a)), cellar = !f && sink > 0.3; // that one is half in the ground: poured concrete where the slope is, and nobody lives in there
    for (const [i, w] of walls.entries()) {
      if (cellar && [0.1, 0.3, 0.5, 0.7, 0.9].every((t) => lie(...spot(w, t * w.l, 0.5)) > y + 0.5 * inner)) {
        const n = Math.max(1, Math.round(w.l / 1.6)), u = [(w.b[0] - w.a[0]) / w.l, 0, (w.b[1] - w.a[1]) / w.l];
        for (let j = 0; j < n; j++) { const [x, z] = spot(w, (j + 0.5) * w.l / n, -S / 2); k.one([x, y + inner / 2, z], [w.l / n - 0.002, inner - 0.002, S], { q: k.turnTo(u), m: concrete, skin: SKIN.formed, firm: 1.5 }); }
        continue;
      }
      const holes = [], here = (d) => d && d.f === f && d.w === i, win = (at, ww, up = 0.8, h = 1.35, pane = 1) => {
        const top = Math.min(up + h, inner - 0.2), low = lie ? Math.max(up, dug(lie, w, at, ww, y) + 0.18) : up; // where the ground stands high at the wall it is only a low one, right under the ceiling
        if (top - low > 0.38) holes.push({ at, w: ww, y: low, h: top - low, pane, up: top - low < 0.75 ? 1 : 2, frame: 0xb9b7ae });
      };
      if (shed) { if (w === long && w.l > 3) holes.push({ at: w.l / 2 - Math.min(2.4, w.l - 1) / 2, w: Math.min(2.4, w.l - 1), y: 0, h: Math.min(2.05, inner - 0.15), door: 0xa9a79c }); } else {
        if (here(garage)) holes.push({ at: garage.at, w: garage.wide, y: 0, h: Math.min(2.12, inner - 0.2), door: gate, rows: 4, lights: seed % 5 > 1 });
        if (here(entry)) holes.push({ at: entry.at, w: entry.wide, y: 0, h: Math.min(2.05, inner - 0.2), door });
        for (let n = Math.max(1, Math.floor(w.l / 2.7)), i = 0; i < n; i++) { const at = w.l * (i + 0.5) / n - 0.5, big = !f && roll() < 0.3; if (w.l < 2 || roll() < 0.12 || holes.some((g) => at < g.at + g.w + 0.3 && at + (big ? 1.7 : 1.1) > g.at - 0.3)) continue; win(at, big && w.l / n > 2.6 ? 1.6 : 1, big ? 0.6 : 0.85, big ? 1.5 : 1.25, big && w.l / n > 2.6 ? 2 : 1); }
        holes.sort((a, b) => a.at - b.at);
      }
      framed(k, w.a, w.b, y, inner, { holes: holes.filter((g) => g.at > 0.2 && g.at + g.w < w.l - 0.2), siding: side, inside: shed ? null : pick([0xa39f92, 0x9aa19a, 0xa3a097]), roll, below: f ? deck : 0, filled: !shed && k.wide < 1.4 });
    }
    if (!shed) rooms.forEach(({ box: [x0, z0, x1, z1], floors: up }, n) => {
      if (up <= f) return;
      const w = x1 - x0 - 2 * S, d = z1 - z0 - 2 * S, a = [x0 + S, z0 + S], inside = pick([0xa39f92, 0x9aa19a, 0xa3a097]), wide = w >= d, m = [(x0 + x1) / 2, (z0 + z1) / 2];
      const wall = (u, v, at) => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]); if (l > 1.6) framed(k, u, v, y, inner, { holes: [{ at: Math.max(0.3, Math.min(l - 1.3, l * at)), w: 0.9, y: 0, h: 2.05 }], inside, roll, gap: 0.55 * k.wide }); };
      if (cellar) { if (Math.min(w, d) > 5) wall(wide ? [a[0], m[1] + 0.063] : [m[0] - 0.063, a[1]], wide ? [a[0] + w, m[1] + 0.063] : [m[0] - 0.063, a[1] + d], 0.25); } else if (Math.min(w, d) > 5) { // the wall in the middle that carries the floor, and one across on both sides of it
        if (wide) { wall([a[0], m[1] + 0.063], [a[0] + w, m[1] + 0.063], 0.25); wall([m[0] - 0.4 - w * 0.1, z1 - S], [m[0] - 0.4 - w * 0.1, m[1] + 0.064], 0.3); wall([m[0] + w * 0.12, m[1] - 0.063], [m[0] + w * 0.12, a[1]], 0.3); } else { wall([m[0] - 0.063, a[1]], [m[0] - 0.063, a[1] + d], 0.25); wall([a[0], m[1] + d * 0.1], [m[0] - 0.064, m[1] + d * 0.1], 0.3); wall([m[0] + 0.063, m[1] - d * 0.12], [x1 - S, m[1] - d * 0.12], 0.3); }
      } else if (n && !f) wall(wide ? [m[0], z1 - S] : [a[0], m[1]], wide ? [m[0], a[1]] : [x1 - S, m[1]], 0.3);
      for (let i = 0, want = cellar ? 0 : Math.min(9, Math.round(w * d / 9)); i < want; i++) { // furniture along the walls
        const e = roll() < 0.5 ? -1 : 1, across = roll() < 0.5, u = (roll() - 0.5) * 0.7, wall = beside(p, ...(across ? [m[0] + u * w, m[1] + e * (d / 2 + S)] : [m[0] + e * (w / 2 + S), m[1] + u * d])) < 0.4, what = pick(f ? ['bed', 'dresser', 'shelf', 'bed'] : ['sofa', 'table', 'shelf', 'tv', 'chair', wall ? 'kitchen' : 'table', 'fridge']); // a kitchen hangs on a wall
        const off = BACK(what) + 0.004, at = across ? [m[0] + u * w, m[1] + e * (d / 2 - off)] : [m[0] + e * (w / 2 - off), m[1] + u * d], turn = across ? (e < 0 ? 0 : Math.PI) : (e < 0 ? Math.PI / 2 : -Math.PI / 2);
        if (within(p, ...at)) FURNITURE(k, what, [at[0], y + 0.001, at[1]], turn, roll);
      }
      if (f < up - 1) { // the floor ends behind the boards of the outer walls
        const [a, b, c, d] = [[x0, m[1]], [m[0], z0], [x1, m[1]], [m[0], z1]].map((q, i) => (beside(p, ...q) < 0.3 ? 0.044 : 0) * (i < 2 ? 1 : -1) + [x0, z0, x1, z1][i]);
        if (wide) joists(k, [a, b], [c, d], y + H, { deep: deck - 0.038, roll }); else k.at([m[0], 0, m[1]], Math.PI / 2, () => joists(k, [m[1] - d, a - m[0]], [m[1] - b, c - m[0]], y + H, { deep: deck - 0.038, roll }));
      }
    });
  });
  const cover = ({ box: [x0, z0, x1, z1], floors: up, kind: form, way, rise: r, held, shut = [], on = [] }, n) => { // a roof over each
    const w = x1 - x0, d = z1 - z0, m = [(x0 + x1) / 2, (z0 + z1) / 2], top = base + up * H - deck, o = { roof, roll, held, ends: { tint: side.tint || 0x9a8f78 } }, sides = (order) => order.map((i) => (shut[i] ? on[i] || 0 : n ? 0.25 : 0.35)), turned = (a, f) => (a ? k.at([m[0], 0, m[1]], a, () => f([-d / 2, -w / 2], [d / 2, w / 2], sides(a > 0 ? [3, 0, 1, 2] : [1, 2, 3, 0]))) : f([x0, z0], [x1, z1], sides([0, 1, 2, 3]))); // sides: how far it reaches over the walls, in the order it has after the turn
    if (r < 0.4 || form === 'flat') { const flat = { deep: 0.2, roll, top: { skin: SKIN.bitumen }, under: shed ? null : undefined }, y = top + (shed ? 0.22 : 0.238); if (Math.min(w, d) < 1) { for (const [x, z, a, b] of tiles([[x0, z0], [x0, z1], [x1, z1], [x1, z0]], 1.2)) k.one([x, top + 0.06, z], [a, 0.12, b], { m: wood, skin: SKIN.bitumen, inner: SKIN.lumber, out: 2 }); return; } if (w >= d) joists(k, [x0, z0], [x1, z1], y, flat); else k.at([m[0], 0, m[1]], Math.PI / 2, () => joists(k, [z0 - m[1], x0 - m[0]], [z1 - m[1], x1 - m[0]], y, flat)); return; }
    if (form === 'lean') { if (way < 2) turned(way ? -Math.PI / 2 : Math.PI / 2, (a, b, over) => lean(k, a, b, top, r, { ...o, over })); else k.at([m[0], 0, m[1]], way === 2 ? 0 : Math.PI, () => lean(k, [-w / 2, -d / 2], [w / 2, d / 2], top, r, { ...o, over: sides(way === 2 ? [0, 1, 2, 3] : [2, 3, 0, 1]) })); return; }
    turned(form === 'hip' ? (w >= d ? 0 : Math.PI / 2) : way * Math.PI / 2, (a, b, over) => trusses(k, a, b, top, r, { ...o, over, on: way ? [on[3], on[1]] : [on[0], on[2]], hip: form === 'hip' }));
  };
  const high = (w, x, z) => over({ kind: w.kind, way: w.kind === 'hip' || w.kind === 'flat' ? 0 : w.way, eave: base + w.floors * H, rise: w.rise }, w.box, x, z), out = ({ box: b }, x, z) => x < b[0] || x > b[2] || z < b[1] || z > b[3];
  wings.forEach((w, n) => {
    const from = k.list.length;
    cover(w, n);
    const inner = w.box.map((v, i) => v + (w.on?.[i] ? (i < 2 ? 0.8 : -0.8) : 0)), others = wings.filter((q) => q !== w && q.on?.some(Boolean)).map((q) => ({ q, box: q.box.map((v, i) => v + (i < 2 ? -1 : 1) * (q.on[i] ? q.on[i] + 0.4 : 0.1)) })), meets = (x, z) => others.some(({ q, box }) => !out({ box }, x, z) && Math.abs(high(q, x, z) - high(w, x, z)) < 0.6), small = (b) => { // small shingles where they get sawn off
      if (b.skin !== SKIN.shingles || b.lay !== 2 || !((w.on?.some(Boolean) && out({ box: inner }, b.p[0], b.p[2])) || meets(b.p[0], b.p[2]))) return [b];
      const [u, v] = [0, 1, 2].filter((i) => b.s[i] > 0.1), a = axis(b, u), c = axis(b, v);
      return v === undefined ? [b] : [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([e, f]) => ({ ...b, s: b.s.map((x, i) => (i === u || i === v ? x / 2 : x)), p: b.p.map((x, i) => x + (a[i] * e * b.s[u] + c[i] * f * b.s[v]) / 4) }));
    };
    k.list.push(...k.list.splice(from).flatMap(small).filter((b) => {
      b.wing = n;
      if (!w.on?.some(Boolean) || !out(w, b.p[0], b.p[2])) return true;
      const o = wings.find((q) => q !== w && !out(q, b.p[0], b.p[2])); // over another roof only what is higher than that one stays
      if (!o) return true;
      b.late = 0.5; // that one was there first
      if (b.skin !== SKIN.lumber) return high(w, b.p[0], b.p[2]) > high(o, b.p[0], b.p[2]) + 0.03;
      const long = b.s.indexOf(Math.max(...b.s)), a = axis(b, long), at = [];
      for (let t = -b.s[long] / 2; t <= b.s[long] / 2; t += 0.05) { const x = b.p[0] + a[0] * t, z = b.p[2] + a[2] * t; if (high(w, x, z) > high(o, x, z) + 0.24) at.push(t); }
      if (at.length < 7) return false;
      b.s[long] = at.at(-1) - at[0];
      b.p = b.p.map((v, i) => v + a[i] * (at[0] + at.at(-1)) / 2);
      return true;
    }));
    w.on?.forEach((far, i) => { // a strip along the line where the two slopes meet
      if (!far) return;
      const c = i % 2, m = (w.box[1 - c] + w.box[3 - c]) / 2, wide = (w.box[3 - c] - w.box[1 - c]) / 2, spot = (t, v) => { const p = [0, 0]; p[c] = w.box[i] + (i < 2 ? -t : t); p[1 - c] = m + v; return p; }, higher = (t, v) => { const p = spot(t, v), o = wings.find((q) => q !== w && !out(q, ...p)) ?? (t < 0 ? wings.find((q) => q !== w && !out(q, ...spot(0.1, v))) : null); return o ? high(w, ...p) - high(o, ...p) : -1; };
      for (const e of [-1, 1]) {
        const line = [];
        for (let v = 0.02; v <= wide; v += 0.1) { let t = -0.3; while (t < far + 0.3 && higher(t, e * v) > 0) t += 0.04; if (t > -0.28 && t < far + 0.3) line.push(spot(t, e * v)); } // from the edge of the higher roof, which hangs over its wall
        if (line.length < 5) continue;
        const [a, b] = [line[0], line.at(-1)].map(([x, z]) => [x, high(w, x, z), z]), g = [0, 2].map((q) => { const p = [a[0], a[2]], r = [...p]; p[q / 2] -= 0.1; r[q / 2] += 0.1; const [u, v] = spot(-0.5, e * 0.3).map((x, j) => x - [a[0], a[2]][j]); return (high(w, r[0] + u, r[1] + v) - high(w, p[0] + u, p[1] + v)) / 0.2; }), l = Math.hypot(g[0], 1, g[1]), N = [-g[0] / l, 1 / l, -g[1] / l]; // N: straight up from this roof
        let U = cross3(N, b.map((x, j) => x - a[j]));
        const s = Math.hypot(...U), mid = a.map((x, j) => (x + b[j]) / 2);
        U = U.map((x) => x / s);
        const gain = (k) => { const x = mid[0] + 0.2 * k * U[0], z = mid[2] + 0.2 * k * U[2], o = wings.find((q) => q !== w && !out(q, x, z)); return o ? high(w, x, z) - high(o, x, z) : 1; };
        if (gain(-1) > gain(1)) U = U.map((x) => -x);
        const from = k.list.length, lift = (p) => p.map((x, j) => x + U[j] * 0.27 + N[j] * 0.052);
        k.board(lift(a), lift(b), [0.02, 0.46], { up: U, cut: 1.1, dice: roll, ...cap(roof) });
        for (let q = from; q < k.list.length; q++) Object.assign(k.list[q], { wing: n, late: 0.75 });
      }
    });
  });
  for (const c of stacks) { // they reach down into the attic, and the roof closes around them
    const w = wings.find(({ box: b }) => c.x >= b[0] && c.x <= b[2] && c.z >= b[1] && c.z <= b[3]);
    if (!w || Math.min(w.box[2] - w.box[0], w.box[3] - w.box[1]) < 2) continue;
    const [x, z] = [0, 1].map((i) => Math.max(w.box[i] + 0.6, Math.min(w.box[i + 2] - 0.6, i ? c.z : c.x))), y = over({ kind: w.kind, way: w.kind === 'hip' || w.kind === 'flat' ? 0 : w.way, eave: base + w.floors * H, rise: w.rise }, w.box, x, z);
    k.at([x, y - 1.05, z], 0, () => chimney(k, [0, 0], c.wide, c.wide, c.up + 1.3, { roll, tie: true, late: true }));
  }
}

// ------------------------------------------------ houses with floors of concrete

const STYLES = {
  flats: [['brick', 0], ['oldbrick', 0], ['palebrick', 0], ['brick', 0x7a4a38]], office: [['panels', 0xa9a69c], ['bands', 0xb4b0a4], ['brick', 0], ['glass', 0x20282d], ['panels', 0x8f8c84], ['palebrick', 0]], school: [['brick', 0], ['palebrick', 0], ['brick', 0x8a5a42]], shop: [['brick', 0], ['stucco', 0xa8a294], ['palebrick', 0]], parking: [['panels', 0x9c998f]],
};
const SKINS = { brick: [brick, SKIN.brick], oldbrick: [brick, SKIN.oldbrick], palebrick: [brick, SKIN.palebrick], panels: [concrete, SKIN.panels], stucco: [brick, SKIN.stucco], bands: [concrete, SKIN.panels], glass: [concrete, SKIN.panels], fins: [stone, SKIN.panels], ashlar: [stone, SKIN.ashlar] };

const TINTS = { fins: 0xd9d6cc, glass: 0x20282d };
/** What the walls of one with several floors look like: [style, color]. The map without Google paints them the same way, see facade.js. roll: its dice, see dice(). */
export function dressed({ floors, kind, made = '', old }, roll) {
  const tower = floors > 8, list = STYLES[kind] ?? STYLES.office, cut = /stone|marble|granite/i.test(made);
  let [style, tint] = tower && kind !== 'flats' ? [['fins', 0xd9d6cc], ['glass', 0x20282d], ['bands', 0xb8b4aa], ['fins', 0xcfc8b8]][Math.floor(roll() * 4)] : list[Math.floor(roll() * list.length)];
  const said = /brick/i.test(made) ? (old ? 'oldbrick' : 'brick') : /glass/i.test(made) ? 'glass' : cut ? 'fins' : style; // what the list says goes before luck, and brings its own color along
  if (said !== style) [style, tint] = [said, TINTS[said] ?? 0];
  if (old && kind !== 'parking' && !/glass|brick/i.test(made)) [style, tint] = cut || kind === 'office' || tower ? ['ashlar', [0xc9c0ab, 0xb9ae98, 0xc4bcae][Math.floor(roll() * 3)]] : ['oldbrick', 0]; // the state house of 1899 is no tower of glass
  return [style, tint];
}

function storeys(k, { poly: p, floors, H, seed, kind, made, old, layers, gear = true }, box, c) { // gear: does anything stand on its roof? Not where the picture of the real one goes on it (portraits.js)
  const roll = dice(seed), tower = floors > 8, [style, tint] = dressed({ floors, kind, made, old }, roll); // the same dice for every part, so they match
  const [m, skin] = SKINS[style], open = kind === 'parking', slab = tower ? 0.28 : 0.22, t = m === brick ? 0.3 : 0.2, cut = Math.min(5.5, Math.max(1, c)), high0 = c > 2.6 && floors > 5 && !open, rowH = m === brick ? Math.min(1.3, Math.max(0.5, c * 0.42)) : Math.min(2, Math.max(0.8, c * 0.6));
  const frame = paint(style === 'glass' ? 0x2b3034 : 0x6d7074, steel, { firm: 0.35 }), inside = { inner: SKIN.paint, innerTint: 0xa8a69c }, wall = { m, skin, tint, ...inside }, bare = { ...wall, inner: undefined, innerTint: undefined, out: 6, dress: true, face: true }; // the posts at its corners: two of their sides are outside
  const cover = open ? { skin: SKIN.formed } : { skin: [SKIN.carpet, SKIN.floor, SKIN.tile][Math.floor(roll() * 3)], tint: [0x4f5760, 0x5a5348, 0x46505a][Math.floor(roll() * 3)], inner: SKIN.ceiling, innerTint: 0xaeaca4 };
  const inBox = (x, z) => !box || (x > box[0] && x < box[2] && z > box[1] && z < box[3]), grid = Math.max(1, Math.round((high0 ? 9 : 6.2) / c)), w = tower ? 0.75 : 0.42, all = []; // all: where columns stand
  const halls = [], levels = (layers ?? [{ poly: p, from: 0, to: floors }]).map(({ poly, from, to, hall, spire }) => { // what every part of it needs, from the ground up
    const floor = tiles(inset(poly, t), c, box), under = (x, z) => [[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1]].filter(([u, v]) => floor.some(([a, b, c0, d]) => Math.abs(a - x - u) < c0 / 2 && Math.abs(b - z - v) < d / 2)).length > 2; // is there a floor to carry?
    const X = [...new Set(floor.map((f) => +(f[0] - f[2] / 2).toFixed(2)))].sort((a, b) => a - b), Z = [...new Set(floor.map((f) => +(f[1] - f[3] / 2).toFixed(2)))].sort((a, b) => a - b), posts = all.filter(([x, z]) => within(poly, x, z) && beside(poly, x, z) > 0.9 && under(x, z)); // columns go on from below
    for (let i = Math.ceil(grid / 2); i < X.length; i += grid) for (let j = Math.ceil(grid / 2); j < Z.length; j += grid) if (within(poly, X[i], Z[j]) && beside(poly, X[i], Z[j]) > 1.2 && inBox(X[i], Z[j]) && under(X[i], Z[j]) && (!(high0 || layers) || posts.every(([x, z]) => Math.hypot(x - X[i], z - Z[j]) > (high0 ? 7 : 4)))) posts.push([X[i], Z[j]]);
    if (spire) for (const q of inset(poly, 0.65)) if (under(...q) && inBox(...q)) posts.push(q); // the top of a bell tower stands on four piers, and they go on all the way down
    all.push(...posts.filter((q) => !all.includes(q)));
    const corners = [], edges = sides(poly, t, corners).flatMap((s) => cutLine(poly.map((a) => a), nudge(s, 0.02), nudge(s, 0.02, true), box).map(([u, v]) => ({ a: along(s, u), b: along(s, v), l: s.l * (v - u), i: s.i }))).filter((s) => s.l > 0.3);
    const seams = box ? [[[box[0], box[1]], [box[0], box[3]]], [[box[2], box[3]], [box[2], box[1]]], [[box[2], box[1]], [box[0], box[1]]], [[box[0], box[3]], [box[2], box[3]]]].flatMap(([a, b]) => cutLine(inset(poly, t), a.map((x, q) => x + 1e-3 * Math.sign((box[q] + box[q + 2]) / 2 - x)), b.map((x, q) => x + 1e-3 * Math.sign((box[q] + box[q + 2]) / 2 - x)), null).map(([u, v]) => ({ a: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], b: [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v] }))).filter((s) => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 0.6) : [], shaft = [];
    let core = null;
    if (floors > 3 && !open) { // elevators and stairs in the middle, in walls of concrete
      const room = tower ? 6 : 4.5, w0 = tower ? 4.2 : 2.6;
      core = halls.concat(posts.map((q) => q).sort((a, b) => Math.hypot(...a) - Math.hypot(...b)), [[0, 0]]).find(([x, z]) => within(poly, x, z) && beside(poly, x, z) > room && inBox(x - w0, z) && inBox(x + w0, z) && inBox(x, z + 0.6 + w0)) ?? null;
      if (core) { const [x, z] = core, x0 = x - w0, x1 = x + w0, z0 = z + 0.6, z1 = z + 0.6 + w0; if (!halls.includes(core)) halls.push(core); shaft.push([[x0, z1], [x1, z1]], [[x1, z0], [x0, z0]], [[x1, z1 - 0.3], [x1, z0 + 0.3]], [[x0, z0 + 0.3], [x0, z1 - 1.5]]); }
    }
    return { poly, floor, posts, edges, corners: corners.filter(([x, z]) => inBox(x, z)), seams, shaft, core, from, to, hall };
  });
  if (layers) for (const q of levels) for (const o of levels) if (o !== q && q.from && o.to <= q.from) for (const s of q.posts) if (!o.posts.includes(s) && within(o.poly, ...s) && beside(o.poly, ...s) > (o.hall ? 0.45 : 0.9)) o.posts.push(s); // what stands on a lower part goes on down through it
  /** What a part adds in a storey: where two are in each other only one of them counts. */
  const views = new Map(), view = (j, f) => {
    if (!layers) return levels[j];
    const near = levels.filter((o, i) => i !== j && f >= o.from && f < o.to), key = j + ':' + near.map((o) => levels.indexOf(o)).join();
    if (!views.has(key)) {
      const q = levels[j], first = near.filter((o) => levels.indexOf(o) < j), free = (x, z) => !near.some((o) => within(o.poly, x, z) && beside(o.poly, x, z) > 0.3);
      const pieces = (s) => { let list = [[0, 1]]; for (const o of near) { const cuts = cutLine(o.poly, nudge(s, t / 2), nudge(s, t / 2, true), null).filter(([u, v]) => { const [x, z] = along({ a: nudge(s, t / 2), b: nudge(s, t / 2, true) }, (u + v) / 2); return beside(o.poly, x, z) > 0.3; }); for (const [u, v] of cuts) list = list.flatMap(([a, b]) => [[a, Math.min(b, u)], [Math.max(a, v), b]].filter(([x, y]) => y - x > 1e-6)); } return list.map(([u, v]) => ({ ...s, a: along(s, u), b: along(s, v), l: s.l * (v - u) })).filter((x) => x.l > 0.3); };
      views.set(key, { ...q, floor: q.floor.filter(([x, z]) => !first.some((o) => within(o.poly, x, z))), posts: q.posts.filter((s) => !first.some((o) => o.posts.includes(s))), edges: q.edges.flatMap(pieces), corners: q.corners.filter(([x, z]) => free(x, z)), seams: q.seams, shaft: first.some((o) => o.core === q.core) ? [] : q.shaft });
    }
    return views.get(key);
  };
  const fine = c < 2.2, rows = c > 4 ? 1 : Math.max(1, Math.round(H / (m === brick ? 1.1 : 2.2)));
  levels.forEach(({ poly, from }, j) => { if (!from) { const first = levels.filter((o, i) => i < j && !o.from); for (const [x, z, a, b] of tiles(poly, c, box)) if (!first.some((o) => within(o.poly, x, z))) k.one([x, 0.1, z], [a, 0.2, b], { m: concrete, ...cover, firm: 1.5, out: 2 }); } });
  levels.forEach(({ poly, from, to, hall }, j) => {
    const above = (x, z) => layers && levels.some((o) => o.from <= to && o.to > to && within(o.poly, x, z));
    if (from) for (const [x, z, a, b] of view(j, from).floor) if (!levels.some((o) => o.from < from && o.to >= from && within(o.poly, x, z))) k.one([x, 0.2 + from * H - slab / 2, z], [a, slab, b], { m: concrete, ...cover, inner: SKIN.panels, innerTint: tint, out: 2, firm: 1.3 }); // the underside of what hangs over
    for (let f = from; f < to; f++) {
      const y = 0.2 + f * H, high = H - slab, { floor, posts, edges, corners, seams, shaft } = view(j, f);
      for (const [x, z] of posts) k.fill([x - w / 2, y, z - w / 2], [x + w / 2, y + high, z + w / 2], [w, fine ? 1.3 : high, w], { firm: 1.4, m: concrete, skin: open ? SKIN.formed : SKIN.paint, tint: open ? 0 : 0xa4a29a });
      for (const s of edges) facade(k, s, y, H, { f: hall ? 0 : f, floors, style: hall ? 'glass' : style, wall, t, cut, rowH, frame: hall ? paint(0x2b3034, steel, { firm: 0.35 }) : frame, kind, open, roll: dice(seed + s.i * 31), slab, c0: high0, top: f === to - 1 });
      for (const [x, z, u, v] of corners) for (let j = 0, h = (high0 && f < to - 1 ? H - JOINT : H) / rows; j < rows; j++) k.one([x, y + (j + 0.5) * h, z], [t, h, t], { q: k.turnTo([u, 0, v]), ...bare });
      for (const s of seams) k.wall(s.a, s.b, y, high, 0.14, [Math.min(2.4, cut), Math.min(2, high / 2)], { ...paint(0x9c9a90), firm: 0.8 });
      if (!open && !hall) rooms(k, poly, floor, posts, y, high, c, { roll, box, kind, f, fine });
      for (const [a, b] of shaft) k.wall(a, b, y, high, 0.3, [Math.min(4.6, Math.max(1.4, cut)), high / (fine ? 2 : 1)], { m: concrete, skin: SKIN.formed, firm: 1.3 });
      for (const [x, z, a, b] of floor) k.one([x, y + high + slab / 2, z], [a, slab, b], { m: concrete, slab: true, ...cover, ...(f === to - 1 && !above(x, z) ? { skin: SKIN.bitumen, tint: 0 } : {}), out: 2, firm: 1.1 });
    }
    if (hall) return;
    const top = 0.2 + to * H, { floor, edges, corners } = view(j, to); // the rim of the roof, and what stands on it
    for (const s of edges) k.wall(s.a, s.b, top, 0.7, t, [Math.min(2.6, cut), 0.7], { ...wall, inner: skin, innerTint: tint });
    for (const [x, z, u, v] of corners) k.one([x, top + 0.35, z], [t, 0.7, t], { q: k.turnTo([u, 0, v]), ...bare });
    const mid = floor.filter(([x, z]) => beside(poly, x, z) > 3 && !above(x, z));
    for (let i = 0, n = gear ? Math.min(5, Math.ceil(mid.length / 60)) : 0; i < n && mid.length; i++) { const [x, z] = mid[Math.floor(roll() * mid.length)], a = 1.6 + roll() * 1.6; k.one([x, top + 0.75, z], [a, 1.5, 1.8], paint(0x8a9094, sheet, { full: 0.4 })).one([x + 0.2, top + 1.62, z], [1.2, 0.24, 1.2], paint(0x33383d, sheet, { round: true, full: 0.4 })); }
  });
}
const along = (s, u) => [s.a[0] + (s.b[0] - s.a[0]) * u, s.a[1] + (s.b[1] - s.a[1]) * u];
const nudge = (s, d, end = false) => { const l = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) || 1, n = [(s.b[1] - s.a[1]) / l * d, -(s.b[0] - s.a[0]) / l * d], q = end ? s.b : s.a; return [q[0] + n[0], q[1] + n[1]]; };

const JOINT = 0.02; // the front of a tall building hangs on its floors, storey by storey, with a joint in between: if each stood on the one below, all of it would press on the windows of the lobby, and a ball could not push one of them in

/** One storey of one side. */
function facade(k, { a, b, l }, y, H, { f, floors, style, wall, t, cut, rowH, frame, kind, open, roll, slab, c0, top }) {
  const ground = !f && (kind === 'shop' || kind === 'office' || (floors > 8 && kind !== 'flats')), high = c0 && !top ? H - JOINT : H;
  if (open) { k.wall(a, b, y, 1.1, t, [Math.min(3, cut), 1.1], wall); k.wall(a, b, y + H - slab, slab, t, [Math.min(3, cut), slab], wall); return; }
  if (c0 && !(ground && l > 5)) { // tall ones: one piece from floor to floor, its windows are only seen (blocks.js)
    const n = Math.max(1, Math.round(l / cut), Math.ceil(l / LONGEST)), w = l / n, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], q = k.turnTo([u[0], 0, u[1]]), o = style === 'glass' ? { m: sheet, tint: 0x20262b, full: 1.6 } : { m: wall.m, tint: wall.tint, full: 0.6 };
    for (let i = 0; i < n; i++) k.one([a[0] + u[0] * (i + 0.5) * w + u[1] * t / 2, y + high / 2, a[1] + u[1] * (i + 0.5) * w - u[0] * t / 2], [w, high, t], { q, out: 4, rim: true, skin: SKIN.front, style: { fins: 0, bands: 1, glass: 3 }[style] ?? 2, inner: SKIN.paint, innerTint: 0xa8a69c, ...o });
    return;
  }
  if (style === 'glass' || style === 'fins' || (ground && l > 5)) { // panes from floor to floor, between strips of wall
    const bay = style === 'fins' ? Math.min(3, Math.max(1.6, cut)) : Math.min(3.2, Math.max(1.5, cut)), n = Math.max(1, Math.round(l / bay)), w = l / n, fin = style === 'fins' ? 0.42 * w : ground && style !== 'glass' ? 0.25 * w : 0.09, foot = ground ? 0.12 : 0.85, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], turn = k.turnTo([u[0], 0, u[1]]), nx = u[1], nz = -u[0];
    const put = (from, to, y0, y1, deep, thick, o) => k.one([a[0] + u[0] * (from + to) / 2 + nx * deep, (y0 + y1) / 2, a[1] + u[1] * (from + to) / 2 + nz * deep], [to - from, y1 - y0, thick], { q: turn, out: 4, ...o });
    const rows = Math.max(1, Math.ceil(high / Math.min(5.5, Math.max(1.4, cut)))), up = Math.max(1, Math.ceil((high - foot - 0.35) / 3.2)), post = style === 'glass' ? frame : wall;
    for (let i = 0; i < n; i++) {
      for (let r = 0; r < rows; r++) put(i * w, i * w + fin, y + high * r / rows, y + high * (r + 1) / rows, t / 2, t, post);
      put(i * w + fin, (i + 1) * w, y, y + foot, t / 2, t * 0.8, style === 'glass' ? paint(0x2f3a40, sheet, { inner: SKIN.paint, innerTint: 0xa8a69c, firm: 0.5 }) : wall);
      put(i * w + fin, (i + 1) * w, y + high - 0.35, y + high, t / 2, t * 0.8, style === 'glass' ? paint(0x2f3a40, sheet, { inner: SKIN.paint, innerTint: 0xa8a69c, firm: 0.5 }) : wall);
      for (let r = 0; r < up; r++) { const y0 = y + foot + (high - foot - 0.35) * r / up, y1 = y + foot + (high - foot - 0.35) * (r + 1) / up; put(i * w + fin, (i + 1) * w, y0, y1, t * 0.35, 0.05, { m: glass }); }
    }
    return;
  }
  if (style === 'bands' || style === 'panels') { // large panels of concrete with windows between them, in rows or one by one
    const row = style === 'bands', n = Math.max(1, Math.round(l / (row ? Math.max(3, cut) : Math.max(2.9, cut)))), w = l / n, foot = 0.9, tall = Math.min(row ? 1.75 : 1.6, high - foot - 0.5), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], q = k.turnTo([u[0], 0, u[1]]), jamb = row ? 0 : Math.min(0.7, w * 0.24), bar = 0.06, few = cut > 2.4;
    const put = (from, to, y0, y1, deep, thick, o) => k.one([a[0] + u[0] * (from + to) / 2 + u[1] * deep, y + (y0 + y1) / 2, a[1] + u[1] * (from + to) / 2 - u[0] * deep], [to - from, y1 - y0, thick], { q, out: 4, ...o });
    for (let i = 0; i < n; i++) {
      const c = i * w, d = c + w;
      put(c, d, 0, foot, t / 2, t, wall);
      put(c, d, foot + tall, high, t / 2, t, wall);
      if (jamb) { put(c, c + jamb, foot, foot + tall, t / 2, t, wall); put(d - jamb, d, foot, foot + tall, t / 2, t, wall); }
      const e = c + jamb, g = d - jamb, m = Math.max(1, Math.round((g - e) / (few ? 3 : 1.5))), x = (g - e) / m;
      for (let j = 0; j <= m; j++) { const v = Math.min(g - bar, Math.max(e, e + j * x - bar / 2)); put(v, v + bar, foot + bar, foot + tall - bar, t * 0.45, 0.09, frame); }
      for (const v of [foot, foot + tall - bar]) put(e, g, v, v + bar, t * 0.45, 0.1, frame);
      for (let j = 0; j < m; j++) { const v = e + j * x + (j ? bar / 2 : bar), z = e + (j + 1) * x - (j === m - 1 ? bar : bar / 2); put(v, z, foot + bar, foot + tall - bar, t * 0.45, 0.03, { m: glass, tint: row ? 0x20282d : 0 }); }
    }
    return;
  }
  const holes = [], band = false, each = band ? Math.max(3, cut * 1.2) : Math.max(2.4, cut), n = Math.floor((l - 0.8) / each), w = band ? each - 0.35 : kind === 'school' ? Math.min(2.2, each - 0.7) : 1.3, h = band ? 1.7 : kind === 'school' ? 2 : 1.6;
  const lines = Math.max(1, Math.round(high / rowH)), dy = high / lines, foot = Math.max(1, Math.round(0.85 / dy)) * dy, tall = Math.max(1, Math.round(h / dy)) * dy;
  for (let i = 0; i < n; i++) if (roll() > 0.06) holes.push({ at: l / 2 + (i + 0.5 - n / 2) * each - w / 2, w, y: foot, h: Math.min(tall, high - foot - 0.3), pane: Math.max(1, Math.round(w / 1.5)), up: 1 });
  k.wall(a, b, y, high, t, [m1(cut, wall), rowH], { ...wall, holes, frame });
}
const m1 = (cut, wall) => (wall.m === brick ? Math.min(2.6, Math.max(0.85, cut * 0.75)) : Math.min(3, cut));

/** What is behind the windows: walls between rooms with gaps for doors, desks, chairs, shelves. */
function rooms(k, p, floor, posts, y, high, c, { roll, box, kind, f, fine }) {
  const seen = new Set(), wall = paint([0xa8a59a, 0x9da39c, 0xa6a296][f % 3], plaster, { firm: 0.7 });
  for (const [x, z] of posts) for (const [dx, dz] of [[1, 0], [0, 1]]) { // from column to column
    if (roll() < (c > 2.6 ? 0.8 : kind === 'office' || kind === 'shop' ? 0.62 : 0.3)) continue;
    const to = posts.find(([a, b]) => (dx ? Math.abs(b - z) < 0.05 && a > x : Math.abs(a - x) < 0.05 && b > z) && Math.hypot(a - x, b - z) < 12.5), l = to ? Math.hypot(to[0] - x, to[1] - z) : 0;
    if (l < 1.2) continue; // two that stand side by side need no wall between them
    const n = Math.max(2, Math.round(l / Math.min(4.2, Math.max(1.3, c)))), gap = Math.floor(roll() * n), q = k.turnTo([dx, 0, dz]);
    for (let i = 0; i < n; i++) for (let j = 0, m = fine ? 2 : 1; j < m; j++) if (i !== gap || (j && high > 3.4)) { const u = 0.25 + (l - 0.5) * (i + 0.5) / n; k.one([x + dx * u, y + (j + 0.5) * high / m, z + dz * u], [(l - 0.5) / n, high / m, 0.12], { q, ...wall }); }
  }
  if (!fine) return;
  for (const [x, z, a, b] of floor) {
    if (Math.min(a, b) < 0.9 || roll() > 0.085 || beside(p, x, z) < 0.9 || posts.some((s) => Math.hypot(s[0] - x, s[1] - z) < 1.1)) continue;
    const key = `${Math.round(x / 1.8)},${Math.round(z / 1.8)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    FURNITURE(k, kind === 'flats' ? ['sofa', 'bed', 'table', 'shelf', 'dresser'][Math.floor(roll() * 5)] : ['desk', 'desk', 'cabinet', 'shelf', 'desk'][Math.floor(roll() * 5)], [x, y + 0.001, z], Math.floor(roll() * 4) * Math.PI / 2, roll);
  }
}

// ------------------------------------------------ halls and churches

/** A hall of steel: columns, beams, metal sheets. */
function hall(k, { poly: p, H, floors, seed }, box, c) {
  const roll = dice(seed), t = 0.12, tint = [0x7d8a92, 0x9aa0a0, 0x8a8f7f, 0x6f7c86][Math.floor(roll() * 4)], cut = Math.max(1.2, Math.min(3, c)), high = H * floors, bay = Math.max(1, Math.round(6.5 / cut)), low = roll() < 0.5;
  const floor = tiles(inset(p, t), cut, box), inBox = (x, z) => !box || (x > box[0] && x < box[2] && z > box[1] && z < box[3]), bone = paint(0x7a5a3c, steel, { firm: 1 });
  for (const [x, z, a, b] of floor) k.one([x, 0.1, z], [a, 0.2, b], { m: concrete, skin: SKIN.formed, firm: 1.5 });
  const X = [...new Set(floor.map((f) => +(f[0] - f[2] / 2).toFixed(2)))].sort((a, b) => a - b), Z = [...new Set(floor.map((f) => +(f[1] - f[3] / 2).toFixed(2)))].sort((a, b) => a - b), xs = X.filter((_, i) => i % bay === 0 && i), zs = Z.filter((_, i) => i % bay === 0 && i);
  for (const x of xs) for (const z of zs) if (within(p, x, z) && beside(p, x, z) > 0.8 && inBox(x, z)) k.fill([x - 0.13, 0.2, z - 0.13], [x + 0.13, 0.2 + high - 0.45, z + 0.13], [0.26, 2.6, 0.26], bone);
  for (const s of sides(p, t).flatMap((s) => cutLine(p, nudge(s, 0.02), nudge(s, 0.02, true), box).map(([u, v]) => ({ a: along(s, u), b: along(s, v), l: s.l * (v - u) }))).filter((s) => s.l > 0.4)) {
    const n = Math.max(1, Math.round(s.l / 5)), foot = low ? 1.2 : 0;
    if (foot) k.wall(s.a, s.b, 0.2, foot, 0.2, [Math.min(2.2, cut), 0.6], { m: brick, skin: SKIN.palebrick });
    k.wall(s.a, s.b, 0.2 + foot, high - foot, t, [Math.min(1.8, cut), Math.min(2.7, high / 2)], { m: sheet, skin: SKIN.ribs, tint, firm: 1.4 });
    for (let i = 0; i <= n; i++) { const q = along({ a: nudge(s, t + 0.12), b: nudge(s, t + 0.12, true) }, Math.min(0.995, Math.max(0.005, i / n))); k.fill([q[0] - 0.11, 0.2, q[1] - 0.11], [q[0] + 0.11, 0.2 + high - 0.45, q[1] + 0.11], [0.22, 2.6, 0.22], { ...bone, tie: true }); }
  }
  const y = 0.2 + high;
  for (const x of [X[0] + 0.15, ...xs]) for (const [u, v] of cutLine(inset(p, t + 0.05), [x, -500], [x, 500], box)) k.board([x, y - 0.24, -500 + 1000 * u], [x, y - 0.24, -500 + 1000 * v], [0.16, 0.4], { cut: 5, dice: roll, ...bone });
  for (const [x, z, a, b] of floor) k.one([x, y, z], [a, 0.09, b], { m: sheet, skin: SKIN.bitumen, inner: SKIN.ribs, innerTint: 0x8a8f92, out: 2, tie: true, firm: 1.2 });
  for (let i = 0; i < Math.min(40, floor.length / 6); i++) { const [x, z] = floor[Math.floor(roll() * floor.length)], n = 1 + Math.floor(roll() * 3); if (beside(p, x, z) > 1.4) for (let j = 0; j < n; j++) k.one([x + 0.05 * j, 0.2 + 0.5 + j, z], [1.1, 0.98, 1.1], { m: wood, skin: SKIN.planks, tint: 0x8a6a44, full: 0.35, firm: 0.02 }); } // crates
}

/** Thick walls of stone under a steep roof. */
function church(k, { poly: p, H, rise, seed, holy }, box, c) {
  if (holy) return minster(k, holy, p, c, tiles(p, Math.max(1.6, c)), dice(seed), { sides, within, beside });
  const roll = dice(seed), t = 0.5, tint = [0x8f8a7c, 0x7d776a, 0x9a8f7a][Math.floor(roll() * 3)], bricks = roll() < 0.45, wall = bricks ? { m: brick, skin: SKIN.oldbrick } : { m: stone, skin: SKIN.fieldstone, tint }, cut = Math.max(1.1, c);
  for (const [x, z, a, b] of tiles(p, Math.max(1.6, c))) k.one([x, 0.1, z], [a, 0.2, b], { m: stone, skin: SKIN.tile, firm: 1.5 });
  for (const s of sides(p, t)) { const n = Math.floor((s.l - 1) / 4.2), rows = Math.max(1, Math.round(H / 0.75)), dy = H / rows; k.wall(s.a, s.b, 0.2, H, t, [cut, 0.75], { ...wall, holes: Array.from({ length: n }, (_, i) => ({ at: s.l / 2 + (i + 0.5 - n / 2) * 4.2 - 0.55, w: 1.1, y: 2 * dy, h: Math.max(dy, Math.round(H * 0.5 / dy) * dy), pane: 1, tint: 0x141a30 })) }); }
  rectangles(p, 4, 9).forEach(([x0, z0, x1, z1], n) => { const w = x1 - x0, d = z1 - z0, up = Math.min(rise, 0.55 * Math.min(w, d)) - 0.1 * n, m = [(x0 + x1) / 2, (z0 + z1) / 2], o = { roof: 0x3a3c40, roll, over: 0.3, gap: 1, ends: { m: brick, skin: SKIN.oldbrick, tint: 0 } }; if (up < 0.6) return; if (w >= d) trusses(k, [x0, z0], [x1, z1], 0.2 + H, up, o); else k.at([m[0], 0, m[1]], Math.PI / 2, () => trusses(k, [-d / 2, -w / 2], [d / 2, w / 2], 0.2 + H, up, o)); });
  const [r] = rectangles(p, 1, 9);
  if (r) { const wide = r[2] - r[0] >= r[3] - r[1], l = wide ? r[2] - r[0] : r[3] - r[1], m = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2]; for (let i = 0; i < l / 1.1 - 4; i++) for (const e of [-1, 1]) { const u = -l / 2 + 2.4 + i * 1.1, at = wide ? [m[0] + u, m[1] + e * 1.9] : [m[0] + e * 1.9, m[1] + u]; if (within(p, ...at)) k.at([at[0], 0.2, at[1]], wide ? Math.PI / 2 : 0, () => k.one([0, 0.45, 0], [2.4, 0.06, 0.42], { m: wood, skin: SKIN.floor, firm: 0.1 }).one([0, 0.68, -0.2], [2.4, 0.5, 0.05], { m: wood, skin: SKIN.floor, firm: 0.1 }).one([-1.1, 0.21, 0], [0.06, 0.42, 0.42], { m: wood, skin: SKIN.floor, firm: 0.1 }).one([1.1, 0.21, 0], [0.06, 0.42, 0.42], { m: wood, skin: SKIN.floor, firm: 0.1 })); } }
}
