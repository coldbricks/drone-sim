// Finds the trees in a laser scan: where each one stands, how high it is, how wide its crown, how far up that begins, and whether it is pointed like a spruce or round like an oak.
// The laser comes down through the leaves, so a tree is a heap of points at all heights, and a roof is one thin sheet of them. Numbers in, numbers out: scan-worker.js feeds it, wreck.js plants what it finds.
import { CELL, footprints } from './footprint.js';
import { beside, within } from './real.js';

const S = 0.6, G = 3, FINE = 20; // meters: a cell of the crowns, a cell of the ground, and so many steps in a meter when a point is kept
const LOW = 2.4, HIGH = 60; // what is lower is a bush or a car
export const KINDS = ['round', 'tall', 'spruce', 'slim'];
/** The greens of the trees on the map without Google. The last one is for spruces. shells.js makes their shape, light.js their leaves. */
export const GREENS = [[80, 110, 60], [66, 97, 54], [93, 121, 67], [52, 80, 56]];

/** How high a house is: by the lists, or else by the laser. */
const tall = ({ h, scan }) => { if (h > 0 || !scan?.h) return h ?? 0; const s = atob(scan.h), n = new Uint32Array(256); let all = 0; for (let i = 0; i < s.length; i++) { const v = s.charCodeAt(i); if (v && v < 255) { n[v]++; all++; } } let k = 255; for (let more = 0; k > 0 && more <= 0.1 * all; k--) more += n[k]; return (k + 1) * scan.u; };

/** Without what is none: the edge of a tower is a heap of points at all heights, too, and so is an antenna. But nothing grows 150 feet high and ten feet wide, and close to a wall as high as itself a tree is no broomstick either,
 *  and its crown does not reach into one that is higher: that is a porch or its columns.
 *  trees: [lon, lat, how high, how wide, ...] each, buildings: { ring, h, scan }. */
export function growing(trees, buildings) {
  const thin = (t) => t[2] > 12 && t[3] < (t[2] > 26 ? 0.16 : 0.12) * t[2], slim = trees.filter((t) => t[2] > 12 && t[3] < 0.25 * t[2]);
  if (!slim.length) return trees;
  const north = 111132, k = 111320 * Math.cos(slim[0][1] * Math.PI / 180), gone = new Set(slim.filter((t) => t[2] > 26 && t[3] < 0.075 * t[2]));
  const walls = new Map(), W = 40; // meters: the houses by where they stand
  for (const b of buildings) {
    if (b.h > 0 && b.h <= 8) continue;
    const p = b.ring.map(([x, y]) => [x * k, -y * north]), o = { b, p, h: null }, [a, d, c, e] = p.reduce((m, [x, z]) => [Math.min(m[0], x), Math.min(m[1], z), Math.max(m[2], x), Math.max(m[3], z)], [Infinity, Infinity, -Infinity, -Infinity]);
    for (let u = Math.floor((a - 4) / W); u <= (c + 4) / W; u++) for (let v = Math.floor((d - 4) / W); v <= (e + 4) / W; v++) { const at = `${u},${v}`, l = walls.get(at); if (l) l.push(o); else walls.set(at, [o]); }
  }
  for (const t of slim) {
    const x = t[0] * k, z = -t[1] * north, far = thin(t) ? 4 : 0.7 * t[3], least = (thin(t) ? 0.7 : 1.1) * t[2];
    if (!gone.has(t) && walls.get(`${Math.floor(x / W)},${Math.floor(z / W)}`)?.some((o) => (within(o.p, x, z) || beside(o.p, x, z) < far) && (o.h ??= tall(o.b)) > least)) gone.add(t);
  }
  return gone.size ? trees.filter((t) => !gone.has(t)) : trees;
}

export class Canopy {
  /** wide, deep: how large the piece of land is, in meters. Places are counted from its corner in the northwest: x to the east, z to the south. */
  constructor(wide, deep, most = 9e6) {
    Object.assign(this, { wide, deep, nx: Math.ceil(wide / S), nz: Math.ceil(deep / S), gx: Math.ceil(wide / G), gz: Math.ceil(deep / G), n: 0, most });
    this.x = new Uint16Array(most);
    this.z = new Uint16Array(most);
    this.y = new Uint16Array(most);
    this.last = new Uint8Array(most); // did the flash end there, or did it go on through leaves?
    this.soil = new Uint8Array(Math.ceil(wide / CELL) * Math.ceil(deep / CELL)); // how often it met the ground, see footprint.js
    this.low = null; // what the heights are counted from
    this.bed = new Float32Array(this.gx * this.gz).fill(Infinity); // the lowest ground of every cell
    this.sum = new Float32Array(this.gx * this.gz);
    this.count = new Uint16Array(this.gx * this.gz);
  }

