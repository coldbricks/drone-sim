// Radio masts, cell towers, tall poles and smokestacks, as high as the FAA says they are (towers.py): what they are built of, how wide they are, and which lights they carry. Everything in meters, the foot is at 0, y goes up.
// A slim mast stands on a point and is held by wires in three directions. Whoever cuts one of them, or a leg, brings it down. The others stand on their own feet.
import { yaw } from './glue.js';
import { MADE, SKIN, about, kit, spin } from './kit.js';

const { concrete, plastic, steel: iron, brick } = MADE, TAU = 2 * Math.PI;
const GRAY = 0x8b9093, ORANGE = 0xd2400f, WHITE = 0xc9c7bf, PALE = 0xb9bcbc;
const LONG = 5.3; // no piece is longer than that: the physics takes everything above for one of the few large things, see smash.js
const STEP = { guyed: 6, lattice: 5, pole: 3, stack: 5 }, LEAST = { guyed: 48, lattice: 25, pole: 15, stack: 15 }, MOST = { guyed: 630, lattice: 330, pole: 60, stack: 330 };

/** Which kind it is and how high, as a name: 'mast.guyed.90.b'. high: in meters. banded: painted orange and white. Heights go in small steps, so that many of them are the same. */
export function named(kind, high, banded = false) { return `mast.${kind}.${Math.max(LEAST[kind], Math.min(MOST[kind], STEP[kind] * Math.round(high / STEP[kind])))}.${banded ? 'b' : 'g'}`; }
/** The other way around: { kind, high, banded }, or null. */
export function mast(name) { const m = /^(?:ride:)?mast\.(guyed|lattice|pole|stack)\.(\d+)\.([bg])$/.exec(name); return m && { kind: m[1], high: Number(m[2]), banded: m[3] === 'b' }; }
/** What stands there when the list only says "tower": the highest ones are held by wires, the ones in the middle stand on four legs, and the low ones are a pole. */
export const guess = (type, high) => (type === 'STACK' ? 'stack' : type === 'POLE' ? 'pole' : high >= 84 ? 'guyed' : high >= 44 ? 'lattice' : 'pole');

/** How wide a slim mast is from corner to corner, and how far out the legs of one stand that holds itself. */
export const face = (high) => 0.42 + 0.0062 * high;
export const half = (high, y) => (0.052 * high + 0.35) * (1 - y / high) ** 1.12 + 0.42;
/** The rings of a smokestack from the bottom to the top. tint: what they are painted with, or black with soot. Nothing: bare concrete. */
export function courses(high, banded) {
  const rows = Math.ceil(high / Math.min(5.1, Math.max(2.1, high / 34))), tall = high / rows;
  return Array.from({ length: rows }, (_, j) => {
    const y0 = j * tall, y1 = y0 + tall, f = (y0 + y1) / 2 / high, soot = [0x66, 0x4a, 0x33].map((v) => v * 0x010101)[Math.round((f - 1) * rows + 2.5)];
    return { y0, y1, r0: flue(high, y0), r1: flue(high, y1), tint: banded && f > 0.5 ? (Math.floor((1 - f) * 10) % 2 ? WHITE : ORANGE) : soot };
  });
}
const flue = (high, y) => (1.35 + 0.0225 * high) * (1 - 0.42 * y / high); // half as wide as a smokestack is there
const thick = (high, y) => (0.3 + 0.0105 * high) * (1 - y / high) + 0.24; // half as wide as a pole is there

/** How wide it is at a height, from its middle: for whoever flies into it. */
export function wide({ kind, high }, y) {
  if (y < 0 || y > high + 3) return 0;
  if (kind === 'stack') return y > high + 0.5 ? 0 : flue(high, Math.min(y, high)) + 0.1;
  if (kind === 'guyed') return 0.6 * face(high);
  if (kind === 'lattice') return Math.SQRT2 * half(high, Math.min(y, high));
  return high > 20 && y > high - 7 && y < high + 0.6 ? 2 : thick(high, Math.min(y, high));
}

/** Where its wires go: { y: how high they are fixed, a: in which direction, out: how far from the foot they reach the ground }. Those lower down end closer by. */
export function guys({ kind, high }) {
  if (kind !== 'guyed') return [];
  const levels = Math.max(2, Math.round(0.155 * high ** 0.63)), list = [];
  for (let l = 0; l < levels; l++) for (let i = 0; i < 3; i++) list.push({ y: 0.965 * high * (l + 1) / levels, a: TAU * i / 3, out: high * (levels > 3 && l < levels / 2 ? 0.4 : 0.68), l });
  return list;
}

