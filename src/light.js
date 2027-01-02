// Light on Google's 3D world. Its pictures were taken on a sunny day, so sun, shade and blue haze are baked into them. For every spot this
// works out how much light it had back then (where the sun stood, what stood in its way, which way the surface faces), takes that light out,
// and puts in the light of the time that is shown. Shadows come from the real shapes of buildings and trees, for both suns.
import { BufferAttribute, BufferGeometry, DataTexture, DepthTexture, DoubleSide, FloatType, LessEqualCompare, LinearFilter, Matrix4, Mesh, HalfFloatType, LinearMipmapLinearFilter, NearestFilter, OrthographicCamera, PerspectiveCamera, RedFormat, ShaderChunk, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { AIR_PARS, SH, direction } from './air.js';
import { CORNER } from './corners.js';
import { DEVELOP } from './develop.js';
import { chances } from './blocks.js';
import { GAP } from './gap.js';
import { WARM, heatUniforms } from './heat.js';
import { GLOW, Glow } from './glow.js';
import { GREENS } from './canopy.js';
import { COURSES, PAINT } from './facade.js';
import { SNOW, snowUniforms } from './snow.js';

const WHITE = [0.94, 1.03, 0.95]; // Google's cameras see a little too much red and blue there
const VEIL = [0.0072, 0.0148, 0.0375]; // the blue haze between the airplane and the ground, as it lies over the pictures around Albany
const TOP = 1024, HALF = [64, 240, 1000, 5000], WAIT = [90, 160, 400, 900], UP = 3500; // four maps of the shadows, fine near the drone, coarse far away
const _v = new Vector3(), _x = new Vector3(), _y = new Vector3(), _z = new Vector3(), _m = new Matrix4();

/** So many places at once can be without power. */
export const OUTAGES = 8;
/** Windows with somebody at home, on the map without Google (Google's pictures say nothing about windows). `windows`: what share of them is lit, or less than 0 where there are none. Which dots of a wall are a window, and
 *  which one, stands in the fourth channel of its picture (facade.js). pane.x: 1 on such a wall, .5 on what is painted without windows, pane.y: a number of its own for every piece of it. */
const SHINING = /* glsl */`
  flat varying vec2 pane; uniform float windows; uniform vec4 outages[${OUTAGES}]; // x, z and how far around it the power is gone, and for how many seconds
  float paneDice(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
  /** at a distance nobody can tell one window from the next: then fields of them, and the farther away the larger they are, or it would flicker */
  float paneField(vec2 cell, float size) { float h = paneDice(vec3(floor(cell / size) + 211.3, size * 3.7)), many = size * size; return mix(step(h, windows), windows * (.35 + 1.3 * h), clamp((many - 1.) / 12., 0., 1.)); }
  vec3 shining(vec3 p, vec3 n, float foot, float meters) {
    float power = 1.;
    for (int i = 0; i < ${OUTAGES}; i++) { vec4 o = outages[i]; if (o.z <= 0.) break; if (distance(p.xz, o.xy) < o.z) { float s = o.w - .25 * pane.y; power = min(power, s > .7 ? 0. : s < 0. ? 1. : .7 * step(.1, sin(s * 61. + pane.y * 40.))); } }
    if (power <= 0.) return vec3(0.);
    if (1. - PIC(at).a > .95) return vec3(1., .95, .86) * 1.5 * power * smoothstep(0., .1, windows); /* the ceiling of a gas station */
    float close = 1. - smoothstep(.7, 1.8, foot), got = 0., tone = paneDice(vec3(floor(p.xz / 41.) + 90.5, 3.)), high = p.y / 3.3;
    if (close > 0.) {
      float v = (1. - texelFetch(map, ivec3(clamp(ivec2(at * 512.), 0, 511), int(layer)), 0).a) * 255.;
      if (v > 94.) {
        float h = paneDice(vec3(floor((v - 100.) / 12. + .5) * 17.3 + 3.1, 1.3, pane.y * 733.1));
        got += close * step(h, windows) * (.3 + .7 * fract(h * 91.7)) * (.5 + 1.5 * sqrt(dot(PIC(at).rgb, vec3(.3, .5, .2)))); /* a blind glows, behind clear glass there is a room */ tone = mix(tone, fract(h * 37.9), .55);
      }
    }
    if (close < 1.) {
      vec2 way0 = normalize(vec2(-n.z, n.x) + 1e-5), cell = vec2(dot(p.xz, way0) / 3.2, high); float l = max(0., log2(max(meters * 1.7 / 3.2, 1e-3))), k = floor(l);
      got += (1. - close) * min(1., max(0., .95 - PIC(at).a) * 1.6) * mix(paneField(cell, exp2(k)), paneField(cell, exp2(k + 1.)), l - k) * .75;
    }
    return got * power * mix(vec3(1., .57, .24), mix(vec3(1., .74, .43), vec3(.92, .96, 1.), smoothstep(.72, .95, tone)), smoothstep(.15, .7, tone));
  }`;

export const VERTEX = /* glsl */`
  #include <common>
  attribute vec4 facing; // which way it faces, and how crumpled it is
  varying vec2 at; varying vec3 way; varying vec4 face;
  #ifdef STACK
  flat varying float layer; // which one of the stack, or -1
  flat varying vec2 pane; uniform float windows;
  #endif
  #ifdef FADE
  flat varying float fade; uniform highp sampler2D fades;
  #endif
  #ifdef CAST
  uniform float bald;
  #endif
  #ifdef USE_BATCHING
  ${CORNER}
  #endif
  void main() {
    vec3 p; vec4 f; int id = -1;
    #ifdef USE_BATCHING
      id = corner(p, at, f);
    #else
      mat4 m = modelMatrix;
      #ifdef USE_INSTANCING
      m = m * instanceMatrix;
      #endif
      p = (m * vec4(position, 1.)).xyz; at = uv; f = vec4(mat3(m) * facing.xyz, facing.w);
    #endif
    #ifdef STACK
    layer = float(id); pane = vec2(0.);
    #ifdef USE_BATCHING
    if (windows >= 0. && f.w > .02 && f.w < .1) { pane = vec2(abs(f.w - .04) < .01 ? 1. : f.w > .05 ? .65 : .5, float((cornerRaw.x * 1664525u ^ cornerRaw.y * 1013904223u) >> 12 & 65535u) / 65536.); f.w = 0.; } // painted by the program, see WALL in shells.js. .65: the trunk of a tree
    else if (windows >= 0. && f.w < -.02 && f.w > -.1) pane.x = .1; // a roof with the color of the photo
    #endif
    #endif
    #ifdef FADE
    fade = id < 0 ? 1. : texelFetch(fades, ivec2(id, 0), 0).r;
    #endif
    way = p - cameraPosition;
    face = vec4(f.xyz, max(0., f.w));
    gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * way, 1.); // from the eye on, so nothing trembles close up
    #ifdef CAST
    if (f.w < -.5 || (bald > .5 && f.w > .05)) gl_Position = vec4(2., 2., 2., 1.); // Google makes ribbons out of cables: no shadow from those. bald: without the trees of the map without Google, see raw() in terrain.js
    #endif
  }`;

export { DEVELOP };

/** 1: the sun reaches this spot, or how much of what lies around it, in meters. Every map is softly taken over by the next, coarser one, by how far a spot is from
 *  the eye and not by where a map happens to end, so there is no edge that moves along with the drone. */
export const OPEN = /* glsl */`
  const float HALVES[4] = float[4](${HALF.map((h) => h.toFixed(1)).join(', ')});
  uniform float shadeSize; uniform vec3 shadeEye; // how many pixels a map has along a side, and where one looks from
  float tap(sampler2DShadow m, mat4 box, int i, vec3 p, vec3 n, float slope, float around) {
    float t = 2. * HALVES[i] / shadeSize, wide = max(1.4, around / t) / shadeSize; vec3 q = (box * vec4(p + n * t * (1. + 1.5 * slope), 1.)).xyz; vec2 o = vec2(i & 1, i >> 1), e = vec2(1. / shadeSize);
    #define TAP(x, y) texture(m, vec3((clamp(q.xy + vec2(x, y) * wide, e, 1. - e) + o) * .5, q.z))
    return (TAP(-1., -1.) + TAP(1., -1.) + TAP(-1., 1.) + TAP(1., 1.) + 2. * (TAP(0., -1.) + TAP(-1., 0.) + TAP(1., 0.) + TAP(0., 1.)) + 4. * TAP(0., 0.)) / 16.;
  }
  float open(sampler2DShadow m, mat4 box[4], vec3 p, vec3 n, float slope, float around) {
    float far = distance(p, shadeEye), got = 0., left = 1.;
    for (int i = around > 0. ? 1 : 0; i < 4; i++) {
      float w = 1. - smoothstep(.5, .66, far / HALVES[i]);
      if (w <= 0.) continue; // never "if (w > 0.) look": Windows makes that one straight line, and asks all four maps for every pixel, needed or not. A continue is a real way out
      got += left * w * tap(m, box[i], i, p, n, slope, around);
      left *= 1. - w;
      if (left <= .002) break; // on Windows only a loop that can end early makes the lookup work without derivatives
    }
    return got + left;
  }
  /** The same for something flat on the ground that is not quite where the ground is: the lower the sun, the farther up one has to ask, or the ground throws shadows on itself. */
  float openAbove(sampler2DShadow m, mat4 box[4], vec3 p, vec3 n, vec3 sun) { float t = max(dot(n, sun), .1); return open(m, box, p + n * .06, n, min(3., sqrt(max(0., 1. - t * t)) / t), 0.); }`;

/** The light of a fire or an explosion: where it is and how big, and how bright. */
export const FLASH = /* glsl */`
  uniform vec4 flash; uniform vec3 flashLight;
  vec3 flashed(vec3 p, vec3 n) { if (flashLight.r <= 0.) return vec3(0.); vec3 d = flash.xyz - p; float l = dot(d, d); return flashLight * max(0., .12 + .88 * dot(n, d) / sqrt(l + .01)) * flash.w * flash.w / (l + flash.w * flash.w); }`;

/** What an explosion or a house that came down leaves behind: a burnt spot, blackest in the middle and drawn outward in rays, a gray one full of dust, or white foam on a lake. */
const MARKS = 8;
export const STAINS = /* glsl */`
  uniform vec4 marks[${MARKS}], markBall; uniform float soots[${MARKS}], marked, cooling; uniform vec4 lake; // where and how wide, how strong (burnt above 0, dusty below, foam from -1 on down, wet from 1 on up), how many there are, and how hot the burnt ones still are
  bool touched(vec3 p) { return marked > .5 && distance(p, markBall.xyz) < markBall.w; } // is it near any of them at all
  vec3 stains(vec3 p, vec3 n) { // how black it is, how dusty, and how much foam there is, or, below 0, how wet it is
    vec3 all = vec3(0.); float wet0 = 0.;
    for (int i = 0; i < ${MARKS}; i++) { // rim0: rays and dust reach farther than the circle in some directions, and nothing may end there as if it were cut
      if (float(i) >= marked) break;
      vec3 d = p - marks[i].xyz; float l = length(d), r = l / marks[i].w, a = soots[i]; if (r > 1. || a == 0.) continue;
      d /= l + .01; float flat0 = smoothstep(.45, .8, n.y), rim0 = smoothstep(1., .76, r), most0 = abs(a) * rim0;
      if (a > 0. ? a <= 1. && most0 <= all.x : a > -1. && most0 * 1.15 <= all.y) continue; // it is that dark or that dusty already
      float here0 = min(r, 0.), fine = snowGrain(p * .9 + here0) * .6 + snowGrain(p * 2.7 + here0) * .4; // here0 is always nothing, but Windows does not know that: it would work this out beforehand for every pixel, also where nothing ever burned
      if (a > 1.) { wet0 = max(wet0, (a - 1.) * smoothstep(1., .72, r + .34 * (fine - .5)) * flat0); continue; }
      if (a > 0.) all.x = max(all.x, a * rim0 * smoothstep(1., .3, r * (.52 + .85 * snowGrain(d * 6.5 + float(i) * 9.)) + .5 * (fine - .5)) * mix(.3 + .5 * max(0., dot(n, -d)), 1., flat0));
      else if (a > -1.) all.y = max(all.y, -a * rim0 * smoothstep(1., .3, r + .7 * (fine - .5)) * mix(.3, 1., flat0) * (.65 + .5 * snowGrain(p * 6.1)));
      else all.z = max(all.z, (-1. - a) * rim0 * smoothstep(.12, .62, 1. - r + 1.1 * (fine - .5) + .5 * (snowGrain(p * 5.3) - .5))); // more and more holes toward its rim
    }
    if (all.z == 0.) all.z = -wet0;
    return min(all, vec3(1.));
  }
  vec3 stained(vec3 c, vec3 s, float unit) { c *= 1. - .52 * max(0., -s.z); return mix(mix(mix(c, vec3(.33, .31, .28) * unit, .80 * s.y), vec3(.016, .014, .013) * unit, .95 * s.x), vec3(.70, .74, .76) * unit, .94 * max(0., s.z)); }`; // unit: what white is in the numbers of that material

/** The drone's own lamp, a round cone of light: where it is, which way it shines, how bright, and the cosines of where it ends and where it is full. */
export const LAMP = /* glsl */`
  uniform vec4 lampAt; uniform vec3 lampWay, lampLight; // lampAt.w: the cosine of half its width
  vec3 lit0(vec3 p, vec3 n) { if (lampLight.r <= 0.) return vec3(0.); vec3 d = lampAt.xyz - p; float l = dot(d, d) + .5; d /= sqrt(l); float in0 = smoothstep(lampAt.w, mix(lampAt.w, 1., .35), dot(-d, lampWay)); return lampLight * in0 * max(0., .06 + .94 * dot(n, d)) * 900. / (l + 60.); }`;

/** What is built and smashed has a shadow map of its own, new for every picture. Google's pictures know nothing of these things, so their shade is kept apart.
 *  A second map from straight above says how high things stand: next to them and under them less of the sky is seen. */
export const BLOCKS = /* glsl */`
  uniform mat4 blockBox; uniform highp sampler2DShadow blockDepth; uniform float blockOn; // 0, or the size of one pixel of the map in meters
  uniform sampler2D blockTop; uniform vec4 blockPlan; // x and z of the corner, 1 / its size or 0, the height it counts from
  float blocks(vec3 p, vec3 n, float slope) {
    if (blockOn == 0.) return 1.;
    vec3 q = (blockBox * vec4(p + n * blockOn * (1.2 + 1.5 * slope), 1.)).xyz, e = abs(q - .5);
    if (max(e.x, max(e.y, e.z)) > .495) return 1.;
    float s = 0., wide = 1.3 / shadeSize;
    #define TAP2(x, y) texture(blockDepth, vec3(q.xy + vec2(x, y) * wide + k1, q.z))
    for (int k = 0; k < 2; k++) { if (k > 0) break; float k1 = float(k); s = TAP2(-1., -1.) + TAP2(1., -1.) + TAP2(-1., 1.) + TAP2(1., 1.) + 2. * (TAP2(0., -1.) + TAP2(-1., 0.) + TAP2(1., 0.) + TAP2(0., 1.)) + 4. * TAP2(0., 0.); } // once: on Windows a loop that can end early is what makes the lookup work without derivatives. k1 is 0, and keeps Windows from doing all this beforehand, for every pixel
    return s / 16.;
  }
  float roomy(vec3 p, vec3 n) { // how much of the sky a spot sees past all that. In the map north is up, and z runs to the south
    if (blockPlan.z == 0.) return 1.;
    vec2 at = (p.xz + n.xz * .06 - blockPlan.xy) * blockPlan.z, e = abs(at - .5);
    if (max(e.x, e.y) > .47) return 1.;
    float y = max(0., p.y + n.y * .04 - blockPlan.w), shut = 0., all = 1e-3; // the map begins at the floor of the lowest one: a street that lies lower is no pit
    for (int i = 0; i < 12; i++) {
      float r = .25 + .3 * float(i), w; vec2 d = vec2(cos(2.4 * float(i)), sin(2.4 * float(i)));
      w = max(0., dot(n, normalize(vec3(d.x, .55, d.y))));
      float h = max(0., textureLod(blockTop, vec2(at.x + d.x * r * blockPlan.z, 1. - at.y - d.y * r * blockPlan.z), log2(1. + r * blockPlan.z * ${TOP}. * .7)).r - y);
      shut += w * h * h / (h * h + r * r); all += w;
    }
    return 1. - .88 * shut / all;
  }`;

/** Puts a camera straight above a square, north at the top. */
export function overhead(cam, mid, half, base) {
  cam.up.set(0, 0, -1);
  cam.left = cam.bottom = -half;
  cam.right = cam.top = half;
  cam.near = 1;
  cam.far = 900;
  cam.position.set(mid.x, base + 400, mid.z);
  cam.lookAt(mid.x, base, mid.z);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  return cam;
}

const FRAGMENT = /* glsl */`
  precision highp sampler2DArray; precision highp sampler2DShadow;
  varying vec2 at; varying vec3 way; varying vec4 face;
  #ifdef STACK
  flat varying float layer; uniform sampler2DArray map;
  #define PIC(uv) texture(map, vec3(uv, layer))
  #define SOFT(uv, b) texture(map, vec3(uv, layer), b)
  ${SHINING}
  #else
  uniform sampler2D map;
  #define PIC(uv) texture(map, uv)
  #define SOFT(uv, b) texture(map, uv, b)
  #endif
  #ifdef FADE
  flat varying float fade;
  #endif
  uniform vec3 veil, photoSun, photoSunLight, sunLight, photoSkyLight[9], skyLight[9];
  uniform mat4 sunBox[4], photoBox[4]; uniform sampler2DShadow sunDepth, photoDepth;
  uniform vec3 white; uniform float shadows, lift, expose; uniform vec4 drone;
  const vec3 LUMA = vec3(.2126, .7152, .0722);
  #ifdef LEAFY
  const vec3 GREENS[4] = vec3[4](${GREENS.map((c) => `vec3(${c.map((v) => ((0.8 * v / 255) ** 2.2).toFixed(4))})`)});
  #endif
  ${AIR_PARS} ${SH} ${DEVELOP}

  ${OPEN}
  ${BLOCKS}
  ${FLASH}
  ${LAMP}
  ${GLOW}
  ${GAP}
  #ifdef LEAFY
  #ifndef GAP
  uniform highp sampler3D chances;
  #endif
  float still(float v) { return 1. - smoothstep(.16, .42, v); } // how much of a grain one still sees: v, a dot of the picture as a part of it
  float seam(float f, float thick, float dot1) { float wide = max(thick, 1.4 * dot1), x = min(fract(f), 1. - fract(f)); return thick / wide * max(0., 1. - x / wide) * (1. - smoothstep(.3, .6, dot1)); } // lines at every whole number, thick: half of how wide they are. Thinner than a dot they get wider and fainter, or they would fall apart into dashes
  vec4 grains(vec3 p) { vec3 i = floor(p), f = p - i; return textureLod(chances, (i + f * f * (3. - 2. * f) + .5) / 128., 0.) - .5; } // four kinds of chance at once
  #endif
  ${WARM}
  ${SNOW}
  ${STAINS}
  #ifdef BARE
  uniform vec4 level; uniform float only, size; uniform highp sampler2D ground; layout(location = 1) out highp vec4 sunny1; // how much sun was on it, for who asks (portraits.js)
  #endif
  vec3 clean(vec3 c) { vec3 v = veil * (1. - smoothstep(.25, .9, dot(c, LUMA))), d = c - v; return .5 * (d + sqrt(d * d + .18 * v * v)) * mix(white, vec3(1.), smoothstep(.55, .95, max(c.r, max(c.g, c.b)))); }

  void main() {
    #ifdef FADE
    // a finer tile takes the place of a coarse one, or the other way around: grain by grain, and every pixel always has one of the two
    if (fade != 1.) { float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); if (fade < 1. ? n >= fade : n < fade - 1.) discard; }
    #endif
    if (opened(cameraPosition + way)) discard;
    // between the picture's own pixels: a curve through them instead of straight lines, so close things stay smooth and crisp
    vec2 px = at * 512., dx = dFdx(px), dy = dFdy(px); float near = 1. - smoothstep(.5, 1., max(dot(dx, dx), dot(dy, dy)));
    vec4 pic1 = PIC(at); vec3 c = pic1.rgb;
    if (near > 0.) {
      vec2 i = floor(px - .5) + .5, f = px - .5 - floor(px - .5), w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2;
      vec2 a = (i - 1.) / 512., b = (i + w2 / w12) / 512., d = (i + 2.) / 512.;
      vec3 s = PIC(vec2(b.x, a.y)).rgb * w12.x * w0.y + PIC(vec2(a.x, b.y)).rgb * w0.x * w12.y + PIC(b).rgb * w12.x * w12.y + PIC(vec2(d.x, b.y)).rgb * w3.x * w12.y + PIC(vec2(b.x, d.y)).rgb * w12.x * w3.y;
      c = mix(c, max(s / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y), vec3(0.)), near);
    }
    // what the program painted has the color of the thing itself, without haze and without light
    float drawn = 0., even = 0.; vec3 ink0 = c; // even: the map without Google. Its photos come from many airplanes, and nobody knows where the sun was: they count as lit from everywhere, and what shadow is in them stays
    #ifdef STACK
    drawn = step(.25, pane.x);
    #ifdef BARE
    even = step(0., windows);
    #elif defined(LEAFY)
    even = 1.; // known beforehand, so all that only Google's tiles need is left out
    #endif
    #endif
    // the blue haze between the airplane and the ground
    c = clean(c);
    #ifdef BARE
    vec3 seen0 = c;
    #endif
    // at the rim of a triangle the card goes on past its corners: what was between 0 and 1 there can be anything here, and one broken pixel would glow
    float wild = clamp(face.w, 0., 1.); vec3 n = dot(face.xyz, face.xyz) > 1e-4 ? normalize(face.xyz) : vec3(0., 1., 0.), p = cameraPosition + way;
    if (dot(n, way) > 0. && !gl_FrontFacing) n = -n;
    float tree = wild, leaf = (1. - drawn) * smoothstep(.36, .44, c.g / (c.r + c.g + c.b + 1e-4)), wrap = .45 * max(tree, .6 * leaf);
    // grass does not grow on walls: what is steep, smooth and green is a cable, which Google turns into a ribbon with the lawn behind it on it
    n = normalize(mix(n, vec3(0., 1., 0.), leaf * smoothstep(.9, .7, n.y) * smoothstep(.6, .35, tree)));
    // the light it had: was the sun on it? Its shape says so, and so does its color: shade is dark, and blue from the sky
    vec3 b = clean(SOFT(at, 2.).rgb);
    vec3 up0 = mix(n, vec3(0., 1., 0.), even); float toward = dot(up0, photoSun), hit = max(0., (toward + wrap) / (1. + wrap));
    vec3 sky = fromSky(photoSkyLight, up0), sun = photoSunLight * hit;
    float free = 1., around = 1., lit = 1.;
    if (even < .5) { // with a question mark and a colon Windows works out both sides every time, and the map without Google needs none of this
    if (shadows > 0.) { free = open(photoDepth, photoBox, p, n, min(3., sqrt(max(0., 1. - toward * toward)) / max(toward, .1)), 0.); around = open(photoDepth, photoBox, p, n, 1., 2.5) * smoothstep(0., .25, hit); }
    float bright = log2(dot(b, LUMA) / (.13 * sqrt(dot(sky + sun, LUMA) * dot(sky, LUMA)) / 3.14159265) + 1e-3), blue = log2((b.b + .004) / (b.r + .004));
    // deep in the sun or deep in the shade the shape is right; near the edge of a shadow, and in a tree, the color knows better. The weights are fitted to five places around Albany.
    float shape = free * smoothstep(0., .25, hit), sure = smoothstep(.7, 1., max(around, 1. - around));
    lit = 1. / (1. + exp(-1.4 * (mix(mix(2.4, 6.5, sure), 1.2, tree) * (shape - .5) + mix(.1, .25, tree) * bright + mix(2.8, 2.2, tree) * (mix(1., .7, tree) - blue))));
    }
    hit = mix(hit, max(hit, .55), tree);
    // shade gets its light from the blue sky, but also from the sunny ground next to it: how blue it was is read halfway from the spot itself
    float hue = mix(log2((c.b + .003) / (c.r + .003)), log2(sky.b / sky.r) + .35, .75); vec3 tint = vec3(exp2(-.5 * hue), .92, exp2(.5 * hue)); // measured on a roof and a street in Google's shade
    vec3 was = tint * dot(sky, LUMA) / dot(tint, LUMA) + photoSunLight * hit * lit;
    // the thing itself, without its light. In deep shade under trees the picture has no color left worth keeping: leaves get theirs back.
    c /= was; b /= was;
    float pale = dot(c, LUMA), red = b.r / (b.g + 1e-5), cool = b.b / (b.g + 1e-5), dim = 1. - smoothstep(.04, .075, dot(b, LUMA));
    leaf = smoothstep(.98, .86, red) * smoothstep(.98, .8, cool);
    tree *= dim * smoothstep(1.2, 1., red);
    c = mix(c, pale * vec3(.80, 1.10, .52), .85 * dim * max(tree * (1. - .75 * lit), leaf * (1. - lit) * .5));
    // nothing sends back more light than its kind can: a tree 7 of 100, a lawn 10, strong colors 25, white paint 80
    float top = max(b.r, max(b.g, b.b)), strong = smoothstep(.35, .65, 1. - min(b.r, min(b.g, b.b)) / (top + 1e-5));
    float most = mix(mix(.26, .080, strong), .032, leaf * smoothstep(.09, .06, dot(b, LUMA)));
    most = mix(most, .022, max(.9 * tree, wild * smoothstep(.9, .7, cool) * smoothstep(1.5, 1.25, red))); pale = dot(c, LUMA);
    c *= pale < most ? 1. : (most + most * .6 * (1. - exp(-(pale - most) / (most * .6)))) / pale;
    if (drawn > 0.) { c = mix(vec3(dot(ink0, LUMA)), ink0, ${PAINT.keep}) * vec3(${PAINT.tone.join()}); /* a camera set for daylight: white is white in the sun */ tree = leaf = wrap = lit = 0.; free = 1.; }
    #ifdef LEAFY
    // A crown is a few round shells with leaves painted on them. What makes it a tree: light and dark tufts, leaves, and an edge with gaps in it. Far away, where a tuft is smaller than a dot of the picture, it stays a ball.
    float foot1 = length(fwidth(p)), foot2 = sqrt(length(cross(dFdx(p), dFdy(p)))); vec3 wide1 = fwidth(p), green1 = GREENS[clamp(int(at.x * 512. / 56.), 0, 3)]; // see ROOM in plot.js
    if (wild > .97 && foot1 < .8) {
      vec3 q1 = p * vec3(1.05, 1.3, 1.05); float near1 = smoothstep(.8, .3, foot1), fine1 = smoothstep(.26, .09, foot1), leaf1 = smoothstep(.07, .025, foot1), tuft1 = snowGrain(q1);
      if (fine1 > 0.) { tuft1 = mix(tuft1, .55 * tuft1 + .45 * snowGrain(p * 3.1 + 17.), fine1); c = mix(c, mix(vec3(dot(green1, LUMA)), green1, .82) * vec3(.16, .172, .199), .8 * fine1); }
      if (leaf1 > 0.) tuft1 = mix(tuft1, .36 * tuft1 + .34 * snowGrain(p * 6.1 + 41.) + .3 * smoothstep(.2, .8, snowGrain(p * 13.7 + 5.)), leaf1);
      if (foot1 < .02) tuft1 += smoothstep(.02, .006, foot1) * (.55 * grains(p * 27. + 3.).r + .5 * grains(p * 61.).g); // single leaves
      tuft1 = mix(tuft1, clamp(.5 + (tuft1 - .5) * 1.6, 0., 1.), max(fine1, leaf1)); // several of them on top of each other are all gray
      float rim1 = -dot(n, normalize(way)); // below zero it already faces away: that would be a dark line around the tree
      #if LEAFY > 1
      if (rim1 < (.45 + 1.2 * (1. - snowGrain(p * .47 + 71.))) * (1. - tuft1) * near1) discard;
      #endif
      c *= mix(vec3(1.), mix(vec3(.2, .26, .3), vec3(1.78, 1.74, 1.38), tuft1 * (.45 + .55 * tuft1)), near1); // what is on top is young and yellow, and deep inside it is dark
      n = normalize(n + near1 * 1.15 * (vec3(snowGrain(q1 + 31.), .35 + snowGrain(q1 + 57.), snowGrain(q1 + 83.)) - .5) + leaf1 * .9 * (vec3(snowGrain(p * 8.1 + 3.), .5, snowGrain(p * 8.1 + 23.)) - .5));
    }
    for (int k1 = 0; k1 < 2; k1++) { if (k1 > 0 || abs(pane.x - .65) > .05 || foot1 > .1) break; // bark has furrows that run up the trunk. A loop, so Windows really skips it where there is none
      vec3 q1 = (p + min(float(k1), 0.)) * vec3(12., 1.9, 12.); float near1 = smoothstep(.1, .025, foot1), deep1 = smoothstep(.22, .74, .62 * snowGrain(q1) + .38 * snowGrain(q1 * 2.6 + 7.));
      c *= mix(1., mix(.42, 1.65, deep1), near1); n = normalize(n + near1 * (vec3(snowGrain(q1 + 31.), .5, snowGrain(q1 + 57.)) - .5)); }
    // A dot of the photo is half a foot wide. What is finer than that one only sees from close up, and there it is made up: tufts and blades of grass, the grain of asphalt, and courses of shingles. Each goes as soon as it gets smaller than two dots of the picture.
    for (int k2 = 0; k2 < 2; k2++) { if (k2 > 0 || wild > .02 || drawn > .5 || foot2 > .1 || n.y < .3 || heatOn > .5) break;
      vec3 q2 = p + min(float(k2), 0.); float pitch2 = sqrt(max(0., 1. - n.y * n.y)), slate2 = step(.05, pane.x) * step(.17, pitch2); vec4 w2 = 1. - smoothstep(vec4(.16), vec4(.42), foot2 * vec4(4.3, 13., 41., 120.)); // foot2: a dot seen from the side is long and narrow
      if (slate2 > .5) { // along the slope: every course five and a half inches, every tab a foot, none quite like the next
        vec2 side2 = vec2(-n.z, n.x) / pitch2; float row2 = q2.y / pitch2 / .142, id2 = floor(row2), tab2 = dot(q2.xz, side2) / .305 + .5 * mod(id2, 2.), high2 = wide1.y / pitch2 / .142, long2 = dot(wide1.xz, abs(side2)) / .305;
        vec4 own2 = texelFetch(chances, ivec3(vec3(floor(tab2), id2, 5.)) & 127, 0);
        c *= (1. + .46 * (own2.r - .5) * still(.5 * max(high2, long2))) * (1. - .55 * seam(row2, .09, high2)) * (1. - .35 * seam(tab2, .022, long2) * still(.5 * high2)) * (1. + .5 * w2.w * grains(q2 * 120.).r);
      } else {
        vec4 a2 = grains(q2 * vec3(4.3, 1., 4.3)), b2 = grains(q2 * 13. + 5.), c2 = grains(q2 * 41. + 9.), d2 = grains(q2 * 120. + 3.); float lawn2 = leaf * step(pane.x, .05);
        c *= exp2(dot(vec4(a2.r, b2.r, c2.r, d2.r) * w2, mix(vec4(.3, .3, .7, 1.1), vec4(1.1, 2.1, 2.9, 2.6), lawn2))) * mix(vec3(1.), vec3(1.16, 1.02, .74), clamp(lawn2 * (.5 * w2.y + 1.4 * b2.g * w2.y), 0., 1.));
        n = normalize(n + mix(.22, 1., lawn2) * (vec3(b2.b, 0., b2.a) * w2.y + vec3(c2.b, 0., c2.a) * w2.z));
      }
    }
    // and the same for walls: siding in boards, bricks with mortar between them, cut stone, sheet metal with ribs. Which it is stands in the picture, see COURSES in facade.js
    float glass1 = step(.75, pane.x) * clamp((.92 - pic1.a) * 2.6, 0., 1.);
    for (int k3 = 0; k3 < 2; k3++) { if (k3 > 0 || drawn < .5 || abs(pane.x - .65) < .05 || foot2 > .07 || abs(n.y) > .5 || heatOn > .5) break;
      vec3 q3 = p + min(float(k3), 0.); float made3 = (1. - texelFetch(map, ivec3(clamp(ivec2(at * 512.), 0, 511), int(layer)), 0).a) * 255.; vec2 side3 = normalize(vec2(-n.z, n.x) + 1e-5); float along3 = dot(q3.xz, side3), long3 = dot(wide1.xz, abs(side3));
      if (abs(made3 - ${COURSES.boards}.) < 1.5) c *= (1. - .6 * seam(q3.y / .127, .09, wide1.y / .127)) * (1. + .1 * (fract(q3.y / .127) - .5) * still(wide1.y / .127));
      else if (abs(made3 - ${COURSES.brick}.) < 1.5 || abs(made3 - ${COURSES.stone}.) < 1.5) { // a brick is eight inches long and two and two thirds high with its joint, a cut stone two feet and one
        bool brick3 = abs(made3 - ${COURSES.brick}.) < 1.5; vec2 size3 = brick3 ? vec2(.203, .0677) : vec2(.61, .305); float row3 = q3.y / size3.y, id3 = floor(row3), u3 = along3 / size3.x + .5 * mod(id3, 2.); vec2 dot3 = vec2(long3, wide1.y) / size3; vec4 own3 = texelFetch(chances, ivec3(vec3(floor(u3), id3, 9.)) & 127, 0);
        c *= (1. + (brick3 ? .55 : .2) * (own3.r - .5) * still(.5 * max(dot3.x, dot3.y))) * (1. + .35 * still(foot2 * 90.) * grains(q3 * 90.).r); c = mix(c, vec3(.088, .089, .092) * (brick3 ? 1. : .8), .85 * max(seam(row3, .007 / size3.y, dot3.y), seam(u3, .007 / size3.x, dot3.x) * still(.5 * dot3.y))); }
      else if (abs(made3 - ${COURSES.sheet}.) < 1.5) c *= 1. - .42 * seam(along3 / .305, .07, long3 / .305);
    }
    #endif
    #ifdef BARE
    if (only > 3.5) { if (!gl_FrontFacing) discard; gl_FragColor = layer < 0. ? vec4(0.) : vec4(sqrt(min(c * 3.14159265, vec3(1.))), max(1. - gl_FragCoord.z, .004)); sunny1 = vec4(layer < 0. ? 0. : hit * lit); return; }
    { float w = 1.; vec2 uv0 = vec2(gl_FragCoord.xy) / size; if (only > .5 && only < 1.5) { float y = texture(ground, uv0).r; w = y > 0. && abs(dot(p, level.xyz) + level.w + 5000. - y) < .45 ? 1. : 0.; } else if (only > 1.5 && only < 2.5) w = abs(n.y) < .55 ? 1. : 0.; gl_FragColor = layer < 0. ? vec4(0.) : vec4(only > .5 ? c * 3.14159265 : seen0, 1.) * w; return; } // trees keep the color of the photo: their light says more about them than about the sun
    #endif
    // the light it gets now
    float turned = dot(n, airSun), get = max(0., (turned + wrap) / (1. + wrap)), clear = 0.;
    if (get > 0. && sunLight.g > 0.) clear = shadows > 0. ? open(sunDepth, sunBox, p, n, min(3., sqrt(max(0., 1. - turned * turned)) / max(turned, .1)), 1.6 * step(.5, wild)) : 1.; // leaves let light through: soft shade in a tree
    clear = mix(smoothstep(.15, .85, clear), clear, step(.5, wild)); // the sun is small, so the edge of a shadow is sharper than its map
    if (drone.w > 0. && clear > 0.) { vec3 q = drone.xyz - p; float along = dot(q, airSun); clear *= along > 0. ? smoothstep(.06 + along * .003, .2 + along * .006, length(q - airSun * along)) : 1.; } // the drone's own shadow
    float same = (1. - drawn) * (1. - even) * smoothstep(.9994, .99996, dot(photoSun, airSun)); // under the sun of the pictures their own shadows stay as they are
    float calm = 0.;
    #ifdef GAP
    float freed = smoothstep(.55, .95, clear - free); same *= 1. - freed; // what threw this shadow is gone, so the sun gets here now
    calm = freed * smoothstep(.8, .4, abs(dot(p, lake.xyz) - lake.w)) * step(.9, n.y); get *= 1. - .76 * calm; // a lake mirrors the sky, in the shade as well: the sun changes less there
    #endif
    float built = sunLight.g > 0. ? blocks(p, n, min(3., sqrt(max(0., 1. - turned * turned)) / max(turned, .1))) : 1.;
    float sunny = mix(get * clear, hit * lit, same) * built, free0 = roomy(p, n), white0 = snowed(p, n, tree, wild); vec3 dirty0 = vec3(0.); if (touched(p)) dirty0 = stains(p, n);
    if (heatOn > .5) {
      float dark0 = clamp(1. - dot(c, LUMA) / .24, 0., 1.), warm0 = warm(sunny, dark0, max(tree, leaf), n.y, free0 * (1. - .5 * tree)) + dirty0.x * cooling;
      gl_FragColor = vec4(hidden(mix(warm0, warmth.x - 1.2 - .45 * warmth.z * free0 + 1.1 * snowGrain(p * 1.3), white0), length(way)), 0., 0., 1.); return;
    }
    if (white0 > 0.) { // blown into ripples, and grainy from close up
      float foot = length(fwidth(p)), near0 = smoothstep(.09, .02, foot), near1 = smoothstep(.02, .004, foot); vec3 q = vec3(p.x * 1.9 + p.z * .7, p.y, p.z * 1.9 - p.x * .7) * vec3(1., 1., .55);
      float g = snowGrain(p * 2.1) * .28; if (near0 > 0.) g += (snowGrain(q * 3.1) - .5) * .1 * near0 + (snowGrain(p * 17.) - .5) * .09 * near0 + (near1 > 0. ? (snowGrain(p * 61.) - .5) * .13 * near1 : 0.);
      c = mix(c, SNOWY * (.86 + g), white0); sunny = mix(sunny, get * clear * built, white0);
      if (near0 > 0.) n = normalize(n + white0 * near0 * (vec3(snowGrain(q * 3.1 + 9.), .5, snowGrain(q * 3.1 + 37.)) - .5) * .42 + white0 * near1 * (vec3(snowGrain(p * 23. + 5.), .5, snowGrain(p * 23. + 41.)) - .5) * .34);
    }
    if (marked > .5) c = stained(c, dirty0, .3183);
    vec3 now = fromSky(skyLight, n), fill = vec3(dot(now, LUMA));
    now = mix(now, fill * vec3(.97, 1., 1.05), .88) * lift * free0 + sunLight * sunny + flashed(p, n) + lit0(p, n) + glowing(p, n); // a camera set for daylight, with the light that bounces between houses
    c *= now * expose * mix(vec3(1.), vec3(.95, .93, 1.2), calm);
    #ifdef LEAFY
    if (glass1 > 0.) { // a pane mirrors the sky, the more the flatter one looks at it, and flashes when the sun is right. None of them hangs quite straight
      vec3 eye1 = normalize(way), n1 = normalize(n + .05 * grains(p * .37).rgb), r1 = reflect(eye1, n1); float f1 = glass1 * (.06 + .94 * pow(1. - max(0., -dot(eye1, n1)), 5.));
      c = mix(c, fromSky(skyLight, r1) * lift * expose * .3183, f1) + sunLight * expose * (clear * built * f1 * 90. * pow(max(0., dot(r1, airSun)), 1400.));
    }
    #endif
    #ifdef STACK
    { float foot9 = max(length(dx), length(dy)), meters9 = length(fwidth(p)); if (windows > 0. && pane.x > .75) c += shining(p, face.xyz, foot9, meters9) * 1.35; }
    #endif
    c = airBetween(c, way);
    float grain = 0.;
    #ifdef FADE
    if (fade != 1.) { float f = fade < 1. ? fade : fade - 1.; grain = min(1., 8. * f * (1. - f)); } // finish.js evens it out
    #endif
    gl_FragColor = vec4(develop(min(max(c, vec3(0.)), vec3(24.))), 1. - .5 * grain);
    #include <colorspace_fragment>
  }`;

const CASTER = `varying vec3 way;
  ${GAP}
  void main() { if (opened(cameraPosition + way)) discard; gl_FragColor = vec4(1.); }`;

/** The shadow map of what is built: one square around it. */
class BlockShade {
  constructor(renderer, u, caster, size) {
    const depth = new DepthTexture(size, size, FloatType);
    depth.compareFunction = LessEqualCompare;
    depth.minFilter = depth.magFilter = LinearFilter;
    this.size = size;
    this.target = new WebGLRenderTarget(size, size, { depthTexture: depth, format: RedFormat, minFilter: NearestFilter, magFilter: NearestFilter });
    renderer.initRenderTarget(this.target);
    this.renderer = renderer;
    this.on = u.blockOn = { value: 0 };
    this.box = (u.blockBox = { value: new Matrix4() }).value;
    u.blockDepth = { value: depth };
    this.cam = new OrthographicCamera();
    this.cam.matrixAutoUpdate = false;
    this.top = new WebGLRenderTarget(TOP, TOP, { type: HalfFloatType, format: RedFormat, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
    renderer.initRenderTarget(this.top);
    u.blockTop = { value: this.top.texture };
    this.plan = (u.blockPlan = { value: new Vector4() }).value;
    this.above = new OrthographicCamera();
    this.caster = caster;
    this.height = new ShaderMaterial({ side: DoubleSide, uniforms: { blockPlan: u.blockPlan }, fragmentShader: 'uniform vec4 blockPlan;varying float y;void main(){gl_FragColor=vec4(max(0.,y-blockPlan.w),0.,0.,1.);}',
      vertexShader: 'varying float y;void main(){vec4 p=vec4(position,1.);\n#ifdef USE_INSTANCING\np=instanceMatrix*p;\n#endif\np=modelMatrix*p;y=p.y;gl_Position=projectionMatrix*viewMatrix*p;}' });
  }

  /** What does not move is drawn once, into maps of its own, and copied from there for every picture. */
  #rest() {
    return this.rest ??= (() => {
      const { size, renderer } = this, depth = new DepthTexture(size, size, FloatType), shade = new WebGLRenderTarget(size, size, { depthTexture: depth, format: RedFormat, minFilter: NearestFilter, magFilter: NearestFilter }), top = new WebGLRenderTarget(TOP, TOP, { type: HalfFloatType, format: RedFormat, minFilter: NearestFilter, magFilter: NearestFilter });
      depth.compareFunction = LessEqualCompare;
      for (const t of [shade, top]) renderer.initRenderTarget(t);
      return { shade, top, key: null };
    })();
  }

  /** The same picture in another target. */
  #copy(from, to, what) {
    const { renderer } = this, { state } = renderer, gl = renderer.getContext(), n = to.width, frame = (t) => renderer.properties.get(t).__webglFramebuffer;
    renderer.setRenderTarget(to);
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, frame(from));
    gl.blitFramebuffer(0, 0, n, n, 0, 0, n, n, what, gl.NEAREST);
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, frame(to));
  }

  /** How high everything stands, seen from above, and then its shadows. rest: where to copy from what is there already. */
  #paint(stage, top, shade, rest, low) {
    const { renderer, above, cam } = this, gl = renderer.getContext(), auto = renderer.autoClear, [{ children }] = stage.children, flat = children.filter((x) => x.visible && x.userData.shade && !x.userData.high); // too small to count
    renderer.autoClear = false;
    for (const x of children) x.material = x.userData.high ?? this.height;
    for (const x of flat) x.visible = false;
    if (rest) this.#copy(rest.top, top, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); else { renderer.setRenderTarget(top); renderer.setClearColor(0, 0); renderer.clear(); }
    renderer.render(stage, above);
    renderer.setClearColor(0, 1);
    for (const x of children) x.material = x.userData.shade ?? this.caster;
    for (const x of flat) x.visible = true;
    if (!low) {
      if (rest) this.#copy(rest.shade, shade, gl.DEPTH_BUFFER_BIT); else { renderer.setRenderTarget(shade); renderer.clear(); }
      renderer.render(stage, cam);
    }
    renderer.autoClear = auto;
  }

  /** stage: a scene of its own with what throws shadows. mid, half: the square it covers. dir: toward the sun. base: the height of the ground. rest: the same for what does not move, and key says when it is another one. Without a stage it is off. */
  draw(stage, mid, half, dir, base, rest = null, key = '') {
    if (!stage) { this.on.value = this.plan.z = 0; return; }
    const { above, cam, plan, renderer } = this, was = renderer.getRenderTarget(), low = dir.y < 0.02, t = 2 * half / this.size; // low: the sun is down
    plan.set(mid.x - half, mid.z - half, 0.5 / half, base);
    overhead(above, mid, half, base);
    if (!low) {
      _z.copy(dir);
      _x.set(0, 1, 0).cross(_z);
      if (_x.lengthSq() < 1e-4) _x.set(1, 0, 0);
      _y.copy(_z).cross(_x.normalize());
      const x = Math.round(mid.dot(_x) / t) * t, y = Math.round(mid.dot(_y) / t) * t;
      cam.matrixWorld.makeBasis(_x, _y, _z).setPosition(_v.set(0, 0, 0).addScaledVector(_x, x).addScaledVector(_y, y).addScaledVector(_z, mid.dot(_z)));
      cam.matrix.copy(cam.matrixWorld);
      cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      cam.left = cam.bottom = -half;
      cam.right = cam.top = half;
      cam.near = -4 * half;
      cam.far = 16 * half; // a low sun throws long shadows
      cam.updateProjectionMatrix();
    }
    const kept = rest && this.#rest();
    if (kept && kept.key !== key) { kept.key = key; this.#paint(rest, kept.top, kept.shade, null, low); }
    this.#paint(stage, this.top, this.target, kept, low);
    renderer.setRenderTarget(was);
    if (!low) this.box.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    this.on.value = low ? 0 : t;
  }
}

