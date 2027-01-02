// The construction kit for what can be smashed (plans.js). Everything it makes is a list of blocks: p the middle, s the size (x, y, z), q how it is
// turned, m what it is made of, skin what its outside looks like (inner: the other sides), tint its color. In meters, standing on the ground at 0,
// facing +z. For the physics every block is a box; form() says what the picture makes of it: a drum, a piece of a ring, or a box with slanted ends.
import { yaw } from './glue.js';
import { TREES, grow } from './grow.js';

export const MADE = { brick: 0, concrete: 1, wood: 2, steel: 3, plastic: 4, glass: 5, stone: 6, plaster: 7, sheet: 8 };
export const WALL = 32768; // added to which sides of a piece are bare: it wears the color of the walls of its house, see hues.js
export const FACE = 65536; // and this: it is a part of the outside of a building, and shows what Google's picture has there, see portraits.js
export const LEAF = 9; // the crown of a tree, see grow.js, and what flies off it, see dust.js
export const EARTH = 10, WATER = 11, OIL = 12, TAR = 13; // what flies out of a crater, out of a lake, out of a tank with a hole in it, and out of a crater in a road, see dust.js
export const GOODS = ['sofa', 'bed', 'chair', 'shelf', 'fridge', 'bath', 'toilet', 'tv', 'dresser', 'desk', 'counter', 'table', 'car', 'suv', 'pickup', 'boxtruck', 'tractor', 'schoolbus', 'trailer',
  'hydrant', 'bollard', 'mailbox', 'bin', 'cart', 'dumpster', 'meter', 'bench', 'bench2', 'lamp', 'globes', 'bar', 'clock', 'planter', 'powerbox', 'crossing', 'shelter', 'stop', 'yield', 'busstop', 'signal', 'signal2', 'cobra', 'pole', 'pole2', 'pole3', 'flagpole', 'letterbox', 'hoop', 'billboard',
  'garbage', 'firetruck', 'ambulance', 'citybus', 'police', 'service', 'towtruck', 'taxi', 'mail']; // what there is a real model of in web/goods, see goods.js
/** Says of these blocks that they are drawn as a model, and which piece of it each one is. dye: what color the gray parts of a piece get. */
export const modeled = (blocks, what) => { const n = GOODS.indexOf(what); if (n >= 0) blocks.forEach((b, i) => Object.assign(b, { style: PIECES * (n + 1) + i, dye: b.dye ?? 0 })); };
export const PIECES = 32; // so many at most. The styles below that are for windows
export const SKIN = { raw: 0, brick: 1, siding: 2, stucco: 3, shingles: 4, planks: 5, panels: 6, paint: 7, ashlar: 8, gravel: 9, bands: 10, ribs: 11, tile: 12, sign: 13, tank: 14, oldbrick: 15, palebrick: 16, lumber: 17, osb: 18, carpet: 19, ceiling: 20, floor: 21, bitumen: 22, rust: 23, formed: 24, fieldstone: 25, wool: 26, front: 27, road: 28 }; // front: a whole storey of a tall house in one piece, with windows in it
/** What a sign says, and how much wider than high it is. The tint of a sign is its number in here, innerTint the color behind the letters. */
export const SIGNS = [['GAS', 1.3], ['COLDBRICKS', 6], ['P', 1], ['OPEN 24 HOURS', 3.7], ['DINER', 3], ['EXIT 12', 1.55]];
//                    brick concrete wood steel plastic glass stone plaster sheet. Steel things are hollow, so they weigh less than solid steel, and cars are mostly air.
export const HEAVY = [1900, 2300, 620, 2400, 420, 2500, 2500, 850, 330, 5], GRIP = [0.75, 0.7, 0.55, 0.45, 0.45, 0.35, 0.75, 0.6, 0.45, 0.95];
// newtons per square meter a joint holds: pulled apart, and sideways
const HOLD = [[2.6e5, 4.5e5], [9e5, 1.4e6], [6e5, 8e5], [9e6, 9e6], [1e6, 1e6], [5e4, 8e4], [1.1e5, 3e5], [1.2e5, 2e5], [6e5, 9e5]];
const { concrete, wood, steel, glass, sheet, plastic } = MADE;

