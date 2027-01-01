// Buildings as one sees them from the air: walls with rows of windows, and the roofs the laser saw. The map without Google is made of these (plot.js). They come from the same
// plans (real.js) as the houses that break, so when one of those takes its place it stands where this one stood. Meters, y is up. Knows nothing of the screen.
import { ShapeUtils, Vector2 } from 'three';
import { boxes, CEILING } from './fuel.js';
import { over } from './roof.js';

/** Corners and triangles of one piece of the map. uv: where in its picture, 0 to 1. rough: 0 for walls and ground, 1 for leaves, see normals.js. */
export class Sheet {
  static first = false; // does the card take flat values from the first corner? see card.js
  p = []; t = []; n = []; ix = [];
  corner(x, y, z, u, v, nx, ny, nz, rough = 0) { this.p.push(x, y, z); this.t.push(u, v); this.n.push(Math.round(nx * 127), Math.round(ny * 127), Math.round(nz * 127), Math.round(rough * 127)); return this.p.length / 3 - 1; }
  /** A flat piece with three or four corners, seen from where they go around to the left. at: [x, y, z] each, pic: [u, v] each. rough: see WALL. Both halves end with the same corner, or begin with it: the shader takes a number from that one (light.js). */
  face(at, pic, rough = 0) {
    const [a, b, c] = at, x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(...n);
    if (!(l > 1e-6)) return;
    const i = at.map((q, k) => this.corner(...q, ...pic[k], n[0] / l, n[1] / l, n[2] / l, rough));
    if (Sheet.first) this.ix.push(i[2], i[0], i[1]); else this.ix.push(i[0], i[1], i[2]);
    if (at.length > 3) { if (Sheet.first) this.ix.push(i[2], i[3], i[0]); else this.ix.push(i[3], i[0], i[2]); }
  }
}

/** Puts what of a sheet lies within a square into another one: what reaches over its edge is cut off there. share(x, z): where in the square that is, 0 to 1 each. */
export function trim(from, to, share) {
  const n = from.p.length / 3, at = new Int32Array(n).fill(-1), S = Array.from({ length: n }, (_, i) => share(from.p[3 * i], from.p[3 * i + 2]));
  const corner = (i) => ({ s: S[i], v: [...from.p.slice(3 * i, 3 * i + 3), ...from.t.slice(2 * i, 2 * i + 2)], n: from.n.slice(4 * i, 4 * i + 4) }), add = ({ v, n: w }) => { to.p.push(v[0], v[1], v[2]); to.t.push(v[3], v[4]); to.n.push(...w); return to.p.length / 3 - 1; };
  const keep = (i) => (at[i] < 0 ? (at[i] = add(corner(i))) : at[i]), sides = [[0, 1, 0], [0, -1, 1], [1, 1, 0], [1, -1, 1]]; // which of the two, and way * (s - edge) is above zero inside
  for (let k = 0; k < from.ix.length; k += 3) {
    const t = from.ix.slice(k, k + 3);
    if (t.every((i) => S[i].every((v) => v >= 0 && v <= 1))) { to.ix.push(...t.map(keep)); continue; }
    if (sides.some(([a, way, edge]) => t.every((i) => way * (S[i][a] - edge) <= 0))) continue;
    let list = t.map(corner);
    for (const [a, way, edge] of sides) list = list.flatMap((p, i) => {
      const q = list[(i + 1) % list.length], dp = way * (p.s[a] - edge), dq = way * (q.s[a] - edge), f = dp / (dp - dq);
      return [...(dp >= 0 ? [p] : []), ...(dp * dq < 0 ? [{ s: p.s.map((v, c) => v + (q.s[c] - v) * f), v: p.v.map((v, c) => v + (q.v[c] - v) * f), n: p.n }] : [])];
    });
    if (list.length < 3) continue;
    const ids = list.map(add);
    for (let i = 2; i < ids.length; i++) to.ix.push(ids[0], ids[i - 1], ids[i]);
  }
}

/** What the program painted itself says so where others say how rough they are: its colors are those of the thing, without any light, not like in a photo (light.js). WALL: there may be windows in it, PLAIN: there are none. */
export const WALL = 5 / 127, PLAIN = 3 / 127, TRUNK = 8 / 127, ROOF = -6 / 127; // TRUNK: goes with the trees when only the ground counts. ROOF: has the color of the photo like the ground, but shingles instead of grass
const OUT = 0.35; // how far a roof goes over the wall