/** The shadow maps of one sun: four squares around the drone in one picture. */
class Shade {
  constructor(renderer, name, u, size) {
    this.size = size;
    this.box = HALF.map(() => new Matrix4());
    u[name + 'Box'] = { value: this.box };
    const depth = new DepthTexture(2 * size, 2 * size, FloatType);
    depth.compareFunction = LessEqualCompare;
    depth.minFilter = depth.magFilter = LinearFilter;
    this.target = new WebGLRenderTarget(2 * size, 2 * size, { depthTexture: depth, format: RedFormat, minFilter: NearestFilter, magFilter: NearestFilter });
    this.target.scissorTest = true;
    renderer.initRenderTarget(this.target);
    u[name + 'Depth'] = { value: this.depth = depth };
    this.cam = new OrthographicCamera();
    this.cam.matrixAutoUpdate = false;
    this.maps = HALF.map(() => ({ at: new Vector3(Infinity, 0, 0), seen: -1, t: -1e9 }));
    this.dir = new Vector3();
  }

  point(dir) { if (this.dir.distanceToSquared(dir) < 1e-10) return; this.dir.copy(dir); for (const m of this.maps) m.seen = -1; }

  /** Does map i need a new picture? The higher, the more urgent. */
  need(i, eye, version, now) {
    const m = this.maps[i];
    if (m.seen < 0) return 10 - i;
    const off = m.at.distanceTo(eye) / HALF[i];
    if (off > 0.3) return 5 + off;
    return m.seen !== version && now - m.t > WAIT[i] ? (now - m.t) / WAIT[i] / 10 : 0;
  }

