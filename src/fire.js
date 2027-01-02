// What glows when something blows up: thousands of embers, and what falls from the sky with its tail of fire and smoke. None of it is simulated: every ember only knows where, when and
// how fast it began, and the graphics card works out from that where it is now. All of it is laid over the dust, in the small picture the dust is painted in, so it costs next to nothing.
import { AddEquation, BufferAttribute, CustomBlending, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector3, Vector4, ZeroFactor } from 'three';
import { Beams } from './beams.js';
import { lands, rested } from './dust.js';
import { Puffs } from './puffs.js';
import { Twister } from './twister.js';

const MOST = 6000, PIECES = 160, TRAILS = 4, _v = new Vector3(), _back = new Matrix4();

/** What all of it needs: is it in front of everything else at this spot? And how much of the dust lies before it. */
const BEFORE = /* glsl */`
  uniform sampler2D depth, veil; uniform vec2 lens, ndc, dot1; uniform float heatOn; uniform vec4 cloud; // cloud: the middle of the dust as the camera sees it, and how far it reaches
  vec4 burns(vec3 c, float a) { return heatOn > .5 ? vec4(min(700., 60. * c.r), 0., 0., a) : vec4(c, a); } // the heat camera sees how hot it is
  float seen(float far) { // far: how far away it is
    vec2 at = gl_FragCoord.xy * dot1; float z = lens.y / (textureLod(depth, at, 0.).r * ndc.x + ndc.y + lens.x);
    return clamp((z - far) / (.02 * far) + 1., 0., 1.) * mix(1., textureLod(veil, at, 0.).a, smoothstep(-.8, .8, (far - cloud.z) / cloud.w));
  }`;

/** Where an ember is after t seconds. Light ones are stopped by the air at once and sail along with it, heavy ones fly on. */
const FLY = /* glsl */`
  attribute vec4 from, fast, kind; uniform float clock; // from: where and when, fast: how fast, and how high the ground is there, kind: how big, for how long, how hot, chance
  vec3 after(float t) {
    float k = mix(.35, 3., kind.w * kind.w), sway = 1. - 1. / (1. + t * (1. + 2. * kind.w)); vec3 end = vec3(1.5, -9.81 / k * mix(1., .34, kind.w), .75);
    return from.xyz + end * t + (fast.xyz - end) * (1. - exp(-k * t)) / k + step(kind.z, 3.5) * sway * kind.w * vec3(sin(t * 3.1 + kind.w * 91.), .5 * sin(t * 4.3 + kind.w * 57.), cos(t * 2.7 + kind.w * 23.));
  }
  float landed(float t) { // when it reaches the ground, or t
    if (after(t).y > fast.w) return t; float a = 0., b = t; for (int i = 0; i < 8; i++) { float m = .5 * (a + b); if (after(m).y > fast.w) a = m; else b = m; } return a;
  }`;

/** Is a spot inside of one of the last black clouds, or behind it, as the camera sees it? 0 to 1. Everything in the frame: the cloud grows for a second and then climbs. */
const HID = /* glsl */`
  uniform vec4 hearts[4]; uniform float born[4]; uniform vec3 eyeIn;
  float hid(vec3 p) {
    float most = 0.;
    for (int i = 0; i < 4; i++) {
      float t = clock - born[i]; if (t < .05 || t > 7.) continue; float R = hearts[i].w * min(1.2, .3 + 1.2 * t); vec3 o = p - eyeIn, m = hearts[i].xyz + vec3(0., .25 * R + 2. * t, 0.) - eyeIn; float far = length(o), along = dot(m, o) / far, off = dot(m, m) - along * along; if (off > R * R) continue;
      float front = along - sqrt(R * R - off); most = max(most, smoothstep(front, front + .3 * R, far) * smoothstep(7., 4.5, t));
    }
    return most;
  }`;

/** Embers. */
class Embers extends Mesh {
  next = 0;

