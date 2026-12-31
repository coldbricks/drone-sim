// What stands along a street, as pieces that can break: each one looks toward +z, toward whoever drives by, and stands on the ground at 0. What one sees is a model (web/goods, made by tools/street.mjs), cut along these boxes.
// Many of them are meant to give way when somebody drives into them: a lamp post breaks off at its foot, and a hydrant at a flange that is there for just that. A sign is only a post in the ground: it folds over.
import { MADE, SKIN, modeled, weight } from './kit.js';

const { concrete, glass, plastic, sheet, steel, wood } = MADE;
const FOOT = { nail: [1.6e6, 1.3e6] }, SCREWS = { nail: [2.2e5, 2.6e5] }; // newtons per square meter: what holds something to the ground that gives way on purpose, and what is only screwed on

/** One of them. kg: what it weighs. f gets box(from the left to the right, from the bottom to the top, from the back to the front, more). */
function thing(k, name, kg, f) {
  const from = k.list.length, box = ([x0, x1], [y0, y1], [z0, z1], more = {}) => { k.one([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [x1 - x0, y1 - y0, z1 - z0], { m: steel, skin: SKIN.paint, tint: 0x55595c, tie: true, ...more }); };
  f(box);
  const all = k.list.slice(from), sum = all.reduce((n, b) => n + weight(b), 0);
  for (const b of all) Object.assign(b, { mass: weight(b) * kg / sum, airy: true });
  modeled(all, name);
}
/** What is in there and falls out when it breaks: trash bags, or letters. It sticks to what it is in by a thread, or it would be pushed out at once: to the physics every box is full. */
const inside = (k, p, s, mass, more) => k.one(p, s, { m: plastic, skin: SKIN.paint, mass, tie: true, airy: true, nail: [3000 * mass, 3000 * mass], ...more });
const bag = (k, x, y, z, r) => inside(k, [x, y, z], [r, r * 0.8, r], 60 * r ** 3, { tint: 0x0d0f10, round: true, taper: 0.35 });
const letter = (k, x, y, z) => inside(k, [x, y, z], [0.24, 0.012, 0.11], 0.03, { tint: 0xe9e6dd });

/** A wooden pole with a beam across, and where the wires are fixed to it: three on top, and the thick one for the houses below. */
const WIRES = [[-1.12, 11.02, 0], [0, 11.62, 0], [1.12, 11.02, 0], [-0.2, 8.6, 0]];
function logs(box) {
  const log = { m: wood, skin: SKIN.lumber, full: 0.8 }, Y = [0, 2.9, 5.8, 8.7, 11.5], r = [0.17, 0.155, 0.14, 0.125];
  for (let i = 0; i < 4; i++) box([-r[i], r[i]], [Y[i], Y[i + 1]], [-r[i], r[i]], log);
  box([-1.2, 1.2], [10.68, 11.06], [0.125, 0.25], { ...log, ...SCREWS, casts: [10.68, 10.8] });
}

/** casts, on a piece: from where to where it really throws a shadow. build: its pieces. tall: how high it is. wide: how far something may be from its middle and still touch it, near the ground. price: what the town pays for a new one. says: what the controller has to say about it, see main.js.
 *  far: from how far away one can still see it. lamp: [x, y, z, how wide its light is on the ground], at night. sparks: is there power in it? water: is it on the main? ours: we built the model ourselves. */
export const PROPS = {
  hydrant: { tall: 0.9, wide: 0.26, price: 7500, says: 'hydrant', far: 220, water: true, build: (k, empty) => thing(k, 'hydrant', 150, (box) => { box([-0.17, 0.17], [0, 0.17], [-0.17, 0.17], FOOT); box([-0.225, 0.225], [0.17, 0.66], [-0.17, 0.25]); box([-0.13, 0.13], [0.66, 0.9], [-0.13, 0.13]); }) },
  bollard: { tall: 1, wide: 0.13, price: 900, far: 160, build: (k) => thing(k, 'bollard', 110, (box) => { box([-0.125, 0.125], [0, 0.45], [-0.125, 0.125], { m: concrete }); box([-0.125, 0.125], [0.45, 1], [-0.125, 0.125], { m: concrete }); }) },
  mailbox: { tall: 1.2, wide: 0.34, price: 1200, says: 'mailbox', far: 220, build: (k, empty) => {
    thing(k, 'mailbox', 70, (box) => { box([-0.3, -0.2], [0, 0.3], [-0.3, 0.3], { m: sheet, full: 0.5, ...FOOT }); box([0.2, 0.3], [0, 0.3], [-0.3, 0.3], { m: sheet, full: 0.5, ...FOOT }); box([-0.3, 0.3], [0.3, 0.76], [-0.3, 0.3], { m: sheet, full: 0.1 }); box([-0.3, 0.3], [0.76, 1.2], [-0.3, 0.3], { m: sheet, full: 0.1 }); });
    if (!empty) for (let i = 0; i < 9; i++) letter(k, 0.06 * (i % 3 - 1), 0.42 + 0.03 * i, 0.08 * (i % 2 - 0.5));
  } },
  bin: { tall: 0.9, wide: 0.36, price: 800, says: 'dumpster', far: 180, build: (k, empty) => {
    thing(k, 'bin', 45, (box) => { box([-0.27, 0.27], [0, 0.45], [-0.27, 0.27], { m: sheet, full: 0.08, ...SCREWS }); box([-0.35, 0.35], [0.45, 0.9], [-0.35, 0.35], { m: sheet, full: 0.08 }); });
    if (!empty) { bag(k, 0.05, 0.2, 0, 0.34); bag(k, -0.04, 0.5, 0.03, 0.36); }
  } },
  cart: { tall: 1.07, wide: 0.38, price: 90, says: 'dumpster', far: 180, build: (k, empty) => {
    thing(k, 'cart', 14, (box) => { box([-0.33, 0.33], [0, 0.5], [-0.32, 0.32], { m: plastic, full: 0.1, nail: [0, 0] }); box([-0.37, 0.37], [0.5, 0.94], [-0.35, 0.35], { m: plastic, full: 0.1 }); box([-0.37, 0.37], [0.94, 1.07], [-0.35, 0.35], { m: plastic, full: 0.2, ...SCREWS }); });
    if (!empty) { bag(k, 0.04, 0.24, 0, 0.42); bag(k, -0.03, 0.6, 0.02, 0.44); }
  } },
  dumpster: { tall: 1.33, wide: 0.9, price: 2400, says: 'dumpster', far: 260, build: (k, empty) => {
    thing(k, 'dumpster', 330, (box) => {
      const o = { m: sheet, full: 0.5 };
      box([-0.95, 0.95], [0, 0.24], [-0.56, 0.56], { ...o, full: 0.2, nail: [0, 0] }); box([-0.95, 0], [0.24, 1.02], [0.5, 0.6], o); box([0, 0.95], [0.24, 1.02], [0.5, 0.6], o); box([-0.95, 0], [0.24, 1.2], [-0.6, -0.5], o); box([0, 0.95], [0.24, 1.2], [-0.6, -0.5], o);
      box([-1.025, -0.95], [0.24, 1.15], [-0.6, 0.6], o); box([0.95, 1.025], [0.24, 1.15], [-0.6, 0.6], o); box([-0.95, 0], [1.03, 1.33], [-0.6, 0.6], { m: plastic, full: 0.12, ...SCREWS }); box([0, 0.95], [1.03, 1.33], [-0.6, 0.6], { m: plastic, full: 0.12, ...SCREWS });
    });
    if (!empty) for (let i = 0; i < 6; i++) bag(k, 0.56 * (i % 3 - 1), i < 3 ? 0.46 : 0.82, i < 3 ? 0.06 : -0.08, 0.46);
  } },
  meter: { tall: 1.4, wide: 0.11, price: 700, far: 150, build: (k) => thing(k, 'meter', 24, (box) => { box([-0.03, 0.03], [0, 1.02], [-0.03, 0.03]); box([-0.105, 0.105], [1.02, 1.4], [-0.045, 0.045], { full: 0.4, ...SCREWS }); }) },
  bench: { tall: 0.95, wide: 0.8, price: 1100, says: 'bench', far: 200, build: (k) => thing(k, 'bench', 95, (box) => {
    for (const s of [-1, 1]) box(s < 0 ? [-0.74, -0.62] : [0.62, 0.74], [0, 0.95], [-0.38, 0.38], { m: concrete, full: 0.5 });
    const plank = { m: wood, skin: SKIN.planks, ...SCREWS };
    for (const [y0, y1, z0, z1] of [[0.43, 0.49, 0.27, 0.38], [0.42, 0.47, 0.15, 0.26], [0.41, 0.46, 0.03, 0.14], [0.56, 0.675, -0.1, -0.03], [0.68, 0.8, -0.14, -0.07], [0.805, 0.92, -0.17, -0.1]]) box([-0.9, 0.9], [y0, y1], [z0, z1], plank);
  }) },
  bench2: { tall: 0.95, wide: 0.8, price: 1300, says: 'bench', far: 200, build: (k) => thing(k, 'bench2', 60, (box) => {
    for (const s of [-1, 1]) { const x = s < 0 ? [-0.85, 0] : [0, 0.85], end = s < 0 ? [-0.85, -0.76] : [0.76, 0.85]; box(end, [0, 0.32], [-0.35, 0.35], { full: 0.3 }); box(x, [0.32, 0.48], [-0.35, 0.35], { full: 0.1 }); box(x, [0.48, 0.95], [-0.35, 0.35], { full: 0.04 }); }
  }) },
  lamp: { tall: 4.15, wide: 0.23, price: 4200, says: 'lamp', far: 420, lamp: [0, 3.75, 0, 9], sparks: true, build: (k) => thing(k, 'lamp', 130, (box) => { box([-0.225, 0.225], [0, 0.95], [-0.225, 0.225], { full: 0.3, ...FOOT }); box([-0.09, 0.09], [0.95, 3.15], [-0.09, 0.09], { full: 0.5 }); box([-0.2, 0.2], [3.15, 4.15], [-0.2, 0.2], { m: glass, full: 0.2, ...SCREWS }); }) },
  globes: { tall: 4, wide: 0.23, price: 4800, says: 'lamp', far: 420, lamp: [0, 3.7, 0, 11], sparks: true, build: (k) => thing(k, 'globes', 170, (box) => {
    box([-0.2, 0.2], [0, 1.05], [-0.2, 0.2], { full: 0.4, ...FOOT }); box([-0.12, 0.12], [1.05, 2.9], [-0.12, 0.12], { full: 0.5 }); box([-0.62, 0.62], [2.9, 3.62], [-0.1, 0.1], { full: 0.1, ...SCREWS });
    for (const s of [-1, 1]) box(s < 0 ? [-0.875, -0.47] : [0.47, 0.875], [3.62, 4], [-0.2, 0.2], { m: glass, full: 0.06, ...SCREWS });
  }) },
  bar: { tall: 5.15, wide: 0.2, price: 5200, says: 'lamp', far: 420, lamp: [0, 4.4, 0, 9], sparks: true, build: (k) => thing(k, 'bar', 190, (box) => { box([-0.19, 0.19], [0, 1.7], [-0.19, 0.19], { m: concrete, full: 0.6 }); box([-0.19, 0.19], [1.7, 3.45], [-0.19, 0.19], { full: 0.12 }); box([-0.19, 0.19], [3.45, 5.15], [-0.19, 0.19], { m: glass, full: 0.12, ...SCREWS }); }) },
  clock: { tall: 3.9, wide: 0.2, price: 16000, far: 300, sparks: true, build: (k) => thing(k, 'clock', 210, (box) => { box([-0.2, 0.2], [0, 1.1], [-0.2, 0.2], { full: 0.3, ...FOOT }); box([-0.14, 0.14], [1.1, 3.14], [-0.14, 0.14], { full: 0.4 }); box([-0.355, 0.355], [3.14, 3.9], [-0.2, 0.2], { full: 0.15, ...SCREWS }); }) },
  planter: { tall: 0.75, wide: 0.46, price: 600, far: 180, build: (k) => thing(k, 'planter', 520, (box) => { for (const x of [[-0.45, 0], [0, 0.45]]) for (const z of [[-0.45, 0], [0, 0.45]]) box(x, [0, 0.75], z, { m: concrete, full: 0.6 }); }) },
  powerbox: { tall: 1.4, wide: 0.6, price: 26000, says: 'power', far: 220, sparks: true, build: (k) => thing(k, 'powerbox', 260, (box) => {
    box([-0.7, 0.66], [0, 0.16], [-0.29, 0.29], { m: concrete }); for (const x of [[-0.7, 0], [0, 0.74]]) { box(x, [0.16, 0.76], [-0.29, 0.29], { m: sheet, full: 0.4 }); box(x, [0.76, 1.4], [-0.29, 0.29], { m: sheet, full: 0.4 }); }
  }) },
  crossing: { tall: 1.1, wide: 0.23, price: 350, far: 160, build: (k) => thing(k, 'crossing', 11, (box) => { box([-0.225, 0.225], [0, 0.08], [-0.2, 0.2], { m: plastic, nail: [4e4, 4e4] }); box([-0.17, 0.17], [0.08, 1.1], [-0.03, 0.03], { m: plastic, full: 0.4, ...SCREWS }); }) },
  shelter: { tall: 2.6, wide: 1.6, price: 14000, says: 'busstop', far: 340, build: (k) => thing(k, 'shelter', 480, (box) => {
    const X = [-2.4, -1.2, 0, 1.2, 2.4], pane = { m: glass, full: 0.4 }, post = { full: 0.35, ...SCREWS };
    for (let i = 0; i < 4; i++) { for (const z of [[-1, 0], [0, 1]]) box([X[i], X[i + 1]], [2.18, 2.6], z, { m: plastic, full: 0.03 }); box([X[i] + (i ? 0 : 0.45), X[i + 1] - (i < 3 ? 0 : 0.45)], [0.2, 2.1], [-0.84, -0.76], pane); }
    for (const s of [-1, 1]) { box(s < 0 ? [-2.0, -1.92] : [1.92, 2.0], [0.2, 2.1], [-0.72, 0.72], pane); for (const z of [[-0.92, -0.72], [0.72, 0.92]]) box(s < 0 ? [-2.05, -1.86] : [1.86, 2.05], [0, 2.18], z, post); }
    box([-1.2, 1.2], [0, 0.52], [-0.74, -0.28], { m: sheet, full: 0.04, ...SCREWS }); // the bench
  }) },
  // the ones below are drawn by tools/street.mjs itself
  stop: { ours: true, tall: 2.88, wide: 0.12, price: 450, far: 260, build: (k) => thing(k, 'stop', 16, (box) => { box([-0.03, 0.03], [0, 1.2], [-0.06, -0.02]); box([-0.03, 0.03], [1.2, 2.88], [-0.06, -0.02]); box([-0.38, 0.38], [2.12, 2.88], [-0.02, 0.01], { m: sheet, full: 0.2, ...SCREWS }); }) },
  yield: { ours: true, tall: 2.9, wide: 0.12, price: 400, far: 260, build: (k) => thing(k, 'yield', 15, (box) => { box([-0.03, 0.03], [0, 1.2], [-0.06, -0.02]); box([-0.03, 0.03], [1.2, 2.9], [-0.06, -0.02]); box([-0.45, 0.45], [2.12, 2.9], [-0.02, 0.01], { m: sheet, full: 0.15, ...SCREWS }); }) },
  busstop: { ours: true, tall: 2.75, wide: 0.12, price: 380, says: 'busstop', far: 220, build: (k) => thing(k, 'busstop', 17, (box) => { box([-0.03, 0.03], [0, 1.3], [-0.06, -0.02]); box([-0.03, 0.03], [1.3, 2.75], [-0.06, -0.02]); box([-0.23, 0.23], [2.1, 2.72], [-0.02, 0.01], { m: sheet, full: 0.2, ...SCREWS }); }) },
  signal: { ours: true, tall: 6.9, wide: 0.24, price: 38000, says: 'lamp', far: 520, sparks: true, arm: 6.6, build: (k) => mast(k, 'signal', 6.6, 2) },
  signal2: { ours: true, tall: 6.9, wide: 0.24, price: 52000, says: 'lamp', far: 520, sparks: true, arm: 11, build: (k) => mast(k, 'signal2', 11, 3) },
  cobra: { ours: true, tall: 9.2, wide: 0.17, price: 6500, says: 'lamp', far: 620, lamp: [0, 9, 2.3, 17], sparks: true, build: (k) => thing(k, 'cobra', 210, (box) => {
    box([-0.17, 0.17], [0, 0.35], [-0.17, 0.17], { full: 0.25, ...FOOT }); box([-0.1, 0.1], [0.35, 3.2], [-0.1, 0.1], { full: 0.25 }); box([-0.09, 0.09], [3.2, 6.1], [-0.09, 0.09], { full: 0.25 }); box([-0.075, 0.075], [6.1, 8.8], [-0.075, 0.075], { full: 0.25 });
    box([-0.045, 0.045], [8.6, 9.12], [0.075, 1.95], { full: 0.12, ...SCREWS }); box([-0.16, 0.16], [8.98, 9.2], [1.95, 2.7], { m: sheet, full: 0.3, ...SCREWS });
  }) },
  pole: { ours: true, tall: 11.5, wide: 0.18, price: 9500, says: 'power', far: 700, sparks: true, wires: WIRES, build: (k) => thing(k, 'pole', 560, (box) => { logs(box); box([0.15, 0.71], [8.55, 9.75], [-0.28, 0.28], { full: 0.5, nail: [6e5, 6e5] }); }) }, // with a transformer
  pole2: { ours: true, tall: 11.5, wide: 0.18, price: 6200, says: 'power', far: 700, sparks: true, wires: WIRES, lamp: [2.3, 7.98, 0, 17], build: (k) => thing(k, 'pole2', 430, (box) => { logs(box); box([0.13, 1.95], [7.5, 8.08], [-0.045, 0.045], { full: 0.12, ...SCREWS }); box([1.95, 2.7], [7.94, 8.16], [-0.16, 0.16], { m: sheet, full: 0.3, ...SCREWS }); }) }, // with a street light, over the road on its left
  pole3: { ours: true, tall: 11.5, wide: 0.18, price: 4800, says: 'power', far: 700, sparks: true, wires: WIRES, build: (k) => thing(k, 'pole3', 400, (box) => logs(box)) },
  flagpole: { ours: true, tall: 9.1, wide: 0.12, price: 2800, far: 520, build: (k) => thing(k, 'flagpole', 75, (box) => { box([-0.065, 0.065], [0, 3], [-0.065, 0.065], { full: 0.3 }); box([-0.055, 0.055], [3, 6], [-0.055, 0.055], { full: 0.3 }); box([-0.09, 0.09], [6, 9.1], [-0.09, 0.09], { full: 0.1 }); box([0.09, 2.35], [7.55, 8.75], [-0.012, 0.012], { m: plastic, full: 0.1, ...SCREWS }); }) },
  letterbox: { ours: true, tall: 1.32, wide: 0.12, price: 85, says: 'mailbox', far: 160, build: (k, empty) => {
    thing(k, 'letterbox', 13, (box) => { box([-0.05, 0.05], [0, 1.02], [-0.05, 0.05], { m: wood, skin: SKIN.lumber }); box([-0.13, 0.13], [1.02, 1.32], [-0.25, 0.25], { m: sheet, full: 0.08, ...SCREWS }); });
    if (!empty) for (let i = 0; i < 4; i++) letter(k, 0, 1.08 + 0.03 * i, 0.03 * i);
  } },
  hoop: { ours: true, tall: 3.75, wide: 0.2, price: 420, far: 220, build: (k) => thing(k, 'hoop', 65, (box) => { box([-0.06, 0.06], [0, 1.7], [-1.16, -1.04], { full: 0.3 }); box([-0.06, 0.06], [1.7, 3.35], [-1.16, -0.04], { full: 0.03 }); box([-0.6, 0.6], [2.95, 3.75], [-0.04, 0.02], { m: glass, full: 0.4, ...SCREWS }); box([-0.24, 0.24], [2.62, 3.08], [0.02, 0.56], { full: 0.01, ...SCREWS }); }) },
  billboard: { ours: true, tall: 12.6, wide: 0.5, price: 85000, says: 'billboard', far: 1100, build: (k) => thing(k, 'billboard', 9500, (box) => {
    for (const y of [[0, 2.8], [2.8, 5.6], [5.6, 8.3]]) box([-0.45, 0.45], y, [-0.95, -0.05], { full: 0.12 });
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) box([-7.3 + i * 14.6 / 6, -7.3 + (i + 1) * 14.6 / 6], [8.3 + 2.15 * j, 10.45 + 2.15 * j], [-0.5, 0.05], { m: sheet, full: 0.12 });
  }) },
};

