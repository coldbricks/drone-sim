// Everybody on the road, as one sees them: thousands at once for next to nothing. The worker says where they are ten times a second (drivers.js); the graphics card works out from two such moments where each one is right now, and turns
// its wheels. There are four shapes of every kind (tools/cars.mjs), the farther away the simpler. Under each lies its shadow, at night there are its lights and what they shine on.
import { CustomBlending, DataTexture, DoubleSide, DstColorFactor, DynamicDrawUsage, FloatType, Group, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, NearestFilter, OneFactor, RGBAFormat, ShaderMaterial, SrcColorFactor, TextureLoader, Vector2, Vector3, Vector4, ZeroFactor } from 'three';
import { AIR_PARS, SH } from './air.js';
import { CARS, NUMBERS } from './drivers.js';
import { INTO, ONTO, RIM } from './glow.js';
import { BLOCKS, OPEN } from './light.js';
import { shape } from './scans.js';

export const MOST = 4096; // so many bodies at most; a semi has two
export const PARKED = 1024; // and so many more stand on parking lots, with the numbers after those (lots.js)
const ALL = MOST + PARKED;
const ROW = 192, NEAR = 240, LESS = 80, FAR = 26, ROOM = { near: 96, less: 384, far: 1536, dot: MOST }; // pixels: how long something has to look for the finer shapes
/** What the lights and shadows need to know: where the front lamps are and the rear ones ([half the distance between them, how high, how far ahead]), and two boxes that throw the shadow: [half as wide, from, to how high, from, to how far ahead]. */
export const BUILT = {
  car: { front: [0.62, 0.68, 2.2], back: [0.66, 0.8, -2.24], low: [0.86, 0.22, 0.95, -2.25, 2.2], high: [0.7, 0.9, 1.46, -1.6, 0.8] },
  suv: { front: [0.7, 0.9, 2.2], back: [0.78, 1.05, -2.3], low: [0.95, 0.28, 1.1, -2.3, 2.3], high: [0.8, 1.1, 1.82, -2.2, 0.7] },
  pickup: { front: [0.76, 0.98, 2.78], back: [0.84, 1.06, -2.86], low: [0.96, 0.4, 1.4, -2.85, 2.8], high: [0.8, 1.4, 1.93, -0.9, 1.1] },
  boxtruck: { front: [0.95, 0.82, 3.62], back: [1.1, 1.0, -3.7], low: [1.1, 0.5, 2.5, 2.1, 3.65], high: [1.25, 0.95, 3.26, -3.7, 1.95] },
  tractor: { front: [0.95, 1.0, 3.62], back: [0.4, 0.8, -3.7], low: [1.1, 0.4, 1.9, -0.6, 3.7], high: [1.2, 1.2, 3.8, 0.2, 2.2] },
  schoolbus: { front: [0.9, 1.0, 4.2], back: [1.0, 1.25, -4.38], low: [1.25, 0.5, 1.9, -4.35, 4.3], high: [1.3, 1.5, 3.25, -4.35, 3.2] },
  garbage: { front: [0.81, 0.96, 4.2], back: [0.74, 0.66, -4.2], red: 0.4, low: [1.19, 0.45, 2.5, 2.1, 4.25], high: [1.32, 0.55, 3.15, -4.15, 2.15] },
  firetruck: { front: [0.89, 1.27, 4.46], back: [0.94, 0.66, -4.78], red: 9, low: [1.25, 0.5, 1.6, -4.75, 4.75], high: [1.25, 1.5, 2.7, -4.4, 4.3] },
  ambulance: { front: [0.8, 1.01, 3.58], back: [1.1, 0.52, -3.32], red: 9, low: [1.03, 0.4, 1.4, -3.3, 3.6], high: [1.24, 0.45, 2.61, -3.29, 0.9] },
  citybus: { front: [0.92, 1.12, 5.82], back: [1.14, 1.24, -5.7], low: [1.27, 0.43, 1.65, -5.9, 5.9], high: [1.26, 1.6, 2.97, -5.85, 5.5] },
  police: { front: [0.69, 0.69, 2.46], back: [0.63, 0.82, -2.52], low: [0.93, 0.24, 1.02, -2.65, 2.62], high: [0.72, 1, 1.52, -1.6, 1] },
  service: { front: [0.77, 1.18, 2.86], back: [0.81, 1.4, -2.74], red: 1.3, low: [1.06, 0.42, 1.4, -2.9, 2.95], high: [0.95, 1.4, 2.05, -2.7, 1.45] },
  towtruck: { front: [0.76, 1.04, 4.12], back: [0.86, 0.7, -3.62], low: [1.25, 0.45, 1.35, -4.1, 2.2], high: [1.15, 0.6, 2.72, 2.2, 4.1] },
  taxi: { front: [0.69, 0.7, 2.44], back: [0.64, 0.83, -2.52], low: [0.93, 0.24, 1.02, -2.62, 2.6], high: [0.72, 1, 1.52, -1.6, 1] },
  mail: { front: [0.78, 1.05, 2.64], back: [0.86, 1.48, -2.74], low: [1.03, 0.38, 1.3, -2.8, 2.85], high: [0.98, 1.3, 2.12, -2.72, 1.75] },
  trailer: { front: null, back: [0.98, 1.02, -7.3], red: 0.8, low: [0.9, 0.3, 1.1, -6.6, -3.9], high: [1.29, 1.05, 4.08, -7.28, 7.28] },
};

