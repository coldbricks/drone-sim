// Where Google's picture of a building is not shown anymore. It is a hollow shell; behind it stands a building of our own (real.js), and wherever that
// one breaks the shell has a hole from then on. The holes are kept as cells a meter wide, 0 whole, 255 gone, on pages of 32 x 32 columns. A page is only there where something is open,
// so it does not matter how far such places are apart: what is broken stays broken, all over town.
// Nothing of Google's is changed or kept: the shell is only left out of the picture there, out of its shadows, and out of what a drone bumps into.
import { Data3DTexture, LinearFilter, Matrix4, RedFormat, Vector3 } from 'three';
import { cover } from './real.js';

/** How far from the middle of the frame something may break, in meters: the Earth curves away from it, and the numbers of the graphics card get coarse. */
export const REACH = 16000;
const NY = 192, P = 32, Q = P + 2, LOW = -8000; // cells above each other; columns of a page to each side, and with those of its neighbors that it knows as well, because one looks between two cells; the lowest height there is
const ALL = [0, NY - 1, 0, Q - 1, 0, Q - 1], tell = (p, j0, j1, u, v) => { const d = p.d ??= [NY, -1, Q, -1, Q, -1]; if (j0 < d[0]) d[0] = j0; if (j1 > d[1]) d[1] = j1; if (u < d[2]) d[2] = u; if (u > d[3]) d[3] = u; if (v < d[4]) d[4] = v; if (v > d[5]) d[5] = v; };
const _v = new Vector3(), number = (a, b) => (a + 4096) * 8192 + b + 4096;

/** For the shaders: how far it is open at a spot of the frame, 0 to 1. Above the cells, from layer 192 on, lies a list of 256 x 256 pages, five miles wide, which begins anew after that: where each of them is, which one it is, from what height on, and how high its cells are. */
export const GAP_AT = /* glsl */`
  uniform highp sampler3D gap;
  float gapAt(vec3 p) {
    ivec2 page = ivec2(floor(p.xz / 32.)), t = page & 255; float a = texelFetch(gap, ivec3(t.x, 192, t.y), 0).r; if (a == 0.) return 0.;
    ivec2 far = (page >> 8) & 15; if (int(255. * texelFetch(gap, ivec3(t.x, 197, t.y), 0).r + .5) != far.x + 16 * far.y) return 0.;
    ivec4 b = ivec4(255. * vec4(texelFetch(gap, ivec3(t.x, 193, t.y), 0).r, texelFetch(gap, ivec3(t.x, 194, t.y), 0).r, texelFetch(gap, ivec3(t.x, 195, t.y), 0).r, texelFetch(gap, ivec3(t.x, 196, t.y), 0).r) + .5);
    float y = (p.y - (float(b.y + 256 * b.z) * .25 - 8000.)) / (1. + float(b.w) / 16.); if (y < 0. || y > 192.) return 0.;
    ivec3 size = textureSize(gap, 0); int s = int(255. * a + .5) - 1 + 255 * b.x, wide = size.x / 34; vec2 at = vec2(s % wide, s / wide) * 34. + 1. + p.xz - vec2(page) * 32.;
    return textureLod(gap, vec3(at.x, clamp(y, .5, 191.5), at.y) / vec3(size), 0.).r;
  }`;

/** For the shaders of the shell. Without GAP nothing of it is there. chances: noise, so the rims are ragged. */
export const GAP = /* glsl */`
  #ifdef GAP
  ${GAP_AT}
  uniform highp sampler3D chances; uniform mat4 gapBox;
  float gapNoise(vec3 p) { vec3 i = floor(p), f = p - i; return textureLod(chances, (i + f * f * (3. - 2. * f) + .5) / 128., 0.).r; }
  bool opened(vec3 p) {
    vec3 w = (gapBox * vec4(p, 1.)).xyz; float v = gapAt(w); if (v < .02) return false;
    return v + (gapNoise(w * 1.1) * .55 + gapNoise(w * 3.7 + 9.) * .3 + gapNoise(w * 11. + 31.) * .15 - .5) * .85 > .5;
  }
  #else
  bool opened(vec3 p) { return false; }
  #endif`;