/** How well two blocks hold together: as well as the weaker one, or as well as the nails of the one that is nailed on: [pulled, sideways] in newtons per square meter. b is null for the ground.
 *  item: furniture only holds to itself, unless it hangs on a wall.
 *  lay: in which layer of a wall something is: 0 the frame, 1 the boards on it, 2 what covers those, 3 trim. Everything is nailed to the layer under it, and only the frame to itself. */
export const hold = (a, b) => { if (a.tree || b?.tree) return null; if (a.item !== b?.item && ((a.item && !a.hung) || (b?.item && !b.hung))) return null; if (a.lay !== undefined && b?.lay !== undefined && Math.abs(a.lay - b.lay) !== 1 && (a.lay || b.lay)) return null; if (a.nail || b?.nail) return [Math.min(a.nail?.[0] ?? 1e9, b?.nail?.[0] ?? 1e9), Math.min(a.nail?.[1] ?? 1e9, b?.nail?.[1] ?? 1e9)]; const h = HOLD[a.m], g = b ? HOLD[b.m] : HOLD[concrete], k = (a.firm ?? 1) * (b?.firm ?? 1); return [Math.min(h[0], g[0]) * k, Math.min(h[1], g[1]) * k]; };
/** What a block weighs. full: how much of it is really there. */
export const weight = (b) => b.mass ?? b.s[0] * b.s[1] * b.s[2] * HEAVY[b.m] * (b.full ?? 1);

/** What the picture makes of a block, in one number (the other way around: mold() in blocks.js).
 *  round: a drum that stands on its y axis, taper: how much narrower it is at the top, as a part of its width.
 *  bend: a piece of a ring, so many all around, lean: how far they lean in.
 *  slant: how much shorter the top is on the left and on the right, in meters. */
export function form({ s, round, taper = 0, bend, lean = 0, slant }) {
  const small = (x) => Math.max(1, Math.min(255, Math.round(x * 63) + 128));
  if (round) return 32 + 128 * small(taper);
  if (bend) return 64 + 128 * bend + 32768 * Math.round(lean / (Math.PI / 2) * 127 + 128);
  if (slant) return 96 + 128 * small(slant[0] / s[0]) + 32768 * small(slant[1] / s[0]);
  return 0;
}

export const spin = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const about = (x, y, z, a) => [x * Math.sin(a / 2), y * Math.sin(a / 2), z * Math.sin(a / 2), Math.cos(a / 2)];
const turned = (q, [x, y, z]) => { const r = spin(spin(q, [x, y, z, 0]), [-q[0], -q[1], -q[2], q[3]]); return [r[0], r[1], r[2]]; };
/** How something is turned whose own axes lie along these three. */
export const facing = (x, y, z) => {
  const [a, b, c, d, e, f, g, h, i] = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]], t = a + e + i;
  if (t > 0) { const s = 2 * Math.sqrt(t + 1); return [(h - f) / s, (c - g) / s, (d - b) / s, s / 4]; }
  if (a > e && a > i) { const s = 2 * Math.sqrt(1 + a - e - i); return [s / 4, (b + d) / s, (c + g) / s, (h - f) / s]; }
  if (e > i) { const s = 2 * Math.sqrt(1 + e - a - i); return [(b + d) / s, s / 4, (f + h) / s, (c - g) / s]; }
  const s = 2 * Math.sqrt(1 + i - a - e);
  return [(c + g) / s, (f + h) / s, s / 4, (d - b) / s];
};
/** Where to cut 0 to n: every other course starts with half a piece, like bricks. */
const joints = (n, half) => (half && n > 1 ? [0, ...Array.from({ length: n }, (_, i) => i + 0.5), n] : Array.from({ length: n + 1 }, (_, i) => i)).map((x) => x / n);

const grown = []; // the trees somebody has asked for already

/** Cuts everything into pieces small enough to break. */
export class Kit {
  list = [];
  wide = 1; // how much larger the pieces of a wooden house are than they really would be: twice as large, there is a third as many
  joints = []; // where the pieces of a tree hold on to each other, see grow.js
  guys = []; // wires that hold it up: { i: which block, la: where on it, to: the spot in the ground, long: in meters, pull: how many newtons it holds }
  links = []; // pairs of blocks that hold on to each other over the ones in between: what sticks out far is stiffer like that

  /** One piece. What has no thickness is none: the physics would divide by its mass. */
  one(p, s, o = {}) { if (s[0] > 0 && s[1] > 0 && s[2] > 0) this.list.push({ p, s, m: concrete, ...o }); return this; }

