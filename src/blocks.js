// How tens of thousands of blocks are drawn in one go. Where each one is lies in two pictures full of numbers, one step of the physics apart, and
// the graphics card finds the place in between by itself. What a block looks like lies in a third one. Surfaces come from formulas in the
// building's own measure, so a course of bricks runs across blocks as if they were one wall, until it is torn apart.
import { BufferAttribute, BufferGeometry, CanvasTexture, Data3DTexture, DataTexture, DoubleSide, DynamicDrawUsage, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, Mesh, MeshStandardMaterial, NearestFilter, RedFormat, RepeatWrapping, RGBAFormat, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';
import { GAP_AT } from './gap.js';
import { Goods } from './goods.js';
import { FACE, LEAF, MADE, PIECES, SIGNS, SKIN, WALL } from './kit.js';
import { LIKE } from './portraits.js';
import { PHOTO } from './skins.js';
import { MANY, SIZES } from './smash.wgsl.js';

export const MOST = SIZES.things, PADS = 8, PAD0 = MOST - PADS, SITES = MANY ? 32 : 24; // the last places are for the concrete under buildings
/** The number of a site as a part of what a thing looks like: four bits below, the fifth one far above, where nothing else is. */
export const slot = (n) => (n & 15) + (n >> 4) * 2 ** 23;
const WIDE = 512;

/** A picture that holds numbers: four per pixel, `per` pixels per thing. */
function numbers(per) {
  const t = new DataTexture(new Float32Array(MOST * per * 4), WIDE, MOST * per / WIDE, RGBAFormat, FloatType);
  t.minFilter = t.magFilter = NearestFilter;
  t.needsUpdate = true;
  return t;
}

/** Chance numbers in a cube, four at every spot, for grain and stains: looking one up is much cheaper than working it out for every pixel. */
export function chances(n = 128) {
  const a = new Uint8Array(4 * n ** 3);
  let s = 0x2f6e2b1;
  for (let i = 0; i < a.length; i += 4) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; a[i] = s >>> 24; a[i + 1] = s >>> 16; a[i + 2] = s >>> 8; a[i + 3] = s; }
  const t = new Data3DTexture(a, n, n, n);
  t.minFilter = t.magFilter = LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

let signs = null;
/** What the signs say, one below the other, the first one at the bottom. */
function lettering() {
  if (signs) return signs;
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
  return signs = t;
}

/** A box whose sides are cut into this many pieces along x, y and z: a torn one needs some for its ragged edges, a round one to bend. Along what is long most of the cuts lie near its ends. */
function chunk(...n) {
  const long = n.findIndex((x, i) => n.every((y, j) => i === j || x > 2 * y)), at = [], index = [], known = new Map(), v = (p) => { const k = p.join(); if (!known.has(k)) { known.set(k, at.length / 3); at.push(...p.map((x, i) => { const y = 2 * x / n[i] - 1; return i === long ? Math.sign(y) * Math.abs(y) ** 0.45 : y; })); } return known.get(k); };
  for (let a = 0; a < 3; a++) for (const s of [0, n[a]]) for (let i = 0; i < n[(a + 1) % 3]; i++) for (let j = 0; j < n[(a + 2) % 3]; j++) {
    const p = (x, y) => { const c = [0, 0, 0]; c[a] = s; c[(a + 1) % 3] = x; c[(a + 2) % 3] = y; return v(c); }, q = [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)];
    if (!s) q.reverse();
    index.push(...((i + j) % 2 === (s ? 1 : 0) ? [q[0], q[1], q[2], q[0], q[2], q[3]] : [q[1], q[2], q[3], q[1], q[3], q[0]]));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(index);
  return g;
}

const PLACE = /* glsl */`
  uniform highp sampler2D poseA, poseB, look, kin; uniform highp sampler3D chances; uniform float between, clock; uniform vec4 sites[${SITES}]; uniform vec2 births[${SITES}]; uniform float veiled[${SITES}]; uniform vec3 eyeAt; ${GAP_AT}
  attribute float who;
  vec4 row(highp sampler2D m, int i) { return texelFetch(m, ivec2(i & ${WIDE - 1}, i >> ${Math.log2(WIDE)}), 0); }
  vec3 spin(vec4 q, vec3 v) { vec3 t = 2. * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
  float chance(float n) { return fract(sin(mod(n, 6283.) * 1.371) * 4375.85); }
  float mist(vec3 p) { vec3 i = floor(p), f = p - i; return textureLod(chances, (i + f * f * (3. - 2. * f) + .5) / 128., 0.).r - .5; }
  int slot(float code) { int c = int(code); return (c & 15) | ((c >> 23) & 1) << 4; } // which of the sites, see slot() below
  struct Placed { vec3 at, local, plain; vec4 q, size, rest, restQ, paint; float hurt, veil, bent, away; vec3 mid; vec4 kin; }; // veil: 1 as long as it stands behind Google's picture of the same building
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
  /** How far a broken face lies off the plane where two blocks met. It only depends on the spot (P) and the way across (D), so both blocks work out the same and still fit together. along: with the grain of wood. */
  float rip(vec3 P, vec3 D, int made, bool along) {
    vec3 o = D * 17.3;
    if (made == 2) return along ? mist(P * 37. + o) * .34 + mist(P * 83. + o.yzx) * .16 : mist(P * 6. + o) * .02;
    if (made == 0) { float c = floor(P.y / .0667 + .5); return abs(D.y) > .7 ? floor(mist(vec3(P.xz * 3.1, 3.) + o) * 5. + .5) * .0667 : (fract(sin(c * 91.7 + floor(o.x) * 3.1 + floor(o.z) * 7.7) * 437.5) - .5) * .19 + mist(P * 2.3 + o) * .16; }
    if (made == 7) return mist(P * 7. + o) * .12 + mist(P * 21. + o.yzx) * .05;
    if (made == 1 || made == 6) return mist(P * 2.6 + o) * .30 + mist(P * 8.3 + o.yzx) * .13 + mist(P * 21. + o.zxy) * .04;
    return 0.;
  }
  Placed place(vec3 corner) {
    int i = int(who); Placed b; vec4 a = row(poseA, 2 * i), c = row(poseB, 2 * i), qa = row(poseA, 2 * i + 1), qc = row(poseB, 2 * i + 1);
    b.size = row(look, 4 * i); b.rest = row(look, 4 * i + 1); b.restQ = row(look, 4 * i + 2); b.paint = row(look, 4 * i + 3);
    vec3 p = mix(a.xyz, c.xyz, between); b.q = normalize(mix(qa, dot(qa, qc) < 0. ? -qc : qc, between));
    int s = slot(b.paint.x); vec4 site = sites[s]; vec3 r = b.rest.xyz, home = site.xyz + vec3(r.x * cos(site.w) + r.z * sin(site.w), r.y, r.z * cos(site.w) - r.x * sin(site.w));
    b.hurt = b.size.w == 3. || b.size.w == 5. || b.size.w == 8. ? 0. : smoothstep(0., .3, max(a.w, c.w)) * smoothstep(.01, .16, distance(p, home));
    b.away = distance(p, home);
    b.bent = b.size.w == 8. ? smoothstep(0., .38, max(a.w, c.w)) : 0.; // sheet metal does not break, it crumples
    bool hidden = false; b.veil = 0.;
    if (veiled[s] != 0. && i < ${PAD0} && (int(b.rest.w) & 512) != 0) { // it stands close behind the picture, or a bit in front of it, as the two never fit to the centimeter
      vec3 way = normalize(eyeAt - home); int side = (int(b.rest.w) >> 10) & 31; float a = float(side) * .39269908;
      if (dot(side == 17 ? vec3(0., 1., 0.) : vec3(cos(a), 0., sin(a)), way) > 0.) { // on the side one looks at: nobody sees it before there is a hole on the way to it
        float hole = 0., still = 1. - smoothstep(.02, .2, distance(p, home)); const vec3 T[4] = vec3[4](vec3(1., 1., 1.), vec3(1., -1., -1.), vec3(-1., 1., -1.), vec3(-1., -1., 1.));
        #ifdef AFAR
        for (int k = 0; k < 2; k++) { vec3 at = home + spin(b.q, T[k] * b.size.xyz * .6); for (int t = -2; t < 4; t += 2) hole = max(hole, gapAt(at + way * float(t))); }
        #else
        for (int k = 0; k < 4; k++) { vec3 at = home + spin(b.q, T[k] * b.size.xyz * .6); for (int t = -2; t < 4; t++) hole = max(hole, gapAt(at + way * float(t))); }
        #endif
        b.veil = still * (1. - smoothstep(.15, .6, gapAt(home))); hidden = still > .5 && hole < .05;
      }
    }
    vec3 cut = vec3(0.), soft = vec3(0.); // soft: wool gives way, only its shape, or its surface would count as broken
    #ifndef AFAR
    if (b.hurt > 0.) { // where it was joined to something it is torn, what one could see before stays as it was
      int bare = int(b.rest.w), made = int(b.size.w + .5); vec3 plain = corner * b.size.xyz * .5, w = abs(corner), sheet = step(.06, b.size.xyz); // both sides of a thin sheet tear along the same line
      for (int k = 0; k < 3; k++) {
        if (w[k] < .2 || sheet[k] == 0. || ((bare >> (2 * k + (corner[k] > 0. ? 0 : 1))) & 1) == 1) continue;
        vec3 f = plain, e = vec3(0.); f *= sheet; f[k] = sign(corner[k]) * b.size[k] * .5; e[k] = 1.; vec3 D = spin(b.restQ, e); float sg = dot(D, vec3(1., .0137, .371)) < 0. ? -1. : 1.;
        bool along = b.size[k] >= max(b.size.x, max(b.size.y, b.size.z)) - .001; float most = b.size[k] * (along && made == 2 ? .30 : .34);
        cut[k] = clamp(rip(b.rest.xyz + spin(b.restQ, f), D * sg, made, along) * sg, -most, most) * smoothstep(.2, 1., w[k]) * b.hurt;
      }
    }
    if ((int(b.paint.y) & 31) == 26 && i < ${PAD0}) { vec3 at = b.rest.xyz + spin(b.restQ, corner * b.size.xyz * .5); soft = (vec3(mist(at * 23.), mist(at * 23. + 31.), mist(at * 23. + 67.)) * .045 - corner * .006) * step(.99, max(abs(corner.x), max(abs(corner.y), abs(corner.z)))); }
    #endif
    // a hair larger the farther away it is, so nothing shines through between two of them
    b.plain = corner * (b.size.xyz * .5 + (b.hurt > 0. || i >= ${PAD0} ? 0. : min(.02, .0004 * length((modelViewMatrix * vec4(p, 1.)).xyz)))) + cut; b.local = mold(b.plain, b.size.xyz * .5, int(b.paint.x)) + soft;
    #ifndef AFAR
    if (b.bent > 0. && ((int(b.paint.x) >> 5) & 3) == 2) { // a plate that was torn off curls up and gets dents
      vec2 e = corner.xy; vec3 f = b.rest.xyz + spin(b.restQ, vec3(corner.xy, 0.) * b.size.xyz * .5); // the dents go on from plate to plate, so what still hangs together looks like one sheet, and each has some of its own
      float own = min(b.size.x, b.size.y) * (.55 * mist(vec3(who * .731, 3.3, 7.7)) * (e.x * e.x - .4) + .5 * mist(vec3(who * .619, 21.4, 5.1)) * (e.y * e.y - .4) + .5 * mist(vec3(who * .877, 47.9, 31.6)) * e.x * e.y), fold = own + min(1., .5 * min(b.size.x, b.size.y)) * (1.3 * mist(f * .31) + .5 * mist(f * .8 + 5.) + .16 * mist(f * 2.3 + 7.));
      b.local += b.bent * vec3(-.2 * abs(own) * e.x, -.2 * abs(own) * e.y, fold);
    }
    #endif
    float t = (clock - births[s].x - births[s].y * r.y - .1 * chance(who)) / .17; // while it is put up they come down into their places
    if (t < 1. && i < ${PAD0}) { if (t <= 0.) b.local = vec3(0.); else p.y += 2.2 * (1. - t) * (1. - t); }
    if (hidden || max(a.w, c.w) > .75 || (b.veil > .5 && (int(b.paint.x) & 16) != 0)) b.local = vec3(0.); // gone, or it would stick out of the picture
    b.at = p + spin(b.q, b.local); b.mid = p; b.kin = i < ${PAD0} ? row(kin, i) : vec4(0.); return b;
  }
  vec4 both(vec4 a, vec4 b) { return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
  /** Steel that goes on in another piece bends over to it at its end, so what buckles stays in one piece, see kin.js. v: a spot as its piece sees it. */
  void bow(inout Placed b, vec3 v) {
    b.at = b.mid + spin(b.q, v); if (b.kin.w == 0.) return;
    int a = int(b.kin.z); float h = b.size[a] * .5, s = v[a], next = s > 0. ? b.kin.x : b.kin.y, w = next > 0. ? .5 * smoothstep(h - b.kin.w, h, abs(s)) : 0.; if (w <= 0.) return;
    int j = int(next) - 1; vec4 A = row(poseA, 2 * j), C = row(poseB, 2 * j), qa = row(poseA, 2 * j + 1), qc = row(poseB, 2 * j + 1), q1 = row(look, 4 * j + 2); if (max(A.w, C.w) > .75) return;
    vec3 p1 = mix(A.xyz, C.xyz, between), r1 = b.rest.xyz - row(look, 4 * j + 1).xyz, e = vec3(0.); e[a] = sign(s) * h;
    vec4 t1 = both(normalize(mix(qa, dot(qa, qc) < 0. ? -qc : qc, between)), vec4(-q1.xyz, q1.w)), q = both(t1, b.restQ); // how the other one has turned since they were joined, and how this one would lie if it had done the same
    w *= 1. - smoothstep(.8, 1.5, distance(b.mid + spin(b.q, e), p1 + spin(t1, r1 + spin(b.restQ, e))) / (max(b.size[(a + 1) % 3], b.size[(a + 2) % 3]) + .03)); // torn off
    b.at = mix(b.at, p1 + spin(t1, r1 + spin(b.restQ, v)), w); b.q = normalize(mix(b.q, dot(q, b.q) < 0. ? -q : q, w));
  }
  Placed bowed(vec3 corner) { Placed b = place(corner); bow(b, b.local); return b; }
  /** It counts as standing a bit farther away then, so the picture stays in front, although the two never fit to the centimeter. */
  void behind(inout vec4 clip, vec3 seen, float veil) { if (veil > 0.) { float z = seen.z * (1. + 1.8 * veil / length(seen)); clip.z = (projectionMatrix[2].z * z + projectionMatrix[3].z) / -z * clip.w; } }`;

const PAINT = /* glsl */`
  uniform sampler2D signs; uniform highp sampler3D chances; uniform float more9; /* what three.js takes off for the gloss of a surface */ uniform vec3 photoSun, photoSunLight, photoSkyLight[9];
  varying vec3 inBlock, inPlain, axisX, axisY, axisZ; flat varying vec4 vSize, vRest, vRestQ, vPaint, vWall; flat varying float vHurt, vWho, vBent, vPower; uniform float atHome; vec3 ownGlow = vec3(0.); // light of its own
  vec3 spinF(vec4 q, vec3 v) { vec3 t = 2. * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
  float dice2(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float grain(vec3 p) { vec3 i = floor(p), f = p - i; return textureLod(chances, (i + f * f * (3. - 2. * f) + .5) / 128., 0.).r; }
  vec3 hex(float c) { vec3 v = mod(floor(vec3(c / 65536., c / 256., c)), 256.) / 255.; return v * v * (.3 + .7 * v); }
  /** How far it is to the next crack: they run between cells of chance. */
  float crack(vec2 p) {
    vec2 i = floor(p), f = p - i, near = vec2(0.); float d = 9., e = 9.;
    for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y), r = g + vec2(dice2(i + g), dice2(i + g + 71.)) - f; float l = dot(r, r); if (l < d) { d = l; near = r; } }
    for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y), r = g + vec2(dice2(i + g), dice2(i + g + 71.)) - f; if (dot(r - near, r - near) > 1e-4) e = min(e, dot(.5 * (r + near), normalize(r - near))); }
    return e;
  }
  ${PHOTO}
  ${LIKE}
  /** The color of the light in a room, and how bright it is: one: of this one, all: of the whole house. */
  vec3 lamplight(float one, float all) { float t = mix(one, all, .5); return mix(vec3(1., .57, .24), mix(vec3(1., .74, .43), vec3(.92, .96, 1.), smoothstep(.72, .95, t)), smoothstep(.15, .7, t)) * (.35 + .65 * fract(one * 17.3)); }
  /** The windows of a tall house, one storey of it: x and y from the lower left corner of the piece, eye: the way to the eye as the piece sees it. Behind the glass there are rooms, as deep as they look. style: 0 between fins, 1 in rows, 2 one by one, 3 all glass. gloom: where the picture of the building has a window, see portraits.js, below 0 without one. */
  Skin windows(Skin s, inout vec3 lean, bool out0, int style, float x, float y, vec3 eye, float px, vec3 P, float hurt, float gloom) {
    float bay = style == 2 ? 2.8 : 1.5, n = max(1., floor(vSize.x / bay + .5)), w = vSize.x / n, i = min(floor(x / w), n - 1.), u = x - i * w, high = vSize.y;
    float jamb = style == 0 ? .25 * w : style == 2 ? .27 * w : .03, foot = style == 0 ? -9. : style == 3 ? .85 : .95, head = style == 0 ? -9. : style == 3 ? .35 : max(.5, high - foot - 1.75), rail = style == 0 ? min(y - .55, high - .3 - y) : 9.; // between fins the glass runs on from floor to floor, with a dark band where the floor is
    float d = min(min(u - jamb, w - jamb - u), min(y - foot, high - head - y)), hole = smoothstep(-px, px, d), pane = smoothstep(-px, px, min(d, rail) - .05), deep = style == 3 || style == 1 ? .06 : .3;
    #ifdef HOLES
    float left = grain(P * vec3(3.1) + 40.) * grain(P * 9.), whole2 = 1. - smoothstep(.1, .5, hurt);
    if (gloom < 0. || style == 3 ? min(d, rail) > .05 + .5 * left + .4 * whole2 : gloom > .3 + .6 * left + .6 * whole2) discard; // the panes are gone, but for some shards in the frame
    #endif
    if (style == 0 || style == 2) s.color *= 1. - .3 * smoothstep(.09, 0., -d) * (1. - hole); // the edge of the wall around it
    if (hole <= 0.) return s;
    vec2 id = vec2(floor(vRest.x * 1.7) + i * 3.1 + floor(vRest.z * 1.3), floor(vRest.y)); float room = 2., rw = room * w, a = i - 2. * floor(i / 2.), k0 = dice2(id - vec2(a * 3.1, 0.)), k1 = dice2(id + 7.);
    vec3 in0 = vec3(.03, .04, .045);
    if (out0) {
      vec3 go = -eye; float gz = max(abs(go.z), .05), rx = a * w + u, tx = go.x > 0. ? (rw - rx) / max(go.x, 1e-4) : rx / max(-go.x, 1e-4), ty = go.y > 0. ? (high - .35 - y) / max(go.y, 1e-4) : y / max(-go.y, 1e-4), tz = (3.2 + 3. * k0) / gz, t = min(tx, min(ty, tz)); vec3 q = vec3(rx, y, 0.) + go * t; float far = abs(q.z);
      vec3 wall = mix(vec3(.42, .40, .36), vec3(.30, .33, .36), k0); in0 = t == ty ? (go.y > 0. ? vec3(.50) * (1. + 2.2 * step(.7, fract(q.x / 1.5)) * step(.4, fract(abs(q.z) / 2.)) * step(.45, k0)) : vec3(.13, .125, .12)) : t == tx ? wall * .8 : wall * (.75 + .4 * step(.62, fract(q.x / rw + k0)) * step(q.y, 2.1));
      in0 *= .34 * exp(-.32 * far) + .035;
      if (k1 > .62) { float low = high - head - (high - head - foot) * (.25 + .75 * dice2(id + 13.)); if (y > low && style != 0) in0 = vec3(.36, .35, .32) * (.86 + .14 * smoothstep(.3, .5, abs(fract(y / .05) - .5) + px * 6.)); } // blinds
    }
    if (out0 && atHome > 0. && vPower > 0. && dice2(id + 29.) < atHome) ownGlow = pane * lamplight(dice2(id + 43.), dice2(floor(vRest.xz / 9.) + 3.)) * in0 * 6.5 * vPower; // somebody is at home
    s.color = mix(mix(s.color, vec3(.045, .048, .052) * (rail < 0. ? .8 : 1.), hole), in0 * .8, pane); s.rough = mix(mix(s.rough, .5, hole), .05, pane); s.metal = mix(s.metal, 0., hole); s.lit = mix(s.lit, 1., hole); s.shut = mix(s.shut, mix(.55, 1., smoothstep(0., deep, d)), hole);
    lean = normalize(mix(lean, vec3((k1 - .5) * .012, (k0 - .5) * .012, 1.), hole));
    return s;
  }`;

/** Steel bars that stick out of broken concrete: twelve for every block, two on each of its sides. Those on sides that never were joined stay hidden. */
function bars(rings = 4, round = 4) {
  const at = [], index = [];
  for (let r = 0; r < 12; r++) for (let i = 0; i < rings; i++) for (let k = 0; k < round; k++) {
    const o = at.length / 3, n = o - k + (k + 1) % round;
    at.push(i / (rings - 1), k / round, r);
    if (i < rings - 1) index.push(o, n, o + round, n, n + round, o + round);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(index);
  return g;
}

/** How finely a broken piece is cut from close by, from the middle and from far away, and from how many meters on. Boards tear at their ends, sheets along their edges. */
const SHAPES = [
  { name: 'chunk', cuts: [[12, 12, 12], [5, 5, 5], [2, 2, 2]], far: [16, 75], fits: () => true },
  ...[0, 1, 2].map((a) => ({ name: `stick${a}`, cuts: [[16, 4], [8, 2], [3, 1]].map(([l, w]) => [0, 1, 2].map((i) => (i === a ? l : w))), far: [7, 24], fits: (s) => s.every((x, i) => i === a || s[a] > 4.5 * x) })),
  ...[0, 1, 2].map((a) => ({ name: `sheet${a}`, cuts: [12, 5, 2].map((n) => [0, 1, 2].map((i) => (i === a ? 1 : n))), far: [9, 32], fits: (s) => s[a] < 0.06 && s.every((x, i) => i === a || x > 2.5 * s[a]) })),
  { name: 'front', cuts: [[12, 9, 2], [6, 5, 1], [2, 2, 1]], far: [16, 80], fits: (s, skin) => skin === SKIN.front }, // with holes where the windows were
];
const MOSTNEAR = 600; // so many of each at most get the finest cuts
const PLAIN = 6, SPECK = 1.1; // where a meter is not even so many dots wide a torn one is a plain box as well, and what is smaller than that many dots is not drawn at all. With a hundred ruins around it is the corners that take the time

/** The pictures with the numbers, and everything that draws from them. */
export class Blocks {
  eye = [0, 0, 0]; // where one looks from, in the frame of the smashing
  dot = 5e-4; // how many meters one dot of the picture covers a meter away

  constructor(light, skins, chances, gap) { // gap: the uniforms of gap.js
    this.older = numbers(2);
    this.newer = numbers(2);
    this.look = numbers(4);
    this.kin = numbers(1);
    this.signs = lettering();
    this.chances = chances;
    const u = this.uniforms = { poseA: { value: this.older }, poseB: { value: this.newer }, look: { value: this.look }, kin: { value: this.kin }, chances: { value: this.chances }, between: { value: 1 }, clock: { value: 0 }, sites: { value: Array.from({ length: SITES }, () => new Vector4()) }, paints: { value: new Array(SITES).fill(-1) }, hues: { value: null }, portraits: { value: null }, portraitSun: { value: null }, frames: { value: null }, more9: { value: 1.075 }, ...Object.fromEntries(['photoSun', 'photoSunLight', 'photoSkyLight'].map((k) => [k, light.uniforms[k]])), veiled: { value: new Array(SITES).fill(0) }, homes: { value: new Array(SITES).fill(1) }, atHome: { value: 0 }, ...gap, eyeAt: { value: new Vector3() }, births: { value: Array.from({ length: SITES }, () => new Vector2(-99, 0)) } };
    this.painted = { ...u, ...skins.uniforms, signs: { value: this.signs } };
    // boxes that are whole, torn ones from close by, from the middle and from far away, round ones, glass, the concrete under it all, and the steel in what broke
    const who = (n, from = null) => { const a = new InstancedBufferAttribute(from ?? new Float32Array(n), 1); a.setUsage(DynamicDrawUsage); return a; }, some = (shape, list) => { const g = new InstancedBufferGeometry().copy(shape); g.setAttribute('who', list); g.instanceCount = 0; return g; };
    const box = chunk(1, 1, 1), lists = { whole: who(PAD0), plain: who(PAD0), round: who(PAD0), panes: who(PAD0), pads: who(PADS, Float32Array.from({ length: PADS }, (_, i) => PAD0 + i)), bars: who(4096) }, fine = this.fine = {}, rough = this.rough = {}; // fine: to look at, rough: for their shadows
    for (const [k, shape, shadow] of [['whole', box, box], ['plain', box, box], ['round', chunk(6, 3, 6), chunk(2, 1, 2)], ['panes', box], ['pads', box, box], ['bars', bars()]]) { fine[k] = some(shape, lists[k]); if (shadow) rough[k] = some(shadow, lists[k]); }
    for (const { name, cuts } of SHAPES) cuts.forEach((n, l) => { const list = who(l ? PAD0 : MOSTNEAR); fine[name + l] = some(chunk(...n), list); rough[name + l] = some(!l && name === 'chunk' ? chunk(3, 3, 3) : box, list); });
    this.goods = new Goods(light, u, PLACE);
    this.torn = Object.keys(fine).filter((k) => /\d$/.test(k));
    this.shape = new Uint8Array(MOST);
    this.sets = new Map(); // what was added together, by the number of its first piece: { first, n, boxes, parts: the boxes of what there is a real model of, which are only drawn when that is far away, see goods.js, still, see add(), plain, every: what is drawn of it from afar, and for its shadow, d, dot: for how far away that is }
    this.lead = new Int32Array(MOST); // the first box of each model
    const lit = this.#lit(light), clear = this.#lit(light, true), open = this.#lit(light, false, true), afar = this.#lit(light, false, false, true), steel = this.#steel(light), only = (fragmentShader, more, last = 'if (it.veil > .5) gl_Position = vec4(2., 2., 2., 1.);') => new ShaderMaterial({ vertexShader: `${PLACE}\nvarying float y;\nvoid main() { Placed it = bowed(position); vec4 p = vec4(it.at, 1.), e = modelViewMatrix * p; y = (modelMatrix * p).y; gl_Position = projectionMatrix * e; ${last} }`, fragmentShader, side: DoubleSide, ...more, uniforms: { ...u, ...more.uniforms } });
    const shade = only('void main() { gl_FragColor = vec4(1.); }', { polygonOffset: true, polygonOffsetFactor: 1.2, polygonOffsetUnits: 2, colorWrite: false }), high = only('uniform vec4 blockPlan; varying float y; void main() { gl_FragColor = vec4(max(0., y - blockPlan.w), 0., 0., 1.); }', { uniforms: { blockPlan: light.uniforms.blockPlan } });
    const front = only('void main() { gl_FragColor = vec4(1.); }', { colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }, 'behind(gl_Position, e.xyz, it.veil); if (it.bent > 0. || it.kin.w > 0.) gl_Position = vec4(2., 2., 2., 1.);'); // crumpled sheet metal and bent steel come out a hair different in every shader: there each of them has to see for itself what is in front
    const mesh = (g, m, order) => { const x = new Mesh(g, m); x.frustumCulled = x.visible = false; x.renderOrder = order; (g.drawn ??= []).push(x); return x; };
    // what only says how far away everything is comes first, so that nothing hidden has to be painted. Far away that takes longer than it saves
    this.meshes = [...['whole', ...this.torn, 'plain', 'round'].flatMap((k) => (k.startsWith('front') ? [mesh(fine[k], open, -2)] : k === 'plain' ? [mesh(fine[k], afar, -2)] : [mesh(fine[k], front, -3), mesh(fine[k], lit, -2)])), mesh(fine.pads, lit, -1), mesh(fine.bars, steel, -1), mesh(fine.panes, clear, 4)];
    this.shades = Object.values(rough).map((g) => { const x = mesh(g, shade, 0); x.userData = { shade, high }; return x; }); // the same once more, for their shadows and for how high they stand
  }

  /** The bars: bent steel with rust on it. */
  #steel(light) {
    const m = new MeshStandardMaterial({ roughness: 0.75, metalness: 0.35, side: DoubleSide });
    light.dress(m);
    const dressed = m.onBeforeCompile;
    m.onBeforeCompile = (s) => {
      dressed(s);
      Object.assign(s.uniforms, this.uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${PLACE}\nvarying float rusty;`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
        .replace('#include <begin_vertex>', `Placed it = place(vec3(0.)); int r0 = int(position.z), k0 = (r0 / 2) % 3, bare0 = int(it.rest.w); float sg0 = (r0 & 1) == 0 ? 1. : -1., seed0 = who * 7.13 + position.z * 3.7, long0 = (.10 + .42 * chance(seed0) * chance(seed0 + 5.)) * it.hurt;
          bool out0 = it.hurt > .2 && chance(seed0 + 1.) < .72 && ((bare0 >> (2 * k0 + (sg0 > 0. ? 0 : 1))) & 1) == 0; vec3 transformed = it.at;
          if (out0) {
            vec3 e0 = vec3(0.), l0; e0[k0] = sg0; int a0 = (k0 + 1) % 3, b0 = (k0 + 2) % 3; float t0 = position.x, w0 = 6.2831853 * position.y, bend0 = t0 * t0 * long0;
            l0 = e0 * (it.size[k0] * .5 - .16 + t0 * (.16 + long0)); l0[a0] += (chance(seed0 + 2.) - .5) * .78 * it.size[a0] + (chance(seed0 + 6.) - .5) * 1.3 * bend0; l0[b0] += (chance(seed0 + 3.) - .5) * .78 * it.size[b0] + (chance(seed0 + 7.) - .5) * 1.3 * bend0;
            vec3 n0 = vec3(0.); n0[a0] = cos(w0); n0[b0] = sin(w0); objectNormal = spin(it.q, n0); transformed = it.at + spin(it.q, l0 + n0 * .0105); transformedNormal = normalMatrix * objectNormal;
            #ifndef FLAT_SHADED
            vNormal = normalize(transformedNormal);
            #endif
          }
          rusty = position.x + seed0;`).replace('#include <project_vertex>', '#include <project_vertex>\nbehind(gl_Position, mvPosition.xyz, it.veil);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float rusty;').replace('#include <color_fragment>', 'diffuseColor.rgb = mix(vec3(.17, .066, .028), vec3(.10, .085, .075), .5 + .5 * sin(rusty * 37.));');
    };
    m.customProgramCacheKey = () => 'bars';
    return m;
  }

  #lit(light, glass = false, holes = false, afar = false) { // afar: for plain boxes that are so small that nobody sees their ragged edges
    const m = new MeshStandardMaterial({ roughness: 1, metalness: glass ? 0 : 1, transparent: glass, depthWrite: !glass, premultipliedAlpha: glass });
    if (holes) { m.defines.HOLES = 1; m.side = DoubleSide; }
    if (afar) m.defines.AFAR = 1;
    light.dress(m);
    const dressed = m.onBeforeCompile;
    m.onBeforeCompile = (s) => {
      dressed(s);
      Object.assign(s.uniforms, this.painted);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${PLACE}\nvarying vec3 inBlock, inPlain, axisX, axisY, axisZ; flat varying vec4 vSize, vRest, vRestQ, vPaint, vWall; flat varying float vHurt, vWho, vBent, vPower, vLike; uniform float paints[${SITES}], homes[${SITES}]; uniform sampler2D hues;`)
        .replace('#include <beginnormal_vertex>', 'Placed it = bowed(position); vec3 objectNormal = vec3(0., 1., 0.);').replace('#include <begin_vertex>', `vec3 transformed = it.at; inBlock = it.local; inPlain = it.plain; vSize = it.size; vRest = it.rest; vRestQ = it.restQ; vPaint = it.paint; vHurt = it.hurt; vBent = it.bent; vWho = who; vPower = homes[slot(it.paint.x)] * (1. - smoothstep(.1, .4, it.away)); vWall = vec4(0.); float hue0 = paints[slot(it.paint.x)]; vLike = hue0 + .99 * min(it.away * 2., 1.); // and how far it is from its place
          if ((int(it.rest.w) & ${WALL}) != 0) { if (hue0 >= 0.) vWall = texelFetch(hues, ivec2(int(hue0), 0), 0); } // the color it has in Google's picture, see hues.js
          mat3 seen = mat3(viewMatrix) * mat3(modelMatrix); axisX = seen * spin(it.q, vec3(1., 0., 0.)); axisY = seen * spin(it.q, vec3(0., 1., 0.)); axisZ = seen * spin(it.q, vec3(0., 0., 1.));`).replace('#include <project_vertex>', '#include <project_vertex>\nbehind(gl_Position, mvPosition.xyz, it.veil);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PAINT}`)
        .replace('#include <color_fragment>', `
          vec3 half0 = vSize.xyz * .5, face = normalize(cross(dFdx(inPlain), dFdy(inPlain)) + 1e-12), way = normalize(cross(dFdx(inBlock), dFdy(inBlock)) + 1e-12); float px = length(fwidth(inBlock)), tone = fract(vWho * .6180339);
          if (dot(face, inPlain) < 0.) { face = -face; way = -way; }
          vec3 look0 = normalize(vViewPosition), look1 = vec3(dot(look0, axisX), dot(look0, axisY), dot(look0, axisZ)); if (dot(way, look1) < 0.) way = -way; // one only ever sees outsides
          vec3 most = step(vec3(.995), abs(face)); bool flatSide = most.x + most.y + most.z > .5; if (flatSide) face = most * sign(face);
          int code = int(vPaint.x), what = (code >> 5) & 3; float codeA = float((code >> 7) & 255), codeB = float((code >> 15) & 255);
          bool drum = what == 1 && flatSide && abs(face.y) < .5, ring = what == 2; vec2 around = vec2(0.); // along a round one, and up on it
          if (what == 0 && flatSide) way = face;
          if (drum) { way = normalize(vec3(normalize(inBlock.xz + 1e-9), half0.x * (codeA - 128.) / 126. / half0.y).xzy); most = vec3(1., 0., 1.); }
          else if (ring) {
            float f = inPlain.x / half0.x * 3.14159265 / codeA, l = (codeB - 128.) / 127. * 1.57079633, c = cos(l), s = sin(l), R0 = half0.x / tan(3.14159265 / codeA); vec3 out0 = spinF(vRestQ, vec3(0., -s, c));
            if (flatSide && abs(face.z) > .5 && vBent <= 0.) way = sign(face.z) * vec3(sin(f) * c, s * c * (1. - cos(f)), s * s + cos(f) * c * c);
            around = vec2((atan(out0.x, out0.z) + f) * R0, c > .3 ? (vRest.y + spinF(vRestQ, inBlock).y) / c : inPlain.y * s - R0);
          }
          int made0 = int(vSize.w + .5), side = drum ? 4 : most.x > .5 ? (face.x > 0. ? 0 : 1) : most.y > .5 ? (face.y > 0. ? 2 : 3) : (face.z > 0. ? 4 : 5), bits = int(vRest.w), outer = (bits >> 6) & 7;
          vec3 P = vRest.xyz + spinF(vRestQ, inBlock), N = spinF(vRestQ, way), dPx = dFdx(P), dPy = dFdy(P), rim = max(half0 - abs(inPlain), 0.) + most * 9.;
          bool whole = flatSide && ((bits >> side) & 1) == 1, first = outer == 6 || side == outer; int both = int(vPaint.y), skin0 = both & 31, skin = whole ? (first ? skin0 : (both >> 5) & 31) : 0; vec3 tint = whole && first ? vWall.a > .5 ? vWall.rgb : hex(vPaint.z) : hex(vPaint.w);
          // the eye and the sun as the surface sees them
          vec3 eye0 = spinF(vRestQ, look1), sun0 = vec3(0.);
          #if NUM_DIR_LIGHTS > 0
          sun0 = directionalLights[0].direction; sun0 = spinF(vRestQ, vec3(dot(sun0, axisX), dot(sun0, axisY), dot(sun0, axisZ)));
          #endif
          vec3 M = N; if (!flatSide && what == 0) { vec3 a = abs(N); M = a.x > a.y && a.x > a.z ? vec3(sign(N.x), 0., 0.) : a.y > a.z ? vec3(0., sign(N.y), 0.) : vec3(0., 0., sign(N.z)); } // a broken face: seen from the closest side
          vec3 U = abs(M.y) > .99 ? vec3(1., 0., 0.) : normalize(cross(vec3(0., 1., 0.), M)), V = cross(M, U);
          vec2 uv = drum ? vec2(atan(inBlock.x, inBlock.z) * half0.x, P.y) : ring && abs(face.z) > .5 ? around : vec2(dot(P, U), dot(P, V)), dx = vec2(dot(dPx, U), dot(dPx, V)), dy = vec2(dot(dPy, U), dot(dPy, V));
          vec3 eyeT = vec3(dot(eye0, U), dot(eye0, V), max(dot(eye0, N), .001)), sunT = vec3(dot(sun0, U), dot(sun0, V), dot(sun0, N));
          float big = grain(P * .7), wide0 = grain(P * vec3(.21, .13, .21) + 9.), mid = mix(grain(P * 9.), .5, smoothstep(.04, .11, px)), old = grain(vec3(P.x * 3.1, P.y * .33, P.z * 3.1));
          int k = P_FORMED; float much = 0., deep = 1., glossy = 1.; vec3 light0 = vec3(1.); Skin worn;
          // the outside of a building is what Google's picture has there, wherever this piece has gone since. Burnt ones are black
          bool inner9 = whole && skin0 == 27 && side == (outer ^ 1); float gloom = 0., fine9 = 1.; vec2 shine9 = vec2(0.); vec4 like = vec4(0.);
          for (int k9 = 0; k9 < 2; k9++) { if (k9 > 0 || vLike < 0. || !whole || vPaint.z == 1380879. || !(inner9 || (bits & ${FACE}) != 0 || first && ((bits & ${WALL}) != 0 || N.y > .5 && (skin == 4 || skin == 7 || skin == 9 || skin == 11 || skin == 22)))) break; like = portrait(P + min(float(k9), 0.), inner9 ? -N : N, dPx, dPy, gloom, shine9); }
          bool blind9 = like.a < 0.; like.a = max(like.a, 0.); float shard = like.a > .5 ? gloom : -1.; if (inner9) like = vec4(0.); // blind: a wall nobody ever saw has no windows
          if (like.a > 0.) { // where it belongs it has the light it has in the picture, as long as the sun stands where it stood. Somewhere else it has ours, and what the sun in the picture made of it stays behind
            const vec3 L9 = vec3(.2126, .7152, .0722); float home9 = 1. - smoothstep(.05, .6, fract(vLike)); if (made0 == 5) like.a *= vHurt > 0. ? 0. : home9; /* a pane that nobody touched is what the picture shows, and real glass once it goes */ float s9 = dot(fromSky(photoSkyLight, N), L9), u9 = dot(photoSunLight, L9);
            like.rgb *= mix((s9 + u9 * shine9.x) / (s9 + u9 * shine9.y), 1., home9); ownHad = shine9.x; ownStays = like.a * home9 * smoothstep(.9994, .99996, dot(photoSun, airSun));
          }
          if (like.a > 0.) tint = mix(tint, max(like.rgb, vec3(.02)), like.a);
          if (whole && skin > 0) {
            if (skin == 1) { k = P_BRICK; much = tint.r > 0. ? .93 : 0.; }
            else if (skin == 2) { k = P_SIDING; much = 1.; glossy = .8; }
            else if (skin == 3) { k = P_ROCK; much = .97; deep = .35; glossy = 1.5; }
            else if (skin == 4) { k = P_SHINGLES; much = .96; glossy = 1.25; }
            else if (skin == 5) { k = P_PLANKS; much = .9; uv += vec2(3.1 * floor(vRest.y * .7), 0.); }
            else if (skin == 6) { k = P_CONCRETE; much = .95; glossy = 1.15; }
            else if (skin == 7) { if (made0 == 3 || made0 == 8 || made0 == 4) { k = P_METAL; much = 1.; glossy = 1.2; } else { k = P_PLASTER; much = 1.; } }
            else if (skin == 8) { k = P_SANDSTONE; much = .95; }
            else if (skin == 9 || skin == 28) { k = P_BROKEN; much = .95; glossy = 1.25; }
            else if (skin == 10) { k = made0 == 0 ? P_BRICK : P_METAL; much = 1.; tint = mod(floor(P.y / 7.), 2.) < .5 ? (tint.r > 0. ? tint : vec3(.52, .07, .017)) : vec3(.52, .51, .485); glossy = made0 == 0 ? .6 : 1.2; }
            else if (skin == 11) { k = P_RIBS; much = tint.r > 0. ? .9 : 0.; }
            else if (skin == 12) { k = P_TILES; much = 0.; }
            else if (skin == 13 || skin == 14) { k = P_METAL; much = 1.; glossy = 1.3; if (skin == 13) tint = hex(vPaint.w); }
            else if (skin == 15) { k = P_OLDBRICK; much = tint.r > 0. ? .85 : 0.; } else if (skin == 16) { k = P_PALEBRICK; much = vWall.a > .5 ? .9 : tint.r > 0. ? .5 : 0.; }
            else if (skin == 17) { k = P_LUMBER; much = tint.r > 0. ? .9 : 0.; } else if (skin == 18) k = P_OSB; else if (skin == 19) { k = P_CARPET; much = 1.; } else if (skin == 20) { k = P_CEILING; much = 1.; }
            else if (skin == 21) { k = P_FLOOR; } else if (skin == 22) { k = P_BITUMEN; much = tint.r > 0. ? .9 : 0.; } else if (skin == 23) k = P_RUST; else if (skin == 24) { k = P_FORMED; much = tint.r > 0. ? .9 : 0.; } else if (skin == 25) { k = P_STONES; much = tint.r > 0. ? .8 : 0.; }
            else if (skin == 27) { k = made0 == 0 ? P_BRICK : made0 == 1 || made0 == 6 ? P_CONCRETE : P_METAL; much = tint.r > 0. ? .95 : 0.; }
            else if (skin == 26) { k = P_WOOL; much = 1.; glossy = 1.3; } // wool between the studs
          } else if (made0 == 0) { k = P_BRICK; if (tint.r > 0.) { much = .8; tint = mix(tint, vec3(.30, .16, .11), .4); } } // inside: how it looks where it broke
          else if (made0 == 1) { if (!whole) { k = P_BROKEN; much = .9; tint = vec3(.30, .285, .262); deep = 2.; } else { much = .6; tint = vec3(.27, .262, .245); } }
          else if (made0 == 2) { k = P_LUMBER; much = 1.; tint = mix(vec3(.46, .30, .155), vec3(.33, .20, .10), .5 * tone + .5 * big); if (vSize.y > max(vSize.x, vSize.z)) { uv = uv.yx; dx = dx.yx; dy = dy.yx; } uv += vec2(tone * 5., floor(tone * 41.) * .13); }
          else if (made0 == 3 || made0 == 8) { k = P_METAL; much = 1.; if (tint.r + tint.g + tint.b <= 0.) tint = vec3(.33, .35, .37); glossy = 1.4; }
          else if (made0 == 6) { k = P_ROCK; much = .85; tint = tint.r > 0. ? tint * 1.1 : vec3(.30, .285, .25); deep = 1.5; glossy = 1.6; }
          else if (made0 == 7) { k = P_PLASTER; much = 1.; tint = vec3(.60, .585, .55) * (.86 + .2 * mid); deep = 3.; }
          else { k = P_PLASTER; much = 1.; if (tint.r + tint.g + tint.b <= 0.) tint = vec3(.4); }
          if (made0 == 5) { worn = Skin(vec3(.010, .016, .019), .045, 0., 1., 1., vec3(0., 0., 1.)); if (vPaint.w > 16777214.) { worn.color = hex(vPaint.z) * .8; if (atHome > 0.) ownGlow = hex(vPaint.z) * vec3(1., .95, .86) * 2.6 * vPower; } // a lamp that shines all night, whoever is at home
            vec2 room0 = floor(vRest.xz / 3.4 + .5) * 1.7 + floor(vRest.y / 2.8) * 5.3; if (atHome > 0. && vPower > 0. && vPaint.z <= 0. && dice2(room0 + 61.) < atHome) ownGlow = lamplight(dice2(room0 + 11.), dice2(room0 * 0. + vPaint.x)) * .95 * vPower; }
          else { worn = photo(k, uv, dx, dy, eyeT, sunT, deep); if (much > 0.) worn.color = dye(worn.color, k, tint, much); if (like.a > 0.) fine9 = mix(1., clamp(dot(worn.color, vec3(.3, .59, .11)) / max(dot(tint, vec3(.3, .59, .11)), .01), .5, 1.7), skin == 4 ? .85 * smoothstep(.2, .04, px) : smoothstep(.035, .008, px)); // what is finer than a dot of the picture is that of the material
            worn.rough = clamp(worn.rough * glossy, .12, 1.); if (k == P_METAL && much >= 1.) { float far0 = .92 * smoothstep(.005, .025, px); worn.color = mix(worn.color, tint, far0); worn.rough = mix(worn.rough, .5, far0); worn.shut = mix(worn.shut, 1., far0); worn.lit = mix(worn.lit, 1., far0); worn.lean = mix(worn.lean, vec3(0., 0., 1.), far0); } worn.color *= k == P_BRICK ? vec3(.66, .72, .76) : vec3(.80); } // from far away the same sheet over and over is a grid
          if (whole && made0 != 5) { // years of weather: large soft stains, streaks that run down
            worn.color *= (.84 + .30 * wide0) * (1. - .16 * smoothstep(.55, .85, old) * step(abs(N.y), .5));
            float j = min(rim.x, min(rim.y, rim.z));
            if (skin == 6) { worn.color *= 1. - .6 * (1. - smoothstep(.004, .010 + px, j)); worn.shut *= .6 + .4 * smoothstep(0., .03, j); }
            else if (skin == 11) worn.color = mix(worn.color, worn.color * vec3(.62, .36, .24), .7 * smoothstep(.60, .82, grain(P * vec3(1.7, .6, 1.7))));
            else if (skin == 13) { // a sign: white letters on a color
              vec2 w = side < 2 ? vec2(way.x > 0. ? -inBlock.z / vSize.z : inBlock.z / vSize.z, inBlock.y / vSize.y) : vec2(way.z > 0. ? inBlock.x / vSize.x : -inBlock.x / vSize.x, inBlock.y / vSize.y); vec4 s = texture2D(signs, vec2(w.x + .5, (w.y + .5 + vPaint.z) / ${SIGNS.length}.));
              worn.color = mix(worn.color, vec3(.82), s.r); worn.rough = .45;
            } else if (skin == 28 && side == outer && (both >> 10) > 0) { // a road: the line in the middle of this piece. 1 and 2 are white, 3 is yellow, 4 are two yellow ones
              int line = both >> 10; float z0 = abs(inPlain.z), d0 = line == 4 ? abs(z0 - .11) - .052 : z0 - .062, ink = (1. - smoothstep(-px, px, d0)) * (.55 + .45 * smoothstep(.25, .6, grain(P * 5.))) * (.75 + .25 * mid);
              worn.color = mix(worn.color, line > 2 ? vec3(.50, .31, .045) : vec3(.56, .56, .53), ink * .92); worn.rough = mix(worn.rough, .6, ink); worn.shut = mix(worn.shut, 1., ink * .7);
            } else if (skin == 14) { // a tank: welded plates, rust that runs down from the seams, and a name on two sides of it
              float seam = min(rim.x, rim.y), rusty = grain(vec3(P.x * 5., P.y * .45, P.z * 5.)) * grain(P * 1.3 + 7.);
              worn.color = mix(worn.color * (1. - .35 * (1. - smoothstep(.0, .02 + px, seam))), vec3(.20, .075, .03), .75 * smoothstep(.30, .62, rusty)); worn.rough = .55;
              float a = atan(P.x, P.z), b = abs(a) > 1.5707963 ? a - sign(a) * 3.14159265 : a; vec2 w = vec2(b * 5.2 / 9.4, (P.y - 20.3) / 1.65);
              if (abs(w.x) < .46 && abs(w.y) < .42) worn.color = mix(worn.color, hex(vPaint.w) * (.75 + .3 * rusty), .92 * texture2D(signs, vec2(w.x + .5, (w.y + 1.5) / ${SIGNS.length}.)).r);
            }
          }
          vec3 leans = worn.lean;
          if (what == 0 && (both & 31) == 27 && whole && !blind9 && (side == outer || side == (outer ^ 1))) worn = windows(worn, leans, side == outer, both >> 10, inPlain.x + half0.x, inPlain.y + half0.y, look1, px, P, vHurt, shard);
          if (like.a > 0.) { worn.color = mix(worn.color, like.rgb * fine9 * more9 * (1. - .92 * gloom * smoothstep(.1, .3, vHurt)), like.a); worn.rough = mix(worn.rough, .85, like.a); ownGlow *= 1. - like.a; /* all around it is dark as well */ worn.metal = mix(worn.metal, 0., like.a); worn.lit = mix(worn.lit, 1., like.a); worn.shut = mix(worn.shut, 1., like.a); leans = mix(leans, vec3(0., 0., 1.), like.a); }
          if (vHurt > 0. && made0 != 5 && made0 != 2) { // cracks, and the dust of the fall on everything that faces up
            if (whole && px < .02) { // few of them, broken off here and there, more toward where it tore
              float near0 = min(rim.x, min(rim.y, rim.z)); vec2 bend0 = vec2(grain(P * 4.3), grain(P * 4.3 + 17.)) + .4 * vec2(grain(P * 13.), grain(P * 13. + 17.));
              float e = crack(uv * 1.35 + bend0 * .75) / 1.35, f = crack(uv * 4.7 + bend0 * 1.3) / 4.7, there0 = vHurt * smoothstep(.10, .34, grain(P * 1.9 + 5.) - .38 + .30 * smoothstep(.35, .0, near0));
              float wide1 = .0012 + .0035 * grain(P * 7. + 3.), line0 = max(1. - smoothstep(wide1, wide1 + .0015 + px, e), .8 * (1. - smoothstep(.0008, .002 + px, f)) * smoothstep(.16, 0., near0)) * there0; worn.color *= 1. - .78 * line0; worn.shut *= 1. - .6 * line0; }
          }
          if (vHurt > 0.) { float up0 = dot(axisX * way.x + axisY * way.y + axisZ * way.z, mat3(viewMatrix) * vec3(0., 1., 0.)), dusty = vHurt * clamp(.22 + .6 * up0 + .8 * (grain(P * 3.3 + 2.) - .5) + .4 * (mid - .5), 0., .86); if (made0 != 5) { worn.color = mix(worn.color, vec3(.40, .375, .335) * (.8 + .4 * mid), dusty * (made0 == 2 ? .55 : .8)); worn.rough = mix(worn.rough, 1., dusty); leans.xy *= 1. - .6 * dusty; } }
          if (vHurt <= 0. && !whole && what == 0) { float e0 = 1. - smoothstep(1.5 * px, 3. * px, min(rim.x, min(rim.y, rim.z))); worn.color *= 1. - .6 * e0; worn.lit *= 1. - e0; worn.shut *= 1. - .7 * e0; } // the edge of a side that lies against a neighbor: it must not flash up between the two
          ownShut = worn.shut; ownLit = worn.lit;
          if (heatOn > .5) ownWarm = vHurt > 0. || !whole ? (made0 == 7 || skin == 19 || skin == 20 || skin == 21 || skin == 26 ? 1. : made0 == 2 ? .7 : .4) : made0 == 7 || skin == 19 || skin == 20 || skin == 21 ? 1. : 0.; // rooms are warm, and what was inside of the walls nearly so
          vec3 bent = made0 == 5 ? way : normalize(spinF(vec4(-vRestQ.xyz, vRestQ.w), U * leans.x + V * leans.y + N * leans.z));
          if (made0 == 5) { float k0 = dice2(floor(vRest.xy * 3.1) + floor(vRest.z * 2.3)); bent = normalize(way + .012 * (vec3(k0, fract(k0 * 7.3), fract(k0 * 31.7)) - .5)); }
          // worn edges catch the light
          float bevel = made0 == 5 ? .001 : clamp(.12 * min(half0.x, min(half0.y, half0.z)), .003, .02); vec3 lean3 = flatSide && !drum ? clamp(1. - rim / bevel, 0., 1.) * sign(inBlock) * smoothstep(1.2, .4, px / bevel) : vec3(0.);
          if (whole && made0 != 2 && made0 != 7) lean3 *= vHurt; bent = normalize(bent + .7 * lean3);
          diffuseColor.rgb = worn.color;`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize(axisX * bent.x + axisY * bent.y + axisZ * bent.z);')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = worn.rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = worn.metal;');
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += ownGlow;\n#include <opaque_fragment>');
      if (glass) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float edge0 = 1. - abs(dot(normal, normalize(vViewPosition))); gl_FragColor = vec4(outgoingLight, mix(mix(vPaint.z > 0. ? .84 : .34, .97, edge0 * edge0 * edge0 * edge0 * edge0), 1., like.a));');
    };
    m.customProgramCacheKey = () => (glass ? 'panes' : holes ? 'fronts' : afar ? 'afar' : 'blocks');
    return m;
  }

  #count(k, n) { for (const g of [this.fine[k], this.rough[k]]) if (g && g.instanceCount !== n) { g.instanceCount = n; for (const x of g.drawn) x.visible = n > 0; } }

  /** Has these things drawn. still: { at, r }, a ball around all of them, when they only lie there: from afar nobody has to go through them one by one. */
  add(first, n, still = null) {
    const { fine } = this, look = this.look.image.data, boxes = [], parts = [];
    let real = false; // all pieces of a thing go the same way
    for (let i = first; i < first + n; i++) {
      const style = look[16 * i + 13] >> 10; // furniture there is a real model of
      if (style >= PIECES) { if (style % PIECES === 0 && (real = this.goods.has(style / PIECES - 1))) this.goods.add(style / PIECES - 1, i); if (real && look[16 * i + 3] !== LEAF) { parts.push(i); this.lead[i] = i - style % PIECES; } if (real || look[16 * i + 3] === LEAF) continue; }
      const what = (look[16 * i + 12] >> 5) & 3, k = look[16 * i + 3] === MADE.glass ? 'panes' : what === 1 || what === 2 ? 'round' : null;
      if (k) { const g = fine[k]; g.attributes.who.array[g.instanceCount] = i; this.#count(k, g.instanceCount + 1); g.attributes.who.needsUpdate = true; } else { const s = [0, 1, 2].map((k) => look[16 * i + k]); this.shape[i] = SHAPES.findLastIndex((x) => x.fits(s, look[16 * i + 13] & 31)); boxes.push(i); }
    }
    this.sets.set(first, { first, n, boxes, parts, still, plain: null, every: null, d: 0, dot: 0 });
    this.#sort(this.newer.image.data);
  }

  /** Says which pieces of steel go on in which others, see kin.js: counted within the building, or null if none does. */
  join(first, n, kin) {
    const K = this.kin.image.data;
    if (!kin && !K.subarray(4 * first, 4 * (first + n)).some((v) => v)) return;
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const v = kin?.[4 * i + k] ?? 0; K[4 * (first + i) + k] = v && k < 2 ? v + first : v; }
    this.kin.needsUpdate = true;
  }

  /** The same the other way around: what join() was told, or null. */
  joined(first, n) {
    const K = this.kin.image.data.slice(4 * first, 4 * (first + n));
    let some = false;
    for (let i = 0; i < n; i++) { if (!K[4 * i + 3]) continue; some = true; for (const k of [0, 1]) if (K[4 * i + k]) K[4 * i + k] -= first; }
    return some ? K : null;
  }

  /** These are not drawn anymore. */
  drop(first, n) {
    this.goods.drop(first, n);
    for (const k of this.sets.keys()) if (k >= first && k < first + n) this.sets.delete(k);
    for (const k of ['round', 'panes']) { const g = this.fine[k], { array } = g.attributes.who, kept = array.slice(0, g.instanceCount).filter((i) => i < first || i >= first + n); array.set(kept); g.attributes.who.needsUpdate = true; this.#count(k, kept.length); }
    this.#sort(this.newer.image.data);
  }

  /** The boxes: whole ones are plain and cheap, torn ones get ragged edges, the closer the more. Broken concrete shows its steel. */
  #sort(pose, hide = null, all = false) { // hide: which pieces nobody can see right now. all: for their shadows, also what is too small to be seen from here
    const { fine, shape } = this, [ex, ey, ez] = this.eye, look = this.look.image.data, A = fine.whole.attributes.who.array, B = fine.bars.attributes.who.array;
    const lists = SHAPES.map(({ name, far }) => ({ far: far.map((m) => m * m), at: [0, 1, 2].map((l) => fine[name + l].attributes.who.array), n: [0, 0, 0] }));
    const C = fine.plain.attributes.who.array, far = (1 / (PLAIN * this.dot)) ** 2, tiny = all ? 0 : (SPECK * this.dot) ** 2, FRONT = SHAPES.length - 1;
    let a = 0, b = 0, c = 0;
    const size = (i) => Math.max(look[16 * i], look[16 * i + 1], look[16 * i + 2]), whole = (s) => { // all of it is far away, or it is only about its shadow. Gives what is left to look at
      const d = all ? 0 : Math.hypot(s.still.at[0] - ex, s.still.at[1] - ey, s.still.at[2] - ez) - s.still.r;
      if (!all && d * d <= far || d < 0) return s.boxes;
      s.fronts ??= s.boxes.filter((i) => shape[i] === FRONT && pose[8 * i + 3] >= 0.1);
      const ours = (least) => Float32Array.from(s.boxes.filter((i) => { const w = pose[8 * i + 3]; return w <= 0.75 && (w < 0.1 || shape[i] !== FRONT) && size(i) ** 2 > least; }));
      if (!all && (!s.plain || Math.abs(d - s.d) > 0.12 * s.d || Math.abs(this.dot - s.dot) > 0.05 * s.dot)) Object.assign(s, { plain: ours(tiny * d * d), d, dot: this.dot });
      const list = all ? s.every ??= ours(0) : s.plain;
      C.set(list, c);
      c += list.length;
      return s.fronts;
    };
    for (const s of this.sets.values()) if (!hide?.[s.first]) for (const i of s.still ? whole(s) : s.boxes) {
      const o = 8 * i, w = pose[o + 3];
      if (w > 0.75) continue;
      const x = pose[o] - ex, y = pose[o + 1] - ey, z = pose[o + 2] - ez, d = x * x + y * y + z * z;
      if (w < 0.1 && d <= far) { A[a++] = i; continue; }
      if (d > far && (w < 0.1 || shape[i] !== FRONT)) { if (size(i) ** 2 > tiny * d) C[c++] = i; continue; }
      const L = lists[shape[i]], l = d < L.far[0] && L.n[0] < MOSTNEAR ? 0 : d < L.far[1] ? 1 : 2;
      L.at[l][L.n[l]++] = i;
      if (d < 45 * 45 && b < B.length && look[16 * i + 3] === MADE.concrete) B[b++] = i;
    }
    for (const s of this.sets.values()) if (s.parts.length && !hide?.[s.first]) for (const i of s.parts) {
      if (!this.goods.plain[this.lead[i]] || pose[8 * i + 3] > 0.75) continue;
      const o = 8 * i, x = pose[o] - ex, y = pose[o + 1] - ey, z = pose[o + 2] - ez;
      if (size(i) ** 2 > tiny * (x * x + y * y + z * z)) C[c++] = i;
    }
    const done = (k, c) => { const x = fine[k].attributes.who; this.#count(k, c); x.clearUpdateRanges(); if (c) { x.addUpdateRange(0, c); x.needsUpdate = true; } };
    done('whole', a);
    done('plain', c);
    done('bars', b);
    SHAPES.forEach(({ name }, s) => lists[s].n.forEach((c, l) => done(name + l, c)));
  }

  /** The same as seen from where one is now. */
  sorted(hide = null, all = false) { this.#sort(this.newer.image.data, hide, all); }

  /** How much concrete lies under it all. */
  set pads(n) { this.#count('pads', n); }

  /** Draws nothing anymore. */
  clear() { this.sets.clear(); this.goods.clear(); for (const k in this.fine) this.#count(k, 0); }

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
