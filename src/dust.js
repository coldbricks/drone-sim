// Dust, splinters and broken glass. Nothing here is simulated step by step: every piece only knows where, when and how fast it began, and the
// graphics card works out from that where it is now, with air, gravity and one landing. So there can be thousands of them for nothing.
import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, Points, ShaderMaterial, Vector3 } from 'three';
import { LEAF } from './kit.js';
import { DEVELOP, OPEN } from './light.js';
import { PHOTO } from './skins.js';

export const RAIN = 14; // glass from high up: the air holds it, so it does not fall faster and faster, it flutters down and glitters
const PUFFS = 4000, LUMPS = 12000, CRUMBS = 60000, LARGE = 0.13, _v = new Vector3(); // LARGE: from this size on, in meters, one sees that a piece is no plain box

/** What flies has a clock of its own. The time of the physics stands still while nothing moves on the ground, and smoke, sparks and splinters would hang in the air like a photo. s: by how many seconds the air is ahead. */
export const rested = { s: 0 };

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
        precision highp sampler2DShadow; attribute vec3 drift; attribute vec4 birth; uniform float clock, tall; uniform mat4 sunBox[4]; uniform vec3 airSun; uniform sampler2DShadow sunDepth; varying float age, tone, sunny, near, thick; varying vec2 seed, lit;
        ${OPEN}
        void main() {
          float t = clock - birth.x, far = step(2.5, birth.w), slow = mix(1.6, .06, far); age = t / birth.y; tone = mix(birth.w, 1.5, far); thick = mix(.40, .85, far); seed = position.xz * 3.7 + birth.x; // far: a cloud of the plume over a big fire, that goes on and on
          vec4 w = modelMatrix * vec4(position + drift * (1. - exp(-slow * t)) / slow + vec3(.25 * t, .22 * t, .1 * t), 1.), p = viewMatrix * w;
          sunny = open(sunDepth, sunBox, w.xyz, vec3(0.), 0., 1.5); near = smoothstep(.4, 5., -p.z); lit = (viewMatrix * vec4(airSun, 0.)).xy * vec2(1., -1.); // which way the sun is, in the picture
          gl_Position = age < 0. || age > 1. ? vec4(2., 2., 2., 1.) : projectionMatrix * p;
          gl_PointSize = min(700., birth.z * (.45 + 1.8 * sqrt(max(age, 0.))) * tall * projectionMatrix[1][1] / max(.1, -p.z));
        }`,
      fragmentShader: /* glsl */`
        varying float age, tone, sunny, near, thick; varying vec2 seed, lit; uniform vec3 sunLight, skyLight[9]; uniform vec4 warmth; uniform float expose, lift, heatOn; ${DEVELOP}
        float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(dice(i), dice(i + vec2(1., 0.)), f.x), mix(dice(i + vec2(0., 1.)), dice(i + vec2(1.)), f.x), f.y); }
        float lumps(vec2 q) { // round billows. Every puff is turned another way, and every size of them, and all of it is bent, or one sees the squares they are made of
          float a = fract(seed.x * .37) * 6.283; q = mat2(cos(a), sin(a), -sin(a), cos(a)) * q; q += .42 * (vec2(cloud(q * 1.7 + seed.yx), cloud(q * 1.9 - seed)) - .5); const mat2 T = mat2(.8, .6, -.6, .8);
          float n = .5 * cloud(q * 1.9 + seed); q = T * q; q += .16 * (vec2(cloud(q * 4.1 + seed), cloud(q * 4.3 - seed.yx)) - .5); n += .3 * cloud(q * 4.2 - seed); q = T * q; return n + .2 * cloud(q * 8.7 + seed.yx);
        }
        void main() {
          vec2 q = gl_PointCoord * 2. - 1.; float d = length(q); if (d > 1.) discard;
          float n = lumps(q), torn = .62 * cloud(q * 1.25 + seed.yx * 1.7) + .38 * cloud(q * 3.1 - seed * .6), a = smoothstep(.95, .05, d * (.62 + .9 * torn) + .22 * (.5 - n)) * smoothstep(1., .72, d) * (.55 + .6 * torn) * thick * pow(1. - age, 1.4) * smoothstep(0., .05, age) * near;
          if (a < .004) discard;
          if (heatOn > .5) { float hot = tone > 1.6 ? clamp(1.3 - 2.6 * age - .55 * d + .5 * (n - .5), 0., 1.) : 0.; gl_FragColor = vec4(warmth.x + .8 + 420. * hot * hot, 0., 0., a * mix(.3, 1.4, hot)); return; } // heat goes through dust
          vec3 sky = mix(skyLight[0], vec3(dot(skyLight[0], vec3(.2126, .7152, .0722))), .88) * lift;
          vec3 dust = mix(mix(vec3(.40, .38, .35), vec3(.42, .27, .20), min(tone, 1.)), vec3(.045), clamp(2. * tone - 2., 0., 1.)) * .21 * (sky * (.5 + .95 * n) + sunLight * sunny * clamp(.25 + 1.1 * n + .4 * dot(q, lit) + 2.2 * (n - lumps(q + .16 * lit)), .12, 1.6)) * expose;
          if (tone > 1.6) { float heat = clamp(1.3 - 2.6 * age - .55 * d + .5 * (n - .5), 0., 1.); dust = dust * (1. - heat) + heat * heat * vec3(7., 2.1, .35) + pow(heat, 5.) * vec3(12., 9., 4.); a = min(1., a * (1.6 + 2. * heat)); } // fire
          gl_FragColor = vec4(develop(dust), a);
          #include <colorspace_fragment>
        }`,
    }));
    this.frustumCulled = false;
    this.renderOrder = 5;
  }

  /** One cloud that starts with this speed. tone: 0 concrete, 1 brick, 1.5 soot, 2 fire, 3 soot that does not stop. long: how many seconds it lasts. */
  send(x, y, z, vx, vy, vz, big, tone, clock, long) {
    const i = this.next = (this.next + 1) % PUFFS, { position, drift, birth } = this.geometry.attributes;
    position.setXYZ(i, x, y, z);
    drift.setXYZ(i, vx, vy, vz);
    birth.setXYZW(i, clock + rested.s, long, big, tone);
    position.needsUpdate = drift.needsUpdate = birth.needsUpdate = true;
  }

  /** at: x, y, z. big: in meters. tone: 0 concrete, 1 brick. */
  puff(x, y, z, big, tone, clock, wild = 1, up = 0) {
    const i = this.next = (this.next + 1) % PUFFS, { position, drift, birth } = this.geometry.attributes, r = () => (Math.random() - 0.5) * 2 * wild;
    position.setXYZ(i, x + r() * big * 0.3, y + r() * big * 0.2, z + r() * big * 0.3);
    drift.setXYZ(i, r() * 2.4, up + 0.2 + Math.random() * 1.2 * wild, r() * 2.4);
    birth.setXYZW(i, clock + rested.s, 1.6 + Math.random() * 2.2 + big * 0.7, big, tone);
    position.needsUpdate = drift.needsUpdate = birth.needsUpdate = true;
  }

  /** Nothing in the air anymore. */
  clear() { const { birth } = this.geometry.attributes; for (let i = 0; i < PUFFS; i++) birth.setX(i, -99); birth.needsUpdate = true; }
}

const FLIGHT = /* glsl */`
  attribute vec4 from, fast, kind; uniform float clock, dots;
  float luck(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  vec3 roll(vec3 v, vec3 k, float a) { return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1. - cos(a)); }
  /** Where a corner of a bit is now, and its shape: whole and half bricks, crumbs, splinters, shards of glass. own: the corner as if it lay still. */
  vec3 flight(vec3 corner, out vec3 own) {
    own = vec3(0.); float t = clock - from.w; if (t < 0. || t > 25. + 30. * kind.w || kind.x == 0.) return vec3(0., -9e3, 0.); // not there anymore: then there is nothing to work out
    float g = 9.81, drop = max(0., from.y - fast.w), land = (fast.y + sqrt(max(0., fast.y * fast.y + 2. * g * drop))) / g, f = min(t, land), after = max(0., t - land), id = kind.w * 91.7; int made = int(kind.z); bool rain = made == 14; if (rain) made = 5;
    vec3 at = from.xyz + fast.xyz * f - vec3(0., .5 * g * f * f, 0.);
    if (rain) { // no shard falls faster than this, and what pushed it out is used up soon
      float most = 9. + 9. * luck(id + 2.), deep = drop * g / (most * most), end = most / g * (deep > 20. ? deep + log(2.) : log(exp(deep) + sqrt(max(0., exp(2. * deep) - 1.)))); f = min(max(t, 0.), end); after = max(0., t - end); float x = g * f / most, slow = (1. - exp(-.9 * f)) / .9;
      at = from.xyz + vec3(fast.x * slow, -most * most / g * (x > 20. ? x - log(2.) : log(cosh(x))), fast.z * slow); at.xz += vec2(sin(f * 3.1 + id), cos(f * 2.3 + id)) * .3 * (1. - exp(-f)); land = end;
    } at.xz += fast.xz * .12 * (1. - exp(-6. * after)) * (made == 5 ? .4 : 1.);
    if (projectionMatrix[2][3] != 0. && kind.x * (made == 2 ? 3. : 1.5) * dots * projectionMatrix[1][1] < -.7 * (modelViewMatrix * vec4(at, 1.)).z) return vec3(0., -9e3, 0.); // smaller than a dot of the picture. dots: half as many as that is high
    float life = 25. + 30. * kind.w, big = t < 0. || kind.x == 0. || ((made == 11 || made == 12) && t > land) ? 0. : kind.x * smoothstep(life, life - 1.5, t), n = dot(corner, vec3(3.7, 11.3, 29.1)) + id; vec3 rough = vec3(luck(n), luck(n + 1.3), luck(n + 2.7)) - .5, s;
    if (made == 0 && luck(id) < .55) { s = vec3(.2 * (luck(id + 1.) < .5 ? 1. : .55), .064, .096); own = corner * s * .5 + rough * vec3(.022, .008, .012); big = min(1., big * 9.); } // a brick
    else if (made == 2) { s = vec3(1.5, .11 + .16 * luck(id + 2.), .06 + .05 * luck(id + 3.)); own = corner * s * .5; own.x += sign(corner.x) * abs(corner.x) * (luck(n + 5.) - .7) * .55; own *= big; big = 1.; } // a splinter
    else if (made == 5) { s = vec3(1., .035, .55 + .45 * luck(id + 2.)); own = corner * s * .5; vec2 r = vec2(luck(dot(corner.xz, vec2(5.1, 17.7)) + id), luck(dot(corner.xz, vec2(9.1, 3.7)) + id)) - .5; own.xz += r * .55; own *= big; own.y = corner.y * .0035; big = 1.; } // glass
    else if (made == 12) { vec3 v = fast.xyz - vec3(0., g * f, 0.), w = normalize(v + 1e-4), u = normalize(cross(w, vec3(.3, 1., .1))); own = corner * vec3(.40, .40, 1.7 + .2 * length(v)) * big * .5; return at + u * own.x + cross(u, w) * own.y + w * own.z; } // a strand of oil, the longer the faster it is
    else if (made == 9) { // a leaf: the air stops it at once, and it sails down
      float slow = (1. - exp(-3.4 * t)) / 3.4, falls = .7 + 1.2 * luck(id + 2.), end = max(0., (from.y - fast.w) / falls); vec2 sway = vec2(sin(min(t, end) * 2.7 + id), cos(min(t, end) * 2.1 + 2. * id)) * .35 * (1. - exp(-1.5 * t));
      f = min(t, end); after = max(0., t - end); at = from.xyz + fast.xyz * slow - vec3(0., falls * max(0., t - slow), 0.); at.xz += sway; s = vec3(1., .03, .62);
      #ifdef PLAIN
        own = vec3(corner.x + corner.z, corner.y, corner.z - corner.x) * .5 * s * vec3(.5, .5, .57); // its four corners are the tips
      #else
        own = corner * s * .5; own.z *= 1.15 - .75 * abs(corner.x);
      #endif
      own *= big; big = 1.; }
    else if (made == 7) { s = vec3(1., 1., .45 + .5 * luck(id + 2.)); own = corner * s * .5; vec2 r = vec2(luck(dot(corner.xz, vec2(5.1, 17.7)) + id), luck(dot(corner.xz, vec2(9.1, 3.7)) + id)) - .5; own.xz += r * .5; own *= big; own.y = corner.y * .0065; big = 1.; } // drywall: flat, and half an inch thick
    else { s = vec3(1., made == 13 ? .24 : .62 + .3 * luck(id + 4.), .8); own = (corner * .5 + normalize(corner + rough * .6) * .55 + rough * .13) * s * .5 * (.95 + .4 * rough.y); own *= big; big = 1.; } // a crumb: broken off a slab, so there is something of a box in it
    own *= big; vec3 k = normalize(vec3(kind.w - .5, fract(kind.w * 7.1) - .5, fract(kind.w * 13.7) - .5) + 1e-4); float turn = (4. + 22. * fract(kind.w * 5.3)) * (f + .15 * (1. - exp(-6. * after))) + kind.w * 40.;
    float flat0 = smoothstep(0., .12, after), low = made == 5 || made == 9 ? .004 : made == 7 ? .007 : made == 0 ? .032 : made == 2 ? .03 * kind.x : made == 13 ? .1 * kind.x : .28 * kind.x; vec3 spun = roll(own, k, turn), lying = roll(own, vec3(0., 1., 0.), id); // at the end it lies on its side
    at.y = max(at.y, fast.w + low * flat0 + .002); return at + mix(spun, lying, made == 1 || made == 6 ? 0. : flat0);
  }`;

/** How high the ground is where something comes down that flies off from x, y, z like this. floor: that height, or a function that knows it for every spot. */
export function lands(x, y, z, u, v, w, floor) {
  if (typeof floor !== 'function') return floor;
  const t = (v + Math.sqrt(Math.max(0, v * v + 19.62 * Math.max(0, y - floor(x, z))))) / 9.81;
  return floor(x + u * t, z + w * t);
}

/** One kind of them: a ring of `many` pieces, plain: as simple boxes. The oldest one makes room for the newest. */
class Ring {
  next = 0;

  constructor(many, plain, material, dark) {
    const a = (n) => new InstancedBufferAttribute(new Float32Array(many * n), n).setUsage(DynamicDrawUsage), fine = plain ? null : [[], []], box = [[], []];
    for (let k = 0; k < 6 && fine; k++) { // a box with a point in the middle of every edge and every side
      const [at, index] = fine, s = k & 1 ? 1 : -1, ax = k >> 1, o = at.length / 3;
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const c = [0, 0, 0]; c[ax] = s; c[(ax + 1) % 3] = i; c[(ax + 2) % 3] = j; at.push(...c); }
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const p = o + 3 * i + j, q = [p, p + 3, p + 4, p + 1]; if (s < 0) q.reverse(); index.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
    }
    for (let k = 0; k < 8; k++) box[0].push(k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1); // and one with nothing but its eight corners
    box[1].push(0, 4, 6, 0, 6, 2, 1, 3, 7, 1, 7, 5, 0, 1, 5, 0, 5, 4, 2, 6, 7, 2, 7, 3, 0, 2, 3, 0, 3, 1, 4, 5, 7, 4, 7, 6);
    if (fine) { // one corner for all the sides that meet there
      const [at, index] = fine, known = new Map(), once = [], as = [];
      for (let k = 0; k < at.length; k += 3) { const c = at.slice(k, k + 3), key = c.join(); if (!known.has(key)) { known.set(key, once.length / 3); once.push(...c); } as.push(known.get(key)); }
      fine[0] = once;
      fine[1] = index.map((k) => as[k]);
    }
    this.many = this.room = many;
    this.lists = { from: a(4), /* where, and when */ fast: a(4), /* how fast, and how high the ground is where it lands */ kind: a(4) /* how big, how flat, which color, chance */ };
    const make = ([at, index]) => { const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setIndex(index); for (const [k, x] of Object.entries(this.lists)) g.setAttribute(k, x); g.instanceCount = 0; return g; }, low = make(box);
    this.mesh = new Mesh(fine ? make(fine) : low, material);
    this.shade = new Mesh(low, dark); // the same once more, for their shadows: nobody counts the corners there
    this.shade.userData = { shade: dark };
    this.mesh.frustumCulled = this.shade.frustumCulled = false;
  }

  /** How many there were since the last quiet moment: only those are drawn. */
  get count() { return this.shade.geometry.instanceCount; }
  set count(n) { this.shade.geometry.instanceCount = this.mesh.geometry.instanceCount = n; }

  /** Another one. Gives its place. */
  take() { const i = this.next; this.next = (i + 1) % this.many; if (i >= this.count) this.count = i + 1; return i; }

  /** Only half as many from now on, or all of them again. */
  set few(on) { this.many = on ? this.room >> 1 : this.room; if (this.next >= this.many) this.next = 0; this.count = Math.min(this.count, this.many); }

  /** Only what is new goes to the graphics card. first: where the next one was before. */
  sent(first, n) {
    if (!n) return;
    for (const a of Object.values(this.lists)) {
      if (n >= this.many) { a.clearUpdateRanges(); } else if (this.next > first) a.addUpdateRange(4 * first, 4 * (this.next - first)); else { a.addUpdateRange(4 * first, 4 * (this.many - first)); if (this.next) a.addUpdateRange(0, 4 * this.next); }
      a.needsUpdate = true;
    }
  }

  /** See Bits.sink. */
  sink(high) {
    const { from, fast } = this.lists, n = this.count, A = from.array, B = fast.array;
    let any = false;
    for (let i = 0; i < n; i++) {
      const o = 4 * i, up = B[o + 1], t = (up + Math.sqrt(Math.max(0, up * up + 19.62 * Math.max(0, A[o + 1] - B[o + 3])))) / 9.81, h = high(A[o] + B[o] * t, A[o + 2] + B[o + 2] * t);
      if (h !== null && h < B[o + 3]) { B[o + 3] = h; any = true; }
    }
    if (any) { fast.addUpdateRange(0, 4 * n); fast.needsUpdate = true; }
  }
}

/** Splinters, crumbs, bricks and shards: they fly, land and lie there for a while. The large ones are lumps with broken edges, the many small ones plain boxes: far away a crumb is a dot, and a graphics card has better things to do. */
export class Bits extends Group {
  constructor(light, skins) {
    super();
    const clock = this.clock = { value: 0 }, dots = this.dots = { value: 500 };
    const seen = (plain) => {
      const m = new MeshStandardMaterial({ roughness: 0.9, side: DoubleSide, flatShading: true });
      light.dress(m);
      const dressed = m.onBeforeCompile;
      m.onBeforeCompile = (s) => {
        dressed(s);
        Object.assign(s.uniforms, skins.uniforms, { clock, dots });
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${plain ? '#define PLAIN\n' : ''}${FLIGHT}\nflat varying float vTone; flat varying float vLuck; varying vec3 vOwn;`)
          .replace('#include <begin_vertex>', 'vec3 transformed = flight(position, vOwn); vTone = kind.z; vLuck = kind.w;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PHOTO}\nflat varying float vTone; flat varying float vLuck; varying vec3 vOwn;`)
          .replace('#include <color_fragment>', `int k0 = int(vTone); if (k0 == 14) k0 = 5; vec3 a0 = abs(cross(dFdx(vOwn), dFdy(vOwn))); vec2 uv0 = a0.x > a0.y && a0.x > a0.z ? vOwn.zy : a0.y > a0.z ? vOwn.xz : vOwn.xy; int p0 = k0 == 2 ? P_LUMBER : k0 == 1 || k0 == 13 ? P_BROKEN : k0 == 7 ? P_PLASTER : P_ROCK;
            vec3 own0 = k0 == 0 ? vec3(.24, .105, .070) : k0 == 1 ? vec3(.27, .26, .235) : k0 == 2 ? vec3(.36, .235, .12) : k0 == 3 || k0 == 8 ? vec3(.25, .27, .29) : k0 == 5 ? vec3(.30, .38, .40) : k0 == 6 ? vec3(.29, .275, .24) : k0 == 9 ? mix(vec3(.030, .062, .012), vec3(.115, .135, .030), vLuck) : k0 == 10 ? mix(vec3(.066, .046, .030), vec3(.17, .12, .076), vLuck * vLuck) : k0 == 11 ? vec3(.72, .79, .82) : k0 == 12 ? vec3(.022, .016, .010) : k0 == 13 ? vec3(.075, .073, .070) : vOwn.y < 0. ? vec3(.30, .275, .235) : vec3(.50, .485, .45), pic0 = texture(skinA, vec3(uv0 * (k0 == 1 || k0 == 6 || k0 == 10 || k0 == 13 ? 3.4 : 1.) / SKIN[p0].xy + vec2(vLuck * 7.3, vLuck * 3.1), p0)).rgb / MEAN[p0]; pic0 = pow(pic0, vec3(1.25));
            diffuseColor.rgb = own0 * (k0 == 5 || k0 == 9 || k0 == 11 || k0 == 12 ? vec3(1.) : min(pic0, vec3(1.9))) * (.72 + .56 * fract(vTone));`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = k0 == 5 ? .05 : k0 == 11 ? .3 : k0 == 12 ? .12 : .9;');
      };
      m.customProgramCacheKey = () => `bits${plain ? 8 : ''}`;
      return m;
    };
    const dark = new ShaderMaterial({ side: DoubleSide, colorWrite: false, uniforms: { clock, dots }, polygonOffset: true, polygonOffsetFactor: 1.2, polygonOffsetUnits: 2, vertexShader: `#define PLAIN\n${FLIGHT}\nvoid main() { vec3 own; gl_Position = projectionMatrix * modelViewMatrix * vec4(flight(position, own), 1.); }`, fragmentShader: 'void main() { gl_FragColor = vec4(1.); }' });
    this.lumps = new Ring(LUMPS, false, seen(false), dark);
    this.crumbs = new Ring(CRUMBS, true, seen(true), dark);
    this.rings = [this.lumps, this.crumbs];
    this.shades = this.rings.map((r) => r.shade);
    this.add(...this.rings.map((r) => r.mesh));
  }

  /** How many there are. */
  get count() { return this.lumps.count + this.crumbs.count; }

  /** With a headset on everything is drawn twice, and half of the splinters do. */
  #few = false;
  get few() { return this.#few; }
  set few(on) { if (on === this.#few) return; this.#few = on; for (const r of this.rings) r.few = on; }

  /** n pieces from inside a box of this half size around p, turned by q, each about `big` meters, thrown along v and apart. floor: how high the ground is there. */
  burst(n, p, half, q, v, wild, big, flat, made, floor, clock) {
    const r = () => (Math.random() - 0.5) * 2, list = [];
    for (let k = 0; k < n; k++) {
      const at = _v.set(r() * half[0], r() * half[1], r() * half[2]);
      if (q) at.applyQuaternion(q);
      const go = [v[0] + r() * wild, v[1] + (Math.random() - 0.25) * wild, v[2] + r() * wild], from = [p[0] + at.x, p[1] + at.y, p[2] + at.z];
      list.push({ p: from, v: go, big: big * (0.35 + 1.3 * Math.random() ** 2), flat, made, floor: lands(...from, ...go, floor) });
    }
    this.send(list, clock);
  }

  /** The same for pieces that all have their own way: { p, v, big, flat, made, floor } each. */
  send(list, clock) {
    const was = this.rings.map((r) => r.next), n = [0, 0];
    for (const { p, v, big, flat, made, floor } of list) {
      const k = big < LARGE || made === LEAF ? 1 : 0, ring = this.rings[k], { from, fast, kind } = ring.lists, i = ring.take();
      n[k]++;
      from.setXYZW(i, ...p, clock + rested.s);
      fast.setXYZW(i, ...v, floor);
      kind.setXYZW(i, big, flat, made + Math.random() * 0.98, Math.random());
    }
    this.last = clock + rested.s;
    this.rings.forEach((r, k) => r.sent(was[k], n[k]));
  }

  /** The ground is another one now somewhere: what lies there, or is on its way there, comes to rest on that. high(x, z): how high it is, or null where nothing changed. */
  sink(high) { for (const r of this.rings) r.sink(high); }

  /** Leaves out what is long gone. clock: of the air. */
  rest(clock) { if (this.count && clock > this.last + 56) this.clear(); }

  /** Is any of it still on its way? */
  flying(clock) { return this.count > 0 && clock < this.last + 7; }

  clear() { for (const r of this.rings) r.count = r.next = 0; }
}
