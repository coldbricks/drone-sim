// The roof over the pumps of a gas station. It has no walls, so it is no building like the others: slim columns, a white ceiling, the beams on top of that where nobody sees them, and a painted band around it all.
// Where one stands is found by fuel.py, how large it is comes from the lists of buildings, how high from the laser scan. How many pumps there are and where is made up by the usual rules.
import { dice } from './house.js';
import { MADE, SKIN } from './kit.js';

const { concrete, glass, plastic, sheet, steel } = MADE, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), WHITE = 0xc9cac5;

/** What it is painted like: the wide band around the roof, the thin one under it, the pumps. Only colors, no names and no logos. The last ones are for those nobody knows. */
export const BANDS = [
  [/SUNOCO/i, [0x0f3f82, 0xd9a912, 0x0f3f82]], [/MOBIL|EXXON/i, [0xc9cac5, 0x1b479a, 0xa9201c]], [/STEWART/i, [0x74202b, 0xcfc9b8, 0x74202b]], [/SHELL/i, [0xd6a51b, 0xa8221c, 0xc9cac5]], [/SPEEDWAY|MARATHON|CASEY/i, [0xa8221c, 0xc9cac5, 0x2a2c30]],
  [/CITGO|LUKOIL|TEXACO|XTRA|CIRCLE|PHILLIPS|76|SHEETZ/i, [0xa8221c, 0xc9cac5, 0xa8221c]], [/GULF/i, [0xc75a17, 0x17396f, 0xc75a17]], [/CUMBERLAND|CHEVRON|ARCO/i, [0x1b5590, 0x4f9438, 0x1b5590]], [/\bBP\b|AMOCO|HESS|SINCLAIR|K?QUI?C?K|KWIK/i, [0x1d6d38, 0xd0b32a, 0x1d6d38]],
  [/VALERO/i, [0x11606c, 0xd9a912, 0x11606c]], [/ELEVEN/i, [0xc9cac5, 0x17703c, 0xc75a17]], [null, [0xa8221c, 0xc9cac5, 0xa8221c]], [null, [0x1b479a, 0xc9cac5, 0x1b479a]], [null, [0x1d6d38, 0xc9cac5, 0x1d6d38]],
];
export function bandOf(name, seed) { const i = BANDS.findIndex(([like]) => like?.test(name ?? '')), free = BANDS.filter(([like]) => !like).length; return i >= 0 ? i : BANDS.length - free + (seed >>> 5) % free; }

/** Its plan. p: its outline in its own measure, whose zero lies at `mid` and which is turned by a, h: how high the laser saw it, or null. */
export function overPumps(b, p, mid, a, h, seed) {
  const [x0, z0, x1, z1] = [Math.min, Math.min, Math.max, Math.max].map((f, i) => f(...p.map((q) => q[i % 2]))), u = (x0 + x1) / 2, v = (z0 + z1) / 2, c = Math.cos(a), s = Math.sin(a), X = (x1 - x0) / 2, Z = (z1 - z0) / 2, H = clamp(h ?? 5.2, 4.5, 7.4);
  return { id: b.id, name: b.name || b.fuel, kind: 'canopy', at: [mid[0] + u * c - v * s, mid[1] + u * s + v * c], turn: -a, poly: [[-X, -Z], [-X, Z], [X, Z], [X, -Z]], floors: 1, H, rise: 0, tall: H + 0.4, base: 0, dye: null, seen: null, step: 0, size: 4 * X * Z, seed, made: 'metal', old: false, layers: null, firm: 1, parts: [null],
    half: [X, Z], band: bandOf(b.fuel || b.name, seed) };
}

/** Where everything stands under it. l runs along it, w across. A slim one has its pumps in a row, one behind the other, and the cars stand along it. Under a wide one they stand side by side, and the cars drive in between. */
export function layout({ half: [X, Z], H, seed }) {
  const along = X >= Z, L = Math.max(X, Z), W = Math.min(X, Z), slim = W < 4.8, n = Math.max(1, Math.round(2 * L / (slim ? 8.6 : 8))), step = 2 * L / n, roll = dice(seed), islands = [], columns = [], pumps = [], cars = [];
  for (let i = 0; i < n; i++) {
    const l = -L + (i + 0.5) * step;
    if (slim) {
      const r = clamp(0.29 * step, 1, 2.3), two = r > 1.5;
      islands.push({ l0: l - r, l1: l + r, w0: -0.55, w1: 0.55 });
      if (n === 1) columns.push([l - r + 0.25, 0], [l + r - 0.25, 0]); else columns.push([l, 0]);
      for (const at of n === 1 ? [0] : two ? [-1.15, 1.15] : [0.8]) pumps.push([l + at, 0]);
      for (const side of [-1, 1]) if (roll() < 0.34 && W > 2.2) cars.push([l + (roll() - 0.5) * 1.2, side * 1.95, side > 0 ? 0 : 1]);
    } else {
      const r = clamp(W - 2.3, 1.7, 3.4), two = r > 2.5;
      islands.push({ l0: l - 0.55, l1: l + 0.55, w0: -r, w1: r });
      columns.push([l, -r + 0.25], [l, r - 0.25]);
      for (const at of two ? [-1.25, 1.25] : [0]) pumps.push([l, at]);
      for (const side of [-1, 1]) if (roll() < 0.3 && step > 6.5) cars.push([l + side * 1.95, (roll() - 0.5) * 1.2, roll() < 0.5 ? 0 : 1]);
    }
  }
  return { along, L, W, H, slim, step, low: H - 0.95, islands, columns, pumps, cars, roll };
}

