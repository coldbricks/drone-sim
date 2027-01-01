// Craters, yards and the ground under felled trees: after a while there are hundreds of them, and each was a call of its own, once for every eye. Now their corners lie side by side in the same buffers on the graphics card,
// and whatever wears the same soil goes out in one call. Whoever makes one notices nothing of that: it is a mesh like any other, hangs where it did and is changed as ever. It only is not drawn itself.
import { BufferGeometry, Frustum, GLBufferAttribute, Matrix4, Mesh, Sphere, Vector3 } from 'three';

const NUMBERS = { position: 3, normal: 3, kind: 1, yard: 3, cover: 2 }; // what every corner has, see #soil() in wreck.js
const SPARE = 8; // meters: so much deeper may the next crater dig it, or so much higher may it have been
const CELLS = [0, 1, 2, 4, 8]; // meters: how wide the squares are in which only one corner is left, see coarse(). The first one is the surface as it was made, with half a meter between its corners
const DOTS = 6; // dots of the picture: so wide such a square may look. Triangles smaller than a dot cost as much as large ones, and a yard has thirty thousand of them
const FEW = 1500; // triangles: not worth it
const _m = new Matrix4(), _v = new Vector3();

/** The free stretches of something long. */
export class Room {
  free = []; // [from, to], the first one first
  size = 0;

  constructor(size = 0) { this.grow(size); }

  /** There is more of it. */
  grow(size) { const was = this.size; this.size = size; this.give(was, size - was); }

  /** Where so much of it is free, or -1. */
  take(n) {
    const i = this.free.findIndex(([a, b]) => b - a >= n);
    if (i < 0) return -1;
    const [at, to] = this.free[i];
    if (at + n === to) this.free.splice(i, 1); else this.free[i][0] = at + n;
    return at;
  }

  /** Nobody needs that anymore. */
  give(at, n) {
    if (n <= 0) return;
    let i = this.free.findIndex(([a]) => a > at);
    if (i < 0) i = this.free.length;
    this.free.splice(i, 0, [at, at + n]);
    if (this.free[i + 1]?.[0] === at + n) { this.free[i][1] = this.free[i + 1][1]; this.free.splice(i + 1, 1); }
    if (this.free[i - 1]?.[1] === at) { this.free[i - 1][1] = this.free[i][1]; this.free.splice(i, 1); }
  }
}

