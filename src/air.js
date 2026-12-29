// Real daylight: where the sun stands at a place and a time, and what the air does to its light. The sky follows S. Hillaire, "A Scalable
// and Production Ready Sky and Atmosphere Rendering Technique" (2020): four small tables, worked out on the graphics card when the sun moves.
// One unit of light: white in Google's pictures. They are exposed so that a white sheet of paper lying flat in the sun would send back two.
import { BackSide, ClampToEdgeWrapping, FloatType, HalfFloatType, LinearFilter, Mesh, NoBlending, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector3, WebGLRenderTarget } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const RAD = Math.PI / 180, W = 192, H = 96, GRASS = [0.10, 0.13, 0.07];
const HAZE = 3.2; // how much dust and damp is in the air, 1 is polar clean: about 100 km of sight, a good summer day
export const PHOTO = { azimuth: 185, height: 53 }; // the sun in Google's pictures when nothing better is known: early afternoon, late summer

/** Where the sun stands, in degrees: azimuth from north, height over the horizon. NOAA's formulas, good to a few hundredths of a degree. */
export function sunAt(date, lat, lon) {
  const sin = (a) => Math.sin(a * RAD), cos = (a) => Math.cos(a * RAD), t = (date.getTime() / 86400000 + 2440587.5 - 2451545) / 36525;
  const L = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360, M = 357.52911 + t * (35999.05029 - 0.0001537 * t), e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const C = sin(M) * (1.914602 - t * (0.004817 + 0.000014 * t)) + sin(2 * M) * (0.019993 - 0.000101 * t) + sin(3 * M) * 0.000289, om = 125.04 - 1934.136 * t;
  const la = L + C - 0.00569 - 0.00478 * sin(om), ep = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * cos(om);
  const de = Math.asin(sin(ep) * sin(la)) / RAD, y = Math.tan(ep / 2 * RAD) ** 2;
  const eq = 4 / RAD * (y * sin(2 * L) - 2 * e * sin(M) + 4 * e * y * sin(M) * cos(2 * L) - 0.5 * y * y * sin(4 * L) - 1.25 * e * e * sin(2 * M));
  const minutes = (date.getTime() / 60000) % 1440, ha = (minutes + eq + 4 * lon + 1440) % 1440 / 4 - 180;
  const h = Math.asin(sin(lat) * sin(de) + cos(lat) * cos(de) * cos(ha)) / RAD, az = Math.atan2(sin(ha), cos(ha) * sin(lat) - Math.tan(de * RAD) * cos(lat)) / RAD + 180;
  const lifted = h > 85 ? 0 : h > -0.575 ? 1.02 / Math.tan((h + 10.3 / (h + 5.11)) * RAD) / 60 : 0; // the air bends its light, so it is seen a little higher
  return { azimuth: (az + 360) % 360, height: h + lifted };
}

/** The moment on a day when the sun passes a height, in the morning or in the evening. */
export function whenAt(height, evening, day, lat, lon) {
  const noon = new Date(day);
  noon.setUTCHours(12, 0, 0, 0);
  noon.setTime(noon.getTime() - lon * 240000); // about noon by the sun
  let lo = noon.getTime(), hi = lo + (evening ? 1 : -1) * 43200000;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (sunAt(new Date(mid), lat, lon).height > height) lo = mid; else hi = mid; }
  return new Date(lo);
}

export const direction = ({ azimuth: a, height: h }, out = new Vector3()) => out.set(Math.sin(a * RAD) * Math.cos(h * RAD), Math.sin(h * RAD), -Math.cos(a * RAD) * Math.cos(h * RAD));