  constructor(shared) {
    const g = new InstancedBufferGeometry(), a = (n) => new InstancedBufferAttribute(new Float32Array(MOST * n), n).setUsage(DynamicDrawUsage);
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('from', a(4));
    g.setAttribute('fast', a(4));
    g.setAttribute('kind', a(4));
    g.instanceCount = 0;
    super(g, new ShaderMaterial({ uniforms: shared, transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */`${FLY} ${HID}
        uniform vec2 dot1; varying vec3 at; varying vec3 heat; flat varying float behind; uniform float shutter;
        void main() {
          float t = clock - from.w; gl_Position = vec4(2., 2., 2., 1.); if (t < 0. || t > kind.y) return;
          float down = landed(t), before = max(0., min(down, t - shutter)); vec3 here = after(down); behind = hid(here); vec4 p = modelViewMatrix * vec4(here, 1.), q = modelViewMatrix * vec4(after(before), 1.); if (p.z > -.3 || q.z > -.3) return;
          vec4 a = projectionMatrix * p, b = projectionMatrix * q; vec2 u = a.xy / a.w, v = b.xy / b.w, go = (u - v) / dot1; float l = length(go), fat = max(kind.x * projectionMatrix[1][1] / a.w / dot1.y, 1.1); go = l > .01 ? go / l : vec2(1., 0.);
          float cool = t / kind.y, wink = .72 + .28 * sin(t * (17. + 23. * kind.w) + kind.w * 40.); heat = vec3(kind.z * pow(1. - cool, 1.3) * wink, min(1., 1.6 * fat / (l + 1.2 * fat)) * min(1., kind.x * projectionMatrix[1][1] / a.w / dot1.y / fat * 1.6 + .15), .5 * l / fat);
          vec2 s = mix(v, u, position.x) + (go * (position.x * 2. - 1.) + vec2(-go.y, go.x) * position.y) * fat * dot1; at = vec3(position.x * 2. - 1., position.y, -p.z); gl_Position = vec4(s, 0., 1.);
        }`,
      fragmentShader: /* glsl */`${BEFORE}
        varying vec3 at; varying vec3 heat; flat varying float behind;
        void main() {
          vec2 o = vec2(max(0., abs(at.x) * (heat.z + 1.) - heat.z), at.y); float h = heat.x, m = max(0., exp(-3.2 * dot(o, o)) - .04); vec3 c = mix(mix(vec3(.9, .07, .005), vec3(2., .50, .03), smoothstep(.12, .5, h)), vec3(4.2, 2.3, .55), smoothstep(.6, 1.2, h)) * (1. + 1.4 * exp(-9. * dot(o, o)));
          float k = m * min(1., h * 6.) * seen(at.z) * mix(1., textureLod(veil, gl_FragCoord.xy * dot1, 0.).a, behind); gl_FragColor = burns(c * k * heat.y, min(1., 1.4 * k * sqrt(heat.y)));
        }` }));
    this.frustumCulled = false;
  }

  /** n embers from around p. v: with what speed they are all carried along, wild: how fast they fly apart, up: how much of that goes up, big: meters, long: seconds, floor: how high the ground is. */
  burst(n, p, r, v, wild, up, big, long, floor, clock, hot = 1) {
    const { from, fast, kind } = this.geometry.attributes, first = this.next, one = () => (Math.random() - 0.5) * 2;
    for (let k = 0; k < n; k++) {
      const i = this.next, a = 2 * Math.PI * Math.random(), high = up * Math.random() + (1 - up) * one(), flat = Math.sqrt(Math.max(0, 1 - high * high)), s = wild * (0.25 + 1.1 * Math.random() ** 2);
      this.next = (i + 1) % MOST;
      if (i >= this.geometry.instanceCount) this.geometry.instanceCount = i + 1;
      from.setXYZW(i, p[0] + r * one(), p[1] + r * one(), p[2] + r * one(), clock + rested.s + 0.02 * Math.random());
      const go = [v[0] + s * flat * Math.cos(a), v[1] + s * high, v[2] + s * flat * Math.sin(a)];
      fast.setXYZW(i, ...go, lands(...p, ...go, floor) + 0.03);
      kind.setXYZW(i, big * (0.5 + Math.random() ** 3), long * (0.3 + Math.random()), hot * (0.7 + 0.6 * Math.random()), Math.random());
    }
    this.last = Math.max(this.last ?? 0, clock + rested.s + 1.3 * long);
    this.#send(first);
  }