const PAINTS = [0x9c2f25, 0x24507c, 0xaaa69c, 0x33383d, 0xd8d9d6, 0x5b7049, 0x7a8086];

/** The pieces of it. Its joints hold the roof and not much more: take one column away, and two seconds later that end of it lies on the pumps. park(kit, what, color): puts a car there. */
export function canopy(k, r, park = null) {
  const { along, L, W, H, slim, low, islands, columns, pumps, cars, roll } = layout(r), [wide, thin, body] = BANDS[r.band][1], at = (l, y, w) => (along ? [l, y, w] : [w, y, l]), box = ([l0, y0, w0], [l1, y1, w1], [cl, cy, cw], o) => k.fill(at(l0, y0, w0), at(l1, y1, w1), at(cl, cy, cw), o), one = ([l, y, w], [a, b, c], o) => k.one(at(l, y, w), at(a, b, c), o);
  const beam = { m: steel, skin: SKIN.paint, tint: 0x8b8f91, full: 0.3, firm: 0.3 }, tin = { m: sheet, skin: SKIN.paint, inner: SKIN.paint, innerTint: 0x7d8080 }, ink = (tint, m = steel, more = {}) => ({ m, skin: SKIN.paint, tint, ...more });
  box([-L + 0.05, -0.12, -W + 0.05], [L - 0.05, 0.03, W - 0.05], [2.5, 0.15, 2.3], { m: concrete, skin: SKIN.formed, tint: 0x8d8b84, firm: 4 }); // the cars stand on concrete, and Google's picture has the roof there
  for (const { l0, l1, w0, w1 } of islands) {
    box([l0, 0.03, w0], [l1, 0.19, w1], [1.15, 0.16, 1.15], { m: concrete, skin: SKIN.formed, tint: 0xb4b1a6, firm: 3 });
    for (const e of [-1, 1]) for (const q of [-0.33, 0.33]) { const c = slim ? [(e > 0 ? l1 : l0) + 0.28 * e, q] : [(l0 + l1) / 2 + q, (e > 0 ? w1 : w0) + 0.28 * e], [x, , z] = at(c[0], 0, c[1]); k.drums([x, z], [[0.07, 0.03], [0.07, 1.05]], ink(0xc99a12, steel, { firm: 1.2 })); } // so nobody drives into a pump
  }
  for (const [l, w] of columns) box([l - 0.16, 0.19, w - 0.16], [l + 0.16, low, w + 0.16], [0.32, 1.5, 0.32], ink(WHITE, steel, { full: 0.4, firm: 1.5 }));
  // the roof: ceiling, beams on it, band around it
  box([-L + 0.1, low, -W + 0.1], [L - 0.1, low + 0.08, W - 0.1], [2.6, 0.08, 2.3], { ...tin, tint: WHITE, innerTint: WHITE, firm: 0.5 });
  const rows = slim ? [0] : [columns[0][1], columns[1][1]], y = low + 0.08;
  for (const w of rows) box([-L + 0.1, y, w - 0.13], [L - 0.1, y + 0.38, w + 0.13], [2.6, 0.38, 0.26], beam);
  box([-L + 0.1, y + 0.38, -W + 0.1], [L - 0.1, y + 0.43, W - 0.1], [2.6, 0.05, 2.3], { ...tin, tint: 0xd3d2cb, innerTint: 0x7d8080, full: 0.6, firm: 0.1 }); // the deck, that is what one sees from the air
  const edges = [-W + 0.1, ...rows.flatMap((w) => [w - 0.13, w + 0.13]), W - 0.1], n = Math.max(1, Math.round((2 * L - 0.36) / 2.6)), cross = { ...beam, full: 0.22, firm: 0.4 };
  for (let i = 0; i <= n; i++) { const l = -L + 0.18 + (2 * L - 0.36) * i / n; for (let j = 0; j < edges.length; j += 2) if (edges[j + 1] - edges[j] > 0.2) box([l - 0.08, y, edges[j]], [l + 0.08, y + 0.38, edges[j + 1]], [0.16, 0.38, 3.4], cross); }
  for (const e of [-1, 1]) {
    const [w0, w1] = e > 0 ? [W - 0.1, W] : [-W, -W + 0.1], [l0, l1] = e > 0 ? [L - 0.1, L] : [-L, -L + 0.1];
    for (const [a, b, tint] of [[low - 0.06, low + 0.16, thin], [low + 0.16, H, wide]]) {
      box([-L, a, w0], [L, b, w1], [2.6, b - a, 0.1], { ...tin, tint, innerTint: 0x9a9c9a, firm: 0.4 });
      box([l0, a, -W + 0.1], [l1, b, W - 0.1], [0.1, b - a, 2.4], { ...tin, tint, innerTint: 0x9a9c9a, firm: 0.4 });
    }
    if (L > 5) one([0, (low + 0.16 + H) / 2, e * (W + 0.03)], [1.5, 0.56, 0.06], { m: steel, skin: SKIN.sign, tint: 0, innerTint: wide === BANDS[1][1][0] ? body : wide, out: along ? (e > 0 ? 4 : 5) : e > 0 ? 0 : 1, tie: true, full: 0.3 });
  }
  const many = Math.max(1, Math.round(2 * L / 4.6)); // bright at night, that is how one finds them
  for (let i = 0; i < many; i++) for (const w of slim ? [-0.55 * W, 0.55 * W] : [-0.72 * W, 0, 0.72 * W]) one([-L + (i + 0.5) * 2 * L / many, low - 0.03, w], [0.5, 0.06, 0.5], { m: glass, skin: SKIN.paint, tint: 0xf2f4ef, innerTint: 0xffffff, tie: true, firm: 3 });
  for (const [l, w] of pumps) { // a pump: the body with the tank line in it, the part with the screens, the lid
    const size = (h) => (slim ? [0.95, h, 0.56] : [0.56, h, 0.95]);
    one([l, 0.69, w], size(1), ink(body, steel, { boom: true, firm: 0.6, full: 0.12 })).one(at(l, 1.52, w), at(...size(0.66)), ink(0x2b2e31, plastic, { firm: 0.6, full: 0.5 }));
    one([l, 1.98, w], size(0.26), ink(WHITE, plastic, { firm: 0.6, full: 0.4 }));
    for (const e of [-1, 1]) one(slim ? [l + 0.05, 1.56, w + e * 0.29] : [l + e * 0.29, 1.56, w + 0.05], slim ? [0.42, 0.3, 0.02] : [0.02, 0.3, 0.42], { m: glass, skin: SKIN.paint, tint: 0xbfd6de, innerTint: 0xffffff, tie: true, firm: 2 });
  }
  if (park) for (const [l, w, back] of cars) { const [x, , z] = at(l, 0, w), way = (slim === along ? Math.PI / 2 : 0) + back * Math.PI; k.at([x, 0.03, z], way, () => park(k, ['car', 'suv', 'pickup', 'car', 'suv'][Math.floor(roll() * 5)], PAINTS[Math.floor(roll() * PAINTS.length)])); }
}