/** One wall from a to b, the outside to the left of the way, from y0 up to y1. style: { row(floor): which strip of the picture, long: how many meters a strip shows, gap, at(row, meters, 0 to 1 from the bottom): the spot in the picture }. H: how high a floor is, foot: where the lowest one begins. */
export function wall(out, [ax, az], [bx, bz], y0, y1, { foot = 0, H = 3, style, few = false }) {
  const long = Math.hypot(bx - ax, bz - az);
  if (long < 0.05 || y1 - y0 < 0.05) return;
  const { gap } = style, n = Math.max(0, Math.floor((long - 0.8) / gap)), from = gap * (Math.ceil(long / gap / 2) + (n % 2 ? 0.5 : 0)) - long / 2, parts = Math.max(1, Math.ceil((from % gap + long) / style.long - 1e-6)), u0 = from % gap; // the windows are the same distance from both ends
  const at = (t) => [ax + (bx - ax) * t, az + (bz - az) * t], cuts = [0];
  for (let k = 1; k < parts; k++) cuts.push(Math.min(1, (k * Math.floor(style.long / gap) * gap - u0) / long));
  cuts.push(1);
  const floors = []; // from the lowest, and what sticks out of the ground under it
  if (y0 < foot - 0.01) floors.push([y0, Math.min(foot, y1), -1]);
  for (let f = 0, y = foot; y < y1 - 0.05 && f < 140; f++, y += H) floors.push([Math.max(y, y0), Math.min(y + H, y1), f, y]);
  if (few && floors.length > 3) { const low = floors[0][0], n = Math.min(6, Math.ceil(floors.length / 2)), step = (floors.at(-1)[1] - low) / n; floors.length = 0; for (let i = 0; i < n; i++) floors.push([low + i * step, low + (i + 1) * step, 1, low + i * step, true]); } // from afar: a few bands, each with the two floors the picture has
  for (const [lo, hi, f, base = lo, all] of floors) for (let k = 0; k + 1 < cuts.length; k++) {
    if (cuts[k + 1] - cuts[k] < 1e-6) continue;
    const [x0, z0] = at(cuts[k]), [x1, z1] = at(cuts[k + 1]), m0 = k ? 0 : u0, m1 = m0 + (cuts[k + 1] - cuts[k]) * long, plain = f < 0 || (hi - lo < 0.72 * H && !all), a = plain ? 0.02 : (lo - base) / H, b = plain ? 0.07 : all ? 1 : Math.min(1, (hi - base) / H), row = Math.max(0, f);
    out.face([[x0, lo, z0], [x1, lo, z1], [x1, hi, z1], [x0, hi, z0]], [style.at(row, m0, a), style.at(row, m1, a), style.at(row, m1, b), style.at(row, m0, b)], plain ? PLAIN : WALL);
  }
}

const inside = (p, x, z) => { let hit = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [c, d] = p[j]; if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) hit = !hit; } return hit; };
const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;

/** All of a building. walls, roofs: the sheets its two parts go into. plan: see survey() and measured() in real.js. put(u, v): from its own measure to where it stands, [x, z], y: how high its foot is, low: how far its walls go down under that.
 *  style: as for wall(), roof(x, z): the spot in the picture for a place on a roof, plain: the same for something gray. few: from far away, without what nobody sees there. */