const AIR = /* glsl */`
  precision highp float;
  varying vec2 at;
  uniform float haze;
  uniform vec3 sun; // x: cosine of its distance from straight up, y: sine, z: unused
  uniform sampler2D through, many;
  const float RG = 6360., RT = 6460., PI = 3.14159265;
  const vec3 SUNLIGHT = vec3(1.474, 1.8504, 1.91198);
  void air(float h, out vec3 ray, out float mie, out vec3 gone) { // what scatters and what is lost per km at a height
    float r = exp(-h / 8.), m = exp(-h / 1.2) * haze, o = max(0., 1. - abs(h - 25.) / 15.);
    ray = vec3(5.802, 13.558, 33.1) * 1e-3 * r;
    mie = 3.996e-3 * m;
    gone = ray + 8.396e-3 * m + vec3(.650, 1.881, .085) * 1e-3 * o;
  }
  float reach(float r, float mu, float R, bool near) { // km along a line to a sphere, or -1
    float q = r * r * (mu * mu - 1.) + R * R;
    if (q < 0.) return -1.;
    return -r * mu + (near ? -sqrt(q) : sqrt(q));
  }
  bool ground(float r, float mu) { return mu < 0. && r * r * (mu * mu - 1.) + RG * RG >= 0.; }
  vec2 toThrough(float r, float mu) {
    float H = sqrt(RT * RT - RG * RG), p = sqrt(max(0., r * r - RG * RG)), d = max(0., reach(r, mu, RT, false));
    return vec2((d - (RT - r)) / (p + H - (RT - r)), p / H);
  }
  vec3 sunThrough(float r, float mu) { // sunlight that arrives there, fading as the sun sinks behind the Earth
    float edge = -sqrt(max(0., 1. - RG * RG / (r * r)));
    return texture2D(through, toThrough(r, max(mu, edge))).rgb * smoothstep(-.006, .006, mu - edge);
  }
  vec3 manyTimes(float r, float mu) { return texture2D(many, vec2(mu * .5 + .5, (r - RG) / (RT - RG))).rgb; }
  float rayPhase(float c) { return 3. / (16. * PI) * (1. + c * c); }
  float miePhase(float c) { const float g = .8; return 3. / (8. * PI) * (1. - g * g) * (1. + c * c) / ((2. + g * g) * pow(1. + g * g - 2. * g * c, 1.5)); }
`;
const THROUGH = /* glsl */`
  void main() {
    float H = sqrt(RT * RT - RG * RG), p = H * at.y, r = sqrt(p * p + RG * RG), d = RT - r + at.x * (p + H - RT + r);
    float mu = d < 1e-4 ? 1. : clamp((H * H - p * p - d * d) / (2. * r * d), -1., 1.), ds = reach(r, mu, RT, false) / 40.;
    vec3 sum = vec3(0.), ray, gone; float mie;
    for (int i = 0; i < 40; i++) { float t = (float(i) + .5) * ds; air(sqrt(r * r + t * t + 2. * r * mu * t) - RG, ray, mie, gone); sum += gone * ds; }
    gl_FragColor = vec4(exp(-sum), 1.);
  }`;
const MANY = /* glsl */`
  void main() { // light that was scattered more than once, as if it came evenly from everywhere
    float muS = at.x * 2. - 1., r = RG + .01 + at.y * (RT - RG - .02);
    vec3 S = vec3(sqrt(max(0., 1. - muS * muS)), muS, 0.), L2 = vec3(0.), F = vec3(0.);
    for (int i = 0; i < 64; i++) {
      float a = PI * (float(i / 8) + .5) / 4., c = 1. - (float(i % 8) + .5) / 4.;
      vec3 d = vec3(cos(a) * sqrt(1. - c * c), c, sin(a) * sqrt(1. - c * c));
      bool floor_ = ground(r, c);
      float len = floor_ ? reach(r, c, RG, true) : reach(r, c, RT, false), ds = len / 20.;
      vec3 T = vec3(1.), l = vec3(0.), f = vec3(0.), ray, gone; float mie;
      for (int j = 0; j < 20; j++) {
        vec3 q = vec3(0., r, 0.) + d * (float(j) + .3) * ds; float R = length(q);
        air(R - RG, ray, mie, gone);
        vec3 step_ = exp(-gone * ds), all = ray + mie, gain = (1. - step_) / max(gone, 1e-7);
        l += T * all * sunThrough(R, dot(q, S) / R) / (4. * PI) * gain;
        f += T * all * gain;
        T *= step_;
      }
      if (floor_) { vec3 q = vec3(0., r, 0.) + d * len; float m = dot(normalize(q), S); l += T * max(m, 0.) * sunThrough(RG + .01, m) * .3 / PI; }
      L2 += l / 64.; F += f / 64.;
    }
    gl_FragColor = vec4(L2 / (1. - F), 1.);
  }`;
const SKY = /* glsl */`
  void main() { // from 200 m up: across the angle away from the sun, upward the height over the horizon, finer near it
    float a = at.x * PI, e = at.y * at.y * PI * .5, r = RG + .2;
    vec3 d = vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e)), S = vec3(sun.y, sun.x, 0.);
    float c = dot(d, S), len = reach(r, d.y, RT, false), was = 0.;
    vec3 T = vec3(1.), l = vec3(0.), ray, gone; float mie;
    for (int j = 0; j < 48; j++) {
      float k = (float(j) + 1.) / 48., now = len * k * k, ds = now - was, t = was + ds * .4;
      vec3 q = vec3(0., r, 0.) + d * t; float R = length(q), m = dot(q, S) / R;
      air(R - RG, ray, mie, gone);
      vec3 step_ = exp(-gone * ds), Ts = sunThrough(R, m);
      l += T * ((ray * rayPhase(c) + mie * miePhase(c)) * Ts + (ray + mie) * manyTimes(R, m)) * (1. - step_) / max(gone, 1e-7);
      T *= step_;
      was = now;
    }
    gl_FragColor = vec4(l * SUNLIGHT, 1.);
  }`;