/** Its lights as the FAA wants them (AC 70/7460-1): the flashing ones and those that burn all the time. code: what the list says. R: red, D: red at night, white by day, H: the same with the strong ones, M, S: white day and night. Gives { y, a, what: 'red', 'steady', 'white', 'strong' }. */
export function lights(code, high) {
  const ft = high / 0.3048, lit = code === 'U' ? (ft >= 200 ? 'R' : null) : { R: 'R', W: 'R', D: 'D', H: 'H', M: 'M', S: 'S', F: null, C: 'M', L: 'R', N: null }[code] ?? null; // nobody knows: then what the rule says
  if (!lit) return [];
  const white = lit === 'M' || lit === 'S', levels = ft > 1050 ? 4 : ft > 700 ? 3 : ft > 350 ? 2 : 1, list = [];
  for (let l = 1; l <= levels; l++) list.push({ y: high * l / levels, a: 0, what: white ? (lit === 'S' ? 'strong' : 'white') : 'red', day: lit === 'D' ? 'white' : lit === 'H' ? 'strong' : null });
  if (!white && ft >= 150) for (let l = 0; l < levels; l++) for (const a of [0.9, 0.9 + Math.PI]) list.push({ y: high * (l + 0.5) / levels, a, what: 'steady', day: null }); // halfway in between
  return list;
}
/** How bright a light is at a moment, 0 to 1. ms: the time, phase: 0 to 1. All lights of one tower go together. Red ones flash thirty times a minute and glow up and down like a bulb, white ones forty times, and short. */
export function shines(what, ms, phase = 0) {
  if (what === 'steady') return 0.35;
  if (what === 'red') { const t = (ms / 2000 + phase) % 1; return t < 0.5 ? Math.min(1, t / 0.12, (0.5 - t) / 0.18 + 0.02) : 0.02; }
  const t = ((ms / 1500 + phase) % 1) * 1500;
  return t < 100 ? 1 : 0;
}

/** Seven bands, orange at the top and at the foot. */
const paint = (high, banded) => (y) => ({ m: iron, skin: SKIN.paint, tint: banded ? (Math.min(6, Math.floor(7 * Math.max(0, y) / high)) % 2 ? WHITE : ORANGE) : GRAY });

/** Three frames for the antennas of telephones, one per direction, with four panels each. */
function panels(k, y, r, more) {
  for (let s = 0; s < 3; s++) {
    const a = TAU * s / 3 + 0.3, x = Math.sin(a), z = Math.cos(a), q = yaw(a), far = r + 1.15, at = (u, h, d) => [x * d + z * u, h, z * d - x * u];
    k.strut(at(0, y, r * 0.5), at(0, y, far), 0.14, more).one(at(0, y, far), [3.1, 0.11, 0.11], { ...more, q, tie: true });
    for (let i = 0; i < 4; i++) k.one(at(-1.3 + 0.866 * i, y, far + 0.15), [0.3, 2.1 - 0.35 * (i % 2), 0.15], { m: plastic, skin: SKIN.paint, tint: PALE, mass: 28, q, tie: true });
  }
}

/** A round dish on a leg. a: which way it looks. */
function dish(k, [x, y, z], a, wide, leg) { const d = 0.15 * wide + leg / 2; k.one([x + d * Math.sin(a), y, z + d * Math.cos(a)], [wide, 0.3 * wide, wide], { m: plastic, skin: SKIN.paint, tint: WHITE, round: true, mass: 40 * wide * wide, tie: true, q: spin(yaw(a), about(1, 0, 0, Math.PI / 2)) }); }

const HUT = (k, x, z) => k.walls([x, z], 3.4, 3, 0, 2.6, 0.2, [0.9, 0.65], { m: brick, skin: SKIN.brick, sides: { front: { holes: [{ at: 1.2, w: 1, y: 0, h: 1.95 }] } } }).fill([x - 1.9, 2.6, z - 1.7], [x + 1.9, 2.8, z + 1.7], [0.95, 0.2, 0.85], { m: concrete, skin: SKIN.gravel, tint: 0x857f73, inner: SKIN.raw, out: 2 });