  /** A solid block from corner to corner, cut into pieces of about this size. shift: every other layer starts half a piece later. skip(x, y, z) leaves something out. */
  fill([x0, y0, z0], [x1, y1, z1], [cx, cy, cz], { shift = false, skip, ...o } = {}) {
    const n = [Math.max(1, Math.round((x1 - x0) / cx)), Math.max(1, Math.round((y1 - y0) / cy)), Math.max(1, Math.round((z1 - z0) / cz))], d = [(x1 - x0) / n[0], (y1 - y0) / n[1], (z1 - z0) / n[2]], long = d[0] * n[0] >= d[2] * n[2] ? 0 : 2;
    for (let j = 0; j < n[1]; j++) {
      const [u, v] = [0, 2].map((ax) => joints(n[ax], shift && j % 2 && ax === long).map((x) => x * n[ax] * d[ax])), y = y0 + (j + 0.5) * d[1];
      for (let i = 1; i < u.length; i++) for (let k = 1; k < v.length; k++) {
        const x = x0 + (u[i - 1] + u[i]) / 2, z = z0 + (v[k - 1] + v[k]) / 2;
        if (!skip?.(x, y, z)) this.one([x, y, z], [u[i] - u[i - 1], d[1], v[k] - v[k - 1]], o);
      }
    }
    return this;
  }

  /** A wall from [x, z] to [x, z], seen from outside from left to right, t thick, with its outside on that line. holes: { at, w, y, h } along it, pane: filled with glass, that many side by side; frame: what is around it. */
  wall([xa, za], [xb, zb], y, h, t, [cl, ch], { holes = [], shift = true, frame = { m: wood, skin: SKIN.paint }, ...o } = {}) {
    const len = Math.hypot(xb - xa, zb - za), ux = (xb - xa) / len, uz = (zb - za) / len, nx = uz, nz = -ux, rows = Math.max(1, Math.round(h / ch)), dy = h / rows, q = yaw(Math.atan2(-uz, ux)); // the inside is to the right of the way: [nx, nz] points in
    const put = (from, to, y0, y1, deep, thick, more) => this.one([xa + ux * (from + to) / 2 + nx * deep, (y0 + y1) / 2, za + uz * (from + to) / 2 + nz * deep], [to - from, y1 - y0, thick], { q, ...more });
    for (let r = 0; r < rows; r++) {
      const y0 = y + r * dy, y1 = y0 + dy, open = holes.filter((g) => y0 + dy / 2 > y + g.y && y0 + dy / 2 < y + g.y + g.h), cuts = joints(Math.max(1, Math.round(len / cl)), shift && r % 2).map((x) => x * len);
      for (let i = 1; i < cuts.length; i++) {
        let parts = [[cuts[i - 1], cuts[i]]];
        for (const g of open) parts = parts.flatMap(([a, b]) => (b <= g.at || a >= g.at + g.w ? [[a, b]] : [[a, g.at], [g.at + g.w, b]].filter(([u, v]) => v - u > 0.05)));
        for (const [a, b] of parts) put(a, b, y0, y1, t / 2, t, { out: 4, ...o });
      }
    }
    for (const g of holes) {
      if (!g.pane) continue;
      const low = y + Math.round(g.y / dy) * dy, high = y + Math.round((g.y + g.h) / dy) * dy, b = 0.07, w = (g.w - b * (g.pane + 1)) / g.pane, up = g.up ?? Math.max(1, Math.round((high - low) / 1.3)), k = (high - low - 2 * b) / up, n = Math.ceil((high - low) / 2.6), l = (high - low - 2 * b) / n;
      for (let i = 0; i <= g.pane; i++) for (let j = 0; j < n; j++) put(g.at + i * (w + b), g.at + i * (w + b) + b, low + b + j * l, low + b + (j + 1) * l, t * 0.4, 0.1, { ...frame, out: 4 });
      for (const v of [low, high - b]) for (let i = 0; i < g.pane; i++) put(g.at + i * (w + b) + (i ? b / 2 : 0), g.at + (i + 1) * (w + b) + (i === g.pane - 1 ? b : b / 2), v, v + b, t * 0.4, 0.12, { ...frame, out: 4 });
      for (let i = 0; i < g.pane; i++) for (let j = 0; j < up; j++) put(g.at + b + i * (w + b), g.at + (i + 1) * (w + b), low + b + j * k, low + b + (j + 1) * k, t * 0.4, 0.035, { m: glass, tint: g.tint, out: 4 });
    }
    return this;
  }

