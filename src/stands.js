// How what stands along the streets is drawn, hundreds of things at once: each in three finenesses (tools/street.mjs), with its shadow on the ground, and at night with the light of its lamps on the road. The wires between power poles are in here, too.
// Which things there are and where they stand is the business of curb.js. Everything is in the frame of the group: x to the east, y up, z to the south.
import { BufferAttribute, CustomBlending, DataTexture, DoubleSide, DstColorFactor, DynamicDrawUsage, FloatType, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, NearestFilter, NoBlending, OneFactor, OneMinusSrcAlphaFactor, RGBAFormat, ShaderMaterial, SrcColorFactor, ZeroFactor } from 'three';
import { AIR_PARS, SH } from './air.js';
import { INTO, ONTO, RIM } from './glow.js';
import { kit } from './kit.js';
import { BLOCKS, OPEN } from './light.js';
import { PROPS, heads2, pictureOf } from './props.js';
import { shape } from './scans.js';
import { picture } from './pictures.js';
import { shown } from './sparing.js';

export const NAMES = Object.keys(PROPS);
const ROOM = { near: 160, less: 320, far: 768 }, NEAR = 150, LESS = 44; // how many of one kind at most, and how many pixels high something has to be for the finer shapes
const SHADES = 1024, GLOWS = 2048, POOLS = 512, WIRES = 6144, FEW = 5; // boxes that throw a shadow, for each kind
const WARM = [1, 0.74, 0.42], COOL = [1, 0.9, 0.74]; // old lamps, and the ones along the roads
/** What shines at night: between which heights, and how bright its color has to be in the picture to belong to it. */
const GLOW = { lamp: [3.2, 4.05, 0.3, WARM], globes: [3.6, 4.01, 0.45, WARM], bar: [3.4, 5.1, 0.55, WARM], cobra: [8.9, 9.07, 0.8, COOL], pole2: [7.86, 8.03, 0.8, COOL] };

/** A few boxes that throw the same shadow as all of its pieces: [half the size, middle] each. */
export function shades(name) {
  const all = kit((k) => PROPS[name].build(k, true))().map(({ p, s, casts }) => [0, 1, 2].map((k) => (k === 1 && casts) || [p[k] - s[k] / 2, p[k] + s[k] / 2])), size = (b) => b.reduce((v, [a, c]) => v * (c - a + 0.12), 1), join = (a, b) => a.map(([l, h], k) => [Math.min(l, b[k][0]), Math.max(h, b[k][1])]);
  while (all.length > FEW) { let best = null, low = Infinity; for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const more = size(join(all[i], all[j])) - size(all[i]) - size(all[j]); if (more < low) { low = more; best = [i, j]; } } const [i, j] = best, b = all.splice(j, 1)[0]; all[i] = join(all[i], b); }
  while (all.length < FEW) all.push([[0, 0], [0, 0], [0, 0]]);
  return all.map((b) => [b.map(([l, h]) => (h - l) / 2), b.map(([l, h]) => (l + h) / 2)]);
}