const BUILD = {
  /** On a point, three legs all the way up. */
  guyed(k, high, banded) {
    const levels = guys({ kind: 'guyed', high }), pull = 30e3 + 7.5 * high * high, w = face(high), r = w / Math.sqrt(3), n = Math.max(8, Math.round(high / Math.max(3, Math.min(LONG, high / 16)))), long = (high - 0.6) / n, tight = Math.min(0.1, 10 / high), ink = paint(high, banded), kg = 24 + 0.36 * high, leg = 0.075 + 0.00055 * high, bays = Math.max(1, Math.round(long / (2 * w)), Math.ceil(long / Math.sqrt(LONG ** 2 - w ** 2)));
    const corner = (i, y) => { const a = TAU * i / 3, q = r * Math.min(1, 0.16 + 0.84 * (y - 0.6) / Math.min(long, 3)); return [q * Math.sin(a), y, q * Math.cos(a)]; }, legs = [];
    // Without wind it carries little more than itself. If a wire is gone, the other two of that height pull it over, and that is three times as much as its legs hold: it folds
    const bends = 0.55 * tight * pull * high / Math.max(...levels.map((q) => q.l + 1)), nail = [0.3 * bends / (0.85 * w) / leg ** 2, 12e6];
    k.one([0, 0.3, 0], [1.7, 0.6, 1.7], { m: concrete, skin: SKIN.raw, nail: [4e4, 40e6] }); // it only stands on that, nothing keeps it upright
    for (let j = 0; j < n; j++) {
      const y0 = 0.6 + j * long, y1 = y0 + long, skin = ink((y0 + y1) / 2), part = kg * long;
      legs.push([0, 1, 2].map((i) => { k.strut(corner(i, y0), corner(i, y1), leg, { ...skin, cut: 99, mass: 0.22 * part, nail }); return k.list.length - 1; }));
      for (let i = 0; i < 3; i++) {
        k.strut(corner(i, y1), corner((i + 1) % 3, y1), 0.62 * leg, { ...skin, cut: 99, mass: 0.04 * part });
        for (let b = 0; b < bays; b++) k.strut(corner((b + j) % 2 ? i : (i + 1) % 3, y0 + long * b / bays), corner((b + j) % 2 ? (i + 1) % 3 : i, y0 + long * (b + 1) / bays), 0.5 * leg, { ...skin, cut: 99, mass: 0.073 * part / bays });
      }
    }
    k.one([0, high + 0.05, 0], [2 * r + 0.1, 0.1, 2 * r + 0.1], { ...ink(high), round: true, mass: 30 * w, tie: true }).one([0, high + 1.5, 0], [0.12, 2.8, 0.12], { ...ink(high), round: true, mass: 40, tie: true, firm: 2 });
    for (const [j, i] of [[Math.floor(0.55 * n), 0], [Math.floor(0.74 * n), 1]]) dish(k, corner(i, 0.6 + (j + 0.4) * long), TAU * i / 3, 1.2, leg);
    for (const { y, a, out } of levels) {
      const j = Math.max(0, Math.min(n - 1, Math.round((y - 0.6) / long) - 1)), i = Math.round(a / (TAU / 3)) % 3, at = corner(i, 0.6 + (j + 1) * long), to = [out * Math.sin(a), 0.1, out * Math.cos(a)];
      k.guys.push({ i: legs[j][i], la: [0, long / 2, 0], to, long: (1 - tight / 130) * Math.hypot(at[0] - to[0], at[1] - to[1], at[2] - to[2]), pull }); // as tight as they really are: a tenth of what they hold
    }
    k.list.forEach((b) => { b.sways = true; });
    HUT(k, -5.5, 2);
  },

  /** On four legs. */
  lattice(k, high, banded) {
    const legs = [[1, 1], [1, -1], [-1, -1], [-1, 1]], n = Math.max(6, Math.min(16, Math.round(high / 4.6))), ys = Array.from({ length: n + 1 }, (_, j) => 0.6 + (high - 0.6) * (1 - (1 - j / n) ** 1.18)), at = ([x, z], y) => [x * half(high, y), y, z * half(high, y)], ink = paint(high, banded), t0 = 0.17 + 0.0024 * high;
    for (const [x, z] of legs) k.one([x * half(high, 0.6), 0.3, z * half(high, 0.6)], [1.4, 0.6, 1.4], { m: concrete, skin: SKIN.raw, firm: 4 });
    for (let j = 0; j < n; j++) {
      const y0 = ys[j], y1 = ys[j + 1], t = t0 * (1 - 0.55 * j / n), skin = { ...ink((y0 + y1) / 2), full: 0.45 };
      for (let i = 0; i < 4; i++) {
        const a = legs[i], b = legs[(i + 1) % 4];
        k.strut(at(a, y0), at(a, y1), t, { ...skin, cut: LONG, firm: 2 }).strut(at(a, y1), at(b, y1), 0.5 * t, { ...skin, cut: 3.4 });
        if (half(high, y0) > 1.1) k.strut(at(a, y0), at(b, y1), 0.42 * t, { ...skin, cut: 4.6 }).strut(at(b, y0), at(a, y1), 0.42 * t, { ...skin, cut: 4.6 }); else k.strut(at(j % 2 ? a : b, y0), at(j % 2 ? b : a, y1), 0.42 * t, { ...skin, cut: 4.6 });
      }
    }
    k.fill([-0.5, high, -0.5], [0.5, high + 0.12, 0.5], [0.5, 0.12, 0.5], { ...ink(high), tie: true });
    k.one([0, high + 1.6, 0], [0.13, 3, 0.13], { ...ink(high), round: true, mass: 45, tie: true, firm: 2 });
    const frame = { m: iron, skin: SKIN.paint, tint: GRAY, full: 0.4 };
    if (high < 80) for (const y of [ys[n - 1], ys[n - 3]]) panels(k, y, half(high, y) * 1.2, frame);
    for (const [f, i] of [[0.45, 0], [0.62, 2]]) { const y = 0.6 + f * high; dish(k, at(legs[i], y), Math.atan2(...legs[i]), 1.5, t0 * (1 - 0.5 * f)); }
    HUT(k, 0, -half(high, 0.6) - 4);
  },

  /** Concrete rings on top of each other, black at the mouth, with a platform for whoever changes the bulbs. */
  stack(k, high, banded) {
    const n = high > 60 ? 14 : 12, t = 0.24 + 0.0016 * high;
    for (const [j, { y0, y1, r0, r1, tint }] of courses(high, banded).entries()) {
      k.round([0, 0], [r0, y0], [r1, y1], n, t, 1, { m: concrete, skin: tint === undefined ? SKIN.raw : SKIN.paint, tint });
      if (j % 2) for (let i = k.list.length - n; i < k.list.length; i++) k.list[i].q = spin(yaw(Math.PI / n), k.list[i].q); // every other course is turned by half a piece
      if (j % 2) for (let i = k.list.length - n; i < k.list.length; i++) { const [x, y, z] = k.list[i].p, c = Math.cos(Math.PI / n), s = Math.sin(Math.PI / n); k.list[i].p = [x * c + z * s, y, z * c - x * s]; }
    }
    for (const y of high > 40 ? [0.52 * high, high - 1.6] : [high - 1.2]) k.round([0, 0], [flue(high, y) + 0.75, y], [flue(high, y) + 0.05, y], n, 0.09, 1, { m: iron, skin: SKIN.paint, tint: 0x3a3d40, firm: 0.5, mass: 60 });
  },

  /** A steel tube that gets thinner toward the top. */
  pole(k, high, banded) {
    const n = Math.round(high / 3), ink = paint(high, banded);
    k.one([0, 0.25, 0], [2 * thick(high, 0) + 0.9, 0.5, 2 * thick(high, 0) + 0.9], { m: concrete, skin: SKIN.raw, firm: 5 });
    for (let j = 0; j < n; j++) { const y0 = 0.5 + (high - 0.5) * j / n, y1 = 0.5 + (high - 0.5) * (j + 1) / n, r0 = thick(high, y0), r1 = thick(high, y1); k.drums([0, 0], [[r0, y0], [r1, y1]], { ...ink((y0 + y1) / 2), full: 0.07, firm: 0.9 }); }
    if (high > 20) for (const y of [high - 1.3, ...(high > 30 ? [high - 5] : [])]) panels(k, y, thick(high, y), { m: iron, skin: SKIN.paint, tint: GRAY, full: 0.5 });
    k.one([0, high + 1, 0], [0.07, 2, 0.07], { ...ink(high), round: true, mass: 12, tie: true });
  },
};

/** The plan of one, for cook-worker.js, or undefined. */
export function steel(name) { const m = mast(name); return m ? { name, firm: m.kind === 'guyed' ? 1 : m.kind === 'stack' ? 0.55 : 0.8, rest: 900, blocks: kit((k) => BUILD[m.kind](k, m.high, m.banded)) } : undefined; }
/** What it costs to have it back, in dollars. */
export const price = ({ kind, high }) => Math.round((kind === 'stack' ? 300e3 + 120 * high * high : kind === 'pole' ? 90e3 + 2200 * high : kind === 'lattice' ? 120e3 + 30 * high * high : 80e3 + 22 * high * high) / 1000) * 1000;
