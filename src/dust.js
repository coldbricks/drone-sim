// Dust, splinters and broken glass. Nothing here is simulated step by step: every piece only knows where, when and how fast it began, and the
// graphics card works out from that where it is now, with air, gravity and one landing. So there can be thousands of them for nothing.
import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, Points, ShaderMaterial, Vector3 } from 'three';
import { DEVELOP, OPEN } from './light.js';
import { PHOTO } from './skins.js';

const PUFFS = 4000, BITS = 64000, _v = new Vector3();

/** Clouds of dust. */
export class Dust extends Points {
  next = 0;

  constructor(light) {
    const g = new BufferGeometry(), a = (n) => new BufferAttribute(new Float32Array(PUFFS * n), n).setUsage(DynamicDrawUsage);
    g.setAttribute('position', a(3));
    g.setAttribute('drift', a(3));
    g.setAttribute('birth', a(4).copyArray(Float32Array.from({ length: PUFFS * 4 }, (_, i) => (i % 4 ? 1 : -99)))); // when, for how long, how big, what color
    super(g, new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...light.uniforms, clock: { value: 0 }, tall: { value: 1000 } },
      vertexShader: /* glsl */`
        precision highp sampler2DShadow; attribute vec3 drift; attribute vec4 birth; uniform float clock, tall; uniform mat4 sunBox[4]; uniform sampler2DShadow sunDepth; varying float age, tone, sunny, near; varying vec2 seed;
        ${OPEN}
        void main() {
          float t = clock - birth.x; age = t / birth.y; tone = birth.w; seed = position.xz * 3.7 + birth.x;
          vec4 w = modelMatrix * vec4(position + drift * (1. - exp(-1.6 * t)) / 1.6 + vec3(.25 * t, .22 * t, .1 * t), 1.), p = viewMatrix * w;
          sunny = open(sunDepth, sunBox, w.xyz, vec3(0.), 0., 1.5); near = smoothstep(.4, 5., -p.z);
          gl_Position = age < 0. || age > 1. ? vec4(2., 2., 2., 1.) : projectionMatrix * p;
          gl_PointSize = min(700., birth.z * (.45 + 1.8 * sqrt(max(age, 0.))) * tall * projectionMatrix[1][1] / max(.1, -p.z));
        }`,
      fragmentShader: /* glsl */`
        varying float age, tone, sunny, near; varying vec2 seed; uniform vec3 sunLight, skyLight[9]; uniform vec4 warmth; uniform float expose, lift, heatOn; ${DEVELOP}
        float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(dice(i), dice(i + vec2(1., 0.)), f.x), mix(dice(i + vec2(0., 1.)), dice(i + vec2(1.)), f.x), f.y); }
        void main() {
          vec2 q = gl_PointCoord * 2. - 1.; float d = length(q); if (d > 1.) discard;
          float n = .6 * cloud(q * 2.2 + seed) + .4 * cloud(q * 5.1 - seed), a = smoothstep(1., .15, d + .55 * (n - .5)) * .40 * pow(1. - age, 1.4) * smoothstep(0., .05, age) * near;
          if (a < .004) discard;
          if (heatOn > .5) { float hot = tone > 1.6 ? clamp(1.3 - 2.6 * age - .55 * d + .5 * (n - .5), 0., 1.) : 0.; gl_FragColor = vec4(warmth.x + .8 + 420. * hot * hot, 0., 0., a * mix(.3, 1.4, hot)); return; } // heat goes through dust
          vec3 sky = mix(skyLight[0], vec3(dot(skyLight[0], vec3(.2126, .7152, .0722))), .88) * lift;
          vec3 dust = mix(mix(vec3(.40, .38, .35), vec3(.42, .27, .20), min(tone, 1.)), vec3(.045), clamp(2. * tone - 2., 0., 1.)) * .32 * (sky + sunLight * sunny * (1. - .3 * q.y)) * expose;
          if (tone > 1.6) { float heat = clamp(1.3 - 2.6 * age - .55 * d + .5 * (n - .5), 0., 1.); dust = dust * (1. - heat) + heat * heat * vec3(7., 2.1, .35) + pow(heat, 5.) * vec3(12., 9., 4.); a = min(1., a * (1.6 + 2. * heat)); } // fire
          gl_FragColor = vec4(develop(dust), a);
          #include <colorspace_fragment>
        }`,
    }));
    this.frustumCulled = false;
    this.renderOrder = 5;
  }

  /** One cloud that starts with this speed. tone: 0 concrete, 1 brick, 1.5 soot, 2 fire. long: how many seconds it lasts. */
  send(x, y, z, vx, vy, vz, big, tone, clock, long) {
    const i = this.next = (this.next + 1) % PUFFS, { position, drift, birth } = this.geometry.attributes;
    position.setXYZ(i, x, y, z);
    drift.setXYZ(i, vx, vy, vz);
    birth.setXYZW(i, clock, long, big, tone);
    position.needsUpdate = drift.needsUpdate = birth.needsUpdate = true;
  }

  /** at: x, y, z. big: in meters. tone: 0 concrete, 1 brick. */
  puff(x, y, z, big, tone, clock, wild = 1, up = 0) {
    const i = this.next = (this.next + 1) % PUFFS, { position, drift, birth } = this.geometry.attributes, r = () => (Math.random() - 0.5) * 2 * wild;
    position.setXYZ(i, x + r() * big * 0.3, y + r() * big * 0.2, z + r() * big * 0.3);
    drift.setXYZ(i, r() * 2.4, up + 0.2 + Math.random() * 1.2 * wild, r() * 2.4);
    birth.setXYZW(i, clock, 1.6 + Math.random() * 2.2 + big * 0.7, big, tone);
    position.needsUpdate = drift.needsUpdate = birth.needsUpdate = true;
  }

  /** Nothing in the air anymore. */
  clear() { const { birth } = this.geometry.attributes; for (let i = 0; i < PUFFS; i++) birth.setX(i, -99); birth.needsUpdate = true; }
}

