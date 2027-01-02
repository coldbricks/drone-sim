// Dust, smoke and fire as real air: a box of a million little cells around what is being smashed. Air flows from cell to cell, swirls, rises where it
// is hot, rolls over the ground and around houses, and carries the dust along (J. Stam, "Stable Fluids", 1999; swirls after R. Fedkiw, 2001; the
// sharper transport after A. Selle, 2008). The sun shines into it: for every cell the light is followed through all the dust on its way there.
// The cells lie in flat pictures, one layer beside the other. Everything is counted in the frame of the smashing, in meters and seconds of its time.
import { AddEquation, BufferAttribute, CustomBlending, DataTexture, DynamicDrawUsage, FloatType, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NearestFilter, NoBlending, OneFactor, OrthographicCamera, RedFormat, RepeatWrapping, ShaderMaterial, Vector3, Vector4, WebGL3DRenderTarget, WebGLRenderTarget, ZeroFactor, SrcAlphaFactor } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { BLOCKS, OPEN } from './light.js';
import { MANY } from './smash.wgsl.js';

const _v = new Vector3();
const NX = 128, NY = 64, NZ = 128, ACROSS = 8, W = NX * ACROSS, H = NZ * NY / ACROSS, STEP = 1 / 60, ROUNDS = 18, SPLATS = 10240, KEEPS = MANY ? 14 : 2, STAYS = 38, DRAG = 1.3; // so many clouds stay where they are when the box goes somewhere else, for so many seconds at most, and how fast the air in them comes to rest

const LUMPS = 8, LUMP = 16; // how many of them lie side by side before the pattern begins anew, and how fine each of them is drawn

/** Round lumps, packed closely, with sharp creases where they meet: what a cauliflower is made of, and every cloud of an explosion. After S. Worley, "A Cellular Texture Basis Function" (1996). a: how high, 1 on top, rgb: which way it goes down. The graphics card makes them, once. */
function lumpsOf(renderer) {
  const n = LUMPS * LUMP, was = renderer.getRenderTarget(), box = new WebGL3DRenderTarget(n, n, n, { depthBuffer: false, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, generateMipmaps: false }), { texture } = box;
  texture.wrapR = RepeatWrapping;
  const quad = new FullScreenQuad(new ShaderMaterial({ uniforms: { layer: { value: 0 } }, depthTest: false, depthWrite: false, blending: NoBlending, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: /* glsl */`uniform float layer;
    vec3 spot(ivec3 c) { c = (c + ${LUMPS}) % ${LUMPS}; uint n = uint(c.x) * 73856093u ^ uint(c.y) * 19349663u ^ uint(c.z) * 83492791u; n = (n ^ 61u) ^ (n >> 16); n *= 9u; n ^= n >> 4; n *= 668265261u; n ^= n >> 15; return vec3(uvec3(n, n >> 10, n >> 20) & 1023u) / 1023.; }
    void main() {
      vec3 p = vec3(gl_FragCoord.xy, layer + .5) / ${LUMP}., way = vec3(0.); ivec3 c = ivec3(floor(p)); float best = 9.;
      for (int k = 0; k < 27; k++) { ivec3 o = c + ivec3(k % 3, k / 3 % 3, k / 9) - 1; vec3 d = p - (vec3(o) + .1 + .8 * spot(o)); float r = dot(d, d); if (r < best) { best = r; way = d; } }
      gl_FragColor = vec4(way * .5 + .5, clamp(1. - best, 0., 1.));
    }` }));
  for (let k = 0; k < n; k++) { texture.generateMipmaps = k === n - 1; quad.material.uniforms.layer.value = k; renderer.setRenderTarget(box, k); quad.render(renderer); } // the smaller ones only once all of it is there
  renderer.setRenderTarget(was);
  quad.material.dispose();
  quad.dispose();
  return texture;
}

const GRID = /* glsl */`
  const vec3 N = vec3(${NX}., ${NY}., ${NZ}.); const vec2 SHEET = vec2(${W}., ${H}.);
  uniform vec3 cell, corner; // how big one is in meters, and where the box begins
  vec2 sheet(vec2 xz, float y) { return (vec2(mod(y, ${ACROSS}.), floor(y / ${ACROSS}.)) * vec2(${NX}., ${NZ}.) + xz) / SHEET; }`;
const CELLS = /* glsl */`${GRID}
  vec3 here() { ivec2 p = ivec2(gl_FragCoord.xy), t = p / ivec2(${NX}, ${NZ}); return vec3(p.x - t.x * ${NX}, t.y * ${ACROSS} + t.x, p.y - t.y * ${NZ}) + .5; }
  vec4 at(sampler2D t, vec3 p) { // between the cells
    p = clamp(p, vec3(.5), N - .5); float y = p.y - .5, a = floor(y), b = min(a + 1., N.y - 1.); return mix(textureLod(t, sheet(p.xz, a), 0.), textureLod(t, sheet(p.xz, b), 0.), y - a);
  }
  vec4 one(sampler2D t, vec3 c) { ivec3 i = ivec3(clamp(c, vec3(0.), N - 1.)); return texelFetch(t, ivec2((i.y % ${ACROSS}) * ${NX} + i.x, (i.y / ${ACROSS}) * ${NZ} + i.z), 0); }
  uniform sampler2D floorMap; // how high the ground is, in meters over the bottom of the box
  bool solid(vec3 c) { return c.y * cell.y < texelFetch(floorMap, ivec2(clamp(c.xz, vec2(0.), N.xz - 1.)), 0).r; } // c: the middle of a cell
  bool outside(vec3 c) { return any(lessThan(c, vec3(0.))) || any(greaterThan(c, N)); }
  const vec3 X = vec3(1., 0., 0.), Y = vec3(0., 1., 0.), Z = vec3(0., 0., 1.);`;