/** For any shader: the color of the sky in a direction, and air in front of what is far away. */
export const AIR_PARS = /* glsl */`
  uniform sampler2D airSky; uniform vec3 airSun, airLoss, airGain, airNightTop, airNightLow, airCloud; uniform float airNight, airClouds, airMurk; // airCloud: the color of the clouds, airClouds: how much of the sky they cover, airMurk: how much of what is behind it one meter of falling snow hides
  vec3 airColor(vec3 d) {
    float e = asin(clamp(d.y, 0., 1.)) / 1.5707963, c = dot(normalize(d.xz + 1e-5), normalize(airSun.xz + 1e-6)), a = acos(clamp(c, -1., 1.)) / 3.14159265;
    vec3 day = texture2D(airSky, vec2(a, max(sqrt(e), .5 / ${H}.))).rgb * airGain;
    float m = max(day.r, max(day.g, day.b)) + 1e-5; // near a low sun the haze shines so brightly that it would be one white spot: held back, so the glow keeps its shape
    day *= (m < .6 ? m : .6 + .5 * (1. - exp((.6 - m) / 1.5))) / m;
    return mix(day + airNight * mix(airNightLow, airNightTop, 1. - pow(1. - max(d.y, 0.), 3.5)), airCloud * (.88 + .24 * max(d.y, 0.)), airClouds);
  }
  vec3 airBetween(vec3 color, vec3 way) { // way: from the eye to the thing, in meters
    float far = length(way); vec3 T = exp(-airLoss * far), d = way / max(far, 1e-3);
    color = color * T + airColor(vec3(d.x, max(d.y, 0.) + .015, d.z)) * (1. - T);
    return airMurk > 0. ? mix(airCloud * .9, color, exp(-airMurk * far)) : color;
  }
`;
export const SH = /* glsl */`
  vec3 fromSky(vec3 c[9], vec3 n) { // light that falls from the sky and the ground onto a surface looking that way
    return max(c[0] + c[1] * n.y + c[2] * n.z + c[3] * n.x + c[4] * n.x * n.y + c[5] * n.y * n.z + c[6] * (3. * n.z * n.z - 1.) + c[7] * n.x * n.z + c[8] * (n.x * n.x - n.y * n.y), vec3(0.));
  }`;

const nine = () => Array.from({ length: 9 }, () => new Vector3());
const v3 = (a) => new Vector3(...a), _g = new Vector3();

export class Air {
  sun = { ...PHOTO };
  /** What every lit thing reads. */
  uniforms = {
    raw: { value: 0 }, // 1 while the picture is still to be developed, see finish.js
    airSky: { value: null }, airSun: { value: direction(PHOTO) }, airGain: { value: new Vector3(1, 1, 1) }, airLoss: { value: new Vector3(5.802, 13.558, 33.1).addScalar(8.396 * HAZE).multiplyScalar(1e-6) },
    airCloud: { value: new Vector3() }, airClouds: { value: 0 }, airMurk: { value: 0 },
    airNight: { value: 0 }, airNightTop: { value: v3([0.0009, 0.0018, 0.0048]) }, airNightLow: { value: v3([0.0091, 0.0160, 0.0423]) },
    sunLight: { value: new Vector3() }, skyLight: { value: nine() }, photoSun: { value: direction(PHOTO) }, photoSunLight: { value: new Vector3() }, photoSkyLight: { value: nine() },
  };

