// All map tiles in one draw call instead of hundreds: their corners in one big picture (corners.js), their photos in a stack of pictures. Each photo gets its own small
// copies as it arrives, so distant buildings stay calm instead of shimmering. And when a finer tile takes the place of a coarse one, they change grain by grain within a
// third of a second instead of all at once.
import { BufferAttribute, BufferGeometry, DataTexture, FloatType, Frustum, LinearMipmapLinearFilter, Matrix4, Mesh, NearestFilter, NoBlending, RGBAFormat, RGBAIntegerFormat, RedFormat, ShaderMaterial, Sphere, UnsignedIntType, Vector2, Vector3, WebGLArrayRenderTarget } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { HIGH, ROW, Rows, loosen, mark } from './corners.js';

const SIZE = 512, LEVELS = Math.log2(SIZE) + 1, LONG = 330; // how many milliseconds a change takes
export const ROOM = 1024; // the most Chrome takes in one texture (measured on the 5090: 1 GB per level)

// Most of Google's pictures are 256 wide and get twice as big here. A curve through the pixels instead of straight lines, then a little
// sharper, but never beyond what the pixels around it have, so no edge gets a halo. Done once per tile.
const COPY = /* glsl */`
  precision highp float; varying vec2 at; uniform sampler2D pic; uniform vec2 grid; uniform float sharp;
  float curve(float x) { x = abs(x); return x < 1. ? 1. + x * x * (-2.5 + 1.5 * x) : x < 2. ? 2. + x * (-4. + x * (2.5 - .5 * x)) : 0.; }
  void main() {
    vec2 p = at * grid - .5, f = fract(p); ivec2 i = ivec2(floor(p)), end = ivec2(grid) - 1;
    vec3 sum = vec3(0.), soft = vec3(0.), low = vec3(9.), high = vec3(0.); float w = 0., s = 0.;
    for (int y = -1; y < 3; y++) for (int x = -1; x < 3; x++) {
      vec3 c = sqrt(texelFetch(pic, clamp(i + ivec2(x, y), ivec2(0), end), 0).rgb); vec2 d = vec2(x, y) - f;
      float a = curve(d.x) * curve(d.y), b = exp(-dot(d, d));
      sum += c * a; w += a; soft += c * b; s += b;
      if (x >= 0 && x < 2 && y >= 0 && y < 2) { low = min(low, c); high = max(high, c); }
    }
    vec3 c = sum / w, room = (high - low) * .12;
    c = clamp(c + (c - soft / s) * sharp, low - room, high + room);
    gl_FragColor = vec4(c * c, 1.);
  }`;

const _m = new Matrix4(), _f = new Frustum(), _s = new Sphere(), _v = new Vector3(), _at = new Vector2();
const data = (values, wide, high, format, type) => { const t = new DataTexture(values, wide, high, format, type); t.minFilter = t.magFilter = NearestFilter; t.needsUpdate = true; return t; };

/** What three draws. It takes this for one of its own batches, so the shaders get both pictures and everything goes out in one call. */
class Stack extends Mesh {
  isBatchedMesh = true;
  _multiDrawStarts = new Int32Array(ROOM);
  _multiDrawCounts = new Int32Array(ROOM);
  _multiDrawCount = 0;
  _multiDrawInstances = null;
  _colorsTexture = null;
  raycast() {}
}

export class OneDraw {
  name = 'ONE_DRAW';
  priority = -1;
  hidden = new Set(); // tiles out of view, the longest hidden first. They keep their slot for a quick look back.
  soft = false; // whether tiles change softly. Not while everything is loaded behind the curtain
  taken = 0; // slots in use
  #slots = new Map(); // tile -> its slots, one per mesh
  #held = Array(ROOM).fill(null); // per slot: { at, rows, count, packed, earth: its matrix in Google's own frame, ball }
  #free = Array.from({ length: ROOM }, (_, i) => ROOM - 1 - i);
  #shown = new Uint8Array(ROOM);
  #rows = new Rows(HIGH);
  #places = new Float32Array(12 * ROOM);
  #balls = new Float64Array(4 * ROOM); // per slot: the middle and the size of a ball around it, in the scene
  #key = new Float64Array(ROOM);
  #order = [];
  #came = new Set(); // what the last look around brought into the picture, and what it took out
  #went = new Set();
  #fades = new Map(); // tile -> { from: since when, out: it is the one that goes }
  #coming = new Set(); // loaded, but not on the graphics card yet
  #late = new Set(); // the same, and they should be in the picture already
  #waiting = new Set(); // swaps whose new pieces are not all there yet: { into, from }
  #covered = new Set(); // those pieces
  #grade = new Float32Array(ROOM).fill(1); // per slot: 1 it is all there, below 1 how much of it already is, 1 to 2: how much of it is gone