  draw(i, eye, version, now, renderer, scene) {
    const { cam, target, dir, size } = this, h = HALF[i], t = 2 * h / size, m = this.maps[i];
    _z.copy(dir);
    _x.set(0, 1, 0).cross(_z);
    if (_x.lengthSq() < 1e-4) _x.set(1, 0, 0);
    _y.copy(_z).cross(_x.normalize());
    // it moves in whole pixels, so the edges of shadows stand still
    const x = Math.round(eye.dot(_x) / t) * t, y = Math.round(eye.dot(_y) / t) * t, z = eye.dot(_z);
    cam.matrixWorld.makeBasis(_x, _y, _z).setPosition(_v.set(0, 0, 0).addScaledVector(_x, x).addScaledVector(_y, y).addScaledVector(_z, z));
    cam.matrix.copy(cam.matrixWorld);
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    cam.left = cam.bottom = -h;
    cam.right = cam.top = h;
    cam.near = -UP - h;
    cam.far = 1500 + 2 * h;
    cam.updateProjectionMatrix();
    const cx = (i & 1) * size, cy = (i >> 1) * size;
    target.viewport.set(cx, cy, size, size);
    target.scissor.set(cx, cy, size, size);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, cam);
    this.box[i].set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    m.at.copy(eye);
    m.seen = version;
    m.t = now;
  }
}

