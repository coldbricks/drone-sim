// The real planes in the air around here (traffic.js), as one sees them: models that other people made and gave away (web/planes/CREDITS.txt), as long as the real ones, in the colors of their airline as far as they are known, with
// their lights, their gear down when they are low, and a white trail when they are high up in the cold. tools/planes.mjs makes them.
import { BufferAttribute, BufferGeometry, CircleGeometry, Color, CustomBlending, CylinderGeometry, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, LinearMipmapLinearFilter, Matrix4, MeshStandardMaterial, OneFactor, PlaneGeometry, Points, Quaternion, ShaderMaterial, SphereGeometry, TextureLoader, Vector3, ZeroFactor } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AIR_PARS } from './air.js';
import { shape, tail } from './traffic.js';

const MOST = 48, FAR = 70; // so many of one kind at once; below so many pixels the light one will do
const RAD = Math.PI / 180, COLD = 8800; // meters: from there on it is cold enough for a trail, nearly always
/** Where the tail begins, in lengths of the plane: [how far back, how high], and who really flies it the way it is painted. */
const KINDS = {
  a320: { fin: [0.24, 0.004] }, b737: { fin: [0.22, -0.026], own: { swa: /^SWA/ } }, crj9: { fin: [0.27, 0.026] }, e145: { fin: [0.22, 0.024] }, e170: { fin: [0.22, -0.006], own: { ual: /^(UAL|ASH)/ } }, c130: { fin: [0.18, -0.02], prop: true }, c17: { fin: [9, 9] }, c172: { fin: [9, 9], prop: true }, heli: { fin: [9, 9] },
};
const GRAY = new Color(0x767f86), WHITE = new Color(0xffffff);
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

/** A helicopter out of simple shapes, one unit long, nose at -z. */
function heli() {
  const paint = (g, hex) => { const c = _c.set(hex), n = g.attributes.position.count, a = new Float32Array(3 * n); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], 3 * i); g.setAttribute('color', new BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; }, at = (g, x, y, z, a = 0) => g.rotateX(a).translate(x, y, z), body = 0xd7dade, dark = 0x15181d, metal = 0x6d747b;
  const parts = [paint(at(new SphereGeometry(1, 20, 14).scale(0.075, 0.075, 0.17), 0, 0, -0.17), body), paint(at(new SphereGeometry(1, 18, 12).scale(0.07, 0.066, 0.1), 0, 0.008, -0.262), dark), paint(at(new SphereGeometry(1, 14, 10).scale(0.042, 0.034, 0.12), 0, 0.075, -0.12), body), paint(at(new CylinderGeometry(0.012, 0.034, 0.42, 12), 0, 0.03, 0.19, Math.PI / 2), body),
    paint(new PlaneGeometry(0.1, 0.17).rotateY(Math.PI / 2).translate(0, 0.075, 0.41), 0xa8231d), paint(new PlaneGeometry(0.17, 0.04).rotateX(-Math.PI / 2).translate(0, 0.035, 0.33), body), paint(at(new CylinderGeometry(0.007, 0.007, 0.06, 8), 0, 0.125, -0.13), metal), ...[-1, 1].flatMap((s) => [paint(at(new CylinderGeometry(0.005, 0.005, 0.34, 6), s * 0.075, -0.115, -0.17, Math.PI / 2), metal), ...[-0.25, -0.1].map((z) => paint(new CylinderGeometry(0.004, 0.004, 0.07, 5).rotateZ(s * 0.5).translate(s * 0.058, -0.085, z), metal))])];
  const g = mergeGeometries(parts.map((x) => { x.deleteAttribute('uv'); return x; }));
  const blades = mergeGeometries([0, 1, 2, 3].map((i) => new PlaneGeometry(0.03, 0.44).translate(0, 0.24, 0).rotateZ(i * Math.PI / 2).rotateX(-Math.PI / 2).translate(0, 0.152, -0.13)));
  return { body: g, blades, props: [[0, 0.153, -0.13, 0.46, 'up'], [0.012, 0.085, 0.44, 0.075, 'side']], ground: -0.12, left: [-0.075, 0, -0.17], right: [0.075, 0, -0.17], tail: [0, 0.16, 0.42], top: [0, 0.11, -0.12], belly: -0.075 };
}

const POINTS = { vertexShader: 'attribute vec4 tint; attribute float wide; uniform vec2 dot0; varying vec4 ink; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; float far = max(1., -p.z), one = far * dot0.x, big = max(wide, one * dot0.y); ink = vec4(tint.rgb * tint.a, 1.) * min(1., .3 + 2600. / far); gl_PointSize = 2. * big / one; if (tint.a <= .001) gl_Position = vec4(2., 2., 2., 1.); }',
  fragmentShader: 'varying vec4 ink; void main() { vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); if (r > 1.) discard; gl_FragColor = vec4(ink.rgb * (exp(-r * 5.) + .8 * smoothstep(.3, .1, r)), 0.); }' };