  /** One point. ground: the scan says it is bare ground. last: the last echo of its flash. */
  add(x, z, y, ground, last = true) {
    if (x < 0 || z < 0 || x >= this.wide || z >= this.deep) return;
    if (ground) { const i = Math.floor(z / G) * this.gx + Math.floor(x / G); if (this.count[i] < 65535) { this.sum[i] += y - (this.off ??= y); this.count[i]++; } const k = Math.floor(z / CELL) * Math.ceil(this.wide / CELL) + Math.floor(x / CELL); if (this.soil[k] < 255) this.soil[k]++; return; }
    if (this.n >= this.most) return;
    this.low ??= y - 800;
    const h = (y - this.low) * FINE;
    if (h < 0 || h > 65535) return;
    this.x[this.n] = x * FINE;
    this.z[this.n] = z * FINE;
    this.last[this.n] = last ? 1 : 0;
    this.y[this.n++] = h;
  }

  /** How high the ground is, everywhere: also where the laser never got down to it. */
  #ground() {
    const { gx, gz, sum, count, off = 0 } = this, g = new Float32Array(gx * gz), known = new Uint8Array(gx * gz);
    for (let i = 0; i < g.length; i++) if (count[i]) { g[i] = sum[i] / count[i] + off; known[i] = 1; }
    for (let round = 0, open = true; open && round < 80; round++) { // from the edges of the gaps inward
      open = false;
      const now = known.slice();
      for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++) {
        const k = j * gx + i;
        if (known[k]) continue;
        let n = 0, s = 0;
        for (let b = Math.max(0, j - 1); b <= Math.min(gz - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(gx - 1, i + 1); a++) if (known[b * gx + a]) { n++; s += g[b * gx + a]; }
        if (n > 1) { g[k] = s / n; now[k] = 1; } else open = true;
      }
      known.set(now);
    }
    const at = (a, b) => g[Math.max(0, Math.min(gz - 1, b)) * gx + Math.max(0, Math.min(gx - 1, a))];
    return (x, z) => { const u = x / G - 0.5, v = z / G - 0.5, a = Math.floor(u), b = Math.floor(v), s = u - a, t = v - b; return (at(a, b) * (1 - s) + at(a + 1, b) * s) * (1 - t) + (at(a, b + 1) * (1 - s) + at(a + 1, b + 1) * s) * t; };
  }

  /** How high every point is over the ground. */
  get #high() {
    if (this.high?.length === this.n) return this.high;
    const ground = this.ground = this.#ground(), high = this.high = new Float32Array(this.n);
    for (let i = 0; i < this.n; i++) high[i] = this.y[i] / FINE + this.low - ground(this.x[i] / FINE, this.z[i] / FINE);
    return high;
  }

  /** The buildings the laser sees, see footprint.js. */
  roofs() { return footprints({ n: this.n, x: this.x, z: this.z, h: this.#high, last: this.last, fine: FINE }, this.wide, this.deep, this.soil); }

  /** homes: outlines, [x, z] each. Gives [{ x, z, y: the ground there, h, r: how wide the crown is, base: where it begins, kind: one of KINDS }]. */
  find(homes = []) {
    const { nx, nz, n, x: X, z: Z } = this;
    if (!n) return [];
    const top = new Float32Array(nx * nz), shut = new Uint8Array(nx * nz), high = this.#high;
    for (const poly of homes) {
      const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]), a = Math.max(0, Math.floor((Math.min(...xs) - 1) / S)), b = Math.min(nx - 1, Math.ceil((Math.max(...xs) + 1) / S)), c = Math.max(0, Math.floor((Math.min(...zs) - 1) / S)), d = Math.min(nz - 1, Math.ceil((Math.max(...zs) + 1) / S));
      for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const x = (i + 0.5) * S, z = (j + 0.5) * S; if (within(poly, x, z) || beside(poly, x, z) < 0.35) shut[j * nx + i] = 1; } // right next to a wall it may be the edge of the roof: see plant() in grove.js
    }
    for (let i = 0; i < n; i++) {
      const k = Math.floor(Z[i] / FINE / S) * nx + Math.floor(X[i] / FINE / S), h = high[i];
      if (!shut[k] && h > 1 && h < HIGH && h > top[k]) top[k] = h;
    }
    const soft = this.#soft(top, shut), label = new Int32Array(nx * nz), tops = this.#tops(soft);
    this.#share(soft, label, tops);
    return this.#judge(tops, label, high, top);
  }

  /** The crowns without the gaps between their leaves, a little smoother. */
  #soft(top, shut) {
    const { nx, nz } = this, full = new Float32Array(nx * nz), out = new Float32Array(nx * nz);
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i;
      if (shut[k]) continue;
      let v = top[k];
      if (v < LOW) { let s = 0, m = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = top[k + b * nx + a]; if (q > LOW) { s += q; m++; } } if (m > 4) v = s / m; }
      full[k] = v;
    }
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i;
      if (full[k] < LOW) continue;
      let s = 0, w = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = full[k + b * nx + a], u = (a ? 1 : 2) * (b ? 1 : 2); if (q > LOW) { s += q * u; w += u; } }
      out[k] = s / w;
    }
    return out;
  }

  /** The highest spot of every crown. The higher the tree, the farther away the next one has to be. */
  #tops(soft) {
    const { nx, nz } = this, out = [];
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i, h = soft[k];
      if (h < LOW + 0.4) continue;
      const reach = Math.min(7, (1.1 + 0.1 * h) / S), m = Math.ceil(reach);
      let best = true;
      for (let b = -m; b <= m && best; b++) for (let a = -m; a <= m; a++) {
        if ((!a && !b) || a * a + b * b > reach * reach || j + b < 0 || j + b >= nz || i + a < 0 || i + a >= nx) continue;
        const q = soft[(j + b) * nx + i + a];
        if (q > h || (q === h && b * nx + a < 0)) { best = false; break; }
      }
      if (best) out.push({ i, j, h });
    }
    return out.sort((p, q) => q.h - p.h);
  }

  /** Every cell goes to the crown it slopes up to: the highest cells first, like water that runs down from the tops. */
  #share(soft, label, tops) {
    const { nx, nz } = this, STEP = 0.2, queue = Array.from({ length: Math.ceil(HIGH / STEP) + 2 }, () => []);
    tops.forEach((t, n) => { label[t.j * nx + t.i] = n + 1; queue[Math.floor(t.h / STEP)].push(t.j * nx + t.i); });
    for (let level = queue.length - 1; level >= 0; level--) for (let q = 0; q < queue[level].length; q++) {
      const k = queue[level][q], n = label[k], t = tops[n - 1], far = Math.min(9, 1.2 + 0.52 * t.h) / S;
      for (const d of [1, -1, nx, -nx]) {
        const o = k + d;
        if (o < 0 || o >= label.length || label[o] || soft[o] < Math.max(LOW, 0.3 * t.h)) continue;
        const i = o % nx, j = Math.floor(o / nx);
        if (Math.hypot(i - t.i, j - t.j) > far || (Math.abs(d) === 1 && Math.floor(k / nx) !== j)) continue;
        label[o] = n;
        queue[Math.min(level, Math.floor(soft[o] / STEP))].push(o);
      }
    }
  }

  /** What of that is a tree, and which kind. */
  #judge(tops, label, high, top) {
    const { nx, n, x: X, z: Z } = this, BINS = 16, all = tops.map(() => ({ cells: 0, x: 0, z: 0, w: 0, bins: new Uint32Array(BINS), far: new Float64Array(3), of: new Uint32Array(3), n: 0, rough: 0, met: 0, under: 0 }));
    for (let k = 0; k < label.length; k++) if (label[k]) { const a = all[label[k] - 1], h = top[k]; a.cells++; a.w += h; a.x += h * (k % nx + 0.5) * S; a.z += h * (Math.floor(k / nx) + 0.5) * S; let s = 0, m = 0; for (const d of [1, -1, nx, -nx]) if (h > 1 && top[k + d] > 1) { s += Math.abs(top[k + d] - h); m++; } if (m) { a.rough += s / m; a.met++; } } // where the laser hit nothing it is neither smooth nor rough
    for (const a of all) if (a.w) { a.x /= a.w; a.z /= a.w; }
    for (let i = 0; i < n; i++) {
      const k = label[Math.floor(Z[i] / FINE / S) * nx + Math.floor(X[i] / FINE / S)];
      if (!k) continue;
      const a = all[k - 1], t = tops[k - 1], u = high[i] / t.h;
      a.n++;
      if (high[i] < 1) { a.under++; continue; }
      a.bins[Math.min(BINS - 1, Math.floor(u * BINS))]++;
      const part = u > 0.78 ? 2 : u > 0.55 ? 1 : u > 0.3 ? 0 : -1;
      if (part >= 0) { a.far[part] += Math.hypot(X[i] / FINE - a.x, Z[i] / FINE - a.z); a.of[part]++; }
    }
    const out = [];
    tops.forEach((t, k) => {
      const a = all[k], r = Math.sqrt(a.cells * S * S / Math.PI), leaves = a.n - a.under;
      if (a.cells < 5 || r < 0.75 || leaves < 8) return;
      let sum = 0, base = 0, deep = 0;
      for (let b = 0; b < BINS; b++) { sum += a.bins[b]; if (sum < 0.07 * leaves) base = b + 1; if (sum < 0.5 * leaves) deep = b + 1; }
      const rough = a.met ? a.rough / a.met : 0;
      if (rough < 0.22 || (deep >= BINS - 1 && rough < 0.5)) return; // smooth, and nothing under it: a roof nobody has on the list
      const wide = (i) => (a.of[i] > 3 ? a.far[i] / a.of[i] : null), low = wide(0) ?? wide(1), tip = wide(2), pointed = low && tip !== null && t.h > 4.5 && tip < 0.5 * low, slim = t.h > 3.4 * r;
      out.push({ x: a.x, z: a.z, y: this.ground(a.x, a.z), h: t.h, r, base: Math.min(0.55, base / BINS) * t.h, kind: slim ? (pointed || t.h < 12 ? 'slim' : 'tall') : pointed ? 'spruce' : t.h > 2.3 * r ? 'tall' : 'round' });
    });
    return out;
  }
}