/** The lights of those who come when something happens: [how far to the left, how high, how far ahead, red 0, blue 1 or white 2, seen from everywhere 0, from the front 1 or from behind -1]. They flash in turns: the odd ones, then the even ones. */
export const FLASH = {
  police: [[0.36, 1.62, -0.3, 0, 0], [-0.36, 1.62, -0.3, 1, 0], [0.28, 0.62, 2.68, 1, 1], [-0.28, 0.62, 2.68, 0, 1], [0.42, 1.12, -2.0, 0, -1], [-0.42, 1.12, -2.0, 1, -1]],
  firetruck: [[0.48, 2.74, 3.5, 0, 0], [-0.48, 2.74, 3.5, 0, 0], [0.98, 0.95, 4.5, 0, 1], [-0.98, 0.95, 4.5, 2, 1], [1.12, 2.45, -4.45, 0, -1], [-1.12, 2.45, -4.45, 0, -1]],
  ambulance: [[1.0, 2.38, 0.98, 0, 1], [-1.0, 2.38, 0.98, 0, 1], [0.34, 2.38, 0.98, 2, 1], [-0.34, 2.38, 0.98, 0, 1], [1.04, 2.38, -3.34, 0, -1], [-1.04, 2.38, -3.34, 0, -1]],
};
const FLASHES = Object.keys(FLASH).map((name) => CARS.findIndex((c) => c.name === name));

/** Where one of them is, for a vertex shader. who.x is its number, who.y its color. In its own frame z is ahead, y up and x to its left. */
const PLACE = /* glsl */`
  uniform highp sampler2D carsA, carsB; uniform float carsMix; attribute vec2 who;
  struct Car { vec3 at, left, up, ahead; float way, steer, lit, fast; int kind; };
  vec4 carAt(highp sampler2D t, int i) { return texelFetch(t, ivec2(i % ${ROW}, i / ${ROW}), 0); }
  Car car(float id) {
    int i = int(id + .5) * 4; vec4 b0 = carAt(carsB, i), b1 = carAt(carsB, i + 1), b2 = carAt(carsB, i + 2), a0 = carAt(carsA, i), a1 = carAt(carsA, i + 1), a2 = carAt(carsA, i + 2);
    float m = a2.z == b2.z && a2.w == b2.w ? carsMix : 1., turn = b1.x - a1.x; // else somebody new has that number
    a0 = mix(a0, b0, m); float h = a1.x + (turn - 6.2831853 * floor(turn / 6.2831853 + .5)) * m, p = mix(a1.y, b1.y, m), k = mix(a1.z, b1.z, m);
    Car c; c.at = a0.xyz; c.way = a0.w; c.ahead = vec3(sin(h) * cos(p), sin(p), -cos(h) * cos(p)); vec3 left = vec3(-cos(h), 0., -sin(h)); c.left = normalize(left - vec3(0., k, 0.)); c.up = cross(c.ahead, c.left); c.steer = mix(a1.w, b1.w, m); c.lit = b2.x; c.fast = b2.y; c.kind = int(b2.w + .5) - 1;
    return c;
  }
  // a bit toward the eye: it stays where it is in the picture, but the ground far away is drawn too roughly to hide it
  vec4 pulled(vec4 mv, float more) { float far = length(mv.xyz); return vec4(mv.xyz * (1. - min(.35, (more + 1.7 * smoothstep(50., 420., far)) / far)), 1.); }
`;

const CORNERS = (many) => { const g = new InstancedBufferGeometry(), p = new Float32Array(12 * many), ix = []; for (let i = 0; i < many; i++) { for (const [k, [x, y]] of [[-1, -1], [1, -1], [1, 1], [-1, 1]].entries()) p.set([x, y, i], 12 * i + 3 * k); ix.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i, 4 * i + 2, 4 * i + 3); } g.setAttribute('position', new BufferAttribute(p, 3)); g.setIndex(ix); return g; };

/** The same, but cut across into so many parts, so it can bend. */
const STRIP = (n) => { const g = new InstancedBufferGeometry(), p = [], ix = []; for (let i = 0; i <= n; i++) { const y = 2 * (i / n) ** 1.4 - 1; p.push(-1, y, 0, 1, y, 0); if (i) ix.push(2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i); } g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setIndex(ix); return g; };

export class Cars {
  group = new Group();
  ready = false;
  seen = 0; // how many are in the picture
  #kinds = [];
  #lists = [];
  #due = 0;
  #data = null; // the newest numbers

  constructor(light) {
    this.light = light;
    this.group.visible = false;
    const map = () => { const t = new DataTexture(new Float32Array(ROW * Math.ceil(ALL * 4 / ROW) * 4), ROW, Math.ceil(ALL * 4 / ROW), RGBAFormat, FloatType); t.minFilter = t.magFilter = NearestFilter; t.needsUpdate = true; return t; };
    this.maps = [map(), map()];
    this.u = { carsA: { value: this.maps[0] }, carsB: { value: this.maps[1] }, carsMix: { value: 1 }, dark: { value: 0 }, clock: { value: 0 }, pixel: { value: 0.001 } };
    this.#flat();
  }

