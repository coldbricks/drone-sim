// What color a tree has does not change anymore once the physics looks at another place, although the picture from above that it came from is gone then (goods.js). So every piece of a crown gets a dot of a small
// picture that keeps it. All of it stays on the graphics card.
import { BufferAttribute, BufferGeometry, HalfFloatType, NearestFilter, OrthographicCamera, Points, RGBAFormat, Scene, ShaderMaterial, WebGLRenderTarget } from 'three';
import { DYED } from './goods.js';
import { SEEN } from './grow.js';
import { LEAF } from './kit.js';

const WIDE = 256, MOST = WIDE * WIDE;

export class Dyes {
  #next = 0;
  #cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  /** crowns: the picture from above and its box, see goods.js. */
  constructor(renderer, crowns) {
    this.renderer = renderer;
    this.target = new WebGLRenderTarget(WIDE, WIDE, { type: HalfFloatType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false });
    this.points = new Points(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(3), 3)), new ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: crowns, vertexShader: `${DYED}\nvarying vec3 dye; void main() { dye = dyed(position.xy); int k = int(position.z); gl_Position = vec4((vec2(k & ${WIDE - 1}, k / ${WIDE}) + .5) / ${WIDE / 2}. - 1., 0., 1.); gl_PointSize = 1.; }`, fragmentShader: 'varying vec3 dye; void main() { gl_FragColor = vec4(dye, 1.); }' }));
    this.points.frustumCulled = false;
    this.scene = new Scene();
    this.scene.add(this.points);
  }

  /** Has the card translate it now. In flight that would stop the picture. */
  warm() { const { renderer } = this, was = renderer.getRenderTarget(); renderer.setRenderTarget(this.target); renderer.compile(this.scene, this.#cam); renderer.setRenderTarget(was); }

  get texture() { return this.target.texture; }

  /** The leaves among some pieces get theirs, as far as they have none yet. L: sixteen numbers per piece, from: the first one, n: how many, site: where all of it stands. */
  give(L, from, n, [x, , z]) { const all = []; for (let k = from; k < from + n; k++) if (L[16 * k + 3] === LEAF && L[16 * k + 15] === SEEN) all.push(k); this.take(all.flatMap((k) => [x + L[16 * k + 4], z + L[16 * k + 6]])).forEach((v, j) => { L[16 * all[j] + 15] = v; }); }

  /** Looks up the colors at these spots of the frame: [x, z, x, z, ...]. Gives for each the number that says where it is from now on. The oldest ones are written over when there are too many. */
  take(spots) {
    const n = spots.length / 2, at = new Float32Array(3 * n), out = new Float32Array(n), { renderer, points } = this, was = renderer.getRenderTarget(), auto = renderer.autoClear;
    for (let i = 0; i < n; i++) { const k = this.#next++ % MOST; at.set([spots[2 * i], spots[2 * i + 1], k], 3 * i); out[i] = -1 - k; }
    if (!n) return out;
    points.geometry.dispose();
    points.geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(at, 3));
    renderer.autoClear = false;
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.#cam);
    renderer.setRenderTarget(was);
    renderer.autoClear = auto;
    return out;
  }
}
