// The glass in front of a pilot: green lines that lie on the world itself, as far away as the horizon, so they fit for one eye, for two, and in every zoom. The horizon with the headings on it, a ladder of angles, where the nose points and how
// the drone banks, the circle that shows where it really flies to (not where it looks), how it gets faster or slower next to it, and a plain + in the middle for whoever only wants that.
import { BufferAttribute, Color, CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3 } from 'three';
import { Letters } from './letters.js';

const RAD = Math.PI / 180, G = 9.80665, MOST = 1400, STORE = 'drone_glass';
export const GLASS = ['off', 'plus', 'all'], NAMES = { off: 'OFF', plus: 'ONLY THE +', all: 'ALL OF IT' };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** A direction. way: degrees or radians from north to the east, up: over the horizon, both in radians. */
export const toward = (way, up) => [Math.sin(way) * Math.cos(up), Math.sin(up), -Math.cos(way) * Math.cos(up)];
const plus = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** How far apart the rungs are when one sees so many degrees from top to bottom: six to ten of them fit into the picture. */
export const rungs = (sees) => [1, 2, 5, 10].find((s) => sees / s <= 10) ?? 10;

/** Everything that is on the glass, as lines and words in the directions of the world: { lines: [[from, to, thick, faint]], words: [[at, x, y, text, big]] }.
 *  way: where the nose points from above, nose: how high it points, bank: how it lies in the curve, right wing down (all in radians), vel: [x, y, z] in m/s, gain: how it gets faster along its way, m/s per second, look: { way, up } of the middle of the picture,
 *  sees: degrees from top to bottom, wide: from side to side, turn: how far a compass points to the east of north here, slope: is there a glide path to fly on? notes: [[x, y, text, how large, -1 it ends there, 0 in the middle, 1 it begins there]] on the glass itself. */
