// All map tiles in one draw call instead of hundreds: their corners in one big picture (corners.js), their photos in a stack of pictures. Each photo gets its own small
// copies as it arrives, so distant buildings stay calm instead of shimmering. And when a finer tile takes the place of a coarse one, they change grain by grain within a
// third of a second instead of all at once.
import { BufferAttribute, BufferGeometry, DataTexture, FloatType, Frustum, LinearMipmapLinearFilter, Matrix4, Mesh, NearestFilter, NoBlending, RGBAFormat, RGBAIntegerFormat, RedFormat, ShaderMaterial, Sphere, UnsignedByteType, UnsignedIntType, Vector2, Vector3, WebGLArrayRenderTarget } from 'three';
import { Swaps } from './swaps.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { HIGH, ROW, Rows, loosen, mark } from './corners.js';

const SIZE = 512, LEVELS = Math.log2(SIZE) + 1, RUSH = 24; // when more tiles than that are needed at once, coarse ones stand in for them
export let ROOM = 1024; // for how many photos there is room: the most Chrome takes in one texture (measured on the 5090: 1 GB for the largest level)
let high = HIGH; // and for how many rows of corners

/** What this graphics card can hold, before there is a tile. roomy: does it have a lot of memory? With less room the city is a little coarser far away, see world.js. */
export function fit(gl, roomy = true) {
  ROOM = Math.min(roomy ? 1024 : 512, gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS));
  high = Math.min(roomy ? HIGH : HIGH / 2, gl.getParameter(gl.MAX_TEXTURE_SIZE));
}

// Most of Google's pictures are 256 wide and get twice as big here. A curve through the pixels instead of straight lines, then a little
// sharper, but never beyond what the pixels around it have, so no edge gets a halo. Done once per tile.
const COPY = /* glsl */`
  precision highp float; varying vec2 at; uniform sampler2D pic, panes; uniform vec2 grid; uniform float sharp, paned;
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
    gl_FragColor = vec4(c * c, paned > 0. ? 1. - texelFetch(panes, ivec2(at * vec2(textureSize(panes, 0))), 0).r : 1.); // the fourth one says what is a window, see facade.js
  }`;

