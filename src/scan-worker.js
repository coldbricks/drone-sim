// Reads the laser scan of a square of the map, some millions of points, and finds out how high every house is, all over its roof, how the bare ground lies
// around it, where the trees stand (canopy.js), and from the aerial photo what color that roof has, spot by spot. This runs once for a square, the server keeps the answer (server.py). The points come as LAZ files one after the other,
// places in the measure of web maps, heights in meters.
import { whole } from './fromabove.js';
import createLazPerf from 'laz-perf/lib/worker/laz-perf.js';
import { Canopy, KINDS } from './canopy.js';
import { match } from './footprint.js';
import { beside, within } from './real.js';

const R = 6378137, RAD = Math.PI / 180, NORTH = 110950, CELL = 0.0002, ROOM = 0.0004, AROUND = 25, GROUND = 2, NOISE = new Set([7, 18]), WATER = 9, DECK = 17; // DECK: a bridge, and no roof
const latOf = (y) => (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) / RAD, yOf = (lat) => R * Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2));
const middle = (list, part = 0.5) => { if (!list.sorted) { list.sort((a, b) => a - b); list.sorted = true; } return list[Math.min(list.length - 1, Math.floor(list.length * part))]; };

self.onmessage = async ({ data }) => { try { self.postMessage(await read(data)); } catch (err) { self.postMessage({ error: err?.message ?? String(err) }); } };

/** homes: [{ id, ring }], points: the files, photo: a Blob, one of them may be null. Gives for every id a grid { x, z, s, nx, nz } with h: heights over the ground in steps of u, p: colors, see roof.js, and g: the ground around it, see yard.js. rings: outlines the laser knows better, or that are on no list. */
async function read({ row, col, homes, points, photo }) {
  const wood = points && forest(row, col);
  if (points) await each(points, (lon, lat, y, what, last) => wood.canopy.add((lon - wood.lon) * wood.kx, (wood.lat - lat) * NORTH, y, what === GROUND, last && what !== DECK && what !== WATER)); // the first time only to see what stands there
  const rings = wood ? outlines(wood, homes) : {}, had = new Set(homes.map((h) => h.id)), all = [...homes, ...Object.keys(rings).filter((id) => !had.has(id)).map((id) => ({ id }))].map((h) => (rings[h.id] ? { id: h.id, ring: rings[h.id] } : h)).filter((h) => h.ring.length).map(plan);
  if (points) await each(points, sorter(index(all, row, col, 1), index(all, row, col, AROUND)));
  const picture = photo && await look(photo, row, col).catch(() => null), out = {};
  if (picture) picture.gain = balance(all, picture);
  for (const h of all) { const close = h.ground.filter(([far]) => far > 0.4 && far < 5).map(([, y]) => y), wide = close.length > 5 ? close : h.ground.map(([, y]) => y); h.foot = wide.length > 3 ? middle(wide, 0.35) : null; }
  const known = all.filter((h) => h.foot !== null);
  for (const h of all) if (h.foot === null) { // between tall houses the laser hardly gets down to the ground: it is about as high as next door
    const next = known.map((o) => [Math.hypot((o.lon - h.lon) * h.kx, (o.lat - h.lat) * NORTH), o.foot]).filter(([far]) => far < 70).sort((a, b) => a[0] - b[0]).slice(0, 3);
    if (next.length) h.foot = middle(next.map((n) => n[1]));
  }
  const r = (v) => Math.round(v * 1000) / 1000;
  for (const h of all) { const high = heights(h), paint = picture && colors(h, picture); if (high || paint) out[h.id] = { x: r(h.x), z: r(h.z), s: r(h.s), nx: h.nx, nz: h.nz, u: 1, ...high, ...paint, ...bare(h, r) }; }
  return { homes: out, trees: wood ? planted(wood, all) : null, rings };
}

/** Collects the points for the trees: all of the square and a bit more, in meters from its corner in the northwest. */
function forest(row, col) {
  const lat = row / 100 + 0.01 + ROOM, lon = col / 100 - ROOM, kx = 111320 * Math.cos((row / 100 + 0.005) * RAD), side = 0.01 + 2 * ROOM;
  return { lat, lon, kx, row, col, canopy: new Canopy(side * kx, side * NORTH, 12e6) };
}

