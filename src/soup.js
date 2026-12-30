// Low clouds, the kind one lands through: from above a white sea in the sun, inside of them nothing at all, and below them gray light and half a mile of sight. Heights are heights in the scene, in meters.
import { BackSide, BoxGeometry, CustomBlending, DataTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, OneFactor, OneMinusSrcAlphaFactor, RedFormat, RepeatWrapping, ShaderMaterial, Vector2, Vector3, ZeroFactor } from 'three';
import { AIR_PARS, SH } from './air.js';

const INSIDE = 3.9 / 45, HILLS = 170, SOFT = 18, N = 256, step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const LAYERS = [[3100, 0, 0.52], [640, 2.1, 0.15], [17300, 0.9, 0.33]].map(([wide, turn, much]) => ({ wide, much, c: Math.cos(turn), s: Math.sin(turn) })); // the same domes three times: how wide the whole picture of them is, turned how far, and how much of the hills they are

/** What the air is like at a height. clouds: { base, top: right there, sees: how far one sees under them, middle: a height that is deep inside of them everywhere }. murk: how much one meter of it hides, cover: how much of the sky is gone, white: 1 at the top of them, 0 from their middle down. */
export function inside(y, { base, top, sees, middle = (base + top) / 2 }) {
  const down = step(top + 3, top - SOFT, y), out = step(base + SOFT / 2, base - SOFT / 2, y), below = 3.9 / sees;
  const murk = down === 0 ? 0 : Math.exp(Math.log(1e-5) * (1 - down) + (Math.log(INSIDE) * (1 - out) + Math.log(below) * out) * down);
  return { murk, cover: step(top + 3, top - SOFT / 2, y), white: Math.min(1, Math.max(0, (y - middle) / Math.max(1, top - middle))) };
}

/** Heaps of round domes with creases between them, as in the tops of clouds: how high, 0 to 1. It fits together at its edges. */
export function domes(n = N) {
  const sum = new Float32Array(n * n), dice = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  [[5, 1], [11, 0.5], [23, 0.24]].forEach(([k, much], o) => {
    const top = new Float32Array(n * n), cell = n / k;
    for (let i = 0; i < k * k; i++) {
      const x = (i % k + dice(i % k, Math.floor(i / k), o)) * cell, y = (Math.floor(i / k) + dice(Math.floor(i / k), i % k, o + 9)) * cell, r = (0.72 + 0.5 * dice(i, o, 3)) * cell;
      for (let v = Math.ceil(y - r); v <= y + r; v++) for (let u = Math.ceil(x - r); u <= x + r; u++) { const h = 1 - ((u - x) ** 2 + (v - y) ** 2) / (r * r), at = ((v % n + n) % n) * n + (u % n + n) % n; if (h > top[at]) top[at] = h; }
    }
    for (let i = 0; i < n * n; i++) sum[i] += much / 1.74 * Math.sqrt(top[i]);
  });
  return sum;
}

export class Soup {
  now = null; // the clouds: { base, top, sees }, or none. top: of the highest domes
  drift = new Vector2(); // the wind takes them along
  #dark = false;
  #mesh = null;
  #gray = new Vector3();
  #domes = null;
  #span = new Vector2(0, 1);

  /** relight(gray, quick): makes the light of the scene new, with or without a gray sky over it. quick: it is only asked how gray that would be. */
  constructor({ scene, light, air, relight }) { Object.assign(this, { scene, light, air, relight }); }

