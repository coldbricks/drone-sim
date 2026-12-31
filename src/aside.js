// The physics knows one place at a time. Whatever somebody built, broke or felled anywhere else stays in the picture just as it lies there, and goes back into the physics as soon as somebody comes close or throws
// something at it (wreck.js). Here it is only drawn: with the same boxes and surfaces, but numbers of its own that never change.
import { Frustum, Matrix4, Sphere } from 'three';
import { PAD0, SITES, slot } from './blocks.js';
import { SEEN } from './grow.js';
import { moved } from './kin.js';
import { LEAF, PIECES } from './kit.js';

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

export class Aside {
  version = 0; // it is another one whenever something else lies there
  list = []; // the oldest first: { id, item, look, pose, site, paint, pad, down, on, first, n, slot }
  #eye = [1e9, 0, 0];

  /** shelves: what draws them, see blocks.js. A strong graphics card has several: each has room for about ten houses. */
  constructor(shelves) { this.shelves = shelves; this.hidden = new Map(shelves.map((b) => [b, new Uint8Array(PAD0 + SITES)])); }

  #box = new Frustum();
  #m = new Matrix4();
  #ball = new Sphere();
  #seen = '';

  /** What nobody looks at is not drawn: with thirty ruins that is most of it. view: the camera and the way from the frame into the scene, or null for everything. */
  #look(view) {
    view?.camera.updateMatrixWorld();
    if (view) this.#box.setFromProjectionMatrix(this.#m.multiplyMatrices(view.camera.projectionMatrix, view.camera.matrixWorldInverse).multiply(view.frame), view.camera.coordinateSystem, view.camera.reversedDepth);
    let key = `${this.version}:`;
    for (const r of this.list) { r.shown = !view || this.#box.intersectsSphere(this.#ball.set(this.#ball.center.fromArray(r.item.at), r.spread)); key += r.shown ? 1 : 0; }
    if (key === this.#seen) return false;
    this.#seen = key;
    for (const r of this.list) this.hidden.get(r.on).fill(r.shown ? 0 : 1, r.first, r.first + r.n);
    return true;
  }

  /** For their shadows all of them count. */
  whole() { for (const b of this.shelves) b.sorted(); this.#seen = ''; }

  get size() { return this.list.length; }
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
  put({ id, item, look, pose, kin = null, site, paint = -1, pad = null, down = 0 }, dyes = null) {
    const { list } = this, which = [];
    for (let i = 0; i < look.length / 16; i++) if (look[16 * i + 13] >> 10 >= PIECES || (pose[8 * i + 3] <= 0.75 && pose[8 * i + 1] > -4000)) which.push(i); // the pieces of a model have to stay together
    const n = which.length + (pad ? 1 : 0), free = (b) => { const mine = list.filter((r) => r.on === b), taken = new Set(mine.map((r) => r.slot)); return (item.car && mine.find((r) => r.item.car)?.slot) ?? Array.from({ length: SITES }, (_, i) => i).find((i) => !taken.has(i)); }, blocks = this.shelves.find((b) => this.#room(n, b) >= 0 && free(b) !== undefined);
    if (!blocks) return null;
    const first = this.#room(n, blocks), at = free(blocks), L = blocks.look.image.data, B = blocks.newer.image.data, u = blocks.uniforms; // all cars share one site
    which.forEach((i, k) => { L.set(look.subarray(16 * i, 16 * i + 16), 16 * (first + k)); B.set(pose.subarray(8 * i, 8 * i + 8), 8 * (first + k)); });
    { const to = new Int32Array(look.length / 16).fill(-1); which.forEach((i, k) => { to[i] = k; }); blocks.join(first, n, kin && moved(kin, to, n)); }
    if (pad) { L.set(pad.look, 16 * (first + n - 1)); B.set(pad.pose, 8 * (first + n - 1)); }
    for (let k = first; k < first + n; k++) L[16 * k + 12] += slot(at);
    if (item.trees && dyes) { const all = []; for (let k = first; k < first + n; k++) if (L[16 * k + 3] === LEAF && L[16 * k + 15] === SEEN) all.push(k); dyes.take(all.flatMap((k) => [site[0] + L[16 * k + 4], site[2] + L[16 * k + 6]])).forEach((v, j) => { L[16 * all[j] + 15] = v; }); }
    blocks.older.image.data.set(B.subarray(8 * first, 8 * (first + n)), 8 * first);
    u.sites.value[at].set(...site);
    u.births.value[at].set(-99, 0);
    u.paints.value[at] = paint;
    u.veiled.value[at] = 0; // nothing of Google's stands in front of it anymore
    blocks.look.needsUpdate = blocks.older.needsUpdate = blocks.newer.needsUpdate = true;
    let spread = item.size + (item.tall ?? 0);
    for (const i of which) spread = Math.max(spread, Math.hypot(pose[8 * i] - item.at[0], pose[8 * i + 1] - item.at[1], pose[8 * i + 2] - item.at[2]) + 6);
    const r = { id, item, look, pose, kin, site, paint, pad, down, on: blocks, first, n, slot: at, spread };
    list.push(r);
    blocks.add(first, n);
    this.version++;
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

  /** eye: where one looks from, in the frame, clock: in seconds, dot: see goods.js, view: see #look. */
  tick(eye, clock, dot, view = null) {
    if (!this.list.length) return;
    const near = Math.hypot(eye.x - this.#eye[0], eye.y - this.#eye[1], eye.z - this.#eye[2]) < 1.5, other = this.#look(view);
    for (const b of this.shelves) { b.uniforms.eyeAt.value.copy(eye); b.uniforms.clock.value = clock; }
    if (near && !other) return;
    if (!near) this.#eye = [eye.x, eye.y, eye.z];
    for (const b of this.shelves) { b.eye = this.#eye; if (!this.list.some((r) => r.on === b)) continue; b.sorted(this.hidden.get(b)); if (!near) b.goods.look(b.newer.image.data, b.eye, dot); }
  }
}