  /** One that flies like after() says, big and heavy: what burns while it flies. */
  one(p, v, big, long, floor, clock) {
    const { from, fast, kind } = this.geometry.attributes, first = this.next, i = first;
    this.next = (i + 1) % MOST;
    this.geometry.instanceCount = Math.max(this.geometry.instanceCount, i + 1);
    from.setXYZW(i, ...p, clock + rested.s);
    fast.setXYZW(i, ...v, lands(...p, ...v, floor) + 0.1);
    kind.setXYZW(i, big, long, 1.5, 0);
    this.last = Math.max(this.last ?? 0, clock + rested.s + long);
    this.#send(first);
  }

  #send(first) {
    const { from, fast, kind } = this.geometry.attributes;
    for (const a of [from, fast, kind]) { if (this.next > first) a.addUpdateRange(4 * first, 4 * (this.next - first)); else { a.addUpdateRange(4 * first, 4 * (MOST - first)); if (this.next) a.addUpdateRange(0, 4 * this.next); } a.needsUpdate = true; }
  }

  clear() { this.geometry.instanceCount = this.next = this.last = 0; }
}

const NOISE = /* glsl */`
  float dice(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(dice(i), dice(i + vec2(1., 0.)), f.x), mix(dice(i + vec2(0., 1.)), dice(i + 1.), f.x), f.y); }
  float rough(vec2 p) { return .5 * soft(p) + .26 * soft(p * 2.1 + 7.) + .14 * soft(p * 4.3 + 3.) + .1 * soft(p * 8.9 + 11.); }`;

/** Smoke that something drew behind it while it burned: at.x across, at.y along it, old: how many seconds ago it was there. */
const SMOKE = /* glsl */`
  varying vec3 at, side; varying vec2 old; uniform vec3 sunLight, skyLight[9]; uniform float expose, lift;
  vec4 smoked(float lasts, float start) {
    float t = old.x, r = abs(at.x), n = rough(vec2(at.x * 1.6 + 3. + old.y, at.y * 2. - .1 * t)), dens = smoothstep(0., .62, 1. - r - 1.1 * (n - .28)) * exp(-t / lasts) * smoothstep(0., .03, t) * start * (.45 + 1.1 * soft(vec2(at.y * .4 + old.y, 2.))), a = min(.93, 1.25 * dens); if (a < .004) discard; a *= seen(at.z);
    float bulge = sqrt(max(0., 1. - at.x * at.x)), day = clamp(.5 + .5 * (at.x * side.y + .55 * bulge) + .8 * (n - .5), 0., 1.), fire = exp(-t * 5.5); vec3 sky = mix(skyLight[0], vec3(dot(skyLight[0], vec3(.2126, .7152, .0722))), .75) * lift;
    vec3 c = mix(vec3(.10, .09, .085), vec3(.30, .28, .265), smoothstep(.2, 3., t)) * .33 * (sky * (.45 + .55 * day) + sunLight * .5 * day * day) * expose + fire * mix(vec3(1.2, .17, .01), vec3(3.4, 1.5, .24), smoothstep(.34, .74, n + .22 * fire)) * (1. - .7 * r) * (.55 + .9 * smoothstep(.3, .7, soft(vec2(at.y * 1.7 + old.y, 4.))));
    return heatOn > .5 ? vec4(330. * fire * a, 0., 0., .3 * a) : vec4(c * a, a);
  }`;
const OVER = { side: DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneMinusSrcAlphaFactor };
const strip = (rows) => new PlaneGeometry(2, 1, 1, rows).translate(0, 0.5, 0);

/** The trails of pieces that fly and burn. */
class Trails extends Mesh {
  next = 0;
  last = 0;