const PULLED = 'vec4 pulled(vec4 mv, float more) { float far = length(mv.xyz); return vec4(mv.xyz * (1. - min(.35, (more + 1.7 * smoothstep(50., 420., far)) / far)), 1.); }'; // the same as in cars.js: the ground far away is drawn too roughly to hide what stands on it
/** spot: where it stands, and how far it is turned around its upright axis. */
const TURNED = 'attribute vec4 spot; vec3 turned(vec3 p) { float c = cos(spot.w), s = sin(spot.w); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }';
const GRAIN = 'float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }';
const SQUARE = () => { const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const ROPE = (n) => { const g = new InstancedBufferGeometry(), p = [], ix = []; for (let i = 0; i <= n; i++) { p.push(i / n, -1, 0, i / n, 1, 0); if (i) ix.push(2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i); } g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setIndex(ix); return g; };

export class Stands {
  group = new Group();
  ready = false;
  seen = 0;
  #kinds = [];
  #lists = [];
  #pictures = new Map();

  constructor(light) {
    this.light = light;
    this.group.visible = false;
    this.group.matrixAutoUpdate = false;
    this.u = { dark: { value: 0 }, pixel: { value: 0.001 }, clock: { value: 0 } };
    this.#flat();
  }

  /** A list of who is drawn: `sizes` names the numbers each of them has. */
  #list(g, room, sizes) {
    const l = { g, n: 0, room, a: {} };
    for (const [name, size] of Object.entries(sizes)) { const a = new InstancedBufferAttribute(new Float32Array(size * room), size); a.setUsage(DynamicDrawUsage); g.setAttribute(name, a); l.a[name] = a; }
    g.instanceCount = 0;
    this.#lists.push(l);
    return l;
  }

  /** Gets the models from the server. What does not come is not there, the rest is. */
  load() {
    return this.loaded ??= Promise.all(NAMES.map(async (name, i) => {
      const pic = (k, color) => { const file = `goods/${pictureOf(name)}_${k}.avif`; if (!this.#pictures.has(file)) this.#pictures.set(file, picture(file, Boolean(color))); return this.#pictures.get(file); };
      const [shapes, c, n, m] = await Promise.all([shape(`curb/${name}.glb`), pic('c', true), pic('n'), pic('m')]), { gray } = shapes.get('near').userData, k = { maps: [c, n, m] }, fine = this.#skin(name, { map: c, normalMap: n, roughnessMap: m }, gray), plain = shapes.has('far') ? this.#skin(name, {}, gray) : null;
      for (const level of ['near', 'less', 'far']) {
        const from = shapes.get(level);
        if (!from) continue;
        const g = new InstancedBufferGeometry();
        for (const [to, key] of [['position', 'position'], ['normal', 'normal'], ['uv', 'uv'], ['coat', 'color']]) if (from.attributes[key]) g.setAttribute(to, from.attributes[key]);
        if (from.index) g.setIndex(from.index);
        k[level] = this.#list(g, ROOM[level], { spot: 4, how: 4 });
        const mesh = new Mesh(g, from.attributes.uv ? fine : plain);
        k[level].meshes = [mesh];
        Object.assign(mesh, { frustumCulled: false, renderOrder: -1 });
        this.group.add(mesh);
      }
      this.#kinds[i] = k;
    }).map((p) => p.catch((err) => console.warn('That one stays away:', err.message)))).then(() => { this.ready = true; });
  }

  /** Pictures onto the graphics card one by one, so that nothing stalls later. */
  async warm(renderer) { await this.load(); for (const t of new Set(this.#kinds.flatMap((k) => k?.maps ?? []))) { renderer.initTexture(t); await new Promise(requestAnimationFrame); } }

  /** What a street lamp is made of: lit like everything else, with air in front of it. how: its dye, how much of it is there while it comes into sight, how bright its lamp is. */
  #skin(name, maps, gray) {
    const { light, u } = this, own = Boolean(maps.map), [low, high, least, ink] = GLOW[name] ?? [1, 0, 9, WARM], m = new MeshStandardMaterial({ ...maps, metalnessMap: maps.roughnessMap ?? null, roughness: own ? 1 : 0.6, metalness: own ? 1 : 0.1, side: own ? DoubleSide : 0, transparent: true, blending: NoBlending, forceSinglePass: true }); // not transparent at all, but this way it is drawn after the shadows on the ground, and they do not fall on its own feet
    light.dress(m);
    const dressed = m.onBeforeCompile;
    m.onBeforeCompile = (s) => {
      dressed(s);
      const { airSky, airLoss, airGain, airNightTop, airNightLow, airCloud, airNight, airClouds, airMurk } = light.uniforms;
      Object.assign(s.uniforms, u, { airSky, airLoss, airGain, airNightTop, airNightLow, airCloud, airNight, airClouds, airMurk, grayOf: { value: gray }, lampFrom: { value: [low, high, least] }, glowInk: { value: ink } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${TURNED} ${PULLED} attribute vec4 how; ${own ? '' : 'attribute vec4 coat; flat varying vec4 vCoat;'} flat varying vec3 vDye; flat varying vec2 vHow; varying float vHigh;`)
        .replace('#include <beginnormal_vertex>', `vec3 objectNormal = turned(normal); vDye = mod(floor(vec3(how.x / 65536., how.x / 256., how.x)), 256.) / 255.; vHow = how.yz; ${own ? '' : 'vCoat = coat;'}`)
        .replace('#include <begin_vertex>', 'vHigh = position.y; vec3 transformed = turned(position) + spot.xyz;')
        .replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position = projectionMatrix * pulled(mvPosition, .05);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nflat varying vec3 vDye; flat varying vec2 vHow; varying float vHigh; uniform float grayOf, lampFrom[3]; uniform vec3 glowInk; vec3 glow1 = vec3(0.); ${GRAIN} ${own ? '' : 'flat varying vec4 vCoat;'}`).replace('void main() {', `${AIR_PARS.replace('uniform vec3 airSun, ', 'uniform vec3 ')}\nvoid main() { if (vHow.x < .999 && grain(gl_FragCoord.xy) > vHow.x) discard;`)
        .replace('#include <map_fragment>', `${own ? '#include <map_fragment>\nfloat takes1 = texture2D(roughnessMap, vRoughnessMapUv).r;' : 'diffuseColor.rgb = vCoat.rgb * vCoat.rgb * (.3 + .7 * vCoat.rgb); float takes1 = vCoat.a;'}
          { vec3 c0 = diffuseColor.rgb; if (dot(vDye, vec3(1.)) > 0.) diffuseColor.rgb = mix(c0, vDye * vDye * (.3 + .7 * vDye) * min(1.3, dot(c0, vec3(.3333)) / grayOf), takes1);
            if (vHow.y > 0. && vHigh > lampFrom[0] && vHigh < lampFrom[1] && sqrt(max(c0.r, max(c0.g, c0.b))) > lampFrom[2]) glow1 = glowInk * vHow.y * 5.;
            diffuseColor.rgb *= .8 / max(.8, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) * 1.12); }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += glow1;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= mix(1., .22, takes1); roughnessFactor = mix(roughnessFactor, .3, takes1);')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif (heatOn < .5) gl_FragColor.rgb = airBetween(gl_FragColor.rgb, inWorld - cameraPosition);');
    };
    m.customProgramCacheKey = () => `stand ${own}`;
    return m;
  }

  /** What lies flat on the ground or is only light, and the wires. */
  #flat() {
    const { light, u } = this, { sunBox, sunDepth, shadeSize, shadeEye, skyLight, sunLight, airSun, airLoss, airMurk, lift, heatOn, blockBox, blockDepth, blockOn, blockTop, blockPlan } = light.uniforms, about = { sunBox, sunDepth, shadeSize, shadeEye, skyLight, sunLight, airSun, airLoss, airMurk, lift, heatOn, blockBox, blockDepth, blockOn, blockTop, blockPlan, ...u };
    const boxes = NAMES.flatMap((name) => shades(name)), of = new DataTexture(new Float32Array([0, 1].flatMap((k) => boxes.flatMap((b) => [...b[k], 0]))), boxes.length, 2, RGBAFormat, FloatType), add = (g, m, room, sizes, order) => { const l = this.#list(g, room, sizes), mesh = new Mesh(g, m); Object.assign(mesh, { frustumCulled: false, renderOrder: order }); this.group.add(mesh); return l; };
    of.minFilter = of.magFilter = NearestFilter; of.needsUpdate = true;
    const BOX = 'uniform highp sampler2D boxes; vec3 half0(int i) { return texelFetch(boxes, ivec2(i, 0), 0).xyz; } vec3 mid0(int i) { return texelFetch(boxes, ivec2(i, 1), 0).xyz; }';
    // The shadow: the ground is multiplied by how much less light gets there. lean: how the ground slopes, as rise per meter to the east and to the south
    this.shades = add(SQUARE(), new ShaderMaterial({ uniforms: { ...about, boxes: { value: of } }, transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: ZeroFactor, blendDst: SrcColorFactor,
      vertexShader: `${TURNED} ${PULLED} attribute vec4 how; ${BOX} uniform vec3 airSun; varying vec3 vAt, vWorld; flat varying int vKind; flat varying vec3 vSun; flat varying float vThere;
        void main() { vKind = int(how.x + .5) * ${FEW}; float c = cos(spot.w), s = sin(spot.w); vSun = vec3(airSun.x * c - airSun.z * s, airSun.y, airSun.z * c + airSun.x * s); vThere = how.y; vec2 lo = vec2(1e3), hi = vec2(-1e3); float high = 0.;
          for (int i = vKind; i < vKind + ${FEW}; i++) { vec3 h = half0(i), m = mid0(i); if (h.x == 0.) continue; lo = min(lo, m.xz - h.xz); hi = max(hi, m.xz + h.xz); high = max(high, m.y + h.y); }
          vec2 off = vSun.y > .02 ? -vSun.xz / vSun.y * high : vec2(0.); float l = length(off), most = 10. + 1.6 * high; if (l > most) off *= most / l;
          vec2 p = mix(min(lo, lo + off) - .7, max(hi, hi + off) + .7, position.xy * .5 + .5); vAt = vec3(p.x, 0., p.y); vec3 q = turned(vAt); q.y = dot(q.xz, how.zw); vec4 w = modelMatrix * vec4(q + spot.xyz, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * pulled(viewMatrix * w, 1.1); }`, // far enough in front for bumps and curbs of a foot
      fragmentShader: `precision highp sampler2DShadow; uniform sampler2DShadow sunDepth; uniform mat4 sunBox[4]; uniform vec3 skyLight[9], sunLight, airSun, airLoss; uniform float lift, heatOn, airMurk; ${BOX} varying vec3 vAt, vWorld; flat varying int vKind; flat varying vec3 vSun; flat varying float vThere; ${OPEN} ${BLOCKS} ${SH}
        float shade(vec3 o, vec3 d, vec3 s, float dot1) { float thin = min(s.x, s.z), more = max(0., dot1 - thin); vec3 m = 1. / (d + 1e-5), n = m * o, k = abs(m) * (s + .01 + vec3(more, 0., more)), a = -n - k, b = -n + k; float in0 = max(max(a.x, a.y), a.z), out0 = min(min(b.x, b.y), b.z), soft = min(.6 * min(s.x, s.z) + .02, .3) + .014 * max(0., in0); return smoothstep(0., soft, out0 - max(in0, 0.)) * thin / (thin + more) * min(1., .35 + min(s.x, s.z) / (.006 * max(0., in0) + 1e-3)); }
        float under(vec2 p, vec3 s, vec3 m) { vec2 d = abs(p - m.xz) - s.xz; float r = length(max(d, 0.)) + min(max(d.x, d.y), 0.), wide = min(.5, .2 + min(s.x, s.z)); return (1. - smoothstep(-.4 * wide, wide, r)) * (1. - smoothstep(.15, 1.1, m.y - s.y)); }
        void main() { if (heatOn > .5) discard; float dark1 = 0., near1 = 0., dot1 = .5 * length(fwidth(vAt.xz)); bool sun0 = vSun.y > .02 && sunLight.g > 0.;
          for (int i = vKind; i < vKind + ${FEW}; i++) { vec3 s = half0(i), m = mid0(i); if (s.x == 0.) continue; if (sun0) dark1 = max(dark1, shade(vAt - m, vSun, s, dot1)); near1 = max(near1, .7 * under(vAt.xz, s, m)); }
          dark1 *= vThere; near1 *= vThere; if (max(dark1, near1) < .004) discard; vec3 up0 = vec3(0., 1., 0.), all = fromSky(skyLight, up0), sky1 = mix(all, vec3(dot(all, vec3(.2126, .7152, .0722))), .88) * lift, sun1 = sunLight * max(0., airSun.y); if (sun1.g > 0.) sun1 *= openAbove(sunDepth, sunBox, vWorld + vec3(0., .4, 0.), up0, airSun) * blocks(vWorld + vec3(0., .2, 0.), up0, .5);
          vec3 left1 = (sun1 * (1. - dark1) + sky1 * (1. - near1)) / max(sun1 + sky1, vec3(1e-4)); float far = distance(vWorld, cameraPosition); gl_FragColor = vec4(mix(vec3(1.), left1, exp(-(airLoss.g + airMurk) * far)), 1.); }` }), SHADES, { spot: 4, how: 4 }, -2);
    // The light of a lamp on the ground around it: the ground gets that much brighter, so one still sees what is there. spot: where, and how wide, ink: its color and how bright it is
    // Close by it goes through the map of light in glow.js, so it lies on whatever is there. Farther away it is painted onto the ground
    const POOL = `uniform vec3 skyLight[9]; uniform float dark, heatOn, lift; varying vec2 vAt; flat varying vec4 vInk; ${SH}
      float was() { return dot(max(fromSky(skyLight, vec3(0., 1., 0.)), vec3(0.)), vec3(.2126, .7152, .0722)) * lift; } // how bright the ground is without it
      vec3 pool() { float r = dot(vAt, vAt); if (heatOn > .5 || dark <= 0. || r > 1.) discard; return vInk.rgb * min(26., 3. * vInk.a * (1. - r) * (1. - r) / (1. + 9. * r) / max(was(), .003)); }`, SPOT = 'attribute vec4 spot, ink; attribute vec2 lean; varying vec2 vAt; flat varying vec4 vInk; vec4 there() { vAt = position.xy; vInk = ink; vec2 p = position.xy * spot.w; return modelMatrix * vec4(spot.xyz + vec3(p.x, dot(p, lean), p.y), 1.); }';
    this.pools = add(SQUARE(), new ShaderMaterial({ uniforms: { ...about, glowBox: light.uniforms.glowBox }, transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: DstColorFactor, blendDst: OneFactor,
      vertexShader: `${SPOT} ${PULLED} varying vec3 vWorld; void main() { vec4 w = there(); vWorld = w.xyz; gl_Position = projectionMatrix * pulled(viewMatrix * w, .5); }`,
      fragmentShader: `${POOL} ${RIM} uniform vec3 airLoss; uniform float airMurk; varying vec3 vWorld; void main() { float left = 1. - glowRim(vWorld); if (left <= 0.) discard; gl_FragColor = vec4(pool() * left * exp(-(airLoss.g + airMurk) * distance(vWorld, cameraPosition)), 1.); }` }), POOLS, { spot: 4, ink: 4, lean: 2 }, -2);
    light.glow.add(new Mesh(this.pools.g, light.glow.material({ uniforms: about, vertexShader: `${SPOT} ${ONTO} void main() { gl_Position = onto(there().xyz); }`, fragmentShader: `${POOL} ${INTO} void main() { gl_FragColor = into(pool() * was()); }` })), this.group);
    // What shines itself: lamps, and what a traffic light shows. way: where it shines to, nothing: to all sides
    this.glows = add(SQUARE(), new ShaderMaterial({ uniforms: about, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
      vertexShader: `${PULLED} attribute vec4 spot, ink; attribute vec3 way; uniform vec3 airLoss; uniform float pixel, dark, airMurk; varying vec2 vAt; flat varying vec3 vInk;
        void main() { vec4 mv = modelViewMatrix * vec4(spot.xyz, 1.); float far = length(mv.xyz), toward = dot(way, way) > .1 ? smoothstep(-.02, .3, dot(normalize(cameraPosition - (modelMatrix * vec4(spot.xyz, 1.)).xyz), normalize(mat3(modelMatrix) * way))) : 1., one = far * pixel, wide = spot.w, big = max(wide, 1.2 * one), thin = min(1., wide * wide / (one * one));
          vInk = ink.rgb * ink.a * toward * mix(thin, 1., .3 * dark) * mix(1., 1. / (1. + far / 800.), dark) * exp(-(airLoss.g + airMurk) * far); vAt = position.xy; mv = pulled(mv, .25); mv.xy += position.xy * big * 2.4; gl_Position = dot(vInk, vec3(1.)) < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * mv; }`,
      fragmentShader: 'uniform float heatOn; varying vec2 vAt; flat varying vec3 vInk; void main() { float r = dot(vAt, vAt); if (r > 1. || heatOn > .5) discard; gl_FragColor = vec4(vInk * (exp(-r * 7.5) + .55 * smoothstep(.2, .1, r)) * (1. - r), 0.); }' }), GLOWS, { spot: 4, ink: 4, way: 3 }, 3);
    // Wires hang through between two poles. a, b: where they are fixed, a.w: how far they hang through. They are thinner than a pixel almost everywhere, so they are that wide, and paler
    this.wires = add(ROPE(12), new ShaderMaterial({ uniforms: about, transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: ZeroFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
      vertexShader: `attribute vec4 a, b; uniform float pixel, airMurk; uniform vec3 airLoss; varying float vThick; vec3 hangs(float t) { return mix(a.xyz, b.xyz, t) - vec3(0., 4. * a.w * t * (1. - t), 0.); }
        void main() { vec4 p = modelViewMatrix * vec4(hangs(position.x), 1.), q = modelViewMatrix * vec4(hangs(position.x + .02), 1.); vec3 along = normalize(q.xyz - p.xyz), side = normalize(cross(along, normalize(p.xyz))); float far = length(p.xyz), half1 = .5 * b.w, wide = max(half1, .75 * far * pixel);
          vThick = half1 / wide * exp(-(airLoss.g + airMurk) * far) * smoothstep(620., 380., far); p.xyz += side * position.y * wide; gl_Position = vThick < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * p; }`,
      fragmentShader: 'uniform float heatOn; varying float vThick; void main() { gl_FragColor = vec4(0., 0., 0., heatOn > .5 ? 0. : .92 * vThick); }' }), WIRES, { a: 4, b: 4 }, 2);
  }

  /** Begins a new picture. */
  begin({ dark, pixel, clock }) { const { u } = this; u.dark.value = dark; u.pixel.value = pixel; u.clock.value = clock; for (const l of this.#lists) if (l !== this.wires) l.n = 0; this.seen = 0; }

  static #put(l, values) { if (l.n >= l.room) return false; for (const [name, v] of Object.entries(values)) { const { array, itemSize } = l.a[name]; for (let k = 0; k < itemSize; k++) array[itemSize * l.n + k] = v[k]; } l.n++; return true; }

  /** One of them. i: its number in NAMES, at: [x, y, z], turn: around its upright axis, tall: how many pixels high it looks, there: how much of it one sees already, lit: how bright its lamp is, lean: how the ground slopes, shows: what a traffic light shows. */
  put(i, [x, y, z], turn, { tall, there = 1, lit = 0, dye = 0, lean = [0, 0], shows = -1 }) {
    const k = this.#kinds[i], spot = [x, y, z, turn], name = NAMES[i], { lamp } = PROPS[name];
    if (!k) return;
    const { near, less = near, far = less } = k, level = tall > NEAR ? near : tall > LESS ? less : far, how = [dye, there, lit, 0];
    if (!Stands.#put(level, { spot, how }) && level !== far) Stands.#put(far, { spot, how });
    this.seen++;
    if (tall > 7) Stands.#put(this.shades, { spot, how: [i, there, ...lean] });
    if (lamp && lit > 0) {
      const c = Math.cos(turn), s = Math.sin(turn), [u, v, w, wide] = lamp, ink = GLOW[name][3], hangs = ink === COOL, at = [x + u * c + w * s, y + v, z - u * s + w * c], ground = y + lean[0] * (at[0] - x) + lean[1] * (at[2] - z);
      Stands.#put(this.glows, { spot: [...at, hangs ? 0.2 : 0.3], ink: [...ink, 1.5 * lit * there], way: hangs ? [0, -1, 0] : [0, 0, 0] });
      Stands.#put(this.pools, { spot: [at[0], ground, at[2], 1.7 * wide], ink: [...ink, lit * there], lean });
    }
    if (shows >= 0) this.#signal(name, spot, shows, tall);
  }

  /** Only the light, without anything that carries it: a lamp that looks down from at, `wide` meters around it on the ground at height low. */
  shine(at, low, wide, lit, ink = COOL) {
    Stands.#put(this.glows, { spot: [...at, 0.35], ink: [...ink, 1.2 * lit], way: [0, -1, 0] });
    Stands.#put(this.pools, { spot: [at[0], low, at[2], 1.7 * wide], ink: [...ink, lit], lean: [0, 0] });
  }

  /** What one phase of a traffic light shows: 0 red, 1 yellow, 2 green, 3 the arrow to the left, 4 nothing. */
  #signal(name, [x, y, z, turn], shows, tall) {
    if (shows > 3 || tall < 9) return;
    const c = Math.cos(turn), s = Math.sin(turn), long = PROPS[name].arm, way = [s, 0, c], INK = [[1, 0.05, 0.03], [1, 0.52, 0.04], [0.08, 1, 0.42]];
    heads2(long, name === 'signal2' ? 3 : 2).forEach((u, i) => { const is = shows === 3 ? (i ? 0 : 2) : shows, v = 6.1 - 0.035 * u - 0.76 + 0.36 - 0.36 * is, w = 0.33; Stands.#put(this.glows, { spot: [x + u * c + w * s, y + v, z - u * s + w * c, 0.15], ink: [...INK[is], 1.5 + 0.7 * this.u.dark.value], way }); });
  }

  /** All the wires anew. Until then they stay as they are. */
  string() { this.wires.n = 0; this.wires.old = false; }
  /** A wire from one spot to another. */
  wire(a, b, sag, thick) { Stands.#put(this.wires, { a: [...a, sag], b: [...b, thick] }); }

  /** Everything is told: onto the graphics card. */
  end() { for (const l of this.#lists) { l.g.instanceCount = l.n; shown(l); if (l.old) continue; if (l === this.wires) l.old = true; if (l.n) for (const a of Object.values(l.a)) { a.clearUpdateRanges(); a.addUpdateRange(0, a.itemSize * l.n); a.needsUpdate = true; } } }
}
