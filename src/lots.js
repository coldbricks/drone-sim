// Where cars stand on a parking lot. The public map (OpenStreetMap) knows the outline of a lot, and of many of them the lanes between the rows; the rest follows from how lots are built: stalls as wide and as deep as usual, on both
// sides of a lane. In Google's picture such a car is a lump that melted into the ground. So all the rows of a lot are moved together until they fit what sticks out there, and a stall has a car where something is in the way.
// Numbers in, numbers out, and nothing of it is kept; wreck.js puts the cars there.
import { beside, within } from './real.js';
import { rest } from './slices.js';

export const WIDE = 2.65, DEEP = 5.4, LANE = 6.4; // meters: a stall, and the lane in front of it
export const MOST = 240; // cars on one lot
const LOW = 0.62, HIGH = 2.7; // meters: what sticks out less than that is no car, and what sticks out more is a truck, a tree or a house
const luck = (x, z, n = 0) => { const v = Math.sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453; return v - Math.floor(v); };

const areaOf = (p) => Math.abs(p.reduce((s, [a, b], i) => { const [c, d] = p[(i + 1) % p.length]; return s + a * d - c * b; }, 0)) / 2;
/** How far a spot is from a line of several pieces. */
const from = (line, x, z) => { let best = Infinity; for (let i = 1; i < line.length; i++) { const [a, b] = line[i - 1], [c, d] = line[i], l = (c - a) ** 2 + (d - b) ** 2, t = l ? Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / l)) : 0; best = Math.min(best, Math.hypot(x - a - t * (c - a), z - b - t * (d - b))); } return best; };
/** The straight pieces of a line: corners that are none are left out. */
const straight = (line) => line.filter(([x, z], i) => { if (!i || i === line.length - 1) return true; const [a, b] = line[i - 1], [c, d] = line[i + 1], l = Math.hypot(c - a, d - b) || 1; return Math.abs((x - a) * (d - b) - (z - b) * (c - a)) / l > 0.5; });

/** Stalls on both sides of lanes: [{ x, z: its middle, u: the way along its row, n: the way in from the lane, row }]. ring: the outline, lanes: lines of [x, z]. */
export function along(ring, lanes) {
  const out = [], cells = new Map(), key = (x, z) => Math.floor(x / 6) * 65536 + Math.floor(z / 6), off = LANE / 2 + DEEP / 2;
  const free = (x, z, u) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of cells.get(key(x + 6 * i, z + 6 * j)) ?? []) { const a = x - s.x, b = z - s.z, same = Math.abs(u[0] * s.u[0] + u[1] * s.u[1]); if (same > 0.95 ? Math.abs(a * u[0] + b * u[1]) < 0.93 * WIDE && Math.abs(b * u[0] - a * u[1]) < 0.93 * DEEP : Math.hypot(a, b) < 0.46 * (WIDE + DEEP)) return false; } return true; };
  let row = 0;
  for (const line of lanes) { const l = straight(line); for (let i = 1; i < l.length; i++) {
    const [a, b] = l[i - 1], long = Math.hypot(l[i][0] - a, l[i][1] - b), u = [(l[i][0] - a) / long, (l[i][1] - b) / long];
    if (long < 4) continue;
    for (const side of [1, -1]) {
      const n = [-u[1] * side, u[0] * side], many = Math.floor(long / WIDE + 0.15), first = (long - many * WIDE) / 2 + WIDE / 2;
      row++;
      for (let k = 0; k < many; k++) {
        const s = first + k * WIDE, x = a + u[0] * s + n[0] * off, z = b + u[1] * s + n[1] * off;
        const inside = [[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([p, q]) => { const v = x + u[0] * p * WIDE * 0.45 + n[0] * q * DEEP * 0.45, w = z + u[1] * p * WIDE * 0.45 + n[1] * q * DEEP * 0.45; return within(ring, v, w) || beside(ring, v, w) < 0.6; });
        if (!inside || lanes.some((o) => from(o, x, z) < off - 0.5) || !free(x, z, u)) continue;
        const stall = { x, z, u, n, row };
        out.push(stall);
        const c = key(x, z);
        (cells.get(c) ?? cells.set(c, []).get(c)).push(stall);
      }
    }
  } }
  return out;
}