  constructor(shared, lit) {
    const g = new InstancedBufferGeometry(), s = strip(26), a = (n) => new InstancedBufferAttribute(new Float32Array(PIECES * n), n).setUsage(DynamicDrawUsage);
    g.setAttribute('position', s.attributes.position);
    g.setIndex(s.index);
    for (const k of ['from', 'fast', 'kind']) g.setAttribute(k, a(4));
    g.instanceCount = 0;
    super(g, new ShaderMaterial({ uniforms: { ...shared, ...lit }, ...OVER,
      vertexShader: /* glsl */`${FLY} varying vec3 at, side; varying vec2 old; varying float where; flat varying float soil, burnt;
        void main() {
          float t = clock - from.w; gl_Position = vec4(2., 2., 2., 1.); if (t <= 0. || t > kind.y + 6.) return; float end = min(landed(min(t, kind.y)), t), u = end * position.y, d = .04 * end + .01; where = position.y; soil = step(3.5, kind.z); burnt = smoothstep(0., .3, t - end); old = vec2(t - u, from.x);
          vec3 p = after(u), way = after(u + d) - after(u - d); p += vec3(1.5, .5, .75) * .7 * old.x; vec4 m = modelViewMatrix * vec4(p, 1.); if (m.z > -.5) return; side = normalize(cross(normalize(mat3(modelViewMatrix) * way), normalize(m.xyz)));
          float back = 1. - position.y; m.xyz += side * position.x * kind.x * mix((.5 + 1.5 * sqrt(old.x)) * smoothstep(-.04, .10, position.y), (.03 + 1.25 * pow(old.x, .62)) * (1. + 1.4 * back * back), soil); at = vec3(position.x, mix(u, (1. - exp(-3. * u)) / 3., soil) * length(fast.xyz) * .22, -m.z); gl_Position = projectionMatrix * m;
        }`,
      fragmentShader: /* glsl */`${BEFORE} ${NOISE} ${SMOKE} varying float where; flat varying float soil, burnt;
        vec4 earthed() { // earth that flies ahead of a blast, and the dust it loses on the way: streaks with a sharp tip, and after a while only a haze
          float t = old.x, r = abs(at.x), fresh = smoothstep(1.5, .1, t), n = mix(rough(vec2(at.x * 1.5 + 3. + old.y, at.y * .9)), rough(vec2(at.x * 3.2 + old.y, at.y * .22 + 9.)), .7 * fresh), dens = smoothstep(0., .7, 1.04 - r - (1.15 + .9 * smoothstep(.3, 1.5, t)) * (n - .3)) * exp(-t / 1.1) * smoothstep(0., .012, t) * smoothstep(4., 2., t) * smoothstep(0., .4, where) * mix(1., smoothstep(1., .75, where), smoothstep(.2, 1.1, t)), a = min(.9, 1.2 * dens); if (a < .004) discard; a *= seen(at.z) * mix(textureLod(veil, gl_FragCoord.xy * dot1, 0.).a, 1., smoothstep(.45, .95, where)); // it comes out of the cloud: only its tip is in front of it
          float bulge = sqrt(max(0., 1. - at.x * at.x)), day = clamp(.5 + .5 * (at.x * side.y + .55 * bulge) + .8 * (n - .5), 0., 1.); vec3 sky = mix(skyLight[0], vec3(dot(skyLight[0], vec3(.2126, .7152, .0722))), .75) * lift;
          return heatOn > .5 ? vec4(0., 0., 0., .25 * a) : vec4(mix(vec3(.085, .062, .04), vec3(.40, .31, .20), smoothstep(.25, 2.6, t)) * .33 * (sky * (.45 + .55 * day) + sunLight * .55 * day * day) * expose * a, a);
        }
        void main() { gl_FragColor = soil > .5 ? earthed() : smoked(1.5, smoothstep(.02, .3, where) * mix(1., smoothstep(1., .8, where), burnt)); }` }));
    this.frustumCulled = false;
    this.renderOrder = 1;
  }

  /** p, v: where it begins and how fast, big: how wide its trail is, long: for how long it burns. soil: it is a clod of earth that the air stops soon, and does not burn. */
  add(p, v, big, long, floor, clock, soil = false) {
    const { from, fast, kind } = this.geometry.attributes, i = this.next;
    this.next = (i + 1) % PIECES;
    this.geometry.instanceCount = Math.max(this.geometry.instanceCount, i + 1);
    from.setXYZW(i, ...p, clock + rested.s);
    fast.setXYZW(i, ...v, lands(...p, ...v, floor) + 0.1);
    kind.setXYZW(i, big, long, soil ? 4 : 1, soil ? 1 : 0);
    for (const a of [from, fast, kind]) a.needsUpdate = true;
    this.last = Math.max(this.last, clock + rested.s + long + 6);
  }

  clear() { this.geometry.instanceCount = this.next = this.last = 0; }
}

