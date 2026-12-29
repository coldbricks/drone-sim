// Real furniture instead of plain boxes. The physics knows a sofa as a few boxes (THINGS in house.js); what one sees is a model out of web/goods that tools/goods.mjs
// has cut along those boxes, and every piece goes where its box goes. So it stands there in one piece, and comes apart with its stuffing showing.
import { DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, ShaderMaterial, TextureLoader } from 'three';
import { GOODS, PIECES, SKIN } from './kit.js';
import { shape } from './scans.js';

const MOST = 256; // so many of each kind at most

/** All the models there are, and which of them stand where. */
export class Goods {
  ready = false; // not before the graphics card has translated them
  #kinds = []; // what of each kind there is: { first: the numbers of their first boxes, g }

  /** place: the shader code that finds where a box is (blocks.js). behind: what keeps it behind Google's picture. */
  constructor(light, uniforms, place) { Object.assign(this, { light, uniforms, place: place.replace('int(who)', `int(who) + int(part) % ${PIECES}`).replace('attribute float who;', 'attribute float who, part;') }); }

  /** Gets them from the server. What does not come stays a box. things, shade: where to put them, to look at and for their shadows. */
  load(things, shade) {
    Object.assign(this, { things, shade });
    this.loaded = Promise.all(GOODS.map(async (what, i) => { try { this.#kinds[i] = await this.#make(what); } catch (err) { console.warn(`${what} stays a box: ${err.message}`); } }));
  }

  async #make(what) {
    const get = (k, color) => new TextureLoader().loadAsync(`goods/${what}_${k}.avif`).then((t) => Object.assign(t, { flipY: false, anisotropy: 8, colorSpace: color ? 'srgb' : '', minFilter: LinearMipmapLinearFilter }));
    const [parts, c, n, m] = await Promise.all([shape(`goods/${what}.glb`), get('c', true), get('n'), get('m')]), [from] = parts.values(), a = from.attributes;
    const g = new InstancedBufferGeometry(), who = new InstancedBufferAttribute(new Float32Array(MOST), 1);
    for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, a[k]);
    g.setAttribute('part', a._part); // which box of it, and PIECES more where one sees what it is filled with
    g.setIndex(from.index);
    who.setUsage(DynamicDrawUsage);
    g.setAttribute('who', who);
    g.instanceCount = 0;
    const seen = new Mesh(g, this.#lit(c, n, m, from.userData.gray ?? 0.33, what === 'car' ? 0 : 1)), dark = new Mesh(g, this.#only('void main() { gl_FragColor = vec4(1.); }', { polygonOffset: true, polygonOffsetFactor: 1.2, polygonOffsetUnits: 2, colorWrite: false }));
    dark.userData = { shade: dark.material, high: this.#only('uniform vec4 blockPlan; varying float y; void main() { gl_FragColor = vec4(max(0., y - blockPlan.w), 0., 0., 1.); }', { uniforms: { blockPlan: this.light.uniforms.blockPlan } }) };
    for (const x of [seen, dark]) x.frustumCulled = x.visible = false;
    seen.renderOrder = -2;
    this.things.add(seen);
    this.shade.add(dark);
    return { g, drawn: [seen, dark], first: [] };
  }

  /** Where a corner is: gone and hidden boxes have no size, see place(). */
  static WHERE = 'Placed it = place(vec3(1.)); vec3 there0 = dot(it.local, it.local) > 0. ? it.at - spin(it.q, it.local) + spin(it.q, position) : vec3(0., -9999., 0.);';

  #only(fragmentShader, more) {
    return new ShaderMaterial({ vertexShader: `${this.place}\nvarying float y;\nvoid main() { ${Goods.WHERE} vec4 p = vec4(there0, 1.); y = (modelMatrix * p).y; gl_Position = projectionMatrix * modelViewMatrix * p; if (it.veil > .5) gl_Position = vec4(2., 2., 2., 1.); }`, fragmentShader, side: DoubleSide, ...more, uniforms: { ...this.uniforms, ...more.uniforms } });
  }

  #lit(map, normalMap, roughnessMap, grayOf, indoors) {
    const m = new MeshStandardMaterial({ map, normalMap, roughnessMap, metalnessMap: roughnessMap, roughness: 1, metalness: 1, side: DoubleSide });
    this.light.dress(m);
    const dressed = m.onBeforeCompile;
    m.onBeforeCompile = (s) => {
      dressed(s);
      Object.assign(s.uniforms, this.uniforms, { grayOf: { value: grayOf }, indoors: { value: indoors } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${this.place}\nvarying vec3 inPiece; flat varying vec4 vDye; flat varying float vFoam;`)
        .replace('#include <beginnormal_vertex>', `${Goods.WHERE} vec3 objectNormal = spin(it.q, normal); inPiece = position; vFoam = (int(it.paint.y) & 31) == ${SKIN.carpet} ? 4. : it.size.w == 4. ? 3. : it.size.w; if (part < ${PIECES}.) vFoam = -1. - vFoam; vDye = vec4(mod(floor(vec3(it.paint.w / 65536., it.paint.w / 256., it.paint.w)), 256.) / 255., it.hurt);`)
        .replace('#include <begin_vertex>', 'vec3 transformed = there0;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nbehind(gl_Position, mvPosition.xyz, it.veil);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 inPiece; flat varying vec4 vDye; flat varying float vFoam; uniform highp sampler3D chances; uniform float grayOf, indoors; // how bright the gray in its picture is, and whether it is as warm as a room')
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 at0 = inPiece * 2.7 + vDye.rgb * 9., in0 = floor(at0), of0 = at0 - in0; at0 = (in0 + of0 * of0 * (3. - 2. * of0) + .5) / 128.;
          float lump0 = texture(chances, at0).r, fine0 = texture(chances, inPiece * 1.7).r, up0 = inverseTransformDirection(normalize(vNormal), viewMatrix).y;
          bool torn0 = !gl_FrontFacing || vFoam > -.5; float made0 = vFoam > -.5 ? vFoam : -1. - vFoam;
          if (torn0) { // what it is filled with: foam, raw wood, broken porcelain, or nothing but the dark
            vec3 fill0 = made0 == 4. ? vec3(.33, .265, .15) : made0 == 2. ? vec3(.36, .25, .14) : made0 == 6. ? vec3(.42, .41, .39) : vec3(.045);
            diffuseColor.rgb = fill0 * (.6 + .5 * lump0) * (.75 + .5 * fine0); ownShut = .7;
          }
          else if (dot(vDye.rgb, vec3(1.)) > 0.) { // what tools/goods.mjs has marked is dyed, every one of them has a color of its own
            vec3 c0 = diffuseColor.rgb; float gray0 = texture2D(roughnessMap, vRoughnessMapUv).r;
            diffuseColor.rgb = mix(c0, vDye.rgb * vDye.rgb * (.3 + .7 * vDye.rgb) * dot(c0, vec3(.3333)) / grayOf, gray0);
          }
          diffuseColor.rgb = .8 * mix(diffuseColor.rgb, vec3(.42, .40, .37), vDye.a * clamp(.04 + .26 * up0 + .4 * (lump0 - .5), 0., .45)); // dust, most of it on what faces up
          ownWarm = indoors;`)
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (torn0) { metalnessFactor = 0.; roughnessFactor = .95; }');
    };
    m.customProgramCacheKey = () => 'goods';
    return m;
  }

  /** Is there a model of it, and room for one more? */
  has(kind) { const k = this.#kinds[kind]; return this.ready && Boolean(k) && k.first.length < MOST; }

  /** Pictures onto the graphics card one by one, and then the shaders, so that nothing stalls when the first house opens. work: what has them translated. */
  async warm(renderer, work) {
    await this.loaded;
    for (const k of this.#kinds) if (k) for (const t of ['map', 'normalMap', 'roughnessMap']) { renderer.initTexture(k.drawn[0].material[t]); await new Promise(requestAnimationFrame); }
    this.sample();
    await work();
    this.clear();
    this.ready = true;
  }

  /** Has the one drawn whose first box is number i. */
  add(kind, i) { const k = this.#kinds[kind]; k.first.push(i); this.#count(k, k.first); }

  drop(first, n) { for (const k of this.#kinds) if (k) k.first = k.first.filter((i) => i < first || i >= first + n); this.flush(); }

  clear() { for (const k of this.#kinds) if (k) k.first = []; this.flush(); }

  flush() { for (const k of this.#kinds) if (k) this.#count(k, k.first); }

  /** One of each, so that the graphics card translates everything before it is needed. */
  sample() { for (const k of this.#kinds) if (k) this.#count(k, [0]); }

  #count({ g, drawn }, list) {
    const { who } = g.attributes;
    who.array.set(list);
    who.needsUpdate = true;
    g.instanceCount = list.length;
    for (const x of drawn) x.visible = list.length > 0;
  }
}
