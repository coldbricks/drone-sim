// The real planes in the air around here (traffic.js), as one sees them: models that other people made and gave away (web/planes/CREDITS.txt), as long as the real ones, in the colors of their airline as far as they are known, with
// their lights, their gear down when they are low, and a white trail when they are high up in the cold. tools/planes.mjs makes them.
import { BufferAttribute, BufferGeometry, CircleGeometry, Color, CustomBlending, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, OneFactor, PlaneGeometry, Points, Quaternion, ShaderMaterial, Vector3, ZeroFactor } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AIR_PARS } from './air.js';
import { BUILD } from './downed.js';
import { shape, tail } from './traffic.js';
import { picture } from './pictures.js';

const MOST = 48, TORN = 24, FAR = 70; // so many of one kind at once; below so many pixels the light one will do
const RAD = Math.PI / 180, COLD = 8800; // meters: from there on it is cold enough for a trail, nearly always
/** Where the tail begins, in lengths of the plane: [how far back, how high], and who really flies it the way it is painted. */
const KINDS = {
  a320: { fin: [0.24, 0.004], own: { baw: /^(BAW|SHT|CFE)/ } }, b767: { fin: [0.25, -0.014] }, b777: { fin: [0.3, -0.004] }, a380: { fin: [0.24, -0.032] }, cl60: { fin: [0.165, 0.042] }, b737: { fin: [0.24, -0.018], own: { swa: /^SWA/ } }, crj9: { fin: [0.27, 0.026] }, e145: { fin: [0.22, 0.024] }, e170: { fin: [0.22, -0.006], own: { ual: /^(UAL|ASH)/ } }, c130: { fin: [0.18, -0.02], own: { raf: /^RRR/ }, prop: true }, c17: { fin: [9, 9], own: { raf: /^RRR/ } }, c172: { fin: [9, 9], prop: true }, heli: { fin: [0.32, -0.01] }, as35: { fin: [0.37, 0.004], own: { sky: /^SKY1$/ } },
};
const GRAY = new Color(0x767f86), OLIVE = new Color(0x4b4f3b), WHITE = new Color(0xffffff);
const OWN = [0x1d3f72, 0x8c1a1f, 0x2b3036, 0xb8bcc0, 0xb08a1e, 0x14573a, 0x3d6d9e, 0xa8481a]; // tails of those that belong to nobody one knows
const _m = new Matrix4(), _n = new Matrix4(), _t = new Matrix4(), _c = new Color(), _p = new Vector3(), _q = new Quaternion(), _s = new Vector3(), _v = new Vector3();

/** What a plane of a type looks like: { model: which of ours, paint: whose colors it has, or null }. */
export function painted(p) {
  const s = shape(p), own = s && KINDS[s.model]?.own, paint = own && Object.keys(own).find((k) => own[k].test(p.call ?? ''));
  return s && { ...s, paint: paint ?? null };
}
/** How a plane lies in the air: what it climbs, and what its wings need. In degrees. speed: meters per second. */
export const nose = ({ climb = 0, speed = 0, down = false }) => (down ? 0 : climb + 2.4 + 4.5 * Math.min(1, Math.max(0, (95 - speed) / 40)) * (speed > 45 ? 1 : 0.2));
/** Is its gear out? low: how high it is over the closest airport, in meters, or null. */
export const wheels = ({ down, speed }, low) => down || (low !== null && low < 560 && speed < 105);

const POINTS = { vertexShader: 'attribute vec4 tint; attribute float wide; uniform vec2 dot0; varying vec4 ink; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; float far = max(1., -p.z), one = far * dot0.x, big = max(wide, one * dot0.y); ink = vec4(tint.rgb * tint.a, 1.) * min(1., .3 + 2600. / far); gl_PointSize = 2. * big / one; if (tint.a <= .001) gl_Position = vec4(2., 2., 2., 1.); }',
  fragmentShader: 'varying vec4 ink; void main() { vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); if (r > 1.) discard; gl_FragColor = vec4(ink.rgb * (exp(-r * 5.) + .8 * smoothstep(.3, .1, r)), 0.); }' };