  /** light: gives the material and hears about changes; face(geometry, up, deep): works out which way surfaces face, elsewhere. */
  constructor(renderer, light, face) {
    Object.assign(this, { renderer, light, face });
    this.grades = light.uniforms.fades.value = data(this.#grade, ROOM, 1, RedFormat, FloatType);
    const g = new BufferGeometry(), gl = this.gl = renderer.getContext();
    g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3)); // nobody reads it, but three wants to see one
    g.boundingSphere = new Sphere();
    g.addGroup(0, Infinity, 0);
    g.addGroup(0, Infinity, 1);
    const m = this.mesh = new Stack(g, [light.stack, light.stackSoft]);
    m.frustumCulled = m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; // its places are in the scene already
    m._matricesTexture = data(this.#places, 3, ROOM, RGBAFormat, FloatType);
    m._indirectTexture = data(null, ROW, HIGH, RGBAIntegerFormat, UnsignedIntType);
    m._indirectTexture.source.dataReady = false; // empty at first
    renderer.initTexture(m._indirectTexture);
    m.onBeforeRender = (r, scene, camera, geometry, material, group) => this.#list(camera, material, group?.materialIndex ?? 0);
    this.copy = new FullScreenQuad(new ShaderMaterial({ uniforms: { pic: { value: null }, grid: { value: new Vector2() }, sharp: { value: 0.25 } }, vertexShader: 'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: COPY, depthTest: false, depthWrite: false, blending: NoBlending }));
    this.from = gl.createFramebuffer();
    this.to = gl.createFramebuffer();
  }

  init(tiles) { this.tiles = tiles; tiles.group.add(this.mesh); }

  async processTileModel(scene, tile) {
    const meshes = [], up = new Vector3();
    scene.updateMatrixWorld(true); // still in Google's own frame, with the middle of the Earth at zero
    scene.traverse((m) => m.isMesh && meshes.push(m));
    await Promise.all(meshes.filter((m) => !m.geometry.userData.packed).map(async (m) => { // only what the usual loader has read, see fetcher.js
      const g = m.geometry;
      g.computeBoundingSphere();
      this.tiles.ellipsoid.getPositionToNormal(up.copy(g.boundingSphere.center).applyMatrix4(m.matrixWorld), up).transformDirection(m.matrixWorld.clone().invert());
      const r = await this.face(g, up.toArray(), 0.5 * tile.geometricError), n = new BufferGeometry();
      n.setAttribute('position', new BufferAttribute(r.position, 3));
      n.setIndex(new BufferAttribute(r.index, 1));
      n.boundingSphere = new Sphere(new Vector3(...r.ball), r.ball[3]);
      n.userData.packed = r.packed;
      m.geometry = n;
      g.dispose();
    }));
  }

  // ------------------------------------------------ what is drawn

  /** The closest first, in two goes: the plain ones, then those that change or have holes. Anything else that is drawn with them (shadows, heights) gets all in one, in any order. */
  #list(camera, material, turn) {
    const { light, mesh } = this, which = material === light.stack ? 0 : material === light.stackSoft ? 1 : 2, starts = mesh._multiDrawStarts, counts = mesh._multiDrawCounts, shown = this.#shown, grade = this.#grade, held = this.#held, balls = this.#balls, key = this.#key, order = this.#order;
    mesh._multiDrawCount = 0;
    if (which === 2 && turn) return;
    _f.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    const { x: ex, y: ey, z: ez } = _v.setFromMatrixPosition(camera.matrixWorld), hole = which < 2 && light.gapped ? light.gap?.ball(_s) ?? null : null, hx = hole?.center.x, hy = hole?.center.y, hz = hole?.center.z, hr = hole?.radius, P = _f.planes;
    order.length = 0;
    for (let id = 0; id < ROOM; id++) {
      if (!shown[id]) continue;
      const o = 4 * id, cx = balls[o], cy = balls[o + 1], cz = balls[o + 2], r = balls[o + 3];
      if (which < 2) { const special = grade[id] !== 1 || (hole !== null && (cx - hx) ** 2 + (cy - hy) ** 2 + (cz - hz) ** 2 < (r + hr) ** 2); if (special !== (which === 1)) continue; }
      let out = false;
      for (let k = 0; k < 6 && !out; k++) { const { normal: q, constant } = P[k]; out = q.x * cx + q.y * cy + q.z * cz + constant < -r; }
      if (out) continue;
      key[id] = Math.hypot(cx - ex, cy - ey, cz - ez) - r;
      order.push(id);
    }
    if (which < 2) order.sort((a, b) => key[a] - key[b]);
    let n = 0;
    for (const id of order) { starts[n] = held[id].at * ROW; counts[n++] = held[id].count; }
    mesh._multiDrawCount = n;
  }

  // ------------------------------------------------ slots

  /** The slots of a tile, or nothing when it has none. */
  slots(tile) { return this.#slots.get(tile); }

  #stack(like) {
    const target = this.arrayTarget = new WebGLArrayRenderTarget(SIZE, SIZE, ROOM, { depthBuffer: false });
    Object.assign(target.texture, { colorSpace: like.colorSpace, wrapS: like.wrapS, wrapT: like.wrapT, magFilter: like.magFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: false, anisotropy: 16,
      mipmaps: Array.from({ length: LEVELS }, () => ({})) });
    this.renderer.initRenderTarget(target);
    this.light.map.value = target.texture;
  }

  /** Where a slot stands in the scene. */
  #place(id) {
    const { earth, packed: { low, step }, ball } = this.#held[id], e = _m.multiplyMatrices(this.tiles.group.matrixWorld, earth).elements, o = 12 * id, out = this.#places;
    for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) out[o + 4 * r + c] = e[4 * c + r] * step; out[o + 4 * r + 3] = e[r] * low[0] + e[4 + r] * low[1] + e[8 + r] * low[2] + e[12 + r]; }
    _s.copy(ball).applyMatrix4(_m);
    this.#balls.set([_s.center.x, _s.center.y, _s.center.z, _s.radius], 4 * id);
    this.mesh._matricesTexture.needsUpdate = true;
  }

  /** The middle of the scene moved. */
  moved() { this.#held.forEach((h, id) => { if (h) this.#place(id); }); }

  /** Free rows for a tile. If need be those of tiles that have long been out of view. */
  #find(rows, keep) {
    let at = this.#rows.take(rows);
    for (const tile of this.hidden) { if (at >= 0) break; if (tile === keep) continue; this.#drop(tile); at = this.#rows.take(rows); }
    return at;
  }

  /** Puts a tile on the graphics card. False when there is no room for it. */
  #put(tile) {
    if (this.#slots.has(tile)) return true;
    const { scene } = tile.engineData, meshes = [], ids = [];
    scene.traverse((m) => { if (m.isMesh) { this.#google(m); meshes.push(m); } });
    if (this.taken + meshes.length > ROOM - 8) this.tidy(16);
    if (!meshes.length || this.taken + meshes.length > ROOM || meshes.some((m) => !m.geometry.userData.packed)) return false;
    scene.updateMatrixWorld(true);
    this.#slots.set(tile, ids);
    for (const m of meshes) {
      const { packed } = m.geometry.userData, rows = packed.corners.length / (4 * ROW), at = this.#find(rows, tile);
      if (at < 0) { this.#drop(tile); return false; }
      const id = this.#free.pop(), earth = m.matrixWorld.clone(), pic = data(packed.corners, ROW, rows, RGBAIntegerFormat, UnsignedIntType), { map } = m.material;
      if (scene.parent) earth.premultiply(this.tiles.group.matrixWorldInverse);
      this.#held[id] = { at, rows, count: packed.count, packed, earth, ball: m.geometry.boundingSphere };
      this.taken++;
      ids.push(id);
      mark(packed, id);
      this.renderer.copyTextureToTexture(pic, this.mesh._indirectTexture, null, _at.set(0, at));
      this.#place(id);
      if (map) { if (!this.arrayTarget) this.#stack(map); this.#photo(map, id); }
    }
    return true;
  }

  /** Lets go of a tile's slots. A slot that is given to another tile begins whole. */
  #drop(tile) {
    const ids = this.#slots.get(tile);
    if (!ids) return;
    for (const id of ids) { const h = this.#held[id]; this.#rows.give(h.at, h.rows); this.#held[id] = null; this.#shown[id] = 0; this.#grade[id] = 1; this.#free.push(id); this.taken--; }
    this.#slots.delete(tile);
    this.#fades.delete(tile);
    this.hidden.delete(tile);
  }

  #show(ids, on) { for (const id of ids) this.#shown[id] = on ? 1 : 0; }

  /** From the library: false when it should put the tile into the scene itself, or take it out. In a fast turn a hundred tiles come at once. They are asked for well before they are really in view,
   *  so those that are not on the graphics card yet get there over the next few pictures, see serve(). */
  setTileVisible(tile, visible) {
    const { tiles } = this, { scene } = tile.engineData;
    this.hidden.delete(tile);
    if (visible) { if (this.#slots.has(tile)) this.#show(this.#slots.get(tile), true); else { this.#late.add(tile); if (!this.soft) this.#serve(tile); } this.#came.add(tile); }
    else {
      const ids = this.#slots.get(tile), late = this.#late.delete(tile);
      if (!ids && !late) return false; // it was drawn on its own
      if (ids) { this.#show(ids, false); this.hidden.add(tile); this.#went.add(tile); }
    }
    this.light.changed();
    if (visible) tiles.visibleTiles.add(tile); else tiles.visibleTiles.delete(tile);
    tiles.dispatchEvent({ type: 'tile-visibility-change', scene, tile, visible });
    return true;
  }

  /** Now it is needed. When there is no room for it, it is drawn on its own. Then it needs a material of its own that knows the light. */
  #serve(tile) {
    if (!this.#late.delete(tile)) return;
    this.light.changed();
    if (this.#put(tile)) { this.#show(this.#slots.get(tile), !this.#covered.has(tile)); return; }
    const { scene } = tile.engineData;
    scene.traverse((m) => {
      const { map } = m.material ?? {}, g = m.geometry;
      if (!map || m.userData.google) return;
      if (!g.attributes.uv) { const { uv, facing } = loosen(g.userData.packed, g.index.array, g.attributes.position.count); g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setAttribute('facing', new BufferAttribute(facing, 4, true)); }
      map.generateMipmaps = true;
      map.minFilter = LinearMipmapLinearFilter;
      map.needsUpdate = true;
      m.userData.google = m.material;
      m.material = this.light.single(map);
    });
    this.tiles.group.add(scene);
  }

  /** After every look around: which tiles took the place of others? Those change softly, all pieces of a swap at the same time. Until every new piece is on the graphics card the
   *  old ones stay. What only came into view is there at once, or a quick turn would show holes. */
  round(now = performance.now()) {
    const came = this.#came, went = this.#went, swaps = new Map(), above = (t, all) => { for (let p = t.parent; p; p = p.parent) if (all.has(p)) return p; return null; }, swap = (p) => { let s = swaps.get(p); if (!s) swaps.set(p, s = { into: [], from: [] }); return s; };
    for (const s of this.#waiting) if ([...s.into, ...s.from].some((t) => came.has(t) || went.has(t))) this.#cut(s); // it changed its mind
    if (this.soft) {
      for (const t of came) { const p = above(t, went); if (p && this.#slots.has(p)) { const s = swap(p); s.from[0] = p; s.into.push(t); } }
      for (const t of went) { const p = this.#slots.has(t) && above(t, came); if (p) { const s = swap(p); s.into[0] = p; s.from.push(t); } }
      for (const s of swaps.values()) {
        for (const t of s.from) this.#show(this.#slots.get(t), true);
        if (s.into.every((t) => !this.#late.has(t))) { this.#begin(s, now); continue; }
        for (const t of s.into) { this.#covered.add(t); this.#show(this.#slots.get(t) ?? [], false); }
        this.#waiting.add(s);
      }
    }
    for (const t of came) if (this.#fades.get(t)?.out) this.#end(t); // it is needed again
    came.clear();
    went.clear();
  }

  #begin({ into, from }, now) {
    const go = (tile, out) => {
      const ids = this.#slots.get(tile), f = this.#fades.get(tile);
      this.#covered.delete(tile);
      if (!ids) return;
      this.#show(ids, true);
      if (f?.out !== out) this.#fades.set(tile, { from: f ? now - LONG + Math.min(LONG, now - f.from) : now, out }); // when it was just going the other way it turns around right there
    };
    for (const t of into) go(t, false);
    for (const t of from) go(t, true);
  }

  /** No soft change after all: everything as the library wants it, right now. */
  #cut(s) {
    const { visibleTiles } = this.tiles;
    this.#waiting.delete(s);
    for (const t of [...s.into, ...s.from]) { this.#covered.delete(t); if (visibleTiles.has(t)) this.#serve(t); this.#show(this.#slots.get(t) ?? [], visibleTiles.has(t)); }
    this.light.changed();
  }

  #end(tile) {
    const f = this.#fades.get(tile), ids = this.#slots.get(tile) ?? [];
    this.#fades.delete(tile);
    for (const id of ids) this.#grade[id] = 1;
    if (f.out && !this.tiles.visibleTiles.has(tile)) this.#show(ids, false);
    this.grades.needsUpdate = true;
    if (f.out) this.light.changed(); // its shadow goes, too
  }

  /** Before every picture: how far each of them is. */
  fade(now = performance.now()) {
    if (!this.#fades.size) return;
    for (const [tile, { from, out }] of this.#fades) {
      const k = (now - from) / LONG, ids = this.#slots.get(tile);
      if (k >= 1 || !ids) { this.#end(tile); continue; }
      for (const id of ids) this.#grade[id] = out ? 1.0001 + 0.9998 * k : 0.9999 * k;
    }
    this.grades.needsUpdate = true;
  }

  /** A tile has loaded and will soon be in the picture. */
  expect(tile) { this.#coming.add(tile); }

  /** Before every picture: puts on the graphics card what this camera sees and is not there yet, then as much as there is time for (ms) of what will soon be in the picture. */
  serve(camera, ms) {
    const end = performance.now() + ms, { visibleTiles, group } = this.tiles;
    if (this.#late.size) {
      _f.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(group.matrixWorld), camera.coordinateSystem, camera.reversedDepth);
      for (const tile of this.#late) { if (this.#covered.has(tile)) continue; tile.engineData.boundingVolume.getSphere(_s); if (_f.intersectsSphere(_s)) this.#serve(tile); }
      for (const tile of this.#late) { if (performance.now() > end) break; this.#serve(tile); }
    }
    for (const s of this.#waiting) if (s.into.every((t) => !this.#late.has(t))) { this.#waiting.delete(s); this.#begin(s, performance.now()); }
    for (const tile of this.#coming) {
      if (performance.now() > end) return;
      this.#coming.delete(tile);
      if (!tile.engineData?.scene || !tile.traversal?.used || visibleTiles.has(tile) || this.#slots.has(tile) || this.taken > ROOM - 60) continue;
      if (this.#put(tile)) this.hidden.add(tile);
    }
  }

  /** How many slots are in the picture. */
  get used() { return this.taken - this.hidden.size + this.#late.size; }

  disposeTile(tile) { for (const s of this.#waiting) if (s.into.includes(tile) || s.from.includes(tile)) this.#cut(s); this.#coming.delete(tile); this.#late.delete(tile); tile.engineData.scene?.traverse((m) => m.isMesh && this.#google(m)); if (this.#fades.get(tile)?.out) this.light.changed(); this.#drop(tile); }

  /** Keeps some slots free for what comes into view next. The others stay filled: a quick look back costs nothing then. */
  tidy(free = 160) { for (const tile of this.hidden) { if (this.taken <= ROOM - free) return; this.#drop(tile); } }

  #google(m) { if (m.userData.google) { m.material.dispose(); m.material = m.userData.google; m.userData.google = null; } }

  #photo(texture, layer) {
    const { gl, renderer, copy } = this, was = renderer.getRenderTarget(), u = copy.material.uniforms;
    u.pic.value = texture;
    u.grid.value.set(texture.image.width, texture.image.height);
    renderer.setRenderTarget(this.arrayTarget, layer);
    copy.render(renderer);
    renderer.setRenderTarget(was);
    u.pic.value = null;
    texture.dispose(); // only the copy is used from here on
    const stack = renderer.properties.get(this.arrayTarget.texture).__webglTexture;
    for (let level = 1; level < LEVELS; level++) {
      const one = SIZE >> (level - 1), two = SIZE >> level;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.from);
      gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, stack, level - 1, layer);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.to);
      gl.framebufferTextureLayer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, stack, level, layer);
      gl.blitFramebuffer(0, 0, one, one, 0, 0, two, two, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    }
    renderer.state.bindFramebuffer(gl.FRAMEBUFFER, this.from); // three remembers what is bound; two calls make it bind anew
    renderer.state.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
}
