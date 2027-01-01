// How masts and towers are drawn that nobody has touched yet, from right beside them to nine miles away: every strut is a tube. One that would be thinner than a pixel is a pixel wide, and that much paler, so nothing flickers.
// Which towers there are is the business of aerials.js, and what they are built of of masts.js. Everything is in the frame of the group: x to the east, y up, z to the south.
import { BufferAttribute, CustomBlending, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, SrcAlphaFactor, ZeroFactor } from 'three';
import { AIR_PARS } from './air.js';
import { courses, mast, steel } from './masts.js';
import { shown } from './sparing.js';

const NEAR = 110, STOUT = 4000; // closer than this the struts in front hide the ones behind them. From farther away they add up, or a tower would fade to nothing. A smokestack stays solid much longer
const ROOM = 48, WIRES = 2048, LIGHTS = 1600;
const TURNED = 'attribute vec4 spot; vec3 turned(vec3 p) { float c = cos(spot.w), s = sin(spot.w); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }';

const rotate = ([x, y, z, w], [a, b, c]) => { const u = 2 * (y * c - z * b), v = 2 * (z * a - x * c), t = 2 * (x * b - y * a); return [a + w * u + y * t - z * v, b + w * v + z * u - x * t, c + w * t + x * v - y * u]; };
const colorOf = (tint) => [(tint >> 16) & 255, (tint >> 8) & 255, tint & 255].map((v) => v / 255);

/** Collects triangles. normal: which way a corner looks, how: see tubes(), coat: its color. */
function weave() {
  const position = [], normal = [], how = [], coat = [], index = [];
  let n = 0;
  const corner = (p, d, a, side, c) => { position.push(...p); normal.push(...d); how.push(a, side); coat.push(...c); return n++; };
  const face = (list, d, c) => { const at = list.map((p) => corner(p, d, 0, 0, c)); for (let i = 2; i < at.length; i++) index.push(at[0], at[i - 1], at[i]); };
  return { corner, face, index, done: () => ({ position: new Float32Array(position), normal: new Float32Array(normal), how: new Float32Array(how), coat: new Float32Array(coat), index: new Uint32Array(index) }) };
}

const BARE = 0x918e88, N = 26; // how bare concrete looks in the sun, and how many corners a ring has
/** A smokestack: one smooth skin, ring on ring, and a black hole on top. Its platforms are blocks like all others. */
export function chimney({ high, banded }, blocks) {
  const m = weave(), rings = courses(high, banded), around = (r, y) => Array.from({ length: N }, (_, i) => [r * Math.cos(2 * Math.PI * i / N), y, r * Math.sin(2 * Math.PI * i / N)]), luck = (i) => { const v = Math.sin(i * 12.9898) * 43758.5453; return v - Math.floor(v); };
  for (const [j, { y0, y1, r0, r1, tint }] of rings.entries()) {
    const shade = tint === undefined ? 0.95 + 0.09 * luck(j) : 1, c = colorOf(tint ?? BARE).map((v) => v * shade), up = (r0 - r1) / (y1 - y0), l = Math.hypot(1, up);
    const [lo, hi] = [[r0, y0], [r1, y1]].map(([r, y]) => around(r, y).map((p) => m.corner(p, [p[0] / r / l, up / l, p[2] / r / l], 0, 0, c)));
    for (let i = 0; i < N; i++) { const k = (i + 1) % N; m.index.push(lo[i], lo[k], hi[k], lo[i], hi[k], hi[i]); }
  }
  const { r1, tint } = rings.at(-1);
  m.face(around(r1, high), [0, 1, 0], colorOf(tint ?? BARE)); m.face(around(r1 - 0.4, high + 0.03), [0, 1, 0], [0.03, 0.03, 0.03]);
  return tubes(blocks.filter((b) => b.m !== 1), m);
}