  /** Four walls around a rectangle: w wide, d deep, around [x, z]. sides: what is different about 'front', 'right', 'back', 'left'. */
  walls([x, z], w, d, y, h, t, cut, { sides = {}, ...o } = {}) {
    const X = w / 2, Z = d / 2, go = { front: [[x - X, z + Z], [x + X, z + Z]], right: [[x + X, z + Z - t], [x + X, z - Z + t]], back: [[x + X, z - Z], [x - X, z - Z]], left: [[x - X, z - Z + t], [x - X, z + Z - t]] };
    for (const k in go) this.wall(go[k][0], go[k][1], y, h, t, cut, { ...o, ...sides[k] });
    return this;
  }

  /** A sloped sheet. at: the middle of its lower edge, how far it rises and how far it goes back, w wide, t thick, turned by a. It is tied to what it lies on. */
  slope([x, y, z], [rise, back], w, t, [cw, cl], a, o = {}) {
    const l = Math.hypot(rise, back), q = spin(yaw(a), about(1, 0, 0, Math.atan2(rise, back))), nw = Math.max(1, Math.round(w / cw)), nl = Math.max(1, Math.round(l / cl));
    for (let i = 0; i < nw; i++) for (let j = 0; j < nl; j++) { const v = turned(q, [((i + 0.5) / nw - 0.5) * w, t / 2, -(j + 0.5) / nl * l]); this.one([x + v[0], y + v[1], z + v[2]], [w / nw, t, l / nl], { q, tie: true, ...o }); }
    return this;
  }

  /** A piece of wall whose ends lean in: w0 wide at the bottom, w1 at the top, h high, t thick, looking along z. at: the middle of its lower edge. */
  trap([x, y, z], w0, w1, h, t, rows, cut, o = {}) {
    const s = (w0 - w1) / rows / 2;
    for (let j = 0; j < rows; j++) {
      const w = w0 + (w1 - w0) * (j + 0.5) / rows, n = Math.max(1, Math.round(w / cut));
      for (let i = 0; i < n; i++) this.one([x + ((i + 0.5) / n - 0.5) * w, y + (j + 0.5) * h / rows, z], [w / n, h / rows, t], { ...((!i || i === n - 1) && s ? { slant: [i ? 0 : s, i === n - 1 ? s : 0] } : {}), ...o });
    }
    return this;
  }