export class Gap {
  on = false;
  version = 0; // goes up when there are new holes
  #pages = new Map(); // number -> { a, b: which one, slot: where it lies on the card or -1, data, y0, step: from what height on and how high its cells are, j0, j1: what is open of it, d: what the card does not know yet, [layers from, to, columns from, to, rows from, to], low: from what height on each column may open, own: 1 inside of an outline, firm: 1 where something of ours stands instead: one sees through, but nothing gets through }
  #free; // places on the card nobody has
  #gone = []; // pages the card still believes in
  #open = 0; // so many of them have holes
  #list = new Map(); // place in the list -> the page that has it
  #inverse = new Matrix4();
  #frame = new Matrix4();
  #around = { version: -1, boxes: [], out: [] }; // see balls()

  /** wide: so many pages find room to each side of the memory, at least 8. */
  constructor(renderer, chances, wide = 10) {
    this.renderer = renderer;
    this.wide = wide;
    this.#free = Array.from({ length: wide * wide }, (_, i) => wide * wide - 1 - i);
    const t = this.texture = new Data3DTexture(null, wide * Q, NY + 6, wide * Q);
    t.format = RedFormat;
    t.minFilter = t.magFilter = LinearFilter;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    t.source.dataReady = false; // it begins with nothing but zeros by itself, so nobody has to send them
    this.uniforms = { gap: { value: t }, gapBox: { value: this.#inverse }, chances: { value: chances } };
    if (renderer.initTexture) this.#send(() => {}); // that takes a moment, and nobody should have to wait for it when the first wall falls
  }

  /** From now on there may be holes. frame: the matrix of the frame they are counted in. */
  start(frame) { if (!this.on) this.clear(); this.moved(frame); this.on = true; }
  /** The frame lies somewhere else in the scene now. */
  moved(frame) { this.#frame.copy(frame); this.#inverse.copy(frame).invert(); }
  /** Balls around all that is open, one for every 128 meters, in the scene: x, y, z and the radius of each. Only what one of them touches has to look at every dot of it. */
  balls() {
    const { boxes, out } = this.#around;
    if (this.#around.version !== this.version) {
      const some = new Map();
      for (const { a, b, y0, step, j0, j1 } of this.#list.values()) {
        if (j1 < j0) continue;
        const k = number(a >> 2, b >> 2), s = some.get(k) ?? [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], lo = [a * P - 1, y0 + j0 * step - 1, b * P - 1], hi = [a * P + P + 1, y0 + (j1 + 1) * step + 1, b * P + P + 1];
        for (let i = 0; i < 3; i++) { s[i] = Math.min(s[i], lo[i]); s[i + 3] = Math.max(s[i + 3], hi[i]); }
        some.set(k, s);
      }
      this.#around.version = this.version;
      boxes.splice(0, boxes.length, ...some.values());
    }
    out.length = 0;
    for (const [a, b, c, d, e, f] of boxes) { _v.set((a + d) / 2, (b + e) / 2, (c + f) / 2).applyMatrix4(this.#frame); out.push(_v.x, _v.y, _v.z, Math.hypot(d - a, e - b, f - c) / 2 + 1); }
    return out;
  }
  /** Is anything open? */
  get used() { return this.#open > 0; }
  /** How many more pages there is room for. */
  get room() { return this.#free.length; }
  /** Does it reach there? */
  holds(x, z, room = 0) { return this.on && Math.max(Math.abs(x), Math.abs(z)) < REACH - room; }

  /** Everything is whole again, and nothing is known of the place anymore. */
  clear() { this.close(); this.on = false; this.#pages.clear(); }
  /** Everything is whole again, but what may open there is still known. */
  close() {
    for (const p of [...this.#list.values()]) this.#drop(p);
    this.flush();
    this.version++;
  }

  #page(a, b) {
    const n = number(a, b);
    let p = this.#pages.get(n);
    if (!p) this.#pages.set(n, p = { a, b, slot: -1, data: null, y0: 0, step: 1, j0: NY, j1: -1, d: null, low: new Float32Array(P * P).fill(Infinity), own: new Uint8Array(P * P), firm: null });
    return p;
  }
  #drop(p) { this.#free.push(p.slot); this.#list.delete(number(p.a & 255, p.b & 255)); this.#gone.push([p.a, p.b]); this.#open--; Object.assign(p, { slot: -1, data: null, j0: NY, j1: -1, d: null }); }

  /** Makes sure a page reaches from one height to another. Its cells are a meter high, or as high as they have to be for the tallest tower on it. False if there is no room for it anymore. */
  #fit(p, lo, hi) {
    if (p.data && lo >= p.y0 && hi <= p.y0 + NY * p.step) return true;
    if (!p.data) { if (!this.#free.length || this.#list.has(number(p.a & 255, p.b & 255))) return false; for (const v of p.low) if (v < lo) lo = v; } // it begins where it may ever open, or it would grow downward a bit with every stone
    const had = p.j1 >= p.j0, low = had ? Math.min(lo, p.y0 + p.j0 * p.step) : lo, high = had ? Math.max(hi, p.y0 + (p.j1 + 1) * p.step) : hi, y0 = LOW + Math.floor((low - 2 - LOW) * 4) / 4, step = 1 + Math.min(255, Math.max(0, Math.ceil(((high + 1 - y0) / NY - 1) * 16))) / 16, old = { ...p };
    Object.assign(p, { data: new Uint8Array(Q * NY * Q), y0, step, j0: NY, j1: -1, d: [...ALL] });
    if (old.data) { if (had) for (let v = 0; v < Q; v++) for (let u = 0; u < Q; u++) this.#over(old, u, v, p, u, v); return true; }
    this.#has(p);
    for (let v = -1; v <= P; v++) for (let u = -1; u <= P; u++) { // what its neighbors have at the rim
      if (u >= 0 && u < P && v >= 0 && v < P) { u = P - 1; continue; }
      const n = this.#pages.get(number(p.a + (u >> 5), p.b + (v >> 5)));
      if (n?.data) this.#over(n, (u & 31) + 1, (v & 31) + 1, p, u + 1, v + 1);
    }
    return true;
  }
  #has(p) { p.slot = this.#free.pop(); this.#list.set(number(p.a & 255, p.b & 255), p); this.#open++; }
  /** Takes over one column, whatever heights the two count in. */
  #over(from, u, v, to, x, z) {
    const a = from.data, b = to.data, o = u + Q * NY * v, q = x + Q * NY * z, lo = Math.max(0, Math.floor((from.y0 + from.j0 * from.step - to.y0) / to.step)), hi = Math.min(NY - 1, Math.ceil((from.y0 + (from.j1 + 1) * from.step - to.y0) / to.step));
    for (let j = lo; j <= hi; j++) { const k = Math.floor((to.y0 + (j + 0.5) * to.step - from.y0) / from.step), w = k < 0 || k >= NY ? 0 : a[o + Q * k]; if (w) { b[q + Q * j] = w; if (j < to.j0) to.j0 = j; if (j > to.j1) to.j1 = j; } }
  }
  /** Opens one column of one page, from one height to another. u, v: which one, counted with the rim. mid: the heights are those of the edges of a box, and a cell counts when its middle lies inside. */
  #raise(p, u, v, y0, y1, low, value, mid) {
    const s = p.step, off = mid ? 0.5 : 0, j0 = Math.max(0, Math.round((y0 - p.y0) / s - off), Math.ceil((low - p.y0) / s - 0.5)), j1 = Math.min(NY - 1, Math.round((y1 - p.y0) / s - off)), d = p.data;
    let any = false;
    for (let j = j0, o = u + Q * (j0 + NY * v); j <= j1; j++, o += Q) if (d[o] < value) { d[o] = value; any = true; }
    if (any) { p.j0 = Math.min(p.j0, j0); p.j1 = Math.max(p.j1, j1); tell(p, j0, j1, u, v); }
  }
  /** The same for a column of the map, and for the pages next to it that look at it, too. */
  #opens(i, k, y0, y1, low, value, mid = false) {
    if (!(value > 0) || !(low <= y1)) return;
    const a = i >> 5, b = k >> 5, u = i & 31, v = k & 31;
    if (!this.#fit(this.#page(a, b), Math.max(y0, low), y1)) return;
    for (let q = v === 0 ? -1 : 0; q <= (v === 31 ? 1 : 0); q++) for (let r = u === 0 ? -1 : 0; r <= (u === 31 ? 1 : 0); r++) { const p = this.#pages.get(number(a + r, b + q)); if (p?.data) this.#raise(p, u - 32 * r + 1, v - 32 * q + 1, y0, y1, low, value, mid); }
  }

  /** All the holes there are, to be put back with fill(). */
  copy() {
    if (!this.used) return null;
    return [...this.#list.values()].filter((p) => p.j1 >= p.j0).map(({ a, b, y0, step, j0, j1, data }) => { const some = new Uint8Array(Q * Q * (j1 - j0 + 1)); for (let v = 0, o = 0; v < Q; v++) for (let j = j0; j <= j1; j++, o += Q) { const q = Q * (j + NY * v); some.set(data.subarray(q, q + Q), o); } return { a, b, y0, step, j0, j1, data: some }; });
  }
  fill(copy) {
    this.close();
    if (!copy) return false;
    for (const { a, b, y0, step, j0, j1, data } of copy) {
      if (!this.#free.length) break;
      const p = Object.assign(this.#page(a, b), { data: new Uint8Array(Q * NY * Q), y0, step, j0, j1, d: [...ALL] });
      this.#has(p);
      for (let v = 0, o = 0; v < Q; v++) for (let j = j0; j <= j1; j++, o += Q) p.data.set(data.subarray(o, o + Q), Q * (j + NY * v));
    }
    return this.flush();
  }

  /** What must stay: inside an outline everything above y may go (a height, or a function of x and z), and up to `rim` meters around it what is higher than ground(x, z, how far from the wall) says. */
  keep(out, y, rim, ground) {
    this.#cells(out, rim, (i, k, x, z, far) => { const p = this.#page(i >> 5, k >> 5), o = (i & 31) + P * (k & 31); if (!far) { p.low[o] = typeof y === 'function' ? y(x, z) : y; p.own[o] = 1; } else if (!p.own[o]) p.low[o] = Math.min(p.low[o], ground(x, z, far)); });
  }

  /** f(i, k, x, z, far) for every column inside an outline and up to rim meters around it. */
  #cells(out, rim, f) {
    const X = out.map((p) => p[0]), Z = out.map((p) => p[1]);
    cover(out, rim, [0.5, 0.5, 1, 1], [Math.floor(Math.min(...X) - rim), Math.floor(Math.min(...Z) - rim), Math.floor(Math.max(...X) + rim), Math.floor(Math.max(...Z) + rim)], f);
  }

  /** Opens a box: [x, y, z] its middle in the frame, half its size, turned around the upright axis (c, s: cosine and sine). most: how far it opens, up to 255. */
  open(x, y, z, hx, hy, hz, c, s, most = 255) {
    const ex = Math.abs(hx * c) + Math.abs(hz * s), ez = Math.abs(hx * s) + Math.abs(hz * c);
    for (let k = Math.round(z - ez - 0.5); k <= Math.round(z + ez - 0.5); k++) for (let i = Math.round(x - ex - 0.5); i <= Math.round(x + ex - 0.5); i++) {
      const u = i + 0.5 - x, v = k + 0.5 - z, a = Math.abs(u * c - v * s) - hx, b = Math.abs(u * s + v * c) - hz, near = 1 - Math.max(0, a, b) / 0.9, p = near > 0 && this.#pages.get(number(i >> 5, k >> 5)); // softer toward the rim
      if (p) this.#opens(i, k, y - hy, y + hy, p.low[(i & 31) + P * (k & 31)], Math.round(most * Math.min(1, near)), true);
    }
  }

  /** The columns of cells inside an outline and up to `rim` meters around it, for column(). stays(x, z): spots where nothing may go; ground(x, z): how high the ground is there; only(x, z): the part of it that counts. stands(x, z, how far from the wall): from what height
   *  on something small goes that stands there, a bush or a car, or null: what begins close to the wall goes all the way, or a slice of it would be left. */
  columns(out, rim, y, stays, ground, only = () => true, stands = null) {
    const list = [], cells = new Map(), whole = new Map(), W = 65536, at = (i, k) => (i + 32768) * W + k + 32768;
    this.#cells(out, stands ? rim + 3 : rim, (i, k, x, z, far) => { if (!(far > 0.8 && stays(x, z)) && only(x, z)) cells.set(at(i, k), { i, k, x, z, far }); });
    if (stands) {
      const line = [...cells].filter(([, c]) => c.far > 1 && c.far < 2.4).map(([o]) => o);
      while (line.length) { const o = line.pop(), c = cells.get(o); if (!c || whole.has(o) || c.far <= 1) continue; const low = stands(c.x, c.z, c.far); if (low === null) continue; whole.set(o, low); line.push(o - W, o + W, o - 1, o + 1); }
    }
    for (const [o, { i, k, x, z, far }] of cells) {
      if (whole.has(o)) { list.push(i, k, 255, whole.get(o)); continue; }
      if (far >= rim) continue;
      const p = this.#pages.get(number(i >> 5, k >> 5)), q = (i & 31) + P * (k & 31);
      list.push(i, k, Math.round(255 * Math.min(1, (rim - far) / 0.35)), p?.own[q] ? p.low[q] : far ? ground(x, z, far) : y);
    }
    return list;
  }

  /** The cells around round things. list: [{ x, z, r }]. Gives [{ i, k, x, z, far, in }], far: how far outside of the closest one its middle lies, less than rim; in: how far from the middle of one, as a part of its radius. */
  rounds(list, rim) {
    const best = new Map();
    for (const { x, z, r } of list) for (let k = Math.floor(z - r - rim); k <= Math.floor(z + r + rim); k++) for (let i = Math.floor(x - r - rim); i <= Math.floor(x + r + rim); i++) {
      const d = Math.hypot(i + 0.5 - x, k + 0.5 - z), far = Math.max(0, d - r), o = (i + 32768) * 65536 + k + 32768, had = best.get(o);
      if (far >= rim) continue;
      if (had) { had.far = Math.min(far, had.far); had.in = Math.min(d / r, had.in); } else best.set(o, { i, k, x: i + 0.5, z: k + 0.5, far, in: d / r });
    }
    return [...best.values()];
  }

  /** The same columns, the ones closest to a spot first, and how far away each of them is. */
  spread(list, x, z) {
    const order = [];
    for (let q = 0; q < list.length; q += 4) order.push([Math.hypot(list[q] + 0.5 - x, list[q + 1] + 0.5 - z), q]);
    order.sort((a, b) => a[0] - b[0]);
    return { list: order.flatMap(([, q]) => list.slice(q, q + 4)), far: order.map(([d]) => d) };
  }

  /** Where the kth column is. */
  spot(list, k) { return [list[4 * k] + 0.5, list[4 * k + 1] + 0.5]; }

  /** Opens such columns from height y0 to y1. most: how far, up to 255. */
  column(list, y0, y1, most = 255) { if (y1 >= y0) for (let q = 0; q < list.length; q += 4) this.#opens(list[q], list[q + 1], y0, y1, list[q + 3], Math.min(most, list[q + 2])); }

  /** Closes such columns again, all the way up. */
  shut(list) {
    const some = new Set();
    for (let q = 0; q < list.length; q += 4) {
      const i = list[q], k = list[q + 1], a = i >> 5, b = k >> 5, u = i & 31, v = k & 31;
      for (let n = v === 0 ? -1 : 0; n <= (v === 31 ? 1 : 0); n++) for (let r = u === 0 ? -1 : 0; r <= (u === 31 ? 1 : 0); r++) {
        const p = this.#pages.get(number(a + r, b + n));
        if (!p?.data) continue;
        const x = u - 32 * r + 1, z = v - 32 * n + 1;
        for (let j = p.j0, o = x + Q * (j + NY * z); j <= p.j1; j++, o += Q) p.data[o] = 0;
        if (p.j1 >= p.j0) tell(p, p.j0, p.j1, x, z);
        some.add(p);
      }
    }
    for (const p of some) if (Gap.#empty(p)) this.#drop(p);
  }
  /** Is nothing of its own open anymore? What it knows of its neighbors does not count. */
  static #empty({ data, j0, j1 }) { for (let v = 1; v <= P; v++) for (let j = j0; j <= j1; j++) for (let o = 1 + Q * (j + NY * v), end = o + P; o < end; o++) if (data[o]) return false; return true; }

  /** Hands what is new to the graphics card. */
  flush() {
    const all = [...this.#list.values()].filter((p) => p.d), gone = this.#gone.filter(([a, b]) => !this.#list.has(number(a & 255, b & 255)));
    this.#gone = [];
    if (!all.length && !gone.length) return false;
    this.#send((gl, put) => {
      for (const p of all) {
        const [j0, j1, u0, u1, v0, v1] = p.d;
        put(p.slot % this.wide * Q + u0, j0, Math.floor(p.slot / this.wide) * Q + v0, u1 - u0 + 1, j1 - j0 + 1, v1 - v0 + 1, p.data, [Q, NY, u0, j0, v0]);
        const y = Math.round((p.y0 - LOW) * 4);
        put(p.a & 255, NY, p.b & 255, 1, 6, 1, Uint8Array.of(p.slot % 255 + 1, Math.floor(p.slot / 255), y & 255, y >> 8, Math.round((p.step - 1) * 16), (p.a >> 8 & 15) + 16 * (p.b >> 8 & 15)));
        p.d = null;
      }
      for (const [a, b] of gone) put(a & 255, NY, b & 255, 1, 6, 1, new Uint8Array(6));
    });
    this.version++;
    return true;
  }
  #send(work) {
    const { renderer, texture } = this, gl = renderer.getContext();
    if (!renderer.properties.get(texture).__webglTexture) renderer.initTexture(texture);
    renderer.state.activeTexture(gl.TEXTURE0);
    renderer.state.bindTexture(gl.TEXTURE_3D, renderer.properties.get(texture).__webglTexture);
    const how = (list) => list.forEach((v, i) => renderer.state.pixelStorei(gl[`UNPACK_${['ROW_LENGTH', 'IMAGE_HEIGHT', 'SKIP_PIXELS', 'SKIP_ROWS', 'SKIP_IMAGES'][i]}`], v));
    for (const [k, v] of [['FLIP_Y_WEBGL', false], ['PREMULTIPLY_ALPHA_WEBGL', false], ['ALIGNMENT', 1]]) renderer.state.pixelStorei(gl[`UNPACK_${k}`], v);
    how([0, 0, 0, 0, 0]);
    const put = (x, y, z, wide, high, deep, data, piece) => { if (piece) how(piece); gl.texSubImage3D(gl.TEXTURE_3D, 0, x, y, z, wide, high, deep, gl.RED, gl.UNSIGNED_BYTE, data); if (piece) how([0, 0, 0, 0, 0]); };
    put(0, NY - 1, 0, 1, 1, 1, new Uint8Array(1));
    work(gl, put);
  }

  /** Columns in which something of ours stands that looks like what is gone, and columns that really are empty. */
  firm(full, empty) {
    for (const p of this.#pages.values()) p.firm = null;
    for (const [lists, v] of [[full, 1], [empty, 0]]) for (const l of lists) for (let q = 0; q < l.length; q += 4) { const p = this.#pages.get(number(l[q] >> 5, l[q + 1] >> 5)); if (p && (v || p.firm)) (p.firm ??= new Uint8Array(P * P))[(l[q] & 31) + P * (l[q + 1] & 31)] = v; }
    this.version++;
  }

  /** The page a spot of the frame is on. */
  page(x, z) { return this.#pages.get(number(Math.floor(x) >> 5, Math.floor(z) >> 5)); }
  /** How far the shell is open at a spot of the frame, 0 to 255. */
  value(x, y, z) { const p = this.page(x, z), j = p?.data ? Math.floor((y - p.y0) / p.step) : -1; return j < 0 || j >= NY ? 0 : p.data[(Math.floor(x) & 31) + 1 + Q * (j + NY * ((Math.floor(z) & 31) + 1))]; }
  /** Is the shell gone at a spot of the scene? For what bumps into things. */
  at(p) {
    if (!this.used) return false;
    const q = _v.copy(p).applyMatrix4(this.#inverse), i = Math.floor(q.x), k = Math.floor(q.z);
    return this.value(q.x, q.y, q.z) > 127 && !this.#pages.get(number(i >> 5, k >> 5)).firm?.[(i & 31) + P * (k & 31)];
  }
}