const PASSES = {
  // how fast it turns, for the swirls
  curl: /* glsl */`uniform sampler2D wind;
    void main() {
      vec3 c = here(), d = .5 / cell, a = one(wind, c + X).xyz, b = one(wind, c - X).xyz, e = one(wind, c + Y).xyz, f = one(wind, c - Y).xyz, g = one(wind, c + Z).xyz, h = one(wind, c - Z).xyz;
      vec3 w = vec3((e.z - f.z) * d.y - (g.y - h.y) * d.z, (g.x - h.x) * d.z - (a.z - b.z) * d.x, (a.y - b.y) * d.x - (e.x - f.x) * d.y); gl_FragColor = vec4(w, length(w));
    }`,
  // the air carries itself along; heat lifts it, dust weighs it down, swirls get back what the coarse cells swallow
  blow: /* glsl */`uniform sampler2D wind, dust, spin; uniform float dt, wild, loft; uniform vec3 breeze;
    void main() {
      vec3 c = here(); if (solid(c)) { gl_FragColor = vec4(0.); return; }
      vec3 v = one(wind, c).xyz; v = at(wind, c - .5 * dt * v / cell).xyz; vec4 n = at(wind, c - dt * v / cell), d = one(dust, c), w = one(spin, c);
      vec3 g = vec3(one(spin, c + X).w - one(spin, c - X).w, one(spin, c + Y).w - one(spin, c - Y).w, one(spin, c + Z).w - one(spin, c - Z).w) / cell; float l = length(g);
      if (l > 1e-4) n.xyz += dt * (.42 + 1.3 * wild) * min(cell.x, 1.2) * cross(g / l, w.xyz);
      n.y += dt * (17. * d.z - 1.05 * (1. - .7 * min(loft, 1.)) * min(d.x, 1.5) + (1.6 + 11. * loft) * min(d.y, 1.)); // loft: gas that does not glow anymore is still warm, and in a really big cloud it stays so for a while
      n.xyz = mix(breeze, n.xyz, exp(-.22 * dt)); n.w *= exp(-7. * dt);
      float fast = length(n.xyz); if (fast > 55.) n.xyz *= 55. / fast; gl_FragColor = n;
    }`,
  // where more flows in than out
  gather: /* glsl */`uniform sampler2D wind;
    void main() {
      vec3 c = here(), d = .5 / cell;
      float a = solid(c + X) ? 0. : one(wind, c + X).x, b = solid(c - X) ? 0. : one(wind, c - X).x, e = solid(c + Y) ? 0. : one(wind, c + Y).y, f = c.y < 1. || solid(c - Y) ? 0. : one(wind, c - Y).y, g = solid(c + Z) ? 0. : one(wind, c + Z).z, h = solid(c - Z) ? 0. : one(wind, c - Z).z;
      gl_FragColor = vec4((a - b) * d.x + (e - f) * d.y + (g - h) * d.z - one(wind, c).w);
    }`,
  // the pressure that evens that out, a little better every time
  press: /* glsl */`uniform sampler2D push, more;
    float next(vec3 q, float m) { return outside(q) ? (q.y < 0. ? m : 0.) : solid(q) ? m : one(push, q).r; }
    void main() {
      vec3 c = here(), k = 1. / (cell * cell); float m = one(push, c).r;
      vec3 s = vec3(next(c + X, m) + next(c - X, m), next(c + Y, m) + next(c - Y, m), next(c + Z, m) + next(c - Z, m));
      gl_FragColor = vec4((dot(s, k) - one(more, c).r) / (2. * (k.x + k.y + k.z)));
    }`,
  even: /* glsl */`uniform sampler2D wind, push;
    float next(vec3 q, float m) { return outside(q) ? (q.y < 0. ? m : 0.) : solid(q) ? m : one(push, q).r; }
    void main() {
      vec3 c = here(), d = .5 / cell; if (solid(c)) { gl_FragColor = vec4(0.); return; } vec4 v = one(wind, c); float m = one(push, c).r;
      v.xyz -= vec3(next(c + X, m) - next(c - X, m), next(c + Y, m) - next(c - Y, m), next(c + Z, m) - next(c - Z, m)) * d; if (c.y < 1. || solid(c - Y)) v.y = max(v.y, 0.); gl_FragColor = v;
    }`,
  // the dust goes where the air goes
  carry: /* glsl */`uniform sampler2D wind, dust; uniform float dt; void main() { vec3 c = here(), v = one(wind, c).xyz; v = at(wind, c - .5 * dt * v / cell).xyz; gl_FragColor = at(dust, c - dt * v / cell); }`,
  // there and back again: what that got wrong is put right, so clouds keep their edges
  sharpen: /* glsl */`uniform sampler2D wind, dust, moved; uniform float dt, cool, pale;
    void main() {
      vec3 c = here(); if (solid(c)) { gl_FragColor = solid(c + Y) ? vec4(0.) : one(moved, c + Y); return; } // the ground shines through as dusty as the air right over it
      vec3 v = one(wind, c).xyz; v = at(wind, c - .5 * dt * v / cell).xyz; vec3 b = c - dt * v / cell; vec4 d = one(moved, c) + .5 * (one(dust, c) - at(moved, c + dt * v / cell)), lo = vec4(1e9), hi = vec4(-1e9); vec3 k = floor(b - .5) + .5;
      for (int i = 0; i < 8; i++) { vec4 s = one(dust, k + vec3(i & 1, (i >> 1) & 1, i >> 2)); lo = min(lo, s); hi = max(hi, s); }
      d = clamp(d, lo, hi); vec3 e = min(c, N - c) / vec3(5., 4., 5.); if (c.y < N.y * .5) e.y = 1.; float edge = clamp(min(e.x, min(e.y, e.z)), 0., 1.), high = clamp((c.y / N.y - .55) / .45, 0., 1.); // it thins out toward the sides of the box, and long before it gets to the lid
      float gray = d.y * (1. - exp(-pale * dt)); d.y -= gray; d.x += 1.1 * gray; d.w += .07 * gray; d.xw *= exp(-(.11 + .24 * smoothstep(.12, .0, d.x)) * dt); d.y *= exp(-(.07 + .14 * smoothstep(.10, .0, d.y)) * dt); d.z = max(0., d.z * exp(-1.15 * cool * dt) - .55 * cool * dt * d.z * d.z - .03 * dt); gl_FragColor = vec4(max(d.xyz, 0.), d.w) * mix(.90, 1., edge) * (1. - .025 * high * high);
    }`,
  // where in the box there is anything at all. First for every row of every slice of it, along each of the three ways: how thick it gets there, and how fast the air goes
  rows: /* glsl */`uniform sampler2D wind, dust;
    void main() {
      ivec2 p = ivec2(gl_FragCoord.xy); int i = p.x, way = p.y / 64; gl_FragColor = vec4(0.); if (i >= (way == 1 ? ${NY} : ${NX})) return; float a = float(p.y % 64), most = 0., fast = 0.;
      for (int b = 0; b < 64; b++) { // two cells at once
        float u = a * 2. + 1., v = float(b) * 2. + 1.; vec4 d = textureLod(dust, way == 0 ? sheet(vec2(float(i) + .5, v), a) : way == 1 ? sheet(vec2(u, v), float(i)) : sheet(vec2(v, float(i) + .5), a), 0.); most = max(most, max(d.x + d.y, .2 * d.z));
      }
      if (most > .0015) for (int b = 0; b < 16; b++) { float u = a * 2. + 1., v = float(b) * 8. + 4.; fast = max(fast, length(textureLod(wind, way == 0 ? sheet(vec2(float(i) + .5, v), a) : way == 1 ? sheet(vec2(u, v), float(i)) : sheet(vec2(v, float(i) + .5), a), 0.).xyz)); }
      gl_FragColor = vec4(most, fast, 0., 1.);
    }`,
  // then for every slice
  slices: /* glsl */`uniform sampler2D rowed; void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec2 m = vec2(0.); for (int a = 0; a < 64; a++) m = max(m, texelFetch(rowed, ivec2(p.x, a + 64 * p.y), 0).rg); gl_FragColor = vec4(m, 0., 1.); }`,
  // and then the first and the last slice with something in it
  ends: /* glsl */`uniform sampler2D thick;
    void main() {
      vec3 lo = vec3(1e3), hi = vec3(-1e3); float fast = 0.;
      for (int way = 0; way < 3; way++) for (int i = 0; i < 128; i++) { vec2 v = texelFetch(thick, ivec2(i, way), 0).rg; if (v.x > .0015) { lo[way] = min(lo[way], float(i)); hi[way] = max(hi[way], float(i) + 1.); fast = max(fast, v.y); } }
      gl_FragColor = vec4(gl_FragCoord.x < 1. ? lo : hi, fast);
    }`,
  // how much sun and how much sky gets to every cell, and how much light from the flames around it
  shine: /* glsl */`precision highp sampler2DShadow; uniform sampler2D dust; uniform float dense, lump; uniform vec3 sunWay; uniform mat4 toWorld, sunBox[4]; uniform sampler2DShadow sunDepth; ${OPEN} ${BLOCKS}
    void main() {
      vec3 c = here(), way = sunWay / cell; float s = .45 * max(cell.x, cell.y), t = 0., thick = 0., up = 0.;
      for (int i = 0; i < 13; i++) { vec3 q = c + way * (t + .5 * s); if (outside(q)) break; vec4 d = at(dust, q); thick += (d.x + 1.6 * lump * d.y) * s; t += s; s *= 1.28; }
      s = .8 * cell.y; t = 0.; for (int i = 0; i < 6; i++) { vec4 d = at(dust, c + vec3(0., (t + .5 * s) / cell.y, 0.)); up += (d.x + 1.6 * lump * d.y) * s; t += s; s *= 1.7; }
      vec3 w = (toWorld * vec4(corner + c * cell, 1.)).xyz; float sun = sunWay.y > 0. ? open(sunDepth, sunBox, w, vec3(0., 1., 0.), .3, 0.) * blocks(w, vec3(0.), 0.) : 0.;
      vec4 d0 = one(dust, c); float fire = 0., mass = d0.x + 1.9 * lump * d0.y + .7 * d0.z; // mass: how thick the cloud is that this belongs to, also right at its rim
      for (int i = 0; i < 14; i++) { // six around it, and eight farther away
        vec3 o = i < 6 ? 2.4 * vec3(i / 2 == 0, i / 2 == 1, i / 2 == 2) * float(1 - 2 * (i & 1)) : 3.2 * vec3((i & 1) * 2 - 1, (i >> 1 & 1) * 2 - 1, ((i - 6) >> 2) * 2 - 1); vec4 d = at(dust, c + o);
        fire += (i < 6 ? 1. : .5) * max(0., d.z - .12); if (i < 6) mass = max(mass, d.x + 1.9 * lump * d.y + .7 * d.z);
      }
      gl_FragColor = vec4(sun * exp(-1.25 * dense * thick), exp(-.55 * dense * up), fire * .1, mass);
    }`,
};

