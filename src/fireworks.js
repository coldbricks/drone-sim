// New Year's Eve: a swarm of 720 drones counts down in the sky and writes into it, and behind it the fireworks go up.
// Where a star of a shell flies is known the moment the shell goes off: thrown out, braked by the air, pulled down until it only sinks. So nobody works that out step by step: the card looks up where
// each one is right now, for thirty thousand of them at once. Everything is counted from the foot of the show: x to the right, y up, z toward whoever watches, in meters. Second 0 is midnight.
import { BufferAttribute, CustomBlending, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3, Vector4, ZeroFactor } from 'three';

const G = 9.81, SPIRAL = Math.PI * (3 - Math.sqrt(5));
/** How far from the middle a star is after t seconds that left it with v m/s. c: what the air takes, the harder the faster it is. */
export const out = (v, c, t) => Math.log(1 + c * v * t) / c;
/** How far it has sunk by then. still: how fast it sinks in the end. */
export const sunk = (still, t) => still * still / G * Math.log(Math.cosh(Math.min(80, G * t / still)));

// ------------------------------------------------ shells

const HUES = { red: [1, 0.07, 0.04], green: [0.1, 1, 0.2], blue: [0.13, 0.26, 1], gold: [1, 0.46, 0.11], white: [1, 0.9, 0.8], violet: [0.55, 0.16, 1], orange: [1, 0.3, 0.04], aqua: [0.08, 0.8, 1], pink: [1, 0.18, 0.45], lemon: [1, 0.8, 0.16] };
/** What a shell six inches wide does. n: stars, v: m/s, c: see out(), long: seconds they burn, tail: seconds of trail behind them, sinks: see sunk(), wide: meters, as: 0 burns evenly, 1 blinks, 2 ends in crackles, 3 throws sparks, hard: how bright. */
export const KINDS = {
  peony: { n: 180, v: 105, c: 0.03, long: 2, tail: 0.1, sinks: 13, wide: 1, as: 0, hard: 9 },
  mum: { n: 170, v: 105, c: 0.029, long: 2.5, tail: 0.5, sinks: 12, wide: 0.8, as: 0, hard: 7 },
  crown: { n: 230, v: 95, c: 0.031, long: 4.4, tail: 0.95, sinks: 8.5, wide: 0.6, as: 3, hard: 5, only: 'gold' },
  willow: { n: 150, v: 72, c: 0.03, long: 6, tail: 1.5, sinks: 8, wide: 0.6, as: 3, hard: 4, only: 'gold' },
  palm: { n: 15, v: 85, c: 0.026, long: 2.5, tail: 1.1, sinks: 14, wide: 1.8, as: 0, hard: 8 },
  ring: { n: 64, v: 92, c: 0.03, long: 2.2, tail: 0.08, sinks: 13, wide: 1.1, as: 0, hard: 10 },
  heart: { n: 90, v: 92, c: 0.03, long: 2.4, tail: 0.06, sinks: 13, wide: 1.1, as: 0, hard: 10 },
  cross: { n: 26, v: 72, c: 0.022, long: 0.95, tail: 0.4, sinks: 14, wide: 1, as: 0, hard: 8, splits: 4 },
  strobe: { n: 130, v: 82, c: 0.035, long: 4.2, tail: 0, sinks: 7, wide: 1.1, as: 1, hard: 16, only: 'white' },
  egg: { n: 190, v: 82, c: 0.034, long: 2.5, tail: 0.25, sinks: 9, wide: 0.7, as: 2, hard: 7, only: 'gold' },
  salute: { n: 46, v: 130, c: 0.06, long: 0.4, tail: 0.12, sinks: 14, wide: 1, as: 0, hard: 14, only: 'white' },
  mine: { n: 26, v: 66, c: 0.02, long: 1.9, tail: 0.5, sinks: 13, wide: 1, as: 0, hard: 8, cone: 0.24 },
};
export const EACH = 20; // numbers per star: from x y z and when, the way x y z and what the air takes, color and how long, second color and from when on, tail, as, wide, sinks
const size = (inch) => (inch / 6) ** 0.8;
/** How far out its stars get, in meters. */
export const reach = (kind, inch) => { const k = KINDS[kind], s = size(inch); return out(k.v * s ** 0.5, k.c / s, k.long * s ** 0.4); };

/** Directions of n stars: evenly all around, in a circle, as a heart, or up in a cone. */
function ways(kind, n, luck) {
  const { cone } = KINDS[kind];
  return Array.from({ length: n }, (_, i) => {
    const a = 2 * Math.PI * i / n;
    if (kind === 'ring') return [Math.cos(a), Math.sin(a) * 0.94, Math.sin(a) * 0.34];
    if (kind === 'heart') return [16 * Math.sin(a) ** 3 / 17, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a) + 2.5) / 17, 0];
    if (cone) { const r = cone * Math.sqrt(luck()), b = 6.283 * luck(); return [r * Math.cos(b), Math.sqrt(1 - r * r), r * Math.sin(b)]; }
    const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), b = i * SPIRAL;
    return [r * Math.cos(b), y, r * Math.sin(b)];
  });
}