  /** The lists of who is drawn how: an attribute that every shape has. */
  #list(g, room) { const a = new InstancedBufferAttribute(new Float32Array(2 * room), 2); a.setUsage(DynamicDrawUsage); g.setAttribute('who', a); g.instanceCount = 0; const l = { g, a, d: a.array, n: 0, room }; this.#lists.push(l); return l; }

  /** Gets the models from the server. */
  load() {
    return this.loaded ??= Promise.all(CARS.map(async ({ name }, i) => {
      const get = (k, color) => new TextureLoader().loadAsync(`goods/${name}_${k}.avif`).then((t) => Object.assign(t, { flipY: false, anisotropy: 8, colorSpace: color ? 'srgb' : '', minFilter: LinearMipmapLinearFilter }));
      const [shapes, c, n, m] = await Promise.all([shape(`cars/${name}.glb`), get('c', true), get('n'), get('m')]), { gray, axles, back } = shapes.get('near').userData, k = this.#kinds[i] = { maps: [c, n, m] }, rear = [-CARS[i].len / 2 + 0.6, BUILT[name].red ?? 0]; // only what is behind this, and higher than that, is a lamp

      if (back && back[1] < 1.3 && BUILT[name].red === undefined) this.back[i].set(back[0], back[1], back[2]);
      const fine = this.#skin({ map: c, normalMap: n, roughnessMap: m }, gray, axles, rear), plain = this.#skin({}, gray, axles, rear);
      for (const level of ['near', 'less', 'far', 'dot']) {
        const from = shapes.get(level), g = new InstancedBufferGeometry();
        for (const [to, key] of [['position', 'position'], ['normal', 'normal'], ['uv', 'uv'], ['coat', 'color'], ['wheel', '_wheel']]) if (from.attributes[key]) g.setAttribute(to, from.attributes[key]);
        if (from.index) g.setIndex(from.index);
        k[level] = this.#list(g, ROOM[level]);
        const mesh = new Mesh(g, from.attributes.uv ? fine : plain);
        Object.assign(mesh, { frustumCulled: false, renderOrder: -1 });
        this.group.add(mesh);
      }
    })).then(() => { this.ready = true; });
  }

  /** Paint, glass and rubber: lit like everything else, with air in front of it. Without pictures every triangle has its own color. */
  #skin(maps, gray, axles, rear) {
    const { light, u } = this, own = Boolean(maps.map), m = new MeshStandardMaterial({ ...maps, metalnessMap: maps.roughnessMap ?? null, roughness: own ? 1 : 0.42, metalness: own ? 1 : 0.1, side: own ? DoubleSide : 0 });
    m.userData.warm = { value: 6 }; // the engine
    light.dress(m);
    const dressed = m.onBeforeCompile, z = axles.map((a) => a.z), first = axles[0];
    m.onBeforeCompile = (s) => {
      dressed(s);
      const { airSky, airLoss, airGain, airNightTop, airNightLow, airCloud, airNight, airClouds, airMurk } = light.uniforms;
      Object.assign(s.uniforms, u, { airSky, airLoss, airGain, airNightTop, airNightLow, airCloud, airNight, airClouds, airMurk, grayOf: { value: gray }, axles: { value: [0, 1, 2].map((i) => { const a = axles[i] ?? first; return new Vector3(a.z, a.y, a.r); }) }, turns: { value: z[0] > 0 ? 1 : 0 }, rear: { value: new Vector2(...rear) } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${PLACE}\nattribute float wheel; ${own ? '' : 'attribute vec4 coat; flat varying vec4 vCoat;'} uniform vec3 axles[3]; uniform float turns; flat varying vec3 vDye; varying vec3 vPart; flat varying float vLit, vRound;
          vec3 rolled(vec3 p, Car c, bool place) { if (wheel < .5) return p; vec3 a = axles[int(wheel + .5) - 1]; vec3 o = place ? vec3(0., a.y, a.x) : vec3(0.); p -= o;
            float t = mod(c.way, 6.2831853 * a.z) / a.z, s0 = sin(t), c0 = cos(t); p.yz = vec2(p.y * c0 - p.z * s0, p.y * s0 + p.z * c0);
            if (wheel < 1.5 && turns > .5) { float s1 = sin(-c.steer), c1 = cos(c.steer), mid = place ? (p.x < 0. ? -1. : 1.) * .84 : 0.; p.x -= mid; p.xz = vec2(p.x * c1 + p.z * s1, -p.x * s1 + p.z * c1); p.x += mid; } return p + o; }`)
        .replace('#include <beginnormal_vertex>', `Car me = car(who.x); vec3 n1 = rolled(normal, me, false), objectNormal = me.left * n1.x + me.up * n1.y + me.ahead * n1.z; vDye = mod(floor(vec3(who.y / 65536., who.y / 256., who.y)), 256.) / 255.; vLit = me.lit; vRound = wheel; ${own ? '' : 'vCoat = coat;'}`)
        .replace('#include <begin_vertex>', 'vPart = position; vec3 p1 = rolled(position, me, true), transformed = me.at + me.left * p1.x + me.up * p1.y + me.ahead * p1.z;')
        .replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position = projectionMatrix * pulled(mvPosition, .05);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nflat varying vec3 vDye; varying vec3 vPart; flat varying float vLit, vRound; uniform float grayOf, dark, clock; uniform vec2 rear; vec3 glow1 = vec3(0.); ${own ? '' : 'flat varying vec4 vCoat;'}`).replace('void main() {', `${AIR_PARS.replace('uniform vec3 airSun, ', 'uniform vec3 ')}\nvoid main() {`)
        .replace('#include <map_fragment>', `${own ? '#include <map_fragment>\nfloat takes1 = texture2D(roughnessMap, vRoughnessMapUv).r;' : 'diffuseColor.rgb = vCoat.rgb * vCoat.rgb * (.3 + .7 * vCoat.rgb); float takes1 = vCoat.a;'}
          if (vRound > .5) takes1 = 0.;
          { vec3 c0 = diffuseColor.rgb; float red1 = smoothstep(.03, .12, c0.r - 3. * max(c0.g, c0.b)) * step(vPart.z, rear.x) * step(rear.y, vPart.y), brakes = mod(vLit, 2.) >= 1. ? 1. : 0.;
            if (dot(vDye, vec3(1.)) > 0.) diffuseColor.rgb = mix(c0, vDye * vDye * (.3 + .7 * vDye) * min(1.3, dot(c0, vec3(.3333)) / grayOf), takes1);
            diffuseColor.rgb *= .8 / max(.8, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) * 1.12); glow1 = vec3(1., .035, .02) * red1 * (brakes * 1.6 + .5 * dark * step(-.5, vLit)); }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += glow1;')
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\nmetalnessFactor *= mix(1., .22, takes1); roughnessFactor = mix(roughnessFactor, .3, takes1);`)
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif (heatOn < .5) gl_FragColor.rgb = airBetween(gl_FragColor.rgb, inWorld - cameraPosition);');
    };
    m.customProgramCacheKey = () => `car ${own}`;
    return m;
  }

