// Craters. Where something goes off at the ground, or comes down on it hard enough, the earth flies out: a bowl with a raised rim, and what was thrown out lies around it on the lawn or on the road. Google's picture
// has a hole there and this is the ground in it. The physics, the drone and the cars know how deep it is (wreck.js).
import { BufferAttribute, BufferGeometry } from 'three';

export const WET = 0.05, SOIL = 0.15, LOT = 0.25, SLAB = 0.32, EDGE = 1.15; // what the material of the ground (wreck.js, #soil) calls water, earth, the asphalt under a parked car and a broken piece of it: no two may be the same. And so far beyond the rim Google's picture may have its hole: that ends in steps of a meter
const BOX = [[0, 2, 1, 1, 2, 3], [4, 5, 6, 5, 7, 6], [0, 1, 4, 1, 5, 4], [2, 6, 3, 3, 6, 7], [0, 4, 2, 2, 4, 6], [1, 3, 5, 3, 7, 5]].flat(); // which of its eight corners the sides of a box have
const RIM = 0.2, TAU = 2 * Math.PI, TOP = [0.075, 0.052, 0.034], UNDER = [0.2, 0.142, 0.09], TAR = [0.082, 0.08, 0.077], GRAVEL = [0.25, 0.23, 0.2], THICK = 0.16; // how high the rim is, as a part of the depth; the soil, and what is below it; asphalt, what it lies on, and how thick it is

/** How much higher the ground is than before, as a part of the depth. s: how far from the middle, 1 is the rim. out: where the earth ends that was thrown out. steep: how steep its wall is. */
export function profile(s, out = 2.1, steep = 2.4) {
  if (s < 1) return -1 + (1 + RIM) * s ** steep;
  const k = Math.max(0, (out - s) / (out - 1));
  return RIM * s ** -3 * k * k * (3 - 2 * k);
}

/** What a blast leaves behind: { r, deep } in meters, or null. reach: how far it breaks things, above: how high over the ground it goes off. */
export function blown(reach, above = 0) {
  const r = 0.55 * reach * (1 - Math.max(0, above) / (0.9 * reach));
  return r > 0.7 ? { r, deep: 0.42 * r } : null;
}

/** The same for something heavy that comes down. joules: what it brings along. */
export function fallen(joules) {
  const r = Math.min(7, 1.9 * Math.cbrt(joules / 2.67e7));
  return r > 0.55 ? { r, deep: 0.48 * r } : null;
}

/** The same where there is asphalt or concrete on the ground: that holds a lot back. About half to two thirds as wide as in a lawn. */
export const paved = (size) => (size && 0.65 * size.r > 0.5 ? { r: 0.65 * size.r, deep: 0.6 * size.deep } : null);

const ROUND = 720, THIN = 0.16; // so many steps the table of its rim has. And from there on the dirt is drawn as crumbs, see the soil in wreck.js
export class Pit {
  from = 0; // since when it is there
  on = true;
  cuts = []; // what of the other ground had to go lower for it, see lower()