export class Light {
  version = 0;
  on = true;
  drawn = 0;

  /** size: how many pixels every shadow map has along a side. */
  /** leafy: is this the map without Google? Then its trees get their leaves here. */
  constructor(renderer, air, size = 2048, leafy = false) {
    this.renderer = renderer;
    this.air = air;
    const u = this.uniforms = { ...air.uniforms, veil: { value: new Vector3(...VEIL) }, white: { value: new Vector3(...WHITE) }, expose: { value: 1 }, windows: { value: -1 }, outages: { value: Array.from({ length: OUTAGES }, () => new Vector4()) }, shadows: { value: 1 }, lift: { value: 2.2 }, drone: { value: new Vector4() }, shadeSize: { value: size }, shadeEye: { value: new Vector3() }, ndc: { value: new Vector2(2, -1) }, lampAt: { value: new Vector4(0, 0, 0, 0.9) }, lampWay: { value: new Vector3(0, -1, 0) }, lampLight: { value: new Vector3() }, ...heatUniforms(), ...snowUniforms(), flash: { value: new Vector4(0, 0, 0, 1) }, flashLight: { value: new Vector3() }, markBall: { value: new Vector4() }, marks: { value: Array.from({ length: MARKS }, () => new Vector4()) }, soots: { value: new Float32Array(MARKS) }, marked: { value: 0 }, cooling: { value: 0 }, lake: { value: new Vector4(0, 0, 0, 1e9) } };
    this.glow = new Glow(renderer); // of lamps and headlights
    Object.assign(u, this.glow.uniforms);
    this.sun = new Shade(renderer, 'sun', u, size);
    this.photo = new Shade(renderer, 'photo', u, size);
    this.caster = new ShaderMaterial({ side: DoubleSide, defines: { CAST: 1 }, vertexShader: VERTEX, fragmentShader: CASTER, uniforms: {}, polygonOffset: true, polygonOffsetFactor: 1.2, polygonOffsetUnits: 2 });
    this.caster.colorWrite = false;
    this.holes = this.caster.clone(); // for a shell with holes in it
    this.holes.defines = { CAST: 1, GAP: 1 };
    this.blocks = new BlockShade(renderer, u, this.caster, size);
    this.map = { value: null };
    if (leafy) u.chances = { value: chances() };
    u.fades = { value: null }; // see onedraw.js
    u.hollow = { value: 0 }; // is Google's picture open somewhere, see setHoles()
    // the last ones: they take everything the others put into the uniforms. A shader that may leave out spots costs twice as much, because the card cannot skip what is hidden
    // behind something else anymore. So only the few tiles that need it are drawn with the second one (onedraw.js): those that just change, and those with holes in them.
    this.stack = this.#material(this.map, leafy ? { STACK: 1, LEAFY: 1 } : { STACK: 1 });
    this.stackSoft = this.#material(this.map, leafy ? { STACK: 1, FADE: 1, LEAFY: 2 } : { STACK: 1, FADE: 1 });
    this.stackLeaf = leafy ? this.#material(this.map, { STACK: 1, LEAFY: 2 }) : null; // and the closest trees of the map without Google, which have gaps too: after everything else, so only what one sees of them has to be worked out
  }