  #make() {
    const d = this.#domes = domes(), some = [];
    for (let i = 0; i < 4000; i++) some.push(this.#hill((i * 754.877) % 17300, (i * 569.84) % 17300)); // so that they use all of their height
    some.sort((a, b) => a - b);
    this.#span.set(some[20], 1 / (some[3980] - some[20]));
    const puffs = Object.assign(new DataTexture(Uint8Array.from(d, (v) => Math.min(255, 255 * v)), N, N, RedFormat), { wrapS: RepeatWrapping, wrapT: RepeatWrapping, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, unpackAlignment: 1, needsUpdate: true });
    const { airSky, airSun, airLoss, airGain, airNightTop, airNightLow, airCloud, airNight, airClouds, airMurk, sunLight, skyLight, heatOn, ndc } = this.light.uniforms, f = (v) => v.toFixed(4);
    const m = new ShaderMaterial({ side: BackSide, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
      uniforms: { airSky, airSun, airLoss, airGain, airNightTop, airNightLow, airCloud, airNight, airClouds, airMurk, sunLight, skyLight, heatOn, ndc, puffs: { value: puffs }, dot1: { value: 0.001 }, drift: { value: this.drift }, span: { value: this.#span }, top: { value: 0 }, fade: { value: 1 } },
      vertexShader: 'varying vec3 there; void main() { vec4 p = modelMatrix * vec4(position, 1.); there = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      // A walk along the line of sight. Outside of the clouds it takes long steps, inside of them short ones, and adds up how much of the light of each spot gets here.
      fragmentShader: /* glsl */`${AIR_PARS}${SH} uniform vec3 sunLight, skyLight[9]; uniform vec2 drift, span, ndc; uniform mat4 projectionMatrix; uniform float heatOn, dot1, top, fade; uniform sampler2D puffs; varying vec3 there;
        float tops(vec2 p, float px) {
          p += drift; float h = 0.;
          ${LAYERS.map((l) => `h += textureLod(puffs, vec2(${f(l.c)} * p.x - ${f(l.s)} * p.y, ${f(l.s)} * p.x + ${f(l.c)} * p.y) / ${f(l.wide)}, log2(max(1., px * ${f(N / l.wide)}))).r * ${f(l.much)};`).join(' ')}
          return top - ${f(HILLS)} * (1. - clamp((h - span.x) * span.y, 0., 1.));
        }
        void main() {
          if (heatOn > .5) discard;
          vec3 eye = cameraPosition, way = normalize(there - eye); float t = 0.;
          if (eye.y > top) { if (way.y > -.0015) discard; t = (top - eye.y) / way.y; }
          float slope = abs(way.y), go = 0., was = 0., left = 1., first = 0., mu = dot(way, airSun);
          vec3 sum = vec3(0.), sky = fromSky(skyLight, vec3(0., 1., 0.)) * .36, sun = sunLight * (.11 + .1 * pow(max(mu, 0.), 6.)); // toward the sun their edges shine
          for (int i = 0; i < 60; i++) {
            vec3 p = eye + way * t; if (t > 43000. || (way.y > 0. && p.y > top)) break;
            float px = t * dot1 / sqrt(max(slope, .06)) + t * t * 6e-6, gap = p.y - tops(p.xz, px);
            if (gap > 0.) { was = gap; go = max(gap / (slope + .4 / (1. + px * .03)), 4. + t * .012); t += go; continue; } // far away the hills are smoother, and the steps may be longer
            for (int k = 0; k < 2 && was > 0.; k++) { // exactly to where they begin, or every step would leave a line on them
              float back = go * -gap / (was - gap); p = eye + way * (t - back); float g = p.y - tops(p.xz, px);
              if (g > 0.) { was = g; go = back; } else { t -= back; go -= back; gap = g; }
            }
            if (was > 0.) t -= go * -gap / (was - gap);
            float d = max(7., t * .006); was = 0.; go = 0.;
            for (int k = 0; k < 13; k++) {
              vec3 q = eye + way * (t + d * .5); float deep = tops(q.xz, px) - q.y; t += d;
              if (deep > 0.) {
                float a = 1. - exp(-d * .06 * smoothstep(-3., 15., deep));
                float near1 = max(0., tops(q.xz + airSun.xz * 34., max(px, 9.)) - q.y - airSun.y * 34.), far1 = max(0., tops(q.xz + airSun.xz * 130., max(px, 30.)) - q.y - airSun.y * 130.);
                float lit = .07 + .93 * exp(-(deep * .5 + near1 * .7 + far1 * .6) / 30.), open = mix(.52, 1., smoothstep(top - ${f(HILLS)}, top - ${f(HILLS * 0.2)}, q.y)) * mix(.8, 1., exp(-deep / 26.));
                sum += left * a * (sun * lit + sky) * open; left *= 1. - a;
                if (first == 0. && left < .6) first = t;
                if (left < .02) break;
              } else if (k > 0 && deep < -4.) break;
              d *= 1.32;
            }
            if (left < .02) break;
          }
          if (way.y < 0. && left > .02) { t = min(max(t, (eye.y - top + 60.) / slope), 43500.); sum += left * (sun * .66 + sky) * .9; left = 0.; } // too far away for single hills
          float much = (1. - left) * fade; if (much < .004) discard;
          if (first == 0.) first = t;
          vec3 c = sum / (1. - left); float off = degrees(acos(clamp(-mu, -1., 1.)));
          if (off < 14.) { vec3 r = off / vec3(3., 2.55, 2.2); c *= 1. + .3 * exp(-r * 1.15) * cos(6.2831853 * r); } // around the shadow of whoever flies there: a glory, rings of color as every pilot knows them
          c = airBetween(c, way * first);
          gl_FragColor = vec4(c * much, much);
          vec4 z = projectionMatrix * (viewMatrix * vec4(eye + way * first, 1.)); gl_FragDepth = (z.z / z.w - ndc.y) / ndc.x;
        }` });
    const mesh = this.#mesh = new Mesh(new BoxGeometry(2000, 2000, 2000), m);
    Object.assign(mesh, { frustumCulled: false, visible: false, renderOrder: 1 });
    mesh.userData.soup = true;
    this.scene.add(mesh);
  }

  /** The hills as the shader has them, 0 to 1. */
  #hill(x, z) {
    let sum = 0;
    for (const { wide, much, c, s } of LAYERS) {
      const u = (c * x - s * z) / wide * N - 0.5, v = (s * x + c * z) / wide * N - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, at = (p, q) => this.#domes[((q % N + N) % N) * N + (p % N + N) % N];
      sum += much * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b);
    }
    return sum;
  }

