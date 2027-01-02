// How high everything stands around a spot: one number for every so many centimeters, seen from straight above. The graphics card takes that
// picture and hands it over when it is ready, so nothing has to wait for it. With it one finds level ground, and what is smashed falls on it.
import { DataTexture, DoubleSide, FloatType, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, NearestFilter, OrthographicCamera, RGBAFormat, RedFormat, ShaderMaterial, Vector4, WebGLRenderTarget } from 'three';
import { readback } from './readback.js';

export const NONE = -1e6; // nothing there
const UP = 600, STEEP = 2.6; // meters from the lowest to the highest spot under a building that its concrete still levels

/** The numbers themselves, in rows from north to south. x, z: the middle. half: how far it reaches. */
export class Ground {
  constructor(y, n, x, z, half) { Object.assign(this, { y, n, x, z, half, cell: 2 * half / n }); }

  holds(x, z, room = 0) { return Math.abs(x - this.x) < this.half - room && Math.abs(z - this.z) < this.half - room; }

  /** The height at a spot, NONE outside and where nothing is. */
  at(x, z) {
    const { n, cell, y } = this, a = (x - this.x + this.half) / cell - 0.5, b = (z - this.z + this.half) / cell - 0.5, i = Math.floor(a), j = Math.floor(b);
    if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return NONE;
    const o = j * n + i, p = y[o], q = y[o + 1], r = y[o + n], s = y[o + n + 1], u = a - i, v = b - j;
    if (p === NONE || q === NONE || r === NONE || s === NONE) return Math.max(p, q, r, s);
    return (p * (1 - u) + q * u) * (1 - v) + (r * (1 - u) + s * u) * v;
  }

  /** Where a look from [x, y, z] along [x, y, z] meets it: how far away, or null. */
  meet(from, dir, far) {
    let last = 0;
    for (let t = 0; t < far; t += this.cell * 0.7) {
      const h = this.at(from[0] + dir[0] * t, from[2] + dir[2] * t);
      if (h !== NONE && from[1] + dir[1] * t < h) { // it is in between: halve that a few times
        let a = last, b = t;
        for (let i = 0; i < 7; i++) { const m = (a + b) / 2; if (from[1] + dir[1] * m < this.at(from[0] + dir[0] * m, from[2] + dir[2] * m)) b = m; else a = m; }
        return b;
      }
      last = t;
    }
    return null;
  }

  /** The lowest and the highest spot of a rectangle, or null where too much is missing. Lamp posts and wires do not count: the highest three of a hundred are left out. */
  level(x, z, w, d, turn, step = 0.5) {
    const c = Math.cos(turn), s = Math.sin(turn), nx = Math.max(3, Math.ceil(w / step)), nz = Math.max(3, Math.ceil(d / step)), all = new Float32Array((nx + 1) * (nz + 1));
    let k = 0;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const a = (i / nx - 0.5) * w, b = (j / nz - 0.5) * d, h = this.at(x + a * c + b * s, z - a * s + b * c); if (h !== NONE) all[k++] = h; }
    if (k < all.length * 0.9) return null;
    const kept = all.subarray(0, k).sort();
    return { low: kept[Math.floor(k * 0.01)], high: kept[Math.min(k - 1, Math.floor(k * 0.97))] };
  }

  /** Level ground for something of the size pad ([w, d]): the spot itself, or the closest one around it. It faces `from`. sites: what stands there already, as { x, z, half }. Null if there is none. */
  spot([w, d], at, from, sites = [], wide = 48) {
    const half = Math.max(w, d) / 2, free = from[1] > at[1] + 45 ? 0 : half + 7;
    const look = (x, z, step) => {
      const turn = Math.atan2(from[0] - x, from[2] - z);
      if (Math.hypot(from[0] - x, from[2] - z) < free || sites.some((b) => Math.hypot(b.x - x, b.z - z) < b.half + half + 1.5)) return null;
      const l = this.level(x, z, w, d, turn, step);
      return l && l.high - l.low <= STEEP ? { at: [x, l.high, z], turn, low: l.low } : null;
    };
    const here = look(at[0], at[2], 0.5);
    if (here) return here;
    for (let r = 2; r <= wide; r += r < 12 ? 2 : 4) {
      let best = null;
      for (let k = 0, n = Math.ceil(r * 1.6) + 6; k < n; k++) { const a = 2 * Math.PI * k / n, s = look(at[0] + r * Math.cos(a), at[2] + r * Math.sin(a), 1.5); if (s && (!best || s.at[1] - s.low < best.at[1] - best.low)) best = s; }
      const s = best && look(best.at[0], best.at[2], 0.5);
      if (s) return { ...s, moved: r };
    }
    return null;
  }
}