const LAMPS = 9;

/** How high the middle of a hull is, in 16 slices from its nose to its tail: halfway between its belly and its back. Its fin and its wings do not count. at: the spots of a model that is one long, r: how wide its hull is, from the middle. */
export function axis(at, r) {
  const low = new Array(16).fill(Infinity), high = new Array(16).fill(-Infinity);
  for (let i = 0; i < at.count; i++) { const x = Math.abs(at.getX(i)), y = at.getY(i), k = Math.max(0, Math.min(15, Math.floor((at.getZ(i) + 0.5) * 16))); if (x < 0.12 * r || x > 0.55 * r) continue; low[k] = Math.min(low[k], y); high[k] = Math.max(high[k], y); }
  const mid = low.map((l, k) => (high[k] > l ? Math.min((l + high[k]) / 2, l + 1.15 * r) : null)), known = mid.map((m, k) => (m === null ? -1 : k)).filter((k) => k >= 0);
  return mid.map((m, k) => m ?? (known.length ? mid[known.reduce((a, b) => (Math.abs(b - k) < Math.abs(a - k) ? b : a))] : 0));
}

export class Planes {
  group = new Group();
  #kinds = new Map(); // "b737 swa" -> { ready, parts: { body, gear, blades, far }, discs, know }
  #models = new Map();
  #n = 0;

  constructor(light) {
    this.light = light;
    this.group.visible = false;
    const g = this.lamps = new BufferGeometry(), n = LAMPS * 160, at = (k) => { const a = new BufferAttribute(new Float32Array(k * n), k); a.setUsage(DynamicDrawUsage); return a; };
    g.setAttribute('position', at(3)); g.setAttribute('tint', at(4)); g.setAttribute('wide', at(1));
    this.dot = { value: { x: 0.001, y: 1.7, isVector2: true } };
    const lamps = new Points(g, new ShaderMaterial({ ...POINTS, uniforms: { dot0: { value: this.dot.value } }, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor }));
    lamps.frustumCulled = false;
    lamps.renderOrder = 3;
    this.trails = this.#white();
    this.group.add(lamps, this.trails);
  }