export function shell({ walls, roofs }, plan, { put, y, low = 1.5, style, roof, plain, few = false }) {
  const { kind, poly: p, base = 0, H, floors } = plan, top = (q, h) => { const [x, z] = put(q[0], q[1]); return [x, y + h, z]; }, flat = (list) => list.map((q) => roof(q[0], q[2]));
  /** A piece of roof: corners in its own measure with their height, going around to the left as seen from above. */
  const slab = (list) => { const at = list.map(([u, v, h]) => top([u, v], h)); roofs.face(at, flat(at), ROOF); };
  /** Upright walls over an outline with a flat roof. The outside is to the left of the way when it goes around to the right. */
  const block = (q, y0, y1, { crown = 0.5, foot = base, paint = style, h = H } = {}) => {
    const way = area(q) > 0 ? q.toReversed() : q;
    way.forEach((a, i) => wall(walls, put(...a), put(...way[(i + 1) % way.length]), y + y0, y + y1 + crown, { foot: y + foot, H: h, style: paint, few }));
    const flat2 = way.map((a) => new Vector2(...a)), at = way.map((a) => top(a, y1 + crown * 0.6)), first = roofs.p.length / 3;
    at.forEach((a) => roofs.corner(...a, ...roof(a[0], a[2]), 0, 1, 0, ROOF));
    const turned = area(way) < 0; // seen from above, z points down in the picture
    for (const [a, b, c] of ShapeUtils.triangulateShape(flat2, [])) roofs.ix.push(...(ShapeUtils.area([flat2[a], flat2[b], flat2[c]]) < 0 === turned ? [first + a, first + b, first + c] : [first + a, first + c, first + b]));
  };
  /** One box with its roof. eave: how high its walls are, shut: which of its sides (x0, z0, x1, z1) are inside of the house. */
  const wing = ({ box: [x0, z0, x1, z1], kind: form, way, eave, rise, shut = [], on = [] }) => {
    const all = [[[x0, z1], [x0, z0]], [[x0, z0], [x1, z0]], [[x1, z0], [x1, z1]], [[x1, z1], [x0, z1]]], w = { kind: form, way: form === 'hip' || form === 'flat' ? 0 : way, eave, rise }, high = (u, v) => over(w, [x0, z0, x1, z1], Math.max(x0, Math.min(x1, u)), Math.max(z0, Math.min(z1, v)));
    all.forEach(([a, b], i) => {
      if (shut[i] && !few) return; // another part of the house goes on there, and is as high
      wall(walls, put(...b), put(...a), y - low, y + eave, { foot: y + base, H, style, few });
      const ha = high(...a) - eave, hb = high(...b) - eave, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], hm = high(...mid) - eave;
      if (form !== 'hip' && Math.max(ha, hb, hm) > 0.1) { // the gable over it
        const c = style.at(0, 0.3, 0.03), d = style.at(0, 2, 0.06), B = top(b, eave), A = top(a, eave);
        if (hm > Math.max(ha, hb) + 0.05) walls.face([B, A, top(mid, eave + hm)], [c, d, d], PLAIN); else if (ha > 0.05 && hb > 0.05) walls.face([B, A, top(a, eave + ha), top(b, eave + hb)], [c, d, d, c], PLAIN); else walls.face([B, A, top(ha > hb ? a : b, eave + Math.max(ha, hb))], [c, d, d], PLAIN);
      }
    });
    const o = few ? 0 : OUT, e = [0, 1, 2, 3].map((i) => (shut[i] ? on[i] || 0 : o)), X0 = x0 - e[0], Z0 = z0 - e[1], X1 = x1 + e[2], Z1 = z1 + e[3], mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, up = eave + rise, down = (d) => eave - (shut.some(Boolean) && !o ? 0 : o) * rise / Math.max(0.5, d);
    if (form === 'flat' || rise < 0.05) return slab([[X0, Z1, eave + 0.06], [X1, Z1, eave + 0.06], [X1, Z0, eave + 0.06], [X0, Z0, eave + 0.06]]);
    if (form === 'gable') {
      if (way) { const l = down(mx - x0); slab([[X0, Z0, l], [X0, Z1, l], [mx, Z1, up], [mx, Z0, up]]); slab([[mx, Z0, up], [mx, Z1, up], [X1, Z1, l], [X1, Z0, l]]); } else { const l = down(mz - z0); slab([[X0, Z0, l], [X0, mz, up], [X1, mz, up], [X1, Z0, l]]); slab([[X0, mz, up], [X0, Z1, l], [X1, Z1, l], [X1, mz, up]]); }
    } else if (form === 'hip') {
      const half = Math.min(x1 - x0, z1 - z0) / 2, l = down(half), a = x1 - x0 >= z1 - z0 ? [[x0 + half, mz], [x1 - half, mz]] : [[mx, z0 + half], [mx, z1 - half]], [r, s] = a.map((q) => [...q, up]), c = [[X0, Z0, l], [X0, Z1, l], [X1, Z1, l], [X1, Z0, l]];
      if (x1 - x0 >= z1 - z0) { slab([c[0], c[1], r]); slab([c[1], c[2], s, r]); slab([c[2], c[3], s]); slab([c[3], c[0], r, s]); } else { slab([c[3], c[0], r]); slab([c[0], c[1], s, r]); slab([c[1], c[2], s]); slab([c[2], c[3], r, s]); }
    } else { // lean: all of it goes up toward one side
      const h = (u, v) => eave + rise * [(u - x0) / (x1 - x0), (x1 - u) / (x1 - x0), (v - z0) / (z1 - z0), (z1 - v) / (z1 - z0)][way];
      slab([[X0, Z0], [X0, Z1], [X1, Z1], [X1, Z0]].map(([u, v]) => [u, v, h(u, v)]));
    }
  };
  /** Something plain: a chimney, a box on a flat roof. */
  const box = (x0, z0, x1, z1, y0, y1) => {
    const q = [[x0, z0], [x0, z1], [x1, z1], [x1, z0]], c = [0, 1, 2, 3].map(() => plain);
    q.forEach((a, i) => { const b = q[(i + 1) % 4]; roofs.face([top(a, y0), top(b, y0), top(b, y1), top(a, y1)], c, PLAIN); });
    slab(q.map((a) => [...a, y1]));
  };
  if (kind === 'canopy') { // a roof on columns: one sees through under it
    const field = (k) => { const c = style.at(0, 0.3, (k + 0.45) / (CEILING + 1)); return [c, c, c, c]; }, gray = [plain, plain, plain, plain];
    for (const { box: [x0, y0, z0, x1, y1, z1], ink } of boxes(plan)) {
      if (few && y1 < 3) continue;
      const q = [[x0, z0], [x0, z1], [x1, z1], [x1, z0]], [out, c] = ink < 0 ? [roofs, gray] : [walls, field(ink)]; // each sheet has a picture of its own
      if (y1 > 0.1) q.forEach((a, i) => { const b = q[(i + 1) % 4]; out.face([top(a, y0), top(b, y0), top(b, y1), top(a, y1)], c, PLAIN); });
      if (y0 > 3 && ink === 0) slab(q.map((a) => [...a, y1])); else if (y0 < 3) out.face(q.map((a) => top(a, y1)), c, PLAIN);
      if (ink === 1) walls.face(q.toReversed().map((a) => top(a, y0)), field(CEILING), WALL);
    }
    return;
  }
  if (kind === 'tank' || kind === 'silo' || kind === 'egg') {
    const h = kind === 'egg' ? Math.max(plan.H ?? 0, 18) : H, round = area(p) > 0 ? p.toReversed() : p, cone = plan.lid === 'cone' || plan.lid === 'dome' ? plan.rise ?? 0 : 0, c = [0, 1, 2, 3].map(() => plain), mid = [0, 1].map((k) => p.reduce((s, q) => s + q[k], 0) / p.length);
    round.forEach((a, i) => { const b = round[(i + 1) % round.length]; roofs.face([top(a, -low), top(b, -low), top(b, h), top(a, h)], c, PLAIN); slab([[...b, h], [...mid, h + cone], [...a, h]].reverse()); });
    return;
  }
  if (plan.holy) {
    for (const w of plan.holy.wings) wing(w);
    for (const { box: [x0, z0, x1, z1], eave, top: tip } of plan.holy.towers) wing({ box: [x0, z0, x1, z1], kind: 'hip', way: 0, eave, rise: Math.max(0.3, tip - eave) });
    return;
  }
  if (plan.wings) { for (const w of plan.wings) wing({ ...w, eave: base + w.floors * H }); if (!few) for (const s of plan.stacks ?? []) box(s.x - s.wide / 2, s.z - 0.3, s.x + s.wide / 2, s.z + 0.3, s.y - 0.6, s.y + s.up + 0.4); return; }
  const gear = () => { if (!few) for (const [x0, z0, x1, z1, h, roof = base + floors * H] of plan.humps ?? []) box(x0, z0, x1, z1, roof - 0.3, h); }; // what stands on the roofs
  if (plan.layers) { for (const q of plan.layers) block(q.poly, q.from ? base + q.y0 - 0.2 : -low, base + q.y1); gear(); return; }
  if ((kind === 'house' || kind === 'shed' || kind === 'church') && plan.rise > 0.3) { const [x0, z0, x1, z1] = [Math.min, Math.min, Math.max, Math.max].map((f, i) => f(...p.map((q) => q[i % 2]))); return wing({ box: [x0, z0, x1, z1], kind: 'gable', way: x1 - x0 >= z1 - z0 ? 0 : 1, eave: base + floors * H, rise: plan.rise }); }
  block(p, -low, base + floors * H);
  gear();
}