/** The outlines that are not where the list of the government has them, by the numbers of the houses, and an empty one for what was only a shadow. A house on the edge belongs to the square its middle lies in: by the list, or where nobody has it on a list, by what the laser sees. */
function outlines({ lat, lon, kx, row, col, canopy }, homes) {
  const list = new Map(homes.map(({ id, ring }) => [id, ring.map(([a, b]) => [(a - lon) * kx, (lat - b) * NORTH])])), { rings, fresh } = match([...list].map(([id, poly]) => ({ id, poly })), canopy.roofs()), out = {}, fix = (v) => Math.round(v * 1e7) / 1e7;
  const mid = (p) => { const [X, Z] = [0, 1].map((k) => p.map((c) => c[k])); return [lon + (Math.min(...X) + Math.max(...X)) / 2 / kx, lat - (Math.min(...Z) + Math.max(...Z)) / 2 / NORTH]; }, here = (p) => { const [a, b] = mid(p); return Math.floor(a * 100) === col && Math.floor(b * 100) === row; };
  const put = (id, p) => { if (p.every(([x, z]) => x > 1 && z > 1 && x < canopy.wide - 1 && z < canopy.deep - 1)) out[id] = p.map(([x, z]) => [fix(lon + x / kx), fix(lat - z / NORTH)]); };
  for (const [id, p] of rings) if (here(list.get(id.split('-')[0]))) put(id, p);
  for (const p of fresh) if (here(p)) { const [a, b] = mid(p); put(`l${Math.round(b * 1e5)}_${Math.round(a * 1e5)}`, p); }
  return out;
}

/** The trees of the square, eight bytes for each, as text: where it stands (two numbers of 16 bits, from its west and its north side), how high (in quarters of a meter), how wide (tenths), where the crown begins (fifths), and which kind. */
function planted({ lat, lon, kx, row, col, canopy }, all) {
  const homes = all.map((h) => h.poly.map(([x, z]) => [x + (h.lon - lon) * kx, z + (lat - h.lat) * NORTH])), list = [], byte = (v) => Math.max(0, Math.min(255, Math.round(v)));
  for (const t of canopy.find(homes)) {
    const x = lon + t.x / kx, y = lat - t.z / NORTH, u = (x - col / 100) / 0.01, v = (row / 100 + 0.01 - y) / 0.01;
    if (u < 0 || v < 0 || u >= 1 || v >= 1) continue; // the squares next door know those
    const a = Math.floor(u * 65536), b = Math.floor(v * 65536);
    list.push([a >> 8, a & 255, b >> 8, b & 255, byte(4 * t.h), byte(10 * t.r), byte(5 * t.base), KINDS.indexOf(t.kind)]);
  }
  let text = '';
  for (const t of list) text += String.fromCharCode(...t);
  return btoa(text);
}

/** A house in meters around its first corner: x to the east, z to the south. */
function plan({ id, ring }) {
  const [lon, lat] = ring[0], kx = 111320 * Math.cos(lat * RAD), poly = ring.map(([a, b]) => [(a - lon) * kx, (lat - b) * NORTH]), X = poly.map((p) => p[0]), Z = poly.map((p) => p[1]), x = Math.min(...X) - 0.5, z = Math.min(...Z) - 0.5, w = Math.max(...X) + 0.5 - x, d = Math.max(...Z) + 0.5 - z;
  const s = Math.max(0.6, Math.sqrt(w * d / 2400)), nx = Math.max(1, Math.ceil(w / s)), nz = Math.max(1, Math.ceil(d / s));
  const gs = Math.max(3, Math.sqrt((w + 2 * AROUND) * (d + 2 * AROUND) / 1600)), gx = Math.ceil((w + 2 * AROUND) / gs), gz = Math.ceil((d + 2 * AROUND) / gs);
  return { id, lon, lat, kx, poly, x, z, w, d, s, nx, nz, cells: Array.from({ length: nx * nz }, () => []), ground: [], gs, gx, gz, bare: Array.from({ length: gx * gz }, () => []) };
}