/** Blocks as triangles: { position, normal, how, coat, index }. A tube is four corners at its two ends that turn toward whoever looks: normal is its direction then. how: how thick it is there, half of it, and the side, 0: an ordinary corner. */
export function tubes(blocks, into = weave()) {
  const { corner, face, index } = into, none = [0, 0, 0, 1];
  for (const b of blocks) {
    const { p, s, q = none, round, taper = 0 } = b, c = colorOf(b.tint ?? (b.m === 0 ? 0x74402f : b.m === 1 ? 0x9b988f : 0x8b9093)), put = (v) => rotate(q, v).map((x, k) => x + p[k]), [hx, hy, hz] = s.map((x) => x / 2);
    if (s[1] > 1.6 * Math.max(s[0], s[2]) && Math.abs(s[0] - s[2]) < 0.01) { // a strut, a leg, a piece of a pole
      const d = rotate(q, [0, 1, 0]), r = hx * (round ? 1 : 1.18), a = put([0, -hy, 0]), e = put([0, hy, 0]), i = corner(a, d, r * (1 + taper / 2), -1, c);
      corner(a, d, r * (1 + taper / 2), 1, c); corner(e, d, r * (1 - taper / 2), -1, c); corner(e, d, r * (1 - taper / 2), 1, c);
      index.push(i, i + 1, i + 3, i, i + 3, i + 2);
    } else if (round) {
      const N = 14, ring = (y) => Array.from({ length: N }, (_, i) => put([hx * Math.cos(2 * Math.PI * i / N), y, hx * Math.sin(2 * Math.PI * i / N)])), lo = ring(-hy), hi = ring(hy);
      face(hi, rotate(q, [0, 1, 0]), c); face(lo, rotate(q, [0, -1, 0]), c);
      for (let i = 0; i < N; i++) { const a = 2 * Math.PI * (i + 0.5) / N, j = (i + 1) % N; face([lo[i], lo[j], hi[j], hi[i]], rotate(q, [Math.cos(a), 0, Math.sin(a)]), c); }
    } else for (let k = 0; k < 3; k++) for (const side of [-1, 1]) {
      const h = [hx, hy, hz], u = (k + 1) % 3, v = (k + 2) % 3, d = [0, 0, 0]; d[k] = side;
      face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, e]) => { const x = [0, 0, 0]; x[k] = side * h[k]; x[u] = a * h[u]; x[v] = e * h[v]; return put(x); }), rotate(q, d), c);
    }
  }
  return into.done();
}

export class Lattice {
  group = new Group();
  seen = 0;
  #kinds = new Map(); // name -> { near, far }: two lists of who is drawn
  #lists = [];

  constructor(light) {
    this.light = light;
    this.group.matrixAutoUpdate = false;
    this.group.visible = false;
    this.u = { pixel: { value: 0.001 } };
    this.skins = [this.#skin(true), this.#skin(false)];
    this.#flat();
  }

  #list(g, room, sizes) {
    const l = { g, n: 0, room, a: {} };
    for (const [name, size] of Object.entries(sizes)) { const a = new InstancedBufferAttribute(new Float32Array(size * room), size); a.setUsage(DynamicDrawUsage); g.setAttribute(name, a); l.a[name] = a; }
    g.instanceCount = 0;
    this.#lists.push(l);
    return l;
  }

