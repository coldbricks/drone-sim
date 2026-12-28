// How tens of thousands of blocks are drawn in one go. Where each one is lies in two pictures full of numbers, one step of the physics apart, and
// the graphics card finds the place in between by itself. What a block looks like lies in a third one. Surfaces come from formulas in the
// building's own measure, so a course of bricks runs across blocks as if they were one wall, until it is torn apart.
import { BufferAttribute, BufferGeometry, CanvasTexture, Data3DTexture, DataTexture, DoubleSide, DynamicDrawUsage, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, Mesh, MeshStandardMaterial, NearestFilter, RedFormat, RepeatWrapping, RGBAFormat, ShaderMaterial, Vector2, Vector4 } from 'three';
import { MADE, SIGNS } from './kit.js';
import { SIZES } from './smash.wgsl.js';

export const MOST = SIZES.things, PADS = 8, PAD0 = MOST - PADS, SITES = 8; // the last places are for the concrete under buildings
const WIDE = 512;

/** A picture that holds numbers: four per pixel, `per` pixels per thing. */
function numbers(per) {
  const t = new DataTexture(new Float32Array(MOST * per * 4), WIDE, MOST * per / WIDE, RGBAFormat, FloatType);
  t.minFilter = t.magFilter = NearestFilter;
  t.needsUpdate = true;
  return t;
}

