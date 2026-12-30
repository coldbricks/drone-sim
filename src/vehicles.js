// What drives around besides cars, as pieces that can break: each one looks toward +z and stands on the ground at 0. What one sees is a model (web/goods), cut along these boxes. The trucks are not empty.
import { yaw } from './glue.js';
import { MADE, SKIN, about, modeled, weight } from './kit.js';

const { glass, plastic, sheet, steel, wood } = MADE, ALONG = yaw(-Math.PI / 2), ROLL = about(0, 0, 1, Math.PI / 2);

/** One vehicle. f gets what makes its pieces: box(from the back to the front, from the bottom to the top, from the left to the right, more) and wheel(x, z, radius, width). tons: what it weighs. */
function vehicle(k, name, tint, tons, f) {
  const from = k.list.length, dye = name === 'schoolbus' ? 0 : tint, body = { q: ALONG, m: sheet, skin: SKIN.paint, tint, dye, tie: true }, dark = { ...body, tint: 0x101214 }, pane = { q: ALONG, m: glass, tint: 0x0a0d0f, dye, full: 0.08, tie: true, firm: 4 };
  const box = ([z0, z1], [y0, y1], [x0, x1], more = body) => k.one([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [z1 - z0, y1 - y0, x1 - x0], more), wheel = (x, z, r, w) => { for (const s of [-1, 1]) k.one([s * x, r, z], [2 * r, w, 2 * r], { m: plastic, skin: SKIN.paint, tint: 0x101214, tie: true, round: true, q: ROLL }); };
  f({ box, wheel, body, dark, pane });
  const all = k.list.slice(from), sum = all.reduce((n, b) => n + weight(b), 0);
  for (const b of all) b.mass = weight(b) * tons * 1000 / sum;
  modeled(all, name);
}
let loads = 0;
/** What it carries: boxes that only lie in there. */
function cargo(k, [z0, z1], y, wide, size, roll) {
  const n = Math.floor((z1 - z0) / (size * 1.12)), across = Math.floor(wide / (size * 1.06));
  for (let i = 0; i < n; i++) for (let j = 0; j < across; j++) for (let h = 0, top = y + 0.02; h < 2; h++) {
    if (roll() < (h ? 0.55 : 0.12)) break;
    const s = size * (0.8 + 0.18 * roll()), high = size * (0.6 + 0.45 * roll());
    k.one([(j + 0.5 - across / 2) * size * 1.06, top + high / 2, z0 + (i + 0.5) * size * 1.12], [s, high, s], { q: yaw((roll() - 0.5) * 0.12), m: wood, skin: SKIN.paint, tint: [0xa5794c, 0xb08a5c, 0x94693f, 0xc2b8a4][Math.floor(roll() * 4)], full: 0.12, item: `load ${++loads}` });
    top += high + 0.01;
  }
}

/** All of them, by the name of their model: (kit, color, roll: gives numbers from 0 to 1, empty: without what they carry). */
export const VEHICLES = {
  suv: (k, tint = 0x5a5f66) => vehicle(k, 'suv', tint, 1.9, ({ box, wheel, body, dark, pane }) => {
    const W = [-0.98, 0.98];
    box([-2.25, -0.9], [0.3, 1.1], W); box([-0.9, 0.95], [0.3, 1.1], W); box([0.95, 2.25], [0.3, 1.12], W, { ...body, slant: [0, 0.2] });
    box([-2.2, -0.75], [1.1, 1.74], [-0.88, 0.88], { ...pane, slant: [0.4, 0] }); box([-0.75, 0.25], [1.1, 1.74], [-0.88, 0.88], pane); box([0.25, 1.2], [1.12, 1.74], [-0.88, 0.88], { ...pane, slant: [0, 0.8] });
    box([-2.05, -0.65], [1.74, 1.86], [-0.7, 0.7]); box([-0.65, 0.45], [1.74, 1.86], [-0.7, 0.7]);
    wheel(0.84, 1.51, 0.385, 0.27); wheel(0.84, -1.29, 0.385, 0.27);
    box([2.25, 2.35], [0.34, 0.8], [-0.86, 0.86], dark); box([-2.35, -2.25], [0.38, 0.8], [-0.86, 0.86], dark);
  }),
  pickup: (k, tint = 0x8c1a1c) => vehicle(k, 'pickup', tint, 2.4, ({ box, wheel, body, dark, pane }) => {
    box([-2.72, -0.98], [0.42, 0.88], [-0.98, 0.98], dark); box([-2.72, -0.98], [0.88, 1.43], [-0.98, -0.8]); box([-2.72, -0.98], [0.88, 1.43], [0.8, 0.98]); box([-2.84, -2.72], [0.62, 1.43], [-0.94, 0.94]);
    box([-0.98, 0.18], [0.36, 1.25], [-0.98, 0.98]); box([0.18, 1.3], [0.36, 1.25], [-0.98, 0.98]); box([1.3, 2.76], [0.42, 1.45], [-0.98, 0.98], { ...body, slant: [0, 0.15] });
    box([-0.98, 0.1], [1.25, 1.84], [-0.86, 0.86], { ...pane, slant: [0.2, 0] }); box([0.1, 1.5], [1.25, 1.84], [-0.86, 0.86], { ...pane, slant: [0, 0.8] }); box([-0.9, 0.75], [1.84, 1.95], [-0.74, 0.74]);
    wheel(0.86, 1.975, 0.435, 0.28); wheel(0.86, -1.735, 0.435, 0.28);
    box([2.76, 2.9], [0.36, 0.95], [-0.94, 0.94], dark); box([-2.9, -2.76], [0.42, 0.62], [-0.94, 0.94], dark);
  }),
  boxtruck: (k, tint = 0xe6e7e4, roll = Math.random, empty = false) => {
    vehicle(k, 'boxtruck', tint, 5.2, ({ box, wheel, body, dark, pane }) => {
      box([-3.35, 0], [0.5, 0.95], [-0.5, 0.5], { ...dark, m: steel, full: 0.4 }); box([0, 2.6], [0.5, 0.95], [-0.5, 0.5], { ...dark, m: steel, full: 0.4 });
      box([-3.66, -0.85], [0.95, 1.12], [-1.24, 1.24]); box([-0.85, 1.96], [0.95, 1.12], [-1.24, 1.24]);
      for (const s of [-1, 1]) { const x = s < 0 ? [-1.27, -1.19] : [1.19, 1.27]; box([-3.62, -0.85], [1.12, 3.14], x); box([-0.85, 1.92], [1.12, 3.14], x); }
      box([-3.66, -0.85], [3.14, 3.27], [-1.24, 1.24]); box([-0.85, 1.96], [3.14, 3.27], [-1.24, 1.24]);
      box([1.88, 1.96], [1.12, 3.14], [-1.19, 1.19]); box([-3.7, -3.62], [1.12, 3.14], [-1.19, 1.19]);
      box([2.12, 3.5], [0.55, 1.42], [-1.18, 1.18], { ...body, slant: [0, 0.1] }); box([2.12, 3.52], [1.42, 2.28], [-1.12, 1.12], { ...pane, slant: [0, 0.45] }); box([2.12, 3.2], [2.28, 2.54], [-1.08, 1.08]);
      wheel(1.03, 2.665, 0.46, 0.3); wheel(0.92, -1.23, 0.49, 0.64);
      box([3.5, 3.7], [0.48, 0.95], [-1.12, 1.12], dark);
    });
    if (!empty) cargo(k, [-3.4, 1.7], 1.12, 2.3, 0.78, roll);
  },
  tractor: (k, tint = 0x9c2f25) => vehicle(k, 'tractor', tint, 8, ({ box, wheel, body, dark, pane }) => {
    box([-3.8, -1.5], [0.5, 1.08], [-0.48, 0.48], { ...dark, m: steel, full: 0.5 }); box([-1.5, 1.1], [0.5, 1.08], [-0.48, 0.48], { ...dark, m: steel, full: 0.5 }); box([-3.1, -1.75], [1.08, 1.42], [-0.6, 0.6], { ...dark, m: steel, full: 0.4 });
    box([0.15, 0.95], [1.08, 2.15], [-1.22, 1.22]); box([0.15, 0.95], [2.15, 3.8], [-1.18, 1.18]); box([0.95, 2.2], [0.75, 1.9], [-1.2, 1.2]); box([0.95, 2.45], [1.9, 2.75], [-1.08, 1.08], { ...pane, slant: [0, 0.6] }); box([0.95, 1.95], [2.75, 3.45], [-1, 1], { ...body, slant: [0, 0.7] });
    box([2.2, 3.62], [0.62, 1.95], [-1.05, 1.05], { ...body, slant: [0, 0.3] }); box([3.62, 3.8], [0.3, 0.8], [-1.2, 1.2], { ...dark, m: steel, full: 0.2 });
    for (const s of [-1, 1]) k.one([s * 1.18, 2.95, 1.1], [0.22, 1.9, 0.22], { m: steel, skin: SKIN.paint, tint: 0xb9bdc0, tie: true, round: true, full: 0.2 });
    for (const s of [-1, 1]) box([-0.55, 1], [0.2, 1.02], s < 0 ? [-1.24, -0.5] : [0.5, 1.24], { ...dark, m: steel, full: 0.25 });
    wheel(1.03, 2.73, 0.54, 0.34); wheel(0.9, -1.46, 0.545, 0.56); wheel(0.9, -2.77, 0.545, 0.56);
  }),
  schoolbus: (k, tint = 0xe0a010) => vehicle(k, 'schoolbus', tint, 8, ({ box, wheel, body, dark, pane }) => {
    const Z = [-4.3, -1.85, 0.6, 3.05];
    for (let i = 0; i < 3; i++) { const z = [Z[i], Z[i + 1]]; box(z, [0.5, 0.95], [-1.1, 1.1], dark); for (const s of [-1, 1]) { box(z, [0.95, 1.86], s < 0 ? [-1.32, -1.22] : [1.22, 1.32]); box(z, [1.86, 2.62], s < 0 ? [-1.32, -1.22] : [1.22, 1.32], { ...pane, full: 0.3 }); } box(z, [2.62, 3.28], [-1.26, 1.26], body); }
    box([-4.38, -4.3], [0.95, 2.62], [-1.26, 1.26]); box([3.05, 3.35], [0.95, 3.02], [-1.26, 1.26], pane); box([3.35, 4.22], [0.62, 1.92], [-1.18, 1.18], { ...body, slant: [0, 0.3] });
    wheel(1.08, 3.5, 0.55, 0.36); wheel(1.0, -1.95, 0.51, 0.62);
    box([4.22, 4.4], [0.48, 0.92], [-1.2, 1.2], dark);
  }),
  trailer: (k, tint = 0xe6e7e4, roll = Math.random, empty = false) => {
    vehicle(k, 'trailer', tint, 6.4, ({ box, wheel, body, dark }) => {
      const Z = [-7.2, -3.6, 0, 3.6, 7.2];
      for (let i = 0; i < 4; i++) { const z = [Z[i], Z[i + 1]]; box(z, [1.08, 1.28], [-1.24, 1.24]); for (const s of [-1, 1]) box(z, [1.28, 4], s < 0 ? [-1.3, -1.23] : [1.23, 1.3]); box(z, [4, 4.1], [-1.24, 1.24]); }
      box([7.2, 7.28], [1.28, 4], [-1.23, 1.23]); box([-7.28, -7.2], [1.28, 4], [-1.23, 1.23]);
      box([-6.5, -3.8], [0.72, 1.08], [-0.5, 0.5], { ...dark, m: steel, full: 0.3 }); wheel(0.96, -4.55, 0.59, 0.62); wheel(0.96, -5.79, 0.59, 0.62);
      for (const s of [-1, 1]) box([3.8, 4.1], [0, 1.08], s < 0 ? [-0.95, -0.65] : [0.65, 0.95], { ...dark, m: steel, full: 0.15 });
      box([-7.27, -7.15], [0.54, 0.72], [-1.3, 1.3], { ...dark, m: steel, full: 0.3 }); box([-3.4, 3.4], [0.5, 1.08], [-1.24, 1.24], { ...dark, m: sheet, full: 0.03 });
    });
    if (!empty) cargo(k, [-6.9, 6.9], 1.28, 2.4, 1.14, roll);
  },
};
/** How they are named in KINDS of drivers.js: a car comes from the kit itself. */
export const build = (k, name, tint, roll, empty) => (name === 'car' ? k.car(tint) : VEHICLES[name](k, tint, roll, empty));