  #kind(name) {
    let k = this.#kinds.get(name);
    if (k) return k;
    const spec = mast(name), stout = spec?.kind === 'stack', blocks = steel(name).blocks(), t = stout ? chimney(spec, blocks) : tubes(blocks), parts = { position: new BufferAttribute(t.position, 3), normal: new BufferAttribute(t.normal, 3), how: new BufferAttribute(t.how, 2), coat: new BufferAttribute(t.coat, 3) }, index = new BufferAttribute(t.index, 1);
    k = { sight: stout ? STOUT : NEAR };
    ['near', 'far'].forEach((level, i) => {
      const g = new InstancedBufferGeometry();
      for (const [key, a] of Object.entries(parts)) g.setAttribute(key, a);
      g.setIndex(index);
      k[level] = this.#list(g, ROOM, { spot: 4, fade: 1 });
      const mesh = new Mesh(g, this.skins[i]);
      k[level].meshes = [mesh];
      Object.assign(mesh, { frustumCulled: false, renderOrder: 1 });
      this.group.add(mesh);
    });
    this.#kinds.set(name, k);
    return k;
  }

  /** Lit like everything else, with the air in front of it. */
  #skin(near) {
    const { light, u } = this, m = new MeshStandardMaterial({ roughness: 0.55, metalness: 0.15, side: DoubleSide, transparent: true, depthWrite: near, forceSinglePass: true, blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
    light.dress(m);
    const dressed = m.onBeforeCompile;
    m.onBeforeCompile = (s) => {
      dressed(s);
      const { airSky, airLoss, airGain, airNightTop, airNightLow, airCloud, airNight, airClouds, airMurk } = light.uniforms;
      Object.assign(s.uniforms, u, { airSky, airLoss, airGain, airNightTop, airNightLow, airCloud, airNight, airClouds, airMurk });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${TURNED} attribute vec2 how; attribute vec3 coat; attribute float fade; uniform float pixel; varying vec3 vTube, vAcross, vFace, vLocal; flat varying vec3 vCoat;`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = turned(how.y == 0. ? normal : vec3(0., 1., 0.)); vCoat = coat;')
        .replace('#include <begin_vertex>', 'vec3 transformed = turned(position) + spot.xyz; vLocal = position;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vTube = vec3(0., fade, 0.); vAcross = vFace = vec3(0., 0., 1.);
          if (how.y != 0.) { vec3 along1 = normalize((modelViewMatrix * vec4(turned(normal), 0.)).xyz), eye1 = mvPosition.xyz, side1 = normalize(cross(along1, eye1) + vec3(1e-7, 0., 0.)); float wide1 = max(how.x, .62 * length(eye1) * pixel);
            vTube = vec3(how.y, fade * how.x / wide1, 1.); vAcross = side1; vFace = normalize(cross(side1, along1)); if (dot(vFace, eye1) > 0.) vFace = -vFace; mvPosition.xyz += side1 * how.y * wide1; gl_Position = projectionMatrix * mvPosition; }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vTube, vAcross, vFace, vLocal; flat varying vec3 vCoat; uniform float pixel;
float grain1(vec3 p) { vec3 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); vec4 a = vec4(0., 57., 113., 170.) + dot(i, vec3(1., 57., 113.)), l = fract(sin(a) * 43758.5453), r = fract(sin(a + 1.) * 43758.5453), x = mix(l, r, f.x); vec2 y = mix(x.xz, x.yw, f.y); return mix(y.x, y.y, f.z); }`).replace('void main() {', `${AIR_PARS.replace('uniform vec3 airSun, ', 'uniform vec3 ')}\nvoid main() {`)
        .replace('#include <map_fragment>', `diffuseColor = vec4(vCoat * vCoat * (.3 + .7 * vCoat), vTube.y); if (diffuseColor.a < .004 || (vTube.z < .5 && dot(vNormal, vViewPosition) < 0.)) discard;
          if (vTube.z < .5) { float close1 = clamp(1.5 - 6. * pixel * length(vViewPosition), 0., 1.); if (close1 > 0.) diffuseColor.rgb *= 1. + close1 * (.34 * (grain1(vLocal * vec3(1.3, .22, 1.3)) - .5) + .24 * (grain1(vLocal * 3.7) - .5)); }`)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (vTube.z > .5) { float s1 = clamp(vTube.x, -1., 1.); normal = normalize(vAcross * s1 * .97 + vFace * sqrt(max(.02, 1. - s1 * s1))); } else normal = normalize(vNormal);')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif (heatOn < .5) gl_FragColor.rgb = airBetween(gl_FragColor.rgb, inWorld - cameraPosition);');
    };
    m.customProgramCacheKey = () => 'lattice';
    return m;
  }

  /** The wires that hold the slim ones, and the lights. */
  #flat() {
    const { light, u } = this, { heatOn, airMurk, airLoss } = light.uniforms, about = { heatOn, airMurk, airLoss, ...u }, add = (g, m, room, sizes, order) => { const l = this.#list(g, room, sizes), mesh = new Mesh(g, m); Object.assign(mesh, { frustumCulled: false, renderOrder: order }); this.group.add(mesh); return l; };
    const rope = new InstancedBufferGeometry(), p = [], ix = [], N = 10;
    for (let i = 0; i <= N; i++) { p.push(i / N, -1, 0, i / N, 1, 0); if (i) ix.push(2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i); }
    rope.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); rope.setIndex(ix);
    // a, b: where they are fixed, a.w: how far they hang through, b.w: how thick they are
    this.wires = add(rope, new ShaderMaterial({ uniforms: about, transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: ZeroFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
      vertexShader: `attribute vec4 a, b; uniform float pixel, airMurk; uniform vec3 airLoss; varying float vThick; vec3 hangs(float t) { return mix(a.xyz, b.xyz, t) - vec3(0., 4. * a.w * t * (1. - t), 0.); }
        void main() { vec4 p = modelViewMatrix * vec4(hangs(position.x), 1.), q = modelViewMatrix * vec4(hangs(position.x + .02), 1.); vec3 along = normalize(q.xyz - p.xyz), side = normalize(cross(along, normalize(p.xyz))); float far = length(p.xyz), half1 = .5 * b.w, wide = max(half1, .7 * far * pixel);
          vThick = half1 / wide * exp(-(airLoss.g + airMurk) * far); p.xyz += side * position.y * wide; gl_Position = vThick < .012 ? vec4(2., 2., 2., 1.) : projectionMatrix * p; }`,
      fragmentShader: 'uniform float heatOn; varying float vThick; void main() { gl_FragColor = vec4(0., 0., 0., heatOn > .5 ? 0. : .9 * vThick); }' }), WIRES, { a: 4, b: 4 }, 2);
    // The lights are seen for many miles at night, so they are never smaller than a spot of a few pixels. ink: color, and how strong
    const square = new InstancedBufferGeometry(); square.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); square.setIndex([0, 1, 2, 0, 2, 3]);
    this.lights = add(square, new ShaderMaterial({ uniforms: about, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
      vertexShader: `attribute vec4 at, ink; uniform float pixel, airMurk; uniform vec3 airLoss; varying vec2 vAt; flat varying vec3 vInk;
        void main() { vec4 mv = modelViewMatrix * vec4(at.xyz, 1.); float far = length(mv.xyz), big = max(at.w, far * pixel * (2.1 + 2.6 / (1. + far / 1500.))); vInk = ink.rgb * ink.a * min(1.5, .16 + 1700. / (far + 700.)) * exp(-(.4 * airLoss.g + .34 * airMurk) * far); vAt = position.xy;
          mv.xyz *= 1. - min(.02, 1.2 / far); mv.xy += position.xy * big; gl_Position = dot(vInk, vec3(1.)) < .003 ? vec4(2., 2., 2., 1.) : projectionMatrix * mv; }`,
      fragmentShader: 'uniform float heatOn; varying vec2 vAt; flat varying vec3 vInk; void main() { float r = dot(vAt, vAt); if (r > 1. || heatOn > .5) discard; gl_FragColor = vec4(vInk * (2.6 * exp(-r * 14.) + .5 * pow(1. - r, 3.)), 0.); }' }), LIGHTS, { at: 4, ink: 4 }, 3);
  }

  begin(pixel) { this.u.pixel.value = pixel; for (const l of this.#lists) l.n = 0; this.seen = 0; }

  static #put(l, values) { if (l.n >= l.room) return false; for (const [name, v] of Object.entries(values)) { const { array, itemSize } = l.a[name]; for (let k = 0; k < itemSize; k++) array[itemSize * l.n + k] = v[k]; } l.n++; return true; }

  /** One of them. far: how far away it is, fade: how much of it one sees already. */
  put(name, [x, y, z], turn, far, fade = 1) { const k = this.#kind(name); if (Lattice.#put(far < k.sight ? k.near : k.far, { spot: [x, y, z, turn], fade: [fade] })) this.seen++; }
  wire(a, b, sag, thick) { Lattice.#put(this.wires, { a: [...a, sag], b: [...b, thick] }); }
  /** ink: [red, green, blue], hard: how strong, 1 is a red one at night. */
  shine(at, ink, hard, wide = 0.5) { Lattice.#put(this.lights, { at: [...at, wide], ink: [...ink, hard] }); }

  end() { for (const l of this.#lists) { l.g.instanceCount = l.n; shown(l); if (l.n) for (const a of Object.values(l.a)) { a.clearUpdateRanges(); a.addUpdateRange(0, a.itemSize * l.n); a.needsUpdate = true; } } }

  /** Makes the kinds that are near and brings their shaders to the card, before anybody flies there. */
  has(name) { return this.#kinds.has(name); }
  make(name) { this.#kind(name); }
}
