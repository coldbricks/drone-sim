// The outside of a house, for the neighbors of the one that gets smashed (street.js): only the pieces one can see from anywhere around it, and darkness behind the windows. Studs, rooms and furniture stay away
// until something hits it. It looks at the house from many sides, like through a camera, and keeps what turns up in one of the pictures.
import { MADE, SKIN } from './kit.js';

const RAD = Math.PI / 180, PIXEL = 0.055, ROOM = 0.6, DEEP = 0.46; // meters: a dot in these pictures, a cell of the darkness inside, and how far behind the walls that begins
const NIGHT = 0x07080a, PANE = 0x0b0e12;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const turned = ([x, y, z, w], [a, b, c]) => { const u = 2 * (y * c - z * b), v = 2 * (z * a - x * c), t = 2 * (x * b - y * a); return [a + w * u + y * t - z * v, b + w * v + z * u - x * t, c + w * t + x * v - y * u]; };

/** Where one looks from: right, up, and toward the eye. Level and from above all around, up under the eaves, and straight down. */
const VIEWS = [[-24, 0], [6, 22.5], [36, 0], [66, 45]].flatMap(([up, first], i) => Array.from({ length: i < 3 ? 8 : 4 }, (_, k) => [first + k * (i < 3 ? 45 : 90), up])).concat([[0, 89.9]]).map(([a, e]) => {
  const c = Math.cos(e * RAD), s = Math.sin(e * RAD), x = Math.cos(a * RAD), z = Math.sin(a * RAD);
  return { right: [-z, 0, x], up: [-x * s, c, -z * s], eye: [x * c, s, z * c], below: e < 0 };
});

/** A picture of all boxes from one side: which one is the first in every dot, and how close it is. */
class Picture {
  constructor(boxes, view, far) {
    Object.assign(this, view);
    const n = this.n = Math.min(700, Math.ceil(2 * far / PIXEL));
    this.px = 2 * far / n;
    this.far = far;
    this.near = new Float32Array(n * n).fill(-Infinity);
    this.who = new Int32Array(n * n).fill(-1);
    this.all = new Uint32Array(boxes.length); // how many dots each of them would have if it stood there alone
    boxes.forEach((b, i) => { for (let k = 0; k < 3; k++) this.#side(b, k, i); });
  }

  /** One of the three sides of a box that look toward the eye. */
  #side({ c, axes, half, solid }, k, id) {
    const { right, up, eye, n, far, px, near, who } = this, d = dot(axes[k], eye);
    if (Math.abs(d) < 0.03) return;
    const h = [solid, half[1], half[2]], o = Math.sign(d) * h[k], m = [0, 1, 2].map((q) => c[q] + axes[k][q] * o), A = axes[(k + 1) % 3], B = axes[(k + 2) % 3], p = h[(k + 1) % 3], q = h[(k + 2) % 3];
    const x = dot(m, right), y = dot(m, up), z = dot(m, eye), ax = p * dot(A, right), ay = p * dot(A, up), az = p * dot(A, eye), bx = q * dot(B, right), by = q * dot(B, up), bz = q * dot(B, eye), det = ax * by - ay * bx;
    if (Math.abs(det) < 1e-6) return;
    const wide = Math.abs(ax) + Math.abs(bx), high = Math.abs(ay) + Math.abs(by), cell = (v) => Math.max(0, Math.min(n - 1, Math.floor((v + far) / px))), da = by / det * px, db = -ay / det * px, last = cell(x + wide);
    let many = 0;
    for (let j = cell(y - high); j <= cell(y + high); j++) {
      const v = (j + 0.5) * px - far - y;
      let i = cell(x - wide), u = (i + 0.5) * px - far - x, a = (u * by - v * bx) / det, b = (v * ax - u * ay) / det;
      for (; i <= last; i++, a += da, b += db) if (a >= -1 && a <= 1 && b >= -1 && b <= 1) { const s = z + a * az + b * bz, w = j * n + i; many++; if (s > near[w]) { near[w] = s; who[w] = id; } }
    }
    this.all[id] += many;
  }

  /** How close the first thing is there. */
  at(x, y) { const { n, far, px, near } = this, i = Math.floor((x + far) / px), j = Math.floor((y + far) / px); return i < 0 || j < 0 || i >= n || j >= n ? -Infinity : near[j * n + i]; }

  /** Marks what one sees here. A few dots through a seam are not enough. low: what lies lower than that is hidden by the ground. */
  mark(seen, low) {
    const { n, far, px, near, who, all, right, up, eye } = this, won = new Uint32Array(all.length);
    for (let j = 0, w = 0; j < n; j++) for (let i = 0; i < n; i++, w++) if (who[w] >= 0 && (low === null || ((i + 0.5) * px - far) * right[1] + ((j + 0.5) * px - far) * up[1] + near[w] * eye[1] > low)) won[who[w]]++;
    for (let i = 0; i < won.length; i++) if (won[i] && won[i] >= Math.min(all[i], Math.max(2, 0.05 * all[i]))) seen[i] = 1;
  }
}

/** blocks: as real.js builds them. Gives the ones to draw, and as `dark` how many at the end are the darkness inside. Nothing that lies under the ground (y = 0) counts. */
export function outside(blocks) {
  const all = blocks.map((b) => {
    const q = b.q ?? [0, 0, 0, 1], axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => turned(q, v)), half = b.s.map((s) => s / 2), lean = b.slant ? Math.max(0, ...b.slant.map(Math.abs)) : 0;
    return { b, c: b.p, axes, half, solid: Math.max(0.02, half[0] - lean * half[1]) }; // one with slanted ends hides less than it is long
  }).filter(({ b, c, axes, half }) => c[1] + Math.abs(axes[0][1]) * half[0] + Math.abs(axes[1][1]) * half[1] + Math.abs(axes[2][1]) * half[2] > 0.02 && !b.item);
  if (!all.length) return { blocks: [], dark: 0 };
  const far = Math.max(...all.map(({ c, half }) => Math.hypot(...c) + Math.hypot(...half))) + 0.2, seen = new Uint8Array(all.length), pictures = VIEWS.map((v) => new Picture(all, v, far));
  for (const p of pictures) p.mark(seen, p.below ? 0.4 : null);
  const list = all.filter((_, i) => seen[i]), dark = night(list, pictures);
  return { blocks: [...joined(list), ...dark], dark: dark.length };
}