  /** What lies flat on the road or is only light: shadows, the light of the headlights, and the lamps themselves. */
  #flat() {
    const { light, u } = this, { sunBox, sunDepth, shadeSize, shadeEye, skyLight, sunLight, airSun, airLoss, airMurk, lift, heatOn, blockBox, blockDepth, blockOn, blockTop, blockPlan } = light.uniforms, names = CARS.map(({ name }) => BUILT[name]);
    const low = names.map(({ low: [w, a, b, c, d] }) => [new Vector3(w, (b - a) / 2, (d - c) / 2), new Vector3(0, (a + b) / 2, (c + d) / 2)]), high = names.map(({ high: [w, a, b, c, d] }) => [new Vector3(w, (b - a) / 2, (d - c) / 2), new Vector3(0, (a + b) / 2, (c + d) / 2)]);
    const N = CARS.length, boxes = { lowSize: { value: low.map(([s]) => s) }, lowMid: { value: low.map(([, m]) => m) }, highSize: { value: high.map(([s]) => s) }, highMid: { value: high.map(([, m]) => m) } }, about = { sunBox, sunDepth, shadeSize, shadeEye, skyLight, sunLight, airSun, airLoss, airMurk, lift, heatOn, blockBox, blockDepth, blockOn, blockTop, blockPlan, ...u };
    const add = (g, m, room, order) => { const l = this.#list(g, room), mesh = new Mesh(g, m); Object.assign(mesh, { frustumCulled: false, renderOrder: order }); this.group.add(mesh); l.mesh = mesh; return l; };
    // the shadow: everything on the road is multiplied by how much less light gets there. Two boxes do for the shape of a car
    this.shades = add(CORNERS(1), new ShaderMaterial({ uniforms: { ...about, ...boxes }, transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: ZeroFactor, blendDst: SrcColorFactor,
      vertexShader: `${PLACE} uniform vec3 lowSize[${N}], lowMid[${N}], highSize[${N}], highMid[${N}], airSun; varying vec3 vAt, vWorld; flat varying int vKind; flat varying vec3 vSun, vUp;
        void main() { Car c = car(who.x); vKind = c.kind; vSun = vec3(dot(airSun, c.left), dot(airSun, c.up), dot(airSun, c.ahead)); vUp = c.up; vec3 a = lowMid[vKind], s = lowSize[vKind], b = highMid[vKind], t = highSize[vKind];
          vec2 lo = min(a.xz - s.xz, b.xz - t.xz), hi = max(a.xz + s.xz, b.xz + t.xz), off = vSun.y > .02 ? -vSun.xz / vSun.y * (b.y + t.y) : vec2(0.); float l = length(off); if (l > 16.) off *= 16. / l;
          vec2 p = mix(min(lo, lo + off) - .8, max(hi, hi + off) + .8, position.xy * .5 + .5); vAt = vec3(p.x, 0., p.y); vec3 q = c.at + c.left * p.x + c.ahead * p.y; vec4 w = modelMatrix * vec4(q, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * pulled(viewMatrix * w, .45); }`,
      fragmentShader: `precision highp sampler2DShadow; uniform sampler2DShadow sunDepth; uniform mat4 sunBox[4]; uniform vec3 skyLight[9], sunLight, airSun, airLoss; uniform float lift, heatOn, airMurk; uniform vec3 lowSize[${N}], lowMid[${N}], highSize[${N}], highMid[${N}]; varying vec3 vAt, vWorld; flat varying int vKind; flat varying vec3 vSun, vUp; ${OPEN} ${BLOCKS} ${SH}
        float shade(vec3 o, vec3 d, vec3 s) { vec3 m = 1. / (d + 1e-5), n = m * o, k = abs(m) * s, a = -n - k, b = -n + k; float in0 = max(max(a.x, a.y), a.z), out0 = min(min(b.x, b.y), b.z); return smoothstep(0., .22 + .05 * max(0., in0), out0 - max(in0, 0.)); }
        float under(vec2 p, vec3 s, vec3 m) { vec2 d = abs(p - m.xz) - s.xz; float r = length(max(d, 0.)) + min(max(d.x, d.y), 0.); return 1. - smoothstep(-.45, .62, r); }
        void main() { if (heatOn > .5) discard; vec3 s1 = lowSize[vKind], m1 = lowMid[vKind], s2 = highSize[vKind], m2 = highMid[vKind];
          float dark1 = vSun.y > .02 && sunLight.g > 0. ? max(shade(vAt - m1, vSun, s1), shade(vAt - m2, vSun, s2)) : 0., near1 = max(under(vAt.xz, s1, m1), .8 * under(vAt.xz, s2, m2)) * .82;
          if (max(dark1, near1) < .004) discard; vec3 all = fromSky(skyLight, vUp), sky1 = mix(all, vec3(dot(all, vec3(.2126, .7152, .0722))), .88) * lift, sun1 = sunLight * max(0., dot(vUp, airSun)); if (sun1.g > 0.) sun1 *= openAbove(sunDepth, sunBox, vWorld + vUp * .25, vUp, airSun) * blocks(vWorld + vUp * .15, vUp, .5);
          vec3 left1 = (sun1 * (1. - dark1) + sky1 * (1. - near1)) / max(sun1 + sky1, vec3(1e-4)); float far = distance(vWorld, cameraPosition); gl_FragColor = vec4(mix(vec3(1.), left1, exp(-(airLoss.g + airMurk) * far)), 1.); }` }), 1024, -2);
    // what the headlights shine on: the road gets that much brighter, so one still sees what is on it
    // Close by that goes through the map of light in glow.js, so it falls on walls and other cars, too. Farther away it is painted onto the road
    const SHINE = `uniform vec3 skyLight[9]; uniform float dark, heatOn, lift; varying vec2 vAt; ${SH} float cone(vec2 p) { float d = max(p.y - 1.2, .1), a = p.x / d; return exp(-a * a * 16.) * smoothstep(1.2, 7., p.y) / (1. + d * d * .009) * smoothstep(46., 26., p.y); }
      float was() { return dot(max(fromSky(skyLight, vec3(0., 1., 0.)), vec3(0.)), vec3(.2126, .7152, .0722)) * lift; } // how bright the road is without it
      vec3 shine() { if (heatOn > .5 || dark <= 0.) discard; return vec3(1., .95, .84) * min(60., 3.4 * dark * (cone(vAt - vec2(.62, 0.)) + cone(vAt + vec2(.62, 0.))) / max(was(), .003)); }`;
    const AHEAD = `${PLACE} varying vec2 vAt; vec4 there() { Car c = car(who.x); int i = int(who.x + .5) * 4 + 3; vec2 h = mix(carAt(carsA, i).xy, carAt(carsB, i).xy, carsMix) / vec2(16., 42.), p = vec2(position.x * 7.5, mix(2., 46., position.y * .5 + .5)); vAt = p;
          float bend = (h.y - h.x) / 26.; vec3 flat1 = normalize(vec3(c.ahead.x, 0., c.ahead.z)); return modelMatrix * vec4(c.at + c.left * p.x + flat1 * p.y + vec3(0., (h.x - 16. * bend + bend * p.y) * p.y, 0.), 1.); }`;
    this.beams = add(STRIP(7), new ShaderMaterial({ uniforms: { ...about, glowBox: light.uniforms.glowBox }, transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: DstColorFactor, blendDst: OneFactor,
      vertexShader: `${AHEAD} varying vec3 vWorld; void main() { vec4 w = there(); vWorld = w.xyz; gl_Position = projectionMatrix * pulled(viewMatrix * w, .45 + .012 * vAt.y); }`,
      fragmentShader: `${SHINE} ${RIM} uniform vec3 airLoss; uniform float airMurk; varying vec3 vWorld; void main() { float left = 1. - glowRim(vWorld); if (left <= 0.) discard; gl_FragColor = vec4(shine() * left * exp(-(airLoss.g + airMurk) * distance(vWorld, cameraPosition)), 1.); }` }), 1024, -2);
    light.glow.add(new Mesh(this.beams.g, light.glow.material({ uniforms: about, vertexShader: `${AHEAD} ${ONTO} void main() { gl_Position = onto(there().xyz); }`, fragmentShader: `${SHINE} ${INTO} void main() { gl_FragColor = into(shine() * was()); }` })), this.group);
    // the lamps: two in front, two behind that also brake, and four that blink
    const spots = { front: { value: names.map(({ front }) => new Vector3(...(front ?? [0, -99, 0]))) }, back: { value: this.back = names.map(({ back }) => new Vector3(...back)) } };
    this.lamps = add(CORNERS(6), new ShaderMaterial({ uniforms: { ...about, ...spots }, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
      vertexShader: `${PLACE} uniform vec3 front[${N}], back[${N}], airLoss; uniform float pixel, dark, clock, airMurk; varying vec2 vAt; flat varying vec3 vInk;
        void main() { Car c = car(who.x); int n = int(position.z + .5); float side = n % 2 == 0 ? 1. : -1., brakes = mod(c.lit, 2.) >= 1. ? 1. : 0., turns = mod(c.lit, 8.), l = turns >= 4. ? -1. : turns >= 2. ? 1. : 0., on = 0., wide = .16, way = 1.; vec3 f = front[c.kind], b = back[c.kind], p = vec3(0.), ink = vec3(0.);
          if (n < 2) { p = vec3(side * f.x, f.y, f.z); ink = vec3(1., .95, .85); on = f.y < 0. ? 0. : .12 + 2.6 * dark; wide = .15 + .1 * dark; }
          else if (n < 4) { p = vec3(side * b.x, b.y, b.z); ink = vec3(1., .035, .02); on = .85 * dark + brakes * (1. + 1.6 * dark); way = -1.; wide = .14 + .05 * brakes; }
          else { bool flash = l != 0. && fract(clock * 1.45 + fract(who.x * .37)) < .52; p = n == 4 ? vec3(l * f.x * 1.12, f.y, f.z - .1) : vec3(l * b.x * 1.04, b.y + .05, b.z); way = n == 4 ? 1. : -1.; ink = vec3(1., .42, .03); on = flash && !(n == 4 && f.y < 0.) ? 1.6 : 0.; wide = .12; }
          vec4 mv = modelViewMatrix * vec4(c.at + c.left * p.x + c.up * p.y + c.ahead * (p.z + way * .05), 1.); float far = length(mv.xyz), toward = dot(normalize(cameraPosition - (modelMatrix * vec4(c.at, 1.)).xyz), normalize(mat3(modelMatrix) * c.ahead)) * way, one = far * pixel, glare = n < 2 ? pow(max(0., toward), 24.) * dark : 0.;
          float big = max(wide * mix(.55, 1., dark), one * 1.15) + .0024 * far * glare, thin = min(1., wide * wide * 9. / (one * one)); on *= n < 4 ? mix(smoothstep(18., 90., far), 1., dark) : 1.; vInk = ink * on * smoothstep(-.02, .22, toward) * (1. + .8 * glare) * mix(thin, 1., .35 * dark) * mix(1., 1. / (1. + far / 700.), dark) * exp(-(airLoss.g + airMurk) * far); vAt = position.xy;
          mv = pulled(mv, .3); mv.xy += position.xy * big * 2.2; gl_Position = dot(vInk, vec3(1.)) < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * mv; }`,
      fragmentShader: 'uniform float heatOn; varying vec2 vAt; flat varying vec3 vInk; void main() { float r = dot(vAt, vAt); if (r > 1. || heatOn > .5) discard; gl_FragColor = vec4(vInk * (exp(-r * 7.) + .5 * smoothstep(.22, .06, r)) * (1. - r), 0.); }' }), MOST, 3);
    // the flashing lights: who.y says whose they are, see FLASH. Each side has its turn, about once a second and a half, with two short flashes in it
    const TURN = 'float turn(float id, float side) { return fract(clock * 1.35 + fract(id * .377) + side * .5); }', LIT = FLASHES.length * 6, flash = { flashAt: { value: Object.values(FLASH).flatMap((l) => l.map(([x, y, z, ink, way]) => new Vector4(x, y, z, 10 * ink + way + 1))) } };
    this.flashes = add(CORNERS(6), new ShaderMaterial({ uniforms: { ...about, ...flash }, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
      vertexShader: `${PLACE} uniform vec4 flashAt[${LIT}]; uniform vec3 airLoss; uniform float pixel, dark, clock, airMurk; varying vec2 vAt; flat varying vec3 vInk; ${TURN}
        void main() { Car c = car(who.x); int n = int(position.z + .5); vec4 f = flashAt[int(who.y + .5) * 6 + n]; float kind = floor(f.w / 10. + .01), way = f.w - 10. * kind - 1., t = turn(who.x, n % 2 == 0 ? 0. : 1.), on = t < .12 || (t > .2 && t < .34) ? 1. : 0.;
          vec3 ink = kind < .5 ? vec3(1., .03, .02) : kind < 1.5 ? vec3(.06, .16, 1.) : vec3(1., .96, .9);
          vec4 mv = modelViewMatrix * vec4(c.at + c.left * f.x + c.up * f.y + c.ahead * f.z, 1.); float far = length(mv.xyz), toward = dot(normalize(cameraPosition - (modelMatrix * vec4(c.at, 1.)).xyz), normalize(mat3(modelMatrix) * c.ahead)) * way, one = far * pixel;
          float wide = .15 + .1 * dark, big = max(wide, one * 1.5) + .0042 * far * (.35 + .65 * dark), thin = min(1., wide * wide * 14. / (one * one)); vInk = ink * on * (way == 0. ? 1. : smoothstep(-.05, .2, toward)) * (kind < 1.5 && kind > .5 ? 2.2 : 1.35) * (1.5 + 2.2 * dark) * mix(thin, 1., .3 + .5 * dark) * exp(-(airLoss + airMurk) * far); vAt = position.xy;
          mv = pulled(mv, .35); mv.xy += position.xy * big * 2.2; gl_Position = on < .5 ? vec4(2., 2., 2., 1.) : projectionMatrix * mv; }`,
      fragmentShader: 'uniform float heatOn; varying vec2 vAt; flat varying vec3 vInk; void main() { float r = dot(vAt, vAt); if (r > 1. || heatOn > .5) discard; gl_FragColor = vec4(vInk * (exp(-r * 8.) + .6 * smoothstep(.16, .04, r)) * (1. - r), 0.); }' }), 24, 3);
    light.glow.add(new Mesh(this.flashes.g, light.glow.material({ uniforms: { ...about, ...flash }, // and at night what they shine on, all around, in soft pulses
      vertexShader: `${PLACE} uniform vec4 flashAt[${LIT}]; uniform float clock; varying vec2 vAt; flat varying vec3 vInk; ${TURN} ${ONTO}
        void main() { Car c = car(who.x); int n = int(position.z + .5); vec4 f = flashAt[int(who.y + .5) * 6 + n]; float kind = floor(f.w / 10. + .01), t = turn(who.x, n % 2 == 0 ? 0. : 1.); vec3 ink = kind < .5 ? vec3(1., .03, .02) : kind < 1.5 ? vec3(.05, .14, 1.) : vec3(1., .96, .9);
          float on = n < 2 ? smoothstep(0., .1, t) * smoothstep(.5, .3, t) : 0.; vInk = ink * on; vAt = position.xy; vec3 w = (modelMatrix * vec4(c.at + c.left * (f.x * 5. + position.x * 17.) + c.ahead * (f.z + position.y * 17.), 1.)).xyz; gl_Position = on <= 0. ? vec4(2., 2., 2., 1.) : onto(w); }`,
      fragmentShader: `uniform float heatOn, dark; varying vec2 vAt; flat varying vec3 vInk; ${INTO} void main() { float r = dot(vAt, vAt); if (r > 1. || heatOn > .5) discard; gl_FragColor = into(vInk * dark * 2.6 * (1. - r) * (1. - r) / (1. + 9. * r)); }` })), this.group);
  }