  /** From now on there may be holes in Google's buildings (gap.js). */
  useGap(gap) {
    Object.assign(this.uniforms, gap.uniforms);
    this.holes.uniforms = { ...gap.uniforms };
    Object.assign(this.stackSoft.uniforms, gap.uniforms); // the same material as before: the tiles hold on to it
    this.stackSoft.defines.GAP = 1;
    this.stackSoft.needsUpdate = true;
    this.gap = gap;
  }

  /** Are there any? */
  setHoles(on) { if (this.gapped === on) return; this.gapped = on; this.uniforms.hollow.value = on ? 1 : 0; for (const m of this.sun.maps) m.seen = -1; }

  /** New holes: what throws shadows changed. */
  opened() { this.holed = (this.holed ?? 0) + 1; }

  /** Has the graphics card translate the light and the shadows of single tiles now, for this very scene. In flight that would stop the picture for a moment. */
  warm(scene, finish) {
    const g = new BufferGeometry(), dot = new DataTexture(new Uint8Array(4), 1, 1);
    g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(6), 2));
    g.setAttribute('facing', new BufferAttribute(new Int8Array(12), 4, true));
    const { renderer } = this, eye = new PerspectiveCamera();
    finish.prepare(() => renderer.compile(new Mesh(g, this.kept = this.single(dot)), eye, scene));
    renderer.setRenderTarget(this.sun.target);
    renderer.compile(new Mesh(g, this.caster), eye, scene);
    renderer.setRenderTarget(null);
  }

  /** Where the water stands, or null: a frame, and how high it is there. */
  lake(frame, y = 0) { const { value } = this.uniforms.lake; if (!frame) value.set(0, 0, 0, 1e9); else { const e = frame.elements; value.set(e[4], e[5], e[6], e[4] * (e[4] * y + e[12]) + e[5] * (e[5] * y + e[13]) + e[6] * (e[6] * y + e[14])); } }

  /** Burnt and dusty spots, and foam. list: [{ at: a Vector3 in the scene, r, k: how strong, burnt above 0, dusty below, foam from -1 to -2, wet from 1 to 2 }], warm: by how many degrees the burnt ones are warmer than what is around them. */
  mark(list, warm = 0) {
    const { marks, soots, marked, cooling, markBall: { value: ball } } = this.uniforms, n = Math.min(MARKS, list.length);
    ball.set(0, 0, 0, 0);
    for (let i = 0; i < n; i++) { const { at, r, k } = list[i]; marks.value[i].set(at.x, at.y, at.z, r); soots.value[i] = k; ball.x += at.x / n; ball.y += at.y / n; ball.z += at.z / n; }
    for (let i = 0; i < n; i++) { const { at, r } = list[i]; ball.w = Math.max(ball.w, Math.hypot(at.x - ball.x, at.y - ball.y, at.z - ball.z) + r); } // all of them lie in there
    marked.value = n;
    cooling.value = warm;
  }

  /** Lets a thing that is not Google's stand in the shade of what is, and gives it the same light from the sky. */
  dress(material) {
    if (material.userData.dressed || !material.isMeshStandardMaterial) return;
    material.userData.dressed = true;
    const { sunBox, sunDepth, shadeSize, shadeEye, blockBox, blockDepth, blockOn, blockTop, blockPlan, skyLight, lift, expose, flash, flashLight, lampAt, lampWay, lampLight, glowMap, glowBox, heatOn, warmth, outside, airSun, snow, marks, markBall, soots, marked, cooling, sunLight } = this.uniforms, own = material.userData.warm ??= { value: 0 };
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { sunBox, sunDepth, shadeSize, shadeEye, blockBox, blockDepth, blockOn, blockTop, blockPlan, skyLight, lift, expose, flash, flashLight, lampAt, lampWay, lampLight, glowMap, glowBox, heatOn, warmth, outside, airSun, snow, marks, markBall, soots, marked, cooling, sunLight, own });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 inWorld;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 there = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nthere = instanceMatrix * there;\n#endif\ninWorld = (modelMatrix * there).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nprecision highp sampler2DShadow;\nvarying vec3 inWorld; uniform mat4 sunBox[4]; uniform sampler2DShadow sunDepth; uniform vec3 skyLight[9]; uniform float lift, expose, own; uniform vec3 airSun, sunLight; float ownShut = 1., ownLit = 1., ownWarm = 0., ownSun = 0., ownSnow = 0., ownBlood = 0., ownHad = 0., ownStays = 0.; // what a surface knows about its own corners, how much of the warmth indoors it has, and what reaches it. ownHad: how much sun the map's picture had there, ownStays: how far that counts (portraits.js)\n${OPEN}\n${BLOCKS}\n${FLASH}\n${LAMP}\n${GLOW}\n${SH}\n${WARM}\n${SNOW}\n${STAINS}`)
        .replace('#include <lights_physical_fragment>', 'vec3 dirty1 = vec3(0.); if (touched(inWorld)) { dirty1 = stains(inWorld, inverseTransformDirection(normal, viewMatrix)) * vec3(mix(.4, 1., smoothstep(3., .8, inWorld.y - marks[0].y)), 1., 0.); diffuseColor.rgb = stained(diffuseColor.rgb, dirty1, 1.); }\n#include <lights_physical_fragment>')
        .replace('#include <lights_fragment_begin>', ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', '$&\nvec3 outward = inverseTransformDirection(normal, viewMatrix);\nfloat toSun = dot(outward, airSun);\nownSun = 0.; for (int k0 = 0; k0 < 2; k0++) { if (k0 > 0 || toSun <= 0.) break; ownSun = blocks(inWorld, outward, .8); ownHad *= ownSun; ownSun *= ownStays < 1. ? open(sunDepth, sunBox, inWorld, outward, .6, 0.) * ownLit * (1. - ownStays) : 0.; } directLight.color *= ownSun; ownSun = ownSun * max(0., toSun) + ownStays * ownHad;'))
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
          { vec3 facing = inverseTransformDirection(normal, viewMatrix), all = fromSky(skyLight, facing), luma = vec3(.2126, .7152, .0722); float free = mix(roomy(inWorld + facing * 1.3 * ownStays, facing), 1., .75 * ownStays) * ownShut; // in the map from above a wall is a step wide and would stand in its own way, and what falls down along it would be a roof over all that is below
            irradiance = mix(all, dot(all, luma) * vec3(.97, 1., 1.05), .88) * lift * expose * free + (flashed(inWorld, facing) + lit0(inWorld, facing) + glowing(inWorld, facing)) * expose * ownShut + sunLight * expose * ownStays * ownHad; // whatever way its own small corners face
            radiance = mix(radiance, vec3(dot(radiance, luma)), .7 * material.roughness) * free; }`)
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>
          if (heatOn > .5) { vec3 facing1 = inverseTransformDirection(normal, viewMatrix); gl_FragColor = vec4(hidden(warm(ownSun, clamp(1. - dot(diffuseColor.rgb, vec3(.3333)) / .8, 0., 1.), .35, facing1.y, 1.) + own + dirty1.x * cooling + ownWarm * outside.x * .75 + ownBlood * (outside.x + 14.), length(vViewPosition)), 0., 0., gl_FragColor.a); }`);
    };
    material.needsUpdate = true;
  }

  /** Draws Google's tiles without any light: what the things themselves look like. only: 0 as they are in the picture, 1 what they are like without the light in there, and nothing that is not on the ground (a picture of heights), 2 the same, but only what stands upright, 3 the same with all there is, 4 that as it goes into eight bits, and how close it is (portraits.js). level: how to get from the scene to those. size: of the target. */
  bare({ level, only = 0, ground = null, size }) {
    const m = this.naked ??= Object.assign(this.#material(this.map, { STACK: 1, BARE: 1 }), { side: DoubleSide }), u = m.uniforms;
    for (const [k, value] of Object.entries({ level, only, ground, size })) if (u[k]) u[k].value = value; else u[k] = { value };
    return m;
  }

  /** Draws Google's tiles the way they are in the pictures, without any light of ours, and how high they lie. */
  plain() {
    return this.above ??= new ShaderMaterial({ side: DoubleSide, defines: { STACK: 1 }, uniforms: { map: this.map, middle: { value: 0 } }, vertexShader: VERTEX, fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray map; uniform float middle; varying vec2 at; varying vec3 way; flat varying float layer;
        void main() { gl_FragColor = vec4(layer < 0. ? vec3(-1.) : texture(map, vec3(at, layer)).rgb, cameraPosition.y + way.y - middle + 5000.); } // tiles that did not fit into the stack count with their height only` });
  }

  /** Reads the sun off the shadows in Google's pictures: takes a picture of the place from straight above, heights and colors, and has it worked out. */
  async measure(world, scene, hide, { half = 160, n = 320, cell = 1 } = {}) {
    const { renderer } = this, done = await world.fine(half * 1.45, 4.5), y = world.floorAt(0, 0);
    if (y === null) return done();
    const map = this.map, cam = new OrthographicCamera(-half, half, half, -half, 1, 1200), target = new WebGLRenderTarget(n, n, { type: FloatType, minFilter: NearestFilter, magFilter: NearestFilter });
    this.plain();
    this.above.uniforms.middle.value = y;
    cam.position.set(0, y + 500, 0);
    cam.up.set(0, 0, -1);
    cam.lookAt(0, y, 0);
    cam.updateMatrixWorld();
    const was = hide.map((o) => o.visible), px = new Float32Array(n * n * 4), height = new Float32Array(n * n), color = new Float32Array(n * n * 4);
    hide.forEach((o) => { o.visible = false; });
    scene.overrideMaterial = this.above;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.readRenderTargetPixels(target, 0, 0, n, n, px);
    renderer.setRenderTarget(null);
    renderer.setClearColor(0, 1);
    scene.overrideMaterial = null;
    hide.forEach((o, i) => { o.visible = was[i]; });
    target.dispose();
    done();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = ((n - 1 - j) * n + i) * 4, b = j * n + i; for (let c = 0; c < 3; c++) color[4 * b + c] = px[a + c]; color[4 * b + 3] = px[a + 3] > 0 && px[a] >= 0 ? 1 : 0; height[b] = px[a + 3] > 0 ? px[a + 3] - 5000 : 0; }
    return (await world.work({ job: 'sun', height, color, n, cell }, [height.buffer, color.buffer])).sun;
  }

  #material(map, defines = {}) { return new ShaderMaterial({ side: DoubleSide, defines, uniforms: { ...this.uniforms, map }, vertexShader: VERTEX, fragmentShader: FRAGMENT }); }

  /** A tile that is drawn on its own, because the stack is full. */
  single(texture) { return this.#material({ value: texture }, this.gap ? { GAP: 1 } : {}); }

  /** The sun in Google's pictures of this place. */
  setPhoto(sun) { this.air.setPhoto(sun); this.photo.point(direction(sun)); this.uniforms.veil.value.fromArray(sun.veil ?? VEIL); this.uniforms.white.value.fromArray(sun.white ?? WHITE); this.uniforms.expose.value = sun.expose ?? 1; }

  /** The middle of the scene moved, m takes old positions along: the maps stay right, only their place in the scene is new. */
  moved(m) { _m.copy(m).invert(); for (const s of [this.sun, this.photo]) s.maps.forEach((map, i) => { s.box[i].multiply(_m); if (map.at.x < Infinity) map.at.applyMatrix4(m); }); }

  /** Everything that stands in the light changed: tiles came or went. */
  changed() { this.version++; }

  /** Keeps the shadow maps up to date, one of them per picture. hide: things that throw no shadow. */
  update(scene, eye, hide, all = false) {
    if (!this.on) return;
    const { renderer } = this, now = performance.now();
    const u = this.uniforms, dir = u.airSun.value, same = !this.gapped && dir.distanceToSquared(this.photo.dir) < 1e-8, jobs = [], seen = (s) => this.version + (s === this.sun ? (this.holed ?? 0) * 1e6 : 0);
    u.shadeEye.value.copy(eye);
    this.sun.point(dir);
    // the sun of the pictures itself: one set of maps does for both
    u.sunBox.value = same ? this.photo.box : this.sun.box;
    u.sunDepth.value = same ? this.photo.depth : this.sun.depth;
    for (const s of [this.photo, this.sun]) {
      if (s === this.sun && (same || u.sunLight.value.y <= 0)) continue;
      for (let i = 0; i < 4; i++) { const n = s.need(i, eye, seen(s), now); if (n > 0) jobs.push([n, s, i]); }
    }
    if (!jobs.length) return;
    jobs.sort((a, b) => b[0] - a[0]);
    const was = hide.map((o) => o.visible), clear = renderer.autoClear;
    hide.forEach((o) => { o.visible = false; });
    renderer.autoClear = false;
    for (const [, s, i] of all ? jobs : jobs.slice(0, 1)) { scene.overrideMaterial = s === this.sun && this.gapped ? this.holes : this.caster; s.draw(i, eye, seen(s), now, renderer, scene); this.drawn++; }
    scene.overrideMaterial = null;
    renderer.autoClear = clear;
    renderer.setRenderTarget(null);
    hide.forEach((o, i) => { o.visible = was[i]; });
  }
}