/** The ways the rows of a lot may lie, each a list of stalls. With lanes on the map there is one, without them there are several, and the ground has to say which. */
export function layouts({ ring, aisles = [] }) {
  const area = areaOf(ring), out = [];
  if (area < 60) return out;
  if (aisles.length) { const l = along(ring, aisles); if (l.length * WIDE * DEEP > 0.16 * area) return [l]; if (l.length > 3) out.push(l); }
  const ways = new Map(); // every edge says which way the rows may run, the longer the louder
  ring.forEach(([a, b], i) => { const [c, d] = ring[(i + 1) % ring.length], l = Math.hypot(c - a, d - b), w = ((Math.atan2(d - b, c - a) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2), k = Math.round(w / 0.12); const o = ways.get(k) ?? { l: 0, w }; if (l > (o.best ?? 0)) { o.best = l; o.w = w; } o.l += l; ways.set(k, o); });
  const turn = [...ways.values()].sort((a, b) => b.l - a.l)[0].w, pitch = 2 * DEEP + LANE;
  for (const w of [turn, turn + Math.PI / 2]) {
    const c = Math.cos(w), s = Math.sin(w), P = ring.map(([x, z]) => [x * c + z * s, z * c - x * s]), X = P.map((p) => p[0]), Z = P.map((p) => p[1]), [x0, x1, z0, z1] = [Math.min(...X), Math.max(...X), Math.min(...Z), Math.max(...Z)], back = (x, z) => [x * c - z * s, x * s + z * c], deep = z1 - z0;
    const tried = deep < pitch ? [DEEP + LANE / 2, deep - DEEP - LANE / 2, DEEP / 2 - LANE / 2 - DEEP / 2 + 0.1, deep + LANE / 2 - 0.1] : Array.from({ length: 6 }, (_, k) => DEEP + LANE / 2 - (k * pitch) / 6); // a narrow one has one row, and the lane is beside it or a part of the street
    for (const from0 of tried) {
      const lanes = [];
      for (let z = z0 + from0; z < z1 + LANE; z += pitch) lanes.push([back(x0, z), back(x1, z)]);
      const l = along(ring, lanes);
      if (l.length) out.push(l);
    }
  }
  const most = Math.max(0, ...out.map((l) => l.length));
  return out.filter((l) => l.length > 0.55 * most);
}

/** The ground of a lot under everything that stands on it. raw(x, z): how high the picture is there, or null. Where nothing stands it is what the picture shows, and under a car it goes on from all sides. */
export async function flat(ring, raw) {
  let ground = await rough(ring, raw);
  if (!ground) return null;
  const STEP = 0.5, X = ring.map((p) => p[0]), Z = ring.map((p) => p[1]), x0 = Math.min(...X) - 2, z0 = Math.min(...Z) - 2, nx = Math.ceil((Math.max(...X) + 2 - x0) / STEP), nz = Math.ceil((Math.max(...Z) + 2 - z0) / STEP), at = (i, j) => [x0 + (i + 0.5) * STEP, z0 + (j + 0.5) * STEP];
  const high = new Float32Array(nx * nz), clear = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) { for (let i = 0; i < nx; i++) { const h = raw(...at(i, j)); high[j * nx + i] = h ?? NaN; } const r = rest(2); if (r) await r; }
  for (const near of [0.45, 0.2]) { // once more when it is known better
    clear.fill(1);
    for (let j = 0; j < nz; j++) { const r = rest(2); if (r) await r; for (let i = 0; i < nx; i++) { // not where something stands, and not right beside it: it has melted into the ground
      const h = high[j * nx + i], off = h - ground(...at(i, j)), far = h !== h ? 0 : Math.abs(off) < near ? -1 : off > 0 ? 2 : 0;
      for (let b = -far; b <= far; b++) for (let a = -far; a <= far; a++) if (i + a >= 0 && j + b >= 0 && i + a < nx && j + b < nz) clear[(j + b) * nx + i + a] = 0;
    } }
    const levels = [{ n: nx, m: nz, v: Float32Array.from(high, (h, k) => (clear[k] ? h : 0)), w: Float32Array.from(clear) }]; // half as fine again and again, so every gap gets closed by what lies around it
    while (Math.max(levels.at(-1).n, levels.at(-1).m) > 2) {
      const a = levels.at(-1), n = Math.ceil(a.n / 2), m = Math.ceil(a.m / 2), v = new Float32Array(n * m), w = new Float32Array(n * m);
      for (let j = 0; j < a.m; j++) for (let i = 0; i < a.n; i++) { const o = j * a.n + i, q = (j >> 1) * n + (i >> 1); v[q] += a.v[o] * a.w[o]; w[q] += a.w[o]; }
      for (let q = 0; q < v.length; q++) { if (w[q]) v[q] /= w[q]; w[q] = Math.min(1, w[q]); }
      levels.push({ n, m, v, w });
      const r = rest(2);
      if (r) await r;
    }
    for (let l = levels.length - 2; l >= 0; l--) {
      const a = levels[l], b = levels[l + 1], pick = (i, j) => { const o = Math.max(0, Math.min(b.m - 1, j)) * b.n + Math.max(0, Math.min(b.n - 1, i)); return b.v[o]; };
      for (let j = 0; j < a.m; j++) for (let i = 0; i < a.n; i++) {
        const o = j * a.n + i, r = i ? null : rest(2);
        if (r) await r;
        if (a.w[o] >= 1) continue;
        const p = (i + 0.5) / 2 - 0.5, q = (j + 0.5) / 2 - 0.5, u = Math.floor(p), v = Math.floor(q), f = p - u, g = q - v, up = (pick(u, v) * (1 - f) + pick(u + 1, v) * f) * (1 - g) + (pick(u, v + 1) * (1 - f) + pick(u + 1, v + 1) * f) * g;
        a.v[o] = a.w[o] > 0 ? a.v[o] * a.w[o] + up * (1 - a.w[o]) : up;
      }
    }
    const { v } = levels[0], pick = (i, j) => v[Math.max(0, Math.min(nz - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))];
    ground = (x, z) => { const p = (x - x0) / STEP - 0.5, q = (z - z0) / STEP - 0.5, i = Math.floor(p), j = Math.floor(q), f = p - i, g = q - j; return (pick(i, j) * (1 - f) + pick(i + 1, j) * f) * (1 - g) + (pick(i, j + 1) * (1 - f) + pick(i + 1, j + 1) * f) * g; };
  }
  return ground;
}