/** A traffic light on an arm over the road: the pole stands on the right of those who look at it. */
function mast(k, name, long, heads) {
  thing(k, name, long > 8 ? 620 : 430, (box) => {
    const n = long > 8 ? 4 : 3, step = (long - 0.2) / n, up = (x) => 6.1 + 0.035 * x, top = k.list.length + 3; // top: the piece of the pole that carries the arm
    box([-0.2, 0.2], [0, 0.3], [-0.2, 0.2], { full: 0.4, ...FOOT }); for (const y of [[0.3, 2.5], [2.5, 4.6], [4.6, 6.9]]) box([-0.13, 0.13], y, [-0.13, 0.13], { full: 0.25 });
    for (let i = 0; i < n; i++) box([-0.13 - (i + 1) * step, -0.13 - i * step], [up(i * step) - 0.1, up((i + 1) * step) + 0.1], [-0.09, 0.09], { full: 0.15, nail: [2.5e6, 2.5e6] });
    for (let i = 1; i < n; i++) { k.links.push([top + 1 + i, top]); if (i > 1) k.links.push([top + 1 + i, top + i - 1]); } // it reaches out far, and does not sag
    k.links.push([top, top - 2], [top - 1, top - 3], [top, top - 3]);
    for (const x of heads2(long, heads)) box([x - 0.3, x + 0.3], [up(-x) - 1.42, up(-x) - 0.1], [0.09, 0.42], { m: sheet, full: 0.12, ...SCREWS });
  });
}
/** Which pictures it wears: those that are ours (tools/street.mjs) share one. */
export const pictureOf = (name) => (PROPS[name]?.ours ? 'street' : name);
/** Where the lights hang on the arm. */
export const heads2 = (long, heads) => Array.from({ length: heads }, (_, i) => -(long - 0.45 - i * (long > 8 ? 3.5 : 3.3)));