/** The same from the air, for the map without Google: boxes { box: [x0, y0, z0, x1, y1, z1] in its own measure, ink } with the field of its paint they get, see strip() in facade.js: 0 the wide band, 1 the thin one, 2 a pump, 3 its screen, or -1 for plain concrete and steel. */
export function boxes(r) {
  const { along, L, W, H, low, islands, columns, pumps, slim } = layout(r), box = ([a, b, c, d, e, f], ink) => ({ box: along ? [a, b, c, d, e, f] : [c, b, a, f, e, d], ink }), [p, q] = slim ? [0.47, 0.28] : [0.28, 0.47];
  return [box([-L, 0, -W, L, 0.05, W], -1), ...islands.map(({ l0, l1, w0, w1 }) => box([l0, 0, w0, l1, 0.19, w1], -1)), ...columns.map(([l, w]) => box([l - 0.16, 0, w - 0.16, l + 0.16, low, w + 0.16], -1)),
    ...pumps.flatMap(([l, w]) => [[0.19, 1.19, 2], [1.19, 1.85, 3], [1.85, 2.11, -1]].map(([a, b, ink]) => box([l - p, a, w - q, l + p, b, w + q], ink))), box([-L, low - 0.06, -W, L, low + 0.16, W], 1), box([-L, low + 0.16, -W, L, H, W], 0)];
}
export const CEILING = 4; // the field with the lamps, the last one