/** The plane under some spots [x, z, height]: cars only ever stick out, so what lies high counts less and less. firm: how much it would rather be level. Gives [more per x, more per z, the height at 0, 0], or null. */
function under(all, firm = 0) {
  let a = 0, b = 0, c = all.map((q) => q[2]).sort((p, q) => p - q)[Math.floor(0.3 * all.length)];
  for (let k = 0; k < 9; k++) {
    const s = new Float64Array(9);
    for (const [x, z, h] of all) { const off = h - a * x - b * z - c, w = off > 0 ? 1 / (1 + (off / 0.25) ** 2) : 1 / (1 + (off / 1.2) ** 2); s[0] += w * (x * x + firm); s[1] += w * x * z; s[2] += w * x; s[3] += w * (z * z + firm); s[4] += w * z; s[5] += w; s[6] += w * x * h; s[7] += w * z * h; s[8] += w * h; }
    const det = s[0] * (s[3] * s[5] - s[4] ** 2) - s[1] * (s[1] * s[5] - s[4] * s[2]) + s[2] * (s[1] * s[4] - s[3] * s[2]);
    if (Math.abs(det) < 1e-6) return null;
    a = (s[6] * (s[3] * s[5] - s[4] ** 2) - s[1] * (s[7] * s[5] - s[4] * s[8]) + s[2] * (s[7] * s[4] - s[3] * s[8])) / det;
    b = (s[0] * (s[7] * s[5] - s[4] * s[8]) - s[6] * (s[1] * s[5] - s[4] * s[2]) + s[2] * (s[1] * s[8] - s[7] * s[2])) / det;
    c = (s[0] * (s[3] * s[8] - s[7] * s[4]) - s[1] * (s[1] * s[8] - s[7] * s[2]) + s[6] * (s[1] * s[4] - s[3] * s[2])) / det;
  }
  return [a, b, c];
}

