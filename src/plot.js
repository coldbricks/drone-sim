// One piece of the map without Google: the ground with its photo, and what stands on it. All of it comes from public lists: heights and laser scans of the U.S. Geological Survey, aerial
// photos of the State of New York or the Department of Agriculture, outlines out of OpenStreetMap and from FEMA. The pieces are the squares of all web maps: z how fine, x and y which one.
// Knows nothing of the network and nothing of the screen.
import { pack } from './corners.js';
import { Sheet, humps, shell, tree } from './shells.js';

const RAD = Math.PI / 180, A = 6378137, E2 = 0.0066943799901413165, N = 32; // N: into how many cells the ground is cut along a side
export const LAST = 18, SHARP = 16, SIZE = 512, ROUGH = (z) => (z >= LAST ? 0 : 5 * 2 ** (LAST - 1 - z)); // the finest ones, from where on the sharp photos are used, how large the pictures are, and how far off a piece is, in meters

export const lonOf = (x, z) => x / 2 ** z * 360 - 180, latOf = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) / RAD;
export const tileOf = (lat, lon, z) => [Math.floor((lon + 180) / 360 * 2 ** z), Math.floor((1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2 * 2 ** z)];
const earth = (lat, lon, h) => { const s = Math.sin(lat * RAD), c = Math.cos(lat * RAD), n = A / Math.sqrt(1 - E2 * s * s); return [(n + h) * c * Math.cos(lon * RAD), (n + h) * c * Math.sin(lon * RAD), (n * (1 - E2) + h) * s]; };

/** A flat frame around a spot: x to the east, y up, z to the south. local(lat, lon, h): a spot in it. matrix: from it to the middle of the Earth, column by column. */
export function frame(lat, lon, h) {
  const o = earth(lat, lon, h), [sa, ca, so, co] = [Math.sin(lat * RAD), Math.cos(lat * RAD), Math.sin(lon * RAD), Math.cos(lon * RAD)], e = [-so, co, 0], u = [ca * co, ca * so, sa], s = [sa * co, sa * so, -ca];
  return { local: (a, b, c) => { const p = earth(a, b, c), d = [p[0] - o[0], p[1] - o[1], p[2] - o[2]], dot = (v) => d[0] * v[0] + d[1] * v[1] + d[2] * v[2]; return [dot(e), dot(u), dot(s)]; }, matrix: [...e, 0, ...u, 0, ...s, 0, ...o, 1] };
}

/** Where the ground, the walls and the leaves are in the picture of a piece, in pixels. near: the finest pieces have a picture of their own for the walls. */
export const ROOM = { ground: 448, edge: 4, side: 456, leaf: 56 };

/** The ground of a piece. high(lat, lon): how high it is there, over the ellipsoid. Gives the sheet and what the rest needs: { sheet, at: frame, box, low, top, pic(x, z), floor(x, z) }. */
export function ground({ z, x, y, high, size = SIZE, part = z >= SHARP ? ROOM.ground : SIZE - 2 * ROOM.edge }) {
  const lat0 = latOf(y + 0.5, z), lon0 = lonOf(x + 0.5, z), h0 = high(lat0, lon0), at = frame(lat0, lon0, h0), sheet = new Sheet(), W = N + 1, H = new Float64Array(W * W), P = new Float64Array(3 * W * W);
  let low = Infinity, top = -Infinity;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const lat = latOf(y + j / N, z), lon = lonOf(x + i / N, z), h = high(lat, lon), p = at.local(lat, lon, h);
    H[j * W + i] = h; P.set(p, 3 * (j * W + i));
    low = Math.min(low, h); top = Math.max(top, h);
  }
  const uv = (u, v) => [(ROOM.edge + part * u) / size, (ROOM.edge + part * v) / size], a = P.subarray(0, 3), b = P.subarray(3 * N, 3 * N + 3), c = P.subarray(3 * N * W, 3 * N * W + 3), wide = [(b[0] - a[0]), (c[2] - a[2])];
  const norm = (i, j) => { const l = Math.max(0, i - 1), r = Math.min(N, i + 1), o = Math.max(0, j - 1), u = Math.min(N, j + 1), g = (i1, j1, k) => P[3 * (j1 * W + i1) + k], dx = (g(r, j, 1) - g(l, j, 1)) / (g(r, j, 0) - g(l, j, 0)), dz = (g(i, u, 1) - g(i, o, 1)) / (g(i, u, 2) - g(i, o, 2)), s = Math.hypot(dx, 1, dz); return [-dx / s, 1 / s, -dz / s]; };
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) sheet.corner(...P.subarray(3 * (j * W + i), 3 * (j * W + i) + 3), ...uv(i / N, j / N), ...norm(i, j));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * W + i; if ((i + j) & 1) sheet.ix.push(k, k + W, k + 1, k + 1, k + W, k + W + 1); else sheet.ix.push(k, k + W, k + W + 1, k, k + W + 1, k + 1); }
  // an apron hangs from the edge, so nobody looks through between a fine piece and a coarse one
  const deep = Math.max(2, 0.6 * ROUGH(z)), rim = [...Array(N).keys()].flatMap((i) => [[i, 0]]).concat([...Array(N).keys()].map((j) => [N, j]), [...Array(N).keys()].map((i) => [N - i, N]), [...Array(N).keys()].map((j) => [0, N - j])), first = sheet.p.length / 3;
  for (const [i, j] of rim) { const k = 3 * (j * W + i), n = norm(i, j); sheet.corner(P[k], P[k + 1], P[k + 2], ...uv(i / N, j / N), ...n); sheet.corner(P[k], P[k + 1] - deep, P[k + 2], ...uv(i / N, j / N), ...n); }
  rim.forEach((_, k) => { const p = first + 2 * k, q = first + 2 * ((k + 1) % rim.length); sheet.ix.push(p, q, p + 1, q, q + 1, p + 1); });
  const floor = (px, pz) => { const u = Math.max(0, Math.min(N - 1e-6, (px - a[0]) / wide[0] * N)), v = Math.max(0, Math.min(N - 1e-6, (pz - a[2]) / wide[1] * N)), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, y1 = (i1, j1) => P[3 * (j1 * W + i1) + 1]; return (y1(i, j) * (1 - f) + y1(i + 1, j) * f) * (1 - g) + (y1(i, j + 1) * (1 - f) + y1(i + 1, j + 1) * f) * g; };
  const share = (px, pz) => [(px - a[0]) / wide[0], (pz - a[2]) / wide[1]];
  return { sheet, at, lat0, lon0, low, top, share, spot: uv, pic: (px, pz) => uv(...share(px, pz)), floor };
}

