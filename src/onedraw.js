// All map tiles in one draw call instead of hundreds. The library's plugin does the packing; it has no mipmaps ("extremely slow", because
// WebGL can only build them for the whole stack of pictures at once). Here each picture gets its own small copies as it arrives, by blitting,
// so distant buildings stay calm instead of shimmering.
import { BufferAttribute, BufferGeometry, LinearMipmapLinearFilter, MeshBasicMaterial, NoBlending, ShaderMaterial, Sphere, Vector2, Vector3, WebGLArrayRenderTarget } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { BatchedTilesPlugin } from '3d-tiles-renderer/plugins';

const SIZE = 512, LEVELS = Math.log2(SIZE) + 1, ROOM = 1024; // the most Chrome takes in one texture (measured on the 5090: 1 GB per level). About 530 are on screen at once.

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

export class OneDraw extends BatchedTilesPlugin {
  hidden = new Set(); // tiles out of view, the longest hidden first. They keep their slot for a quick look back.

  /** light: gives the material and hears about changes; face(geometry, up, deep): works out which way surfaces face, elsewhere. */
  constructor(renderer, light, face) {
    super({ renderer, instanceCount: ROOM, vertexCount: 7500, indexCount: 14500, maxInstanceCount: ROOM, discardOriginalContent: false, textureSize: SIZE, material: new MeshBasicMaterial() });
    this.light = light;
    this.face = face;
    const gl = this.gl = renderer.getContext();
    this.copy = new FullScreenQuad(new ShaderMaterial({ uniforms: { pic: { value: null }, grid: { value: new Vector2() }, sharp: { value: 0.25 } }, vertexShader: 'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: COPY, depthTest: false, depthWrite: false, blending: NoBlending }));
    this.from = gl.createFramebuffer();
    this.to = gl.createFramebuffer();
  }

  async processTileModel(scene, tile) {
    const meshes = [], up = new Vector3();
    scene.updateMatrixWorld(true); // still in Google's own frame, with the middle of the Earth at zero
    scene.traverse((m) => m.isMesh && meshes.push(m));
    await Promise.all(meshes.map(async (m) => {
      const g = m.geometry;
      g.computeBoundingSphere();
      this.tiles.ellipsoid.getPositionToNormal(up.copy(g.boundingSphere.center).applyMatrix4(m.matrixWorld), up).transformDirection(m.matrixWorld.clone().invert());
      const r = await this.face(g, up.toArray(), 0.5 * tile.geometricError), n = new BufferGeometry();
      n.setAttribute('position', new BufferAttribute(r.position, 3));
      n.setAttribute('uv', new BufferAttribute(r.uv, 2));
      n.setAttribute('facing', new BufferAttribute(r.normal, 4, true));
      n.setIndex(new BufferAttribute(r.index, 1));
      n.boundingSphere = new Sphere(new Vector3(...r.ball), r.ball[3]);
      m.geometry = n;
      g.dispose();
    }));
  }

  /** Nine of ten tiles fit into a slot of 5600 corners, bigger ones get what they need, so there is a third more space than that. Freed slots
   *  go to the tile that wastes the least, and the buffer never has to grow or be repacked in flight: that stopped the picture for 60 ms. */
  initBatchedMesh(mesh) {
    if (this.batchedMesh) return;
    super.initBatchedMesh(mesh);
    this.vertexCount = 5600;
    this.indexCount = 10700;
    const b = this.batchedMesh, free = b._freeGeometryIds;
    b.material.dispose();
    b.material = this.light.gapped ? this.light.stackHoles : this.light.stack;
    b.findFreeId = (geometry, vertices, indices) => {
      let best = -1, waste = Infinity;
      free.forEach((id, i) => {
        const r = b.getGeometryRangeAt(id), w = r.reservedVertexCount - vertices;
        if (w >= 0 && r.reservedIndexCount >= indices && w < waste) { best = i; waste = w; }
      });
      return best < 0 ? -1 : free.splice(best, 1)[0];
    };
    // three copies the corners one number at a time and fills the rest of the slot with zeros nobody looks at. Whole blocks are many times faster.
    b.setGeometryAt = (id, g) => {
      const r = b._geometryInfo[id], { attributes, index } = b.geometry, from = g.index.array, to = index.array, n = from.length, at = r.indexStart, v = r.vertexStart;
      if (n > r.reservedIndexCount || g.attributes.position.count > r.reservedVertexCount) throw new Error('This tile does not fit its slot');
      for (const name in attributes) { const a = attributes[name], s = g.attributes[name]; a.array.set(s.array, v * a.itemSize); a.needsUpdate = true; a.addUpdateRange(v * a.itemSize, s.array.length); }
      for (let i = 0; i < n; i++) to[at + i] = v + from[i];
      index.needsUpdate = true;
      index.addUpdateRange(at, n);
      Object.assign(r, { vertexCount: g.attributes.position.count, indexCount: n, start: at, count: n, boundingBox: null, boundingSphere: g.boundingSphere?.clone() ?? null });
      b._visibilityChanged = true;
      return id;
    };
  }

  initTextureArray(mesh) {
    const like = mesh.material.map;
    if (this.arrayTarget || !like) return;
    const target = this.arrayTarget = new WebGLArrayRenderTarget(SIZE, SIZE, ROOM, { depthBuffer: false });
    Object.assign(target.texture, { colorSpace: like.colorSpace, wrapS: like.wrapS, wrapT: like.wrapT, magFilter: like.magFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: false, anisotropy: 16,
      mipmaps: Array.from({ length: LEVELS }, () => ({})) });
    this.renderer.initRenderTarget(target);
    this.light.map.value = target.texture;
  }

  setTileVisible(tile, visible) {
    this.hidden.delete(tile);
    if (!visible) this.hidden.add(tile);
    this.light.changed();
    return super.setTileVisible(tile, visible);
  }

  disposeTile(tile) { this.hidden.delete(tile); tile.engineData.scene?.traverse((m) => m.isMesh && this.#google(m)); super.disposeTile(tile); }

  /** Keeps some slots free for what comes into view next. The others stay filled: a quick look back costs nothing then. */
  tidy(free = 160) {
    let over = (this.batchedMesh?.instanceCount ?? 0) - (ROOM - free);
    for (const tile of this.hidden) {
      if (over <= 0) return;
      over -= this.getTileBatchIds(tile)?.length ?? 0;
      this.hidden.delete(tile);
      this.removeSceneFromBatchedMesh(tile);
    }
  }

  /** Are there slots for all parts of this tile? If need be those of tiles that have long been out of view. Packing the whole stack anew would stop the picture. */
  #room(scene) {
    const b = this.batchedMesh, taken = new Set();
    if (!b) return true;
    let corners = b.unusedVertexCount, sides = b.unusedIndexCount, all = true;
    scene.traverse((m) => {
      if (!m.isMesh || !all) return;
      const v = Math.max(this.vertexCount, m.geometry.attributes.position.count), i = Math.max(this.indexCount, m.geometry.index.count);
      const fits = (id) => !taken.has(id) && b._geometryInfo[id].reservedVertexCount >= v && b._geometryInfo[id].reservedIndexCount >= i;
      let slot = b._freeGeometryIds.find(fits);
      if (slot === undefined && corners >= v && sides >= i) { corners -= v; sides -= i; return; }
      if (slot === undefined) for (const tile of this.hidden) {
        slot = this.getTileBatchIds(tile)?.map((id) => b.getGeometryIdAt(id)).find(fits);
        if (slot !== undefined) { this.hidden.delete(tile); this.removeSceneFromBatchedMesh(tile); break; }
      }
      if (slot === undefined) all = false; else taken.add(slot);
    });
    return all;
  }

  #google(m) { if (m.userData.google) { m.material.dispose(); m.material = m.userData.google; m.userData.google = null; } }

  expandArrayTargetIfNeeded() {} // it has its full size from the start

  /** When the stack is full a tile is drawn on its own. Then it needs a material of its own that knows the light. */
  addSceneToBatchedMesh(scene, tile) {
    scene.traverse((m) => { if (!m.isMesh) return; this.#google(m); m.material.color.set(0xffffff); });
    if (this.batchedMesh?.instanceCount > ROOM - 8) this.tidy(16);
    if (this.getTileBatchIds(tile) || this.#room(scene)) super.addSceneToBatchedMesh(scene, tile);
    if (!this.getTileBatchIds(tile)) scene.traverse((m) => { if (m.isMesh && m.material.map) { m.userData.google = m.material; m.material = this.light.single(m.material.map); } });
  }

  assignTextureToLayer(texture, layer) {
    if (!this.arrayTarget) return;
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