export function figures({ way, nose, bank, vel, gain = 0, look, sees, wide, turn = 0, slope = false, only = false, notes = [] }) {
  const lines = [], words = [], k = Math.tan(sees * RAD / 2) / Math.tan(25 * RAD), mid = toward(look.way, look.up), side = [Math.cos(look.way), 0, Math.sin(look.way)], up = unit([mid[1] * side[2] - mid[2] * side[1], mid[2] * side[0] - mid[0] * side[2], mid[0] * side[1] - mid[1] * side[0]].map((v) => -v));
  const at = (x, y) => unit(plus(plus(mid, side, x * k), up, y * k)), line = (a, b, thick = 1, faint = 1) => lines.push([a, b, thick, faint]), path = (l, thick, faint) => { for (let i = 1; i < l.length; i++) line(l[i - 1], l[i], thick, faint); };
  for (const s of [-1, 1]) { line(at(s * 0.0075, 0), at(s * 0.028, 0), 1.15); line(at(0, s * 0.0075), at(0, s * 0.028), 1.15); }
  if (only) return { lines, words };
  for (const [x, y, text, big, s] of notes) words.push([at(x, y), 0, -big / 2, text, big, s]);

  // the ladder, around where the nose points
  const step = rungs(sees), first = Math.ceil((look.up / RAD - sees * 0.62) / step) * step, last = Math.min(90, look.up / RAD + sees * 0.62), r = [Math.cos(way), 0, Math.sin(way)], gap = 0.075 * k, out = 0.185 * k, tick = 0.016 * k;
  for (let e = Math.max(-90, first); e <= last; e += step) {
    if (!e) continue;
    const f = toward(way, e * RAD), rise = [-Math.sin(way) * Math.sin(e * RAD), Math.cos(e * RAD), Math.cos(way) * Math.sin(e * RAD)], p = (x, y = 0) => unit(plus(plus(f, r, x), rise, y));
    for (const s of [-1, 1]) {
      if (e > 0) line(p(s * gap), p(s * out)); else for (let i = 0; i < 3; i++) line(p(s * (gap + (out - gap) * (i + 0.02) / 3)), p(s * (gap + (out - gap) * (i + 0.66) / 3)));
      line(p(s * out), p(s * out, -Math.sign(e) * tick));
      if (step > 2 || !(e % (2 * step))) words.push([p(s * out), s > 0 ? 0.35 : -0.35, -0.5, String(Math.abs(e)), 0.86, s]);
    }
  }
  if (slope && sees > 6) { const f = toward(way, -3 * RAD), p = (x) => unit(plus(f, r, x)); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) line(p(s * (0.045 + i * 0.03) * k), p(s * (0.062 + i * 0.03) * k), 1, 0.9); words.push([p(-0.22 * k), -0.35, -0.5, '3', 0.86, -1]); }

  // the horizon, with the headings of a compass on it
  const half = Math.min(75, wide * 0.5 + 4), fine = [1, 5, 10, 30].find((s) => wide / s <= 12) ?? 30, small = fine === 1 ? 0.5 : fine === 30 ? 10 : fine / 2, from = Math.ceil((look.way / RAD - turn - half) / small) * small, open = 1.6 * gap / RAD;
  for (let a = -half; a < half; a += 3) { const x = look.way + a * RAD, y = x + 3 * RAD, off = Math.abs((((x + 1.5 * RAD - way) / RAD + 540) % 360) - 180); if (off > open * 0.62) line(toward(x, 0), toward(y, 0), 1.1); }
  for (let m = from; m < look.way / RAD - turn + half; m += small) {
    const x = (m + turn) * RAD, main = Math.abs(m / fine - Math.round(m / fine)) < 1e-6, n = ((Math.round(m * 10) / 10) % 360 + 360) % 360, off = Math.abs((((x - way) / RAD + 540) % 360) - 180);
    line(toward(x, 0), toward(x, (main ? 0.016 : 0.009) * k), 1, main ? 1 : 0.8);
    if (main && off > open * 0.4) words.push([toward(x, 0), 0, 0.72, { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[n] ?? (fine >= 10 ? String(n / 10).padStart(2, '0') : String(n).padStart(3, '0')), 0.86, 0]);
  }

  // on the glass itself, fixed to the picture: how far it banks
  const R = 0.31, arc = (a, d = 0) => at((R + d) * Math.sin(a * RAD), (R + d) * Math.cos(a * RAD)), lean = clamp(bank / RAD, -66, 66);
  for (const a of [0, 10, 20, 30, 45, 60]) for (const s of a ? [-1, 1] : [1]) line(arc(s * a), arc(s * a, a % 30 ? 0.012 : 0.022), a ? 1 : 1.3);
  path([arc(lean, -0.004), at((R - 0.026) * Math.sin(lean * RAD) - 0.011 * Math.cos(lean * RAD), (R - 0.026) * Math.cos(lean * RAD) + 0.011 * Math.sin(lean * RAD)), at((R - 0.026) * Math.sin(lean * RAD) + 0.011 * Math.cos(lean * RAD), (R - 0.026) * Math.cos(lean * RAD) - 0.011 * Math.sin(lean * RAD)), arc(lean, -0.004)], 1.2);

  // things that point somewhere: they stay on the glass when that is outside of the picture, and are drawn faintly then
  const hold = (d) => { const z = dot(d, mid), x = dot(d, side), y = dot(d, up), l = Math.hypot(x, y), most = 0.36 * k; if (z > 0.05 && l / z <= most) return [x / z, y / z, 1]; const n = l || 1; return [x / n * most, y / n * most, 0.55]; };
  const flat = (x, y) => unit(plus(plus(mid, side, x), up, y));
  { const [x, y, s] = hold(toward(way, nose)), c = Math.cos(bank), q = Math.sin(bank), w = (a, b) => flat(x + (a * c + b * q) * k, y + (-a * q + b * c) * k); path([w(-0.056, 0), w(-0.024, 0), w(-0.012, -0.017), w(0, 0), w(0.012, -0.017), w(0.024, 0), w(0.056, 0)], 1.35, s); } // the nose
  const fast = Math.hypot(...vel), seen = soft(0.9, 2.6, fast);
  if (seen > 0.02) {
    const d = unit(vel), [x, y, s] = hold(d), ring = 0.0125 * k, a = seen * s, o = Array.from({ length: 13 }, (_, i) => flat(x + ring * Math.sin(i * Math.PI / 6), y + ring * Math.cos(i * Math.PI / 6)));
    path(o, 1.35, a);
    for (const e of [-1, 1]) line(flat(x + e * ring, y), flat(x + e * 2.7 * ring, y), 1.35, a);
    line(flat(x, y + ring), flat(x, y + 2 * ring), 1.35, a);
    const by = clamp(Math.atan(gain / G), -12 * RAD, 12 * RAD) * 0.9, c = [x - 3.4 * ring, y + by]; // as steep as it could climb without getting slower
    path([flat(c[0] - 0.9 * ring, c[1] + 0.7 * ring), flat(...c), flat(c[0] - 0.9 * ring, c[1] - 0.7 * ring)], 1.2, a * soft(3, 9, fast));
  }
  return { lines, words };
}

const _c = new Color(), _p = new Vector3(), _d = new Vector3();

export class Glass {
  mode = GLASS.includes(localStorage.getItem(STORE)) ? localStorage.getItem(STORE) : 'off';
  shown = false;
  #a = new Float32Array(3 * MOST);
  #b = new Float32Array(3 * MOST);
  #c = new Float32Array(4 * MOST);
  #w = new Float32Array(MOST);
  #gain = 0;
  #speed = null;