const LAMPS = 9;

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

  /** The surface of one kind: lit like everything else, with air in front of it. plain: a white one, whose tail gets the colors of its airline. */
  #skin(map, { fin }, plain) {
    const m = new MeshStandardMaterial({ map, roughness: 0.38, metalness: 0, vertexColors: !map, side: map ? 0 : DoubleSide }), { light } = this;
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
    m.customProgramCacheKey = () => `plane ${Boolean(map)} ${plain}`;
    return m;
  }

  /** The shapes of one model, once. */
  #model(name) {
    let m = this.#models.get(name);
    if (!m) this.#models.set(name, m = name === 'heli' ? Promise.resolve(heli()) : new GLTFLoader().loadAsync(`planes/${name}.glb`).then((g) => { const out = { ...g.userData }; g.scene.traverse((o) => { if (o.isMesh) out[o.name] = o.geometry; }); return out; }));
    return m;
  }

  /** One kind in one paint. It is fetched the first time somebody needs it. */
  #kind(model, paint) {
    const key = paint ? `${model} ${paint}` : model;
    let k = this.#kinds.get(key);
    if (k) return k;
    this.#kinds.set(key, k = { ready: false, n: { body: 0, gear: 0, blades: 0, far: 0, discs: 0 } });
    const pic = model === 'heli' ? null : new TextureLoader().loadAsync(`planes/${model}${paint ? `_${paint}` : ''}.avif`).then((t) => Object.assign(t, { flipY: false, anisotropy: 8, colorSpace: 'srgb', minFilter: LinearMipmapLinearFilter }));
    k.loading = Promise.all([this.#model(model), pic]).then(([know, map]) => {
      const skin = this.#skin(map, KINDS[model], Boolean(map) && !paint && !['c172', 'c17'].includes(model)), coat = new InstancedBufferAttribute(new Float32Array(3 * MOST), 3), tailed = new InstancedBufferAttribute(new Float32Array(3 * MOST), 3);
      k.parts = {};
      for (const part of ['body', 'gear', 'blades', 'far']) {
        if (!know[part]) continue;
        const g = know[part].clone(), c = coat.clone(), t = tailed.clone(), mesh = new InstancedMesh(g, part === 'blades' && !map ? new MeshStandardMaterial({ color: 0x15181d, side: DoubleSide }) : skin, MOST);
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
      Object.assign(k, { know, ready: true });
    }).catch((err) => { k.lost = err.message; });
    return k;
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
      const ground = floor(p), h = p.down || at.h === null ? ground : Math.max(at.h, ground ?? -Infinity), k = this.#kind(is.model, is.paint), { know } = k;
      if (h === null) { p.spot = null; continue; }
      const long = is.long, stands = know ? -know.ground * long : 1.5, y = p.down ? h + stands : ground !== null ? Math.max(h, ground + stands) : h, out = low(p), gear = wheels(p, out);
      _m.multiplyMatrices(world.geo.matrixWorld, world.frame(at.lat, at.lon, y, at.way, _n));
      (p.spot ??= new Vector3()).setFromMatrixPosition(_m);
      p.far = p.spot.distanceTo(camera.position);
      p.long = long;
      _m.multiply(_t.makeRotationFromQuaternion(_q.setFromAxisAngle(_v.set(1, 0, 0), nose({ climb: at.climb, speed: p.speed, down: p.down }) * RAD))).multiply(_t.makeRotationFromQuaternion(_q.setFromAxisAngle(_v.set(0, 0, 1), -at.bank * RAD))).scale(_s.set(long, long, long));
      if (!k.ready) continue;
      const near = long / (p.far * dot) > FAR, coat = p.army || is.model === 'c130' && !p.call?.match(/^[A-Z]{3}\d/) ? GRAY : WHITE, back = _c.set(tail(p.call, p.army ? 0x767f86 : undefined)); // the ski planes from Schenectady are gray with an orange tail
      this.#put(k, near || !k.parts.far ? 'body' : 'far', _m, coat, back);
      if (near && gear) this.#put(k, 'gear', _m, WHITE, WHITE);
      const turns = !p.down || p.speed > 1;
      if (near && !turns) this.#put(k, 'blades', _m, WHITE, WHITE);
      if (near && turns) for (const [x, y1, z, r, how] of know.props ?? []) { _t.makeTranslation(x, y1, z); if (how === 'up') _t.multiply(_n.makeRotationX(-Math.PI / 2)); else if (how === 'side') _t.multiply(_n.makeRotationY(Math.PI / 2)); this.#put(k, 'discs', _t.premultiply(_m).scale(_s.set(r, r, r))); }
      if (is.model !== 'heli' && at.h > COLD && white < MOST && !p.down) { // the trail: as long as it flew in half a minute, more or less, and a few hundred feet behind its engines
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