/** Chance numbers in a cube, for grain and stains: looking one up is much cheaper than working it out for every pixel. */
function chances(n = 128) {
  const a = new Uint8Array(n ** 3);
  let s = 0x2f6e2b1;
  for (let i = 0; i < a.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; a[i] = s >>> 24; }
  const t = new Data3DTexture(a, n, n, n);
  t.format = RedFormat;
  t.minFilter = t.magFilter = LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

/** What the signs say, one below the other, the first one at the bottom. */
function lettering() {
  const c = document.createElement('canvas'), g = c.getContext('2d'), w = 1024, h = 512;
  c.width = w;
  c.height = h * SIGNS.length;
  g.fillStyle = g.strokeStyle = '#fff';
  g.textAlign = 'center';
  SIGNS.forEach(([text, wide], i) => {
    const y = h * (SIGNS.length - 1 - i), k = h * wide / w; // as it is stretched over the sign
    g.save();
    g.translate(w / 2, y + h / 2);
    g.scale(1 / k, 1);
    g.lineWidth = 12;
    g.strokeRect(-w * k / 2 + 22, -h / 2 + 22, w * k - 44, h - 44);
    let size = 330;
    do { g.font = `700 ${size}px Bahnschrift, Arial, sans-serif`; size -= 6; } while (g.measureText(text).width > w * k * 0.84);
    g.fillText(text, 0, size * 0.36);
    g.restore();
  });
  const t = new CanvasTexture(c);
  t.anisotropy = 8;
  return t;
}

/** A box whose sides are cut into this many pieces along x, y and z: a torn one needs some for its ragged edges, a round one to bend. */
function chunk(...n) {
  const at = [], index = [], known = new Map(), v = (p) => { const k = p.join(); if (!known.has(k)) { known.set(k, at.length / 3); at.push(...p.map((x, i) => 2 * x / n[i] - 1)); } return known.get(k); };
  for (let a = 0; a < 3; a++) for (const s of [0, n[a]]) for (let i = 0; i < n[(a + 1) % 3]; i++) for (let j = 0; j < n[(a + 2) % 3]; j++) {
    const p = (x, y) => { const c = [0, 0, 0]; c[a] = s; c[(a + 1) % 3] = x; c[(a + 2) % 3] = y; return v(c); }, q = [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)];
    if (!s) q.reverse();
    index.push(...((i + j) % 2 ? [q[0], q[1], q[2], q[0], q[2], q[3]] : [q[1], q[2], q[3], q[1], q[3], q[0]]));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(index);
  return g;
}

const PLACE = /* glsl */`
  uniform highp sampler2D poseA, poseB, look; uniform float between, clock; uniform vec4 sites[${SITES}]; uniform vec2 births[${SITES}]; attribute float who;
  vec4 row(highp sampler2D m, int i) { return texelFetch(m, ivec2(i & ${WIDE - 1}, i >> ${Math.log2(WIDE)}), 0); }
  vec3 spin(vec4 q, vec3 v) { vec3 t = 2. * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
  float chance(float n) { return fract(sin(mod(n, 6283.) * 1.371) * 4375.85); }
  struct Placed { vec3 at, local, plain; vec4 q, size, rest, restQ, paint; float hurt; };
  /** A box can also be a drum (narrower at the top), a piece of a ring (n of them all around, leaning in), or have slanted ends: see form() in kit.js. p: a point of the plain box, h: half its size. */
  vec3 mold(vec3 p, vec3 h, int code) {
    int what = (code >> 5) & 3; float a = float((code >> 7) & 255), b = float((code >> 15) & 255);
    if (what == 1) { vec2 d = p.xz / h.xz; float m = max(abs(d.x), abs(d.y)); if (m > 0.) p.xz = normalize(tan(d / m * .7853982)) * m * h.xz; p.xz *= 1. - p.y / h.y * (a - 128.) / 126.; }
    else if (what == 2) {
      float f = p.x / h.x * 3.14159265 / a, l = (b - 128.) / 127. * 1.57079633, c = cos(l), s = sin(l), m = h.x / tan(3.14159265 / a) - h.z * c, r = m - p.y * s + p.z * c;
      vec3 q = vec3(r * sin(f), p.y * c + p.z * s, r * cos(f) - m); p = vec3(q.x, q.y * c - q.z * s, q.y * s + q.z * c);
    } else if (what == 3) p.x += p.y / h.y * mix(a - 128., 128. - b, p.x / h.x * .5 + .5) / 63. * h.x;
    return p;
  }
  Placed place(vec3 corner) {
    int i = int(who); Placed b; vec4 a = row(poseA, 2 * i), c = row(poseB, 2 * i), qa = row(poseA, 2 * i + 1), qc = row(poseB, 2 * i + 1);
    b.size = row(look, 4 * i); b.rest = row(look, 4 * i + 1); b.restQ = row(look, 4 * i + 2); b.paint = row(look, 4 * i + 3);
    vec3 p = mix(a.xyz, c.xyz, between); b.q = normalize(mix(qa, dot(qa, qc) < 0. ? -qc : qc, between));
    int s = int(b.paint.x) & 15; vec4 site = sites[s]; vec3 r = b.rest.xyz, home = site.xyz + vec3(r.x * cos(site.w) + r.z * sin(site.w), r.y, r.z * cos(site.w) - r.x * sin(site.w));
    b.hurt = b.size.w == 3. || b.size.w == 5. ? 0. : smoothstep(0., .4, max(a.w, c.w)) * smoothstep(.02, .3, distance(p, home));
    vec3 cut = vec3(0.);
    if (b.hurt > 0.) { // where it was joined to something it is torn, what one could see before stays as it was
      int bare = int(b.rest.w); vec3 edge = step(vec3(.99), abs(corner)), torn = edge * vec3((bare >> (corner.x > 0. ? 0 : 1)) & 1, (bare >> (corner.y > 0. ? 2 : 3)) & 1, (bare >> (corner.z > 0. ? 4 : 5)) & 1);
      torn = edge - torn; float n = who * 3.17 + dot(corner, vec3(13.3, 27.7, 51.1)), rim = dot(edge, vec3(1.));
      cut = torn * b.hurt * min(b.size.xyz * .24, vec3(.17)) * (.12 + .88 * vec3(chance(n), chance(n + 1.7), chance(n + 3.1))) * (rim > 2.5 ? 1. : rim > 1.5 ? .8 : .45);
    }
    b.plain = corner * b.size.xyz * .5 - sign(corner) * cut; b.local = mold(b.plain, b.size.xyz * .5, int(b.paint.x));
    float t = (clock - births[s].x - births[s].y * r.y - .1 * chance(who)) / .17; // while it is put up they come down into their places
    if (t < 1. && i < ${PAD0}) { if (t <= 0.) b.local = vec3(0.); else p.y += 2.2 * (1. - t) * (1. - t); }
    if (max(a.w, c.w) > .75) b.local = vec3(0.); // gone
    b.at = p + spin(b.q, b.local); return b;
  }`;

const PAINT = /* glsl */`
  uniform sampler2D signs; uniform highp sampler3D chances;
  varying vec3 inBlock, inPlain, axisX, axisY, axisZ; flat varying vec4 vSize, vRest, vRestQ, vPaint; flat varying float vHurt, vWho;
  vec3 spinF(vec4 q, vec3 v) { vec3 t = 2. * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
  float dice(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float dice2(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float grain(vec3 p) { vec3 i = floor(p), f = p - i; return textureLod(chances, (i + f * f * (3. - 2. * f) + .5) / 128., 0.).r; }
  vec3 hex(float c) { vec3 v = mod(floor(vec3(c / 65536., c / 256., c)), 256.) / 255.; return v * v * (.3 + .7 * v); }
  float upTo(float x, float w) { return floor(x) * w + min(fract(x), w); }
  float band(float x, float w, float px) { px = max(px, .002); return (upTo(x + .5 * px, w) - upTo(x - .5 * px, w)) / px; } // how much of a pixel this wide lies on the first w of every 1
  float line(float x, float wide, float px) { return band(x + wide, 2. * wide, px); } // around whole numbers
  struct Skin { vec3 color; float rough, metal; vec2 lean; };
  Skin wear(int skin, vec3 tint, vec2 uv, vec3 P, vec3 rim, float px, float tone) {
    Skin s = Skin(tint, .85, 0., vec2(0.)); float mid = mix(grain(P * 9.), .5, smoothstep(.04, .11, px)), small = mix(grain(P * 43.), .5, smoothstep(.008, .023, px)), big = grain(P * .7);
    if (skin == 1) { // bricks as they are laid
      vec2 q = uv / vec2(.225, .075); q.x += .5 * mod(floor(q.y), 2.); vec2 id = floor(q); float far = smoothstep(.05, .2, px), m = 1. - (1. - line(q.x, .024, px / .225)) * (1. - line(q.y, .07, px / .075)); float one = dice2(id);
      vec3 c = mix(vec3(.17, .058, .040), vec3(.33, .135, .088), mix(one, .5, far)) * (.72 + .34 * mid + .22 * small); if (tint.r > 0.) c = mix(c, tint, .8) * (.86 + .2 * mid);
      s.color = mix(c, vec3(.36, .33, .29) * (.8 + .3 * small), m); s.rough = .94;
    } else if (skin == 2) { s.color = tint * (.93 + .1 * small) * (1. - .55 * band(uv.y / .17, .085, px / .17)); s.lean = vec2(0., -.10 * (1. - smoothstep(.03, .09, px))); s.rough = .7; }
    else if (skin == 3) { s.color = tint * (.82 + .2 * small + .1 * mid); s.rough = .95; }
    else if (skin == 4) { vec2 q = uv / vec2(.3, .16); q.x += .5 * mod(floor(q.y), 2.) + .2 * dice2(vec2(floor(q.y), 3.)); float k = smoothstep(.03, .1, px); s.color = tint * mix(.62 + .6 * dice2(floor(q)), .92, k) * (.75 + .4 * small) * (1. - .5 * max(line(q.x, .02, px / .3), band(q.y, .1, px / .16))); s.rough = .97; }
    else if (skin == 5) { vec2 q = uv / vec2(1.7, .14); float k = smoothstep(.03, .09, px), w = mix(grain(vec3(uv.x * 1.3, uv.y * 30., 7.)), .5, smoothstep(.012, .035, px)); s.color = tint * mix(.74 + .42 * dice2(vec2(floor(q.y), floor(q.x + 5.3 * dice2(vec2(floor(q.y), 1.))))), .95, k) * (.78 + .4 * w) * (1. - .6 * line(q.y, .03, px / .14)); s.rough = .75; }
    else if (skin == 6) { float j = min(rim.x, min(rim.y, rim.z)); s.color = tint * (.80 + .16 * small + .12 * mid + .14 * (big - .5) - .10 * smoothstep(.45, .8, grain(vec3(P.x * 3., P.y * .35, P.z * 3.)))) * (1. - .45 * (1. - smoothstep(.004, .012 + px, j))); s.rough = .9; }
    else if (skin == 7) { s.color = tint * (.95 + .07 * mid); s.rough = .5; }
    else if (skin == 8) { float j = min(rim.x, min(rim.y, rim.z)); s.color = tint * mix(.72, 1.12, tone) * (.62 + .3 * mid + .26 * small + .12 * big) * (1. - .55 * (1. - smoothstep(.0, .022 + px, j))); s.rough = .96; }
    else if (skin == 9) { s.color = tint * (.5 + .55 * mix(dice(floor(P * 60.)), .5, smoothstep(.006, .017, px)) + .2 * mid); s.rough = 1.; }
    else if (skin == 10) { s.color = mod(floor(P.y / 7.), 2.) < .5 ? (tint.r > 0. ? tint : vec3(.52, .07, .017)) : vec3(.52, .51, .485); s.color *= .9 + .12 * mid; s.rough = .5; }
    else if (skin == 11) { float k = smoothstep(.03, .1, px), w = uv.x * 6.2832 / .21; s.color = tint * (.86 + .14 * mid) * mix(.9 + .1 * cos(w), .95, k) * (1. - .35 * smoothstep(.62, .85, grain(P * vec3(1.7, .6, 1.7)))); s.lean = vec2(.55 * sin(w) * (1. - k), 0.); s.rough = .55; s.metal = .1; }
    else if (skin == 12) { vec2 q = uv / .3; float k = smoothstep(.03, .1, px); s.color = tint * (.9 + .12 * mix(dice2(floor(q)), .5, k)) * (1. - .4 * max(line(q.x, .012, px / .3), line(q.y, .012, px / .3))); s.rough = .35; }
    return s;
  }
  /** What is inside: how it looks where it broke. */
  Skin core(int m, vec3 tint, vec3 p, vec3 l, float px, float tone) {
    Skin s = Skin(vec3(.4), .95, 0., vec2(0.)); float big = grain(p * 2.3), mid = mix(grain(p * 9.), .5, smoothstep(.04, .11, px)), small = mix(grain(p * 43.), .5, smoothstep(.008, .023, px));
    if (m == 0) s.color = mix(mix(vec3(.172, .063, .045), vec3(.29, .126, .086), tone) * (.62 + .45 * mid + .32 * small), vec3(.33, .29, .25), .34 * smoothstep(.55, .9, big));
    else if (m == 1) { s.color = vec3(.265, .258, .243) * mix(.86, 1.08, tone) * (.66 + .26 * big + .22 * mid + .2 * small); s.color *= 1. - .4 * smoothstep(.80, .88, grain(p * 61.)) * smoothstep(.016, .006, px); }
    else if (m == 2) { vec3 g = l.x >= l.y && l.x >= l.z ? p : l.y >= l.z ? p.yxz : p.zyx; float w = mix(grain(vec3(g.x * 1.1, g.yz * 26.)), .5, smoothstep(.014, .038, px)); s.color = mix(vec3(.30, .19, .10), vec3(.50, .36, .21), .25 + .5 * w + .3 * grain(vec3(g.x * .5, g.yz * 5.))) * mix(.8, 1.12, tone); }
    else if (m == 3 || m == 8) { s.color = (tint.r + tint.g + tint.b > 0. ? tint : vec3(.33, .35, .37)) * (.8 + .25 * mid); s.rough = .5; s.metal = .45; }
    else if (m == 5) { s.color = vec3(.010, .016, .019); s.rough = .045; }
    else if (m == 6) s.color = (tint.r > 0. ? tint * 1.12 : vec3(.30, .285, .25)) * mix(.8, 1.12, tone) * (.6 + .3 * mid + .3 * small);
    else s.color = vec3(.62, .60, .56) * (.8 + .2 * mid + .12 * small);
    return s;
  }`;

/** The pictures with the numbers, and everything that draws from them. */
export class Blocks {
  constructor(light) {
    this.older = numbers(2);
    this.newer = numbers(2);
    this.look = numbers(4);
    this.signs = lettering();
    this.chances = chances();
    const u = this.uniforms = { poseA: { value: this.older }, poseB: { value: this.newer }, look: { value: this.look }, between: { value: 1 }, clock: { value: 0 }, sites: { value: Array.from({ length: SITES }, () => new Vector4()) }, births: { value: Array.from({ length: SITES }, () => new Vector2(-99, 0)) } };
    // boxes that are whole, torn ones, round ones, glass, and the concrete under it all
    const who = (n, from = null) => { const a = new InstancedBufferAttribute(from ?? new Float32Array(n), 1); a.setUsage(DynamicDrawUsage); return a; }, some = (shape, list) => { const g = new InstancedBufferGeometry().copy(shape); g.setAttribute('who', list); g.instanceCount = 0; return g; };
    const box = chunk(1, 1, 1), lists = { whole: who(PAD0), torn: who(PAD0), round: who(PAD0), panes: who(PAD0), pads: who(PADS, Float32Array.from({ length: PADS }, (_, i) => PAD0 + i)) };
    const fine = this.fine = { whole: some(box, lists.whole), torn: some(chunk(3, 3, 3), lists.torn), round: some(chunk(6, 3, 6), lists.round), panes: some(box, lists.panes), pads: some(box, lists.pads) }; // to look at
    const rough = this.rough = { whole: some(box, lists.whole), torn: some(box, lists.torn), round: some(chunk(2, 1, 2), lists.round), pads: some(box, lists.pads) }; // for their shadows
    this.boxes = [];
    const lit = this.#lit(light), clear = this.#lit(light, true), only = (fragmentShader, more) => new ShaderMaterial({ vertexShader: `${PLACE}\nvarying float y;\nvoid main() { vec4 p = vec4(place(position).at, 1.); y = (modelMatrix * p).y; gl_Position = projectionMatrix * modelViewMatrix * p; }`, fragmentShader, side: DoubleSide, ...more, uniforms: { ...u, ...more.uniforms } });
    const shade = only('void main() { gl_FragColor = vec4(1.); }', { polygonOffset: true, polygonOffsetFactor: 1.2, polygonOffsetUnits: 2, colorWrite: false }), high = only('uniform vec4 blockPlan; varying float y; void main() { gl_FragColor = vec4(max(0., y - blockPlan.w), 0., 0., 1.); }', { uniforms: { blockPlan: light.uniforms.blockPlan } });
    const first = only('void main() { gl_FragColor = vec4(1.); }', { colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const mesh = (g, m) => { const x = new Mesh(g, m); x.frustumCulled = false; return x; };
    // what only says how far away everything is comes first, so that nothing hidden has to be painted
    this.meshes = [...['whole', 'torn', 'round'].flatMap((k) => { const a = mesh(fine[k], first), b = mesh(fine[k], lit); a.renderOrder = -3; b.renderOrder = -2; return [a, b]; }), mesh(fine.pads, lit), mesh(fine.panes, clear)];
    this.meshes.at(-2).renderOrder = -1;
    this.meshes.at(-1).renderOrder = 4;
    this.shades = Object.values(rough).map((g) => { const x = mesh(g, shade); x.userData = { shade, high }; return x; }); // the same once more, for their shadows and for how high they stand
  }

  #lit(light, glass = false) {
    const m = new MeshStandardMaterial({ roughness: 1, metalness: glass ? 0 : 1, transparent: glass, depthWrite: !glass, premultipliedAlpha: glass }), u = this.uniforms;
    light.dress(m);
    const dressed = m.onBeforeCompile;
    m.onBeforeCompile = (s) => {
      dressed(s);
      Object.assign(s.uniforms, u, { signs: { value: this.signs }, chances: { value: this.chances } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${PLACE}\nvarying vec3 inBlock, inPlain, axisX, axisY, axisZ; flat varying vec4 vSize, vRest, vRestQ, vPaint; flat varying float vHurt, vWho;`)
        .replace('#include <beginnormal_vertex>', 'Placed it = place(position); vec3 objectNormal = vec3(0., 1., 0.);').replace('#include <begin_vertex>', `vec3 transformed = it.at; inBlock = it.local; inPlain = it.plain; vSize = it.size; vRest = it.rest; vRestQ = it.restQ; vPaint = it.paint; vHurt = it.hurt; vWho = who;
          mat3 seen = mat3(viewMatrix) * mat3(modelMatrix); axisX = seen * spin(it.q, vec3(1., 0., 0.)); axisY = seen * spin(it.q, vec3(0., 1., 0.)); axisZ = seen * spin(it.q, vec3(0., 0., 1.));`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PAINT}`)
        .replace('#include <color_fragment>', `
          vec3 half0 = vSize.xyz * .5, face = normalize(cross(dFdx(inPlain), dFdy(inPlain)) + 1e-12), way = normalize(cross(dFdx(inBlock), dFdy(inBlock)) + 1e-12); float px = length(fwidth(inBlock)), tone = fract(vWho * .6180339);
          if (dot(face, inPlain) < 0.) { face = -face; way = -way; }
          vec3 most = step(vec3(.99), abs(face)); bool flatSide = most.x + most.y + most.z > .5; if (flatSide) face = most * sign(face);
          int code = int(vPaint.x), what = (code >> 5) & 3; float codeA = float((code >> 7) & 255), codeB = float((code >> 15) & 255);
          bool drum = what == 1 && flatSide && abs(face.y) < .5, ring = what == 2; vec2 around = vec2(0.); // along a round one, and up on it
          if (what == 0 && flatSide) way = face;
          if (drum) { way = normalize(vec3(normalize(inBlock.xz + 1e-9), half0.x * (codeA - 128.) / 126. / half0.y).xzy); most = vec3(1., 0., 1.); }
          else if (ring) {
            float f = inPlain.x / half0.x * 3.14159265 / codeA, l = (codeB - 128.) / 127. * 1.57079633, c = cos(l), s = sin(l), R0 = half0.x / tan(3.14159265 / codeA); vec3 out0 = spinF(vRestQ, vec3(0., -s, c));
            if (flatSide && abs(face.z) > .5) way = sign(face.z) * vec3(sin(f) * c, s * c * (1. - cos(f)), s * s + cos(f) * c * c);
            around = vec2((atan(out0.x, out0.z) + f) * R0, c > .3 ? (vRest.y + spinF(vRestQ, inBlock).y) / c : inPlain.y * s - R0);
          }
          int made0 = int(vSize.w + .5), side = drum ? 4 : most.x > .5 ? (face.x > 0. ? 0 : 1) : most.y > .5 ? (face.y > 0. ? 2 : 3) : (face.z > 0. ? 4 : 5), bits = int(vRest.w), outer = bits >> 6;
          vec3 P = vRest.xyz + spinF(vRestQ, inBlock), N = spinF(vRestQ, way), rim = half0 - abs(inPlain) + most * 9.; Skin worn;
          bool whole = flatSide && ((bits >> side) & 1) == 1; float inside = whole ? 0. : 1.;
          vec3 bent = way;
          if (whole && made0 != 5) {
            bool first = outer == 6 || side == outer; int both = int(vPaint.y), skin = first ? both & 31 : both >> 5; vec3 tint = hex(first ? vPaint.z : vPaint.w);
            vec3 U = abs(N.y) > .99 ? vec3(1., 0., 0.) : normalize(cross(vec3(0., 1., 0.), N)), V = cross(N, U); vec2 uv = drum ? vec2(atan(inBlock.x, inBlock.z) * half0.x, P.y) : ring && abs(face.z) > .5 ? around : vec2(dot(P, U), dot(P, V));
            if (skin == 0) worn = core(made0, tint, P, vSize.xyz, px, tone);
            else if (skin == 13) { // a sign: white letters on a color
              vec2 w = side < 2 ? vec2(way.x > 0. ? -inBlock.z / vSize.z : inBlock.z / vSize.z, inBlock.y / vSize.y) : vec2(way.z > 0. ? inBlock.x / vSize.x : -inBlock.x / vSize.x, inBlock.y / vSize.y); vec4 s = texture2D(signs, vec2(w.x + .5, (w.y + .5 + vPaint.z) / ${SIGNS.length}.));
              worn = Skin(mix(hex(vPaint.w), vec3(.82), s.r), .45, 0., vec2(0.));
            } else if (skin == 14) { // a tank: welded plates, rust that runs down from the seams, and a name on two sides of it
              worn = wear(7, tint, uv, P, rim, px, tone); float seam = min(rim.x, rim.y), old = grain(vec3(P.x * 5., P.y * .45, P.z * 5.)) * grain(P * 1.3 + 7.);
              worn.color = mix(worn.color * (1. - .35 * (1. - smoothstep(.0, .02 + px, seam))), vec3(.20, .075, .03), .75 * smoothstep(.30, .62, old)); worn.rough = .55;
              float a = atan(P.x, P.z), b = abs(a) > 1.5707963 ? a - sign(a) * 3.14159265 : a; vec2 w = vec2(b * 5.2 / 9.4, (P.y - 20.3) / 1.65);
              if (abs(w.x) < .46 && abs(w.y) < .42) worn.color = mix(worn.color, hex(vPaint.w) * (.75 + .3 * old), .92 * texture2D(signs, vec2(w.x + .5, (w.y + 1.5) / ${SIGNS.length}.)).r);
            } else worn = wear(skin, tint, uv, P, rim, px, tone);
            vec3 b = N + U * worn.lean.x + V * worn.lean.y; bent = normalize(spinF(vec4(-vRestQ.xyz, vRestQ.w), b));
          } else { worn = core(made0, hex(vPaint.z), P + tone * 3., vSize.xyz, px, tone); if (made0 != 5 && made0 != 3 && made0 != 8) { float r = .55 * smoothstep(.03, .005, px); vec3 e = vec3(.013, 0., 0.); float g0 = grain(P * 23.); bent = normalize(way + r * (vec3(grain(P * 23. + e.xyy * 60.), grain(P * 23. + e.yxy * 60.), grain(P * 23. + e.yyx * 60.)) - g0)); worn.color *= 1. - .25 * vHurt * smoothstep(.02, .0, min(rim.x, min(rim.y, rim.z))); } }
          if (made0 == 5) { float k = dice2(floor(vRest.xy * 3.1) + floor(vRest.z * 2.3)); bent = normalize(way + .012 * (vec3(k, fract(k * 7.3), fract(k * 31.7)) - .5)); }
          // worn edges catch the light
          float bevel = made0 == 5 ? .001 : clamp(.12 * min(half0.x, min(half0.y, half0.z)), .003, .02); vec3 lean3 = flatSide && !drum ? clamp(1. - rim / bevel, 0., 1.) * sign(inBlock) * smoothstep(1.2, .4, px / bevel) : vec3(0.);
          if (whole && (int(vPaint.y) & 31) != 8 && made0 != 2 && made0 != 7) lean3 *= vHurt; bent = normalize(bent + .7 * lean3);
          diffuseColor.rgb = worn.color;`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize(axisX * bent.x + axisY * bent.y + axisZ * bent.z);')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = worn.rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = worn.metal;');
      if (glass) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float edge0 = 1. - abs(dot(normal, normalize(vViewPosition))); gl_FragColor = vec4(outgoingLight, mix(vPaint.z > 0. ? .84 : .34, .97, edge0 * edge0 * edge0 * edge0 * edge0));');
    };
    m.customProgramCacheKey = () => (glass ? 'panes' : 'blocks');
    return m;
  }

  #count(k, n) { this.fine[k].instanceCount = n; if (this.rough[k]) this.rough[k].instanceCount = n; }

  /** Has these things drawn. */
  add(first, n) {
    const { fine } = this, look = this.look.image.data;
    for (let i = first; i < first + n; i++) {
      const what = (look[16 * i + 12] >> 5) & 3, k = look[16 * i + 3] === MADE.glass ? 'panes' : what === 1 || what === 2 ? 'round' : null;
      if (k) { const g = fine[k]; g.attributes.who.array[g.instanceCount] = i; this.#count(k, g.instanceCount + 1); g.attributes.who.needsUpdate = true; } else this.boxes.push(i);
    }
    this.#sort(this.newer.image.data);
  }

  /** The boxes: whole ones are plain and cheap, torn ones get ragged edges. */
  #sort(pose) {
    const { whole, torn } = this.fine, a = whole.attributes.who, b = torn.attributes.who;
    let n = 0, m = 0;
    for (const i of this.boxes) { const w = pose[8 * i + 3]; if (w < 0.1) a.array[n++] = i; else if (w < 0.75) b.array[m++] = i; }
    for (const [x, k, c] of [[a, 'whole', n], [b, 'torn', m]]) { this.#count(k, c); x.clearUpdateRanges(); if (c) { x.addUpdateRange(0, c); x.needsUpdate = true; } }
  }

  /** How much concrete lies under it all. */
  set pads(n) { this.#count('pads', n); }

  /** Draws nothing anymore. */
  clear() { this.boxes = []; for (const k in this.fine) this.#count(k, 0); }

  /** One of each, so that the graphics card translates everything before it is needed. */
  sample() { for (const k in this.fine) this.#count(k, 1); }

  /** The next step: what was new is old now. pose: eight numbers per thing. Gives back the memory that is not needed anymore. */
  turn(pose) {
    const u = this.uniforms, t = this.older, was = t.image.data;
    this.older = this.newer;
    this.newer = t;
    t.image.data = pose;
    t.needsUpdate = true;
    u.poseA.value = this.older;
    u.poseB.value = this.newer;
    this.#sort(pose);
    return was;
  }

  /** Both steps the same: nothing moves. */
  still(pose) { for (const t of [this.older, this.newer]) { t.image.data.set(pose); t.needsUpdate = true; } this.#sort(pose); }
}