/** All stars of one shell, EACH numbers after the other. at: where it goes off, when: the second. hues: one color, or two: the second one is a small ball inside, or what the stars turn into. */
export function shell({ kind, inch, at, when, hues, luck = Math.random }) {
  const k = KINDS[kind], s = size(inch), flat = kind === 'ring' || kind === 'heart', n = Math.round(k.n * (inch / 6) ** (flat || k.cone ? 0.6 : 1.1)), [a, b = a] = k.only ? [HUES[k.only]] : hues.map((h) => HUES[h]), list = [];
  const star = (from, t0, way, v, c, long, ink, turn, from2, tail = k.tail, as = k.as) => list.push(...from, t0, way[0] * v, way[1] * v, way[2] * v, c, ink[0] * k.hard, ink[1] * k.hard, ink[2] * k.hard, long, turn[0] * k.hard, turn[1] * k.hard, turn[2] * k.hard, from2, tail, as, k.wide * s ** 0.5, k.sinks);
  const core = b !== a && (kind === 'peony' || kind === 'mum') && inch >= 6, turns = b !== a && !core ? 0.45 + 0.15 * luck() : 2;
  for (const d of ways(kind, n, luck)) {
    const v = k.v * s ** 0.5 * (flat ? 1 : k.cone ? 0.6 + 0.5 * luck() : 0.95 + 0.1 * luck()), c = k.c / s, long = k.long * s ** 0.4 * (0.9 + 0.2 * luck()), w = flat ? d : d.map((x) => x + 0.05 * (luck() - 0.5));
    star(at, when, w, v, c, long, a, b, turns);
    if (!k.splits) continue;
    const far = out(v, c, long), low = sunk(k.sinks, long), p = [at[0] + w[0] * far, at[1] + w[1] * far - low, at[2] + w[2] * far], tilt = 6.283 * luck(); // each of them bursts once more, crosswise
    for (let i = 0; i < k.splits; i++) { const e = tilt + i * Math.PI / 2; star(p, when + long, [Math.cos(e), Math.sin(e), 0.3 * (luck() - 0.5)], 40, 0.05, 1.1, b, b, 2, 0.35); }
  }
  if (core) for (const d of ways('peony', Math.round(0.4 * n), luck)) star(at, when, d, 0.42 * k.v * s ** 0.5, k.c / s, 0.8 * k.long * s ** 0.4, b, b, 2);
  return list;
}

/** What one sees of a shell on its way up. from: the mortar, at: where it will go off at the second when, lift: how long it takes. */
export const comet = ({ from, at, when, lift }) => [...from, when - lift, at[0] - from[0], at[1] - from[1], at[2] - from[2], 0, 2.6, 1.2, 0.35, lift, 2.6, 1.2, 0.35, 2, 0.55, 3, 0.6, -lift];
/** How long it takes to get so high. */
export const lifts = (high) => Math.max(1.2, 0.32 * Math.sqrt(Math.max(1, high)));

