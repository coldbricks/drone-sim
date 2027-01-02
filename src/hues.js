// What color the walls of a house have in Google's picture, so that ours get the same. All of it stays on the graphics card: it looks at the four sides of the house without any light on them, and what most of a wall
// is like ends up as one dot of a tiny picture. blocks.js colors the boards with it.
import { Color, FloatType, HalfFloatType, Matrix4, Mesh, NearestFilter, OrthographicCamera, PlaneGeometry, RGBAFormat, Scene, ShaderMaterial, WebGLRenderTarget } from 'three';

export const MOST = 1024; // so many houses at most
const WIDE = 48, HIGH = 16; // dots of one wall

export class Hues {
  #sides = new WebGLRenderTarget(4 * WIDE, HIGH, { type: HalfFloatType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter });
  #known = new Map(); // id of a house -> which dot
  #next = 0;
  #cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  #m = new Matrix4();

  /** more: how much brighter than in the picture they are. */
  constructor(renderer, more = 1.22) {
    this.renderer = renderer;
    this.target = new WebGLRenderTarget(MOST, 1, { type: FloatType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false });
    this.#cam.matrixAutoUpdate = false;
    this.flat = new Scene();
    this.flat.add(new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { sides: { value: this.#sides.texture } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `uniform sampler2D sides;
      void main() { // windows are dark, so what counts is the brighter part of a wall, but not what shines, and no bushes
        float n = 0., mean = 0., w = 0., w1 = 0.; vec3 sum = vec3(0.), sum1 = vec3(0.); const vec3 L = vec3(.3, .59, .11);
        for (int j = 0; j < ${HIGH}; j++) for (int i = 0; i < ${4 * WIDE}; i++) { vec4 t = texelFetch(sides, ivec2(i, j), 0); if (t.a > .5) { n++; mean += min(dot(t.rgb, L), 1.); } }
        mean /= max(n, 1.);
        for (int j = 0; j < ${HIGH}; j++) for (int i = 0; i < ${4 * WIDE}; i++) { vec4 t = texelFetch(sides, ivec2(i, j), 0); if (t.a > .5) { float l = dot(t.rgb, L) / max(mean, .001), k = smoothstep(.7, 1.05, l) * (1. - smoothstep(2., 3.2, l)) * (t.g > 1.07 * max(t.r, t.b) ? .1 : 1.); sum += k * t.rgb; w += k;
          float r = smoothstep(1.1, 1.35, t.r / max(t.g, .001)) * smoothstep(.85, 1.1, t.r / max(t.b, .001)) * smoothstep(.45, .8, l) * (1. - smoothstep(2., 3.2, l)); sum1 += r * t.rgb; w1 += r; } }
        float red = smoothstep(.12, .25, w1 / max(n, 1.)); sum = mix(sum, sum1, red); w = mix(w, w1, red); // nothing but brick and brown stone is that red: then what lies in the shade, blue from the sky, has no say
        gl_FragColor = n > ${(0.12 * 4 * WIDE * HIGH).toFixed(1)} && w > 8. ? vec4(clamp(sum / w * ${more.toFixed(2)}, .03, .86), 1.) : vec4(0.);
      }` })));
    this.flat.children[0].frustumCulled = false;
  }

  /** Has the card translate it now. In flight that would stop the picture. */
  warm() { const { renderer } = this, was = renderer.getRenderTarget(); renderer.setRenderTarget(this.target); renderer.compile(this.flat, this.#cam); renderer.setRenderTarget(was); }

  get texture() { return this.target.texture; }

  /** The dot of a house, or -1 when nobody has looked at it yet. */
  of(id) { return this.#known.get(id) ?? -1; }

  /** Looks at a house. frame: the matrix of the frame it is counted in. box: { x, y, z: the middle of its floor, turn, lo: [x, z], hi: [x, z] in its own measure, high: up to where its walls go }. shoot(target, camera): draws the place without any light, see terrain.js. */
  take(id, frame, { x, y, z, turn, lo, hi, high }, shoot) {
    if (this.#known.has(id)) return this.#known.get(id);
    const { renderer, target } = this, sides = this.#sides, cam = this.#cam, c = Math.cos(turn), s = Math.sin(turn), dot = this.#next++ % MOST, was = renderer.getRenderTarget();
    for (const [k, d] of this.#known) if (d === dot) this.#known.delete(k);
    sides.scissorTest = target.scissorTest = true;
    [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([u, v], i) => {
      const out = u ? (u > 0 ? hi[0] : -lo[0]) : v > 0 ? hi[1] : -lo[1], deep = u ? hi[0] - lo[0] : hi[1] - lo[1], mid = u ? (lo[1] + hi[1]) / 2 : (lo[0] + hi[0]) / 2, wide = Math.max(1.5, Math.min(12, (u ? hi[1] - lo[1] : hi[0] - lo[0]) / 2 - 0.5)); // of a large one only a part of some floors, or its windows and its walls would be one gray
      const a = u * (out + 1.1) + (u ? 0 : mid), b = v * (out + 1.1) + (u ? mid : 0), dx = u * c + v * s, dz = -u * s + v * c; // a meter in front of that wall, and the way out of it
      cam.left = -wide; cam.right = wide; cam.bottom = high > 14 ? 0.4 * high : 0.5; cam.top = high > 14 ? cam.bottom + 8 : Math.max(1.6, high - 0.3); cam.near = 0; cam.far = 1.1 + 0.5 * deep;
      cam.updateProjectionMatrix();
      cam.matrixWorld.multiplyMatrices(frame, this.#m.set(dz, 0, dx, x + a * c + b * s, 0, 1, 0, y, -dx, 0, dz, z - a * s + b * c, 0, 0, 0, 1));
      cam.matrix.copy(cam.matrixWorld);
      cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      sides.viewport.set(i * WIDE, 0, WIDE, HIGH);
      sides.scissor.copy(sides.viewport);
      shoot(sides, cam);
    });
    target.viewport.set(dot, 0, 1, 1);
    target.scissor.copy(target.viewport);
    renderer.setRenderTarget(target);
    renderer.render(this.flat, cam);
    renderer.setRenderTarget(was);
    this.#known.set(id, dot);
    return dot;
  }

  /** A color somebody knows without looking: red, green, blue, linear. */
  set(id, [r, g, b]) {
    const { renderer, target } = this, was = renderer.getRenderTarget(), old = renderer.getClearColor(new Color()), alpha = renderer.getClearAlpha(), dot = this.#known.get(id) ?? this.#next++ % MOST;
    for (const [k, d] of this.#known) if (d === dot) this.#known.delete(k);
    target.scissorTest = true;
    target.scissor.set(dot, 0, 1, 1);
    renderer.setRenderTarget(target);
    renderer.setClearColor(new Color().setRGB(r, g, b), 1);
    renderer.clear(true, false, false);
    renderer.setClearColor(old, alpha);
    renderer.setRenderTarget(was);
    this.#known.set(id, dot);
    return dot;
  }

  /** Another place: nothing of that is needed anymore. */
  clear() { this.#known.clear(); }
}