/** What a look through the box sees: color, and how much of what lies behind is left. Half as fine as the picture. */
const MARCH = /* glsl */`
  varying vec2 spot; uniform sampler2D depth, wind, older, dust, shine, span; uniform highp sampler3D chances, lumps; uniform mat4 fromEye, toBox; uniform vec3 eye, sunWay, sunLight, skyLight[9], flashLight, flashAt; uniform vec4 flash, warmth; uniform vec2 ndc; uniform float heatOn, between, clock, expose, lift, jitter, dense, wild, drag, calm, steps, coal, gray, lump, phase, spell, finer, dotAt, rolls, blink; uniform vec4 thin; // drag: for so many seconds everything went on as it did when the cloud was left alone, calm: how much of that is left, thin: what is left of dust, soot, heat. coal: how much of the soot comes from real explosives, gray: how much of that has turned gray, rolls: fire that rolls up as a ball of burning gas, and does not lick upward from something that burns, lump: so many times as thick it is, where the box is so large that everything else in it is made thinner
  vec4 grains(vec3 p) { vec3 i = floor(p), f = p - i; return textureLod(chances, (i + f * f * (3. - 2. * f) + .5) / 128., 0.); } // four at once
  float grain(vec3 p) { return grains(p).r; }
  /** Round billows with sharp creases between them, and smaller ones on those: a cloud like a cauliflower. w: 0 in a crease, 1 on top. xyz: which way that rises, and how steep. far: how large a dot of the picture is there, in lumps: what is smaller than that does not show. */
  const mat3 TWIST = mat3(0., .8, .6, -.8, .36, -.48, -.6, -.48, .64), TWIST2 = TWIST * TWIST, TWIST3 = TWIST2 * TWIST; // every size turned another way, so no grid shows
  vec4 billow(vec3 p, float far) {
    float l = log2(max(far * ${LUMP}., 1e-3)); vec4 a = textureLod(lumps, p / ${LUMPS}., l), b = textureLod(lumps, (TWIST * p * 2.1 + 17.3) / ${LUMPS}., l + 1.07), c = textureLod(lumps, (TWIST2 * p * 4.6 + 5.7) / ${LUMPS}., l + 2.2), d = textureLod(lumps, (TWIST3 * p * 10.6 + 29.1) / ${LUMPS}., l + 3.4);
    return vec4((.50 - a.xyz) + 1.0 * (.50 - b.xyz) * TWIST + .9 * (.50 - c.xyz) * TWIST2 + .7 * (.50 - d.xyz) * TWIST3, clamp((dot(vec4(a.w, b.w, c.w, d.w), vec4(.34, .28, .21, .17)) - .68) * 2.5 + .68, 0., 1.));
  }
  void main() {
    vec4 e = fromEye * vec4(spot * 2. - 1., textureLod(depth, spot, 0.).r * ndc.x + ndc.y, 1.); vec3 far = (toBox * vec4(e.xyz / e.w, 1.)).xyz, from = (toBox * vec4(eye, 1.)).xyz, way = far - from; float len = length(way); way /= len;
    vec4 s0 = texelFetch(span, ivec2(0), 0), s1 = texelFetch(span, ivec2(1, 0), 0); vec3 more = vec3(6.) + s0.w * drag / cell; // only where there is something: most of the box is clear air
    vec3 a = (corner + clamp(s0.xyz - more, vec3(0.), N) * cell - from) / way, b = (corner + clamp(s1.xyz + more, vec3(0.), N) * cell - from) / way, lo = min(a, b), hi = max(a, b); float t0 = max(max(lo.x, max(lo.y, lo.z)), .05), t1 = min(min(hi.x, min(hi.y, hi.z)), len);
    gl_FragColor = vec4(0., 0., 0., 1.); if (t1 <= t0) return;
    float s = max(.62 * min(cell.x, cell.y) * 88. / steps, (t1 - t0) / steps), dice = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + jitter), t = t0 + s * dice, left = 1., c = dot(way, sunWay), fine = .2 * finer / (.85 * pow(max(cell.x / .85, 1.), .62)), wide = 4. * max(cell.x, cell.y); vec3 size = N * cell;
    float forward = .55 + .45 * (1. - .36) / pow(1.36 - 1.2 * c, 1.5), soft = .75 + .25 * c * c; vec3 sum = vec3(0.), sky0 = max(skyLight[0], 0.), sky = mix(sky0, vec3(dot(sky0, vec3(.2126, .7152, .0722))), .75) * lift, sun = sunLight; // looking toward the sun it glows
    float ph = phase, ph2 = fract(ph + .5), other = abs(1. - 2. * ph), full = 1. / sqrt(other * other + (1. - other) * (1. - other)); // two patterns, and one takes over from the other: in between they would even each other out
    for (int i = 0; i < 128; i++) { // h: how long this step is. Deep inside, where little shows, they are longer
      if (t > t1 || left < .012) break;
      vec3 p = from + way * t, w0 = p * fine * .55 + vec3(0., -clock * .02, 0.); vec4 g0 = grains(w0 + 60.) - .5, h0 = grains(p * fine * 1.9 + vec3(7., clock * .05, 0.)) - .5; float g1 = g0.x, g2 = g0.y, g3 = h0.x, g4 = h0.y, h = s * (2.3 - 1.3 * left); vec3 q0 = p + vec3(g1, g2 - .5 * g1, g1 - g2) * wide + vec3(g3, g4, g3 - g4) * wide * .5, q = (q0 - corner) / cell; // its outline is as lumpy as the billows on it
      vec3 was = q; if (drag > 0.) was -= at(wind, q).xyz * drag / cell; vec4 d = thin * mix(at(older, was), at(dust, was), between); d.x += 1.1 * gray * d.y; d.y *= (1. - gray) * lump; vec3 rim = min(q0 - corner, corner + size - q0) / size; if (p.y - corner.y < size.y * .5) rim.y = 1.; d *= smoothstep(.0, .16, min(rim.x, min(rim.y, rim.z)) + .16 * g2); float all = d.x + d.y;
      if (all < .004 && d.z < .02) { t += h * 1.6; continue; }
      vec4 l4 = at(shine, was); l4.a *= max(thin.x, thin.y); float skin = smoothstep(.25, .9, l4.a) * mix(1. - smoothstep(.01, .07, l4.b), 1., rolls), deep = (d.x + 1.9 * d.y + .7 * d.z) / clamp(.5 * l4.a, .06, .5); // skin: a thick cloud has a surface like something solid, pushed in and out by its billows. Thin haze has none, and neither has the smoke right over flames: one sees them through it. deep: how far in this is, 1 at the surface
      h *= mix(1., .35, skin * smoothstep(.15, .4, deep) * smoothstep(.15, .6, left)); // so that is found where it is
      if (heatOn > .5) { float hot = clamp(d.z * 1.15 - .1, 0., 2.), k = min(.985, 1. - exp(-(d.x * .22 + d.y * .75) * dense * h) + min(.7, hot) * min(1., h)); sum.r += left * k * (warmth.x + 1. + 330. * hot); left *= 1. - k; t += h; continue; } // what it is made of is hot or not; dust hides little of the warmth behind it
      // finer billows than the cells can hold: they drift along with the air, and begin anew before they are drawn out
      vec3 v = at(wind, q).xyz * calm, p1 = (p - v * (ph - .5) * spell) * fine + 3., p2 = (p - v * (ph2 - .5) * spell) * fine + 41.; vec4 m = mix(billow(p1, t * dotAt * fine), billow(p2, t * dotAt * fine), other); float n = clamp((m.w - .72) * full + .72, 0., 1.), nl = .30 * full * dot(m.xyz, sunWay);
      float pure = 1. - clamp(d.y * 1.9 / max(all, 1e-4), 0., 1.), body = mix(smoothstep(.0, 1., all * 2.2), smoothstep(.10, 1.9, all * 1.7), pure); d.xyw *= max(0., mix((n - .32) * 2.7, .22 + 1.3 * n, body)); all = d.x + d.y * 1.9; all *= mix(1., mix(.45, 1., smoothstep(.04, .24, all)), pure); // dust without soot is torn between its billows, too, and where it is thin it is thinner still: a cloud of it has an edge
      float sooty = clamp(d.y * 1.9 / max(all, 1e-4), 0., 1.), cover = smoothstep(-.22, .22, deep - 1. + 1.9 * (n - .68)); all = mix(all, cover * max(all, 1.9 * smoothstep(.3, 1., l4.a)), skin); float gone = 1. - exp(-all * 1.55 * dense * h); vec2 l = l4.rg; l *= mix(clamp(vec2(.36, .55) + vec2(1.05, .75) * n - vec2(1.9, .8) * nl, .12, 1.6), clamp(vec2(.10, .34) + vec2(1.20, .95) * n - vec2(3.1, 1.2) * nl, .05, 1.5), pure); l *= mix(vec2(1.), clamp(vec2(.1) + vec2(2.9, 2.3) * (n - .26) - vec2(3.4, 1.6) * nl, .08, 2.6), coal * (1. - pure)); // the side of a billow that faces the sun is brighter, and dust has deep creases
      l.g = mix(l.g, max(l.g, .45) * clamp(.25 + 1.1 * n - .5 * full * m.y, .2, 1.7), skin); // whatever is a surface sees half of the sky, also in the shadow, and more of it on top of a billow than under it
      float tone = d.w / max(d.x, 1e-4); vec3 tint = mix(mix(mix(mix(vec3(.36, .345, .32), vec3(.45, .345, .215), clamp(tone * 2.4, 0., 1.)), vec3(.39, .275, .21), clamp(tone * 1.7 - .7, 0., 1.)), vec3(.80, .85, .87), clamp(-1.25 * tone, 0., 1.)), mix(vec3(.055, .05, .047), vec3(.022, .022, .023), coal), sooty);
      vec3 day = mix(sun, vec3(dot(sun, vec3(.2126, .7152, .0722))) * vec3(1.05, 1., .93), .42 * pure); // dust without soot is bright and pale: light bounces around in it, and off the ground, before it is lost
      float bent = mix(forward, soft, clamp(1. - l.r, 0., 1.)), fl = distance(p, flashAt); vec3 light = tint * mix(.33, .205, pure) * (day * (l.r * bent * mix(1., .80, pure) + mix(.13 * pow(max(l.r, 1e-3), .3), .02 + .11 * pow(max(l.r, 1e-3), .3), pure)) + sky * mix(.25 + .75 * l.g, (.50 + .55 * l.g) * (.22 + 1.35 * n), pure) + flashLight * flash.w * flash.w / (fl * fl + flash.w * flash.w) * .2 * (1. - .85 * coal) * mix(1., (.1 + .9 * n) * clamp(.55 - .66 * full * dot(m.xyz, (flashAt - p) / max(fl, .01)), .06, 1.5), skin)) * expose; // what goes off next to it lights the side of each billow that looks there
      light += tint * l4.b * mix(7., 2.2, pure) * (.35 + .9 * n) * vec3(1., .36, .10); // the flames shine into the smoke around them, and out through its creases
      vec3 glow = vec3(0.); float heat = 0.;
      if (d.z > .03) { // flames lick upward: big tongues with small ones on them, and right after the blast all of it burns. Hot in the billows, dark in the creases: red, orange, yellow, and only the hottest almost white
        float hot0, c0 = max(cell.x, .5), lick = grains(p * vec3(.46, .20, .46) / c0 - vec3(0., clock * .9, 0.)).b + .55 * grains(p * vec3(1.25, .5, 1.25) / c0 - vec3(5., clock * 2.4, 2.)).g + .22 * grains(p * vec3(3.1, 1.3, 3.1) / c0 - vec3(1., clock * 5., 7.)).r;
        heat = clamp(d.z * (1.7 * n - .06) * mix(.30 + 1.05 * smoothstep(.62, 1.12, lick), 1.15, .8 * wild) - .07, 0., 2.2); heat = mix(heat, clamp(d.z * (.9 + 2.2 * (n - .68)), 0., 2.2), skin * rolls); hot0 = heat * (1. + .014 * blink); glow = (2.2 + .05 * blink) * pow(heat, 1.4) * vec3(1., mix(.13, .80, smoothstep(.2, 1.8, hot0)), mix(.006, .42, smoothstep(.9, 2.4, hot0)));
      }
      sum += left * (light * gone + glow * mix(min(h, .8) * 2., gone * 1.6 * (1. + coal), skin * rolls)); left *= 1. - min(.985, gone + (1. - skin * rolls) * (1. - exp(-1.3 * heat * h))); t += h;
    }
    gl_FragColor = vec4(sum, left);
  }`;