/** Takes these pictures. */
export class Terrain {
  #spare = new Map(); // targets that nobody uses right now, by size: a new one every time costs more than it holds
  #cam = new OrthographicCamera();
  #m = new Matrix4();

  /** hide: gives what does not belong to the ground. vertex: how Google's tiles are put in place. */
  constructor(renderer, scene, hide, vertex) {
    Object.assign(this, { renderer, scene, hide });
    this.#cam.matrixAutoUpdate = this.#cam.matrixWorldAutoUpdate = false;
    this.height = new ShaderMaterial({ side: DoubleSide, defines: { CAST: 1 }, uniforms: { level: { value: new Vector4() }, bald: { value: 0 } }, vertexShader: vertex,
      fragmentShader: 'uniform vec4 level; varying vec3 way; void main() { gl_FragColor = vec4(dot(cameraPosition + way, level.xyz) + level.w + 5000., 0., 0., 1.); }' });
  }

  /** From straight above, into a target, with one material for everything. */
  #shoot(target, material, frame, [x, y, z], half) {
    const cam = this.#cam;
    cam.left = cam.bottom = -half;
    cam.right = cam.top = half;
    cam.near = 1;
    cam.far = 2 * UP;
    cam.updateProjectionMatrix();
    cam.matrixWorld.multiplyMatrices(frame, this.#m.set(1, 0, 0, x, 0, 0, 1, y + UP, 0, -1, 0, z, 0, 0, 0, 1)); // looks down, north is up
    cam.matrix.copy(cam.matrixWorld);
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    this.#draw(target, material, cam);
  }

  #draw(target, material, cam) {
    const { renderer, scene } = this, hide = this.hide(), was = hide.map((o) => o.visible), before = renderer.getRenderTarget(), over = scene.overrideMaterial;
    hide.forEach((o) => { o.visible = false; });
    scene.overrideMaterial = material;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setClearColor(0, 1);
    renderer.setRenderTarget(before);
    scene.overrideMaterial = over;
    hide.forEach((o, i) => { o.visible = was[i]; });
  }

  /** What color everything has there, for the graphics card only: rows from south to north, 0 where nobody knows. ground: heights of the bare ground as raw() gives them; then only what lies on it is in the picture, and further up in its mipmaps
   *  the gaps close from all sides. light: draws the tiles without any light (bare() in light.js), only: how, see there. */
  colors(frame, at, half, n, light, ground = null, only = ground ? 1 : 0) {
    const target = new WebGLRenderTarget(n, n, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true }), side = ground && Math.sqrt(ground.length), map = ground && new DataTexture(ground, side, side, RedFormat, FloatType);
    if (map) map.needsUpdate = true;
    this.#shoot(target, light.bare({ level: this.#level(frame, new Vector4()), only, ground: map, size: n }), frame, at, half);
    map?.dispose();
    return target;
  }

  /** What the walls there are like without any light, through some camera: whatever stands upright, so a white roof does not count as a white wall. For the graphics card only. */
  plain(target, cam, light, only = 2) { this.#draw(target, light.bare({ level: new Vector4(), only, size: 1 }), cam); }

  /** How to get from a spot of the scene to its height in a frame. */
  #level({ elements: e }, out) { return out.set(e[4], e[5], e[6], -(e[4] * e[12] + e[5] * e[13] + e[6] * e[14])); }

  /** The numbers as they come: rows from south to north, 5000 added, 0 where nothing is. bald: without trees, which only works on the map without Google. */
  async raw(frame, at, half, n, bald = false) {
    const { renderer, height } = this, target = this.#spare.get(n) ?? new WebGLRenderTarget(n, n, { type: FloatType, format: RedFormat, minFilter: NearestFilter, magFilter: NearestFilter });
    this.#spare.delete(n); // nobody else draws on it until it has been read
    this.#level(frame, height.uniforms.level.value);
    height.uniforms.bald.value = bald ? 1 : 0;
    this.#shoot(target, height, frame, at, half);
    try { return await readback(renderer, target, new Float32Array(n * n)); } finally { if (this.#spare.has(n)) target.dispose(); else this.#spare.set(n, target); }
  }

  /** frame: the matrix of the frame heights are counted in. [x, y, z]: the middle in that frame, half: how far it reaches, n: how many numbers along a side. */
  async take(frame, [x, y, z], half, n) {
    const px = await this.raw(frame, [x, y, z], half, n), out = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const h = px[(n - 1 - j) * n + i]; out[j * n + i] = h > 0 ? h - 5000 : NONE; } // the picture begins at the bottom, south
    return new Ground(out, n, x, z, half);
  }
}
