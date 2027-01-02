// The bare ground in and around a house whose picture goes: level inside, and around it as the laser scan or the picture has it. A school has twenty thousand corners there and a hundred walls, and a raid takes the pictures
// of thirty houses at once, so it is worked out in the background (bvh-worker.js). wreck.js makes meshes of it, and tells the physics.
import { ramped } from './doors.js';
import { beside, cover, fringe, onto, within } from './real.js';
import { ground } from './yard.js';

const FINE = 5; // meters: so far around the house the net is fine
export const WIDE = 14; // and about so far it reaches
export const TIGHT = 0.4; // so close to a wall the ground is level in any case: next door something may begin that is as high as a house, and it would push the foot of the wall in, and the windows on it burst
export const RING = [[0, 0], ...Array.from({ length: 10 }, (_, i) => [Math.cos(i * Math.PI / 5), Math.sin(i * Math.PI / 5)]), ...Array.from({ length: 5 }, (_, i) => [0.5 * Math.cos(i * Math.PI / 2.5), 0.5 * Math.sin(i * Math.PI / 2.5)])];
/** Where the lines of the net run, along one side of a house: fine around it, coarse farther out. V: where its corners are. */
export function lines(V) {
  const lo = Math.min(...V), hi = Math.max(...V), w = hi - lo + 2 * FINE, n = Math.ceil(w / Math.max(0.42, w / 130)), v = [];
  for (let d = WIDE; d > FINE + 1; d -= 2.2) v.push(lo - d);
  for (let i = 0; i <= n; i++) v.push(lo - FINE + i * w / n);
  for (let d = FINE + 2.2; d < WIDE + 1; d += 2.2) v.push(hi + d);
  return v;
}
/** And its triangles. nx, nz: how many lines there are each way. */
export function net(nx, nz) {
  const index = new Uint32Array(6 * (nx - 1) * (nz - 1));
  for (let j = 1, o = 0; j < nz; j++) for (let i = 1; i < nx; i++, o += 6) { const a = (j - 1) * nx + i - 1, b = a + 1, c = a + nx; index.set([a, c, b, b, c, c + 1], o); }
  return index;
}
const square = (i, j) => (i + 32768) * 65536 + j + 32768;

/** A piece of what the picture has there, out of the ground at some places. lands: { raw, x, z, half }, the one that counts last. cell: how wide their squares are, all of them lie on the same ones. box: [x0, z0, x1, z1]. Gives { px, i0, j0, w, h, cell }, 0 where nobody knows it. */
export function crop(lands, cell, [x0, z0, x1, z1]) {
  const i0 = Math.floor(x0 / cell), j0 = Math.floor(z0 / cell), w = Math.floor(x1 / cell) - i0 + 1, h = Math.floor(z1 / cell) - j0 + 1, px = new Float32Array(w * h);
  for (const { raw, x, z, half } of lands) {
    const n = Math.round(2 * half / cell), a = Math.round((x - half) / cell), b = Math.round((z - half) / cell), from = Math.max(i0, a), to = Math.min(i0 + w, a + n);
    if (to <= from) continue;
    for (let j = Math.max(j0, b); j < Math.min(j0 + h, b + n); j++) { const o = (n - 1 - j + b) * n - a; px.set(raw.subarray(o + from, o + to), (j - j0) * w + from - i0); }
  }
  return { px, i0, j0, w, h, cell };
}

/** How high the ground is around it, see #earth() in wreck.js: earth(x, z, d meters outside of the wall, open: as it is once the house breaks). */
function slope({ px, i0, j0, w, h, cell }, { top, corner, sink = 0, g }) {
  const rise = ground(g), lowest = (x, z, r) => {
    let low = Infinity;
    for (const [u, v] of RING) { const i = Math.floor((x + r * u) / cell) - i0, j = Math.floor((z + r * v) / cell) - j0, y = i < 0 || j < 0 || i >= w || j >= h ? 0 : px[j * w + i]; if (y > 0 && y < low) low = y; }
    return low < Infinity ? low - 5000 : null;
  };
  return (x, z, d, open = true) => {
    if (!rise) return Math.min(lowest(x, z, 1.7 + 0.3 * d) ?? top, top + 0.45 * Math.max(0, d - 0.9));
    return Math.min(lowest(x, z, 0.6) ?? Infinity, top + (rise(x - corner[0], z - corner[1]) + sink) * (open ? Math.min(1, d / 1.5) : 1));
  };
}

/** it: { out: its outline in the frame, others: those of its neighbors that still stand, corner, sink, g: where the laser scan is counted from, how deep it stands and that scan (or nothing), top: how high its floor is, own: one of our own plans, deep: does the ground go up to its walls
 *  as long as it stands?, close: is the picture's ground as smooth as ours? Then ours lies right under it, or its holes look like pits; ramps, built: see #doorway(), seen: see crop(), luck }. Gives the mesh of the ground { at, index, normal, cover }, the heights of its corners as long as it stands and once it is open (stand, deep), and how high the ground is along its walls (rim: five numbers per square, see #level()). */