/** The boards of a wall as few large ones: what is on them goes by where it is in the house, so that looks the same. Only what has the same color, thickness and direction, and touches along a whole side. */
function joined(list) {
  const out = [], walls = new Map(), r = (v) => Math.round(v * 500);
  for (const { b, axes, half } of list) {
    if (b.m === MADE.glass) { out.push({ ...b, tint: PANE }); continue; }
    if (b.lay !== 2 || b.slant || b.round || b.bend || b.taper || b.style) { out.push(b); continue; }
    const at = axes.map((a) => dot(b.p, a)), key = [b.m, b.skin, b.inner, b.out, b.tint, b.innerTint, ...axes[0].map(r), ...axes[2].map(r), r(at[2]), r(half[2])].join();
    if (!walls.has(key)) walls.set(key, { b, axes, w: [at[2], half[2]], list: [] });
    walls.get(key).list.push([at[0] - half[0], at[0] + half[0], at[1] - half[1], at[1] + half[1]]);
  }
  for (const { b, axes, w, list: all } of walls.values()) {
    let now = all;
    for (const [a, c] of [[0, 2], [2, 0], [0, 2]]) { // along the rows, then rows on top of each other
      const rows = new Map(), next = [];
      for (const s of now) { const k = `${r(s[c])},${r(s[c + 1])}`; if (!rows.has(k)) rows.set(k, []); rows.get(k).push(s); }
      for (const row of rows.values()) { row.sort((x, y) => x[a] - y[a]); let last = null; for (const s of row) if (last && Math.abs(s[a] - last[a + 1]) < 0.006) last[a + 1] = s[a + 1]; else next.push(last = [...s]); }
      now = next;
    }
    for (const s of now) { const m = [(s[0] + s[1]) / 2, (s[2] + s[3]) / 2, w[0]]; out.push({ ...b, p: [0, 1, 2].map((k) => m[0] * axes[0][k] + m[1] * axes[1][k] + m[2] * axes[2][k]), s: [s[1] - s[0], s[3] - s[2], 2 * w[1]] }); }
  }
  return out;
}

/** What nobody can see into, as few black boxes as possible: from close behind the walls on. */
function night(seen, pictures) {
  const lo = [0, 1, 2].map((k) => Math.min(...seen.map(({ c }) => c[k]))), hi = [0, 1, 2].map((k) => Math.max(...seen.map(({ c }) => c[k]))), n = [0, 1, 2].map((k) => Math.max(1, Math.ceil((hi[k] - (k === 1 ? 0 : lo[k])) / ROOM))), from = [lo[0], 0, lo[2]], full = new Uint8Array(n[0] * n[1] * n[2]), o = (i, j, k) => i + n[0] * (k + n[2] * j);
  for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) for (let i = 0; i < n[0]; i++) {
    const p = [from[0] + (i + 0.5) * ROOM, (j + 0.5) * ROOM, from[2] + (k + 0.5) * ROOM];
    if (pictures.every((v) => v.at(dot(p, v.right), dot(p, v.up)) - dot(p, v.eye) > DEEP)) full[o(i, j, k)] = 1;
  }
  const out = [], free = (i0, i1, j0, j1, k0, k1) => { for (let j = j0; j < j1; j++) for (let k = k0; k < k1; k++) for (let i = i0; i < i1; i++) if (!full[o(i, j, k)]) return false; return true; };
  for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) for (let i = 0; i < n[0]; i++) {
    if (!full[o(i, j, k)]) continue;
    let a = i + 1, c = k + 1, b = j + 1;
    while (a < n[0] && free(a, a + 1, j, b, k, c)) a++;
    while (c < n[2] && free(i, a, j, b, c, c + 1)) c++;
    while (b < n[1] && free(i, a, b, b + 1, k, c)) b++;
    for (let y = j; y < b; y++) for (let z = k; z < c; z++) full.fill(0, o(i, y, z), o(a, y, z));
    const s = [a - i, b - j, c - k].map((v) => v * ROOM);
    out.push({ p: [from[0] + i * ROOM + s[0] / 2, j * ROOM + s[1] / 2, from[2] + k * ROOM + s[2] / 2], s, m: MADE.plaster, skin: SKIN.paint, inner: SKIN.paint, tint: NIGHT, innerTint: NIGHT });
  }
  return out;
}