  constructor(renderer) {
    this.renderer = renderer;
    const table = (w, h, type) => new WebGLRenderTarget(w, h, { type, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, depthBuffer: false });
    this.tables = { through: table(256, 64, HalfFloatType), many: table(32, 32, HalfFloatType), sky: table(W, H, FloatType) };
    const u = this.u = { haze: { value: HAZE }, sun: { value: new Vector3() }, through: { value: null }, many: { value: null } };
    this.passes = Object.fromEntries(Object.entries({ through: THROUGH, many: MANY, sky: SKY }).map(([k, f]) => [k, new FullScreenQuad(new ShaderMaterial({
      uniforms: u, vertexShader: 'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: AIR + f, depthTest: false, depthWrite: false, blending: NoBlending }))]));
    this.#fill('through');
    u.through.value = this.tables.through.texture;
    this.#fill('many');
    u.many.value = this.tables.many.texture;
    this.pixels = new Float32Array(W * H * 4);
    this.#fromPhoto(PHOTO);
    // the sky as glossy things see it
    this.pmrem = new PMREMGenerator(renderer);
    this.mirror = new Scene();
    this.mirror.add(new Mesh(new SphereGeometry(10, 48, 24), new ShaderMaterial({ side: BackSide, uniforms: { ...this.uniforms, lawn: { value: new Vector3() } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 lawn;${AIR_PARS} void main(){vec3 n=normalize(d);gl_FragColor=vec4(min(mix(lawn,airColor(n),smoothstep(-.02,.02,n.y)),vec3(6.)),1.);}` })));
    this.set(PHOTO);
  }

  #fromPhoto(sun) {
    this.photoSun = { ...sun };
    this.scale = this.#measure(sun, [1, 1, 1]).flat.map((v) => 2 * Math.PI / v); // asphalt sends back 13 % of the light and stands at 0.27 in the pictures
    const p = this.#measure(sun, this.scale), u = this.uniforms;
    this.photo = p;
    direction(sun, u.photoSun.value);
    u.photoSunLight.value.copy(p.sun);
    u.photoSkyLight.value.forEach((v, i) => v.copy(p.sky[i]));
  }

  /** The sun Google's pictures of this place were taken under. */
  setPhoto(sun) { this.#fromPhoto(sun); this.set(this.sun); }

  #fill(name) { const { renderer } = this, was = renderer.getRenderTarget(); renderer.setRenderTarget(this.tables[name]); this.passes[name].render(renderer); renderer.setRenderTarget(was); }

  /** Paints the sky for a sun and adds up the light that comes from it. */
  #measure(sun, scale) {
    const s = direction(sun), { pixels: px } = this, sh = nine(), flat = [0, 0, 0], day = Math.max(sun.height, -18);
    this.u.sun.value.set(Math.sin(day * RAD), Math.cos(day * RAD), 0);
    this.#fill('sky');
    this.renderer.readRenderTargetPixels(this.tables.sky, 0, 0, W, H, px);
    const add = (d, L, w) => { const { x, y, z } = d, Y = [0.282095, 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)];
      for (let i = 0; i < 9; i++) { sh[i].x += L[0] * w * Y[i]; sh[i].y += L[1] * w * Y[i]; sh[i].z += L[2] * w * Y[i]; } };
    const d = new Vector3(), L = [0, 0, 0];
    for (let j = 0; j < H; j += 2) for (let i = 0; i < W; i += 4) {
      const v = (j + 1) / H, e = v * v * Math.PI / 2, w = Math.cos(e) * Math.PI * v * (2 / H) * (Math.PI * 4 / W);
      for (let c = 0; c < 3; c++) L[c] = (px[4 * (j * W + i + 1) + c] + px[4 * ((j + 1) * W + i + 2) + c]) / 2 * scale[c];
      for (const side of [1, -1]) { const a = sun.azimuth * RAD + side * (i + 2) / W * Math.PI; d.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); add(d, L, w); for (let c = 0; c < 3; c++) flat[c] += L[c] * w * d.y; }
    }
    const direct = this.#direct(sun.height).map((v, i) => v * scale[i]);
    for (let c = 0; c < 3; c++) flat[c] += direct[c] * Math.max(0, s.y);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 16; i++) { const y = -(j + 0.5) / 8, a = (i + 0.5) / 8 * Math.PI, r = Math.sqrt(1 - y * y); add(d.set(Math.cos(a) * r, y, Math.sin(a) * r), flat.map((f, c) => f * GRASS[c] / Math.PI), 2 * Math.PI / 128); }
    const A = [Math.PI * 0.282095, ...Array(3).fill(2.094395 * 0.488603), 0.785398 * 1.092548, 0.785398 * 1.092548, 0.785398 * 0.315392, 0.785398 * 1.092548, 0.785398 * 0.546274];
    return { sun: v3(direct), sky: sh.map((v, i) => v.multiplyScalar(A[i])), flat };
  }

  /** Direct sunlight on the ground after its way through the air. */
  #direct(height) {
    const mu = Math.sin(height * RAD), r = 6360.2, len = -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + 6460 ** 2)), n = 160, sum = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const a = (i / n) ** 2 * len, b = ((i + 1) / n) ** 2 * len, t = (a + b) / 2, h = Math.max(0, Math.sqrt(r * r + t * t + 2 * r * mu * t) - 6360), k = b - a;
      const R = Math.exp(-h / 8), M = 8.396 * HAZE * Math.exp(-h / 1.2), O = Math.max(0, 1 - Math.abs(h - 25) / 15);
      [5.802, 13.558, 33.1].forEach((v, c) => { sum[c] += (v * R + M + [0.65, 1.881, 0.085][c] * O) * 1e-3 * k; });
    }
    const up = Math.max(0, Math.min(1, (height + 0.55) / 0.9)); // it goes down over a few minutes, not at once
    return [1.474, 1.8504, 1.91198].map((v, c) => v * Math.exp(-sum[c]) * up * up * (3 - 2 * up));
  }

  moon = 1; // how much light there is at night: less under snow clouds
  clouds = 0; // how much of the sky they cover, 0 to 1
  murk = 0; // and how much of what is behind it one meter of falling snow hides

  /** Moves the sun. Eyes get used to less light, and so does the picture: exposure says by how much. */
  set(sun, { mirror = true } = {}) {
    this.sun = { ...sun };
    const u = this.uniforms, m = this.now = this.#measure(sun, this.scale), dark = Math.min(1, Math.max(0, (-3 - sun.height) / 7)), night = dark * dark * (3 - 2 * dark);
    // how bright the place is on the whole: the ground, and walls that face the sun. The eye and the camera make up for most of the rest.
    const g = (v) => v[0] * 0.3 + v[1] * 0.6 + v[2] * 0.1, all = (q) => g(q.flat) / 6.28 + (g(q.sun.toArray()) * 0.4 + g(q.sky[0].toArray())) / 3.65;
    const open = Math.min(8, Math.max(all(m) / all(this.photo), 1e-4) ** -0.72);
    this.exposure = open;
    this.night = night;
    u.airSky.value = this.tables.sky.texture;
    direction(sun, u.airSun.value);
    u.airGain.value.fromArray(this.scale).multiplyScalar(open * (1 - night));
    u.airNight.value = night * this.moon;
    u.sunLight.value.copy(m.sun).multiplyScalar(open * (1 - night));
    u.skyLight.value.forEach((v, i) => v.copy(m.sky[i]).multiplyScalar(open * (1 - night)));
    // moonlight: blue, soft, a little more from above
    u.skyLight.value[0].add(v3([0.052, 0.071, 0.170]).multiplyScalar(night * this.moon * Math.PI * 0.75));
    u.skyLight.value[1].add(v3([0.052, 0.071, 0.170]).multiplyScalar(night * this.moon * Math.PI * 0.35));
    // under clouds there is no sun, and the light comes from everywhere
    const k = u.airClouds.value = this.clouds, flat = 0.8 * (g(u.skyLight.value[0].toArray()) + 0.32 * g(u.sunLight.value.toArray()) * Math.max(0, u.airSun.value.y)), gray = [0.96, 0.99, 1.05];
    u.airMurk.value = this.murk;
    if (k) {
      u.sunLight.value.multiplyScalar(1 - 0.96 * k);
      u.skyLight.value.forEach((v, i) => { if (i > 1) v.multiplyScalar(1 - 0.85 * k); });
      u.skyLight.value[0].lerp(_g.set(...gray).multiplyScalar(flat * 0.82), k);
      u.skyLight.value[1].lerp(_g.set(...gray).multiplyScalar(flat * 0.2), k);
      u.airCloud.value.set(...gray).multiplyScalar(flat * 0.3);
    }
    // the color far away, for things that only know fog
    const low = [0, 0, 0];
    for (let i = 0; i < W; i += 8) for (let c = 0; c < 3; c++) low[c] += Math.min(0.9, this.pixels[4 * i + c] * u.airGain.value.getComponent(c)) * 8 / W;
    this.horizon = low.map((v, c) => { const clear = Math.min(1, v + night * this.moon * u.airNightLow.value.getComponent(c)); return clear + (0.9 * u.airCloud.value.getComponent(c) - clear) * k; });
    const ground = this.mirror.children[0].material.uniforms.lawn.value;
    ground.set(...m.flat.map((f, c) => f * open * (1 - night) * GRASS[c] / Math.PI + night * 0.01));
    if (mirror) { const old = this.reflections; this.reflections = this.pmrem.fromScene(this.mirror, 0, 0.1, 100); old?.dispose(); }
  }
}
