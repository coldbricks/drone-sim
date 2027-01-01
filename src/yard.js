// What lies around a house: the bare ground as the laser found it, also under trees and cars, and what the aerial photo shows there: lawn, driveway, walks.
// Google's picture has walls, bushes and cars right where a building of our own has to stand, so a ring around it is left out (gap.js). This is for that ring.
import { whole } from './fromabove.js';
import { lane } from './lane.js';
import { beside, within } from './real.js';

const ROOM = 0.0004, R = 6378137, RAD = Math.PI / 180, NORTH = 110950;
const yOf = (lat) => R * Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)), between = (v, a, b) => Math.max(a, Math.min(b, v)), linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const middle = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];

/** Where the ground shows its own color, half as fine as the land: the bare ground as far as anybody knows it, and beyond that whatever is as flat as a street or a lawn and no house. raw, bare: heights + 5000 from south to north, n in a row, 0 where nobody knows; house: half as fine, from north to south. */
export function level({ raw, bare, house }, n) {
  const m = n / 2, out = new Float32Array(m * m), far = 6; // cells: a meter and a half
  for (let j = 0, k = 0; j < m; j++) for (let i = 0; i < m; i++, k++) {
    const o = 2 * (j * n + i), h = bare?.[o] > 0 ? bare[o] : 0, r = raw[o];
    if (h || !(r > 0) || house?.[(m - 1 - j) * m + i]) { out[k] = h; continue; }
    const a = raw[2 * i + far < n ? o + far : o - far], b = raw[2 * j + far < n ? o + far * n : o - far * n];
    if (Math.abs(a - r) < 0.45 && Math.abs(b - r) < 0.45) out[k] = r;
  }
  return out;
}

/** How high the bare ground is over the foot of a house, for spots in meters from its first corner, x to the east and z to the south. g: { x, z, s, nx, nz, v }, see bare() in scan-worker.js. Null without a scan. seen(x, z): did the laser really get down to the ground there? Then what is over it are leaves, not a roof. */
export function ground(g) {
  if (!g) return null;
  const { nx, nz, s } = g, high = Float32Array.from(atob(g.v), (c) => (c.charCodeAt(0) === 255 ? NaN : (c.charCodeAt(0) - 100) / 10)), at = (i, j) => high[between(j, 0, nz - 1) * nx + between(i, 0, nx - 1)];
  if (high.length !== nx * nz || high.every(Number.isNaN)) return null;
  const known = Uint8Array.from(high, (v) => (Number.isNaN(v) ? 0 : 1));
  while (high.some(Number.isNaN)) { // under the house nobody saw it: it goes on from all sides
    const was = high.slice();
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      if (!Number.isNaN(was[j * nx + i])) continue;
      let sum = 0, n = 0;
      for (let b = Math.max(0, j - 1); b <= Math.min(nz - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(nx - 1, i + 1); a++) if (!Number.isNaN(was[b * nx + a])) { sum += was[b * nx + a]; n++; }
      if (n) high[j * nx + i] = sum / n;
    }
  }
  const up = (x, z) => { const u = (x - g.x) / s - 0.5, v = (z - g.z) / s - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; };
  return Object.assign(up, { box: [g.x, g.z, g.x + nx * s, g.z + nz * s], seen: (x, z) => { const i = Math.floor((x - g.x) / s), j = Math.floor((z - g.z) / s); return i >= 0 && j >= 0 && i < nx && j < nz && known[j * nx + i] === 1; } });
}

/** How high Google's ground is at a house. seen: heights around it, each less what the laser says it lies over the foot. Lawns and streets agree with each other, trees and cars do not, and what is flat but higher is a roof next door. */
export function foot(seen) {
  const v = [...seen].sort((a, b) => a - b), count = v.map((from, i) => { let n = i; while (n < v.length && v[n] < from + 0.4) n++; return n - i; }), most = Math.max(...count), i = count.findIndex((n) => n >= 0.5 * most);
  return i < 0 ? null : v.slice(i, i + count[i]).reduce((a, b) => a + b, 0) / count[i];
}

// ------------------------------------------------ the photo

const kept = new Map(); // squares: a picture, or a promise of one

/** The aerial photo of a square of the map. */
export function photo(row, col) {
  const key = `${row}_${col}`;
  if (!kept.has(key)) {
    if (kept.size > 3) kept.delete(kept.keys().next().value);
    kept.set(key, lane('photos', async () => { const r = await fetch(`api/aerial?row=${row}&col=${col}`, { headers: { 'X-Drone-Sim': '1' } }); return r.ok ? whole(await r.blob()) : null; }, key).catch(() => null).then((b) => { if (!b) setTimeout(() => kept.delete(key), 60000); return b; }));
  }
  return kept.get(key);
}