/** The order of the show, second by second: { at, kind, inch, x, high, hues }. high is counted from the height of whoever watches. The same seed gives the same show. */
export function programme(seed = 2027) {
  let s = seed % 2147483646 + 1;
  const luck = () => { s = s * 16807 % 2147483647; return s / 2147483647; }, list = [], pick = (l) => l[Math.floor(luck() * l.length)], duo = () => pick([['red', 'white'], ['blue', 'gold'], ['violet', 'lemon'], ['green', 'violet'], ['aqua', 'pink'], ['orange', 'blue'], ['pink', 'white'], ['red', 'aqua']]);
  const add = (at, kind, inch, x, high, hues = ['gold']) => list.push({ at, kind, inch, x, high, hues });
  // the first second of the year
  for (let i = -3; i <= 3; i++) add(0.06 * Math.abs(i), 'mine', 6, 52 * i, 0, i % 2 ? ['red', 'gold'] : ['white', 'gold']);
  for (const [i, x] of [0, -150, 150, -270, 270].entries()) add(0.12 + 0.22 * Math.ceil(i / 2), 'crown', i ? 8 : 10, x, i ? 150 - 12 * i : 190);
  for (let i = 0; i < 3; i++) add(1.5 + 0.34 * i, 'salute', 5, 110 * (i - 1), 120);
  // in pairs, in all colors
  for (let i = 0, t = 4; t < 20.5; i++, t += 1.5) {
    const hues = duo(), x = 80 + 48 * (i % 4), high = 75 + 26 * (i % 3), kind = i % 2 ? 'mum' : 'peony', inch = 5 + i % 3;
    add(t, kind, inch, -x, high, hues); add(t + 0.06, kind, inch, x, high, hues);
    if (i % 3 === 2) add(t + 0.8, pick(['cross', 'palm']), 7, 0, 150, duo());
  }
  // rings and hearts, while the swarm shows one
  for (const [i, x] of [-190, 190, -120, 120, 0].entries()) add(22 + 1.7 * i, i === 4 ? 'heart' : i % 2 ? 'ring' : 'heart', i === 4 ? 9 : 6, x, i === 4 ? 165 : 95 + 14 * (i % 3), [pick(['pink', 'red']), 'white']);
  add(23, 'strobe', 6, -240, 140); add(26, 'strobe', 6, 240, 140); add(28.5, 'ring', 8, 0, 160, ['aqua', 'violet']);
  // slow gold
  for (let i = 0, t = 32.5; t < 43; i++, t += 2.1) { add(t, 'willow', 8 + 2 * (i % 2), [-160, 150, -40, 210, 0][i % 5], 150 + 22 * (i % 2)); if (i % 2) add(t + 1, 'egg', 5, [120, -120][(i >> 1) % 2], 70); }
  // from left to right and back
  for (let run = 0, t = 45; run < 4; run++, t += 3.1) for (let i = 0; i < 7; i++) { const x = (run % 2 ? -1 : 1) * 70 * (i - 3); add(t + 0.17 * i, run % 2 ? 'palm' : 'cross', 5, x, 80 + 30 * run + 9 * i, [['red', 'lemon'], ['green', 'white'], ['violet', 'aqua'], ['orange', 'pink']][run]); if (run > 1 && i % 2) add(t + 0.17 * i, 'mine', 6, x, 0, ['gold', 'red']); }
  // everything
  for (let t = 58.5; t < 74; t += 0.74 - 0.55 * (t - 58.5) / 15.5) { const kind = pick(['peony', 'mum', 'crown', 'peony', 'mum', 'strobe', 'egg', 'cross', t > 66 ? 'salute' : 'ring']); add(t, kind, kind === 'salute' ? 5 : 5 + Math.floor(4 * luck()), 540 * (luck() - 0.5), 70 + 130 * luck(), duo()); }
  for (let i = -3; i <= 3; i++) add(74.6 + 0.07 * Math.abs(i), 'mine', 8, 60 * i, 0, ['white', 'gold']);
  for (const x of [-210, 210, 0]) add(x ? 75 : 75.4, 'willow', x ? 10 : 12, x, x ? 170 : 215);
  for (let i = 0; i < 6; i++) add(76 + 0.34 * i, 'salute', 6, 90 * (i % 2 ? i : -i) / 2, 110 + 12 * i);
  return list.sort((a, b) => a.at - b.at);
}
export const END = 86; // then the last star is out

// ------------------------------------------------ the swarm

export const COUNT = 720, WIDE = 36, HIGH = 20; // so many drones, and the screen they count down on: so many next to each other and on top of each other
const APART = 3.1;

/** As many spots as there are drones, evenly over everything that is lit. lit(x, y): is it, in a picture of w times h dots. Gives [x, y] from its middle, y up, in dots. */
export function spread(lit, w, h, n) {
  const at = (step) => { const list = []; for (let j = 0, y = step / 2; y < h; j++, y += step * 0.866) for (let x = (j % 2 ? 1 : 0.5) * step; x < w; x += step) if (lit(x, y)) list.push([x - w / 2, h / 2 - y]); return list; };
  let low = Math.sqrt(w * h / n) / 12, high = Math.sqrt(w * h / n) * 1.5;
  for (let k = 0; k < 18; k++) { const mid = (low + high) / 2; if (at(mid).length > n) low = mid; else high = mid; }
  return at(high).slice(0, n);
}

/** Who flies where: whoever is on the left stays on the left, so nobody crosses the whole sky. from, to: [x, y, z] each. Gives for each of from which one of to is its. */
export function pairs(from, to) {
  const order = (list) => list.map((p, i) => i).sort((a, b) => Math.round(list[a][0] / 9) - Math.round(list[b][0] / 9) || list[a][1] - list[b][1]), f = order(from), t = order(to), all = new Array(from.length);
  for (const [k, i] of f.entries()) all[i] = t[Math.min(t.length - 1, Math.floor(k * t.length / f.length))];
  return all;
}

/** Which year it is that one celebrates: the next one, or in January the new one. */
export const newYear = (now = new Date()) => now.getFullYear() + (now.getMonth() ? 1 : 0);
/** Is it the time of the year for it? */
export const season = (now = new Date()) => (now.getMonth() === 11 && now.getDate() > 29) || (now.getMonth() === 0 && now.getDate() < 3);