/** About where it lies: a plane, and for every piece of it a small one of its own beside that. */
async function rough(ring, raw) {
  const X = ring.map((p) => p[0]), Z = ring.map((p) => p[1]), x0 = Math.min(...X), z0 = Math.min(...Z), CELL = 5, nx = Math.max(1, Math.ceil((Math.max(...X) - x0) / CELL)), nz = Math.max(1, Math.ceil((Math.max(...Z) - z0) / CELL)), all = [], lies = Array.from({ length: nx * nz }, () => []), low = new Float32Array(nx * nz).fill(NaN);
  for (let z = z0 + 0.5; z < z0 + nz * CELL; z++) { for (let x = x0 + 0.5; x < x0 + nx * CELL; x++) if (within(ring, x, z)) { const h = raw(x, z); if (h !== null) all.push([x - x0, z - z0, h]); } const r = rest(2); if (r) await r; }
  const whole = all.length < 30 ? null : under(all);
  if (!whole) return null;
  const [a, b, c] = whole;
  for (const [x, z, h] of all) { const off = h - a * x - b * z - c; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const u = Math.floor(x / CELL) + i, v = Math.floor(z / CELL) + j; if (u >= 0 && v >= 0 && u < nx && v < nz && Math.abs(off) < 6) lies[v * nx + u].push([x - (u + 0.5) * CELL, z - (v + 0.5) * CELL, off]); } }
  for (const [k, l] of lies.entries()) { if (l.length > 24) low[k] = under(l, 14)?.[2] ?? NaN; const r = rest(2); if (r) await r; }
  const at = (u, v) => { const o = low[Math.max(0, Math.min(nz - 1, v)) * nx + Math.max(0, Math.min(nx - 1, u))]; return o === o ? o : 0; };
  return (x, z) => { const p = (x - x0) / CELL - 0.5, q = (z - z0) / CELL - 0.5, i = Math.floor(p), j = Math.floor(q), f = p - i, g = q - j; return a * (x - x0) + b * (z - z0) + c + (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g; };
}

const IN = [[0, 0], [0.25, 0.25], [-0.25, 0.25], [0.25, -0.25], [-0.25, -0.25], [0, 0.32], [0, -0.32]]; // of a stall: along its row, and in from the lane
/** Finds the cars of a lot. lot: { ring, aisles, mine(x, z): only those there, if it is given }, raw(x, z): how high the picture is there or null, closed(x, z): is there a house, a road or one of our trees?
 *  Gives { cars: [{ x, y, z, h: its heading, up, lean, kind, seed, at: the middle of its stall, u, n: along the row, and in from the lane }], ground(x, z), over(x, z): how far the picture sticks out of it, rest: stalls [{ at, n }] with something in them that is no car, tall(x, z): does something stand there that is too high for a car? }, or null when nothing stands there. */