/** Which houses are that close to a spot, or a little farther. */
function index(all, row, col, reach) {
  const n = Math.round(0.012 / CELL), x0 = col / 100 - 0.001, y0 = row / 100 - 0.001, cells = Array.from({ length: n * n }, () => null);
  for (const h of all) {
    const i = (m) => Math.max(0, Math.min(n - 1, Math.floor((h.lon + m / h.kx - x0) / CELL))), j = (m) => Math.max(0, Math.min(n - 1, Math.floor((h.lat - m / NORTH - y0) / CELL)));
    for (let b = j(h.z + h.d + reach); b <= j(h.z - reach); b++) for (let a = i(h.x - reach); a <= i(h.x + h.w + reach); a++) (cells[b * n + a] ??= []).push(h);
  }
  return (lon, lat) => { const a = Math.floor((lon - x0) / CELL), b = Math.floor((lat - y0) / CELL); return a < 0 || b < 0 || a >= n || b >= n ? null : cells[b * n + a]; };
}

/** use(lon, lat, y, what the scan says it is, was it the last echo) for every point of the files. */
async function each(points, use) {
  const L = await createLazPerf({ locateFile: () => 'laz-perf.wasm' }), size = new DataView(points);
  for (let at = 0; at < points.byteLength;) {
    const n = size.getUint32(at, true), file = new Uint8Array(points, at + 4, n), v = new DataView(points, at + 4, n);
    at += 4 + n;
    const new4 = v.getUint8(25) >= 4, form = v.getUint8(104) & 63, long = v.getUint16(105, true), count = new4 ? Number(v.getBigUint64(247, true)) : v.getUint32(107, true), [sx, sy, sz, ox, oy, oz] = [131, 139, 147, 155, 163, 171].map((o) => v.getFloat64(o, true));
    const from = L._malloc(n), one = L._malloc(long), z = new L.LASZip();
    L.HEAPU8.set(file, from);
    z.open(from, n);
    let p = new DataView(L.HEAPU8.buffer, one, long);
    for (let i = 0; i < count; i++) {
      z.getPoint(one);
      if (!p.buffer.byteLength) p = new DataView(L.HEAPU8.buffer, one, long); // the memory has grown and lies somewhere else now
      const what = form >= 6 ? p.getUint8(16) : p.getUint8(15) & 31;
      if (NOISE.has(what)) continue;
      const turns = p.getUint8(14), last = form >= 6 ? (turns & 15) === turns >> 4 : (turns & 7) === ((turns >> 3) & 7);
      use((p.getInt32(0, true) * sx + ox) / R / RAD, latOf(p.getInt32(4, true) * sy + oy), p.getInt32(8, true) * sz + oz, what, last);
    }
    z.delete();
    L._free(one);
    L._free(from);
  }
}

/** Gives every house the points on it and around it. near, around: which houses are that close, see index(). */
function sorter(near, around) {
  return (lon, lat, y, what, last) => {
    const list = (what === GROUND ? around : near)(lon, lat);
    if (!list) return;
    for (const h of list) {
      const u = (lon - h.lon) * h.kx, w = (h.lat - lat) * NORTH, a = Math.floor((u - h.x) / h.s), b = Math.floor((w - h.z) / h.s);
      if (what === GROUND) {
        if (within(h.poly, u, w)) continue;
        const c = Math.floor((u - h.x + AROUND) / h.gs), d = Math.floor((w - h.z + AROUND) / h.gs);
        if (c >= 0 && d >= 0 && c < h.gx && d < h.gz) h.bare[d * h.gx + c].push(y);
        if (u > h.x - 6 && u < h.x + h.w + 6 && w > h.z - 6 && w < h.z + h.d + 6) h.ground.push([beside(h.poly, u, w), y]);
      } else if (last && a >= 0 && b >= 0 && a < h.nx && b < h.nz) h.cells[b * h.nx + a].push(y); // the last echo went through the leaves of a tree
    }
  };
}