/** What the swarm writes, and when: from: when they set out, long: how long they take, look: its colors. */
const figures = (now) => {
  const year = season(now), big = year ? [String(newYear(now))] : ['DRONE', 'SIM'], all = year ? ['HAPPY', 'NEW YEAR'] : ['COLD', 'BRICKS'];
  return [{ from: 0.2, long: 3.6, text: big, look: 'gold' }, { from: 20.5, long: 4, heart: true, look: 'red' }, { from: 31, long: 4, text: all, look: 'aqua' }, { from: 44.5, long: 4, drone: true, look: 'white' }, { from: 56.5, long: 4, text: big, look: 'rainbow' }];
};
const LOOKS = {
  gold: (x, y) => [1, 0.52 + 0.3 * y, 0.14 + 0.35 * y], red: (x, y) => [1, 0.05 + 0.1 * y, 0.12 + 0.2 * y], aqua: (x) => [0.1 + 0.5 * x, 0.75 - 0.35 * x, 1], white: () => [0.85, 0.92, 1],
  rainbow: (x, y, t) => [0, 1, 2].map((k) => 0.08 + 0.92 * Math.max(0, Math.min(1, Math.abs((((x * 0.9 - t * 0.12 + 1000) % 1) * 6 + 4 - 2 * k + 12) % 6 - 3) - 1))),
};

// ------------------------------------------------ what one sees

const ROOM = 36000, PUFFS = 700, STEPS = 9, FLASHES = 4;
const ADD = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor };
const _v = new Vector3(), _w = new Vector3();

export class Fireworks {
  group = new Group();
  on = false;
  t = -99; // the second it is, 0 is midnight
  sights = 0; // how many stars were sent up