  /** Pictures onto the graphics card one by one, so that nothing stalls later. */
  async warm(renderer) { await this.load(); for (const k of this.#kinds) for (const t of k.maps) { renderer.initTexture(t); await new Promise(requestAnimationFrame); } }

  /** One that is parked, or null: nobody anymore. id: from MOST on, d: its numbers. */
  stand(id, d) { for (const t of [this.u.carsA.value, this.u.carsB.value]) { t.image.data.fill(0, id * NUMBERS, (id + 1) * NUMBERS); if (d) t.image.data.set(d, id * NUMBERS); t.needsUpdate = true; } this.#data ??= this.u.carsB.value.image.data; this.#due = 0; }

  /** What everybody is like right now, NUMBERS each. */
  get now() { return this.#data; }

  /** New numbers from the worker: NUMBERS for each body. Those that are parked stay as they are. */
  take(data) {
    const { u } = this, [a, b] = [u.carsB.value, u.carsA.value];
    b.image.data.set(data.subarray(0, MOST * NUMBERS));
    b.needsUpdate = true;
    u.carsA.value = a;
    u.carsB.value = b;
    this.#data = b.image.data;
    this.#due = 0;
  }

  /** Both moments as they are now, or put back. */
  both(were) { const { u } = this, two = [u.carsA.value, u.carsB.value]; if (!were) return two.map((t) => t.image.data.slice()); two.forEach((t, i) => { t.image.data.set(were[i]); t.needsUpdate = true; }); this.#data = two[1].image.data; this.#due = 0; return were; }

  /** Two moments of the replay: { ids, d } each. */
  pair(...moments) { const { u } = this; [u.carsA.value, u.carsB.value].forEach((t, i) => { const { ids, d } = moments[i], to = t.image.data; to.fill(0); ids.forEach((id, k) => to.set(d.subarray(k * NUMBERS, (k + 1) * NUMBERS), id * NUMBERS)); t.needsUpdate = true; }); this.#data = u.carsB.value.image.data; this.#due = 0; }

  /** Whose number that is right now. */
  born(i) { return this.#data?.[i * NUMBERS + 10] ?? 0; }

  eye = new Vector3(); // where one looks from, in the group's frame

  /** paint: what color each body has. */
  paint = new Float32Array(ALL);

  gone = new Int32Array(ALL); // whoever became a thing: the number of the last moment that still has them

  /** One of them does not drive anymore. until: moments up to this one still have them. */
  drop(i, until) { this.gone[i] = until; this.#due = 0; }

  /** Everybody near a spot, in another frame: { id, kind, born, p, v, h }. m: from the group's frame to that one, which stands upright, too. */
  around(m, x, z, reach) {
    const d = this.#data, was = this.u.carsA.value.image.data, e = m.elements, out = [];
    if (!d) return out;
    for (let i = 0, o = 0; i < ALL; i++, o += NUMBERS) {
      if (!d[o + 11] || this.gone[i]) continue;
      const u = e[0] * d[o] + e[4] * d[o + 1] + e[8] * d[o + 2] + e[12] - x, w = e[2] * d[o] + e[6] * d[o + 1] + e[10] * d[o + 2] + e[14] - z;
      if (Math.abs(u) > reach || Math.abs(w) > reach) continue;
      const b = this.#body(i), [a, y, c] = b.p, [p, q, r] = b.v;
      b.p = [e[0] * a + e[4] * y + e[8] * c + e[12], e[1] * a + e[5] * y + e[9] * c + e[13], e[2] * a + e[6] * y + e[10] * c + e[14]];
      b.v = [e[0] * p + e[4] * q + e[8] * r, e[1] * p + e[5] * q + e[9] * r, e[2] * p + e[6] * q + e[10] * r];
      out.push(b);
    }
    return out;
  }

  /** One of them as it is shown right now, in the group's frame. */
  #body(i) {
    const d = this.#data, was = this.u.carsA.value.image.data, o = i * NUMBERS, same = was && was[o + 10] === d[o + 10] && was[o + 11] === d[o + 11], m = same ? this.u.carsMix.value : 1, at = (k) => (same ? was[o + k] + (d[o + k] - was[o + k]) * m : d[o + k]);
    const turn = same ? d[o + 4] - was[o + 4] : 0, h = d[o + 4] - (turn - 2 * Math.PI * Math.floor(turn / (2 * Math.PI) + 0.5)) * (1 - m), up = at(5), fast = d[o + 9];
    return { id: i, kind: d[o + 11] - 1, born: d[o + 10], p: [at(0), at(1), at(2)], h, up, lean: at(6), v: same ? [0, 1, 2].map((k) => (d[o + k] - was[o + k]) * 10) : [fast * Math.sin(h), 0, -fast * Math.cos(h)] };
  }
  /** The same, or null if nobody has that number. */
  body(i) { return this.#data?.[i * NUMBERS + 11] && !this.gone[i] ? this.#body(i) : null; }

  /** Is a spot of the scene in one of them? m: from the group's frame to the scene, boxes: see crash.js. */
  at(m, pos, boxes, r = 0) {
    const d = this.#data, e = m.elements, x = pos.x - e[12], y = pos.y - e[13], z = pos.z - e[14], a = e[0] * x + e[1] * y + e[2] * z, b = e[4] * x + e[5] * y + e[6] * z, c = e[8] * x + e[9] * y + e[10] * z;
    if (!d) return null;
    for (let i = 0, o = 0; i < ALL; i++, o += NUMBERS) {
      if (!d[o + 11] || Math.abs(d[o] - a) > 12 || Math.abs(d[o + 2] - c) > 12 || Math.abs(d[o + 1] - b) > 8 || this.gone[i]) continue;
      const t = this.#body(i), k = boxes[t.kind], s = Math.sin(t.h), f = Math.cos(t.h), u = a - t.p[0], w = c - t.p[2], ahead = u * s - w * f, side = u * f + w * s;
      if (Math.abs(side) < k.wide + r && b > t.p[1] - 0.5 && b < t.p[1] + k.tall + r && ahead > k.back - r && ahead < k.front + r) return { ...t, v: { x: e[0] * t.v[0] + e[4] * t.v[1] + e[8] * t.v[2], y: e[1] * t.v[0] + e[5] * t.v[1] + e[9] * t.v[2], z: e[2] * t.v[0] + e[6] * t.v[1] + e[10] * t.v[2] } };
    }
    return null;
  }

  /** Once per picture. mix: how far it is from the older numbers to the newer ones, eye: where one looks from, ahead: which way (both in the frame of the group), wide: the cosine of half the picture's angle, pixel: how large one pixel is one meter away, dark: how much night it is. */
  tick({ mix, eye, ahead, wide, pixel, dark, clock }) {
    const { u } = this, d = this.#data, now = performance.now();
    this.group.visible = this.ready && Boolean(d);
    if (!this.group.visible) return;
    this.eye.copy(eye);
    u.carsMix.value = mix; u.dark.value = dark; u.clock.value = clock; u.pixel.value = pixel;
    if (now < this.#due) return;
    this.#due = now + 14;
    for (const l of this.#lists) l.n = 0;
    const { shades, beams, lamps, flashes } = this, put = (l, i, c) => { if (l.n < l.room) { l.d[2 * l.n] = i; l.d[2 * l.n + 1] = c; l.n++; } };
    let seen = 0;
    for (let i = 0, o = 0; i < ALL; i++, o += NUMBERS) {
      const kind = d[o + 11];
      if (!kind || this.gone[i]) continue;
      const x = d[o] - eye.x, y = d[o + 1] - eye.y, z = d[o + 2] - eye.z, far = Math.sqrt(x * x + y * y + z * z) || 1;
      if (far > 26 && (x * ahead.x + y * ahead.y + z * ahead.z) / far < wide - 14 / far) continue;
      const k = this.#kinds[kind - 1], size = CARS[kind - 1].len / (far * pixel) * (kind === 5 ? 0.4 : 1), c = this.paint[i];
      if (size < 0.7) continue;
      seen++;
      const level = size > NEAR && k.near.n < k.near.room ? k.near : size > LESS && k.less.n < k.less.room ? k.less : size > FAR && k.far.n < k.far.room ? k.far : k.dot;
      put(level, i, c);
      if (size > 9) put(shades, i, c);
      if (i >= MOST) continue; // nobody sits in it
      if (dark > 0.02 && size > 4 && CARS[kind - 1].name !== 'trailer') put(beams, i, c);
      put(lamps, i, c);
      if (d[o + 8] >= 8 && size > 1.5) put(flashes, i, Math.max(0, FLASHES.indexOf(kind - 1)));
    }
    this.seen = seen;
    for (const l of this.#lists) { l.g.instanceCount = l.n; if (l.n) { l.a.clearUpdateRanges(); l.a.addUpdateRange(0, 2 * l.n); l.a.needsUpdate = true; } }
  }
}