  constructor() {
    const letters = this.letters = new Letters(), g = this.geometry = new InstancedBufferGeometry(), at = (name, a, n) => { const q = new InstancedBufferAttribute(a, n); q.setUsage(DynamicDrawUsage); g.setAttribute(name, q); };
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, 0, 0.5, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    at('one', this.#a, 3); at('two', this.#b, 3); at('ink', this.#c, 4); at('thick', this.#w, 1);
    this.mesh = new Mesh(g, new ShaderMaterial({
      uniforms: { half0: letters.u.half }, transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec3 one, two; attribute vec4 ink; attribute float thick; uniform vec2 half0; varying vec4 tint; varying vec2 off;
        void main() {
          mat3 turned = mat3(viewMatrix); vec4 p = projectionMatrix * vec4(turned * one, 0.), q = projectionMatrix * vec4(turned * two, 0.); // only where it is, not how far: there is no end to it
          gl_Position = vec4(2., 2., 2., 1.); if (p.w <= .02 || q.w <= .02) return;
          vec2 a = p.xy / p.w * half0, b = q.xy / q.w * half0, d = b - a, along = length(d) > 1e-4 ? normalize(d) : vec2(1., 0.);
          off = vec2(position.y * (thick + 2.), thick * .5);
          gl_Position = vec4((mix(a - along * thick * .3, b + along * thick * .3, position.x) + vec2(-along.y, along.x) * off.x) / half0, 0., 1.);
          tint = vec4(ink.rgb, 1.) * ink.a;
        }`,
      fragmentShader: 'varying vec4 tint; varying vec2 off; void main() { gl_FragColor = tint * clamp(off.y + .5 - abs(off.x), 0., 1.); }',
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
    letters.scene.add(this.mesh);
  }

  get on() { return this.mode !== 'off'; }
  /** The next one, or a certain one. */
  turn(to = GLASS[(GLASS.indexOf(this.mode) + 1) % GLASS.length]) { this.mode = to; localStorage.setItem(STORE, to); return NAMES[to]; }

  /** Once per picture. what: see figures(), and { show, camera, size, high: see Letters.begin, color, dark }. */
  tick(dt, { show, camera, size, high, color, dark = '#04120a', ...what }) {
    this.shown = show && this.on;
    const v = Math.hypot(...what.vel);
    if (dt > 0) { this.#gain += ((this.#speed === null ? 0 : (v - this.#speed) / dt) - this.#gain) * (1 - Math.exp(-dt / 0.35)); this.#speed = v; }
    if (!this.shown) return;
    const { letters } = this, { lines, words } = figures({ ...what, gain: this.#gain, only: this.mode === 'plus' }), n = Math.min(MOST / 2, lines.length), px = typeof high === 'object' ? 2.2 : Math.max(1.3, 2 * size.y / 1600), [r, g, b] = _c.set(color).convertLinearToSRGB().toArray(), [r2, g2, b2] = _c.set(dark).convertLinearToSRGB().toArray();
    for (let i = 0; i < n; i++) { // a dark one under every line, or nobody sees it in front of a cloud
      const [p, q, thick, faint] = lines[i];
      for (const j of [i, n + i]) { this.#a.set(p, 3 * j); this.#b.set(q, 3 * j); }
      this.#c.set([r2, g2, b2, 0.42 * faint], 4 * i);
      this.#w[i] = thick * px + 2 * Math.max(1, px * 0.7);
      this.#c.set([r, g, b, 0.95 * faint], 4 * (n + i));
      this.#w[n + i] = thick * px;
    }
    this.geometry.instanceCount = 2 * n;
    for (const k of ['one', 'two', 'ink', 'thick']) { const a = this.geometry.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, 2 * n * a.itemSize); a.needsUpdate = true; }
    letters.begin(high, size, camera);
    const eye = _p.setFromMatrixPosition(camera.matrixWorld), write = (d, x, y, text, big, s) => { // s: -1 it ends there, 0 in the middle, 1 it begins there
      const wide = text.length * letters.wide * big, x0 = s < 0 ? x - wide : s ? x : x - wide / 2, at = _d.set(...d).multiplyScalar(4000).add(eye);
      for (const [a, c, col] of [[0.07, -0.07, dark], [-0.05, 0.05, dark], [0, 0, color]]) letters.text(at, x0 + a, y + c, text, col, col === dark ? 0.6 : 1, big);
    };
    for (const [d, x, y, text, big, s] of words) write(d, x, y, text, big, s);
    letters.end();
  }

  draw(renderer, camera, to, w, h) { if (this.shown) this.letters.draw(renderer, camera, to, w, h); }
}