/** The same surface for when it is far away: of all corners in a cube that large only one is left. Gives the numbers of its triangles; the corners stay where and what they are, so it also follows when a crater digs them deeper. */
export function coarse(at, normal, index, cell) {
  const n = at.length / 3, left = new Int32Array(n), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], out = new Uint32Array(index.length);
  for (let i = 0; i < 3 * n; i += 3) for (let k = 0; k < 3; k++) { const v = at[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const [x0, y0, z0] = lo.map((v) => Math.floor(v / cell)), [w, h, d] = hi.map((v, k) => Math.floor(v / cell) - [x0, y0, z0][k] + 1);
  if (!(w * h * d < 4e6)) return Uint32Array.from(index); // one of its corners is who knows where
  const seat = new Int32Array(w * h * d); // who is left in each of them, counted from one
  for (let i = 0; i < n; i++) {
    const k = ((Math.floor(at[3 * i + 1] / cell) - y0) * d + Math.floor(at[3 * i + 2] / cell) - z0) * w + Math.floor(at[3 * i] / cell) - x0;
    left[i] = (seat[k] ||= i + 1) - 1;
  }
  let m = 0;
  for (let o = 0; o < index.length; o += 3) {
    const a = left[index[o]], b = left[index[o + 1]], c = left[index[o + 2]];
    if (a === b || b === c || a === c) continue;
    const [i, j, k] = [3 * a, 3 * b, 3 * c], ux = at[j] - at[i], uy = at[j + 1] - at[i + 1], uz = at[j + 2] - at[i + 2], vx = at[k] - at[i], vy = at[k + 1] - at[i + 1], vz = at[k + 2] - at[i + 2];
    const same = !normal || (uy * vz - uz * vy) * (normal[i] + normal[j] + normal[k]) + (uz * vx - ux * vz) * (normal[i + 1] + normal[j + 1] + normal[k + 1]) + (ux * vy - uy * vx) * (normal[i + 2] + normal[j + 2] + normal[k + 2]) >= 0;
    out[m++] = a;
    out[m++] = same ? b : c; // it turned over: one still has to see it from above
    out[m++] = same ? c : b;
  }
  return out.slice(0, m);
}

/** All that wears one soil. three.js takes it for one of its own batches, so everything goes out in one call. */
class Patch extends Mesh {
  isBatchedMesh = true;
  frustumCulled = false; // each piece on its own, see #view()
  receiveShadow = true;
  _multiDrawStarts = new Int32Array(64);
  _multiDrawCounts = new Int32Array(64);
  _multiDrawCount = 0;
  _multiDrawInstances = null;
  _colorsTexture = null;
  _matricesTexture = null; // they all lie where their numbers say, see plain()
  _indirectTexture = null;
  pieces = [];
  before = null;
  raycast() {}
  onBeforeRender(renderer, _scene, camera) { this.before?.(this, renderer, camera); }
}

/** three.js gives every batch a matrix per piece. These need none. */
export const plain = (vertexShader) => `#undef USE_BATCHING\n${vertexShader}`;

export class Soils {
  #geometry = new BufferGeometry();
  #buffers = {};
  #corners = new Room();
  #lines = new Room();
  #pieces = new Map(); // mesh -> { mesh, patch, at, n: its corners, looks: its triangles' numbers as they are and for farther and farther away, { from, m } each, level: which of those is drawn, was: what the card has, ball, far }
  #patches = new Map(); // material -> what draws it
  #round = -1;
  #sorted = -1e9;
  #seen = { camera: null, round: -1, box: new Frustum() };

  dot = 1e-3; // how many meters one dot of the picture covers a meter away

  /** things: the group they hang in. room: for how many corners and how many numbers of triangles there is room in the beginning. */
  constructor(renderer, things, room = [600000, 3000000]) {
    this.gl = renderer.getContext();
    this.things = things;
    this.room = room;
    this.#geometry.boundingSphere = new Sphere(new Vector3(), Infinity); // nobody has to work it out
    this.before = (patch, r, camera) => { const { frame } = r.info.render; if (frame !== this.#round) { this.#round = frame; this.#sort(camera); } this.#view(patch, camera); };
  }

  /** One that draws nothing, so the card can translate beforehand what draws them. */
  static sample(geometry, material) { return new Patch(geometry, material); }

  get size() { return this.#pieces.size; }
  /** What is drawn instead of them. */
  get patches() { return [...this.#patches.values()]; }

  /** Something new hangs there. If it is one of these it is drawn together with the others from now on. */
  add(mesh) {
    if (!mesh.material?.soil || mesh.isBatchedMesh || this.#pieces.has(mesh)) return;
    let patch = this.#patches.get(mesh.material);
    if (!patch) {
      patch = new Patch(this.#geometry, mesh.material);
      patch.before = this.before;
      this.#patches.set(mesh.material, patch);
      this.things.add(patch);
    }
    mesh.layers.mask = 0;
    const p = { mesh, patch, at: -1, n: 0, looks: [], level: 0, was: null, ball: new Sphere(), far: 0 };
    this.#pieces.set(mesh, p);
    patch.pieces.push(p);
  }

  /** It is gone, for now or for good. */
  drop(mesh) {
    const p = this.#pieces.get(mesh);
    if (!p) return;
    this.#pieces.delete(mesh);
    this.#leave(p);
    mesh.layers.mask = 1;
    const { patch } = p;
    patch.pieces.splice(patch.pieces.indexOf(p), 1);
    if (patch.pieces.length) return;
    this.#patches.delete(patch.material);
    this.things.remove(patch);
  }

  #leave(p) {
    if (p.at >= 0) this.#corners.give(p.at, p.n);
    for (const l of p.looks) if (l) this.#lines.give(l.from, l.m);
    p.at = -1;
    p.looks = [];
    p.level = 0;
    p.was = null;
  }

  /** What changed goes to the card, before a picture is drawn (see still.js): in the middle of one three.js has connected the buffers already, and would not hear of new ones. Like everything else there it goes up when one sees it
   *  for the first time, and again whenever somebody says so. */
  update() {
    if (this.due) this.due = this.#levels();
    for (const p of this.#pieces.values()) {
      const { mesh: { visible, geometry: g } } = p;
      if (!visible) continue;
      if (p.was && (p.was.g !== g || p.was.index !== g.index || p.was.turns !== g.index?.version || p.n !== g.attributes.position.count)) this.#leave(p);
      if (!p.was) { this.#enter(p, g); continue; }
      for (const name in NUMBERS) { const a = g.attributes[name]; if (a && (a !== p.was[name] || a.version !== p.was.of[name])) this.#give(p, name, a); } // or it has others now: a crater gets its normals anew when another one breaks into it
    }
  }

  #enter(p, g) {
    const { position } = g.attributes, n = position.count;
    if ((p.at = this.#corners.take(n)) < 0) { this.#grow(n, 0); p.at = this.#corners.take(n); }
    p.n = n;
    p.was = { g, index: g.index, turns: g.index?.version, of: {} };
    for (const [name, k] of Object.entries(NUMBERS)) { const a = g.attributes[name]; if (a) this.#give(p, name, a); else this.#put(name, p.at, new Float32Array(k * n)); }
    this.#look(p, 0, g.index?.array ?? Uint32Array.from({ length: n }, (_, i) => i));
    const a = position.array, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < 3 * n; i += 3) for (let k = 0; k < 3; k++) { const v = a[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    p.ball.center.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
    p.ball.radius = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + SPARE;
  }

  /** The triangles for one of the distances. */
  #look(p, level, index) {
    const m = index.length, lines = new Uint32Array(m);
    let from = m ? this.#lines.take(m) : 0;
    if (from < 0) { this.#grow(0, m); from = this.#lines.take(m); }
    for (let i = 0; i < m; i++) lines[i] = index[i] + p.at;
    if (m) this.#put('index', from, lines);
    p.looks[level] = { from, m };
  }

  /** Which one is right for how far away it is. Those are only made when somebody needs them, for a millisecond at a time. True when some are still to come. */
  #levels() {
    const end = performance.now() + 1;
    let later = false;
    for (const p of this.#pieces.values()) {
      if (!p.was || !p.mesh.visible) continue;
      const index = p.was.g.index?.array;
      if (!index || index.length < 3 * FEW) continue;
      const wide = DOTS * this.dot * Math.max(p.far, 1), fits = (l) => CELLS[l] <= wide * (l > p.level ? 0.87 : 1); // not back and forth at the limit
      let to = CELLS.length - 1;
      while (to && !fits(to)) to--;
      if (to && !p.looks[to]) { if (later ||= performance.now() > end) continue; const { position, normal } = p.was.g.attributes; this.#look(p, to, coarse(position.array, normal?.array, index, CELLS[to])); }
      p.level = to;
    }
    return later;
  }

  #give(p, name, a) { this.#put(name, p.at, a.array); p.was[name] = a; p.was.of[name] = a.version; }

  #put(name, at, array) {
    const { gl } = this;
    gl.bindBuffer(gl.COPY_WRITE_BUFFER, this.#buffers[name]); // the only one three.js does not use
    gl.bufferSubData(gl.COPY_WRITE_BUFFER, 4 * (NUMBERS[name] ?? 1) * at, array);
  }

  /** There is no room for so many more: everything moves into larger buffers, on the card. */
  #grow(corners, lines) {
    const size = (room, more, first) => (more ? Math.max(room.size ? Math.ceil(1.6 * room.size) : first, room.size + more) : room.size || first), two = [size(this.#corners, corners, this.room[0]), size(this.#lines, lines, this.room[1])];
    for (const [name, k] of [...Object.entries(NUMBERS), ['index', 0]]) {
      const room = k ? this.#corners : this.#lines, to = two[k ? 0 : 1];
      if (to > room.size) this.#move(name, k || 1, room.size, to);
    }
    this.#corners.grow(two[0]);
    this.#lines.grow(two[1]);
  }
  #move(name, k, was, to) {
    const { gl } = this, old = this.#buffers[name], b = this.#buffers[name] = gl.createBuffer();
    if (name === 'index') { // WebGL wants to know from the first moment that these are triangles. It is said where three.js does not notice
      const was = gl.getParameter(gl.VERTEX_ARRAY_BINDING), other = gl.createVertexArray();
      gl.bindVertexArray(other);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b);
      gl.bindVertexArray(was);
      gl.deleteVertexArray(other);
    }
    gl.bindBuffer(gl.COPY_WRITE_BUFFER, b);
    gl.bufferData(gl.COPY_WRITE_BUFFER, 4 * k * to, gl.STATIC_DRAW); // never DYNAMIC: on Windows all corners of such a buffer travel from main memory to the card for every single draw, and that took ten times as long as drawing them
    if (old) {
      gl.bindBuffer(gl.COPY_READ_BUFFER, old);
      gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, 0, 0, 4 * k * was);
      gl.bindBuffer(gl.COPY_READ_BUFFER, null);
      gl.deleteBuffer(old);
    }
    if (name === 'index') this.#geometry.setIndex(new GLBufferAttribute(b, gl.UNSIGNED_INT, 1, 4, to)); else this.#geometry.setAttribute(name, new GLBufferAttribute(b, gl.FLOAT, k, 4, to)); // another one every time, so three.js connects it anew
  }

  /** The closest first: what lies behind them costs nothing then. */
  #sort(camera) {
    const now = performance.now();
    if (now - this.#sorted < 400) return;
    this.#sorted = now;
    const eye = _v.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(_m.copy(this.things.matrixWorld).invert());
    for (const p of this.#pieces.values()) p.far = p.ball.center.distanceTo(eye) - p.ball.radius;
    for (const { pieces } of this.#patches.values()) pieces.sort((a, b) => a.far - b.far);
    this.due = true; // what they look like from there is made before the next picture
  }

  /** Which of them this eye sees. */
  #view(patch, camera) {
    const s = this.#seen, { pieces } = patch;
    if (s.camera !== camera || s.round !== this.#round) { s.camera = camera; s.round = this.#round; s.box.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.things.matrixWorld), camera.coordinateSystem, camera.reversedDepth); }
    if (patch._multiDrawStarts.length < pieces.length) for (const k of ['_multiDrawStarts', '_multiDrawCounts']) patch[k] = new Int32Array(2 * pieces.length);
    let n = 0;
    for (const p of pieces) if (p.was && p.mesh.visible && s.box.intersectsSphere(p.ball)) { const { from, m } = p.looks[p.level]; if (m) { patch._multiDrawStarts[n] = 4 * from; patch._multiDrawCounts[n++] = m; } }
    patch._multiDrawCount = n;
  }
}