/** The part of it around a house, some meters more on every side. Gives [red, green, blue] from 0 to 255 for a spot in meters from its first corner. */
export async function above(home, room) { const p = await piece(home, room); return p && seen(p); }

/** The same, still as plain numbers, for somebody who works in the background. */
export async function piece({ lat, lon, b }, room) {
  const kx = 111320 * Math.cos(lat * RAD), X = b.ring.map((p) => (p[0] - lon) * kx), Z = b.ring.map((p) => (lat - p[1]) * NORTH), x0 = Math.min(...X) - room, x1 = Math.max(...X) + room, z0 = Math.min(...Z) - room, z1 = Math.max(...Z) + room;
  const row = Math.floor((lat - (z0 + z1) / 2 / NORTH) * 100), col = Math.floor((lon + (x0 + x1) / 2 / kx) * 100), all = await photo(row, col);
  if (!all) return null;
  const west = col / 100 - ROOM, low = yOf(row / 100 - ROOM), top = yOf(row / 100 + 0.01 + ROOM), px = (x) => (lon + x / kx - west) / (0.01 + 2 * ROOM) * all.width, py = (z) => (top - yOf(lat - z / NORTH)) / (top - low) * all.height;
  const i0 = Math.floor(between(px(x0), 0, all.width - 2)), j0 = Math.floor(between(py(z0), 0, all.height - 2)), w = Math.ceil(between(px(x1), i0 + 1, all.width)) - i0, h = Math.ceil(between(py(z1), j0 + 1, all.height)) - j0;
  const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  c.drawImage(all, i0, j0, w, h, 0, 0, w, h);
  return { data: c.getImageData(0, 0, w, h).data, w, h, i0, j0, lat, lon, kx, west, low, top, wide: all.width, high: all.height };
}

/** What color such a piece has at a spot. */
export function seen({ data, w, h, i0, j0, lat, lon, kx, west, low, top, wide, high }) {
  const px = (x) => (lon + x / kx - west) / (0.01 + 2 * ROOM) * wide, py = (z) => (top - yOf(lat - z / NORTH)) / (top - low) * high;
  return (x, z) => { const u = between(px(x) - i0 - 0.5, 0, w - 1.001), v = between(py(z) - j0 - 0.5, 0, h - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, d = v - j, o = 4 * (j * w + i), e = w > 1 ? 4 : 0, f = h > 1 ? 4 * w : 0; const p = (1 - a) * (1 - d), q = a * (1 - d), r = (1 - a) * d, s = a * d, at = (k) => data[k] * p + data[k + e] * q + data[k + f] * r + data[k + e + f] * s; return [at(o), at(o + 1), at(o + 2)]; };
}

/** What the photo was multiplied with so that the usual roof is gray (balance() in scan-worker.js), found again by comparing the roof with its colors in the list. */
export function gain(scan, look) {
  if (!scan?.p || !look) return [1, 1, 1];
  const p = atob(scan.p), rest = [[], [], []];
  for (let j = 0; j < scan.nz; j++) for (let i = 0; i < scan.nx; i++) {
    const o = 3 * (j * scan.nx + i), c = [0, 1, 2].map((k) => p.charCodeAt(o + k)), was = look(scan.x + (i + 0.5) * scan.s, scan.z + (j + 0.5) * scan.s);
    if (Math.min(...c) > 25 && Math.max(...was) < 170) c.forEach((v, k) => rest[k].push(v / was[k]));
  }
  return rest[0].length > 8 ? rest.map((l) => between(middle(l), 0.7, 1.45)) : [1, 1, 1];
}

/** A spot at least `room` meters outside of an outline: right at the wall the photo shows the edge of the roof. */
export function outward(out, x, z, room) {
  const far = beside(out, x, z), inside = within(out, x, z);
  if (!inside && far >= room) return [x, z];
  let best = Infinity, n = [0, 0];
  out.forEach(([a, b], i) => { const [c, d] = out[(i + 1) % out.length], l = (c - a) ** 2 + (d - b) ** 2 || 1, t = between(((x - a) * (c - a) + (z - b) * (d - b)) / l, 0, 1), u = x - a - t * (c - a), v = z - b - t * (d - b), q = Math.hypot(u, v); if (q < best) { best = q; n = q > 1e-3 ? [u / q, v / q] : [-(d - b) / Math.sqrt(l), (c - a) / Math.sqrt(l)]; } });
  const k = inside ? -best - room : room - best;
  return [x + n[0] * k, z + n[1] * k];
}

/** The photo around a spot, an area of 1.4 m: its color, and how much it differs in there. A driveway is smooth, a bush without leaves is not. */
export function patch(look, x, z) {
  const n = AROUND.length, light = new Float64Array(n), rgb = [0, 0, 0];
  let mean = 0, off = 0;
  for (let i = 0; i < n; i++) { const c = look(x + AROUND[i][0], z + AROUND[i][1]); rgb[0] += c[0] / n; rgb[1] += c[1] / n; rgb[2] += c[2] / n; mean += (light[i] = c[0] + c[1] + c[2]) / n; }
  for (let i = 0; i < n; i++) off += (light[i] - mean) ** 2;
  return { rgb, rough: Math.sqrt(off / n) / Math.max(mean, 1) };
}
const AROUND = [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7], [0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]];
/** What grows or lies at some spots: for each { rgb: its color in full light, grass: how much of it is lawn }. seen: from patch(), or null; k: see gain(). The photo was taken in April, with long shadows and trees without leaves.
 *  So what is dark becomes like most of the rest, what is neither green nor smooth is lawn with branches over it, and lawns get as green as they are in summer. wild: 1 where there is no house, so what is pale is dry grass and not a driveway, or 0.5 under trees, where only what is yellow is. */