export class Smoke {
  fan = null; // fan(seconds): somebody blows into it all the time, asked before every step
  still = false; // its grain stands still. With many pictures a second it may change with every one: then the eye takes the mean
  live = 0; // until when (in seconds of the smashing) there may be something in the air
  on = false;
  wild = 0; // right after a blast the air whirls more, 0 to 1
  loft = 0; // how warm the smoke of a really big explosion still is, 0 to 1: it lifts itself up, rolls in on itself, and becomes a mushroom
  blink = 0; // how hard something flashes right now: for an instant all that burns is white
  finer = 1; // how much finer the billows are than usual: those of a burning tank are smaller than those of a bomb
  #phase = 0; // where the two patterns of billows are in their turn
  brisk = 0; // right after real explosives went off, 0 to 1: their flames are out after a tenth of a second, and what is left is black
  coal = 0; // how much of the soot in the air is from those, 0 to 1. It is pitch black, and two seconds later the cloud begins to turn gray: the soot gets thin in it, and what is left is dust and steam
  #since = 9; // seconds since the last of them
  oil = false; // does a tank of oil burn in it right now?
  fed = 0; // until when (in seconds of the smashing) what went up has gas left to burn
  fuel = 0; // how much of what burns is gas or oil, 0 to 1. A lot of it has not burned out yet when it is already high up: over a tank the flames are fifty meters high, over a sofa two
  #owed = 0;
  #pushed = 0; // how much room the small puffs of this step took, and how much dust they brought: thousands at once would blow up a balloon
  #dusted = 0;
  #n = 0;
  #frame = 0;
  #sheet = null;
  #small = null;
  #clock = 0;
  old = []; // clouds that stand somewhere else: { dust, wind, shine, corner, cell, dense, from: since when nobody blows into it }
  #spare = []; // sheets for such a one
  few = false; // only the largest of them are drawn: two eyes want twice as many pictures