export async function parked(lot, raw, closed = () => false) {
  const all = layouts(lot), ground = all.length ? await flat(lot.ring, raw) : null;
  if (!ground) return null;
  const over = (x, z) => { const h = raw(x, z); return h === null ? 0 : h - ground(x, z); }, much = (x, z) => Math.max(0, Math.min(1, over(x, z) / 1.3));
  /** How well rows fit when they are moved by dx and dz: what sticks out in a stall counts for it, what sticks out between two or in the lane against it. */
  const fits = (l, dx, dz, step = 1) => {
    let sum = 0, n = 0;
    for (let k = 0; k < l.length; k += step) {
      const { x, z, u, n: v } = l[k], at = (p, q) => much(x + dx + u[0] * p + v[0] * q, z + dz + u[1] * p + v[1] * q);
      const own = at(0, 0) + at(0, 1.2) + at(0, -1.2), next = at(WIDE / 2, 0.6) + at(-WIDE / 2, 0.6) + at(WIDE / 2, -0.8) + at(-WIDE / 2, -0.8), lane = at(0, -DEEP / 2 - 1.6) + at(0, -DEEP / 2 - LANE / 2);
      sum += own / 3 - 0.55 * next / 4 - 0.6 * lane / 2;
      n++;
    }
    return n ? sum / n : -1;
  };
  let best = null;
  for (const l of all) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
    const good = fits(l, 0.65 * i, 0.65 * j, Math.max(1, Math.floor(l.length / 70))) * Math.sqrt(l.length) - 0.004 * (i * i + j * j) * Math.sqrt(l.length);
    if (!best || good > best.good) best = { good, l, dx: 0.65 * i, dz: 0.65 * j };
    const r = rest(2);
    if (r) await r;
  }
  /** How far the middle of what sticks out in a stall lies from the stall's own: [along the row, in from the lane], or null when there is hardly anything. */
  const middle = (x, z, u, n) => {
    let s = 0, a0 = 0, b0 = 0;
    for (let j = -8; j <= 8; j++) for (let i = -4; i <= 4; i++) { const a = 0.3 * i, b = 0.32 * j, w = Math.max(0, Math.min(1, (over(x + u[0] * a + n[0] * b, z + u[1] * a + n[1] * b) - 0.25) / 0.5)); s += w; a0 += w * a; b0 += w * b; }
    return s > 14 ? [a0 / s, b0 / s] : null;
  }, usual = (l) => l.sort((a, b) => a - b)[l.length >> 1] ?? 0;
  const rows = new Map(), cars = [], odd = [], big = [];
  for (const s of best.l) (rows.get(s.row) ?? rows.set(s.row, []).get(s.row)).push(s);
  const taken = new Map(), spot = (x, z) => Math.floor(x / 6) * 65536 + Math.floor(z / 6);
  const free = (x, z) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [a, b] of taken.get(spot(x + 6 * i, z + 6 * j)) ?? []) if (Math.hypot(a - x, b - z) < 2.1) return false; return true; };
  for (const row of rows.values()) { // the paint on the ground does not begin at the same spot in every row, and no two lots have the same lanes
    const { u, n: v } = row[0];
    let good = -Infinity, by = 0, to = 0;
    for (let j = -4; j <= 4; j++) {
      for (let k = -5; k <= 5; k++) { const a = 0.26 * k, b = 0.4 * j, g = fits(row, best.dx + u[0] * a + v[0] * b, best.dz + u[1] * a + v[1] * b) - 0.003 * k * k - 0.004 * j * j; if (g > good) { good = g; by = a; to = b; } }
      const r = rest(2);
      if (r) await r;
    }
    const all1 = row.map((s) => middle(s.x + best.dx + u[0] * by + v[0] * to, s.z + best.dz + u[1] * by + v[1] * to, u, s.n)).filter(Boolean); // a car is longer than the search is fine: so the row goes where its cars have their middles
    by += Math.max(-0.4, Math.min(0.4, usual(all1.map((p) => p[0]))));
    to += Math.max(-1, Math.min(1, usual(all1.map((p) => p[1]))));
    const line = row.map((s) => { const x = s.x + best.dx + u[0] * by + v[0] * to, z = s.z + best.dz + u[1] * by + v[1] * to, { n } = s; return { x, z, n, high: IN.map(([a, b]) => over(x + u[0] * a * WIDE + n[0] * b * DEEP, z + u[1] * a * WIDE + n[1] * b * DEEP)).sort((a, b) => a - b) }; }), sure = line.map(({ high }) => high[3] > LOW && high[1] > 0.25 && high[5] < HIGH);
    for (const [i, { x, z, n, high }] of line.entries()) {
      if (high[5] > HIGH) big.push([x, z, u, n]); // a truck, or a tree
      if ((lot.mine && !lot.mine(x, z)) || high[5] > HIGH || closed(x, z) || !free(x, z)) continue;
      const near = line.some((o, j) => sure[j] && j !== i && Math.hypot(o.x - x, o.z - z) < 2.2 * WIDE), much = high.filter((h) => h > 0.3).length;
      if (!sure[i] && !(near && much > 3)) { if (near && much) odd.push({ at: [x, z], n }); continue; } // what is black comes out flat and full of holes there, so between two cars less is enough
      (taken.get(spot(x, z)) ?? taken.set(spot(x, z), []).get(spot(x, z))).push([x, z]);
      const seed = luck(x, z), out = seed < 0.12 ? -1 : 1, tall = high[5], kind = tall > 1.75 ? (luck(x, z, 1) < 0.35 ? 2 : 1) : luck(x, z, 1) < (tall > 1.45 ? 0.5 : 0.2) ? 1 : luck(x, z, 2) < 0.07 ? 2 : 0; // most of them stand with their nose in
      const way = [n[0] * out, n[1] * out], [off, deep] = (middle(x, z, u, n) ?? [0, 0]).map((q, k) => Math.max(-0.3 - 0.4 * k, Math.min(0.3 + 0.4 * k, q))), a = x + n[0] * deep + u[0] * off, b = z + n[1] * deep + u[1] * off, left = [way[1], -way[0]], lies = (e, f) => ground(a + e[0] * f, b + e[1] * f);
      cars.push({ x: a, y: ground(a, b), z: b, h: Math.atan2(way[0], -way[1]) + 0.05 * (luck(x, z, 5) - 0.5), up: Math.atan((lies(way, 1.6) - lies(way, -1.6)) / 3.2), lean: (lies(left, 0.9) - lies(left, -0.9)) / 1.8, kind, seed, u, n, at: [x, z] });
    }
  }
  if (!cars.length) return null;
  const mid = [0, 1].map((k) => lot.ring.reduce((s, p) => s + p[k], 0) / lot.ring.length);
  cars.sort((p, q) => Math.hypot(p.x - mid[0], p.z - mid[1]) - Math.hypot(q.x - mid[0], q.z - mid[1]));
  return { cars: cars.slice(0, MOST), ground, over, rest: odd, tall: (x, z) => big.some(([a, b, u, n]) => Math.abs((x - a) * u[0] + (z - b) * u[1]) < WIDE / 2 && Math.abs((x - a) * n[0] + (z - b) * n[1]) < DEEP / 2 + 0.6) };
}