/** What stands on a flat roof, as far as the laser saw it: boxes [x0, z0, x1, z1, how high over the ground]. seen: [x, z, height] in the building's own measure, step: how far they are apart, over2: how much higher than the roof something has to be. */
export function humps(p, seen, step, roof, over2 = 1.6) {
  const cells = new Map(), s = Math.max(1.2, step * 1.5), id = (i, k) => i * 4096 + k;
  for (const [x, z, h] of seen) if (h > roof + over2 && h < roof + 26 && inside(p, x, z)) { const k = id(Math.floor(x / s) + 2048, Math.floor(z / s) + 2048), c = cells.get(k); if (c) { c.h += h; c.n++; } else cells.set(k, { i: Math.floor(x / s), k: Math.floor(z / s), h, n: 1 }); }
  const out = [], open = [...cells.values()].map((c) => ({ ...c, h: c.h / c.n })).sort((a, b) => b.h - a.h), left = new Map(open.map((c) => [id(c.i + 2048, c.k + 2048), c]));
  for (const c of open) { // from the highest one it grows as long as everything along a side is about as high
    if (!left.has(id(c.i + 2048, c.k + 2048))) continue;
    let [i0, k0, i1, k1] = [c.i, c.k, c.i, c.k];
    const like = (i, k) => { const q = left.get(id(i + 2048, k + 2048)); return q && Math.abs(q.h - c.h) < 1.6; };
    for (let more = true; more;) {
      more = false;
      for (const [a, b, ok] of [[1, 0, () => { for (let k = k0; k <= k1; k++) if (!like(i1 + 1, k)) return false; return true; }], [-1, 0, () => { for (let k = k0; k <= k1; k++) if (!like(i0 - 1, k)) return false; return true; }], [0, 1, () => { for (let i = i0; i <= i1; i++) if (!like(i, k1 + 1)) return false; return true; }], [0, -1, () => { for (let i = i0; i <= i1; i++) if (!like(i, k0 - 1)) return false; return true; }]]) if (ok()) { more = true; if (a > 0) i1++; if (a < 0) i0--; if (b > 0) k1++; if (b < 0) k0--; }
    }
    let sum = 0, n = 0;
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) { const q = id(i + 2048, k + 2048); sum += left.get(q).h; n++; left.delete(q); }
    if (n > 3 || (n > 1 && s > 2)) out.push([i0 * s, k0 * s, (i1 + 1) * s, (k1 + 1) * s, sum / n]);
    if (out.length > 14) break;
  }
  return out;
}

