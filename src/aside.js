// The physics knows a few places at a time. Whatever somebody built, broke or felled anywhere else stays in the picture just as it lies there, and goes back into the physics as soon as somebody comes close or throws
// something at it (wreck.js). Here it is only drawn: with the same boxes and surfaces, but numbers of its own that never change.
import { Frustum, Matrix4, Sphere } from 'three';
import { PAD0, SITES, slot } from './blocks.js';
import { falling } from './crumble.js';
import { moved } from './kin.js';
import { MADE, PIECES } from './kit.js';

/** How far along a line the closest of some pieces is, or `far` if there is none before that. P: where and how each one lies (eight numbers), L: how large it is (sixteen), from one number to before another. o, d: where the line begins, and its way (one meter long). */
export function struck(P, L, from, to, [ox, oy, oz], [dx, dy, dz], far) {
  for (let i = from; i < to; i++) {
    const p = 8 * i, l = 16 * i, x = ox - P[p], y = oy - P[p + 1], z = oz - P[p + 2], along = -(x * dx + y * dy + z * dz), r = (L[l] + L[l + 1] + L[l + 2]) / 2;
    if (along < -r || along > far + r || x * x + y * y + z * z - along * along > r * r || P[p + 3] > 0.5) continue;
    const a = -P[p + 4], b = -P[p + 5], c = -P[p + 6], w = P[p + 7], turn = (u, v, t) => { const e = 2 * (b * t - c * v), f = 2 * (c * u - a * t), g = 2 * (a * v - b * u); return [u + w * e + b * g - c * f, v + w * f + c * e - a * g, t + w * g + a * f - b * e]; }; // the line as the piece sees it
    const e = turn(x, y, z), f = turn(dx, dy, dz);
    let near = 0, end = far;
    for (let k = 0; k < 3; k++) { const h = L[l + k] / 2, u = (-h - e[k]) / (f[k] || 1e-9), v = (h - e[k]) / (f[k] || 1e-9); near = Math.max(near, Math.min(u, v)); end = Math.min(end, Math.max(u, v)); }
    if (near < end && near > 0) far = near;
  }
  return far;
}

/** Where every piece of something lies as long as it is whole, eight numbers each. look: sixteen per piece, with its place in the building; at, turn: where that stands, and how it is turned around the upright axis. */
export function stood(look, [x, y, z], turn) {
  const n = look.length / 16, B = new Float32Array(8 * n), c = Math.cos(turn), s = Math.sin(turn), qy = Math.sin(turn / 2), qw = Math.cos(turn / 2);
  for (let i = 0; i < n; i++) {
    const o = 16 * i, p = 8 * i, a = look[o + 4], b = look[o + 6], [u, v, w, t] = [look[o + 8], look[o + 9], look[o + 10], look[o + 11]];
    B[p] = x + a * c + b * s; B[p + 1] = y + look[o + 5]; B[p + 2] = z - a * s + b * c; B[p + 3] = 0;
    B[p + 4] = qw * u + qy * w; B[p + 5] = qw * v + qy * t; B[p + 6] = qw * w - qy * u; B[p + 7] = qw * t - qy * v;
  }
  return B;
}

/** Which pieces of something that fell down one can see: not those deep in a heap, with others on top of them and all around. What lies on a floor with a ceiling above it stays: one can look in there from the side.
 *  look, pose: all of its pieces, which: the numbers of those that count, at, turn: where it stood. few: only the large ones on top, for when there is hardly any room left. */
