// Where Google's picture of a building is not shown anymore. It is a hollow shell; behind it stands a building of our own (real.js), and wherever that
// one breaks the shell has a hole from then on. The holes are kept as a cube of numbers around the place, a meter each: 0 whole, 255 gone.
// Nothing of Google's is changed or kept: the shell is only left out of the picture there, out of its shadows, and out of what a drone bumps into.
import { Data3DTexture, LinearFilter, Matrix4, RedFormat, Vector3 } from 'three';
import { beside, within } from './real.js';

const NX = 256, NY = 192, NZ = 256, _v = new Vector3(), _m = new Matrix4();

/** For the shaders of the shell. Without GAP nothing of it is there. chances: noise, so the rims are ragged. */
export const GAP = /* glsl */`
  #ifdef GAP
  uniform highp sampler3D gap, chances; uniform mat4 gapBox; uniform vec3 gapSize;
  float gapNoise(vec3 p) { vec3 i = floor(p), f = p - i; return textureLod(chances, (i + f * f * (3. - 2. * f) + .5) / 128., 0.).r; }
  bool opened(vec3 p) {
    vec3 q = (gapBox * vec4(p, 1.)).xyz; if (any(lessThan(q, vec3(0.))) || any(greaterThan(q, vec3(1.)))) return false;
    float v = textureLod(gap, q, 0.).r; if (v < .02) return false; vec3 w = q * gapSize; return v + (gapNoise(w * 1.1) * .55 + gapNoise(w * 3.7 + 9.) * .3 + gapNoise(w * 11. + 31.) * .15 - .5) * .85 > .5;
  }
  #else
  bool opened(vec3 p) { return false; }
  #endif`;

export class Gap {
  on = false;
  version = 0; // goes up when there are new holes
  #dirty = null; // which cells the graphics card does not know yet
  #data = new Uint8Array(NX * NY * NZ);
  #inverse = new Matrix4();
  #least = new Vector3(); // which part of it is in use
  #most = new Vector3();
  #low = new Float32Array(NX * NZ).fill(Infinity); // for every column: from what height on it may open
  #own = new Uint8Array(NX * NZ); // 1 inside of an outline
  #firm = new Uint8Array(NX * NZ); // 1 where something of ours stands instead: one sees through, but nothing gets through