const lum = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b, USUAL = [0xd9dadb, 0x17181a, 0x6d7276, 0xa9adb0, 0x7a1e1c, 0x24406e];
/** What color a car has, as one number. tints: what the picture shows on its hood, its roof and its trunk, [r, g, b] each, linear and without its light, or null. gray: the asphalt around it in the same picture. That is gray, so whatever color it seems to have is haze that lies over everything there. */
export function paint(tints, gray, seed = 0) {
  const all = tints.filter(Boolean).sort((a, b) => lum(a) - lum(b));
  if (!all.length) return USUAL[Math.floor(seed * USUAL.length)];
  const g = gray ? lum(gray) : 1, mid = all[all.length >> 1], less = Math.min(1, lum(mid) / Math.max(g, 1e-4)), c = mid.map((v, k) => Math.max(0.25 * v, v - (gray ? less * (gray[k] - g) : 0))), l = Math.max(1e-4, lum(c)), off = c.map((v) => v / l - 1), most = Math.max(...off.map(Math.abs)), t = Math.max(0, Math.min(1, (most - 0.1) / 0.25)), much = 1.3 * t * t * (3 - 2 * t);
  const w = Math.max(0, Math.min(1, (l - 0.2) / 0.22)), bright = l * (l < 0.07 ? 0.7 : 1 + 0.85 * w * w * (3 - 2 * w)); // the lump took on some of the gray around it. A little color is only the sky in the paint: most cars are white, black or something in between
  return off.map((v) => Math.max(0, bright * (1 + much * v))).map((v) => Math.round(255 * Math.max(0, Math.min(1, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)))).reduce((s, v) => s * 256 + v, 0) || 0x101010;
}