  /** The white trails: ribbons that always turn their wide side to the eye. */
  #white() {
    const { airSky, airSun, airLoss, airGain, airNightTop, airNightLow, airCloud, airNight, airClouds, airMurk, sunLight, skyLight, heatOn } = this.light.uniforms, g = new PlaneGeometry(1, 1, 1, 40).translate(0, 0.5, 0);
    g.setAttribute('way', new InstancedBufferAttribute(new Float32Array(4 * MOST), 4)); // to where, from its tail on, and how wide it is there
    const m = new InstancedMesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, uniforms: { airSky, airSun, airLoss, airGain, airNightTop, airNightLow, airCloud, airNight, airClouds, airMurk, sunLight, skyLight, heatOn },
      vertexShader: 'attribute vec4 way; varying vec2 at; varying vec3 from; void main() { at = vec2(position.x * 2., position.y); vec3 p = instanceMatrix[3].xyz + way.xyz * at.y, e = p - cameraPosition, s = normalize(cross(way.xyz, e) + 1e-6); p += s * at.x * way.w * (.06 + .94 * pow(at.y, .6)); from = p - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }',
      fragmentShader: `${AIR_PARS} uniform vec3 sunLight, skyLight[9]; uniform float heatOn; varying vec2 at; varying vec3 from; float dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float soft(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(dice(i), dice(i + vec2(1., 0.)), f.x), mix(dice(i + vec2(0., 1.)), dice(i + 1.), f.x), f.y); }
        void main() { float n = soft(vec2(at.x * 1.7, at.y * 90.)) * .6 + soft(vec2(at.x * 4., at.y * 260.)) * .4, a = (1. - at.x * at.x) * smoothstep(0., .012, at.y) * pow(1. - at.y, 1.4) * mix(1., .35 + 1.3 * n, smoothstep(.05, .4, at.y)); if (heatOn > .5) discard;
          vec3 c = sunLight * .3 + max(skyLight[0], vec3(0.)) * 1.1; gl_FragColor = vec4(airBetween(c, from), clamp(a * .8, 0., 1.)); }` }), MOST);
    m.instanceMatrix.setUsage(DynamicDrawUsage);
    Object.assign(m, { frustumCulled: false, count: 0, renderOrder: 2 });
    return m;
  }

  /** The surface of one kind: lit like everything else, with air in front of it. plain: a white one, whose tail gets the colors of its airline. torn: { r, tail } for one that came apart (downed.js): only what is left of it can be seen, with ragged edges that burn, and one looks into it. */
  #skin(map, { fin }, plain, torn = null) {
    const m = new MeshStandardMaterial({ map, roughness: 0.38, metalness: 0 }), { light } = this;
    m.userData.warm = { value: 4 };
    light.dress(m);
    const dressed = m.onBeforeCompile;
    m.onBeforeCompile = (s) => {
      dressed(s);
      const { airSky, airLoss, airGain, airNightTop, airNightLow, airCloud, airNight, airClouds, airMurk } = light.uniforms;
      Object.assign(s.uniforms, { airSky, airLoss, airGain, airNightTop, airNightLow, airCloud, airNight, airClouds, airMurk, fin: { value: { x: fin[0], y: fin[1], isVector2: true } } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 coat, tailed; varying vec3 vCoat, vTail, vPart;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCoat = coat; vTail = tailed; vPart = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCoat, vTail, vPart; uniform vec2 fin;').replace('void main() {', `${AIR_PARS.replace('uniform vec3 airSun, ', 'uniform vec3 ')}\nvoid main() {`)
        .replace('#include <map_fragment>', `#include <map_fragment>${plain ? '\n{ float back0 = fin.x + max(0., .06 - (vPart.y - fin.y)) * .9; diffuseColor.rgb *= vPart.z > back0 && vPart.y > fin.y && abs(vPart.x) < .02 ? vTail : vCoat; }' : ''}`)
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif (heatOn < .5) gl_FragColor.rgb = airBetween(gl_FragColor.rgb, inWorld - cameraPosition);');
    };
    if (torn) {
      const whole = m.onBeforeCompile;
      m.side = DoubleSide;
      m.onBeforeCompile = (s) => {
        whole(s);
        Object.assign(s.uniforms, { build: { value: { x: torn.r, y: torn.tail, isVector2: true } }, glows: this.clock, hull: { value: torn.hull } });
        s.vertexShader = s.vertexShader.replace('attribute vec3 coat, tailed;', 'attribute vec3 coat, tailed; attribute vec4 has, wings; varying vec4 vHas, vWings;').replace('vPart = position;', 'vPart = position; vHas = has; vWings = wings;'); // has: from where to where of its hull, how much it burns, chance, wings: the same for the left and the right one
        s.fragmentShader = s.fragmentShader.replace('uniform vec2 fin;', `uniform vec2 fin, build; uniform float glows, hull[16]; varying vec4 vHas, vWings;
          float dice3(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
          float lump(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(mix(dice3(i), dice3(i + vec3(1., 0., 0.)), f.x), mix(dice3(i + vec3(0., 1., 0.)), dice3(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(dice3(i + vec3(0., 0., 1.)), dice3(i + vec3(1., 0., 1.)), f.x), mix(dice3(i + vec3(0., 1., 1.)), dice3(i + 1.), f.x), f.y), f.z); }
          float torn;`)
          .replace('void main() {', `void main() {
          { float n = (lump(vPart * 46. + vHas.w * 9.) - .5) * .05 + (lump(vPart * 150.) - .5) * .018, a = abs(vPart.x);
            if (a > build.x * 1.06 && vPart.z < build.y) { vec2 w = vPart.x < 0. ? vWings.xy : vWings.zw; torn = min(a + n - w.x, w.y - a - n); if (w.x <= build.x) torn = a < build.x * 1.6 ? torn : w.y - a - n; } else torn = min(vPart.z + n - vHas.x, vHas.y - vPart.z - n);
            if (torn < 0.) discard; }`)
          .replace('#include <map_fragment>', '#include <map_fragment>\nfloat slice = clamp((vPart.z + .5) * 16. - .5, 0., 14.999), axis = mix(hull[int(slice)], hull[int(slice) + 1], fract(slice)); bool within1 = abs(vPart.x) < build.x * 1.1 && abs(vPart.y - axis) < build.x * 1.25 && dot(cross(dFdx(vPart), dFdy(vPart)).xy, vec2(vPart.x, vPart.y - axis)) < 0.;\n{ float hot = vHas.z, soot = hot * smoothstep(.16, .0, torn) * (.55 + .6 * lump(vPart * 30. + 3.)) + hot * .18 + hot * .75 * smoothstep(.38, .72, lump(vPart * vec3(9., 9., 4.) + vHas.w * 5.)); diffuseColor.rgb *= mix(1., .06, clamp(soot, 0., 1.)); if (within1) { float rib = smoothstep(.35, .5, abs(fract(vPart.z * 70.) - .5)) * .5 + smoothstep(.36, .5, abs(fract(atan(vPart.y, vPart.x) * 5.) - .5)) * .3; diffuseColor.rgb = mix(vec3(.10, .105, .08), vec3(.22, .23, .2), rib) * mix(1., .25, hot); } }')
          .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); if (dot(normal, cross(dFdx(vViewPosition), dFdy(vViewPosition))) < 0.) normal = -normal; nonPerturbedNormal = normal; // some models have a second skin that faces in')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float e = vHas.z * smoothstep(.022, .0, torn) * (.35 + .9 * lump(vPart * 90. + vec3(0., 0., glows * 3.))); totalEmissiveRadiance += vec3(5., 1.25, .12) * e * e; if (within1) totalEmissiveRadiance += vec3(2.6, .62, .06) * vHas.z * smoothstep(.5, .85, lump(vPart * 26. + vec3(0., glows * 1.3, glows * -2.))); }');
      };
    }
    m.customProgramCacheKey = () => `plane ${plain} ${Boolean(torn)}`;
    return m;
  }

  /** The shapes of one model, once. */
  #model(name) {
    let m = this.#models.get(name);
    if (!m) this.#models.set(name, m = new GLTFLoader().loadAsync(`planes/${name}.glb`).then((g) => { const out = { ...g.userData }; g.scene.traverse((o) => { if (o.isMesh) out[o.name] = o.geometry; }); return out; }));
    return m;
  }

  /** One kind in one paint. It is fetched the first time somebody needs it. */
  #kind(model, paint) {
    const key = paint ? `${model} ${paint}` : model;
    let k = this.#kinds.get(key);
    if (k) return k;
    this.#kinds.set(key, k = { ready: false, n: { body: 0, gear: 0, blades: 0, far: 0, discs: 0 } });
    const pic = picture(`planes/${model}${paint ? `_${paint}` : ''}.avif`);
    k.loading = Promise.all([this.#model(model), pic]).then(([know, map]) => {
      const skin = this.#skin(map, KINDS[model], !paint && !['c172', 'c17'].includes(model)), coat = new InstancedBufferAttribute(new Float32Array(3 * MOST), 3), tailed = new InstancedBufferAttribute(new Float32Array(3 * MOST), 3);
      k.parts = {};
      for (const part of ['body', 'gear', 'blades', 'far']) {
        if (!know[part]) continue;
        const g = know[part].clone(), c = coat.clone(), t = tailed.clone(), mesh = new InstancedMesh(g, skin, MOST);
        g.setAttribute('coat', c); g.setAttribute('tailed', t);
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        Object.assign(mesh, { frustumCulled: false, count: 0 });
        k.parts[part] = mesh;
        this.group.add(mesh);
      }
      if (know.props?.length) { // propellers that turn: one only sees a shine
        k.parts.discs = Object.assign(new InstancedMesh(new CircleGeometry(1, 40), new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, uniforms: { sunLight: this.light.uniforms.sunLight }, vertexShader: 'varying vec2 at; void main() { at = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
          fragmentShader: 'uniform vec3 sunLight; varying vec2 at; void main() { float r = length(at), a = atan(at.y, at.x), edge = fwidth(r); gl_FragColor = vec4(mix(vec3(.02), vec3(.5, .4, .06), smoothstep(.9, .93, r)) * (.2 + sunLight * .3), (.1 + .1 * pow(abs(cos(a)), 6.)) * smoothstep(1., 1. - 2. * edge - .01, r)); }' }), 4 * MOST), { frustumCulled: false, count: 0, renderOrder: 2 });
        this.group.add(k.parts.discs);
      }
      Object.assign(k, { know, map, ready: true });
    }).catch((err) => { k.lost = err.message; });
    return k;
  }

  clock = { value: 0 };
  /** What is left of those that came apart. list: [{ model, paint, coat, back, long, has, burns, luck, m: how it lies, as a Matrix4 }]. */
  broken(list, clock) {
    this.clock.value = clock;
    for (const k of this.#kinds.values()) if (k.torn) k.torn.count = 0;
    for (const p of list) {
      const k = this.#kind(p.model, p.paint);
      if (!k.ready) continue;
      const mesh = k.torn ??= this.#tear(k, p), i = mesh.count, { hull, left, right } = p.has, none = [9, 9], a = mesh.geometry.attributes;
      if (i >= TORN) continue;
      mesh.count++;
      mesh.setMatrixAt(i, p.m);
      a.coat.setXYZ(i, p.coat.r, p.coat.g, p.coat.b);
      a.tailed.setXYZ(i, p.back.r, p.back.g, p.back.b);
      a.has.setXYZW(i, ...(hull ? [hull[0] < -0.49 ? -1 : hull[0], hull[1] > 0.49 ? 1 : hull[1]] : none), p.burns, p.luck);
      a.wings.setXYZW(i, ...(left ?? none), ...(right ?? none));
    }
    for (const { torn } of this.#kinds.values()) if (torn) { torn.visible = torn.count > 0; if (torn.count) for (const a of [torn.instanceMatrix, ...['coat', 'tailed', 'has', 'wings'].map((n) => torn.geometry.attributes[n])]) a.needsUpdate = true; }
    if (list.length) this.group.visible = true;
  }
  #tear(k, { model, paint }) {
    const g = k.know.body.clone(), a = (n) => new InstancedBufferAttribute(new Float32Array(n * TORN), n), { r, tail: from } = BUILD[model] ?? BUILD.a320;
    for (const [name, n] of [['coat', 3], ['tailed', 3], ['has', 4], ['wings', 4]]) g.setAttribute(name, a(n));
    const mesh = Object.assign(new InstancedMesh(g, this.#skin(k.map, KINDS[model], !paint && !['c172', 'c17'].includes(model), { r, tail: from, hull: axis(g.attributes.position, r) }), TORN), { frustumCulled: false, count: 0 });
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.group.add(mesh);
    return mesh;
  }
  /** What a plane looks like: how it is lit and colored, for broken(). */
  looks(p) {
    const is = painted(p), green = ['heli', 'as35'].includes(is.model) && (p.army || /^(H60|UH60|S70|H47|H53|H64)$/.test(p.type)), coat = green ? OLIVE : p.army || is.model === 'c130' && !p.call?.match(/^[A-Z]{3}\d/) ? GRAY : WHITE;
    return { ...is, coat, back: green ? OLIVE : new Color(tail(p.call, p.army ? 0x767f86 : is.model === 'heli' || is.model === 'cl60' ? OWN[(parseInt(p.hex, 16) || 0) % OWN.length] : undefined)) };
  }

  #put(k, part, m, coat, tailed) {
    const mesh = k.parts[part], i = k.n[part];
    if (!mesh || i >= mesh.instanceMatrix.count) return;
    k.n[part]++;
    mesh.setMatrixAt(i, m);
    if (!coat) return;
    mesh.geometry.attributes.coat.setXYZ(i, coat.r, coat.g, coat.b);
    mesh.geometry.attributes.tailed.setXYZ(i, tailed.r, tailed.g, tailed.b);
  }

  #lamp(p, r, g, b, bright, wide) {
    const { position, tint, wide: w } = this.lamps.attributes, i = this.#n;
    if (i >= position.count || bright <= 0) return;
    this.#n++;
    position.setXYZ(i, p.x, p.y, p.z);
    tint.setXYZW(i, r, g, b, bright);
    w.setX(i, wide);
  }

  /** Once per picture. list: the planes of traffic.js, world: for places on Earth, camera, dot: how large one pixel is one meter away, floor(p): how high the ground is under a plane that is close to it, or null, low(p): how high it is over the closest airport, or null.
   *  Afterwards every plane has p.spot, where it is in the scene, p.far, its distance to the eye, and p.long. */
  tick(list, { world, camera, dot, floor = () => null, low = () => null, night = 0, clock = performance.now() / 1000 }) {
    this.dot.value.x = dot;
    this.#n = 0;
    let white = 0;
    for (const k of this.#kinds.values()) for (const x in k.n) k.n[x] = 0;
    for (const p of list) {
      const { at } = p, is = at && painted(p);
      if (!is) { p.spot = null; continue; }
      const ground = floor(p) ?? (p.free && p.down ? at.h : null), h = p.down || at.h === null ? ground : Math.max(at.h, ground ?? -Infinity), k = this.#kind(is.model, is.paint), { know } = k;
      if (h === null) { p.spot = null; continue; }
      const long = is.long, stands = know ? -know.ground * long : 1.5, y = p.down ? h + stands : ground !== null ? Math.max(h, ground + stands) : h, out = low(p), gear = p.gear || wheels(p, out), lies = ['heli', 'as35'].includes(is.model) ? { climb: 0.35 * at.climb - 2.4 - 5 * Math.min(1, p.speed / 60), speed: 0, down: p.down } : { climb: at.climb, speed: p.speed, down: p.down }; // a helicopter flies with its nose down
      _m.multiplyMatrices(world.geo.matrixWorld, world.frame(at.lat, at.lon, y, at.way, _n));
      (p.spot ??= new Vector3()).setFromMatrixPosition(_m);
      p.far = p.spot.distanceTo(camera.position);
      p.long = long;
      _m.multiply(_t.makeRotationFromQuaternion(_q.setFromAxisAngle(_v.set(1, 0, 0), nose(lies) * RAD))).multiply(_t.makeRotationFromQuaternion(_q.setFromAxisAngle(_v.set(0, 0, 1), -at.bank * RAD))).scale(_s.set(long, long, long));
      if (p.far < 15000) (p.turned ??= new Quaternion()).setFromRotationMatrix(_n.extractRotation(_m)); // for whoever wants to hit it, see skyhigh.js
      if (!k.ready) continue;
      const near = long / (p.far * dot) > FAR, green = ['heli', 'as35'].includes(is.model) && (p.army || /^(H60|UH60|S70|H47|H53|H64)$/.test(p.type)), coat = green ? OLIVE : p.army || is.model === 'c130' && !p.call?.match(/^[A-Z]{3}\d/) ? GRAY : WHITE, back = green ? OLIVE : _c.set(tail(p.call, p.army ? 0x767f86 : is.model === 'heli' || is.model === 'cl60' ? OWN[(parseInt(p.hex, 16) || 0) % OWN.length] : undefined)); // the ski planes from Schenectady are gray with an orange tail
      this.#put(k, near || !k.parts.far ? 'body' : 'far', _m, coat, back);
      if (near && gear) this.#put(k, 'gear', _m, WHITE, WHITE);
      const turns = p.turns ?? (!p.down || p.speed > 1);
      if (near && !turns) this.#put(k, 'blades', _m, WHITE, WHITE);
      if (near && turns) for (const [x, y1, z, r, how, lean = 0] of know.props ?? []) {
        if (how === 'up') this.#put(k, 'blades', _t.makeTranslation(x, y1, z).multiply(_n.makeRotationAxis(_v.set(0, Math.cos(lean), -Math.sin(lean)), 36 * clock % (2 * Math.PI))).multiply(_n.makeTranslation(-x, -y1, -z)).premultiply(_m), WHITE, WHITE); // a rotor one can see
        _t.makeTranslation(x, y1, z); if (how === 'up') _t.multiply(_n.makeRotationX(-Math.PI / 2 - lean)).multiply(_n.makeRotationZ(36 * clock % (2 * Math.PI))); else if (how === 'side') _t.multiply(_n.makeRotationY(Math.PI / 2)); this.#put(k, 'discs', _t.premultiply(_m).scale(_s.set(r, r, r))); }
      if (!['heli', 'as35'].includes(is.model) && at.h > COLD && white < MOST && !p.down) { // the trail: as long as it flew in half a minute, more or less, and a few hundred feet behind its engines
        const luck = (parseInt(p.hex, 16) || 1) % 17 / 17, l = p.speed * (14 + 46 * luck);
        _t.makeTranslation(_p.set(0, 0, 0.9).applyMatrix4(_m));
        this.trails.setMatrixAt(white, _t);
        _v.set(0, 0, 1).transformDirection(_m);
        this.trails.geometry.attributes.way.setXYZW(white++, _v.x * l, _v.y * l, _v.z * l, 26 + 40 * luck);
      }
      if (p.far > 60000) continue;
      const beat = clock + (parseInt(p.hex, 16) || 0) % 97 / 97, a = beat % 1.15, flash = a < 0.05 || (a > 0.12 && a < 0.17) ? 1 : 0, red = (beat * 0.83) % 1 < 0.09 ? 1 : 0, spot = (v) => _p.fromArray(v).applyMatrix4(_m), dim = 0.3 + 2.4 * night, size = long > 15 ? 0.22 : 0.12;
      if (!p.down || p.speed > 2) {
        this.#lamp(spot(know.left), 3.2, 0.08, 0.05, dim, size);
        this.#lamp(spot(know.right), 0.05, 2.6, 0.5, dim, size);
        this.#lamp(spot(know.tail), 2, 2, 1.9, dim, size);
        this.#lamp(spot(know.top), 5, 0.1, 0.06, red * (1 + 2 * night), size * 1.8);
        this.#lamp(spot([0, know.belly, 0]), 5, 0.1, 0.06, red * (1 + 2 * night), size * 1.8);
        for (const v of [know.left, know.right]) this.#lamp(spot(v), 9, 9, 10, flash * (p.down ? 0 : 1 + 2 * night), size * 2.2);
        if (p.at.h !== null && (out ?? 9999) < 3050 && (p.speed > 25)) { _v.set(0, 0, -1).transformDirection(_m); const to = _s.copy(camera.position).sub(p.spot).normalize().dot(_v); if (to > 0.2) for (const v of [know.left, know.right]) this.#lamp(spot([v[0] * 0.16, know.belly * 0.6, -0.1]), 10, 9.6, 8.8, to ** 10 * 3 + 0.15 * to, size * (2 + 9 * to ** 10)); }
      }
    }
    for (const k of this.#kinds.values()) if (k.ready) for (const [part, mesh] of Object.entries(k.parts)) { mesh.count = k.n[part]; mesh.visible = mesh.count > 0; if (mesh.count) { mesh.instanceMatrix.needsUpdate = true; if (part !== 'discs') mesh.geometry.attributes.coat.needsUpdate = mesh.geometry.attributes.tailed.needsUpdate = true; } }
    this.trails.count = white;
    this.trails.visible = white > 0;
    if (white) { this.trails.instanceMatrix.needsUpdate = true; this.trails.geometry.attributes.way.needsUpdate = true; }
    this.lamps.setDrawRange(0, this.#n);
    for (const a of Object.values(this.lamps.attributes)) a.needsUpdate = true;
  }

  /** Is all of it there that was asked for? */
  get loading() { return Promise.all([...this.#kinds.values()].map((k) => k.loading)); }
  get lost() { return [...this.#kinds.values()].map((k) => k.lost).find(Boolean) ?? null; }
}