const NONE = [], _m = new Matrix4(), _f = new Frustum(), _s = new Sphere(), _v = new Vector3(), _at = new Vector2();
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
  taken = 0; // slots in use
  #slots = new Map(); // tile -> its slots, one per mesh
  #held = Array(ROOM).fill(null); // per slot: { at, rows, count: how many corners, solid: how many of them before the trees begin, packed, earth: its matrix in Google's own frame, ball }
  #free = Array.from({ length: ROOM }, (_, i) => ROOM - 1 - i);
  #shown = new Uint8Array(ROOM);
  #rows = new Rows(high);
  #places = new Float32Array(12 * ROOM);
  #tops = new Float64Array(ROOM); // per slot: how high its highest spot is, in the scene,
  #roofs = new Float64Array(ROOM); // how low the clouds over it reach,
  #asked = new Float64Array(ROOM).fill(-1e9); // and when that was
  #balls = new Float64Array(4 * ROOM); // per slot: the middle and the size of a ball around it, in the scene
  #key = new Float64Array(ROOM);
  #order = [];
  #coming = new Set(); // loaded, but not on the graphics card yet
  #again = new Map(); // tiles that were made once more: what belongs there from now on
  #better = new Set(); // got better photos than the ones on the graphics card
  #late = new Set(); // the same, and they should be in the picture already
  #grade = new Float32Array(ROOM).fill(1); // per slot: 1 it is all there, below 1 how much of it already is, 1 to 2: how much of it is gone

  /** light: gives the material and hears about changes; face(geometry, up, deep): works out which way surfaces face, elsewhere. */
  constructor(renderer, light, face) {
    Object.assign(this, { renderer, light, face });
    this.grades = light.uniforms.fades.value = data(this.#grade, ROOM, 1, RedFormat, FloatType);
    this.swaps = new Swaps({ ready: (tile) => this.#slots.has(tile), seen: (tile) => tile.traversal?.inFrustum !== false,
      show: (tile, on) => { for (const id of this.#slots.get(tile) ?? []) this.#shown[id] = on ? 1 : 0; light.changed(); },
      grade: (tile, v) => { for (const id of this.#slots.get(tile) ?? []) this.#grade[id] = v; this.grades.needsUpdate = true; } });
    const g = new BufferGeometry(), gl = this.gl = renderer.getContext();
    g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3)); // nobody reads it, but three wants to see one
    g.boundingSphere = new Sphere();
    g.addGroup(0, Infinity, 0);
    g.addGroup(0, Infinity, 1);
    if (light.stackLeaf) g.addGroup(0, Infinity, 2);
    const m = this.mesh = new Stack(g, light.stackLeaf ? [light.stack, light.stackSoft, light.stackLeaf] : [light.stack, light.stackSoft]);
    m.frustumCulled = m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; // its places are in the scene already
    m._matricesTexture = data(this.#places, 3, ROOM, RGBAFormat, FloatType);
    m._indirectTexture = data(null, ROW, high, RGBAIntegerFormat, UnsignedIntType);
    m._indirectTexture.source.dataReady = false; // empty at first
    renderer.initTexture(m._indirectTexture);
    m.onBeforeRender = (r, scene, camera, geometry, material, group) => this.#list(camera, material, group?.materialIndex ?? 0);
    this.copy = new FullScreenQuad(new ShaderMaterial({ uniforms: { pic: { value: null }, panes: { value: null }, paned: { value: 0 }, grid: { value: new Vector2() }, sharp: { value: 0.25 } }, vertexShader: 'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: COPY, depthTest: false, depthWrite: false, blending: NoBlending }));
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

  cover = null; // clouds under the eye: how low their tops reach over a piece of ground (x, z, half its width). What stays below them cannot be seen
  sight = Infinity; // and nothing farther away than this, in fog and falling snow
  gentle = false; // for a headset: each tile that goes onto the graphics card takes a third of a millisecond there, and a picture that comes late is felt

  /** So many meters away one still sees the gaps in a tree. They cost the card something, see light.js. */
  get leaves() { return this.gentle ? 100 : 180; }

  /** The closest first, in two goes: the plain ones, then those that change or have holes. On the map without Google the trees close by come last, see light.js. Anything else that is drawn with them (shadows, heights) gets all in one, in any order. */
  #list(camera, material, turn) {
    const { light, mesh } = this, trees = material === light.stackLeaf && turn > 0, which = material === light.stack || trees ? 0 : material === light.stackSoft ? 1 : 2, starts = mesh._multiDrawStarts, counts = mesh._multiDrawCounts, shown = this.#shown, grade = this.#grade, held = this.#held, balls = this.#balls, key = this.#key, order = this.#order;
    mesh._multiDrawCount = 0;
    if (which === 2 && turn) return;
    _f.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    const { x: ex, y: ey, z: ez } = _v.setFromMatrixPosition(camera.matrixWorld), holes = which < 2 && light.gapped ? light.gap?.balls() ?? NONE : NONE, P = _f.planes;
    const now = this.cover === null ? 0 : performance.now();
    order.length = 0;
    for (let id = 0; id < ROOM; id++) {
      if (!shown[id] || (trees && held[id].solid === held[id].count)) continue;
      const o = 4 * id, cx = balls[o], cy = balls[o + 1], cz = balls[o + 2], r = balls[o + 3];
      if (which < 2) { let special = grade[id] !== 1; for (let h = 0; h < holes.length && !special; h += 4) special = (cx - holes[h]) ** 2 + (cy - holes[h + 1]) ** 2 + (cz - holes[h + 2]) ** 2 < (r + holes[h + 3]) ** 2; if (special !== (which === 1)) continue; }
      let out = which < 2 && this.cover !== null && this.#covered(id, now);
      for (let k = 0; k < 6 && !out; k++) { const { normal: q, constant } = P[k]; out = q.x * cx + q.y * cy + q.z * cz + constant < -r; }
      if (out) continue;
      key[id] = Math.hypot(cx - ex, cy - ey, cz - ez) - r;
      if (which < 2 && key[id] > (trees ? Math.min(this.leaves, this.sight) : this.sight)) continue;
      order.push(id);
    }
    if (which < 2) order.sort((a, b) => key[a] - key[b]);
    let n = 0;
    for (const id of order) { const { at, count, solid } = held[id], from = trees ? solid : 0; starts[n] = at * ROW + from; counts[n++] = (which || trees || !light.stackLeaf || key[id] > this.leaves ? count : solid) - from; }
    mesh._multiDrawCount = n;
  }

  /** Whether clouds hide all of a tile. They drift slowly, so it is asked twice a second. */
  #covered(id, now) {
    const o = 4 * id, balls = this.#balls;
    if (now - this.#asked[id] > 500) { this.#asked[id] = now - 60 * (id % 5); this.#roofs[id] = this.cover(balls[o], balls[o + 2], balls[o + 3]); }
    return this.#tops[id] < this.#roofs[id];
  }

  // ------------------------------------------------ slots

  /** The slots of a tile, or nothing when it has none. */
  slots(tile) { return this.#slots.get(tile); }

  #stack(like) {
    const { gl } = this;
    while (gl.getError() !== gl.NO_ERROR); // from before
    for (;;) {
      const target = this.arrayTarget = this.#layers(like);
      this.renderer.initRenderTarget(target);
      if (gl.getError() !== gl.OUT_OF_MEMORY || ROOM <= 128) return void (this.light.map.value = target.texture);
      console.warn(`no room for ${ROOM} photos on the graphics card`);
      target.dispose();
      ROOM /= 2; // this is the first photo, so only the lowest numbers are taken
      this.#free = this.#free.filter((id) => id < ROOM);
    }
  }

  #layers(like) {
    const target = new WebGLArrayRenderTarget(SIZE, SIZE, ROOM, { depthBuffer: false });
    Object.assign(target.texture, { colorSpace: like.colorSpace, wrapS: like.wrapS, wrapT: like.wrapT, magFilter: like.magFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: false, anisotropy: 16,
      mipmaps: Array.from({ length: LEVELS }, () => ({})) });
    return target;
  }

  /** Where a slot stands in the scene. */
  #place(id) {
    const { earth, packed: { low, step, peak }, ball } = this.#held[id], e = _m.multiplyMatrices(this.tiles.group.matrixWorld, earth).elements, o = 12 * id, out = this.#places;
    for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) out[o + 4 * r + c] = e[4 * c + r] * step; out[o + 4 * r + 3] = e[r] * low[0] + e[4 + r] * low[1] + e[8 + r] * low[2] + e[12 + r]; }
    _s.copy(ball).applyMatrix4(_m);
    this.#balls.set([_s.center.x, _s.center.y, _s.center.z, _s.radius], 4 * id);
    this.#tops[id] = _s.center.y + (peak ?? _s.radius);
    this.#asked[id] = -1e9;
    this.mesh._matricesTexture.needsUpdate = true;
  }

  /** The middle of the scene moved. */
  moved() { this.#held.forEach((h, id) => { if (h) this.#place(id); }); }

  /** Free rows for a tile. If need be those of tiles that have long been out of view. */
  #find(rows, keep) {
    let at = this.#rows.take(rows);
    for (const tile of this.hidden) { if (at >= 0) break; if (tile === keep || this.swaps.there.has(tile)) continue; this.#drop(tile); at = this.#rows.take(rows); }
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
    for (const m of meshes) { const id = this.#lay(m, tile); if (id < 0) { this.#drop(tile); return false; } ids.push(id); }
    return true;
  }

  /** One of its parts gets a slot. Gives its number, or -1 when there is no room. */
  #lay(m, tile) {
    const { scene } = tile.engineData, { packed } = m.geometry.userData, rows = packed.corners.length / (4 * ROW), at = this.#free.length ? this.#find(rows, tile) : -1;
    if (at < 0) return -1;
    const id = this.#free.pop(), earth = m.matrixWorld.clone(), pic = data(packed.corners, ROW, rows, RGBAIntegerFormat, UnsignedIntType), { map } = m.material;
    if (scene.parent) earth.premultiply(this.tiles.group.matrixWorldInverse);
    this.#held[id] = { at, rows, count: packed.count, solid: packed.solid ?? packed.count, packed, earth, ball: m.geometry.boundingSphere };
    this.taken++;
    mark(packed, id);
    this.renderer.copyTextureToTexture(pic, this.mesh._indirectTexture, null, _at.set(0, at));
    this.#place(id);
    if (map) { if (!this.arrayTarget) this.#stack(map); this.#photo(map, id, m.userData.panes); }
    return id;
  }
  #give(id) { const h = this.#held[id]; this.#rows.give(h.at, h.rows); this.#held[id] = null; this.#shown[id] = 0; this.#grade[id] = 1; this.#free.push(id); this.taken--; }

  /** A tile that is there was made once more, with other walls and other trees. Between two pictures the new one takes its place. done(old): these are not needed anymore, which are the new ones if it did not work out. */
  redo(tile, meshes, done) { this.#again.set(tile, { meshes, done }); }
  #redo(tile, { meshes, done }) {
    const scene = tile.engineData?.scene, old = [], ids = this.#slots.get(tile), now = [], put = (out, into) => { for (const m of out) scene.remove(m); for (const m of into) scene.add(m); scene.updateMatrixWorld(true); };
    scene?.traverse((m) => { if (m.isMesh) old.push(m); });
    if (!old.length || old.some((m) => m.userData.google || m.parent !== scene)) return void done(meshes); // it is gone, or there was no room for it and it is drawn on its own
    put(old, meshes);
    if (ids) {
      for (const m of meshes) { const id = this.#lay(m, tile); if (id < 0) break; now.push(id); }
      if (now.length < meshes.length) { for (const id of now) this.#give(id); put(meshes, old); return void done(meshes); }
      for (const id of now) { this.#shown[id] = this.#shown[ids[0]]; this.#grade[id] = this.#grade[ids[0]]; }
      this.#slots.set(tile, now);
      for (const id of ids) this.#give(id);
      this.grades.needsUpdate = true;
      this.light.changed();
    }
    done(old);
  }

  /** Lets go of a tile's slots. A slot that is given to another tile begins whole. */
  #drop(tile) {
    const ids = this.#slots.get(tile);
    if (!ids) return;
    if (this.swaps.there.has(tile)) this.swaps.drop(tile);
    for (const id of ids) this.#give(id);
    this.#slots.delete(tile);
    this.hidden.delete(tile);
  }

  /** From the library: false when it should put the tile into the scene itself, or take it out. In a fast turn a hundred tiles come at once. They are asked for well before they are really in view,
   *  so those that are not on the graphics card yet get there over the next few pictures, see serve(). */
  setTileVisible(tile, visible) {
    const { tiles } = this, { scene } = tile.engineData;
    this.hidden.delete(tile);
    if (visible) {
      if (!this.#slots.has(tile)) this.#late.add(tile);
      this.swaps.want(tile);
      if (!this.swaps.soft) { this.#serve(tile); this.swaps.settle(); }
    } else {
      const ids = this.#slots.get(tile), late = this.#late.delete(tile);
      if (!ids && !late) return false; // it was drawn on its own
      this.swaps.leave(tile);
      if (ids) this.hidden.add(tile);
    }
    if (visible) tiles.visibleTiles.add(tile); else tiles.visibleTiles.delete(tile);
    tiles.dispatchEvent({ type: 'tile-visibility-change', scene, tile, visible });
    return true;
  }

  /** Now it is needed. When there is no room for it, it is drawn on its own. Then it needs a material of its own that knows the light. */
  #serve(tile) {
    if (!this.#late.delete(tile)) return;
    if (this.#put(tile)) return;
    this.swaps.drop(tile);
    this.light.changed();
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

  /** After every look around: which tiles take the place of others? */
  round(now = performance.now()) { this.swaps.settle(now); }

  /** Before every picture: how far each change is. */
  fade(now = performance.now()) { this.swaps.fade(now); }

  /** A tile has loaded and will soon be in the picture. */
  expect(tile) { this.#coming.add(tile); }

  /** A tile that is there got better photos. */
  renew(tile) { this.#better.add(tile); }
  #photos(tile) {
    const all = [];
    tile.engineData?.scene?.traverse((m) => { if (m.isMesh) all.push([(m.userData.google ?? m.material).map, m.userData.panes]); });
    this.#slots.get(tile)?.forEach((id, i) => { if (all[i]?.[0]) this.#photo(all[i][0], id, all[i][1]); });
  }

  /** Before every picture: puts on the graphics card what this camera sees and is not there yet, then as much as there is time for (ms) of what will soon be in the picture. */
  serve(camera, ms) {
    const many = this.#late.size > RUSH, end = performance.now() + (many ? 2.5 : 1) * ms, { visibleTiles, group } = this.tiles;
    let left = this.gentle ? (many ? 4 : 2) : many ? 9 : 6; // the clock alone does not do: the graphics card gets to most of it later
    if (this.#late.size) {
      _f.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(group.matrixWorld), camera.coordinateSystem, camera.reversedDepth);
      const eye = _v.setFromMatrixPosition(camera.matrixWorld), now = () => [...this.#late].filter((tile) => {
        if (this.swaps.covered(tile)) return false;
        tile.engineData.boundingVolume.getSphere(_s);
        if (!_f.intersectsSphere(_s)) return false;
        _s.applyMatrix4(group.matrixWorld);
        return (this.cover === null || _s.center.y + _s.radius > this.cover(_s.center.x, _s.center.z, _s.radius)) && _s.center.distanceTo(eye) - _s.radius < this.sight; // behind a cloud there is no hurry
      });
      let need = now();
      if (need.length > RUSH && this.swaps.soft && this.#standIn(need)) need = now();
      for (const tile of need) { this.#serve(tile); left--; }
      for (const tile of this.#late) { if (left-- <= 0 || performance.now() > end) break; this.#serve(tile); }
      this.swaps.settle();
    }
    for (const tile of this.#coming) {
      if (left <= 0 || performance.now() > end) return;
      this.#coming.delete(tile);
      if (!tile.engineData?.scene || !tile.traversal?.used || visibleTiles.has(tile) || this.#slots.has(tile) || this.taken > ROOM - 60) continue;
      if (this.#put(tile)) { this.hidden.add(tile); left--; }
    }
    for (const [tile, what] of this.#again) { if (left-- <= 0 || performance.now() > end) return; this.#again.delete(tile); this.#redo(tile, what); }
    for (const tile of this.#better) { if (left-- <= 0 || performance.now() > end) return; this.#better.delete(tile); this.#photos(tile); }
  }

  /** The camera is somewhere else all of a sudden, or tumbles: hundreds of tiles are needed in one picture, and that would make it stand still. So coarse ones stand in for them, each for many, wherever
   *  nothing is in the picture yet, and the fine ones take their places a few at a time. */
  #standIn(need) {
    const { there } = this.swaps, over = new Set(), stand = new Set();
    for (const t of there) for (let p = t.parent; p && !over.has(p); p = p.parent) over.add(p); // these have something finer in the picture already
    for (const t of need) {
      let best = null;
      for (let p = t.parent, k = 0; p && k < 4 && !over.has(p) && !there.has(p); p = p.parent) if (p.engineData?.scene) { best = p; k++; }
      if (best) stand.add(best);
    }
    for (const t of stand) { let above = false; for (let p = t.parent; p && !above; p = p.parent) above = stand.has(p); if (above) stand.delete(t); }
    let some = false;
    for (const t of stand) { if (!this.#slots.has(t)) { if (!this.#put(t)) continue; this.hidden.add(t); } some = this.swaps.stand(t) || some; }
    if (some) this.swaps.settle();
    return some;
  }

  /** How many slots are in the picture. */
  get used() { return this.taken - this.hidden.size + this.#late.size; }

  disposeTile(tile) { this.#coming.delete(tile); this.#better.delete(tile); const a = this.#again.get(tile); if (a) { this.#again.delete(tile); a.done(a.meshes); } this.#late.delete(tile); tile.engineData.scene?.traverse((m) => m.isMesh && this.#google(m)); this.swaps.drop(tile); this.#drop(tile); }

  /** Keeps some slots free for what comes into view next. The others stay filled: a quick look back costs nothing then. */
  tidy(free = 160) { for (const tile of this.hidden) { if (this.taken <= ROOM - free) return; if (!this.swaps.there.has(tile)) this.#drop(tile); } }

  #google(m) { if (m.userData.google) { m.material.dispose(); m.material = m.userData.google; m.userData.google = null; } }

  #photo(texture, layer, panes = null) {
    const { gl, renderer, copy } = this, was = renderer.getRenderTarget(), u = copy.material.uniforms, glass = panes && data(panes, SIZE, SIZE, RedFormat, UnsignedByteType);
    u.pic.value = texture;
    u.panes.value = glass;
    u.paned.value = glass ? 1 : 0;
    u.grid.value.set(texture.image.width, texture.image.height);
    renderer.setRenderTarget(this.arrayTarget, layer);
    copy.render(renderer);
    renderer.setRenderTarget(was);
    u.pic.value = u.panes.value = null;
    glass?.dispose();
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