/** What comes down burning: its smoke, which stays in the sky for a while, and the fire around it. A strip along its way that always faces the camera. */
class Comet extends Group {
  constructor(shared, light) {
    super();
    const own = this.own = { a: { value: new Vector3() }, b: { value: new Vector3() }, way: { value: new Vector3(0, -1, 0) }, when: { value: new Vector3() }, big: { value: 2.5 }, flies: { value: 0 } }; // a: where it came from, b: where it is, when: it began, and it hit, big: its radius
    const uniforms = { ...shared, ...own, ...light }, head = 'uniform vec3 a, b, way, when; uniform float big, flies, clock;';
    this.smoke = new Mesh(strip(60), new ShaderMaterial({ uniforms, ...OVER,
      vertexShader: /* glsl */`${head} ${NOISE} varying vec3 at, side; varying vec2 old;
        void main() {
          float u = position.y, t = mix(when.x, when.y, u); old = vec2(clock - t, 0.); vec3 p = mix(a, b, u), wob = vec3(soft(vec2(u * 23., 1.)), soft(vec2(u * 23., 5.)), soft(vec2(u * 23., 9.))) - .5; // the air takes it along and pulls it apart
          p += vec3(1.5, .35, .75) * .8 * max(old.x, 0.) + (wob * 2.4 + 5. * (vec3(soft(vec2(u * 6., 2.)), soft(vec2(u * 6., 6.)), soft(vec2(u * 6., 8.))) - .5)) * min(max(old.x, 0.), 5.); vec4 m = modelViewMatrix * vec4(p, 1.); vec3 w = normalize(mat3(modelViewMatrix) * way); side = normalize(cross(w, normalize(m.xyz)));
          m.xyz += side * position.x * big * (.55 + .75 * sqrt(max(old.x, 0.))); at = vec3(position.x, u * distance(a, b) / 9., -m.z); gl_Position = old.x < 0. ? vec4(2., 2., 2., 1.) : projectionMatrix * m;
        }`,
      fragmentShader: /* glsl */`${BEFORE} ${NOISE} ${SMOKE} void main() { gl_FragColor = smoked(6.5, 1.); }` }));
    this.fire = new Mesh(strip(1), new ShaderMaterial({ uniforms, side: DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
      vertexShader: /* glsl */`${head} varying vec3 at, ray; flat varying vec3 mid, to;
        void main() { // from in front of it to far behind it
          float far = min(big * 34., distance(a, b) + big * 4.); vec3 p = b + way * (big * 4. - (1. - position.y) * far); vec4 m = modelViewMatrix * vec4(p, 1.), h = modelViewMatrix * vec4(b, 1.); vec3 w = normalize(mat3(modelViewMatrix) * way), s = normalize(cross(w, normalize(h.xyz))); mid = h.xyz; to = w;
          m.xyz += s * position.x * big * 4.; ray = m.xyz; at = vec3(position.x * 4., (1. - position.y) * far / big - 4., -m.z); gl_Position = flies > 0. ? projectionMatrix * m : vec4(2., 2., 2., 1.);
        }`,
      fragmentShader: /* glsl */`${BEFORE} ${NOISE} varying vec3 at, ray; flat varying vec3 mid, to; uniform float clock, big;
        void main() { // at.x: across, at.y: how far behind it, both in its radius
          float x = at.x, s = at.y, back = max(s, 0.), f = rough(vec2(x * 1.7 + 9., s * .30 - clock * 17.)), g = rough(vec2(x * 4.4 - 5., s * .75 - clock * 34.)), front = length(vec2(x, min(s, 0.) * 1.3));
          float wide = (1.2 + .10 * min(back, 5.)) * mix(1., .30, smoothstep(3., 30., back)) + (.5 + .05 * back) * (g - .5) + .7 * (f - .5), body = smoothstep(wide, wide * .3, front), lick = smoothstep(.22 + .016 * back, .52 + .018 * back, f * .55 + g * .5 + .10);
          float heat = body * lick * exp(-back * .075) * smoothstep(31., 18., back) * (1.25 - .45 * front / max(wide, .1));
          vec3 c = heat * mix(mix(vec3(1.3, .16, .01), vec3(2.4, .85, .06), smoothstep(.12, .5, heat)), vec3(4.4, 2.7, .7), smoothstep(.7, 1.25, heat)) * 1.2;
          // the stone itself: glowing cracks, and white where it meets the air. d: how far the look passes its middle, in its radius
          vec3 dir = normalize(ray); float along = dot(dir, mid), d = sqrt(max(0., dot(mid, mid) - along * along)) / big, ball = smoothstep(1.02, .95, d) * smoothstep(-.7, -.1, to.z);
          c += smoothstep(1.75, .95, d) * vec3(3.2, 2., .7) * (.55 + .45 * smoothstep(.3, .7, g)) + .55 * exp(-1.25 * max(0., d - 1.)) * vec3(1.7, .55, .08);
          if (ball > 0.) {
            vec3 n = (dir * (along - sqrt(max(0., 1. - d * d)) * big) - mid) / big, o = (vec4(n, 0.) * viewMatrix).xyz; float v = rough(o.xy * 2.4 + o.z * 1.7 + 3.), veins = smoothstep(.075, .0, abs(v - .5));
            c = mix(c, vec3(1.5, .34, .02) * (.10 + 1.9 * veins) + smoothstep(-.1, 1., dot(n, to)) * vec3(4.6, 2.7, .75) * (.5 + v), ball);
          }
          c *= smoothstep(4., 2.4, abs(x)) * smoothstep(-4., -2.6, s); gl_FragColor = burns(c * seen(at.z - 1.6 * big), 0.);
        }` }));
    for (const m of [this.smoke, this.fire]) { m.frustumCulled = false; this.add(m); }
    this.smoke.renderOrder = 1;
    this.fire.renderOrder = 2;
    this.visible = false;
  }
}