  /** light: like everything else has it. told: { burst(at, inch), count(n), zero(), over() }: what happens, at in the scene. */
  constructor({ light, told = {} }) {
    Object.assign(this, { light, told });
    this.group.visible = false;
    const { heatOn, airMurk } = light.uniforms, u = this.u = { now1: { value: 0 }, pixel: { value: 0.001 }, wind1: { value: new Vector3() }, spots: { value: Array.from({ length: FLASHES }, () => new Vector4()) }, inks: { value: Array.from({ length: FLASHES }, () => new Vector3()) }, night: { value: 1 }, heatOn, airMurk };
    this.stars = this.#mesh(this.#ribbon(), ROOM, { from: 4, way: 4, ink: 4, turn: 4, how: 4 }, new ShaderMaterial({ uniforms: u, ...ADD,
      vertexShader: `attribute vec4 from, way, ink, turn, how; uniform float now1, pixel, airMurk; uniform vec3 wind1; varying vec2 vAt; varying vec3 vInk;
        float hash1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
        vec3 path(float t) {
          if (how.w < 0.) { float s = clamp(-t / how.w, 0., 1.); return from.xyz + way.xyz * s * (2. - s); } // on its way up
          float v = max(length(way.xyz), .01); return from.xyz + way.xyz / v * log(1. + way.w * v * t) / way.w + wind1 * t * .7 - vec3(0., how.w * how.w / 9.81 * log(cosh(min(80., 9.81 * t / how.w))), 0.);
        }
        void main() {
          float t = now1 - from.w, age = t / ink.w, id = from.w * 7.13 + way.x * 3.7 + way.y * 1.9;
          if (t < 0. || age > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
          float back = max(0., t - position.x * how.x), u = position.x;
          vec4 p = modelViewMatrix * vec4(path(back), 1.), q = modelViewMatrix * vec4(path(back + .02), 1.); float far = length(p.xyz), wide = max(how.z, 1.15 * pixel * far);
          vec2 to = q.xy - p.xy; float l = length(to); vec2 along = l > 1e-5 ? to / l : vec2(0., 1.), side = vec2(-along.y, along.x);
          float cap = position.z; p.xy += (side * position.y + along * cap) * wide; vAt = vec2(position.y, cap);
          float hard = (1. - smoothstep(.68, 1., age)) * (1. + 1.8 * exp(-t * 14.)) * pow(1. - u, 1.7);
          if (how.y > .5 && how.y < 1.5) hard *= step(.62, hash1(floor(now1 * 11. + hash1(id) * 40.) + id)) * smoothstep(.1, .2, age); // it blinks
          else if (how.y > 1.5 && how.y < 2.5) hard *= age < .6 ? .55 : 3.4 * step(.8, hash1(floor(now1 * 24.) + id)); // it crackles
          else if (how.y > 2.5) hard *= .55 + .9 * hash1(floor(back * 30.) + id); // sparks behind it
          vInk = mix(ink.rgb, turn.rgb, smoothstep(turn.w - .05, turn.w + .05, age)) * hard * min(1., how.z / wide * 1.4) * exp(-.3 * airMurk * far);
          if (how.x > .8) vInk = mix(vInk, vInk * vec3(1., .72, .45), u); // charcoal gets redder where it cools down
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: 'uniform float heatOn; varying vec2 vAt; varying vec3 vInk; void main() { float r = dot(vAt, vAt); if (r > 1. || heatOn > .5) discard; gl_FragColor = vec4(vInk * (exp(-r * 5.) + .8 * exp(-r * 26.)), 0.); }' }), 5);
    // Smoke: at night one only sees it while something burns in front of it or in it.
    this.smoke = this.#mesh(this.#square(), PUFFS, { from: 4, way: 4 }, new ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
      vertexShader: `attribute vec4 from, way; uniform float now1, night; uniform vec3 wind1; uniform vec4 spots[${FLASHES}]; uniform vec3 inks[${FLASHES}]; varying vec2 vAt; varying vec3 vLit; varying float vThick; flat varying float vSeed;
        void main() { float t = now1 - from.w, lasts = 15.; if (t < 0. || t > lasts) { gl_Position = vec4(2., 2., 2., 1.); return; }
          float open1 = 1. - exp(-1.7 * t), big = way.w * (.25 + .75 * open1 + .035 * t); vec3 p = from.xyz + way.xyz * open1 + wind1 * t + vec3(0., .35 * t, 0.), lit = vec3(0.);
          for (int k = 0; k < ${FLASHES}; k++) { vec3 d = spots[k].xyz - p; float r = spots[k].w; lit += inks[k] * r * r / (dot(d, d) + r * r); }
          vLit = lit * .05 + mix(vec3(.42, .43, .45), vec3(.0045, .005, .0065), night); vThick = .34 * smoothstep(0., .5, t) * (1. - smoothstep(.25, 1., t / lasts)); vAt = position.xy; vSeed = from.x + from.w;
          vec4 mv = modelViewMatrix * vec4(p, 1.); mv.xy += position.xy * big; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float heatOn; varying vec2 vAt; varying vec3 vLit; varying float vThick; flat varying float vSeed;
        float h2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); } float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + 1.), f.x), f.y); }
        void main() { float r = length(vAt), n = .6 * n2(vAt * 2.3 + vSeed) + .4 * n2(vAt * 5.1 - vSeed), a = vThick * smoothstep(1., .15, r + .55 * (n - .5)); if (a < .003 || r > 1. || heatOn > .5) discard; gl_FragColor = vec4(vLit * a, a); }` }), 4);
    this.lamps = this.#mesh(this.#square(), COUNT, { at: 4, ink: 4 }, new ShaderMaterial({ uniforms: u, ...ADD,
      vertexShader: 'attribute vec4 at, ink; uniform float pixel, airMurk; varying vec2 vAt; flat varying vec3 vInk; void main() { vec4 mv = modelViewMatrix * vec4(at.xyz, 1.); float far = length(mv.xyz), wide = max(at.w, 2.1 * far * pixel); vInk = ink.rgb * ink.a * exp(-.3 * airMurk * far); vAt = position.xy; mv.xy += position.xy * wide; gl_Position = ink.a < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * mv; }',
      fragmentShader: 'uniform float heatOn; varying vec2 vAt; flat varying vec3 vInk; void main() { float r = dot(vAt, vAt); if (r > 1. || heatOn > .5) discard; gl_FragColor = vec4(vInk * (1.6 * exp(-r * 9.) + .22 * (1. - r)), 0.); }' }), 6);
    this.stars.g.instanceCount = this.smoke.g.instanceCount = 0;
  }

  #ribbon() {
    const g = new InstancedBufferGeometry(), p = [], ix = [];
    for (let i = 0; i <= STEPS; i++) { const u = Math.max(0, i - 1) / (STEPS - 1); p.push(u, -1, i ? 0 : 1, u, 1, i ? 0 : 1); if (i) ix.push(2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i); } // the first one is the round end in front
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setIndex(ix);
    return g;
  }
  #square() { const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; }
  #mesh(g, room, sizes, m, order) {
    const l = { g, room, next: 0, a: Object.entries(sizes).map(([name, n]) => { const a = new InstancedBufferAttribute(new Float32Array(n * room), n); a.setUsage(DynamicDrawUsage); g.setAttribute(name, a); return a; }) }, mesh = new Mesh(g, m);
    Object.assign(mesh, { frustumCulled: false, renderOrder: order });
    m.side = 2;
    this.group.add(mesh);
    return l;
  }
  /** More of them: numbers one after the other. The oldest ones make room. */
  #send(l, numbers) {
    const each = l.a.reduce((s, a) => s + a.itemSize, 0), n = numbers.length / each;
    if (l.next + n > l.room) l.next = 0;
    let o = 0;
    for (const a of l.a) { for (let i = 0; i < n; i++) for (let k = 0; k < a.itemSize; k++) a.array[(l.next + i) * a.itemSize + k] = numbers[i * each + o + k]; o += a.itemSize; a.addUpdateRange(l.next * a.itemSize, n * a.itemSize); a.needsUpdate = true; }
    l.next += n;
    l.g.instanceCount = Math.max(l.g.instanceCount, l.next);
  }

  // ------------------------------------------------ the show

  /** Off it goes. foot: { lat, lon, h }: the middle of the swarm's stage. yaw: which way one looks at it. deep: how far behind the swarm the shells go off. ground(x, z): how high the ground is there, counted from the foot. wind: [x, z] in the scene. zero: seconds until midnight. */
  start({ foot, yaw, deep = 330, ground = () => -100, wind = [0, 0], zero = 24, seed = 2027, now = new Date() }) {
    this.stop(true);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    Object.assign(this, { on: true, foot, yaw, deep, ground, t: -zero, cues: programme(seed).map((q) => ({ ...q })), next: 0, due: [], flashes: [], last: -9, counted: null, begun: -zero, figures: figures(now) });
    this.u.wind1.value.set(wind[0] * c + wind[1] * s, 0, wind[1] * c - wind[0] * s);
    this.group.rotation.set(0, -yaw, 0);
    this.#muster();
    this.group.visible = true;
  }
  /** Nothing goes up anymore. at once: what burns is gone, too. */
  stop(atOnce = false) {
    if (!atOnce) { this.next = this.cues?.length ?? 0; if (this.t < END - 8) this.leaves = this.t; return; }
    this.on = this.group.visible = false;
    this.leaves = null;
    for (const l of [this.stars, this.smoke]) { l.g.instanceCount = l.next = 0; for (const a of l.a) a.clearUpdateRanges(); }
  }

  /** Everybody lines up on the ground. */
  #muster() {
    const { ground } = this, low = this.low = Math.max(-150, ground(0, 0)); // over the clouds nobody waits for them to climb half a mile
    this.spots = Array.from({ length: COUNT }, (_, i) => [(i % WIDE - (WIDE - 1) / 2) * 1.6, low + 0.3, (Math.floor(i / WIDE) - HIGH / 2) * 1.6]);
    this.was = this.spots.map((p) => [...p]);
    this.goal = Array.from({ length: COUNT }, (_, i) => [(i % WIDE - (WIDE - 1) / 2) * APART, ((HIGH - 1) / 2 - Math.floor(i / WIDE)) * APART, 0]); // the screen: from the top left on
    this.lit = new Float32Array(COUNT); this.dark = new Uint8Array(COUNT); this.hit = new Float32Array(COUNT).fill(Infinity); // since when somebody is falling
    Object.assign(this, { sets: this.begun, takes: Math.min(11, Math.max(3, -this.begun - 11)), look: 'gold', shape: -1 });
  }

  /** A picture of a word or a thing as lit dots. */
  #picture({ text, heart, drone }, w, h) {
    const c = document.createElement('canvas'), p = c.getContext('2d', { willReadFrequently: true });
    Object.assign(c, { width: w, height: h });
    p.fillStyle = p.strokeStyle = '#fff'; p.lineCap = p.lineJoin = 'round'; p.textAlign = 'center'; p.textBaseline = 'alphabetic';
    if (text) {
      const line = h / text.length;
      let px = line * 1.36;
      const font = () => { p.font = `900 ${px}px "Arial Black", Arial, sans-serif`; };
      for (font(); px > 6 && text.some((q) => p.measureText(q).width > 0.97 * w); font()) px *= 0.96;
      for (const [i, q] of text.entries()) p.fillText(q, w / 2, line * (i + 0.5) + 0.358 * px);
    } else if (heart) {
      p.beginPath(); for (let i = 0; i <= 90; i++) { const a = i / 45 * Math.PI, x = w / 2 + h / 36 * 16 * Math.sin(a) ** 3, y = 0.46 * h - h / 36 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)); if (i) p.lineTo(x, y); else p.moveTo(x, y); } p.fill();
    } else if (drone) {
      const u = h / 20, x = w / 2, y = h / 2; p.lineWidth = 1.5 * u;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const e = x + 9.4 * u * a, f = y + 5.7 * u * b; p.beginPath(); p.moveTo(x + 2 * u * a, y + 1.4 * u * b); p.lineTo(e, f); p.stroke(); p.beginPath(); p.arc(e, f, 3.4 * u, 0, 7); p.lineWidth = 0.95 * u; p.stroke(); p.lineWidth = 1.5 * u; }
      p.beginPath(); p.ellipse(x, y, 3.6 * u, 2.5 * u, 0, 0, 7); p.fill();
    }
    const d = p.getImageData(0, 0, w, h).data;
    return (a, b) => d[4 * (Math.min(h - 1, Math.floor(b)) * w + Math.min(w - 1, Math.floor(a))) + 3] / 255;
  }

  /** They set out for the next figure. */
  #form(f) {
    const w = 460, h = f.text ? 210 : 250, lit = this.#picture(f, w, h), scale = 124 / w, to = spread((x, y) => lit(x, y) > 0.5, w, h, COUNT).map(([x, y]) => [x * scale, y * scale + 4, 0]), spare = COUNT - to.length;
    for (let i = 0; i < spare; i++) to.push([(i / Math.max(1, spare) - 0.5) * 110, -38, -12]); // whoever is not needed waits below, dark
    const whose = pairs(this.spots, to), none = COUNT - spare;
    this.was = this.spots.map((p) => [...p]);
    this.goal = whose.map((k) => to[k]);
    this.dark = Uint8Array.from(whose, (k) => (k >= none ? 1 : 0));
    Object.assign(this, { sets: f.from, takes: f.long, look: f.look });
  }

  #number(n) { // on the screen, dot by dot
    const c = this.pad ??= document.createElement('canvas'), p = c.getContext('2d', { willReadFrequently: true });
    Object.assign(c, { width: WIDE, height: HIGH });
    p.fillStyle = '#fff'; p.textAlign = 'center'; p.font = `900 ${HIGH * 1.3}px "Arial Black", Arial, sans-serif`;
    if (n > 0) p.fillText(String(n), WIDE / 2, HIGH * 0.965, WIDE); else p.fillRect(0, 0, WIDE, HIGH);
    const d = p.getImageData(0, 0, WIDE, HIGH).data;
    for (let i = 0; i < COUNT; i++) this.lit[i] = (d[4 * i + 3] / 255) ** 1.5;
  }

  /** The swarm at second t. ask: only where everybody is, for whoever flies into it. */
  #swarm(t, dt) {
    const { spots, was, goal, lit, dark, hit } = this, at = this.lamps.a[0], ink = this.lamps.a[1], leaving = this.leaves ?? END - 9, paint = LOOKS[this.look], count = t < 0 && t > -10.02 ? Math.ceil(-t) : t < 0 ? null : 0;
    if (count !== this.counted && t < 0.3) { this.counted = count; if (count !== null) { this.#number(count); this.told.count?.(count); } }
    const f = this.figures[this.shape + 1];
    if (f && t >= f.from && t < leaving) { this.shape++; this.#form(f); }
    if (t > leaving && this.shape < 99) { this.shape = 99; const { low } = this; this.was = spots.map((p) => [...p]); this.goal = spots.map((p, i) => [(i % WIDE - WIDE / 2) * 1.6, low + 0.3, (Math.floor(i / WIDE) - HIGH / 2) * 1.6]); Object.assign(this, { sets: leaving, takes: 9 }); }
    const swing = t > 0 && t < leaving ? 0.16 * Math.sin(0.35 * t) * Math.min(1, t / 5) : 0, cs = Math.cos(swing), sn = Math.sin(swing);
    for (let i = 0; i < COUNT; i++) {
      const luck = i * 0.618034 % 1, s = Math.max(0, Math.min(1, (t - this.sets - 0.25 * this.takes * luck * 0.6) / (this.takes * 0.85))), e = s * s * s * (10 - 15 * s + 6 * s * s), a = was[i], b = goal[i], p = spots[i], bulge = Math.sin(Math.PI * e) * (luck - 0.5) * 34;
      p[0] = a[0] + (b[0] - a[0]) * e; p[1] = a[1] + (b[1] - a[1]) * e; p[2] = a[2] + (b[2] - a[2]) * e + bulge;
      let low = 0, glow = 1;
      if (hit[i] < Infinity) { const down = t - hit[i]; low = sunk(17, down); glow = down < 0.15 ? 3 : 0.25 * Math.max(0, 1 - down / 3); }
      const x = p[0] * cs + p[2] * sn + 0.1 * Math.sin(1.7 * t + 40 * luck), y = p[1] - low + 0.1 * Math.sin(2.1 * t + 70 * luck), z = p[2] * cs - p[0] * sn;
      at.array.set([x, y, z, 0.62], 4 * i);
      const c = t < 0.2 ? [1, 0.93, 0.8] : paint(0.5 + p[0] / 124, Math.max(0, Math.min(1, 0.5 + p[1] / 60)), t), want = t < -10.02 ? 0.35 * Math.min(1, (t - this.begun) / 3) : t < 0.2 ? 0.02 + lit[i] * (count === 0 ? 1.8 : 1) : t > leaving ? Math.max(0, 1 - (t - leaving) / 6) * (dark[i] ? 0 : 0.6) : dark[i] ? 0 : 0.45 + 0.55 * s;
      const k = 4 * i, had = ink.array[k + 3], next = had + (want * 6 * glow - had) * Math.min(1, dt * 16);
      ink.array[k] = c[0]; ink.array[k + 1] = c[1]; ink.array[k + 2] = c[2]; ink.array[k + 3] = next;
    }
    for (const a of [at, ink]) { a.clearUpdateRanges(); a.needsUpdate = true; }
  }

  /** Does something with radius r at pos (in the scene) touch one of the swarm? It falls, and so says this. */
  touches(pos, r) {
    if (!this.on || !(this.t > this.begun + 1)) return false;
    const p = this.group.worldToLocal(_v.copy(pos)), a = this.lamps.a[0].array, near = (r + 0.4) ** 2;
    for (let i = 0; i < COUNT; i++) if (this.hit[i] === Infinity && (a[4 * i] - p.x) ** 2 + (a[4 * i + 1] - p.y) ** 2 + (a[4 * i + 2] - p.z) ** 2 < near) { this.hit[i] = this.t; return true; }
    return false;
  }

  /** One of the shells gets ready: its way up and its stars are sent to the card before anybody sees them. */
  #load(q) {
    const { ground, deep } = this, z = -deep - 40 * Math.sin(q.x * 1.7 + q.at), low = ground(q.x, z), mine = q.kind === 'mine', y = mine ? low + 1 : Math.max(low + 80, q.high), at = [q.x, y, z];
    q.pos = at;
    if (!mine) { const up = Math.min(y - low, 190), lift = lifts(up); q.lift = lift; q.from = [q.x * 0.97, y - up, z]; this.#send(this.stars, comet({ from: q.from, at, when: q.at, lift })); }
    const list = shell({ ...q, at, when: q.at });
    this.sights += list.length / EACH;
    this.#send(this.stars, list);
    const r = reach(q.kind, q.inch), puffs = [];
    if (!mine) for (let i = 0; i < 4; i++) { const a = 6.283 * Math.random(), b = Math.random() - 0.5; puffs.push(at[0], at[1], at[2], q.at + 0.12, 0.4 * r * Math.cos(a), 0.4 * r * b, 0.4 * r * Math.sin(a), 0.5 * r + 5); }
    if (puffs.length) this.#send(this.smoke, puffs);
    this.due.push(q);
  }

  /** Once per picture. at: where the foot of it is in the scene now. ears: who plays the sounds. */
  tick(dt, { at, eye, right, pixel, dark, ears, slow = 1 }) {
    if (!this.on) return;
    const t = this.t += dt, { u, group, told } = this;
    group.position.copy(at); group.updateMatrixWorld(true);
    u.now1.value = t; u.pixel.value = pixel; u.night.value = dark;
    while (this.next < this.cues.length && this.cues[this.next].at - 5.2 < t) this.#load(this.cues[this.next++]);
    const hear = (p, what) => { const q = _w.fromArray(p).applyMatrix4(group.matrixWorld).sub(eye), far = q.length(); what(far, far > 1 ? q.dot(right) / far : 0); };
    this.due = this.due.filter((q) => {
      if (q.lift && !q.left && t > q.at - q.lift) { q.left = true; hear(q.from, (far, side) => ears?.lift(far, q.inch, side)); }
      if (t < q.at) return true;
      const k = KINDS[q.kind], ink = HUES[k.only ?? q.hues[0]], bang = q.kind === 'salute' ? 2.4 : q.kind === 'mine' ? 0.5 : 1;
      if (t < q.at + 0.5) { // whoever comes back from another window does not get all of it at once
        this.flashes.push({ p: new Vector3().fromArray(q.pos), ink, hard: bang * size(q.inch), from: q.at, long: k.long });
        hear(q.pos, (far, side) => ears?.shell(far, q.kind === 'salute' ? 1.5 * q.inch : q.kind === 'mine' ? 0.5 * q.inch : q.inch, side, q.kind === 'egg' || q.kind === 'cross', slow));
        if (q.kind !== 'mine') told.burst?.(_w.fromArray(q.pos).applyMatrix4(group.matrixWorld).clone(), q.inch);
      }
      return false;
    });
    this.#shine(t);
    this.#swarm(t, dt);
    if (t >= 0 && !this.rung) { this.rung = true; told.zero?.(); } else if (t < 0) this.rung = false;
    if (t > Math.min(END, (this.leaves ?? 1e9) + 10)) { this.stop(true); told.over?.(); }
  }

  /** What the strongest ones throw onto the smoke, and the strongest of all onto the city. At most three hard flashes a second: more is not good for everybody. */
  #shine(t) {
    this.flashes = this.flashes.filter((f) => t < f.from + f.long + 1);
    for (const f of this.flashes) { const s = t - f.from; if (f.soft === undefined) { f.soft = f.from - this.last < 0.33; if (!f.soft) this.last = f.from; } f.is = f.hard * ((f.soft ? 0.25 : 1) * Math.exp(-s / 0.12) + 0.42 * Math.exp(-s / (0.45 * f.long))); }
    this.flashes.sort((a, b) => b.is - a.is);
    for (let k = 0; k < FLASHES; k++) { const f = this.flashes[k]; if (f) { this.u.spots.value[k].set(f.p.x, f.p.y, f.p.z, 60); this.u.inks.value[k].fromArray(f.ink).multiplyScalar(9 * f.is); } else this.u.inks.value[k].set(0, 0, 0); }
  }
  /** The light on everything around, unless something closer burns: once per picture, after the smashing has set its own. */
  glare() {
    const { flash, flashLight } = this.light.uniforms, f = this.on && this.flashes[0], mine = this.lent?.equals(flashLight.value), had = mine ? 0 : Math.max(...flashLight.value.toArray()), hard = f ? 24 * f.is : 0;
    if (hard < 0.1 || had > hard) { if (mine) flashLight.value.set(0, 0, 0); this.lent = null; return; }
    const p = _w.copy(f.p).applyMatrix4(this.group.matrixWorld);
    flash.value.set(p.x, p.y, p.z, 130);
    this.lent = flashLight.value.fromArray(f.ink).addScalar(0.12).multiplyScalar(hard).clone();
  }
}
