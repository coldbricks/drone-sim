// Smoke that hangs in the sky: what a rocket leaves behind, and what trails after something that falls and burns. Every puff only knows where, when and how fast it began, and the graphics card works out the rest, so thousands of them cost
// next to nothing. They look right from every side, also for whoever fired the rocket and looks right along its smoke. Drawn in the layer of fire.js.
import { DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, Mesh, ShaderMaterial } from 'three';
import { rested } from './dust.js';

export const MOST = 7000;
/** What there is: black smoke of burning fuel, white smoke of a rocket, flames, and the mist of fuel or water that runs out. */
export const SMOKE = 0, ROCKET = 1, FLAME = 2, MIST = 3;

export class Puffs extends Mesh {
  next = 0;
  last = 0;
  #sent = 0;

  /** glsl: what the layer of fire.js brings along: { before, noise, over }. */
  constructor(shared, lit, { before, noise, over }) {
    const g = new InstancedBufferGeometry(), a = (n) => new InstancedBufferAttribute(new Float32Array(MOST * n), n).setUsage(DynamicDrawUsage);
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const k of ['from', 'fast', 'kind']) g.setAttribute(k, a(4));
    g.instanceCount = 0;
    super(g, new ShaderMaterial({ uniforms: { ...shared, ...lit }, ...over,
      vertexShader: /* glsl */`
        attribute vec4 from, fast, kind; uniform float clock; varying vec3 at; varying vec4 what; varying float luck; flat varying vec2 sky; // from: where and when, fast: how fast, and chance, kind: how wide at first, how fast it grows, for how long, what it is
        void main() {
          float t = clock - from.w; gl_Position = vec4(2., 2., 2., 1.); if (t < 0. || t > kind.z) return;
          float w = kind.w, k = w > .5 && w < 1.5 ? 3.2 : 1.6, go = (1. - exp(-k * t)) / k, wide = kind.x + kind.y * sqrt(t), turn = fast.w * 6.283 + (fast.w - .5) * .5 * t; luck = fast.w;
          vec3 p = from.xyz + fast.xyz * go + vec3(1.5, w < .5 ? 1.7 : w > 2.5 ? -.6 : .25, .75) * max(0., t - go * k * .5) + min(1.5, .22 * t) * wide * .35 * vec3(sin(luck * 91. + t * .31), sin(luck * 57. + t * .27), cos(luck * 23. + t * .35)); // the wind takes it along
          vec4 m = modelViewMatrix * vec4(p, 1.); if (m.z > -.4) return; float near = clamp((-m.z - .5 * wide) / (1.2 * wide), 0., 1.); // right in front of the lens there is nothing to see
          vec2 s = vec2(position.x * cos(turn) - position.y * sin(turn), position.x * sin(turn) + position.y * cos(turn)); what = vec4(t, t / kind.z, w, near); at = vec3(position.xy, -m.z); sky = vec2(s.y, 0.) * 0. + vec2(sin(turn), cos(turn)); m.xy += s * wide; gl_Position = projectionMatrix * m;
        }`,
      fragmentShader: /* glsl */`${before} ${noise}
        varying vec3 at; varying vec4 what; varying float luck; flat varying vec2 sky; uniform vec3 sunLight, skyLight[9]; uniform float expose, lift;
        void main() {
          vec2 p = at.xy; float r2 = dot(p, p); if (r2 > 1.) discard; float t = what.x, u = what.y, w = what.z, n = rough(p * 1.9 + luck * 41. + vec2(0., -.10 * t)), m = rough(p * 4.6 - luck * 17. - .2 * t), high = p.x * sky.x + p.y * sky.y, bulge = sqrt(max(0., 1. - r2));
          if (w > 1.5 && w < 2.5) { // a flame
            float f = smoothstep(.02, .8, 1. - r2 - 1.15 * (n - .3) - .35 * (m - .4)) * (1. - u) * (1. - u) * smoothstep(0., .05, u + .02); if (f < .004) discard; float h = f * (1.25 - .5 * u); vec3 c = mix(mix(vec3(1.1, .13, .01), vec3(2.6, .8, .07), smoothstep(.1, .5, h)), vec3(4.6, 2.7, .75), smoothstep(.55, 1.05, h)) * min(1.25, h); float a = clamp(h * 1.5, 0., .92) * what.w * seen(at.z); gl_FragColor = heatOn > .5 ? burns(c * a, .35 * a) : vec4(c * a * (.55 + .8 * m), a); return; // what is in front hides what is behind it, or a hundred of them would only be white
          }
          float body = smoothstep(.03, w < .5 ? .7 : .8, 1. - r2 - 1.05 * (n - .33) - .25 * (m - .4)), a = body * smoothstep(0., w > .5 && w < 1.5 ? .012 : .035, u) * pow(1. - u, 1.6) * (w < .5 ? .62 : w < 1.5 ? .36 : .3) * what.w; if (a < .004) discard; a *= seen(at.z);
          float day = clamp(.42 + .42 * high + .3 * bulge + .9 * (n - .5), 0., 1.), fire = (w < .5 ? exp(-t * 4.) : w < 1.5 ? exp(-t * 26.) : 0.); vec3 up = mix(skyLight[0], vec3(dot(skyLight[0], vec3(.2126, .7152, .0722))), .6) * lift;
          vec3 ink = w < .5 ? mix(vec3(.045, .04, .038), vec3(.17, .16, .155), smoothstep(.0, 9., t)) : w < 1.5 ? vec3(.50, .50, .51) : vec3(.72, .74, .76), c = ink * .33 * (up * (.5 + .5 * day) + sunLight * .58 * day * day) * expose + fire * mix(vec3(1.3, .2, .012), vec3(4.4, 2.2, .5), smoothstep(.3, .75, n + .3 * fire)) * (1. - .6 * r2);
          gl_FragColor = heatOn > .5 ? vec4((w < 2.5 ? 300. : 0.) * fire * a, 0., 0., .35 * a) : vec4(c * a, a);
        }` }));
    this.frustumCulled = false;
  }

  /** One more. p, v: where and how fast, wide, grows: how large it is at first, and how fast that gets more, long: for how many seconds, what: see above. ago: it began so many seconds ago. */
  add(p, v, wide, grows, long, what, clock, ago = 0) {
    const { from, fast, kind } = this.geometry.attributes, i = this.next;
    this.next = (i + 1) % MOST;
    if (i >= this.geometry.instanceCount) this.geometry.instanceCount = i + 1;
    from.setXYZW(i, p[0], p[1], p[2], clock + rested.s - ago);
    fast.setXYZW(i, v[0], v[1], v[2], Math.random());
    kind.setXYZW(i, wide, grows, long, what);
    this.last = Math.max(this.last, clock + rested.s + long);
    this.#sent++;
  }

  /** The new ones go to the graphics card, once per picture. */
  send() {
    if (!this.#sent) return;
    const { from, fast, kind } = this.geometry.attributes, n = Math.min(MOST, this.#sent), first = (this.next - n + MOST) % MOST;
    for (const a of [from, fast, kind]) { a.clearUpdateRanges(); if (first + n <= MOST) a.addUpdateRange(4 * first, 4 * n); else { a.addUpdateRange(4 * first, 4 * (MOST - first)); a.addUpdateRange(0, 4 * (first + n - MOST)); } a.needsUpdate = true; }
    this.#sent = 0;
  }

  get busy() { return this.geometry.instanceCount > 0; }
  clear() { this.geometry.instanceCount = this.next = this.last = this.#sent = 0; }
}

/** What lays a trail: it goes from where it was to where it is now, and leaves puffs in between, the same number on every meter no matter how fast the pictures come. */
export class Trail {
  #at = null;
  #rest = 0;
  /** gap: so many meters between two puffs, and so many seconds at most. */
  constructor(puffs, { gap = 3, every = 0.04 } = {}) { Object.assign(this, { puffs, gap, every }); }
  /** leaves(p, ago): lays one puff there. dt: seconds since the last time. */
  go(at, dt, leaves) {
    const was = this.#at;
    this.#at = [...at];
    if (!was) return 0;
    const way = at.map((x, k) => x - was[k]), far = Math.hypot(...way), step = Math.max(1 / 60, far / this.gap + dt / this.every);
    let n = 0, u = this.#rest / step;
    for (; u < 1 && n < 60; u += 1 / step, n++) leaves(was.map((x, k) => x + way[k] * u), dt * (1 - u));
    this.#rest = Math.max(0, (u - 1) * step);
    return n;
  }
}