/** All of it together, in the frame of the smashing. */
export class Fire {
  #tied = null;

  constructor(renderer, light) {
    this.renderer = renderer;
    const shared = this.shared = { clock: { value: 0 }, shutter: { value: 1 / 50 }, dot1: { value: new Vector2() }, cloud: { value: new Vector4(0, 0, 1e6, 1) }, veil: { value: null }, depth: { value: null }, lens: { value: new Vector2() }, ndc: { value: new Vector2() }, heatOn: light.uniforms.heatOn, hearts: { value: Array.from({ length: 4 }, () => new Vector4()) }, born: { value: new Array(4).fill(-99) }, eyeIn: { value: new Vector3() } };
    this.scene = new Scene();
    this.scene.matrixWorldAutoUpdate = false;
    const { sunLight, skyLight, expose, lift } = light.uniforms, lit = { sunLight, skyLight, expose, lift };
    this.embers = new Embers(shared);
    this.trails = new Trails(shared, lit);
    this.comets = Array.from({ length: TRAILS }, () => new Comet(shared, lit));
    this.puffs = new Puffs(shared, lit, { before: BEFORE, noise: NOISE, over: OVER });
    this.embers.renderOrder = 3;
    this.beams = new Beams(shared, { before: BEFORE, over: OVER });
    this.twister = new Twister(shared, lit, { before: BEFORE, over: OVER });
    this.scene.add(this.twister, this.puffs, this.trails, this.embers, this.beams, ...this.comets);
  }
  #next = 0;
  #heart = 0;
  /** A black cloud: no spark shines through it. p: its middle, R: how far it will reach. */
  hides(p, R, clock) { const { hearts, born } = this.shared, k = this.#heart = (this.#heart + 1) % 4; hearts.value[k].set(...p, R); born.value[k] = clock + rested.s; }

  /** Something comes down burning. id: which one, p: from where, big: its radius. */
  comet(id, p, big, clock) {
    const c = this.comets[this.#next = (this.#next + 1) % TRAILS], { a, b, when, flies } = c.own;
    c.which = id;
    a.value.fromArray(p);
    b.value.fromArray(p);
    when.value.set(clock + rested.s, clock + rested.s, 0);
    c.own.big.value = big;
    flies.value = 1;
    c.visible = true;
    this.on = true;
  }

  /** It is here now. at: a Vector3. */
  fly(id, at, clock) {
    const c = this.comets.find((x) => x.which === id && x.own.flies.value);
    if (!c) return;
    const { a, b, way, when } = c.own;
    if (at.distanceToSquared(a.value) > 1) way.value.copy(at).sub(a.value).normalize();
    b.value.copy(at);
    const now = clock + rested.s;
    if (now > when.value.y) { const n = Math.min(12, Math.ceil((now - when.value.y) * 500)), w = way.value; this.embers.burst(n, at.toArray(), 0.8 * c.own.big.value, [60 * w.x, 60 * w.y, 60 * w.z], 16, 0.1, 0.07, 1.3, -1e4, clock, 1.1); } // sparks fly off it
    when.value.y = now;
  }

  /** The one that burns in the sky right now, or null. */
  get falling() { return this.comets.find((c) => c.visible && c.own.flies.value) ?? null; }

  /** Something went off there: the one that burned closest to it is down. The others still burn on their way. */
  land(at) {
    let best = null, least = 45;
    for (const c of this.comets) { const far = c.own.flies.value ? c.own.b.value.distanceTo(at) : Infinity; if (far < least) { least = far; best = c; } }
    if (best) best.own.flies.value = 0;
  }

  get busy() { return this.on; }

  /** clock: the one of the air (dust.js, rested), everything else here gets the one of the physics. */
  tick(clock) {
    this.shared.clock.value = clock;
    if (this.puffs.busy) { this.puffs.send(); if (clock > this.puffs.last) this.puffs.clear(); else this.on = true; }
    if (this.twister.visible) this.on = true;
    if (this.beams.busy(clock)) this.on = true; else if (this.beams.geometry.instanceCount) this.beams.clear();
    if (!this.on) return;
    for (const c of this.comets) { if (c.visible && c.own.flies.value && clock > c.own.when.value.y + 1.5) c.own.flies.value = 0; /* nobody has seen it for a while */ if (c.visible && !c.own.flies.value && clock > c.own.when.value.y + 24) c.visible = false; }
    if (this.embers.geometry.instanceCount && clock > this.embers.last + 0.5) this.embers.clear();
    if (this.trails.geometry.instanceCount && clock > this.trails.last) this.trails.clear();
    this.on = Boolean(this.embers.geometry.instanceCount + this.trails.geometry.instanceCount) || this.puffs.busy || this.twister.visible || this.beams.busy(clock) || this.comets.some((c) => c.visible);
  }

  clear() { this.embers.clear(); this.trails.clear(); this.puffs.clear(); this.beams.clear(); this.twister.show(null); this.shared.born.value.fill(-99); for (const c of this.comets) { c.visible = false; c.own.flies.value = 0; } this.on = false; }

  /** Has the graphics card translate all of it before the first explosion needs it. */
  warm(target, camera, finish) {
    this.#tie(finish);
    this.renderer.setRenderTarget(target);
    this.renderer.compile(this.scene, camera);
  }

  #tie(finish) { // the numbers of the last steps are looked up right there
    if (this.#tied === finish) return;
    this.#tied = finish;
    for (const m of [this.puffs, this.embers, this.trails, this.beams, this.twister, ...this.comets.flatMap((c) => [c.smoke, c.fire])]) for (const k of ['depth', 'lens', 'ndc']) m.material.uniforms[k] = finish[k];
  }

  /** Lays it over the dust. target: the small picture of the dust, veil: the same before it was smoothed, frame: the matrix of the frame, box: where the dust is, finish: the numbers of the last steps (finish.js). */
  draw(target, veil, camera, frame, box, finish) {
    if (!this.on) return;
    const { shared: u, renderer, scene } = this, auto = renderer.autoClear;
    this.#tie(finish);
    u.veil.value = veil.texture;
    u.dot1.value.set(1 / target.width, 1 / target.height);
    if (box) { _v.set(box.x, box.y + 0.35 * box.high, box.z).applyMatrix4(frame).applyMatrix4(camera.matrixWorldInverse); u.cloud.value.set(0, 0, -_v.z, 0.55 * box.half); } else u.cloud.value.set(0, 0, 1e6, 1);
    u.eyeIn.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(_back.copy(frame).invert());
    for (const m of scene.children) { m.matrixWorld.copy(frame); for (const k of m.children) k.matrixWorld.copy(frame); }
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.autoClear = auto;
  }
}
