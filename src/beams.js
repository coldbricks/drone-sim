// Straight lines of light: the beam that cuts, and what a rod out of orbit leaves in the air it came through. Each is a strip that always faces the camera, laid over the dust like everything else that glows (fire.js).
import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';
import { rested } from './dust.js';

const MOST = 8;

export class Beams extends Mesh {
  next = 0;
  last = -Infinity;
  #named = new Map();

  /** shared, before, over: see fire.js. */
  constructor(shared, { before, over }) {
    const g = new InstancedBufferGeometry(), a = () => new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage);
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    for (const k of ['from', 'to', 'kind']) g.setAttribute(k, a());
    g.instanceCount = 0;
    super(g, new ShaderMaterial({ uniforms: { ...shared }, ...over,
      vertexShader: /* glsl */`
        attribute vec4 from, to, kind; uniform float clock; varying vec4 at; varying vec3 tint; varying float age; // from: one end, and since when, to: the other, and how long it takes to fade, 0 as long as it is told to shine. kind: how wide, and its color
        void main() {
          gl_Position = vec4(2., 2., 2., 1.); age = clock - from.w; if (to.w > 0. && (age < 0. || age > to.w)) return;
          vec4 a = modelViewMatrix * vec4(from.xyz, 1.), b = modelViewMatrix * vec4(to.xyz, 1.); const float NEAR = -.35; if (a.z > NEAR && b.z > NEAR) return;
          if (a.z > NEAR) a = mix(b, a, (NEAR - b.z) / (a.z - b.z)); else if (b.z > NEAR) b = mix(a, b, (NEAR - a.z) / (b.z - a.z));
          float fade = to.w > 0. ? max(0., 1. - age / to.w) : 1.; vec4 m = mix(a, b, position.y); vec3 side = normalize(cross(b.xyz - a.xyz, m.xyz)); float wide = clamp(kind.x * (to.w > 0. ? 1. + 1.6 * (1. - fade) : 1.), .0022 * -m.z, .008 * -m.z) * 7.;
          m.xyz += side * position.x * wide; at = vec4(position.x, position.y * length(to.xyz - from.xyz), -m.z, fade * fade); tint = kind.yzw; gl_Position = projectionMatrix * m;
        }`,
      fragmentShader: /* glsl */`${before} varying vec4 at; varying vec3 tint; varying float age;
        void main() {
          float x = abs(at.x) * 7., core = exp(-x * x * 2.2), halo = .16 * exp(-x * 1.15) * (1. - abs(at.x)), hum = 1. + .10 * sin(at.y * 1.7 - age * 210.) + .07 * sin(at.y * .43 + age * 91.);
          vec3 c = (tint * 11. * core + vec3(1.) * 16. * exp(-x * x * 7.) + tint * 7. * halo) * hum * at.w * seen(at.z * .975);
          gl_FragColor = burns(c, 0.);
        }` }));
    this.frustumCulled = false;
    this.renderOrder = 4;
  }

  /** One that shines, or fades away in `long` seconds. a, b: its ends, in the frame of the smashing, wide: in meters, color: red, green and blue. name: that one is moved as long as it is told to shine. */
  put(a, b, { wide = 0.12, color = [1, 0.3, 0.1], long = 0, clock = 0, name = null }) {
    const { from, to, kind } = this.geometry.attributes;
    let i = name === null ? undefined : this.#named.get(name);
    const since = i === undefined ? clock + rested.s : from.getW(i);
    if (i === undefined) { const held = new Set(this.#named.values()); do { i = this.next; this.next = (this.next + 1) % MOST; } while (held.has(i)); }
    if (name !== null) this.#named.set(name, i);
    from.setXYZW(i, ...a, since);
    to.setXYZW(i, ...b, long);
    kind.setXYZW(i, wide, ...color);
    for (const k of [from, to, kind]) k.needsUpdate = true;
    this.geometry.instanceCount = Math.max(this.geometry.instanceCount, i + 1);
    this.last = Math.max(this.last, clock + rested.s + long);
  }

  /** It is switched off: a last glow, and it is gone. */
  off(name, clock = 0) {
    const i = this.#named.get(name);
    if (i === undefined) return;
    const { from, to } = this.geometry.attributes;
    this.#named.delete(name);
    from.setW(i, clock + rested.s);
    to.setW(i, 0.22);
    from.needsUpdate = to.needsUpdate = true;
    this.last = Math.max(this.last, clock + rested.s + 0.22);
  }

  get shines() { return this.#named.size > 0; }
  /** Is any of them still there? */
  busy(clock) { return this.#named.size > 0 || clock < this.last; }
  clear() { this.geometry.instanceCount = this.next = 0; this.last = -Infinity; this.#named.clear(); this.geometry.attributes.to.array.fill(0); this.geometry.attributes.from.array.fill(1e9); }
}
