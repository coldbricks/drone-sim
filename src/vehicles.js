// What drives around besides cars, as pieces that can break: each one looks toward +z and stands on the ground at 0. What one sees is a model (web/goods), cut along these boxes. The trucks are not empty.
import { yaw } from './glue.js';
import { MADE, SKIN, about, modeled, weight } from './kit.js';

const { glass, plastic, sheet, steel, wood } = MADE, ALONG = yaw(-Math.PI / 2), ROLL = about(0, 0, 1, Math.PI / 2);

/** Those that always wear the same colors: nobody buys a blue fire engine. */
export const OWN = new Set(['schoolbus', 'garbage', 'firetruck', 'ambulance', 'citybus', 'police', 'service', 'towtruck', 'taxi', 'mail']);
/** Their models come smaller than the real ones: so many times as large they are here. */
export const GROWN = { garbage: 1.12, firetruck: 1.14, ambulance: 1.06, citybus: 1.2, police: 1.04, taxi: 1.05, service: 1.13, towtruck: 1.2, mail: 1.08 };
/** One vehicle. f gets what makes its pieces: box(from the back to the front, from the bottom to the top, from the left to the right, more) and wheel(x, z, radius, width). tons: what it weighs. */
function vehicle(k, name, tint, tons, f) {
  const size = GROWN[name] ?? 1, from = k.list.length, dye = OWN.has(name) ? 0 : tint, body = { q: ALONG, m: sheet, skin: SKIN.paint, tint, dye, tie: true }, dark = { ...body, tint: 0x101214 }, pane = { q: ALONG, m: glass, tint: 0x0a0d0f, dye, full: 0.08, tie: true, firm: 4 };
  const box = ([z0, z1], [y0, y1], [x0, x1], more = body) => k.one([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [z1 - z0, y1 - y0, x1 - x0], more), wheel = (x, z, r, w) => { for (const s of [-1, 1]) k.one([s * x, r, z], [2 * r, w, 2 * r], { m: plastic, skin: SKIN.paint, tint: 0x101214, tie: true, round: true, q: ROLL }); };
  f(size === 1 ? { box, wheel, body, dark, pane } : { box: (z, y, x, more) => box(...[z, y, x].map((v) => v.map((q) => q * size)), more), wheel: (...v) => wheel(...v.map((q) => q * size)), body, dark, pane });
  const all = k.list.slice(from), sum = all.reduce((n, b) => n + weight(b), 0);
  for (const b of all) { b.mass = weight(b) * tons * 1000 / sum; if (b.round && tons > 9) b.firm = tons / 5; } // whoever weighs more has the axles for it
  modeled(all, name);
}
let loads = 0;
/** What it carries: boxes that only lie in there. */
function cargo(k, [z0, z1], y, wide, size, roll, made = { m: wood, tints: [0xa5794c, 0xb08a5c, 0x94693f, 0xc2b8a4], full: 0.12 }) {
  const n = Math.floor((z1 - z0) / (size * 1.12)), across = Math.floor(wide / (size * 1.06));
  for (let i = 0; i < n; i++) for (let j = 0; j < across; j++) for (let h = 0, top = y + 0.02; h < 2; h++) {
    if (roll() < (h ? 0.55 : 0.12)) break;
    const s = size * (0.8 + 0.18 * roll()), high = size * (0.6 + 0.45 * roll());
    k.one([(j + 0.5 - across / 2) * size * 1.06, top + high / 2, z0 + (i + 0.5) * size * 1.12], [s, high, s], { q: yaw((roll() - 0.5) * 0.12), m: made.m, skin: SKIN.paint, tint: made.tints[Math.floor(roll() * made.tints.length)], full: made.full, item: `load ${++loads}` });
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
  // the services of a city. Their models come in a size of their own, so all of them are drawn larger here
  garbage: (k, tint = 0x24493c, roll = Math.random, empty = false) => {
    const S = GROWN.garbage;
    vehicle(k, 'garbage', tint, 14, ({ box, wheel, body, dark, pane }) => {
      const white = { ...body, tint: 0xe2e3e0 }, frame = { ...dark, m: steel, full: 0.4 }, wall = [[-1.18, -1.08], [1.08, 1.18]];
      box([2.42, 3.66], [0.4, 1.5], [-1.06, 1.06], white); box([2.42, 3.62], [1.5, 2.26], [-1.02, 1.02], { ...pane, slant: [0, 0.35] }); box([1.95, 2.36], [0.62, 1.8], [-0.7, 0.7], dark);
      box([-2.45, -0.1], [0.5, 1.06], [-0.72, 0.72], { ...frame, full: 0.25 }); box([-0.1, 2.36], [0.38, 1.06], [-1.05, 1.05], { ...frame, full: 0.18 });
      for (const z of [[-2.4, -0.3], [-0.3, 1.9]]) { box(z, [1.08, 1.18], [-1.18, 1.18]); for (const x of wall) box(z, [1.18, 2.7], x); box(z, [2.7, 2.8], [-1.18, 1.18]); }
      box([1.8, 1.9], [1.18, 2.7], [-1.08, 1.08]); box([-3.05, -2.42], [1.62, 2.78], [-1.17, 1.17], { ...body, full: 0.12, slant: [0.5, 0] }); box([-3.72, -2.42], [0.36, 1.62], [-1.17, 1.17], { ...body, full: 0.12 });
      wheel(0.93, 2.55, 0.44, 0.3); wheel(0.86, -0.88, 0.44, 0.5); wheel(0.86, -1.95, 0.44, 0.5);
      box([3.66, 3.83], [0.28, 0.56], [-1.1, 1.1], { ...white, m: steel, full: 0.3 });
    });
    if (!empty) cargo(k, [-2.3 * S, 1.7 * S], 1.18 * S, 2.1 * S, 0.62, roll, { m: plastic, tints: [0x15171a, 0x1c2023, 0x101214, 0xd9d9d2, 0x2c4a7a], full: 0.05 }); // full bags
  },
  firetruck: (k, tint = 0xb01c17) => vehicle(k, 'firetruck', tint, 17, ({ box, wheel, body, dark, pane }) => {
    const frame = { ...dark, m: steel, full: 0.4 }, bright = { ...body, tint: 0xb9bdc0, m: steel, full: 0.12 };
    box([2.35, 3.85], [0.46, 1.32], [-1.1, 1.1], { ...body, m: steel, full: 0.1 }); box([0.82, 2.35], [0.46, 1.32], [-1.1, 1.1], { ...body, m: steel, full: 0.1 }); box([2.35, 3.8], [1.32, 2.12], [-1.05, 1.05], { ...pane, slant: [0, 0.35] }); box([0.82, 2.35], [1.32, 2.12], [-1.05, 1.05], pane); box([0.82, 3.5], [2.12, 2.24], [-1.04, 1.04]);
    box([2.85, 3.3], [2.24, 2.38], [-0.66, 0.66], { ...body, m: plastic });
    for (const z of [[-1.2, 0.8], [-2.6, -1.2], [-3.88, -2.6]]) for (const x of [[-1.1, -0.72], [0.72, 1.1]]) box(z, [0.5, 2.2], x, { ...body, full: 0.1 });
    box([-3.8, 0.76], [0.95, 2.1], [-0.68, 0.68], { ...bright, full: 0.09 }); // the water
    box([-1.55, 0.8], [2.2, 2.32], [-1.1, 1.1]); box([-3.88, -1.55], [2.2, 2.32], [-1.1, 1.1]);
    for (const x of [[-0.95, -0.6], [0.6, 0.95]]) box([-3.75, 0.7], [2.34, 2.62], x, bright); // ladders
    box([-3.6, 0.82], [0.5, 0.92], [-0.7, 0.7], { ...frame, full: 0.25 });
    wheel(0.92, 2.2, 0.52, 0.32); wheel(0.84, -1.92, 0.52, 0.5);
    box([3.85, 4.17], [0.5, 0.72], [-1.06, 1.06], { ...body, m: steel, full: 0.3 }); box([-4.17, -3.88], [0.46, 0.7], [-1.06, 1.06], { ...body, m: steel, full: 0.3 });
  }),
  ambulance: (k, tint = 0xe6e7e4, roll = Math.random, empty = false) => {
    vehicle(k, 'ambulance', tint, 5.4, ({ box, wheel, body, dark, pane }) => {
    box([2.28, 3.36], [0.5, 1.24], [-0.94, 0.94], { ...body, slant: [0, 0.3] }); box([0.86, 2.28], [0.42, 1.34], [-1, 1]); box([0.86, 2.3], [1.34, 1.92], [-0.9, 0.9], { ...pane, slant: [0, 0.9] }); box([0.86, 1.5], [1.92, 2], [-0.8, 0.8]);
    for (const z of [[-3.1, -1.1], [-1.1, 0.84]]) { box(z, [0.38, 0.54], [-1.16, 1.16]); for (const x of [[-1.17, -1.09], [1.09, 1.17]]) box(z, [0.54, 2.36], x); box(z, [2.36, 2.46], [-1.16, 1.16]); }
    box([0.76, 0.84], [0.54, 2.36], [-1.09, 1.09]); box([-3.1, -3.02], [0.54, 2.36], [-1.09, 1.09]);
    wheel(0.9, 2.57, 0.38, 0.28); wheel(0.88, -1.43, 0.38, 0.42);
    box([3.36, 3.45], [0.34, 0.62], [-0.96, 0.96], { ...body, m: steel, full: 0.3 }); box([-3.45, -3.1], [0.34, 0.44], [-0.9, 0.9], { ...dark, m: steel, full: 0.3 });
    });
    if (!empty) k.one([0, 0.75 * 1.06, -1.6], [0.6, 0.32, 1.9], { m: steel, skin: SKIN.paint, tint: 0xc9ccd0, full: 0.12, item: `load ${++loads}` }).one([0, 1.0 * 1.06, -1.6], [0.56, 0.12, 1.8], { m: plastic, skin: SKIN.paint, tint: 0xd8622a, full: 0.2, item: `load ${loads}` }); // the stretcher
  },
  citybus: (k, tint = 0xe2e3e0, roll = Math.random, empty = false) => {
    const S = GROWN.citybus, Z = [-4.86, -2.55, -0.25, 2.05, 4.35];
    vehicle(k, 'citybus', tint, 12.5, ({ box, wheel, body, dark, pane }) => {
      for (let i = 0; i < 4; i++) { const z = [Z[i], Z[i + 1]]; for (const s of [-1, 1]) { box(z, [0.36, 1.38], s < 0 ? [-1.06, -0.98] : [0.98, 1.06]); box(z, [1.38, 2.2], s < 0 ? [-1.05, -0.98] : [0.98, 1.05], { ...pane, full: 0.3 }); } box(z, [2.2, 2.46], [-1.04, 1.04], { ...body, full: 0.1 }); }
      box([-4.86, -0.25], [0.36, 0.64], [-0.98, 0.98], { ...dark, m: steel, full: 0.12 }); box([-0.25, 4.35], [0.36, 0.64], [-0.98, 0.98], { ...dark, m: steel, full: 0.12 });
      box([4.35, 4.86], [0.42, 1.25], [-1.04, 1.04], { ...body, slant: [0, 0.1] }); box([4.35, 4.84], [1.25, 2.44], [-1.02, 1.02], { ...pane, slant: [0, 0.4] }); box([-4.93, -4.86], [0.5, 2.44], [-1.02, 1.02]);
      wheel(0.92, 3.06, 0.44, 0.28); wheel(0.86, -2.98, 0.44, 0.5);
      box([4.86, 4.98], [0.4, 0.72], [-1.04, 1.04], dark); box([-4.98, -4.93], [0.42, 0.62], [-1.04, 1.04], dark);
    });
    if (!empty) for (let i = 0; i < 8; i++) for (const s of [-1, 1]) if (i !== 3 || s < 0) k.one([s * 0.58 * S, 0.988, (-4.2 + i * 0.98) * S], [0.9, 0.44, 0.46], { m: plastic, skin: SKIN.paint, tint: 0x2d5f9e, full: 0.12, item: `load ${++loads}` }).one([s * 0.58 * S, 1.468, (-4.2 + i * 0.98) * S - 0.18], [0.9, 0.52, 0.1], { m: plastic, skin: SKIN.paint, tint: 0x2d5f9e, full: 0.3, item: `load ${loads}` });
  },
  police: (k, tint = 0x17191c) => vehicle(k, 'police', tint, 2.1, sedan(true)),
  taxi: (k, tint = 0xe0861a) => vehicle(k, 'taxi', tint, 1.9, sedan(false)),
  service: (k, tint = 0xe2e3e0) => vehicle(k, 'service', tint, 5.2, ({ box, wheel, body, dark, pane }) => {
    const bright = { ...body, m: steel, full: 0.2 };
    box([1.2, 2.5], [0.42, 1.2], [-0.93, 0.93], { ...body, slant: [0, 0.1] }); box([-0.1, 1.2], [0.36, 1.22], [-0.93, 0.93]); box([-0.05, 1.35], [1.22, 1.74], [-0.8, 0.8], { ...pane, slant: [0, 0.8] }); box([-0.1, 0.65], [1.74, 1.82], [-0.7, 0.7]); box([-0.06, 0.18], [1.82, 1.94], [-0.52, 0.52], { ...body, m: plastic });
    box([-2.4, -0.2], [0.6, 0.74], [-0.55, 0.55], dark); for (const z of [[-2.4, -1.3], [-1.3, -0.2]]) for (const x of [[-0.94, -0.56], [0.56, 0.94]]) box(z, [0.42, 1.4], x, { ...body, full: 0.12 });
    box([-2.24, -1.94], [1.4, 2.08], [-0.9, -0.62], bright); box([-2.1, -0.7], [2.08, 2.18], [-0.84, -0.68], bright); box([-0.9, -0.62], [1.55, 2.08], [-0.85, -0.67], bright); // the crane
    box([-1.78, -0.9], [0.76, 1.68], [-0.4, 0.4], { ...body, full: 0.1 }); box([-0.68, -0.24], [0.76, 1.72], [0.16, 0.54], { ...body, m: plastic, tint: 0x24507c, full: 0.3 });
    wheel(0.82, 1.7, 0.41, 0.26); wheel(0.74, -1.28, 0.41, 0.46);
    box([2.5, 2.64], [0.36, 0.72], [-0.92, 0.92], { ...body, m: steel, full: 0.3 }); box([-2.64, -2.4], [0.4, 0.56], [-0.8, 0.8], { ...body, m: steel, full: 0.3 });
  }),
  towtruck: (k, tint = 0xe0a010) => vehicle(k, 'towtruck', tint, 6.6, ({ box, wheel, body, dark, pane }) => {
    const frame = { ...dark, m: steel, full: 0.45 };
    box([1.9, 3.4], [0.5, 1.42], [-0.96, 0.96], { ...body, full: 0.12 }); box([1.9, 3.36], [1.42, 2.14], [-0.93, 0.93], { ...pane, slant: [0, 0.35] }); box([1.9, 3.1], [2.14, 2.26], [-0.9, 0.9]); box([2.2, 2.44], [2.26, 2.39], [-0.54, 0.54], { ...body, m: plastic });
    box([-2.95, -0.6], [0.5, 0.92], [-0.64, 0.64], { ...frame, full: 0.25 }); box([-0.6, 1.9], [0.5, 0.92], [-0.5, 0.5], { ...frame, full: 0.35 });
    box([-3.45, -0.9], [0.92, 1.1], [-1.04, 1.04], { ...body, m: steel, full: 0.3 }); box([-0.9, 1.68], [0.92, 1.1], [-1.04, 1.04], { ...body, m: steel, full: 0.3 }); box([1.2, 1.68], [1.1, 1.62], [-1, 1], { ...body, m: steel, full: 0.1 });
    for (const x of [[-1.02, -0.86], [0.86, 1.02]]) box([-0.56, 1.7], [0.38, 0.92], x, { ...body, m: steel, full: 0.12 });
    wheel(0.84, 2.37, 0.37, 0.27); wheel(0.8, -1.23, 0.37, 0.42);
    box([3.4, 3.48], [0.46, 1], [-0.96, 0.96], dark);
  }),
  mail: (k, tint = 0x1b4583, roll = Math.random, empty = false) => {
    const S = GROWN.mail;
    vehicle(k, 'mail', tint, 3.1, ({ box, wheel, body, dark, pane }) => {
      box([1.6, 2.5], [0.4, 1.2], [-0.92, 0.92], { ...body, slant: [0, 0.15] }); box([0.45, 1.6], [0.34, 1.2], [-0.95, 0.95]); box([0.45, 1.8], [1.2, 1.84], [-0.86, 0.86], { ...pane, slant: [0, 0.9] }); box([0.45, 0.9], [1.84, 1.95], [-0.8, 0.8]);
      for (const z of [[-2.48, -1], [-1, 0.45]]) { box(z, [0.34, 0.46], [-0.95, 0.95]); for (const x of [[-0.96, -0.88], [0.88, 0.96]]) box(z, [0.46, 1.86], x); box(z, [1.86, 1.96], [-0.9, 0.9]); }
      box([-2.54, -2.48], [0.46, 1.86], [-0.9, 0.9]);
      wheel(0.8, 1.7, 0.38, 0.26); wheel(0.8, -1.53, 0.38, 0.26);
      box([2.5, 2.67], [0.36, 0.7], [-0.93, 0.93], { ...body, m: steel, tint: 0xd5d7d9, full: 0.3 }); box([-2.67, -2.54], [0.36, 0.52], [-0.9, 0.9], { ...body, m: steel, tint: 0xd5d7d9, full: 0.3 });
    });
    if (!empty) cargo(k, [-2.4 * S, 0.4 * S], 0.46 * S, 1.7 * S, 0.52, roll);
  },
};
/** A sedan, as the police and the taxis have it. bar: with a push bar and lights on the roof. */
function sedan(bar) {
  return ({ box, wheel, body, dark, pane }) => {
    box([-2.5, -1.12], [0.3, 1], [-0.9, 0.9]); box([-1.12, 0.92], [0.22, 1], [-0.9, 0.9]); box([0.92, 2.42], [0.3, 0.92], [-0.9, 0.9], { ...body, slant: [0, 0.2] });
    box([-1.62, -0.25], [1, 1.4], [-0.72, 0.72], { ...pane, slant: [0.6, 0] }); box([-0.25, 1.05], [1, 1.4], [-0.72, 0.72], { ...pane, slant: [0, 0.8] }); box([-1.05, 0.35], [1.4, 1.46], [-0.62, 0.62]);
    if (bar) box([-0.42, -0.16], [1.46, 1.56], [-0.54, 0.54], { ...body, m: plastic }); else box([-0.08, 0.12], [1.46, 1.54], [-0.2, 0.2], { ...body, m: plastic });
    wheel(0.78, 1.5, 0.33, 0.22); wheel(0.78, -1.27, 0.33, 0.22);
    box([2.42, 2.58], [0.28, bar ? 0.72 : 0.6], [-0.86, 0.86], dark); box([-2.58, -2.5], [0.34, 0.66], [-0.86, 0.86], dark);
  };
}
/** How they are named in KINDS of drivers.js: a car comes from the kit itself. */
export const build = (k, name, tint, roll, empty) => (name === 'car' ? k.car(tint) : VEHICLES[name](k, tint, roll, empty));