  /** How high the clouds reach at one spot of the scene. */
  topAt(x, z) { return this.now.top - HILLS * (1 - Math.min(1, Math.max(0, (this.#hill(x + this.drift.x, z + this.drift.y) - this.#span.x) * this.#span.y))); }

  /** The scene moved its middle: everything in it is now this much farther along. */
  shift(x, z) { this.drift.x -= x; this.drift.y -= z; }

  get mesh() { return this.#mesh; }

  /** Puts clouds there, or takes them away with null. */
  set(clouds) {
    this.now = clouds;
    if (!clouds) { if (this.#mesh) this.#mesh.visible = false; this.#dark = false; this.relight(false); return; }
    if (!this.#mesh) this.#make();
    this.#dark = null;
  }

  /** The light of the scene was changed by somebody else. */
  fresh() { if (this.now) this.#dark = null; }

  /** When the eye is above them: from how high on nothing can be seen anymore over a piece of ground, wide: half its width. Otherwise null. */
  get cover() { return this.#mesh?.visible ? this.#least : null; }
  #least = (x, z, wide) => { let y = this.topAt(x, z); const w = 0.7 * wide; for (const [a, b] of [[w, 0], [-w, 0], [0, w], [0, -w]]) y = Math.min(y, this.topAt(x + a, z + b)); return y - 2.2 * SOFT; };

  /** Is one under them, where the light is gray? */
  get gray() { return Boolean(this.now) && this.#dark === true; }

  /** Once per picture, after everybody knows where the eye is. dot: how large a pixel is one meter away. */
  tick(dt, eye, dot) {
    const { now, light: { uniforms: u } } = this;
    if (!now) return;
    const least = now.base + 2 * SOFT, middle = (now.base + Math.max(least, now.top - HILLS)) / 2, top = Math.max(least, this.topAt(eye.x, eye.z)), { murk, cover, white } = inside(eye.y, { ...now, top, middle }), dark = eye.y < middle;
    if (dark !== this.#dark) { // the sun goes out in the middle of them, where nobody sees it
      this.#dark = dark;
      this.relight(true, true);
      this.#gray.copy(u.airCloud.value);
      this.relight(dark);
    }
    const m = this.#mesh, sun = u.sunLight.value, sky = u.skyLight.value[0], k = 0.75 * white; // brighter toward the top
    u.airMurk.value = murk;
    u.airClouds.value = cover;
    if (!dark) u.airCloud.value.set(...[0, 1, 2].map((c) => this.#gray.getComponent(c) * (1 - k) + Math.min(1.05, sun.getComponent(c) * 0.24 + sky.getComponent(c) * 0.9) * k)); else u.airCloud.value.copy(this.#gray);
    const { fog } = this.scene, cloud = u.airCloud.value; // what is not made of our own shaders only knows this one
    fog.density = Math.max(0.00004, 0.8 * murk);
    fog.color.setRGB(...[0, 1, 2].map((c) => this.air.horizon[c] * (1 - cover) + 0.9 * cloud.getComponent(c) * cover));
    const v = m.material.uniforms;
    v.fade.value = step(top - 2.6 * SOFT, top - SOFT, eye.y);
    m.visible = v.fade.value > 0;
    m.position.copy(eye);
    v.top.value = now.top;
    v.dot1.value = dot;
    this.drift.x += dt * 3;
  }
}