  constructor(renderer, light, chances) {
    Object.assign(this, { renderer, light });
    const sheet = this.#sheet = (format, filter = LinearFilter) => new WebGLRenderTarget(W, H, { type: HalfFloatType, ...(format ? { format } : {}), minFilter: filter, magFilter: filter, depthBuffer: false, generateMipmaps: false });
    this.wind = [sheet(), sheet()];
    this.dust = [sheet(), sheet()]; // a step ago, and now
    this.spin = sheet(null, NearestFilter);
    this.more = sheet(RedFormat, NearestFilter);
    this.push = [sheet(RedFormat, NearestFilter), sheet(RedFormat, NearestFilter)];
    this.shine = sheet();
    const lumps = lumpsOf(renderer);
    const small = this.#small = (w, h) => new WebGLRenderTarget(w, h, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false, generateMipmaps: false });
    this.rowed = small(NX, 192);
    this.thick = small(NX, 3);
    this.span = small(2, 1); // from where to where there is something in it, in cells
    this.heights = new DataTexture(new Float32Array(NX * NZ), NX, NZ, RedFormat, FloatType);
    this.heights.minFilter = this.heights.magFilter = NearestFilter;
    this.heights.needsUpdate = true;
    this.matrix = new Matrix4();
    const lit = light.uniforms, u = this.u = { cell: { value: new Vector3(1, 1, 1) }, corner: { value: new Vector3() }, floorMap: { value: this.heights }, wind: { value: null }, dust: { value: null }, older: { value: null }, moved: { value: null }, spin: { value: null }, push: { value: null }, more: { value: null }, shine: { value: this.shine.texture }, rowed: { value: this.rowed.texture }, thick: { value: this.thick.texture }, span: { value: this.span.texture },
      dt: { value: STEP }, wild: { value: 0 }, loft: { value: 0 }, cool: { value: 1 }, breeze: { value: new Vector3(1.5, 0, 0.75) }, toWorld: { value: this.matrix }, sunWay: { value: new Vector3() }, chances: { value: chances }, between: { value: 1 }, clock: { value: 0 }, jitter: { value: 0 }, dense: { value: 1 }, drag: { value: 0 }, calm: { value: 1 }, steps: { value: 88 }, coal: { value: 0 }, pale: { value: 0 }, gray: { value: 0 }, lump: { value: 1 }, lumps: { value: lumps }, phase: { value: 0 }, spell: { value: 2 }, finer: { value: 1 }, dotAt: { value: 0.001 }, rolls: { value: 0 }, blink: { value: 0 }, thin: { value: new Vector4(1, 1, 1, 1) }, depth: { value: null }, eye: { value: new Vector3() }, fromEye: { value: new Matrix4() }, toBox: { value: new Matrix4() }, flashAt: { value: new Vector3() } };
    for (const k of ['sunBox', 'sunDepth', 'shadeSize', 'shadeEye', 'ndc', 'heatOn', 'warmth', 'blockBox', 'blockDepth', 'blockOn', 'blockTop', 'blockPlan', 'sunLight', 'skyLight', 'expose', 'lift', 'flash', 'flashLight']) u[k] = lit[k];
    const quad = (code) => new FullScreenQuad(new ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 spot; void main() { spot = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `${CELLS}\n${code}`, depthTest: false, depthWrite: false, blending: NoBlending }));
    this.passes = Object.fromEntries(Object.entries(PASSES).map(([k, code]) => [k, quad(code)]));
    this.march = quad(MARCH);
    this.marches = quad(MARCH); // one in front of the other
    Object.assign(this.marches.material, { transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: SrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: SrcAlphaFactor });
    // what is blown into it: balls, ragged and lumpy, cut into the layers they reach
    const g = new InstancedBufferGeometry(), a = (n) => new InstancedBufferAttribute(new Float32Array(SPLATS * n), n).setUsage(DynamicDrawUsage);
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [k, n] of [['ball', 4], ['layer', 1], ['gust', 4], ['load', 4]]) g.setAttribute(k, a(n));
    g.instanceCount = 0;
    this.balls = new Mesh(g, null);
    this.balls.frustumCulled = false;
    const splat = (what, how) => new ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneFactor,
      vertexShader: /* glsl */`${GRID} attribute vec4 ball, gust, load; attribute float layer; varying vec3 off, seed; varying vec4 give; varying float stir;
        void main() {
          vec2 r = ball.w * 2. / cell.xz, p = clamp(ball.xz + position.xy * r, vec2(0.), N.xz); off = vec3((p.x - ball.x) * cell.x, (layer + .5 - ball.y) * cell.y, (p.y - ball.z) * cell.z) / ball.w; give = ${what};
          seed = 61. * fract(ball.xyz * vec3(.37, .73, .59)); stir = .5 * length(gust.xyz) + .35 * gust.w * ball.w; gl_Position = vec4(sheet(p, layer) * 2. - 1., 0., 1.);
        }`,
      fragmentShader: /* glsl */`uniform highp sampler3D chances; varying vec3 off, seed; varying vec4 give; varying float stir;
        vec4 grains(vec3 p) { vec3 i = floor(p), f = p - i; return textureLod(chances, (i + f * f * (3. - 2. * f) + .5) / 128., 0.) - .5; }
        void main() { vec4 a = grains(off * .9 + seed), b = grains(off * 2.3 + seed.zxy); ${how} }` });
    this.gusts = splat('gust', 'gl_FragColor = (give + vec4(stir * (a.yzx + b.yzx), 0.)) * exp(-2. * dot(off, off));'); // air never goes just straight
    this.loads = splat('load', 'vec3 o = off + 1.3 * a.xyz + .7 * b.xyz; gl_FragColor = give * 1.2 * exp(-2.1 * dot(o, o)) * max(0., 1. + 2.2 * a.w + 1.8 * b.w);'); // no puff is round: noise bends it, and makes it lumpy
    this.camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.clear();
  }

  #to(target, pass) { this.renderer.setRenderTarget(target); this.passes[pass].render(this.renderer); }

  #ends() { this.#to(this.rowed, 'rows'); this.#to(this.thick, 'slices'); this.#to(this.span, 'ends'); }

  /** Has the graphics card translate everything before it is needed. */
  warm() { const was = this.renderer.getRenderTarget(); this.place([0, 0, 0], 40, 40); this.add([0, 2, 0], 2, { dust: 0.01 }); this.#step(); this.#to(this.shine, 'shine'); this.#ends(); this.#leave(); this.box = null; this.clear(); this.renderer.setRenderTarget(was); }

  /** Nothing is in the air anymore, anywhere. */
  clear() { this.#spare.push(...this.old); this.old = []; this.#wipe(); }

  /** Is there anything to see? */
  get shows() { return this.on || this.old.length > 0; }

  /** What hangs in the air stays there, and the box is free for somewhere else. From then on it only drifts along with the wind, comes to rest, and fades. */
  #leave() {
    const { u, old } = this;
    if (!this.box || !this.on || this.#clock > this.live - 12) return; // nearly nothing is left of it
    const one = this.#spare.pop() ?? { dust: this.#sheet(), wind: this.#sheet(), shine: this.#sheet(), span: this.#small(2, 1) };
    [one.dust, this.dust[1]] = [this.dust[1], one.dust];
    [one.wind, this.wind[0]] = [this.wind[0], one.wind];
    [one.shine, this.shine] = [this.shine, one.shine];
    [one.span, this.span] = [this.span, one.span];
    u.shine.value = this.shine.texture;
    old.push(Object.assign(one, { corner: u.corner.value.clone(), cell: u.cell.value.clone(), dense: u.dense.value, from: this.#clock, breeze: u.breeze.value.clone(), coal: this.coal, since: this.#since, finer: this.finer, rolls: this.#rolls }));
    if (old.length > KEEPS) this.#spare.push(old.shift());
  }

  #wipe() {
    const { renderer } = this, was = renderer.getRenderTarget();
    renderer.setClearColor(0, 0);
    for (const t of [...this.wind, ...this.dust, ...this.push, this.more, this.spin]) { renderer.setRenderTarget(t); renderer.clear(); }
    renderer.setClearColor(0xffffff, 1);
    renderer.setRenderTarget(this.shine);
    renderer.clear();
    renderer.setClearColor(0, 1);
    renderer.setRenderTarget(was);
    this.#n = this.#pushed = this.#dusted = 0;
    this.live = this.#owed = 0;
    this.fed = this.fuel = this.loft = this.brisk = this.coal = 0;
    this.finer = 1;
    this.on = this.oil = false;
  }

  /** Puts the box somewhere: [x, y, z] the middle of its floor, half: how far it reaches to the sides, high: how high it is. ground(x, z): how high the ground is there. */
  place([x, y, z], half, high, ground = null) {
    const { cell, corner } = this.u;
    this.#leave();
    this.box = { x, y, z, half, high };
    corner.value.set(x - half, y - 2, z - half);
    cell.value.set(2 * half / NX, (high + 2) / NY, 2 * half / NZ);
    this.u.dense.value = Math.min(1, 32 / half); // one sees farther into a large cloud, or it would look like a solid lump
    this.under(ground);
    this.#wipe();
  }

  /** The ground in the box. */
  under(ground) {
    const { cell: { value: c }, corner: { value: o } } = this.u, d = this.heights.image.data;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const h = ground?.(o.x + (i + 0.5) * c.x, o.z + (j + 0.5) * c.z) ?? this.box.y; d[j * NX + i] = Math.max(0, (h > -1e5 ? h : this.box.y) - o.y); }
    this.heights.needsUpdate = true;
  }

  /** Somewhere in the box the ground is lower now, less than r from a spot. high(x, z): how high, or null where it is as before. */
  sink(x, z, r, high) {
    if (!this.box) return;
    const { cell: { value: c }, corner: { value: o } } = this.u, d = this.heights.image.data, col = (v, m, s, n) => Math.max(0, Math.min(n - 1, Math.floor((v - m) / s)));
    for (let j = col(z - r, o.z, c.z, NZ); j <= col(z + r, o.z, c.z, NZ); j++) for (let i = col(x - r, o.x, c.x, NX); i <= col(x + r, o.x, c.x, NX); i++) { const h = high(o.x + (i + 0.5) * c.x, o.z + (j + 0.5) * c.z); if (h !== null) d[j * NX + i] = Math.max(0, h - o.y); }
    this.heights.needsUpdate = true;
  }

  /** The wind, in meters per second to the east and to the south. Down between the houses there is less of it than on the mast of the airport, and never none at all. */
  blows([u, w]) { const l = Math.hypot(u, w), k = 0.55 * Math.min(l, 11) / (l || 1); this.u.breeze.value.set(l > 1.5 ? k * u : 1, 0, l > 1.5 ? k * w : 0.5); }

  /** The smallest ball it can blow in, in meters. */
  get finest() { const { value: c } = this.u.cell; return 0.9 * Math.max(c.x, c.y); }

  /** Is a spot inside the box? */
  holds(x, y, z) { const b = this.box; return Boolean(b) && Math.abs(x - b.x) < b.half * 0.94 && Math.abs(z - b.z) < b.half * 0.94 && y < b.y + b.high * 0.96 && y > b.y - 3; }

  /** Blows something in: a soft ball of radius r at x, y, z. v: how much faster the air gets there, swell: how fast it spreads, dust and soot: how thick, heat: how hot, tone: 0 gray, 0.42 the color of earth, 1 brick red, 2 white as spray. free: somebody knows how much air it really is, and it does not count toward what all the others may push. */
  add([x, y, z], r, { v = null, swell = 0, dust = 0, soot = 0, heat = 0, tone = 0, free = false }) {
    if (!this.holds(x, y, z)) return false;
    if (swell && swell < 20 && !free && (this.#pushed += swell * r ** 3) > 500) swell = 0;
    if (dust && !soot && !heat && (this.#dusted += dust * r ** 3) > 160 && Math.random() > 0.1) return true;
    const { cell: { value: c }, corner: { value: o } } = this.u, a = this.balls.geometry.attributes, least = 0.9 * Math.max(c.x, c.y);
    if (r < least) { const k = (r / least) ** 2; r = least; dust *= k; soot *= k; heat *= k ** 0.5; swell *= k ** 1.5; v = v && v.map((x) => x * k ** 0.75); } // a small puff in a coarse box is a thin one, and it pushes as little air as before: or a gas stove blows up a balloon as large as the box
    const X = (x - o.x) / c.x, Y = (y - o.y) / c.y, Z = (z - o.z) / c.z, k = r * 1.8 / c.y;
    for (let l = Math.max(0, Math.floor(Y - k)); l <= Math.min(NY - 1, Math.floor(Y + k)); l++) {
      if (this.#n >= SPLATS) return true;
      const i = this.#n++;
      a.ball.setXYZW(i, X, Y, Z, r);
      a.layer.setX(i, l);
      a.gust.setXYZW(i, v ? v[0] : 0, v ? v[1] : 0, v ? v[2] : 0, swell);
      a.load.setXYZW(i, dust, soot, heat, (tone > 1 ? 1 - tone : tone) * dust); // white lies on the other side of gray: spray that mixes with dust must not turn into brick on the way
    }
    return true;
  }

  #step() {
    const { renderer, u, wind, dust, push } = this, auto = renderer.autoClear;
    u.wild.value = this.wild;
    u.cool.value = (1 - 0.64 * Math.min(1, this.fuel)) * (1 + 15 * this.brisk);
    u.loft.value = this.loft;
    u.pale.value = this.coal > 0.02 ? 0.3 * Math.max(0, Math.min(1, (this.#since - 1.2) / 2)) * (1 - Math.min(1, this.fuel)) : 0;
    renderer.autoClear = false;
    if (this.#n) {
      const g = this.balls.geometry;
      for (const k of ['ball', 'layer', 'gust', 'load']) { const a = g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.#n * a.itemSize); a.needsUpdate = true; }
      g.instanceCount = this.#n;
      for (const [m, t] of [[this.gusts, wind[0]], [this.loads, dust[1]]]) { this.balls.material = m; renderer.setRenderTarget(t); renderer.render(this.balls, this.camera); }
      this.#n = 0;
    }
    this.#pushed = this.#dusted = 0;
    u.wind.value = wind[0].texture;
    u.dust.value = dust[1].texture;
    this.#to(this.spin, 'curl');
    u.spin.value = this.spin.texture;
    this.#to(wind[1], 'blow');
    u.wind.value = wind[1].texture;
    this.#to(this.more, 'gather');
    u.more.value = this.more.texture;
    for (let i = 0; i < ROUNDS; i++) { u.push.value = push[i & 1].texture; this.#to(push[1 - (i & 1)], 'press'); } // it begins with what it was a step ago
    u.push.value = push[ROUNDS & 1].texture;
    this.#to(wind[0], 'even');
    u.wind.value = wind[0].texture;
    this.#to(wind[1], 'carry'); // borrowed: a sheet with room for four numbers
    u.moved.value = wind[1].texture;
    this.#to(dust[0], 'sharpen');
    this.dust.reverse(); // what was new is old now
    renderer.autoClear = auto;
  }

  /** Lets time pass. dt: seconds of the smashing. frame: the matrix of its frame. */
  tick(dt, clock, frame) {
    const { u } = this;
    this.#clock = clock;
    if (this.old.length) { const gone = this.old.filter((o) => !(clock >= o.from && clock < o.from + STAYS)); if (gone.length) { this.#spare.push(...gone); this.old = this.old.filter((o) => !gone.includes(o)); } }
    if (this.#n) { this.live = clock + 45; this.on = true; }
    if (!this.shows) return;
    this.matrix.copy(frame);
    u.toBox.value.copy(frame).invert();
    u.clock.value = clock;
    if (this.on && clock > this.live) this.#wipe();
    if (!this.on) return;
    u.flashAt.value.set(u.flash.value.x, u.flash.value.y, u.flash.value.z).applyMatrix4(u.toBox.value);
    if (u.sunLight.value.y > 0) u.sunWay.value.copy(this.light.uniforms.airSun.value).transformDirection(u.toBox.value); else u.sunWay.value.set(0, -1, 0);
    this.#owed = Math.min(this.#owed + dt, 2.5 * STEP);
    const was = this.renderer.getRenderTarget();
    let went = 0;
    const spell = u.spell.value = 2 - 1.35 * Math.min(1, Math.max(1.3 * this.wild, this.fuel)); // where it is all in a whirl, no pattern lasts long
    this.#phase = (this.#phase + dt / spell) % 1;
    u.phase.value = this.#phase;
    while (this.#owed >= STEP) { this.#owed -= STEP; this.fan?.(STEP); this.#step(); this.loft *= Math.exp(-STEP / 11); this.wild = this.wild > 0.02 ? this.wild * Math.exp(-STEP / 0.7) : 0; this.fuel = this.oil || clock < this.fed ? 1 : this.fuel > 0.02 ? this.fuel * Math.exp(-STEP / 1.6) : 0; this.brisk *= Math.exp(-STEP / 0.22); this.coal *= Math.exp(-STEP / 20); this.#since += STEP; went++; }
    if (went) { this.#soot(this); u.dust.value = this.dust[1].texture; this.#to(this.shine, 'shine'); u.wind.value = this.wind[0].texture; this.#ends(); }
    this.renderer.setRenderTarget(was);
    u.between.value = this.#owed / STEP;
    u.clock.value = clock;
  }

  /** How much of its fire is a ball of gas that rolls up, 0 to 1, and not flames over something that burns. */
  get #rolls() { return Math.min(1, Math.max(this.oil ? 0.35 : 1.6 * this.fuel, 2 * this.wild)); }

  /** How black the soot of this cloud is, and how thick. */
  #soot({ coal }) { const { u } = this; u.coal.value = coal; u.lump.value = 1 + coal * (Math.max(1, 0.62 / u.dense.value) - 1); }

  /** Real explosives go off in it. */
  blast() { this.wild = this.brisk = this.coal = 1; this.#since = 0; }

  /** Paints it into a small picture. depth: how far away everything else is. second: the same moment once more, for the other eye: the grain has to be the same. */
  draw(target, camera, depth, second = false) {
    const { u, renderer, old } = this, now = () => { u.older.value = this.dust[0].texture; u.dust.value = this.dust[1].texture; u.wind.value = this.wind[0].texture; u.shine.value = this.shine.texture; u.span.value = this.span.texture; }, fine = this.few ? 60 : 88;
    u.depth.value = depth;
    u.steps.value = fine;
    u.dotAt.value = 2 / (camera.projectionMatrix.elements[5] * target.height);
    u.blink.value = this.blink;
    u.finer.value = this.finer;
    u.rolls.value = this.#rolls;
    this.#soot(this);
    u.gray.value = 0;
    now();
    u.eye.value.setFromMatrixPosition(camera.matrixWorld);
    u.fromEye.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    u.jitter.value = this.still ? 0 : (this.#frame = (this.#frame + (second ? 0 : 1)) % 64) * 0.61803399 % 1;
    renderer.setRenderTarget(target);
    if (!old.length) { this.march.render(renderer); return; }
    // several, from the farthest to the closest. The one where something happens right now is one of them
    const eye = _v.copy(u.eye.value).applyMatrix4(u.toBox.value), { corner, cell, dense, between, drag, calm, thin, steps } = u, mine = { corner: corner.value.clone(), cell: cell.value.clone(), dense: dense.value, between: between.value }, lens = camera.projectionMatrix.elements[5] * target.height / 2, auto = renderer.autoClear;
    let all = old.map((o) => { const t = this.#clock - o.from, g = 1 + 0.35 * (1 - Math.exp(-t / 16)), goes = o.breeze.clone().multiplyScalar(t), half = 0.5 * NX * o.cell.x, at = new Vector3(o.corner.x + half, o.corner.y, o.corner.z + half).add(goes); return { o, t, g, at, half: half * g, far: Math.max(1, at.distanceTo(eye)) }; });
    if (this.few && all.length > 4) all = all.sort((a, b) => b.half / b.far - a.half / a.far).slice(0, 4);
    if (this.on && this.box) { const b = this.box; all.push({ o: null, far: Math.hypot(b.x - eye.x, b.y - eye.y, b.z - eye.z) }); }
    renderer.autoClear = false;
    renderer.setClearColor(0, 1);
    renderer.clear();
    for (const { o, t, g, at, half, far } of all.sort((a, b) => b.far - a.far)) {
      if (o) {
        u.older.value = u.dust.value = o.dust.texture;
        u.wind.value = o.wind.texture;
        u.shine.value = o.shine.texture;
        u.span.value = o.span.texture;
        cell.value.copy(o.cell).multiplyScalar(g);
        corner.value.set(at.x - half, at.y, at.z - half);
        const less = 1 / (g * g);
        thin.value.set(less * Math.exp(-0.115 * t), less * Math.exp(-0.075 * t), Math.exp(-1.5 * t), less * Math.exp(-0.115 * t)).multiplyScalar(Math.min(1, (STAYS - t) / 6));
        dense.value = o.dense;
        u.finer.value = o.finer;
        u.rolls.value = o.rolls;
        this.#soot(o);
        u.gray.value = o.coal * (1 - Math.exp(-0.3 * Math.max(0, t - Math.max(0, 2 - o.since))));
        between.value = 1;
        drag.value = (1 - Math.exp(-DRAG * t)) / DRAG;
        calm.value = Math.exp(-DRAG * t);
        steps.value = Math.max(28, Math.min(fine, 0.35 * lens * half / far));
      } else { now(); u.gray.value = 0; corner.value.copy(mine.corner); cell.value.copy(mine.cell); dense.value = mine.dense; u.finer.value = this.finer; u.rolls.value = this.#rolls; this.#soot(this); between.value = mine.between; drag.value = 0; calm.value = 1; thin.value.set(1, 1, 1, 1); steps.value = fine; }
      renderer.setRenderTarget(target); // so that the same material gets the other numbers
      this.marches.render(renderer);
    }
    now();
    u.finer.value = this.finer;
    u.rolls.value = this.#rolls;
    corner.value.copy(mine.corner); cell.value.copy(mine.cell); dense.value = mine.dense; between.value = mine.between; drag.value = 0; calm.value = 1; thin.value.set(1, 1, 1, 1);
    renderer.autoClear = auto;
  }
}