const FLIGHT = /* glsl */`
  attribute vec4 from, fast, kind; uniform float clock;
  float luck(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  vec3 roll(vec3 v, vec3 k, float a) { return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1. - cos(a)); }
  /** Where a corner of a bit is now, and its shape: whole and half bricks, crumbs, splinters, shards of glass. own: the corner as if it lay still. */
  vec3 flight(vec3 corner, out vec3 own) {
    float t = clock - from.w, g = 9.81, drop = max(0., from.y - fast.w), land = (fast.y + sqrt(max(0., fast.y * fast.y + 2. * g * drop))) / g, f = min(t, land), after = max(0., t - land), id = kind.w * 91.7; int made = int(kind.z);
    vec3 at = from.xyz + fast.xyz * f - vec3(0., .5 * g * f * f, 0.); at.xz += fast.xz * .12 * (1. - exp(-6. * after)) * (made == 5 ? .4 : 1.);
    float life = 25. + 30. * kind.w, big = t < 0. || kind.x == 0. ? 0. : kind.x * smoothstep(life, life - 1.5, t), n = dot(corner, vec3(3.7, 11.3, 29.1)) + id; vec3 rough = vec3(luck(n), luck(n + 1.3), luck(n + 2.7)) - .5, s;
    if (made == 0 && luck(id) < .55) { s = vec3(.2 * (luck(id + 1.) < .5 ? 1. : .55), .064, .096); own = corner * s * .5 + rough * vec3(.022, .008, .012); big = min(1., big * 9.); } // a brick
    else if (made == 2) { s = vec3(1.5, .11 + .16 * luck(id + 2.), .06 + .05 * luck(id + 3.)); own = corner * s * .5; own.x += sign(corner.x) * abs(corner.x) * (luck(n + 5.) - .7) * .55; own *= big; big = 1.; } // a splinter
    else if (made == 5) { s = vec3(1., .035, .55 + .45 * luck(id + 2.)); own = corner * s * .5; vec2 r = vec2(luck(dot(corner.xz, vec2(5.1, 17.7)) + id), luck(dot(corner.xz, vec2(9.1, 3.7)) + id)) - .5; own.xz += r * .55; own *= big; own.y = corner.y * .0035; big = 1.; } // glass
    else if (made == 9) { // a leaf: the air stops it at once, and it sails down
      float slow = (1. - exp(-3.4 * t)) / 3.4, falls = .7 + 1.2 * luck(id + 2.), end = max(0., (from.y - fast.w) / falls); vec2 sway = vec2(sin(min(t, end) * 2.7 + id), cos(min(t, end) * 2.1 + 2. * id)) * .35 * (1. - exp(-1.5 * t));
      f = min(t, end); after = max(0., t - end); at = from.xyz + fast.xyz * slow - vec3(0., falls * max(0., t - slow), 0.); at.xz += sway; s = vec3(1., .03, .62); own = corner * s * .5; own.z *= 1.15 - .75 * abs(corner.x); own *= big; big = 1.; }
    else { s = vec3(1., .62 + .3 * luck(id + 4.), .8); own = normalize(corner + rough * .5) * s * .5 * (.8 + .5 * rough.y + .3); own *= big; big = 1.; } // a crumb
    own *= big; vec3 k = normalize(vec3(kind.w - .5, fract(kind.w * 7.1) - .5, fract(kind.w * 13.7) - .5) + 1e-4); float turn = (4. + 22. * fract(kind.w * 5.3)) * (f + .15 * (1. - exp(-6. * after))) + kind.w * 40.;
    float flat0 = smoothstep(0., .12, after), low = made == 5 || made == 9 ? .004 : made == 0 ? .032 : made == 2 ? .03 * kind.x : .28 * kind.x; vec3 spun = roll(own, k, turn), lying = roll(own, vec3(0., 1., 0.), id); // at the end it lies on its side
    at.y = max(at.y, fast.w + low * flat0 + .002); return at + mix(spun, lying, made == 1 || made == 6 || made == 7 ? 0. : flat0);
  }`;