export function surfaces(seen, k = [1, 1, 1], wild = 0) {
  const all = seen.map((q) => { if (!q) return null; const rgb = q.rgb.map((v, i) => linear(Math.min(255, v * k[i]))), light = 0.3 * rgb[0] + 0.59 * rgb[1] + 0.11 * rgb[2]; return { light, rgb: rgb.map((v) => v / Math.max(light, 1e-4)), green: between((rgb[1] / Math.max(rgb[0], rgb[2], 1e-4) - 1.04) / 0.16, 0, 1), smooth: between((0.16 - q.rough) / 0.09, 0, 1) }; });
  const lights = all.filter(Boolean).map((q) => q.light);
  if (!lights.length) return all;
  const usual = middle(lights), lit = all.filter((q) => q && q.light > 0.7 * usual), lawn = lit.filter((q) => q.green > 0.5 || q.smooth < 0.5).length / Math.max(1, lit.length);
  return all.map((q) => {
    if (!q) return null;
    const shade = between((0.7 * usual - q.light) / (0.3 * usual), 0, 1), own = Math.max(q.green, 0.85 * (1 - q.smooth), wild === 1 ? 0.88 : wild ? 0.88 * between((q.rgb[0] / Math.max(q.rgb[2], 1e-3) - 1.2) / 0.25, 0, 1) : 0), grass = own + ((lawn > 0.35 ? 1 : lawn * 2) - own) * shade; // in the shade everything is blue
    const light = Math.min(Math.max(q.light, 0.7 * usual), 0.5), hard = q.rgb.map((v) => HARD * light ** 1.15 * (1 + (v - 1) * (1 - shade))), dry = between(q.rgb[0] / q.rgb[1] - 0.8, 0, 0.4); // a dry lawn has more red in it
    const bright = GRASS * between((light / usual) ** 0.6, 0.75, 1.3), summer = [0.6 + dry, 1.2, 0.36].map((v) => v * bright);
    return { rgb: hard.map((v, i) => between(v + (summer[i] - v) * grass, 0.004, 0.8)), grass };
  });
}
const GRASS = 0.085, HARD = 1.05; // how bright a lawn in the sun is, and pavement compared with the photo

/** Lawn, driveway, walks: what color the ground around an open house has in the photo. position: three numbers per spot, out: its outline, both in the frame, corner: where its first corner is there, lean: the photo sees a tall wall a little from the side, so much of it is left out.
 *  Gives the same numbers the mesh of wreck.js wants, three and two per spot. For a school that is twenty thousand spots against a hundred walls, so it is done in the background (bvh-worker.js). */
export function garden({ position: p, out, corner, lean, scan, photo }) {
  const look = seen(photo), n = p.length / 3, yard = new Float32Array(3 * n), cover = new Float32Array(2 * n), spots = [];
  for (let i = 0; i < n; i++) {
    const x = p[3 * i], z = p[3 * i + 2];
    if (within(out, x, z)) continue;
    const [u, v] = outward(out, x, z, lean);
    spots.push({ i, far: beside(out, x, z), seen: patch(look, u - corner[0], v - corner[1]) });
  }
  surfaces(spots.map((s) => s.seen), gain(scan, look)).forEach((s, k) => { const { i, far } = spots[k]; yard.set(s.rgb, 3 * i); cover.set([between((far - 0.12) / 0.5, 0, 1), s.grass], 2 * i); });
  return { yard, cover };
}