export function onTop(look, pose, which, { at, turn = 0 }, few = false) {
  const n = which.length, model = (i) => look[16 * i + 13] >> 10 >= PIECES;
  if (n < 200) return which;
  const base = stood(look, at, turn), E = new Float32Array(3 * n);
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  which.forEach((i, k) => {
    const o = 8 * i, [a, b, c, d] = [pose[o + 4], pose[o + 5], pose[o + 6], pose[o + 7]], [u, v, w] = [look[16 * i] / 2, look[16 * i + 1] / 2, look[16 * i + 2] / 2], x = pose[o], z = pose[o + 2];
    const e = Math.abs(1 - 2 * (b * b + c * c)) * u + Math.abs(2 * (a * b - c * d)) * v + Math.abs(2 * (a * c + b * d)) * w, f = Math.abs(2 * (a * b + c * d)) * u + Math.abs(1 - 2 * (a * a + c * c)) * v + Math.abs(2 * (b * c - a * d)) * w, g = Math.abs(2 * (a * c - b * d)) * u + Math.abs(2 * (b * c + a * d)) * v + Math.abs(1 - 2 * (a * a + b * b)) * w;
    E.set([e, f, g], 3 * k);
    if (Math.hypot(x - at[0], z - at[2]) < 120) { x0 = Math.min(x0, x - e); z0 = Math.min(z0, z - g); x1 = Math.max(x1, x + e); z1 = Math.max(z1, z + g); }
  });
  if (!(x1 > x0 && z1 > z0)) return which; // all of it flew away: there is no heap
  const cell = 0.5, w = Math.ceil((x1 - x0) / cell) + 1, h = Math.ceil((z1 - z0) / cell) + 1, high = new Float32Array(w * h).fill(-1e9);
  which.forEach((i, k) => { // what covers something: neither glass nor splinters, and nothing that only leans over it
    const o = 8 * i, e = E[3 * k], f = E[3 * k + 1], g = E[3 * k + 2];
    if (look[16 * i + 3] === MADE.glass || (f > 0.45 && Math.min(look[16 * i], look[16 * i + 1], look[16 * i + 2]) < 0.4)) return;
    for (let q = Math.max(0, Math.ceil((pose[o] - e - x0) / cell - 0.5)), q1 = Math.min(w - 1, Math.floor((pose[o] + e - x0) / cell - 0.5)); q <= q1; q++) for (let r = Math.max(0, Math.ceil((pose[o + 2] - g - z0) / cell - 0.5)), r1 = Math.min(h - 1, Math.floor((pose[o + 2] + g - z0) / cell - 0.5)); r <= r1; r++) if (pose[o + 1] + f > high[r * w + q]) high[r * w + q] = pose[o + 1] + f;
  });
  const left = which.filter((i, k) => {
    const o = 8 * i, top = pose[o + 1] + E[3 * k + 1];
    if (model(i)) return !few;
    if (Math.abs(pose[o] - base[o]) + Math.abs(pose[o + 1] - base[o + 1]) + Math.abs(pose[o + 2] - base[o + 2]) < 0.5) return true; // it is still in its place
    const q0 = Math.floor((pose[o] - E[3 * k] - 0.4 - x0) / cell), q1 = Math.floor((pose[o] + E[3 * k] + 0.4 - x0) / cell), r0 = Math.floor((pose[o + 2] - E[3 * k + 2] - 0.4 - z0) / cell), r1 = Math.floor((pose[o + 2] + E[3 * k + 2] + 0.4 - z0) / cell);
    if (q0 < 0 || r0 < 0 || q1 >= w || r1 >= h) return true;
    for (let q = q0; q <= q1; q++) for (let r = r0; r <= r1; r++) { const over = high[r * w + q] - top; if (over < 0.35 || over > 4) return true; }
    return false;
  });
  if (!few) return left;
  const large = (i) => { const s = [look[16 * i], look[16 * i + 1], look[16 * i + 2]].sort((p, q) => q - p); return s[0] * s[1]; };
  return left.sort((p, q) => large(q) - large(p)).slice(0, Math.max(100, Math.ceil(0.2 * n))).sort((p, q) => p - q);
}

export class Aside {
  version = 0; // it is another one whenever something else lies there
  list = []; // the oldest first: { id, item, look, pose, site, paint, pad, down, on, first, n, slot }
  #eye = [1e9, 0, 0];

  more = null; // makes one more shelf, and hands it to open()

  /** shelves: what draws them, see blocks.js. A strong graphics card has several: each has room for about ten houses. */
  constructor(shelves) { this.shelves = shelves; this.hidden = new Map(shelves.map((b) => [b, new Uint8Array(PAD0 + SITES)])); }

  open(b) { this.shelves.push(b); this.hidden.set(b, new Uint8Array(PAD0 + SITES)); }

  #box = new Frustum();
  #m = new Matrix4();
  #ball = new Sphere();
  #seen = new Map(); // shelf -> who on it was in view
  #stale = new Set(); // shelves that were sorted for another spot