export function plot({ out, others, corner, sink, g, top, own = false, deep = false, close = false, ramps = [], built = [], seen, rim = 3.2, luck = Math.random }) {
  const earth = slope(seen, { top, corner, sink, g }), X = out.map((p) => p[0]), Z = out.map((p) => p[1]);
  const step = (V) => { const w = Math.max(...V) - Math.min(...V) + 2 * FINE; return w / Math.ceil(w / Math.max(0.42, w / 130)); }, cell = 1.02 * Math.hypot(step(X), step(Z));
  const xs = lines(X), zs = lines(Z), nx = xs.length, m = nx * zs.length, at = new Float32Array(3 * m), shade = new Float32Array(2 * m), low1 = deep ? new Float32Array(m) : null, index = net(nx, zs.length);
  for (const [j, z] of zs.entries()) for (const [i, x] of xs.entries()) {
    const k = j * nx + i, is = within(out, x, z), d = is ? 0 : beside(out, x, z), h = is ? top : earth(x, z, d), house = !is && h > top + 0.4 && others.some((o) => within(o, x, z));
    const low = ramped(ramps, x, z, is || house ? top - (own ? 0.16 : 0.03) + 0.05 * (luck() - 0.7) : h) - (is || house ? 0 : close ? 0.02 + 0.005 * d : 0.1 + 0.02 * d);
    at.set([x, low, z], 3 * k);
    if (!is) shade.set([Math.min(1, Math.max(0, (d - 0.12) / 0.5)), 1], 2 * k); // until somebody knows better it is a lawn, in the color the picture has there (#soil)
    if (!is && !house && d < cell && top - low > 0.3) { const [u, v] = onto(out, x, z); at[3 * k] = u; at[3 * k + 2] = v; } // the floor lies higher than the street: the step down is inside of the wall, or its corners would stick out like teeth
    if (!deep) continue;
    low1[k] = low;
    if (house || d > 1.6 || (is && beside(out, x, z) > 0.6)) continue;
    at[3 * k + 1] = ramped(ramps, x, z, earth(x, z, d, false)) - (close ? 0.02 + 0.005 * d : 0.06 + 0.03 * d); // and as long as it stands: right up to its walls
  }
  return { at, index, normal: normals(at, index), cover: shade, deep: low1, stand: deep ? Float32Array.from({ length: m }, (_, k) => at[3 * k + 1]) : null, rim: border({ out, others, built, earth, rim, cell: seen.cell }) };
}

/** Which way the corners of a mesh look, each side counts as much as it is large. */
function normals(at, index) {
  const n = new Float32Array(at.length);
  for (let o = 0; o < index.length; o += 3) {
    const [a, b, c] = [3 * index[o], 3 * index[o + 1], 3 * index[o + 2]], ux = at[c] - at[b], uy = at[c + 1] - at[b + 1], uz = at[c + 2] - at[b + 2], vx = at[a] - at[b], vy = at[a + 1] - at[b + 1], vz = at[a + 2] - at[b + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const k of [a, b, c]) { n[k] += x; n[k + 1] += y; n[k + 2] += z; }
  }
  for (let k = 0; k < n.length; k += 3) { const l = Math.hypot(n[k], n[k + 1], n[k + 2]) || 1; n[k] /= l; n[k + 1] /= l; n[k + 2] /= l; }
  return n;
}

/** How high it is along the walls of an open house: for each square of the ground its numbers i and j, how high with the steps and ramps, and without them, and 0: no water there. */
function border({ out, others, built, earth, rim, cell }) {
  const X = out.map((p) => p[0]), Z = out.map((p) => p[1]), col = (v) => Math.floor(v / cell), grid = [cell / 2, cell / 2, cell, cell], box = [col(Math.min(...X) - rim), col(Math.min(...Z) - rim), col(Math.max(...X) + rim), col(Math.max(...Z) + rim)], w = box[2] - box[0] + 1, next = new Uint8Array(w * (box[3] - box[1] + 1)), known = new Map(), all = [];
  for (const p of others) { const x = p.map((q) => q[0]), z = p.map((q) => q[1]); cover(p, 1e-3, grid, [Math.max(box[0], col(Math.min(...x))), Math.max(box[1], col(Math.min(...z))), Math.min(box[2], col(Math.max(...x))), Math.min(box[3], col(Math.max(...z)))], (i, j) => { next[(j - box[1]) * w + i - box[0]] = 1; }); }
  fringe(out, rim, grid, box, (i, j, u, v, far) => {
    if (next[(j - box[1]) * w + i - box[0]]) return;
    const key = square(i >> 1, j >> 1);
    let h = far < TIGHT ? earth(u, v, 0) : known.get(key); // the ground does not change within two feet
    if (h === undefined) known.set(key, h = earth(u, v, far));
    all.push(i, j, built.length ? ramped(built, u, v, h) : h, h, 0);
  });
  return Float64Array.from(all);
}
