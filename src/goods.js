// Real furniture instead of plain boxes. The physics knows a sofa as a few boxes (THINGS in house.js); what one sees is a model out of web/goods that tools/goods.mjs
// has cut along those boxes, and every piece goes where its box goes. So it stands there in one piece, and comes apart with its stuffing showing.
import { BufferAttribute, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, RepeatWrapping, ShaderMaterial, Vector3, Vector4 } from 'three';
import { HIGH, LESS, SEEN, TREES, WIDE } from './grow.js';
import { GOODS, PIECES, SKIN } from './kit.js';
import { PROPS, pictureOf } from './props.js';
import { shape } from './scans.js';
import { SIZES } from './smash.wgsl.js';
import { VEHICLES } from './vehicles.js';
import { picture } from './pictures.js';

const MOST = 256; // so many of each kind at most
const FAR = [0.022, 0.065]; // from where on a tree is one with fewer twigs: when a dot of the picture covers so many meters there
const BOXY = { inside: 0.12, prop: 0.25, vehicle: 0.3 }; // the same for everything else: from there on the few boxes the physics knows look just like it, and a television of ten thousand triangles is two dots wide

/** What color one of our trees gets: the one Google's tree has there in the picture from above, as bright as leaves are. at: x and z in the frame. */
export const DYED = /* glsl */`uniform sampler2D crowns; uniform vec4 crownBox; uniform vec3 crownTone;
  vec3 dyed(vec2 at) { vec4 c = textureLod(crowns, (at - crownBox.xy) * vec2(1., -1.) * crownBox.z + vec2(0., 1.), 1.8); float l = dot(c.rgb, vec3(.3, .59, .11)) / max(c.a, .01);
    vec3 h = c.rgb / max(c.a, .01) / max(l, 1e-4) / mix(vec3(1.), vec3(.85, .985, 1.34), 1. - smoothstep(.03, .14, l)); h /= max(dot(h, vec3(.3, .59, .11)), 1e-3); // a dark wood is blue only because the sky lights its shade, and that comes on top again here
    return crownBox.w > .5 && min(c.r, min(c.g, c.b)) > 0. && c.a > .5 ? sqrt(max(vec3(0.), mix(vec3(1.), h, 1.25)) * clamp(.1 * pow(l / .12, l < .12 ? 1.2 : .5), .035, .16) * crownTone) : vec3(0.); }`;

/** All the models there are, and which of them stand where. */
export class Goods {
  crowns = { crowns: { value: null }, crownBox: { value: new Vector4() }, crownTone: { value: new Vector3(1, 1, 1) }, dyes: { value: null } }; // dyes: see dyes.js; the picture from above that the trees have their colors from: its corner in the northwest, one over how wide it is, and 1 if there is one
  ready = false; // not before the graphics card has translated them
  #kinds = []; // what of each kind there is: { first: the numbers of their first boxes, g }
  plain = new Uint8Array(SIZES.things + 4096); // by the number of its first box: 1 if that one is so far away that its boxes are drawn instead, see blocks.js
  #other = false; // is it another one now

  /** place: the shader code that finds where a box is (blocks.js). behind: what keeps it behind Google's picture. */
  constructor(light, uniforms, place) { Object.assign(this, { light, uniforms, place: place.replace('int(who)', `int(who) + int(part) % ${PIECES}`).replace('attribute float who;', 'attribute float who, part;'), woody: place.replace('int(who)', 'int(who) + int(more.y)').replace('attribute float who;', 'attribute float who; attribute vec4 more;') }); }

