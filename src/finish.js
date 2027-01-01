// The last steps of every picture. The scene is drawn in light as it is, with a depth that is exact at any distance (turned around, as floating numbers), so nothing far
// away flickers through what stands in front of it. Then corners and gaps between rubble get less light from the sky (M. McGuire, "Scalable Ambient Obscurance", 2012),
// dust and fire are laid over it, what is brighter than white glows a little, a very fast drone draws streaks, and it is developed. The heat camera has steps of its own:
// what it gets is not light but how warm everything is.
import { DepthTexture, FloatType, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, NearestFilter, NoBlending, RedFormat, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { DEVELOP } from './develop.js';
import { PALETTE } from './heat.js';

/** How one likes the picture: how bright, and how strong its colors are, 1 and 1 as it is. The same for every camera. */
export const TASTE = { value: new Vector2(1, 1) };

export const DEPTH = /* glsl */`
  varying vec2 spot; uniform sampler2D depth; uniform vec2 lens, ndc, small; // the two numbers of the lens that matter, how depths are written; how many pixels the small pictures have
  float away(vec2 at) { return lens.y / (textureLod(depth, at, 0.).r * ndc.x + ndc.y + lens.x); }`;

const SHADE = /* glsl */`${DEPTH}
  uniform vec2 open, mid, px; uniform vec4 zone; // how wide the picture is at one meter and how far off its middle is, one pixel; where it matters: a ball, as the camera sees it
  vec3 eyeAt(vec2 at) { at = (floor(at / px) + .5) * px; return vec3((at * 2. - 1. + mid) * open, -1.) * away(at); } // from the middle of a pixel: between two of them rounding decides, and that shows as lines across a lawn
  void main() {
    vec2 here = (floor(spot / px) + .5) * px; vec3 p = eyeAt(here); float r = .9, inside = 1. - smoothstep(zone.w * .75, zone.w, distance(p, zone.xyz)), wide = r / -p.z / open.y * .5;
    gl_FragColor = vec4(1.); if (inside <= 0. || wide < .0025) return;
    vec3 l = p - eyeAt(here - vec2(px.x, 0.)), o = eyeAt(here + vec2(px.x, 0.)) - p, d = p - eyeAt(here - vec2(0., px.y)), u = eyeAt(here + vec2(0., px.y)) - p;
    vec3 n = normalize(cross(abs(l.z) < abs(o.z) ? l : o, abs(d.z) < abs(u.z) ? d : u)); wide = min(wide, .12);
    float turn = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), sum = 0.;
    for (int i = 0; i < 16; i++) {
      float k = (float(i) + .5) / 16., a = turn + k * 6.2831853 * 5.; vec3 v = eyeAt(here + vec2(cos(a) * open.y / open.x, sin(a)) * wide * k) - p; float vv = dot(v, v), f = max(r * r - vv, 0.);
      sum += f * f * f * max(0., (dot(v, n) - .012 - .002 * -p.z) / (.02 + vv));
    }
    gl_FragColor = vec4(mix(1., max(0., 1. - sum * 4.2 / (r * r * r * r * r * r * 16.)), inside * smoothstep(.0025, .006, wide)));
  }`;

/** For a headset: a spot right on what the hand points at, however far that is, and how dark it gets to the sides, or everywhere. */
const HAND = /* glsl */`
  uniform vec4 beam; uniform vec3 beamWay, beamIs; uniform vec2 dusk; // beam: where the hand is as the camera sees it, and how large the spot is one meter away. beamWay: where it points, beamIs: the color of the spot
  vec3 pointed(vec3 c, vec2 at, vec2 open) { // only close to it: exactly across from where the hand points d leaps from pixel to pixel, and its soft edge would run around the whole sky as a thin ring
    if (beam.w > 0.) {
      vec3 o = vec3(at * open, -1.) * away(spot) - beam.xyz; float t = dot(o, beamWay), d = length(o - beamWay * t) / (beam.w * max(t, .3)), e = clamp(fwidth(d), .02, 1.5);
      if (t > 0. && d < 3.) c = mix(c, beamIs, max(1. - smoothstep(.2 - e, .2 + e, d), (1. - smoothstep(.09, .09 + e, abs(d - .9))) * .85));
    }
    return dusk.x + dusk.y > 0. ? c * (1. - dusk.x * smoothstep(.5, 1.1, length(at * open))) * (1. - dusk.y) : c;
  }`;

/** Evens out the grain of the small pictures, but not across edges. */
const SOFTEN = /* glsl */`${DEPTH}
  uniform sampler2D pic;
  void main() {
    vec2 px = 1. / small; float z = away(spot), all = 0.; vec4 sum = vec4(0.);
    for (int y = -1; y < 3; y++) for (int x = -1; x < 3; x++) { vec2 at = spot + (vec2(x, y) - .5) * px; float w = 1. / (.01 + abs(away(at) - z) / z); sum += textureLod(pic, at, 0.) * w; all += w; }
    gl_FragColor = sum / all;
  }`;

/** What is brighter than white. */
const GLOW = /* glsl */`
  varying vec2 spot; uniform sampler2D pic, smoke; uniform vec2 px; uniform float smoking;
  void main() { vec3 c = vec3(0.); for (int i = 0; i < 4; i++) c += min(max(texture2D(pic, spot + (vec2(i & 1, i >> 1) * 2. - 1.) * px).rgb, vec3(0.)), vec3(9.)) * .25; if (smoking > 0.) { vec4 s = texture2D(smoke, spot); c = c * s.a + min(s.rgb, vec3(14.)); }
    float m = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * max(0., m - 1.1) / max(m, 1e-4), 1.); }`;

/** From a small picture to the big one, not across edges. */
const UP = /* glsl */`
  vec4 up(sampler2D t, float z) {
    vec2 p = spot * small - .5, i = floor(p), f = p - i; vec4 sum = vec4(0.); float all = 0.;
    for (int k = 0; k < 4; k++) { vec2 o = vec2(k & 1, k >> 1), at = (i + o + .5) / small, g = mix(1. - f, f, o); float e = (away(at) - z) / z, w = (g.x * g.y + .002) / (.0002 + e * e); sum += textureLod(t, at, 0.) * w; all += w; }
    return sum / all;
  }`;

/** A black hole in the picture. The way of every bit of light that comes close to it is worked out step by step, as Einstein has it, and so the glowing disk around it shows up over and under the dark part, too, and the city behind it is a ring.
 *  Lengths are in units of the radius from which nothing comes back. hole: its middle as the camera sees it, and that radius, holeUp: the axis of its disk, and for how long it has been there. */
const HOLE = /* glsl */`
  uniform vec4 hole, holeUp;
  /** at: where in the picture, z: how far away it is what stands there, spot: where its light really comes from. Gives what glows on the way, and how much of the rest gets here. */
  vec4 bent(vec2 at, float z, inout vec2 spot) {
    vec3 way = normalize(vec3((at * 2. - 1. + mid) * open, -1.)), up = holeUp.xyz; float R = hole.w, t = dot(way, hole.xyz), b = length(hole.xyz - way * t) / R, front = z / -way.z;
    vec4 out1 = vec4(0., 0., 0., 1.); if (t < 0. || b > 16. || front < t - 9. * R) return out1; if (abs(front - t) < 5. * R && b < 9.) front = t + 5. * R; // what is that close to it is as good as gone, and covers nothing anymore
    float far = max(0., t - R * sqrt(256. - b * b)); vec3 p = (way * far - hole.xyz) / R, v = way, k = cross(p, v), side = normalize(cross(up, abs(up.y) > .9 ? vec3(1., 0., 0.) : vec3(0., 1., 0.))), side2 = cross(up, side); float h = dot(k, k); bool gone = false;
    for (int i = 0; i < 64; i++) {
      float r = length(p), dt = clamp(.13 * r, .05, 1.8); if (far > front) return vec4(out1.rgb, out1.a); // a wall is in front of it
      vec3 q = p + v * dt; v += -1.5 * h * p / (r * r * r * r * r) * dt; float a = dot(p, up), c = dot(q, up);
      if (a * c < 0.) { // through the disk: hot inside, slower and redder farther out, and brighter on the side that comes toward us
        vec3 x = mix(p, q, a / (a - c)); float d = length(x); if (d > 2.2 && d < 8.) {
          float w = atan(dot(x, side2), dot(x, side)) + holeUp.w * 5.5 * pow(2.2 / d, 1.5), g = .52 + .48 * sin(w * 2. + 5. * log(d)) * sin(w * 5. - 11. * log(d) + 1.3), hot = pow(2.2 / d, 1.7), ends = smoothstep(2.2, 2.7, d) * smoothstep(8., 4.5, d), toward = dot(normalize(cross(up, x)), -normalize(v)), fast = .52 * sqrt(2.2 / d);
          float see = clamp(ends * g * 1.15, 0., 1.); out1.rgb += out1.a * see * mix(vec3(1., .20, .025), vec3(1., .70, .36), hot) * 4.6 * hot * pow(1. / (1. - fast * toward), 3.); out1.a *= 1. - .82 * see;
        }
      }
      p = q; far += dt * R; r = length(p); if (r < 1.) { gone = true; break; } if (r > 16.2 && dot(p, v) > 0.) break;
    }
    if (gone) return vec4(out1.rgb, 0.);
    vec3 end = hole.xyz + p * R + normalize(v) * max(front - far, 12. * R); if (end.z < -.1) { vec2 s = (end.xy / -end.z / open - mid) * .5 + .5; s = abs(s); s = 1. - abs(1. - s); spot = mix(at, clamp(s, 0., 1.), smoothstep(16., 12., b)); }
    out1.rgb += vec3(1., .42, .14) * .5 * exp(-max(0., b - 2.6) * .9) * step(t, front + R);
    return out1;
  }`;

const LAST = /* glsl */`${DEPTH} ${DEVELOP} ${UP} ${HAND}
  uniform sampler2D pic, smoke, shade, glow; uniform float smoking, shading, streaks, own, changing; uniform vec2 dots, px; uniform mat4 before; // before: from a spot in this picture to where it was in the one before
  uniform vec2 taste; uniform vec4 wave; uniform vec2 open, mid, push; ${HOLE} // wave: the middle of a wave of pressure as the camera sees it, and how wide it is by now, push: how thick it is and how hard it bends the light
  /** Where one tile takes the place of another, the two share the pixels, grain by grain (light.js). Evenly over three by three pixels both are there at once, and it is a soft change. Only what stands behind such a tile shines through it. */
  vec3 even(vec4 c, float z) {
    ivec2 at = ivec2(spot / px), end = textureSize(pic, 0) - 1; float m = clamp(2. - 2. * c.a, 0., 1.), all = 1.; vec3 sum = max(c.rgb, vec3(0.));
    for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
      if (x == 0 && y == 0) continue;
      ivec2 o = clamp(at + ivec2(x, y), ivec2(0), end); vec4 n = texelFetch(pic, o, 0); float w = clamp(2. - 2. * n.a, 0., 1.); if (max(w, m) <= 0.) continue;
      float far = away((vec2(o) + .5) * px); w = far < z * .985 ? w : z < far * .985 ? m : max(w, m); sum += max(n.rgb, vec3(0.)) * w; all += w;
    }
    return sum / all;
  }
  void main() {
    vec2 spot0 = spot, spot = spot0; float ring = 0., z0 = away(spot0);
    if (wave.w > 0.) { // the air is thicker in it, and what stands behind it moves aside for a moment
      vec3 way = normalize(vec3((spot0 * 2. - 1. + mid) * open, -1.)); float t = dot(way, wave.xyz), d = length(wave.xyz - way * t), k = (wave.w - d) / push.x, deep = sqrt(max(0., wave.w * wave.w - d * d));
      if (d < wave.w + push.x) { ring = (exp(-k * k * 2.2) + .35 * exp(-pow(k - 1.6, 2.) * 1.4)) * smoothstep(0., 2.5 * push.x, z0 - (t - deep) * -way.z); vec2 off = spot0 * 2. - 1. + mid - wave.xy / -wave.z / open; spot += normalize(off + 1e-5) * ring * push.y / open.y * .5; spot = 1. - abs(1. - abs(spot)); } // past the edge there is no picture: folded back, or its last row would be drawn out into stripes
    }
    vec4 dark = vec4(0., 0., 0., 1.); if (hole.w > 0.) dark = bent(spot0, z0, spot);
    float z = ring > .01 || hole.w > 0. ? away(spot) : z0; vec4 raw0 = textureLod(pic, spot, 0.); vec3 c = changing > 0. ? even(raw0, z) : max(raw0.rgb, vec3(0.));
    if (streaks > 0. && z > own) { // at high speed everything draws a streak, but for the drone itself
      vec4 was = before * vec4(spot * 2. - 1., textureLod(depth, spot, 0.).r * ndc.x + ndc.y, 1.); vec2 go = (spot - (was.xy / was.w * .5 + .5)) * streaks; float l = length(go); if (l > .06) go *= .06 / l;
      if (l > 5e-4) { vec3 sum = c; float all = 1., n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); for (int i = 0; i < 12; i++) { vec2 at = spot + go * ((float(i) + n) / 12. - .5); if (away(at) < own) continue; sum += textureLod(pic, at, 0.).rgb; all++; } c = sum / all; }
    }
    if (shading > 0.) { float a = up(shade, z).r; c *= mix(1., a, mix(.95, .55, smoothstep(.15, .9, dot(c, vec3(.2126, .7152, .0722))))); }
    if (smoking > 0.) {
      vec4 s = up(smoke, z); float behind = max(max(away(spot + vec2(px.x, 0.)), away(spot - vec2(px.x, 0.))), max(away(spot + vec2(0., px.y)), away(spot - vec2(0., px.y))));
      if (behind > z * 1.04) s = mix(s, up(smoke, behind), .5); // the rim of something: half of this pixel is what stands behind it, and there is smoke in front of that
      c = c * s.a + s.rgb;
    }
    if (hole.w > 0.) c = c * dark.a + dark.rgb;
    c *= 1. + min(ring * push.y * 3., .25);
    vec3 g = vec3(0.); for (int l = 0; l < 6; l++) { vec2 o = exp2(float(l)) * .5 / dots; g += (textureLod(glow, spot + o, float(l)).rgb + textureLod(glow, spot - o, float(l)).rgb + textureLod(glow, spot + vec2(o.x, -o.y), float(l)).rgb + textureLod(glow, spot + vec2(-o.x, o.y), float(l)).rgb) * .25 * (l < 2 ? .10 : .055); }
    vec3 seen = develop((c + g) * taste.x); if (taste.y != 1.) seen = max(mix(vec3(dot(seen, vec3(.2126, .7152, .0722))), seen, taste.y), vec3(0.));
    gl_FragColor = vec4(seen, 1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb = pointed(gl_FragColor.rgb, spot0 * 2. - 1. + mid, open);
    gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
  }`;

// ------------------------------------------------ the heat camera

/** What reaches its chip: every one of its pixels sees the mean of what lies in it, through dust and falling snow, which it sees through better than an eye does. */
const CHIP = /* glsl */`
  varying vec2 spot; uniform sampler2D pic, smoke; uniform vec2 px, chip; uniform float smoking;
  void main() {
    float t = 0.; vec2 d = .25 / chip; for (int y = -1; y < 3; y++) for (int x = -1; x < 3; x++) t += min(texture2D(pic, spot + (vec2(x, y) - .5) * d).r, 900.);
    t /= 16.; if (smoking > 0.) { vec4 s = texture2D(smoke, spot); t = t * s.a + s.r; } gl_FragColor = vec4(t);
  }`;

/** The picture in 64 by 36 fields: mean, hottest, coldest, and where in the field the hottest spot is. */
const FIELDS = /* glsl */`
  uniform sampler2D cold; uniform vec2 chip;
  void main() {
    ivec2 n = ivec2(ceil(chip / vec2(64., 36.))), o = ivec2(gl_FragCoord.xy) * n, end = ivec2(chip) - 1; float sum = 0., hi = -1e4, lo = 1e4, at = 0.;
    for (int y = 0; y < n.y; y++) for (int x = 0; x < n.x; x++) { float t = texelFetch(cold, min(o + ivec2(x, y), end), 0).r; sum += t; lo = min(lo, t); if (t > hi) { hi = t; at = float(y * n.x + x); } }
    gl_FragColor = vec4(sum / float(n.x * n.y), hi, lo, at);
  }`;

const HEAT = /* glsl */`${DEPTH} ${HAND}
  uniform vec2 open, mid; uniform sampler2D cold; uniform vec2 chip, span; uniform float palette, tick, hotFrom; // span: what is shown black and what white, in degrees
  ${PALETTE}
  float soft(vec2 at) { // between its pixels a curve instead of straight lines
    vec2 p = at * chip - .5, i = floor(p) + .5, f = p - floor(p), w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2, a = (i - 1.) / chip, b = (i + w2 / w12) / chip, d = (i + 2.) / chip;
    float s = textureLod(cold, vec2(b.x, a.y), 0.).r * w12.x * w0.y + textureLod(cold, vec2(a.x, b.y), 0.).r * w0.x * w12.y + textureLod(cold, b, 0.).r * w12.x * w12.y + textureLod(cold, vec2(d.x, b.y), 0.).r * w3.x * w12.y + textureLod(cold, vec2(b.x, d.y), 0.).r * w12.x * w3.y;
    return s / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y);
  }
  float dice(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  void main() {
    float t = soft(spot), mean = 0.; vec2 e = 1. / chip;
    for (int k = 0; k < 8; k++) { float a = .7853982 * float(k); mean += textureLod(cold, spot + vec2(cos(a), sin(a)) * e * (k % 2 == 0 ? 2. : 4.), 0.).r; } mean *= .125;
    float wide = max(span.y - span.x, 2.), v = (t - span.x) / wide + clamp((t - mean) / wide, -.25, .25) * .55; // fine detail is lifted, like its electronics do it
    vec2 cell = floor(spot * chip); v += (dice(cell + floor(tick * 60.) * vec2(17.3, 9.1)) + dice(cell * 1.7 + floor(tick * 60.) * vec2(5.7, 31.9)) - 1.) * .055 / wide + (dice(vec2(cell.x, 7.)) - .5) * .05 / wide; // it hears itself a little: 0.05 degrees
    float edge = length((spot - .5) * vec2(1.05, .9)); v = clamp(v, 0., 1.) * (1. - .16 * smoothstep(.38, .72, edge));
    gl_FragColor = vec4(pointed(paint(v, t - hotFrom), spot * 2. - 1. + mid, open), 1.);
  }`;

const _v = new Vector3(), _m = new Matrix4();

export class Finish {
  size = null; // { x, y }: how large the picture is, when it is not the one on the screen
  #was = new Matrix4();
  #seen = false;

  constructor(renderer, light) {
    this.renderer = renderer;
    this.light = light;
    const { raw, ndc } = light.uniforms, exact = Boolean(renderer.extensions.has('EXT_clip_control'));
    this.raw = raw;
    this.exact = exact;
    ndc.value.set(exact ? 1 : 2, exact ? 0 : -1);
    const u = this.u = { pic: { value: null }, depth: { value: null }, smoke: { value: null }, shade: { value: null }, glow: { value: null }, raw: { value: 0 }, ndc, lens: { value: new Vector2() }, small: { value: new Vector2() }, open: { value: new Vector2() }, mid: { value: new Vector2() }, beam: { value: new Vector4() }, beamWay: { value: new Vector3() }, beamIs: { value: new Vector3(1, 1, 1) }, dusk: { value: new Vector2() }, taste: TASTE, px: { value: new Vector2() }, dots: { value: new Vector2() }, zone: { value: new Vector4() }, smoking: { value: 0 }, shading: { value: 0 },
      hole: { value: new Vector4() }, holeUp: { value: new Vector4(0, 1, 0, 0) }, wave: { value: new Vector4() }, push: { value: new Vector2(1, 0) }, streaks: { value: 0 }, own: { value: 0 }, changing: { value: 0 }, before: { value: new Matrix4() }, cold: { value: null }, chip: { value: new Vector2(1280, 720) }, span: { value: new Vector2(0, 30) }, palette: { value: 0 }, tick: { value: 0 }, hotFrom: { value: 20 } };
    this.quads = Object.fromEntries(Object.entries({ SHADE, SOFTEN, GLOW, LAST, CHIP, FIELDS, HEAT }).map(([k, fragmentShader]) => [k, new FullScreenQuad(new ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 spot; void main() { spot = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader, depthTest: false, depthWrite: false, blending: NoBlending }))]));
    this.fields = new WebGLRenderTarget(64, 36, { type: FloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false });
  }

  /** The pictures it needs on the way, as big as the screen or half of it. */
  fit() {
    const { renderer, u } = this, size = this.size ?? renderer.getDrawingBufferSize(new Vector2());
    if (this.full?.width === size.x && this.full.height === size.y) return;
    for (const t of [this.full, this.half, this.soft, this.dim, this.dim2, this.bright, this.cold]) { t?.depthTexture?.dispose(); t?.dispose(); }
    const make = (k, more) => new WebGLRenderTarget(Math.ceil(size.x / k), Math.ceil(size.y / k), { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, ...more }), depth = new DepthTexture(size.x, size.y, FloatType);
    depth.minFilter = depth.magFilter = NearestFilter;
    this.full = make(1, { samples: 4, depthBuffer: true, depthTexture: depth });
    this.half = make(2);
    this.soft = make(2);
    this.dim = make(2, { format: RedFormat });
    this.dim2 = make(2, { format: RedFormat });
    this.bright = make(4, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
    const wide = Math.min(1280, size.x), high = Math.max(1, Math.round(wide * size.y / size.x));
    this.cold = new WebGLRenderTarget(wide, high, { type: HalfFloatType, format: RedFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
    u.chip.value.set(wide, high);
    u.small.value.set(this.half.width, this.half.height);
    u.dots.value.set(this.bright.width, this.bright.height);
    u.px.value.set(1 / size.x, 1 / size.y);
    u.depth.value = depth;
  }

  #to(target, name, pic) { this.u.pic.value = pic.texture; this.renderer.setRenderTarget(target); this.quads[name].render(this.renderer); }

  /** Has the graphics card translate all of it before the first explosion needs it. */
  warm(smoke, camera) {
    const was = this.renderer.getRenderTarget();
    this.fit();
    this.u.cold.value = this.cold.texture;
    this.#to(this.dim, 'SHADE', this.full);
    this.#to(this.dim2, 'SOFTEN', this.dim);
    smoke.draw(this.half, camera, this.full.depthTexture);
    smoke.fire?.warm(this.soft, camera, this.u);
    this.#to(this.bright, 'GLOW', this.full);
    this.#to(this.cold, 'CHIP', this.full);
    this.#to(this.fields, 'FIELDS', this.cold);
    this.#to(null, 'HEAT', this.cold);
    this.#to(null, 'LAST', this.full);
    this.renderer.setRenderTarget(was);
  }

  /** The scene itself, in light as it is. */
  #scene(scene, camera, second) {
    const { renderer, exact } = this, { depth } = renderer.state.buffers;
    if (exact && !camera.reversedDepth) { camera._reversedDepth = true; camera.updateProjectionMatrix(); }
    this.raw.value = 1;
    renderer.setRenderTarget(this.full);
    if (exact) depth.setReversed(true); // only here: the maps of the shadows are as ever
    const moves = scene.matrixWorldAutoUpdate;
    scene.matrixWorldAutoUpdate = moves && !second; // for the other eye everything is where it was
    renderer.render(scene, camera);
    scene.matrixWorldAutoUpdate = moves;
    if (exact) depth.setReversed(false);
    this.raw.value = 0;
  }

  /** smoke: what is in the air. zone: { at, r }, where things are close together, in the scene, or null. ready: is called right before it goes to the screen. streaks: how long the streaks are, in pictures like this one, own: how far away the drone itself reaches. changing: whether tiles are just taking the place of others.
   *  to: a picture to draw into instead of the screen, second: it is the same moment as the last one, only for the other eye. measure: may the heat camera look how warm it is? beam: { from, way, wide, color }, what a hand points at, dusk: [to the sides, everywhere], how dark it gets. */
  draw(scene, camera, smoke, zone, { streaks = 0, own = 0, heat = null, ready = null, changing = false, wave = null, hole = null, to = null, second = false, beam = null, dusk = null, measure = !second } = {}) {
    const { renderer, u } = this;
    this.fit();
    this.#scene(scene, camera, second);
    const p = camera.projectionMatrix.elements, e = camera.projectionMatrixInverse.elements;
    u.lens.value.set(p[10], p[14]);
    u.open.value.set(e[0], e[5]);
    u.mid.value.set(p[8], p[9]);
    u.dusk.value.set(...dusk ?? [0, 0]);
    if (beam) { u.beam.value.set(..._v.copy(beam.from).applyMatrix4(camera.matrixWorldInverse).toArray(), beam.wide); u.beamWay.value.copy(beam.way).transformDirection(camera.matrixWorldInverse); u.beamIs.value.copy(beam.color); } else u.beam.value.w = 0;
    const lit = Boolean(smoke?.fire?.on); // embers, or something that comes down burning
    u.smoking.value = smoke?.shows || lit ? 1 : 0;
    if (lit && !smoke.shows) for (const t of [this.half, this.soft]) { renderer.setRenderTarget(t); renderer.setClearColor(0, 1); renderer.clear(); }
    if (heat) {
      if (smoke?.shows) smoke.draw(this.half, camera, this.full.depthTexture, second);
      if (lit) smoke.over(this.half, this.soft, camera, u);
      if (smoke?.shows || lit) u.smoke.value = this.half.texture;
      u.cold.value = null;
      this.#to(this.cold, 'CHIP', this.full);
      u.cold.value = this.cold.texture;
      if (measure && heat.ask()) { this.#to(this.fields, 'FIELDS', this.cold); heat.hear(renderer, this.fields, u.chip.value, camera); }
      u.span.value.copy(heat.span);
      u.palette.value = heat.palette;
      u.hotFrom.value = heat.hotFrom;
      u.tick.value = performance.now() / 1000 % 1000;
      ready?.();
      this.#to(to, 'HEAT', this.cold);
      this.#seen = false;
      return;
    }
    u.shading.value = zone ? 1 : 0;
    u.streaks.value = this.#seen ? streaks : 0;
    u.own.value = own;
    u.changing.value = changing ? 1 : 0;
    if (wave) { u.wave.value.set(..._v.copy(wave.at).applyMatrix4(camera.matrixWorldInverse).toArray(), wave.r); u.push.value.set(wave.thick, wave.hard); if (u.wave.value.z > -1) u.wave.value.w = 0; } else u.wave.value.w = 0; // wave: { at, r, thick, hard }, in the scene
    if (hole) { u.hole.value.set(..._v.copy(hole.at).applyMatrix4(camera.matrixWorldInverse).toArray(), hole.r); u.holeUp.value.set(..._v.set(0.34, 0.9, 0.27).normalize().transformDirection(camera.matrixWorldInverse).toArray(), hole.t); } else u.hole.value.w = 0; // hole: { at, r, t }, in the scene
    _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (streaks && this.#seen) u.before.value.copy(_m).invert().premultiply(this.#was);
    this.#was.copy(_m);
    this.#seen = true;
    if (zone) {
      u.zone.value.set(..._v.copy(zone.at).applyMatrix4(camera.matrixWorldInverse).toArray(), zone.r);
      this.#to(this.dim, 'SHADE', this.full);
      this.#to(this.dim2, 'SOFTEN', this.dim);
      u.shade.value = this.dim2.texture;
    }
    if (smoke?.shows) {
      smoke.draw(this.half, camera, this.full.depthTexture, second);
      this.#to(this.soft, 'SOFTEN', this.half);
    }
    if (lit) smoke.over(this.soft, this.half, camera, u);
    if (smoke?.shows || lit) u.smoke.value = this.soft.texture;
    this.#to(this.bright, 'GLOW', this.full);
    u.glow.value = this.bright.texture;
    ready?.();
    this.#to(to, 'LAST', this.full);
  }

  /** Has things translated for the graphics card the way the scene is drawn here: into the same kind of picture, with the same depth. work: () => renderer.compile(...). Anything else would be translated once more the
   *  first time it is seen, and the picture would stand still for seconds. */
  prepare(work) {
    const { renderer, exact } = this, { depth } = renderer.state.buffers, was = renderer.getRenderTarget();
    this.fit();
    renderer.setRenderTarget(this.full);
    if (exact) depth.setReversed(true);
    try { return work(); } finally { if (exact) depth.setReversed(false); renderer.setRenderTarget(was); }
  }

  /** The middle of the scene moved: what was before does not count. */
  forget() { this.#seen = false; }
}