/** Where a roof takes its picture from: from the photo right under it. A house at the edge reaches out of the photo: then what there is of it is stretched over the whole house, or its roof would be black, or full of leaves. corners: of the house, [x, z]. */
export function cover(land, corners) {
  const at = corners.map((c) => land.share(...c)), sides = [0, 1].map((k) => { const l = at.map((q) => q[k]), lo = Math.min(...l), hi = Math.max(...l), from = Math.max(0, lo); return { lo, hi, from, by: (Math.min(1, hi) - from) / (hi - lo || 1) }; });
  if (sides.every(({ lo, hi }) => lo >= 0 && hi <= 1)) return land.pic;
  return (x, z) => land.spot(...land.share(x, z).map((v, k) => sides[k].from + (v - sides[k].lo) * sides[k].by));
}

/** Puts the houses on it whose middle is in this piece. homes: from the server, plan(b): the plan of one, or nothing. style(plan): how its walls are painted. walls: the sheet for the walls. Gives how high the highest one reaches. */
export function town({ z, x, y }, land, homes, { plan, style, walls, plain }) {
  const few = z < LAST;
  let top = land.top;
  for (const b of homes) {
    let lon = 0, lat = 0;
    for (const q of b.ring) { lon += q[0] / b.ring.length; lat += q[1] / b.ring.length; }
    const [i, j] = tileOf(lat, lon, z);
    if (i !== x || j !== y) continue;
    const r = plan(b);
    if (!r || (z < SHARP && (r.tall ?? 0) < (z < 15 ? 25 : 7) && (r.size ?? 0) < 700)) continue;
    const [lon0, lat0] = b.ring[0], [ox, , oz] = land.at.local(lat0, lon0, land.low), c = Math.cos(r.turn), s = Math.sin(r.turn), put = (u, v) => [ox + r.at[0] + u * c + v * s, oz + r.at[1] + v * c - u * s];
    const feet = r.poly.map((q) => land.floor(...put(...q))).sort((p, q) => p - q), foot = feet[feet.length >> 1], low = Math.min(12, Math.max(0.8, foot - feet[0] + 0.7));
    if (few && r.wings && r.wings.length > 3) r.few ??= { ...r, wings: r.wings.toSorted((p, q) => (q.box[2] - q.box[0]) * (q.box[3] - q.box[1]) - (p.box[2] - p.box[0]) * (p.box[3] - p.box[1])).slice(0, 3) };
    const part = few && r.few ? r.few : r, out = walls ?? land.sheet;
    if (!few && !part.humps && part.seen2) part.humps = humps(part.poly, part.seen2, part.step || 0.6, (part.base ?? 0) + part.floors * part.H);
    shell({ walls: out, roofs: land.sheet }, part, { put, y: foot, low, style: style(part), roof: cover(land, r.poly.map((q) => put(...q))), plain, few });
    top = Math.max(top, land.low + foot + (r.tall ?? 6) - land.at.local(land.lat0, land.lon0, land.low)[1]);
  }
  return top;
}

/** What the graphics card gets of a sheet: see finish() in glb.js. */
export function packed(sheet) {
  const p = Float32Array.from(sheet.p), t = Float32Array.from(sheet.t), normal = Int8Array.from(sheet.n), index = p.length / 3 < 65536 ? Uint16Array.from(sheet.ix) : Uint32Array.from(sheet.ix), low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i++) { const v = p[i], k = i % 3; if (v < low[k]) low[k] = v; if (v > high[k]) high[k] = v; }
  const mid = low.map((v, k) => (v + high[k]) / 2);
  let far = 0;
  for (let i = 0; i < p.length; i += 3) far = Math.max(far, (p[i] - mid[0]) ** 2 + (p[i + 1] - mid[1]) ** 2 + (p[i + 2] - mid[2]) ** 2);
  return { position: p, index, ball: [...mid, Math.sqrt(far)], packed: { ...pack(p, t, normal, index), peak: high[1] - mid[1] } };
}

export { tree };