  /** What nobody looks at is not drawn: with thirty ruins that is most of it. view: the camera and the way from the frame into the scene, or null for everything. Gives the shelves where it is not the same anymore. */
  #look(view) {
    view?.camera.updateMatrixWorld();
    if (view) this.#box.setFromProjectionMatrix(this.#m.multiplyMatrices(view.camera.projectionMatrix, view.camera.matrixWorldInverse).multiply(view.frame), view.camera.coordinateSystem, view.camera.reversedDepth);
    const keys = new Map(), other = [];
    for (const r of this.list) { r.shown = !view || this.#box.intersectsSphere(this.#ball.set(this.#ball.center.fromArray(r.item.at), r.spread)); keys.set(r.on, `${keys.get(r.on) ?? ''}${r.first}:${r.n}:${r.shown ? 1 : 0},`); }
    for (const [b, key] of keys) if (this.#seen.get(b) !== key) other.push(b);
    for (const r of this.list) if (other.includes(r.on)) this.hidden.get(r.on).fill(r.shown ? 0 : 1, r.first, r.first + r.n);
    this.#seen = keys;
    return other;
  }
  /** The farthest one from there that still has all its pieces keeps only the large ones on top. False if none has. */
  squeeze([x, , z], dyes = null) {
    const far = (r) => Math.hypot(r.item.at[0] - x, r.item.at[2] - z), r = this.list.filter((q) => !q.few && !q.item.trees && !q.item.car && q.n > 200).reduce((p, q) => (!p || far(q) > far(p) ? q : p), null);
    if (!r) return false;
    this.drop(r);
    this.put({ ...r, few: true }, dyes);
    return true;
  }

  /** For their shadows all of them count. */
  whole() { for (const b of this.shelves) b.sorted(null, true); this.#seen.clear(); }

  get size() { return this.list.length; }
  /** Is every shelf full by number, however small they are? Each has a site for so many, and all cars share one. */
  get crowded() { return this.shelves.every((b) => new Set(this.list.filter((r) => r.on === b).map((r) => r.slot)).size >= SITES); }
  /** How many pieces are drawn. */
  get pieces() { return this.list.reduce((n, r) => n + r.n, 0); }

  /** Where so many pieces find a place next to each other, or -1. The first two are left out, as with everything else. */
  #room(n, blocks) {
    let at = 2;
    for (const r of this.list.filter((x) => x.on === blocks).sort((a, b) => a.first - b.first)) { if (r.first - at >= n) break; at = r.first + r.n; }
    return at + n <= PAD0 ? at : -1;
  }

  /** Keeps the picture of one. id: the number the physics has for it, item: see wreck.js, look: sixteen numbers per piece without the number of a site in them, pose: eight each, site: [x, y, z, turn], paint: see hues.js, pad: { look, pose } of the concrete under it,
   *  down: how many of its pieces are not in their place, dyes: what keeps the colors of trees. Gives what it knows of it, or null if there is no room. */
  put({ id, item, look, pose, kin = null, site, paint = -1, pad = null, down = 0, few = false, fall = null, stand = null, least = 0 }, dyes = null) {
    const { list } = this;
    let which = [];
    for (let i = 0; i < look.length / 16; i++) if (fall || look[16 * i + 13] >> 10 >= PIECES || (pose[8 * i + 3] <= 0.75 && pose[8 * i + 1] > -4000)) which.push(i); // the pieces of a model have to stay together
    if (!fall && !item.trees && !item.car && down) which = onTop(look, pose, which, { at: site, turn: site[3] }, few);
    const n = which.length + (pad ? 1 : 0), free = (b) => { const mine = list.filter((r) => r.on === b), taken = new Set(mine.map((r) => r.slot)); return (item.car && mine.find((r) => r.item.car)?.slot) ?? Array.from({ length: SITES }, (_, i) => i).find((i) => !taken.has(i)); }, blocks = this.shelves.find((b) => this.#room(n, b) >= 0 && free(b) !== undefined);
    if (!blocks) return fall ? this.put({ id, item, look, pose, kin, site, paint, pad, down, few }, dyes) : null; // what is only seen while it falls does not have to be
    const first = this.#room(n, blocks), at = free(blocks), L = blocks.look.image.data, B = blocks.newer.image.data, u = blocks.uniforms; // all cars share one site
    which.forEach((i, k) => { L.set(look.subarray(16 * i, 16 * i + 16), 16 * (first + k)); B.set((fall?.from ?? pose).subarray(8 * i, 8 * i + 8), 8 * (first + k)); });
    { const to = new Int32Array(look.length / 16).fill(-1); which.forEach((i, k) => { to[i] = k; }); blocks.join(first, n, kin && moved(kin, to, n)); }
    if (pad) { L.set(pad.look, 16 * (first + n - 1)); B.set(pad.pose, 8 * (first + n - 1)); }
    for (let k = first; k < first + n; k++) L[16 * k + 12] += slot(at);
    if (item.trees) dyes?.give(L, first, n, site);
    blocks.older.image.data.set(B.subarray(8 * first, 8 * (first + n)), 8 * first);
    u.sites.value[at].set(...site);
    u.births.value[at].set(-99, 0);
    u.paints.value[at] = paint;
    u.veiled.value[at] = item.home && !item.bare ? 1 : 0; // of a tall one that was only hit somewhere most of the picture is still there, right in front of it
    blocks.look.needsUpdate = blocks.older.needsUpdate = blocks.newer.needsUpdate = true;
    blocks.newer.clearUpdateRanges(); // all of it
    blocks.full = true;
    blocks.newer.onUpdate = () => { blocks.full = false; };
    let spread = item.size + (item.tall ?? 0);
    for (const i of which) spread = Math.max(spread, Math.hypot(pose[8 * i] - item.at[0], pose[8 * i + 1] - item.at[1], pose[8 * i + 2] - item.at[2]) + 6);
    const r = { id, item, look, pose, kin, site, paint, pad, down: fall ? least : down, few, stand, least, lost: down, fall: fall && { ...fall, to: pose, which, t: 0, late: 0, now: fall.from.slice() }, on: blocks, first, n, slot: at, spread };
    list.push(r);
    blocks.add(first, n, fall ? null : { at: item.at, r: spread });
    this.version++;
    if (this.more && this.shelves.every((b) => list.some((q) => q.on === b))) setTimeout(this.more, 0); // the next one is ready before anybody needs it
    return r;
  }

  /** One of them is not needed here anymore. */
  drop(r) { if (!this.list.includes(r)) return; this.list = this.list.filter((x) => x !== r); r.on.drop(r.first, r.n); this.version++; }

  clear() { this.version++; this.list = []; for (const b of this.shelves) b.clear(); }

  /** Those that reach into a circle around a spot, the closest first. */
  near(x, z, reach) { const far = (r) => Math.hypot(r.item.at[0] - x, r.item.at[2] - z) - r.item.size; return this.list.filter((r) => far(r) < reach).sort((a, b) => far(a) - far(b)); }

  /** What a line hits first: { far, r }, or null if there is nothing before `far`. */
  hit(o, d, far) {
    let best = null;
    for (const r of this.list) {
      const [x, y, z] = r.item.at.map((v, k) => v - o[k]), along = x * d[0] + y * d[1] + z * d[2];
      if (along < -r.spread || along - r.spread > (best?.far ?? far) || x * x + y * y + z * z - along * along > r.spread ** 2) continue; // it goes past all of it
      const at = struck(r.on.newer.image.data, r.on.look.image.data, r.first, r.first + r.n, o, d, best?.far ?? far); if (at < (best?.far ?? far)) best = { far: at, r };
    }
    return best;
  }

  /** Those that come down right now, see crumble.js. */
  get falls() { return this.list.filter((r) => r.fall); }
  /** One picture of it. When everything lies there, what is under the heap is not drawn anymore. */
  #fall(r, dt) {
    const { fall: f, on: b, first, item: { at } } = r, d = Math.hypot(at[0] - this.#eye[0], at[1] - this.#eye[1], at[2] - this.#eye[2]), rest = r.shown === false ? 0.4 : d < 130 ? 0 : Math.min(0.06, d / 9000); // what is far away is not worth a look at every picture, and what is behind one hardly any
    f.late += dt;
    if (!dt || f.late < rest) return;
    const moves = falling(f, f.t += f.late, f.now), B = b.newer.image.data, row = 4 * b.newer.image.width;
    f.late = 0;
    f.which.forEach((i, k) => { const o = 8 * i, q = 8 * (first + k); for (let e = 0; e < 8; e++) B[q + e] = f.now[o + e]; });
    if (!b.full) for (let y = Math.floor(8 * first / row); y <= Math.floor((8 * (first + f.which.length) - 1) / row); y++) b.newer.addUpdateRange(y * row, row);
    b.newer.needsUpdate = true;
    if (moves) return;
    this.drop(r);
    this.put({ ...r, down: r.lost, stand: null, fall: null });
  }

  /** eye: where one looks from, in the frame, clock: in seconds, dot: see goods.js, view: see #look, dt: so many seconds went by for everything that falls. */
  tick(eye, clock, dot, view = null, dt = 0) {
    if (!this.list.length) return;
    for (const r of this.falls) this.#fall(r, dt);
    const near = Math.hypot(eye.x - this.#eye[0], eye.y - this.#eye[1], eye.z - this.#eye[2]) < 1.5, now = new Set(this.#look(view));
    for (const b of this.shelves) { b.uniforms.eyeAt.value.copy(eye); b.uniforms.clock.value = clock; }
    if (!near) { this.#eye = [eye.x, eye.y, eye.z]; for (const r of this.list) this.#stale.add(r.on); }
    const next = this.#stale.values().next().value; // how fine they are drawn from there: one after the other
    if (next) now.add(next);
    for (const b of now) { this.#stale.delete(b); b.eye = this.#eye; b.dot = dot; b.goods.look(b.newer.image.data, b.eye, dot); b.sorted(this.hidden.get(b)); }
  }
}