  /** A round wall around [x, z]: its outside goes from r0 wide at y0 to r1 at y1, n pieces around, t thick, every other course turned by half a piece. skip(angle, height) leaves something out.
   *  When it goes straight in it is a flat ring, seen from above. */
  round([x, z], [r0, y0], [r1, y1], n, t, rows, { skip, flush = 0, ...o } = {}) { // flush: so many rows from the bottom lie straight above each other, for a door
    const dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy), lean = Math.round(Math.atan2(-dr, dy) / (Math.PI / 2) * 127) / 127 * Math.PI / 2, c = Math.cos(lean), s = Math.sin(lean);
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
      const b = (i + (j < flush ? 0 : j % 2) / 2) * 2 * Math.PI / n, f = (j + 0.5) / rows, r = r0 + dr * f, m = r - t / 2 * c, y = y0 + dy * f - t / 2 * s;
      if (!skip?.(Math.atan2(Math.sin(b), Math.cos(b)), y)) this.one([x + m * Math.sin(b), y, z + m * Math.cos(b)], [2 * r * Math.tan(Math.PI / n), l / rows, t], { q: spin(yaw(b), about(1, 0, 0, -lean)), bend: n, lean, out: 4, tie: true, ...o });
    }
    return this;
  }

  /** Turned on a lathe: round walls along a line of [radius, height] points. */
  lathe(at, line, n, t, { cut = 1.1, ...o } = {}) {
    for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]]; this.round(at, a, b, n, t, Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / cut)), o); }
    return this;
  }

  /** A round plate: a drum in the middle and rings of pieces around it. top: how high its upper side is. */
  disc([x, z], r, top, t, { cut = 1, ...o } = {}) {
    const k = Math.max(1, Math.round(r / cut)), w = r / k;
    this.one([x, top - t / 2, z], [2 * w, t, 2 * w], { round: true, out: 2, tie: true, ...o });
    for (let i = 1; i < k; i++) this.round([x, z], [w * (i + 1), top], [w * i, top], Math.max(6, Math.round(2 * Math.PI * w * (i + 0.5) / (1.1 * cut))), t, 1, o);
    return this;
  }

  /** Drums on top of each other, along a line of [radius, height] points. */
  drums([x, z], line, o = {}) {
    for (let i = 1; i < line.length; i++) { const [[a, y0], [b, y1]] = [line[i - 1], line[i]], r = (a + b) / 2; this.one([x, (y0 + y1) / 2, z], [2 * r, y1 - y0, 2 * r], { round: true, taper: (a - b) / r, ...o }); }
    return this;
  }

  /** Walls around a figure with this many equal sides, leaning in or out: r from the middle to a side, from [r0, y0] to [r1, y1], `per` pieces along every side. skip(side, along, height) leaves something out.
   *  When it goes straight in to 0 it is a plate, seen from above. */
  faceted([x, z], [r0, y0], [r1, y1], sides, per, t, rows, { skip, shift = true, ...o } = {}) {
    const dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy), lean = Math.atan2(-dr, dy), c = Math.cos(lean), s = Math.sin(lean), k = 2 * Math.tan(Math.PI / sides), slant = -k * dr / rows / 2;
    for (let j = 0; j < rows; j++) {
      const f = (j + 0.5) / rows, r = r0 + dr * f, w = k * r, m = r - t / 2 * c, y = y0 + dy * f - t / 2 * s, cuts = joints(Math.max(1, Math.round(per * r / Math.max(r0, r1))), shift && j % 2);
      for (let a = 0; a < sides; a++) for (let i = 1; i < cuts.length; i++) {
        const b = 2 * Math.PI * a / sides, u = ((cuts[i - 1] + cuts[i]) / 2 - 0.5) * w, ends = [cuts[i - 1] ? 0 : slant, cuts[i] < 1 ? 0 : slant];
        if (!skip?.(a, u, y)) this.one([x + m * Math.sin(b) + u * Math.cos(b), y, z + m * Math.cos(b) - u * Math.sin(b)], [(cuts[i] - cuts[i - 1]) * w, l / rows, t], { q: spin(yaw(b), about(1, 0, 0, -lean)), ...(ends[0] || ends[1] ? { slant: ends } : {}), out: 4, tie: true, ...o });
      }
    }
    return this;
  }

  /** A strut from point to point, tied at both ends. */
  strut(a, b, t, { cut = 2.4, ...o } = {}) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), n = Math.max(1, Math.ceil(l / cut - 0.05)), q = spin(yaw(Math.atan2(d[0], d[2])), about(1, 0, 0, Math.atan2(Math.hypot(d[0], d[2]), d[1])));
    for (let i = 0; i < n; i++) this.one([0, 1, 2].map((k) => a[k] + d[k] * (i + 0.5) / n), [t, l / n, t], { q, m: steel, tie: true, ...o });
    return this;
  }

  /** How something is turned that lies along a level direction and stands upright. */
  turnTo([x, , z]) { return yaw(Math.atan2(-z, x)); }
  turnBy(x, y, z) { return facing(x, y, z); }

  /** A board from point to point: t thick, w wide (that way lies `up`, more or less), in pieces no longer than `cut`, broken where chance has it. */
  board(a, b, [t, w], { up = [0, 1, 0], cut = 2.5, dice = Math.random, ...o } = {}) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), x = d.map((v) => v / l), k = up[0] * x[0] + up[1] * x[1] + up[2] * x[2], y0 = up.map((v, i) => v - k * x[i]), m = Math.hypot(...y0), y = y0.map((v) => v / m), z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    const q = facing(x, y, z), n = Math.max(1, Math.ceil(l / (cut *= this.wide) - 1e-6)), at = [0, ...Array.from({ length: n - 1 }, (_, i) => (i + 1 + (dice() - 0.5) * 0.5 * Math.min(1, n * cut / l - 1 + 0.3)) / n * l), l];
    for (let i = 0; i < n; i++) { const c = (at[i] + at[i + 1]) / 2 / l; this.one([a[0] + d[0] * c, a[1] + d[1] * c, a[2] + d[2] * c], [at[i + 1] - at[i], w, t], { q, m: wood, skin: SKIN.lumber, ...o }); }
    return this;
  }

  /** Something built around 0, standing somewhere else and turned. */
  at([x, y, z], a, f) {
    const from = this.list.length, q = yaw(a);
    f(this);
    for (const b of this.list.slice(from)) { const v = turned(q, b.p); b.p = [v[0] + x, v[1] + y, v[2] + z]; b.q = b.q ? spin(q, b.q) : q; }
    return this;
  }

  /** A tree, number n of TREES (grow.js), stretched to be so many times as wide and as high. dye: the color of its leaves, 0 for summer. */
  tree(n, [x, y, z], turn = 0, { wide = 1, high = 1, dye = 0 } = {}) {
    const from = this.list.length, { boxes, joints } = grown[n] ??= grow(TREES[n]), q = yaw(turn), c = Math.cos(turn), s = Math.sin(turn), put = ([u, v, w]) => [x + (u * c + w * s) * wide, y + v * high, z + (w * c - u * s) * wide];
    for (const [i, b] of boxes.entries()) this.list.push({ p: put(b.p), s: [b.s[0] * wide, b.s[1] * high, b.s[2] * wide].map((v) => Math.min(v, 5.5)), q, m: b.leafy ? LEAF : wood, mass: b.mass * wide * wide * high, tree: true, up: 0, leafy: b.leafy, style: PIECES * (GOODS.length + n + 1) + i, dye, tint: 0x5c4a38 });
    for (const j of joints) this.joints.push({ a: from + j.a, b: j.b < 0 ? -1 : from + j.b, at: put(j.at), n: put(j.n).map((v, k) => v - [x, y, z][k]), r: j.r * wide, hold: j.hold * wide * wide });
    return this;
  }

  /** A car, 4.4 m long: looks toward +z. */
  car(tint = 0xb23a2e) {
    const from = this.list.length, q = yaw(-Math.PI / 2), body = { q, m: sheet, skin: SKIN.paint, tint, dye: tint, tie: true }, dark = { m: sheet, skin: SKIN.paint, tint: 0x101214, tie: true }, clear = { q, m: glass, tint: 0x0a0d0f, dye: tint, full: 0.08, tie: true, firm: 4 };
    // from the back to the front, each across the whole width: length, height, where
    this.one([0, 0.64, -1.6], [1.2, 0.68, 1.74], { ...body, slant: [0.16, 0] }).one([0, 0.64, 0], [2, 0.68, 1.76], body).one([0, 0.6, 1.6], [1.2, 0.6, 1.74], { ...body, slant: [0, 0.3] });
    this.one([0, 1.2, -1.035], [1.43, 0.44, 1.5], { ...clear, slant: [0.7, 0] }).one([0, 1.2, 0.41], [1.3, 0.44, 1.5], { ...clear, slant: [0, 0.72] }); // the windows all around
    this.one([0, 1.2, -0.28], [0.08, 0.44, 1.53], { ...dark, dye: tint, q }).one([0, 1.455, -0.4], [1.35, 0.07, 1.42], { ...body, slant: [0.1, 0.1] });
    for (const x of [-1, 1]) for (const z of [-1.23, 1.43]) this.one([x * 0.8, 0.33, z], [0.66, 0.22, 0.66], { ...dark, m: plastic, round: true, q: about(0, 0, 1, Math.PI / 2) });
    this.one([0, 0.36, 2.2], [1.66, 0.18, 0.12], { ...dark, dye: tint }).one([0, 0.4, -2.24], [1.66, 0.18, 0.12], { ...dark, dye: tint });
    modeled(this.list.slice(from), 'car');
    return this;
  }
}

/** A list of blocks from what f does with a kit. */
/** Many trees, all of them on level ground: up is how much higher each one really stands. trees: see plant() in grove.js. */
export const grove = (trees) => { const k = new Kit(), from = []; for (const t of trees) { from.push(k.list.length); k.tree(t.n, [t.x, 0, t.z], t.turn, t); for (let i = from.at(-1); i < k.list.length; i++) Object.assign(k.list[i], { up: t.y, wild: true }); } return Object.assign(k.list, { links: [], joints: k.joints, from }); }; // from: the first piece of each tree

export const kit = (f) => () => { const k = new Kit(); f(k); return Object.assign(k.list, { links: k.links, joints: k.joints, guys: k.guys }); };
/** Windows in a row: [where, how wide, how many panes] each. */
export const windows = (list, y, h, more = {}) => list.map(([at, w, pane = 2]) => ({ at, w, y, h, pane, ...more }));