  /** x, z: the middle. r: how far the rim is, deep: how deep it is. ground(x, z): how high the ground is there now. hard: there is a road or a parking lot on it. luck: chance. */
  constructor({ x, z, r, deep, ground, hard = false, luck = Math.random }) {
    const solid = Math.max(1.3, 1 + EDGE / r), out = Math.max(2.1, solid + 0.8), n = Math.max(20, Math.min(96, Math.round(TAU * r / 0.42))), m = Math.max(10, Math.min(40, Math.round(out * r / Math.max(0.3, r / 16)))), p = Array.from({ length: 6 }, () => TAU * luck());
    Object.assign(this, { x, z, r, deep, out, n, m, hard, waves: p });
    const clods = Math.round((14 + 8 * r) * (hard ? 0.6 : 1)), petals = hard ? Math.max(6, Math.round(TAU * r / 1.35)) : 0, loose = hard ? Math.round(8 + 7 * r) : 0, most = 1 + n * m + 36 * (clods + petals + loose), kind = new Float32Array(most).fill(SOIL), at = new Float32Array(3 * most), yard = new Float32Array(3 * most), cover = new Float32Array(2 * most), index = [], mid = ground(x, z);
    const tar = (i, c = TAR) => { const b = 0.8 + 0.4 * luck(); kind[i] = c === TAR ? SLAB : SOIL; for (let k = 0; k < 3; k++) yard[3 * i + k] = b * c[k]; };
    const paint = (i, down, k) => { const t = Math.min(1, Math.max(0, (down - 0.12) / 0.5)), b = 0.78 + 0.44 * luck(); for (let c = 0; c < 3; c++) yard[3 * i + c] = b * (TOP[c] + (UNDER[c] - TOP[c]) * Math.max(t, k)); };
    at.set([x, mid - deep, z]);
    paint(0, deep, 0);
    for (let k = 1; k <= m; k++) for (let j = 0; j < n; j++) {
      const s = k / m * out, a = j / n * TAU, d = s * r * this.wide(a), u = x + d * Math.cos(a), v = z + d * Math.sin(a), g = ground(u, v), i = 1 + (k - 1) * n + j, rough = 0.07 * deep * (luck() - 0.5) * Math.min(1, TAU * d / n / 0.4) * (s < 1.2 ? 1 : 1.2 / s); // corners close to each other are at about the same height
      const h = g + deep * profile(s, out, hard ? 3.4 : 2.4) + rough + (s > 1 ? 0.04 : 0);
      at.set([u, k === m ? g - 0.2 : h, v], 3 * i);
      if (hard && s > 0.985) tar(i); else if (hard && g - h < 0.75) tar(i, GRAVEL); else paint(i, g - h, s > 1 ? 0.6 * luck() : 0); // a road: asphalt, below it crushed stone, and only then the soil
      const t = (s - solid) / (out - solid), ray = 0.5 + 0.5 * Math.sin(6 * a + p[4]) * Math.sin(4 * a + p[5]);
      if (t > 0) cover[2 * i] = k === m ? 1 : Math.min(1, t * (0.75 + 0.9 * ray) + 0.12 * luck()); // farther out more and more of the old ground shows through, less so along the rays. Closer in there is none
    }
    const spot = (k, j) => (k ? 1 + (k - 1) * n + j % n : 0);
    for (let j = 0; j < n; j++) { index.push(0, spot(1, j + 1), spot(1, j)); for (let k = 1; k < m; k++) index.push(spot(k, j), spot(k, j + 1), spot(k + 1, j), spot(k, j + 1), spot(k + 1, j + 1), spot(k + 1, j)); }
    this.position = new BufferAttribute(at, 3);
    let i = 1 + n * m;
    for (let c = 0; c < clods; c++) { // lumps of earth, the large ones close by
      const a = TAU * luck(), s = 0.35 + (out + 0.1) * luck() ** 1.4, d = s * r, u = x + d * Math.cos(a), v = z + d * Math.sin(a), big = Math.min(0.6, (0.05 + 0.045 * r) * (0.35 + 1.5 * luck() ** 2)) * (s > 1.6 ? 0.6 : 1), y = (this.at(u, v) ?? ground(u, v)) + 0.18 * big, q = TAU * luck(), corner = Array.from({ length: 8 }, (_, e) => { const X = (e & 1 ? 1 : -1) * big * (0.35 + 0.3 * luck()), Y = (e & 2 ? 1 : -1) * big * (0.25 + 0.2 * luck()), Z = (e & 4 ? 1 : -1) * big * (0.3 + 0.3 * luck()); return [u + X * Math.cos(q) + Z * Math.sin(q), y + Y, v - X * Math.sin(q) + Z * Math.cos(q)]; }), dark = 0.4 * luck();
      for (const e of BOX) { at.set(corner[e], 3 * i); paint(i, dark, 0); index.push(i++); }
    }
    // slabs of asphalt. c: the middle, a: which way it lies, tilt: how much lower its outer end is, w and l: how wide and how long
    const slab = ([cx, cy, cz], a, tilt, w, l) => {
      const R = [Math.cos(a) * Math.cos(tilt), -Math.sin(tilt), Math.sin(a) * Math.cos(tilt)], N = [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)], T = [N[1] * R[2] - N[2] * R[1], N[2] * R[0] - N[0] * R[2], N[0] * R[1] - N[1] * R[0]];
      const edge = Array.from({ length: 4 }, () => [0.36 + 0.16 * luck(), 0.38 + 0.14 * luck()]), corner = Array.from({ length: 8 }, (_, e) => { const [p, q] = edge[(e & 1) + (e >> 2) * 2], X = (e & 1 ? 1 : -1) * w * p, Y = (e & 2 ? 0.5 : -0.5) * THICK, Z = (e & 4 ? 1 : -1) * l * q; return [0, 1, 2].map((k) => [cx, cy, cz][k] + X * T[k] + Y * N[k] + Z * R[k]); });
      for (const e of BOX) { at.set(corner[e], 3 * i); tar(i); index.push(i++); }
    };
    for (let k = 0; k < petals; k++) { // around the rim they stand up like the petals of a flower, and some slid into the hole
      const a = (k + 0.2 + 0.6 * luck()) / petals * TAU, wide = this.wide(a) * r, w = TAU * r / petals * (0.75 + 0.35 * luck()), l = Math.min(0.55 * r, 0.8 + 0.9 * luck()), fell = luck() < 0.28, tilt = fell ? -(0.45 + 0.5 * luck()) : 0.18 + 0.75 * luck() ** 1.5, end = wide * (fell ? 0.97 - 0.12 * luck() : 1) + (fell ? 0 : 0.75 * l), d = end - l / 2 * Math.cos(tilt), u = x + end * Math.cos(a), v = z + end * Math.sin(a);
      slab([x + d * Math.cos(a), (this.at(u, v) ?? ground(u, v)) + l / 2 * Math.sin(tilt) + THICK * 0.45, z + d * Math.sin(a)], a, tilt, w, l);
    }
    for (let k = 0; k < loose; k++) { // and what was thrown out lies around it
      const a = TAU * luck(), d = r * (1.25 + 1.9 * luck() ** 1.5), u = x + d * Math.cos(a), v = z + d * Math.sin(a), l = 0.25 + (0.35 + 0.12 * r) * luck() ** 2;
      slab([u, (this.at(u, v) ?? ground(u, v)) + 0.1, v], TAU * luck(), 0.3 * luck() ** 2, l * (0.6 + 0.6 * luck()), l);
    }
    const g = this.geometry = new BufferGeometry();
    g.setAttribute('position', this.position);
    g.setAttribute('kind', new BufferAttribute(kind, 1));
    g.setAttribute('yard', new BufferAttribute(yard, 3));
    g.setAttribute('cover', new BufferAttribute(cover, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    const s = this.solid = new BufferGeometry(); // what throws a shadow: not where only crumbs are left of it, or the ground between them lies in the shadow of dirt that is not there
    for (const [name, a] of Object.entries(g.attributes)) s.setAttribute(name, a);
    s.setIndex(index.filter((_, i) => { const t = i - i % 3; return [0, 1, 2].every((c) => cover[2 * index[t + c]] < THIN); }));
  }

  /** No crater is round: how far out its rim is in this direction. */
  wide(a) { const [p, q, s, t] = this.waves; return 1 + 0.055 * Math.sin(2 * a + p) + 0.04 * Math.sin(3 * a + q) + 0.03 * Math.sin(5 * a + s) + 0.02 * Math.sin(9 * a + t); }
  #rims = null;
  /** The same out of a table: a large crater is asked for it a hundred thousand times. */
  #wide(a) { const w = this.#rims ??= Float32Array.from({ length: ROUND + 1 }, (_, i) => this.wide(i / ROUND * TAU)), b = ((a / TAU + 1) % 1) * ROUND, i = Math.floor(b); return w[i] + (w[i + 1] - w[i]) * (b - i); }

  /** How far it reaches at most, in meters. */
  get wide1() { return 1.15 * this.out * this.r; }

  /** How far from the middle a spot is, 1 is the rim. */
  far(u, v) { const x = u - this.x, z = v - this.z; return Math.sqrt(x * x + z * z) / (this.r * this.#wide(Math.atan2(z, x))); }

  /** How high the ground is there now, or null where it is as before. */
  at(u, v) {
    const x = u - this.x, z = v - this.z, d = x * x + z * z, far = this.wide1;
    if (d > far * far) return null;
    const a = Math.atan2(z, x), s = Math.sqrt(d) / (this.r * this.#wide(a));
    return s < this.out ? this.#high(s, a) : null;
  }
  #high(s, a) {
    const { n, m } = this, y = this.position.array, f = s / this.out * m, k = Math.min(m - 1, Math.floor(f)), t = f - k, b = ((a / TAU + 1) % 1) * n, j = Math.floor(b), q = b - j, i = j % n, e = (j + 1) % n;
    const p0 = k ? 3 * (1 + (k - 1) * n) + 1 : 1, p1 = 3 * (1 + k * n) + 1, near = k ? y[p0 + 3 * i] * (1 - q) + y[p0 + 3 * e] * q : y[1];
    return near * (1 - t) + (y[p1 + 3 * i] * (1 - q) + y[p1 + 3 * e] * q) * t;
  }

  #maps = new Map();
  /** Which piece of a grid it lies in: x0, z0: the corner of that, cell: how wide one of its cells is, n: how many there are. */
  box(x0, z0, cell, n) { const far = this.wide1, col = (v) => Math.max(0, Math.min(n - 1, Math.floor(v / cell))), i = col(this.x - far - x0), j = col(this.z - far - z0); return { i, j, w: col(this.x + far - x0) - i + 1, h: col(this.z + far - z0) - j + 1 }; }
  /** How high the ground is now in a whole piece of a grid. Gives { i, j, w, h, y: NaN where the ground is as before, inside: 1 up to its rim }, and remembers it until its shape changes, for each of the places it lies in. */
  map(x0, z0, cell, n) {
    const key = `${x0},${z0},${cell}`, { version } = this.position, had = this.#maps.get(key);
    if (had?.version === version) return had;
    const { i, j, w, h } = this.box(x0, z0, cell, n), { out, r } = this, most = this.wide1 ** 2, y = new Float32Array(w * h).fill(NaN), inside = new Uint8Array(w * h);
    for (let b = 0, o = 0; b < h; b++) {
      const v = z0 + (j + b + 0.5) * cell - this.z;
      for (let a = 0; a < w; a++, o++) {
        const u = x0 + (i + a + 0.5) * cell - this.x, d = u * u + v * v;
        if (d > most) continue;
        const way = Math.atan2(v, u), s = Math.sqrt(d) / (r * this.#wide(way));
        if (!(s < out)) continue;
        y[o] = this.#high(s, way);
        if (s < 1.05) inside[o] = 1;
      }
    }
    const now = { version, i, j, w, h, y, inside };
    if (this.#maps.size > 5) this.#maps.clear();
    this.#maps.set(key, now);
    return now;
  }

  /** Other ground in the hole goes below this one. at: its corners, three numbers each, high: how high each of them is in a list of its own, or null. done(): called whenever something changed. */
  lower(at, done, high = null) {
    const which = [], was = [], now = [], far = this.wide1;
    for (let i = 0; i < at.length / 3; i++) {
      if (Math.abs(at[3 * i] - this.x) > far || Math.abs(at[3 * i + 2] - this.z) > far) continue;
      const h = this.at(at[3 * i], at[3 * i + 2]), y = high ? high[i] : at[3 * i + 1];
      if (h === null) continue;
      const s = this.far(at[3 * i], at[3 * i + 2]), to = h - (s > 1.5 ? 0.05 : 0.08) - 0.35 * this.deep * Math.max(0, 1.15 - s); // its corners are farther apart: in between it would stick out of the bowl
      if (y <= to) continue;
      which.push(i);
      was.push(y);
      now.push(to);
    }
    if (!which.length) return;
    const cut = { at, high, which, was, now, put: (list, some = null) => { which.forEach((i, k) => { if (some && !some[k]) return; if (high) high[i] = list[k]; else at[3 * i + 1] = list[k]; }); done(); } };
    this.cuts.push(cut);
    cut.put(now);
  }

  /** The other ground as it was before, or as it is now. */
  dig(on) { for (const c of on ? this.cuts : [...this.cuts].reverse()) c.put(on ? c.now : c.was); }

  /** It is filled in for good. later: the ones that were dug after it. Where one of those took away the same ground it stays down, and that one learns how high it was before both of them. */
  fill(later = []) {
    for (const c of [...this.cuts].reverse()) {
      const next = later.flatMap((p) => p.cuts.filter((d) => d.at === c.at && d.high === c.high)).map((d) => ({ d, k: new Map(d.which.map((i, k) => [i, k])) }));
      c.put(c.was, c.which.map((i, k) => { const n = next.find((x) => x.k.has(i)); if (n) n.d.was[n.k.get(i)] = c.was[k]; return !n; }));
    }
    this.cuts = [];
  }
}