/** Splinters, crumbs, bricks and shards: they fly, land and lie there for a while. */
export class Bits extends Mesh {
  next = 0;

  constructor(light, skins) {
    const g = new InstancedBufferGeometry(), a = (n) => new InstancedBufferAttribute(new Float32Array(BITS * n), n).setUsage(DynamicDrawUsage), at = [], index = [];
    for (let k = 0; k < 6; k++) { // a box with a point in the middle of every edge and every side
      const s = k & 1 ? 1 : -1, ax = k >> 1, o = at.length / 3;
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const c = [0, 0, 0]; c[ax] = s; c[(ax + 1) % 3] = i; c[(ax + 2) % 3] = j; at.push(...c); }
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const p = o + 3 * i + j, q = [p, p + 3, p + 4, p + 1]; if (s < 0) q.reverse(); index.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
    }
    g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
    g.setIndex(index);
    g.setAttribute('from', a(4)); // where, and when
    g.setAttribute('fast', a(4)); // how fast, and how high the ground is where it lands
    g.setAttribute('kind', a(4).copyArray(new Float32Array(BITS * 4))); // how big, how flat, which color, chance
    g.instanceCount = 0; // only as many as there were since the last quiet moment
    const m = new MeshStandardMaterial({ roughness: 0.9, side: DoubleSide, flatShading: true }), clock = { value: 0 };
    light.dress(m);
    const dressed = m.onBeforeCompile;
    m.onBeforeCompile = (s) => {
      dressed(s);
      Object.assign(s.uniforms, skins.uniforms, { clock });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${FLIGHT}\nflat varying float vTone; flat varying float vLuck; varying vec3 vOwn;`)
        .replace('#include <begin_vertex>', 'vec3 transformed = flight(position, vOwn); vTone = kind.z; vLuck = kind.w;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PHOTO}\nflat varying float vTone; flat varying float vLuck; varying vec3 vOwn;`)
        .replace('#include <color_fragment>', `int k0 = int(vTone); vec3 a0 = abs(cross(dFdx(vOwn), dFdy(vOwn))); vec2 uv0 = a0.x > a0.y && a0.x > a0.z ? vOwn.zy : a0.y > a0.z ? vOwn.xz : vOwn.xy; int p0 = k0 == 2 ? P_LUMBER : k0 == 1 ? P_BROKEN : k0 == 7 ? P_PLASTER : P_ROCK;
          vec3 own0 = k0 == 0 ? vec3(.24, .105, .070) : k0 == 1 ? vec3(.27, .26, .235) : k0 == 2 ? vec3(.36, .235, .12) : k0 == 3 || k0 == 8 ? vec3(.25, .27, .29) : k0 == 5 ? vec3(.30, .38, .40) : k0 == 6 ? vec3(.29, .275, .24) : k0 == 9 ? mix(vec3(.030, .062, .012), vec3(.115, .135, .030), vLuck) : vec3(.52, .50, .46), pic0 = texture(skinA, vec3(uv0 / SKIN[p0].xy + vec2(vLuck * 7.3, vLuck * 3.1), p0)).rgb / MEAN[p0];
          diffuseColor.rgb = own0 * (k0 == 5 || k0 == 9 ? vec3(1.) : min(pic0, vec3(1.9))) * (.72 + .56 * fract(vTone));`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = k0 == 5 ? .05 : .9;');
    };
    m.customProgramCacheKey = () => 'bits';
    super(g, m);
    this.clock = clock;
    this.frustumCulled = false;
    this.shade = new Mesh(g, new ShaderMaterial({ side: DoubleSide, colorWrite: false, uniforms: { clock }, polygonOffset: true, polygonOffsetFactor: 1.2, polygonOffsetUnits: 2, vertexShader: `${FLIGHT}\nvoid main() { vec3 own; gl_Position = projectionMatrix * modelViewMatrix * vec4(flight(position, own), 1.); }`, fragmentShader: 'void main() { gl_FragColor = vec4(1.); }' })); // the same once more, for their shadows
    this.shade.frustumCulled = false;
  }

  /** n pieces from inside a box of this half size around p, turned by q, each about `big` meters, thrown along v and apart. floor: how high the ground is there. */
  burst(n, p, half, q, v, wild, big, flat, made, floor, clock) {
    const { from, fast, kind } = this.geometry.attributes, r = () => (Math.random() - 0.5) * 2, first = this.next;
    for (let k = 0; k < n; k++) {
      const i = this.next, at = _v.set(r() * half[0], r() * half[1], r() * half[2]);
      this.next = (i + 1) % BITS;
      if (i >= this.geometry.instanceCount) this.geometry.instanceCount = i + 1;
      if (q) at.applyQuaternion(q);
      from.setXYZW(i, p[0] + at.x, p[1] + at.y, p[2] + at.z, clock);
      fast.setXYZW(i, v[0] + r() * wild, v[1] + (Math.random() - 0.25) * wild, v[2] + r() * wild, floor);
      kind.setXYZW(i, big * (0.35 + 1.3 * Math.random() ** 2), flat, made + Math.random() * 0.98, Math.random());
    }
    this.last = clock;
    for (const a of [from, fast, kind]) { // only what is new goes to the graphics card
      if (this.next > first) a.addUpdateRange(4 * first, 4 * (this.next - first)); else if (n) { a.addUpdateRange(4 * first, 4 * (BITS - first)); if (this.next) a.addUpdateRange(0, 4 * this.next); }
      a.needsUpdate = true;
    }
  }

  /** Leaves out what is long gone. */
  rest(clock) { if (this.geometry.instanceCount && clock > this.last + 56) this.clear(); }

  clear() { this.geometry.instanceCount = this.next = 0; }
}