const BALL = (() => { // a ball of 32 triangles for the top of a tree
  let v = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, -1, 0]], f = [[0, 2, 1], [0, 3, 2], [0, 4, 3], [0, 1, 4], [5, 1, 2], [5, 2, 3], [5, 3, 4], [5, 4, 1]];
  const k3 = v.map((p) => p.findIndex((x) => x)); // three corners of the picture of leaves, and no triangle has the same one twice: so each of them shows all of it, the other way around than its neighbor
  const mid = new Map(), half = (a, b) => { const k = a < b ? `${a},${b}` : `${b},${a}`; if (!mid.has(k)) { const m = v[a].map((x, i) => x + v[b][i]), l = Math.hypot(...m); k3.push(3 - k3[a] - k3[b]); mid.set(k, v.push(m.map((x) => x / l)) - 1); } return mid.get(k); };
  const coarse = { v: v.slice(), f, k3: k3.slice() };
  f = f.flatMap(([a, b, c]) => { const x = half(a, b), y = half(b, c), z = half(c, a); return [[a, x, z], [x, b, y], [z, y, c], [x, y, z]]; });
  const cap = { v: [[0, 1, 0]], f: [], k3: [0] }; // for far away: round from above and from the side, and open at the bottom
  for (const [y, r, o] of [[0.5, 0.87, 0], [-0.5, 0.87, 0.5]]) for (let k = 0; k < 5; k++) { const a = 1.2566 * (k + o); cap.v.push([r * Math.cos(a), y, r * Math.sin(a)]); cap.k3.push((k + 2 * (o > 0)) % 2 + (o > 0 ? 0 : 1)); }
  for (let k = 0; k < 5; k++) { const a = 1 + k, b = 1 + (k + 1) % 5, c = 6 + k, d = 6 + (k + 1) % 5; cap.f.push([0, b, a], [a, b, c], [b, d, c]); }
  return { fine: { v, f, k3 }, coarse, cap };
})();