/** Heights over the ground, as text. */
function heights(h) {
  if ((h.foot ?? null) === null) return null;
  const high = new Float32Array(h.nx * h.nz).fill(-1);
  let filled = 0, inside = 0, top = 0;
  for (let j = 0; j < h.nz; j++) for (let i = 0; i < h.nx; i++) {
    const x = h.x + (i + 0.5) * h.s, z = h.z + (j + 0.5) * h.s, list = h.cells[j * h.nx + i];
    if (!within(h.poly, x, z) && beside(h.poly, x, z) > 0.3) continue;
    inside++;
    if (!list.length) continue;
    filled++;
    const at = (part) => middle(list, part), y = at(at(0.8) - at(0.2) > 1.2 ? 0.25 : 0.5) - h.foot; // branches over a roof: what lies lower is the roof
    top = Math.max(top, high[j * h.nx + i] = Math.max(0, y));
  }
  if (filled < 7 || filled < 0.04 * inside) return null; // black roofs swallow most of the light
  const u = Math.max(0.1, Math.ceil(top / 250 * 20) / 20);
  return { u, h: btoa(String.fromCharCode(...high.map((v) => (v < 0 ? 255 : Math.min(254, Math.round(v / u)))))) };
}

/** How the bare ground lies around it, also under trees and cars: over its foot, in steps of 10 cm, 100 is level with it, 255 where the laser saw no ground. */
function bare(h, r) {
  if ((h.foot ?? null) === null || h.bare.filter((l) => l.length).length < 5) return null;
  return { g: { x: r(h.x - AROUND), z: r(h.z - AROUND), s: r(h.gs), nx: h.gx, nz: h.gz, v: btoa(String.fromCharCode(...h.bare.map((l) => (l.length ? Math.max(0, Math.min(254, Math.round((middle(l) - h.foot) * 10) + 100)) : 255)))) } };
}

async function look(photo, row, col) {
  const b = await whole(photo), c = new OffscreenCanvas(b.width, b.height).getContext('2d', { willReadFrequently: true }), x0 = col / 100 - ROOM, y0 = yOf(row / 100 - ROOM), y1 = yOf(row / 100 + 0.01 + ROOM);
  c.drawImage(b, 0, 0);
  const { data, width, height } = c.getImageData(0, 0, b.width, b.height);
  return { data, at: (lon, lat) => { const i = Math.floor((lon - x0) / (0.01 + 2 * ROOM) * width), j = Math.floor((y1 - yOf(lat)) / (y1 - y0) * height); return i < 0 || j < 0 || i >= width || j >= height ? -1 : 4 * (j * width + i); } };
}

/** Photos from high up are too blue. Most roofs are gray, so the colors are shifted until the usual roof of the square is gray. */
function balance(all, { at, data }) {
  const red = [], blue = [];
  for (const h of all) for (let z = h.z + 1.5; z < h.z + h.d; z += 2.5) for (let x = h.x + 1.5; x < h.x + h.w; x += 2.5) {
    if (!within(h.poly, x, z) || beside(h.poly, x, z) < 1.2) continue;
    const o = at(h.lon + x / h.kx, h.lat - z / NORTH);
    if (o < 0 || data[o + 1] < 70 || data[o + 1] > 235) continue; // neither shade nor what is too bright to have a color
    red.push(data[o] / data[o + 1]);
    blue.push(data[o + 2] / data[o + 1]);
  }
  const fit = (v) => Math.max(0.75, Math.min(1.35, v));
  return red.length < 60 ? [1, 1, 1] : [fit(1.005 / middle(red)), 1, fit(0.99 / middle(blue))];
}

/** Its colors in the photo, as text: red, green and blue of every spot, all 0 where there is nothing to see. */
function colors(h, { at, data, gain }) {
  let text = '', some = 0;
  for (let j = 0; j < h.nz; j++) for (let i = 0; i < h.nx; i++) {
    const sum = [0, 0, 0], x = h.x + (i + 0.5) * h.s, z = h.z + (j + 0.5) * h.s;
    let n = 0;
    if (within(h.poly, x, z) || beside(h.poly, x, z) < 0.8) for (const [a, b] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) { const o = at(h.lon + (x + a * h.s / 3) / h.kx, h.lat - (z + b * h.s / 3) / NORTH); if (o < 0) continue; n++; const white = Math.max(0, Math.min(1, (Math.min(data[o], data[o + 1], data[o + 2]) - 170) / 60)); for (let k = 0; k < 3; k++) sum[k] += Math.min(255, data[o + k] * (gain[k] + (1 - gain[k]) * white)); } // white is white
    if (n) some++;
    for (const v of sum) text += String.fromCharCode(n ? Math.max(1, Math.round(v / n)) : 0);
  }
  return some > 3 ? { p: btoa(text) } : null;
}
