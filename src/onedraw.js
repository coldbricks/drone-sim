// All map tiles in one draw call instead of hundreds. The library's plugin does the packing; it has no mipmaps ("extremely slow", because
// WebGL can only build them for the whole stack of pictures at once). Here each picture gets its own small copies as it arrives, by blitting,
// so distant buildings stay calm instead of shimmering.
import { DoubleSide, LinearMipmapLinearFilter, MeshBasicMaterial, WebGLArrayRenderTarget } from 'three';
import { BatchedTilesPlugin } from '3d-tiles-renderer/plugins';

const SIZE = 512, LEVELS = Math.log2(SIZE) + 1, ROOM = 1024; // the most Chrome takes in one texture (measured on the 5090: 1 GB per level). About 530 are on screen at once.

export class OneDraw extends BatchedTilesPlugin {
  hidden = new Set(); // tiles out of view, the longest hidden first. They keep their slot for a quick look back.

  constructor(renderer) {
    super({ renderer, instanceCount: ROOM, vertexCount: 5000, indexCount: 10500, maxInstanceCount: ROOM, discardOriginalContent: false, textureSize: SIZE, material: new MeshBasicMaterial({ side: DoubleSide }) });
    const gl = this.gl = renderer.getContext();
    this.from = gl.createFramebuffer();
    this.to = gl.createFramebuffer();
  }

  /** Nine of ten tiles fit the slot size above, bigger ones get what they need. Freed slots go to the tile that wastes the least, so the
   *  buffer never has to grow or be repacked in flight: that stopped the picture for 60 ms. */
  initBatchedMesh(mesh) {
    if (this.batchedMesh) return;
    super.initBatchedMesh(mesh);
    const b = this.batchedMesh, free = b._freeGeometryIds;
    b.findFreeId = (geometry, vertices, indices) => {
      let best = -1, waste = Infinity;
      free.forEach((id, i) => {
        const r = b.getGeometryRangeAt(id), w = r.reservedVertexCount - vertices;
        if (w >= 0 && r.reservedIndexCount >= indices && w < waste) { best = i; waste = w; }
      });
      return best < 0 ? -1 : free.splice(best, 1)[0];
    };
  }

  initTextureArray(mesh) {
    const like = mesh.material.map;
    if (this.arrayTarget || !like) return;
    const target = this.arrayTarget = new WebGLArrayRenderTarget(SIZE, SIZE, ROOM, { depthBuffer: false });
    Object.assign(target.texture, { colorSpace: like.colorSpace, wrapS: like.wrapS, wrapT: like.wrapT, magFilter: like.magFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: false, anisotropy: 8,
      mipmaps: Array.from({ length: LEVELS }, () => ({})) });
    this.renderer.initRenderTarget(target);
    this.batchedMesh.material.map = target.texture;
  }

  setTileVisible(tile, visible) {
    this.hidden.delete(tile);
    if (!visible) this.hidden.add(tile);
    return super.setTileVisible(tile, visible);
  }

  disposeTile(tile) { this.hidden.delete(tile); super.disposeTile(tile); }

  /** Keeps enough slots free for what comes into view next. */
  tidy(free = 330) {
    let over = (this.batchedMesh?.instanceCount ?? 0) - (ROOM - free);
    for (const tile of this.hidden) {
      if (over <= 0) return;
      over -= this.getTileBatchIds(tile)?.length ?? 0;
      this.hidden.delete(tile);
      this.removeSceneFromBatchedMesh(tile);
    }
  }

  expandArrayTargetIfNeeded() {} // it has its full size from the start

  /** When the stack is full a tile is drawn on its own. Then it needs the light of the day by itself. */
  addSceneToBatchedMesh(scene, tile) {
    scene.traverse((m) => m.isMesh && m.material.color.set(0xffffff));
    super.addSceneToBatchedMesh(scene, tile);
    if (!this.getTileBatchIds(tile)) scene.traverse((m) => { if (m.isMesh) { m.material.color.copy(this.material.color); m.material.side = DoubleSide; } });
  }

  assignTextureToLayer(texture, layer) {
    super.assignTextureToLayer(texture, layer);
    if (!this.arrayTarget) return;
    const { gl, renderer } = this, stack = renderer.properties.get(this.arrayTarget.texture).__webglTexture;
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