/** A tree: x, y, z of its foot, h: how high it is, r: how wide its crown, low: where that begins. fir: does it come to a point? leaf(u, v): the spot in the picture, 0 to 1 each. A crown is a few round
 *  heaps of leaves that reach into each other, a large one more of them, or it would look like a balloon on a stick. */
export function tree(out, x, y, z, { h, r, low, fir = false, roll, leaf, bark, few = false, round = false }) {
  const tall = h - low, wide = Math.min(r, 0.75 * tall + 0.6), a0 = roll() * 6.3, heaps = [];
  if (fir) for (let k = 0, n = few ? 1 : 3; k < n; k++) heaps.push([0, low + tall * (n === 1 ? 0.5 : 0.2 + 0.27 * k), 0, wide * (n === 1 ? 1 : 1 - 0.27 * k), tall * (n === 1 ? 0.5 : 0.3), true]);
  else if (few || wide < 1.6) heaps.push([0, low + tall / 2, 0, wide, tall / 2]);
  else {
    const n = wide > 3.6 ? 5 : 4;
    heaps.push([0, low + 0.62 * tall, 0, 0.68 * wide, 0.4 * tall]);
    for (let k = 1; k < n; k++) { const a = a0 + 6.283 * k / (n - 1) + 0.7 * roll(), d = 0.48 * wide; heaps.push([d * Math.cos(a), low + tall * (0.3 + 0.24 * roll()), d * Math.sin(a), wide * (0.48 + 0.12 * roll()), tall * (0.26 + 0.06 * roll())]); }
  }
  for (const [cx, cy, cz, rx, ry, cone] of heaps) {
    const { v, f, k3 } = fir && r < 2 ? BALL.coarse : few && !round ? (fir ? BALL.coarse : BALL.cap) : BALL.fine, first = out.p.length / 3, a = roll() * 6.3, c = Math.cos(a), s = Math.sin(a), turn = roll() * 6.3, spot = [0, 1, 2].map((q) => [0.5 + 0.48 * Math.cos(turn + 2.0944 * q), 0.5 + 0.48 * Math.sin(turn + 2.0944 * q)]);
    for (const [n, [i, j, k]] of v.entries()) {
      const wild = few ? 1 : 0.86 + 0.28 * roll(), taper = cone ? Math.max(0.05, 0.6 - 0.58 * j) : 1, ex = i * c - k * s, ez = i * s + k * c, px = cx + ex * rx * wild * taper, pz = cz + ez * rx * wild * taper, py = cy + j * ry * (few ? 1 : 0.92 + 0.14 * roll());
      const nx = 0.55 * ex + 0.45 * px / wide, ny = Math.max(-0.35, 0.62 * j + 0.5 * (py - low - 0.45 * tall) / tall), nz = 0.55 * ez + 0.45 * pz / wide, l = Math.hypot(nx, ny, nz) || 1; // the light falls on the whole crown and a little on each heap
      out.corner(x + px, y + py, z + pz, ...leaf(...spot[k3[n]]), nx / l, ny / l, nz / l, 1);
    }
    for (const [i, j, k] of f) out.ix.push(first + i, first + j, first + k);
  }
  if (few || low < 0.8) return;
  const w = 0.1 + 0.014 * h, n = 5, at = out.p.length / 3, rings = [[-0.5, 1.7], [0.5, 1.08], [low + 0.35 * tall, 0.66]], m = rings.length; // wide at its foot, and thinner toward the crown
  for (let i = 0; i < n; i++) { const a = a0 + i * 2 * Math.PI / n, c = Math.cos(a), s = Math.sin(a); for (const [q, wide1] of rings) out.corner(x + w * wide1 * c, y + q, z + w * wide1 * s, ...bark, c, 0, s, TRUNK); }
  for (let i = 0; i < n; i++) for (let k = 0; k + 1 < m; k++) { const p = at + m * i + k, q = at + m * ((i + 1) % n) + k; out.ix.push(p, p + 1, q, q, p + 1, q + 1); }
}