/** What color the asphalt has all over a box [x0, z0, x1, z1]: smooth, and without lines, oil and the edges of cars. color(x, z): [r, g, b] in the picture or null, clear(x, z): is there nothing but asphalt? Gives a function of x, z, or null when nobody knows. */
export async function tarmac([x0, z0, x1, z1], color, clear) {
  const CELL = 4, nx = Math.max(1, Math.ceil((x1 - x0) / CELL)), nz = Math.max(1, Math.ceil((z1 - z0) / CELL));
  let now = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const all = [];
    for (let b = 0.25; b < CELL; b += 0.5) for (let a = 0.25; a < CELL; a += 0.5) { const x = x0 + i * CELL + a, z = z0 + j * CELL + b, c = clear(x, z) && color(x, z); if (c) all.push(c); }
    all.sort((p, q) => lum(p) - lum(q));
    const some = all.slice(Math.floor(0.35 * all.length), Math.ceil(0.65 * all.length));
    now.push(all.length > 7 ? [0, 1, 2].map((k) => some.reduce((s, c) => s + c[k], 0) / some.length) : null);
    const r = rest(2);
    if (r) await r;
  }
  if (!now.some(Boolean)) return null;
  while (now.includes(null)) now = now.map((c, o) => { // the rest is like what lies next to it
    if (c) return c;
    const i = o % nx, j = (o - i) / nx, by = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([a, b]) => (i + a >= 0 && i + a < nx && j + b >= 0 && j + b < nz ? now[(j + b) * nx + i + a] : null)).filter(Boolean);
    return by.length ? [0, 1, 2].map((k) => by.reduce((s, q) => s + q[k], 0) / by.length) : null;
  });
  const at = (i, j) => now[Math.max(0, Math.min(nz - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))];
  return (x, z) => { const p = (x - x0) / CELL - 0.5, q = (z - z0) / CELL - 0.5, i = Math.floor(p), j = Math.floor(q), f = p - i, g = q - j; return [0, 1, 2].map((k) => (at(i, j)[k] * (1 - f) + at(i + 1, j)[k] * f) * (1 - g) + (at(i, j + 1)[k] * (1 - f) + at(i + 1, j + 1)[k] * f) * g); };
}

/** The white lines beside every car, as [x, z] of four corners each; open(x, z): only where the ground is ours, else Google's own lines are there. */
export function lines(cars, open) {
  const out = [], had = new Set();
  for (const { at: [x, z], u, n } of cars) for (const side of [-1, 1]) {
    const a = x + u[0] * side * WIDE / 2, b = z + u[1] * side * WIDE / 2, key = `${Math.round(a * 1.6)},${Math.round(b * 1.6)}`;
    if (had.has(key)) continue; // two cars next to each other share one
    had.add(key);
    for (let from0 = null, k = 0; k <= 10; k++) {
      const s = -DEEP / 2 + 0.2 + (DEEP - 0.4) * k / 10, on = k < 10 && open(a + n[0] * (s + 0.25), b + n[1] * (s + 0.25));
      if (on && from0 === null) from0 = s; else if (!on && from0 !== null) { out.push([[from0, -0.05], [s, -0.05], [s, 0.05], [from0, 0.05]].map(([p, q]) => [a + n[0] * p + u[0] * q, b + n[1] * p + u[1] * q])); from0 = null; }
    }
  }
  return out;
}