  constructor(renderer, chances) {
    this.renderer = renderer;
    const t = this.texture = new Data3DTexture(this.#data, NX, NY, NZ);
    t.format = RedFormat;
    t.minFilter = t.magFilter = LinearFilter;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    this.from = new Vector3(); // its corner, in the frame of the smashing
    this.cell = new Vector3(1, 1, 1);
    this.uniforms = { gap: { value: t }, gapBox: { value: new Matrix4() }, gapSize: { value: new Vector3(NX, NY, NZ) }, chances: { value: chances }, gapFrom: { value: this.from } };
  }

  /** Puts it around a place: x and z the middle, y the lowest spot, tall: how high the buildings are. frame: the matrix of the frame it is counted in. */
  place(x, y, z, tall, frame) {
    this.clear();
    this.cell.set(1, Math.max(1, (tall + 10) / NY), 1);
    this.from.set(x - NX / 2, y - 3, z - NZ / 2);
    this.uniforms.gapSize.value.set(NX * this.cell.x, NY * this.cell.y, NZ * this.cell.z);
    this.moved(frame);
    this.on = true;
  }

  /** The frame lies somewhere else in the scene now. */
  moved(frame) { this.#inverse.copy(frame).invert(); const s = this.uniforms.gapSize.value; this.uniforms.gapBox.value.makeScale(1 / s.x, 1 / s.y, 1 / s.z).multiply(_m.makeTranslation(-this.from.x, -this.from.y, -this.from.z)).multiply(this.#inverse); }

  /** A ball around everything that is open, in the scene, or null. */
  ball(out) {
    if (!this.used) return null;
    const a = this.#least, b = this.#most, c = this.cell;
    out.center.set((a.x + b.x + 1) / 2 * c.x, (a.y + b.y + 1) / 2 * c.y, (a.z + b.z + 1) / 2 * c.z).add(this.from).applyMatrix4(_m.copy(this.#inverse).invert());
    out.radius = Math.hypot((b.x - a.x + 2) * c.x, (b.y - a.y + 2) * c.y, (b.z - a.z + 2) * c.z) / 2 + 1;
    return out;
  }

  /** Does it reach there? */
  holds(x, z, room = 0) { return this.on && Math.abs(x - this.from.x - NX / 2) < NX / 2 - room && Math.abs(z - this.from.z - NZ / 2) < NZ / 2 - room; }

  /** Everything is whole again, and nothing is known of the place anymore. */
  clear() {
    this.close();
    this.on = false;
    this.#low.fill(Infinity);
    this.#own.fill(0);
    this.#firm.fill(0);
  }

  /** Everything is whole again, but what may open there is still known. */
  close() {
    if (this.used) {
      const a = this.#least, b = this.#most;
      for (let k = a.z; k <= b.z; k++) for (let j = a.y; j <= b.y; j++) { const o = NX * (j + NY * k); this.#data.fill(0, o + a.x, o + b.x + 1); }
      this.#touch(a.x, a.y, a.z, b.x, b.y, b.z);
      this.flush();
    }
    this.used = false;
    this.#least.set(NX, NY, NZ);
    this.#most.set(-1, -1, -1);
    this.version++;
  }

  /** All the holes there are, to be put back with fill(). */
  copy() { return this.used ? { data: this.#data.slice(), least: this.#least.toArray(), most: this.#most.toArray() } : null; }
  fill(copy) { this.close(); if (!copy) return false; this.#data.set(copy.data); this.#used(...copy.least, ...copy.most); return this.flush(); }

  #touch(x0, y0, z0, x1, y1, z1) { const d = this.#dirty ??= [NX, NY, NZ, -1, -1, -1]; d[0] = Math.min(d[0], x0); d[1] = Math.min(d[1], y0); d[2] = Math.min(d[2], z0); d[3] = Math.max(d[3], x1); d[4] = Math.max(d[4], y1); d[5] = Math.max(d[5], z1); }

  /** What must stay: inside an outline everything above y may go, and up to `rim` meters around it what is higher than ground(x, z, how far from the wall) says. */
  keep(out, y, rim, ground) {
    this.#cells(out, rim, (i, k, x, z, far) => { const o = i + NX * k; if (!far) { this.#low[o] = y; this.#own[o] = 1; } else if (!this.#own[o]) this.#low[o] = Math.min(this.#low[o], ground(x, z, far)); });
  }

  #cells(out, rim, f) {
    const { from, cell } = this, X = out.map((p) => p[0]), Z = out.map((p) => p[1]), at = (v, k, n) => Math.max(0, Math.min(n - 1, Math.floor((v - from.getComponent(k)) / cell.getComponent(k))));
    for (let k = at(Math.min(...Z) - rim, 2, NZ); k <= at(Math.max(...Z) + rim, 2, NZ); k++) for (let i = at(Math.min(...X) - rim, 0, NX); i <= at(Math.max(...X) + rim, 0, NX); i++) {
      const x = from.x + (i + 0.5) * cell.x, z = from.z + (k + 0.5) * cell.z, far = within(out, x, z) ? 0 : beside(out, x, z);
      if (far < rim) f(i, k, x, z, far);
    }
  }

  #used(i0, j0, k0, i1, j1, k1) {
    this.used = true;
    this.#least.set(Math.min(this.#least.x, i0), Math.min(this.#least.y, j0), Math.min(this.#least.z, k0));
    this.#most.set(Math.max(this.#most.x, i1), Math.max(this.#most.y, j1), Math.max(this.#most.z, k1));
    this.#touch(i0, j0, k0, i1, j1, k1);
  }

  /** Opens a box: [x, y, z] its middle in the frame, half its size, turned around the upright axis (c, s: cosine and sine). most: how far it opens, up to 255. */
  open(x, y, z, hx, hy, hz, c, s, most = 255) {
    const { cell, from } = this, ex = Math.abs(hx * c) + Math.abs(hz * s), ez = Math.abs(hx * s) + Math.abs(hz * c);
    const i0 = Math.max(0, Math.round((x - ex - from.x) / cell.x - 0.5)), i1 = Math.min(NX - 1, Math.round((x + ex - from.x) / cell.x - 0.5)), j0 = Math.max(0, Math.round((y - hy - from.y) / cell.y - 0.5)), j1 = Math.min(NY - 1, Math.round((y + hy - from.y) / cell.y - 0.5)), k0 = Math.max(0, Math.round((z - ez - from.z) / cell.z - 0.5)), k1 = Math.min(NZ - 1, Math.round((z + ez - from.z) / cell.z - 0.5));
    let any = false;
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const u = from.x + (i + 0.5) * cell.x - x, v = from.z + (k + 0.5) * cell.z - z, a = Math.abs(u * c - v * s) - hx, b = Math.abs(u * s + v * c) - hz, near = 1 - Math.max(0, a, b) / 0.9; // softer toward the rim
      if (near <= 0) continue;
      const value = Math.round(most * Math.min(1, near));
      for (let j = Math.max(j0, Math.ceil((this.#low[i + NX * k] - from.y) / cell.y - 0.5)); j <= j1; j++) { const o = i + NX * (j + NY * k); if (this.#data[o] < value) { this.#data[o] = value; any = true; } }
    }
    if (any) this.#used(i0, j0, k0, i1, j1, k1);
  }

  /** The columns of cells inside an outline and up to `rim` meters around it, for column(). stays(x, z): spots where nothing may go; ground(x, z): how high the ground is there; only(x, z): the part of it that counts. stands(x, z, how far from the wall): from what height
   *  on something small goes that stands there, a bush or a car, or null: what begins close to the wall goes all the way, or a slice of it would be left. */
  columns(out, rim, y, stays, ground, only = () => true, stands = null) {
    const list = [], cells = new Map(), whole = new Map();
    this.#cells(out, stands ? rim + 3 : rim, (i, k, x, z, far) => { if (!(far > 0.8 && stays(x, z)) && only(x, z)) cells.set(i + NX * k, { i, k, x, z, far }); });
    if (stands) {
      const line = [...cells].filter(([, c]) => c.far > 1 && c.far < 2.4).map(([o]) => o);
      while (line.length) { const o = line.pop(), c = cells.get(o); if (!c || whole.has(o) || c.far <= 1) continue; const low = stands(c.x, c.z, c.far); if (low === null) continue; whole.set(o, low); line.push(o - 1, o + 1, o - NX, o + NX); }
    }
    for (const [o, { i, k, x, z, far }] of cells) if (whole.has(o)) list.push(i, k, 255, whole.get(o)); else if (far < rim) list.push(i, k, Math.round(255 * Math.min(1, (rim - far) / 0.35)), this.#own[o] ? this.#low[o] : far ? ground(x, z, far) : y);
    return list;
  }

  /** The cells around round things. list: [{ x, z, r }]. Gives [{ i, k, x, z, far, in }], far: how far outside of the closest one its middle lies, less than rim; in: how far from the middle of one, as a part of its radius. */
  rounds(list, rim) {
    const { from, cell } = this, best = new Map(), at = (v, k, n) => Math.max(0, Math.min(n - 1, Math.floor((v - from.getComponent(k)) / cell.getComponent(k)))), out = [];
    for (const { x, z, r } of list) for (let k = at(z - r - rim, 2, NZ); k <= at(z + r + rim, 2, NZ); k++) for (let i = at(x - r - rim, 0, NX); i <= at(x + r + rim, 0, NX); i++) {
      const d = Math.hypot(from.x + (i + 0.5) * cell.x - x, from.z + (k + 0.5) * cell.z - z), far = Math.max(0, d - r), o = i + NX * k, had = best.get(o);
      if (far < rim) best.set(o, had ? [Math.min(far, had[0]), Math.min(d / r, had[1])] : [far, d / r]);
    }
    for (const [o, [far, inner]] of best) { const i = o % NX, k = (o - i) / NX; out.push({ i, k, x: from.x + (i + 0.5) * cell.x, z: from.z + (k + 0.5) * cell.z, far, in: inner }); }
    return out;
  }

  /** The same columns, the ones closest to a spot first, and how far away each of them is. */
  spread(list, x, z) {
    const { from, cell } = this, order = [];
    for (let q = 0; q < list.length; q += 4) order.push([Math.hypot(from.x + (list[q] + 0.5) * cell.x - x, from.z + (list[q + 1] + 0.5) * cell.z - z), q]);
    order.sort((a, b) => a[0] - b[0]);
    return { list: order.flatMap(([, q]) => list.slice(q, q + 4)), far: order.map(([d]) => d) };
  }

  /** Where the kth column is. */
  spot(list, k) { return [this.from.x + (list[4 * k] + 0.5) * this.cell.x, this.from.z + (list[4 * k + 1] + 0.5) * this.cell.z]; }

  /** Opens such columns from height y0 to y1. most: how far, up to 255. */
  column(list, y0, y1, most = 255) {
    const { from, cell } = this, j0 = Math.max(0, Math.round((y0 - from.y) / cell.y)), j1 = Math.min(NY - 1, Math.round((y1 - from.y) / cell.y));
    if (j1 < j0 || !list.length) return;
    let i0 = NX, i1 = -1, k0 = NZ, k1 = -1;
    for (let q = 0; q < list.length; q += 4) { const i = list[q], k = list[q + 1], v = Math.min(most, list[q + 2]); i0 = Math.min(i0, i); i1 = Math.max(i1, i); k0 = Math.min(k0, k); k1 = Math.max(k1, k); for (let j = Math.max(j0, Math.ceil((list[q + 3] - from.y) / cell.y - 0.5)); j <= j1; j++) { const o = i + NX * (j + NY * k); if (this.#data[o] < v) this.#data[o] = v; } }
    this.#used(i0, j0, k0, i1, j1, k1);
  }

  /** Hands what is new to the graphics card. */
  flush() {
    const d = this.#dirty, { renderer, texture } = this;
    if (!d) return false;
    this.#dirty = null;
    if (d[3] < d[0]) return false;
    const gl = renderer.getContext();
    if (!renderer.properties.get(texture).__webglTexture) renderer.initTexture(texture);
    renderer.state.activeTexture(gl.TEXTURE0);
    renderer.state.bindTexture(gl.TEXTURE_3D, renderer.properties.get(texture).__webglTexture);
    for (const [k, v] of [['UNPACK_FLIP_Y_WEBGL', false], ['UNPACK_PREMULTIPLY_ALPHA_WEBGL', false], ['UNPACK_ALIGNMENT', 1], ['UNPACK_ROW_LENGTH', NX], ['UNPACK_IMAGE_HEIGHT', NY], ['UNPACK_SKIP_PIXELS', d[0]], ['UNPACK_SKIP_ROWS', d[1]], ['UNPACK_SKIP_IMAGES', d[2]]]) renderer.state.pixelStorei(gl[k], v);
    gl.texSubImage3D(gl.TEXTURE_3D, 0, d[0], d[1], d[2], d[3] - d[0] + 1, d[4] - d[1] + 1, d[5] - d[2] + 1, gl.RED, gl.UNSIGNED_BYTE, this.#data);
    for (const k of ['UNPACK_ROW_LENGTH', 'UNPACK_IMAGE_HEIGHT', 'UNPACK_SKIP_PIXELS', 'UNPACK_SKIP_ROWS', 'UNPACK_SKIP_IMAGES']) renderer.state.pixelStorei(gl[k], 0);
    this.version++;
    return true;
  }

  /** Columns in which something of ours stands that looks like what is gone, and columns that really are empty. */
  firm(full, empty) { this.#firm.fill(0); for (const [lists, v] of [[full, 1], [empty, 0]]) for (const l of lists) for (let q = 0; q < l.length; q += 4) this.#firm[l[q] + NX * l[q + 1]] = v; this.version++; }

  /** Is the shell gone at a spot of the scene? For what bumps into things. */
  at(p) {
    if (!this.used) return false;
    const q = _v.copy(p).applyMatrix4(this.#inverse).sub(this.from), i = Math.floor(q.x / this.cell.x), j = Math.floor(q.y / this.cell.y), k = Math.floor(q.z / this.cell.z);
    return i >= 0 && j >= 0 && k >= 0 && i < NX && j < NY && k < NZ && this.#data[i + NX * (j + NY * k)] > 127 && !this.#firm[i + NX * k];
  }
}