  /** Gets them from the server. What does not come stays a box. things, shade: where to put them, to look at and for their shadows. tree(n): has a tree grown, see packed() in grow.js. */
  load(things, shade, tree) {
    Object.assign(this, { things, shade, tree });
    const all = GOODS.map(async (what, i) => { try { this.#kinds[i] = await this.#make(what); } catch (err) { console.warn(`${what} stays a box: ${err.message}`); } });
    this.loaded = Promise.all([...all, this.#forest().catch((err) => console.warn(`No trees: ${err.message}`))]);
  }

  /** The trees, see grow.js. All of them wear the same leaves and the same bark. Of each there are three: the farther away it is, the fewer twigs it has. */
  async #forest() {
    const get = (k, color) => picture(`goods/leaves_${k}.avif`, Boolean(color), { wrapT: RepeatWrapping });
    const [c, n] = await Promise.all([get('c', true), get('n')]);
    for (let i = 0; i < TREES.length; i++) {
      const kind = this.#kinds[GOODS.length + i] = { levels: [], first: [], at: new Map() };
      for (const less of LESS) {
        const t = await this.tree(i, less);
        kind.levels.push(this.#grown({ c, n, at: [['position', new BufferAttribute(t.position, 3)], ['normal', new BufferAttribute(t.normal, 4, true)], ['uv', new BufferAttribute(t.uv, 2)], ['more', new BufferAttribute(t.more, 4)]], index: new BufferAttribute(t.index, 1) }));
      }
    }
  }

  /** One tree with so many twigs. of: its leaves and where its corners are. */
  #grown(of) {
    const { c, n, at, index } = of, g = new InstancedBufferGeometry(), who = new InstancedBufferAttribute(new Float32Array(MOST), 1), wood = { map: { value: c } }, cut = 'uniform sampler2D map; varying vec2 vLeaf; void cut() { if (vLeaf.x > .22 && texture2D(map, vLeaf).a < .4) discard; }';
    const thin = (body, more = {}) => this.#only(`${cut} ${body}`, { ...more, uniforms: { ...more.uniforms, ...wood } }, true);
    for (const [name, a] of at) g.setAttribute(name, a);
    g.setIndex(index);
    who.setUsage(DynamicDrawUsage);
    g.setAttribute('who', who);
    g.instanceCount = 0;
    const seen = new Mesh(g, this.leaf ??= this.#leafy(c, n)), first = new Mesh(g, this.early ??= this.#early(wood.map)), dark = new Mesh(g, this.dim ??= thin('void main() { cut(); gl_FragColor = vec4(1.); }', { polygonOffset: true, polygonOffsetFactor: 1.2, polygonOffsetUnits: 2, colorWrite: false }));
    dark.userData = { shade: dark.material, high: this.tops ??= thin('uniform vec4 blockPlan; varying float y; void main() { cut(); gl_FragColor = vec4(.35 * max(0., y - blockPlan.w), 0., 0., 1.); }', { uniforms: { blockPlan: this.light.uniforms.blockPlan } }) };
    for (const x of [seen, first, dark]) x.frustumCulled = x.visible = false;
    seen.renderOrder = -2;
    first.renderOrder = -3;
    this.things.add(seen, first);
    this.shade.add(dark);
    return { g, drawn: [seen, first, dark], of };
  }

  /** The same models once more, for things that stand somewhere else (aside.js): only which ones and where they are is their own. */
  async adopt(other, things, shade) {
    Object.assign(this, { things, shade, crowns: other.crowns });
    await other.loaded;
    this.#kinds = other.#kinds.map((k) => k && (k.levels ? { levels: k.levels.map((l) => this.#grown(l.of)), first: [], at: new Map() } : this.#model(k.of)));
  }

  /** Where a corner of a tree is. Its boxes know how large it has become. The wind moves all of it a little, and the leaves a little more. */
  static GROWN = `Placed it = place(vec3(1.)); vec3 there0 = dot(it.local, it.local) > 0. ? it.at - spin(it.q, it.local) + spin(it.q, position * it.size.xyz) : vec3(0., -9999., 0.);
    { float up0 = max(0., there0.y - sites[slot(it.paint.x)].y), t0 = clock * 1.1 + dot(there0.xz, vec2(.11, .07)); there0.xz += (1. - it.hurt) * .0028 * up0 * vec2(sin(t0) + .5 * sin(2.3 * t0 + 1.), .6 * sin(.83 * t0 + 2.));
      if (uv.x > .22) there0 += .05 * vec3(mist(there0 * .9 + vec3(clock * .5, 0., 0.)), mist(there0 * .9 + vec3(9., clock * .45, 4.)), mist(there0 * .9 + vec3(5., 3., clock * .4))); }`;

  /** How much of a leaf there is at a spot. Both shaders below have to agree on that. From far away the gaps between the leaves would eat them up, and a twig seen from its edge would be a stripe. a: what the picture says, look: toward the eye. */
  static COVER = `float cover(float a, vec2 at, vec3 look) { vec2 px = max(fwidth(at.x) * vec2(${WIDE}.), fwidth(at.y) * vec2(${HIGH}.)); vec3 flat1 = normalize(cross(dFdx(look), dFdy(look))); return a * (1. + .24 * max(0., log2(max(px.x, px.y)))) * smoothstep(.1, .42, abs(dot(flat1, normalize(look)))); }`;

  /** Only which leaf is in front: there are ten behind it, and painting all of them took longer than everything else in the picture. */
  #early(map) {
    return new ShaderMaterial({ side: DoubleSide, colorWrite: false, alphaToCoverage: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, uniforms: { ...this.uniforms, map },
      vertexShader: `${this.woody}\nvarying vec2 vLeaf; varying vec3 vLook;\nvoid main() { ${Goods.GROWN} vLeaf = uv; vec4 mvPosition = modelViewMatrix * vec4(there0, 1.); vLook = -mvPosition.xyz; gl_Position = projectionMatrix * mvPosition; }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vLeaf; varying vec3 vLook; ${Goods.COVER}\nvoid main() { float a = 1.; if (vLeaf.x > .2188) { a = cover(texture2D(map, vLeaf).a, vLeaf, vLook); a = smoothstep(.4, .4 + fwidth(a), a); if (a == 0.) discard; } gl_FragColor = vec4(1., 1., 1., a); }` });
  }

  /** Leaves: the sun shines through them, the ones inside get less of it, and how they face the light has more to do with the crown than with the twig. */
  #leafy(map, normalMap) {
    const m = new MeshStandardMaterial({ map, normalMap, roughness: 0.78, metalness: 0, side: DoubleSide, alphaTest: 0.4, depthWrite: false }); // #early() has done that
    m.alphaToCoverage = true;
    this.light.dress(m);
    const dressed = m.onBeforeCompile;
    m.onBeforeCompile = (s) => {
      dressed(s);
      Object.assign(s.uniforms, this.uniforms, this.crowns);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${this.woody}\n${DYED}\nuniform sampler2D dyes; varying float vDeep; flat varying vec4 vDye;`)
        .replace('#include <beginnormal_vertex>', `${Goods.GROWN} vec3 objectNormal = spin(it.q, normal.xyz); vDeep = more.x / 255.; vDye = vec4(mod(floor(vec3(it.paint.w / 65536., it.paint.w / 256., it.paint.w)), 256.) / 255., chance(who * 7.3 + 1.7));
          if (it.paint.w == ${SEEN}.) vDye.rgb = dyed(sites[slot(it.paint.x)].xz + it.rest.xz);
          else if (it.paint.w < 0.) { int k0 = -1 - int(it.paint.w); vDye.rgb = texelFetch(dyes, ivec2(k0 & 255, k0 >> 8), 0).rgb; } // it was looked up once, see dyes.js`)
        .replace('#include <begin_vertex>', 'vec3 transformed = there0;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vDeep; flat varying vec4 vDye; bool leaf0 = false; vec3 thin0 = vec3(0.); ${Goods.COVER}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          leaf0 = vMapUv.x > .2188;
          if (leaf0) {
            diffuseColor.a = cover(diffuseColor.a, vMapUv, vViewPosition);
            vec3 c0 = diffuseColor.rgb; if (dot(vDye.rgb, vec3(1.)) > 0.) c0 = mix(c0, vDye.rgb * vDye.rgb * .74 * pow(dot(c0, vec3(.3333)) / .085, .6), .85);
            diffuseColor.rgb = c0 * (.82 + .36 * vDye.a); thin0 = c0 * vec3(.95, 1.1, .5);
          } else { diffuseColor.a = 1.; diffuseColor.rgb *= vec3(.62, .56, .5); }`)
        .replace('#include <normal_fragment_maps>', `vec4 m0 = texture2D(normalMap, vNormalMapUv); vec2 xy0 = m0.xy * 2. - 1.; vec3 n0 = normalize(vNormal);
          normal = normalize(tbn[0] * xy0.x * (leaf0 ? .75 : 1.) + tbn[1] * xy0.y * (leaf0 ? .75 : 1.) + n0 * sqrt(max(.08, 1. - dot(xy0, xy0)))); ownShut = vDeep * mix(.45, 1., m0.b);`)
        .replace('#include <lights_fragment_maps>', `if (leaf0) { vec3 l0 = directLight.direction, sun0 = directLight.color * RECIPROCAL_PI; float d0 = dot(normal, l0); // around the edge of the light, and through the leaf
            reflectedLight.directDiffuse += sun0 * (diffuseColor.rgb * (max(0., (d0 + .35) / 1.35) - max(0., d0)) + thin0 * (.2 * max(0., -d0) + .3 * pow(max(0., dot(-geometryViewDir, l0)), 5.))) * mix(.3, 1., vDeep); }\n#include <lights_fragment_maps>`);
    };
    m.customProgramCacheKey = () => 'leaves';
    return m;
  }

  #pictures = new Map(); // what several of them share is loaded once
  async #make(what) {
    const get = (k, color) => { const name = `goods/${pictureOf(what)}_${k}.avif`; if (!this.#pictures.has(name)) this.#pictures.set(name, load(name, color)); return this.#pictures.get(name); }, load = (name, color) => picture(name, Boolean(color));
    const [parts, c, n, m] = await Promise.all([shape(`goods/${what}.glb`), get('c', true), get('n'), get('m')]), [from] = parts.values();
    return this.#model({ what, from, c, n, m });
  }

  /** What there is of one kind. of: its name, its corners and its pictures. */
  #model(of) {
    const { what, from, c, n, m } = of, a = from.attributes;
    const g = new InstancedBufferGeometry(), who = new InstancedBufferAttribute(new Float32Array(MOST), 1);
    for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, a[k]);
    g.setAttribute('part', a._part); // which box of it, and PIECES more where one sees what it is filled with
    g.setIndex(from.index);
    who.setUsage(DynamicDrawUsage);
    g.setAttribute('who', who);
    g.instanceCount = 0;
    const seen = new Mesh(g, this.#lit(c, n, m, from.userData.gray ?? 0.33, what === 'car' || VEHICLES[what] || PROPS[what] ? 0 : 1)), dark = new Mesh(g, this.#only('void main() { gl_FragColor = vec4(1.); }', { polygonOffset: true, polygonOffsetFactor: 1.2, polygonOffsetUnits: 2, colorWrite: false }));
    dark.userData = { shade: dark.material, high: this.#only('uniform vec4 blockPlan; varying float y; void main() { gl_FragColor = vec4(max(0., y - blockPlan.w), 0., 0., 1.); }', { uniforms: { blockPlan: this.light.uniforms.blockPlan } }) };
    for (const x of [seen, dark]) x.frustumCulled = x.visible = false;
    seen.renderOrder = -2;
    this.things.add(seen);
    this.shade.add(dark);
    return { g, drawn: [seen, dark], first: [], of, far: VEHICLES[what] || what === 'car' ? BOXY.vehicle : PROPS[what] ? BOXY.prop : BOXY.inside };
  }

  /** Where a corner is: gone and hidden boxes have no size, see place(). */
  static WHERE = 'Placed it = place(vec3(1.)); bool sheet0 = it.bent > 0. && part > 31.5; vec3 there0 = vec3(0., -9999., 0.); if (dot(it.local, it.local) > 0. && !sheet0) { bow(it, it.bent > 0. ? dent(it, position) : position); there0 = it.at; }';
  /** Sheet metal that was hit: how far it gives way depends on where it was on the whole thing, so the dents run on from one piece to the next, and both sides of a thin wall go the same way. Whatever is made of sheet metal is hollow: once it is bent, what closes the cuts is left out (sheet0), and one looks into the dark behind the other side. */
  static DENTS = `
    vec3 fold(vec3 P) { return vec3(mist(P * 1.9), .8 * mist(P * 1.9 + 7.3), mist(P * 1.9 + 13.7)) * .42 + vec3(mist(P * 5.3 + 3.1), mist(P * 5.3 + 17.), mist(P * 5.3 + 29.)) * .13; }
    vec3 dent(Placed it, vec3 p) { vec3 f = fold(it.rest.xyz + spin(it.restQ, p * step(vec3(.3), it.size.xyz))); return p * (1. - .1 * it.bent) + spin(vec4(-it.restQ.xyz, it.restQ.w), f) * it.bent; }
    vec3 dentedNormal(Placed it, vec3 p, vec3 n) { vec3 a = normalize(abs(n.y) < .9 ? cross(n, vec3(0., 1., 0.)) : cross(n, vec3(1., 0., 0.))), c = cross(n, a), p0 = dent(it, p); return normalize(cross(dent(it, p + .06 * a) - p0, dent(it, p + .06 * c) - p0)); }`;

  #only(fragmentShader, more, tree = false) {
    return new ShaderMaterial({ vertexShader: `${tree ? this.woody : this.place + Goods.DENTS}\nvarying float y; ${tree ? 'varying vec2 vLeaf;' : ''}\nvoid main() { ${tree ? `${Goods.GROWN} vLeaf = uv;` : Goods.WHERE} vec4 p = vec4(there0, 1.); y = (modelMatrix * p).y; gl_Position = projectionMatrix * modelViewMatrix * p; if (it.veil > .5) gl_Position = vec4(2., 2., 2., 1.); }`, fragmentShader, side: DoubleSide, ...more, uniforms: { ...this.uniforms, ...more.uniforms } });
  }

  #lit(map, normalMap, roughnessMap, grayOf, indoors) {
    const m = new MeshStandardMaterial({ map, normalMap, roughnessMap, metalnessMap: roughnessMap, roughness: 1, metalness: 1, side: DoubleSide });
    this.light.dress(m);
    const dressed = m.onBeforeCompile;
    m.onBeforeCompile = (s) => {
      dressed(s);
      Object.assign(s.uniforms, this.uniforms, { grayOf: { value: grayOf }, indoors: { value: indoors } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${this.place}${Goods.DENTS}\nvarying vec3 inPiece; flat varying vec4 vDye; flat varying float vFoam; uniform float indoors;`)
        .replace('#include <beginnormal_vertex>', `${Goods.WHERE} vec3 objectNormal = spin(it.q, it.bent > 0. ? dentedNormal(it, position, normal) : normal); inPiece = position; vFoam = (int(it.paint.y) & 31) == ${SKIN.carpet} ? 4. : it.size.w == 4. ? 3. : it.size.w; if (part < ${PIECES}.) vFoam = -1. - vFoam; vDye = vec4(mod(floor(vec3(it.paint.w / 65536., it.paint.w / 256., it.paint.w)), 256.) / 255., it.hurt);`)
        .replace('#include <begin_vertex>', 'vec3 transformed = there0;')
        .replace('#include <project_vertex>', `#include <project_vertex>\nbehind(gl_Position, mvPosition.xyz, max(it.veil, indoors < .5 && part > ${PIECES - 0.5} ? .08 : 0.)); // what closes the cuts through a car is a bit farther back, or it would stick out of the round metal before anything is broken`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 inPiece; flat varying vec4 vDye; flat varying float vFoam; uniform highp sampler3D chances; uniform float grayOf, indoors; // how bright the gray in its picture is, and whether it is as warm as a room')
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 at0 = inPiece * 2.7 + vDye.rgb * 9., in0 = floor(at0), of0 = at0 - in0; at0 = (in0 + of0 * of0 * (3. - 2. * of0) + .5) / 128.;
          float lump0 = texture(chances, at0).r, fine0 = texture(chances, inPiece * 1.7).r, up0 = inverseTransformDirection(normalize(vNormal), viewMatrix).y;
          bool torn0 = !gl_FrontFacing || vFoam > -.5; float made0 = vFoam > -.5 ? vFoam : -1. - vFoam, coat0 = 0.; // coat0: the paint of a vehicle, the same as in cars.js, so nobody sees when one of them becomes one of these
          if (torn0) { // what it is filled with: foam, raw wood, broken porcelain, or nothing but the dark
            vec3 fill0 = made0 == 4. ? vec3(.33, .265, .15) : made0 == 2. ? vec3(.36, .25, .14) : made0 == 6. ? vec3(.42, .41, .39) : vec3(.045);
            diffuseColor.rgb = fill0 * (.6 + .5 * lump0) * (.75 + .5 * fine0); ownShut = .7;
          }
          else if (dot(vDye.rgb, vec3(1.)) > 0.) { // what tools/goods.mjs has marked is dyed, every one of them has a color of its own
            vec3 c0 = diffuseColor.rgb; float gray0 = texture2D(roughnessMap, vRoughnessMapUv).r;
            diffuseColor.rgb = mix(c0, vDye.rgb * vDye.rgb * (.3 + .7 * vDye.rgb) * min(indoors < .5 ? 1.3 : 99., dot(c0, vec3(.3333)) / grayOf), gray0);
            if (indoors < .5) coat0 = gray0;
          }
          diffuseColor.rgb *= indoors < .5 && !torn0 ? .8 / max(.8, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) * 1.12) : .8;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.336, .32, .296), vDye.a * clamp(.04 + .26 * up0 + .4 * (lump0 - .5), 0., .45)); // dust, most of it on what faces up
          ownWarm = indoors;`)
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (torn0) { metalnessFactor = 0.; roughnessFactor = .95; } else { metalnessFactor *= mix(1., .22, coat0); roughnessFactor = mix(roughnessFactor, .3 + .4 * vDye.a, coat0); }');
    };
    m.customProgramCacheKey = () => 'goods';
    return m;
  }

  /** Is there a model of it, and room for one more? */
  has(kind) { const k = this.#kinds[kind]; return this.ready && Boolean(k) && k.first.length < MOST; }

  /** Pictures onto the graphics card one by one, and then the shaders, so that nothing stalls when the first house opens. work: what has them translated. */
  async warm(renderer, work) {
    await this.loaded;
    for (const t of new Set(this.#kinds.flatMap((k) => (k ? ['map', 'normalMap', 'roughnessMap'].map((t) => (k.levels?.[0] ?? k).drawn[0].material[t]) : [])))) if (t) { renderer.initTexture(t); await new Promise(requestAnimationFrame); }
    this.sample();
    await work();
    this.clear();
    this.ready = true;
  }

  /** Has the one drawn whose first box is number i. */
  add(kind, i) { const k = this.#kinds[kind]; k.first.push(i); this.#count(k, k.first); }

  drop(first, n) { this.plain.fill(0, first, first + n); for (const k of this.#kinds) if (k) k.first = k.first.filter((i) => i < first || i >= first + n); this.flush(); }

  clear() { this.plain.fill(0); for (const k of this.#kinds) if (k) k.first = []; this.flush(); }

  flush() { for (const k of this.#kinds) if (k) this.#count(k, k.first); }

  /** One of each, so that the graphics card translates everything before it is needed. */
  sample() { for (const k of this.#kinds) for (const l of k?.levels ?? [k]) if (l) this.#put(l, [0]); }

  /** Which of them are close and which are far away. pose: where everything is, eye: in the same frame, dot: how many meters a dot of the picture covers a meter away. True if some of them are boxes from now on, or not anymore. */
  look(pose, eye, dot) { Object.assign(this, { pose, eye, dot }); this.#other = false; for (const k of this.#kinds) if (k?.first.length) this.#count(k, k.first); return this.#other; }

  #count(k, list) {
    const { pose, eye, dot = 5e-4, plain } = this, off = (i) => (pose ? Math.hypot(pose[8 * i] - eye[0], pose[8 * i + 1] - eye[1], pose[8 * i + 2] - eye[2]) * dot : 0);
    if (!k.levels) {
      const near = list.filter((i) => { const is = off(i) > k.far * (plain[i] ? 0.93 : 1.07) ? 1 : 0; if (is !== plain[i]) { plain[i] = is; this.#other = true; } return !is; }), { array } = k.g.attributes.who;
      if (k.g.instanceCount !== near.length || near.some((i, q) => array[q] !== i)) this.#put(k, near);
      return;
    }
    const lists = k.levels.map(() => []), at = new Map();
    for (const i of list) {
      const d = off(i), was = k.at.get(i) ?? 0;
      let l = 0;
      while (l < FAR.length && d > FAR[l] * (was > l ? 0.93 : 1.07)) l++; // one right at the limit does not go to and fro
      at.set(i, l);
      lists[l].push(i);
    }
    k.at = at;
    k.levels.forEach((x, l) => { const { array } = x.g.attributes.who; if (x.g.instanceCount !== lists[l].length || lists[l].some((i, q) => array[q] !== i)) this.#put(x, lists[l]); });
  }

  #put({ g, drawn }, list) {
    const { who } = g.attributes;
    who.array.set(list);
    who.needsUpdate = true;
    g.instanceCount = list.length;
    for (const x of drawn) x.visible = list.length > 0;
  }
}
