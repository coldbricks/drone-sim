// What can be built and smashed, all of it made up for this. Every plan makes a list of blocks with the kit (kit.js).
// pad: how much ground it needs. firm: how strong all its joints are. loose: nothing holds it together but its weight. boom: a block that blows up when it breaks.
import { MADE, SKIN, about, kit, spin, windows } from './kit.js';
import { yaw } from './glue.js';

const { brick, concrete, wood, steel, glass, stone, plaster, sheet, plastic } = MADE;
const paint = (tint, m = steel, more = {}) => ({ m, skin: SKIN.paint, tint, ...more });
const WHITE = 0xbbb8af, SLATE = { m: wood, skin: SKIN.shingles, inner: SKIN.planks, tint: 0x43464c }, FLAT = { m: wood, skin: SKIN.gravel, tint: 0x857f73, out: 2 }, TIN = { m: steel, skin: SKIN.ribs, tint: 0x868e92, firm: 0.12 };
const SIDES = ['front', 'right', 'back', 'left'], each = (f) => Object.fromEntries(SIDES.map((s, i) => [s, f(i)]));

export const PLANS = {
  house: {
    name: 'HOUSE', pad: [15, 13], firm: 0.6, blocks: kit((k) => {
      const w = 11, d = 8, t = 0.25, white = { m: wood, skin: SKIN.siding, inner: SKIN.paint, tint: 0xc6c2b7, innerTint: 0xbcb6a8 }, roof = { ...SLATE, firm: 1.6 };
      for (const [f, y] of [[0, 0.25], [1, 3.1]]) {
        k.walls([0, 0], w, d, y, 2.6, t, [1.1, 0.65], { ...white, sides: {
          front: { holes: f ? windows([[0.9, 1.7], [4.65, 1.7], [8.4, 1.7]], 0.65, 1.3) : [...windows([[0.9, 1.7], [7.6, 2.5, 3]], 0.65, 1.3), { at: 4.8, w: 1.2, y: 0, h: 1.95 }] },
          back: { holes: windows(f ? [[1.2, 1.7], [8, 1.7]] : [[1.2, 1.7], [5, 2.6, 3]], 0.65, 1.3) }, right: { holes: windows([[1.3, 1.5], [4.6, 1.5]], 0.65, 1.3) }, left: { holes: windows([[1.3, 1.5], [4.6, 1.5]], 0.65, 1.3) } } });
        k.fill([-w / 2, y - 0.25, -d / 2], [w / 2, y, d / 2], [1.1, 0.25, 1], f ? { m: wood, skin: SKIN.planks, tint: 0x7d5838, out: 2, inner: SKIN.siding, innerTint: 0xc6c2b7, firm: 1.5 } : { firm: 1.5 });
        k.fill([-0.1, y, -d / 2 + t], [0.1, y + 2.6, d / 2 - 2.2], [0.2, 0.65, 1.1], { m: plaster, skin: SKIN.paint, tint: 0xbcb6a8, shift: true }); // the wall in the middle
      }
      k.fill([-w / 2, 5.7, -d / 2], [w / 2, 5.9, d / 2], [1.1, 0.2, 1], paint(0xbcb6a8, wood, { firm: 1.5 }));
      const rise = 2.9, over = 0.55, half = d / 2, pitch = rise / half;
      for (const x of [-w / 2 + t / 2, 0, w / 2 - t / 2]) k.at([x, 5.9, 0], Math.PI / 2, () => k.trap([0, 0, 0], d, 0, rise, t, 5, 1.1, { ...white, firm: 1.4 })); // the gables, and one in the middle that carries the roof
      for (const s of [0, Math.PI]) k.slope([0, 5.9 - over * pitch + 0.01, (s ? -1 : 1) * (half + over)], [rise + over * pitch, half + over], w + 0.8, 0.14, [1.18, 1], s, roof);
      k.fill([-w / 2 - 0.4, 8.93, -0.13], [w / 2 + 0.4, 9.05, 0.13], [1.18, 0.12, 0.26], { ...roof, tie: true });
      k.fill([w / 2 + 0.02, 0, -1.9], [w / 2 + 0.92, 10, -0.6], [0.45, 0.4, 0.65], { m: brick, skin: SKIN.brick, shift: true });
      k.fill([-1.6, 0, half], [1.6, 0.25, half + 1.6], [1, 0.25, 0.8]); // the porch
      for (const x of [-1.4, 1.4]) k.drums([x, half + 1.4], [[0.13, 0.25], [0.11, 1.6], [0.1, 2.95]], paint(0xc6c2b7, wood));
      k.fill([-1.8, 2.95, half], [1.8, 3.1, half + 1.7], [0.9, 0.15, 0.85], { ...roof, inner: SKIN.paint, innerTint: 0xc6c2b7, firm: 1.5 });
    }),
  },

  tower: {
    name: 'CONTROL TOWER', pad: [22, 18], firm: 0.35, blocks: kit((k) => {
      const c = [0, -1], H = 25.2, shaft = { m: concrete, skin: SKIN.panels, tint: 0xa5a196, shift: false }, frame = paint(0x2f3338, steel, { firm: 0.3 }), inside = (x, z) => { const u = Math.abs(x - c[0]), v = Math.abs(z - c[1]); return Math.max(u, v, (u + v) * 0.7071) < 2.2; };
      k.walls([0, 0], 18, 14, 0, 4.2, 0.3, [1.1, 0.6], { m: brick, skin: SKIN.brick, inner: SKIN.paint, innerTint: 0xb5b0a4, frame, sides: {
        front: { holes: [...windows([[1.2, 3, 3], [13.8, 3, 3]], 1.2, 1.8, { up: 1 }), { at: 7.6, w: 2.8, y: 0, h: 3, pane: 2, up: 2 }] }, right: { holes: windows([[2, 3, 3], [8, 3, 3]], 1.2, 1.8, { up: 1 }) }, left: { holes: windows([[2, 3, 3], [8, 3, 3]], 1.2, 1.8, { up: 1 }) } } });
      for (const x of [-4.6, 4.6]) k.fill([x - 0.12, 0, -6.7], [x + 0.12, 4.2, 6.7], [0.24, 0.6, 1.1], paint(0xb5b0a4, plaster, { shift: true }));
      k.fill([-9, 4.2, -7], [9, 4.5, 7], [1, 0.3, 1], { ...FLAT, m: concrete, inner: SKIN.raw, skip: (x, y, z) => inside(x, z) });
      k.fill([-9, 4.5, 6.75], [9, 4.8, 7], [1.2, 0.3, 0.25], { skin: SKIN.panels, tint: 0xa5a196 }).fill([-9, 4.5, -7], [9, 4.8, -6.75], [1.2, 0.3, 0.25], { skin: SKIN.panels, tint: 0xa5a196 });
      k.faceted(c, [2.6, 0], [2.6, H], 8, 3, 0.35, 28, { ...shaft, skip: (s, u, y) => s === 0 && Math.abs(u) < 0.3 && y % 4.5 > 1.8 && y % 4.5 < 3.6 && y > 6 });
      for (let y = 4.5; y < H; y += 4.5) k.faceted(c, [2.27, y], [0, y], 8, 2, 0.25, 2);
      for (let y = 6.3; y < H - 3; y += 4.5) k.one([0, y + 0.9, 1.42], [0.76, 1.8, 0.04], { m: glass, tie: true });
      k.faceted(c, [2.6, H], [4.3, H + 1.8], 8, 3, 0.5, 2, shaft); // wider and wider under the cab
      const y = H + 1.8, trim = paint(WHITE, steel, { firm: 1.6 }), dark = paint(0x24282c, steel, { firm: 1.6 });
      k.faceted(c, [4.3, y + 0.3], [0, y + 0.3], 8, 3, 0.3, 4, { firm: 1.6 });
      k.faceted(c, [4.28, y + 0.3], [4.28, y + 1.3], 8, 3, 0.07, 1, { ...trim, tint: 0x8a8c8a });
      k.faceted(c, [3.2, y + 0.3], [3.2, y + 1.2], 8, 2, 0.16, 1, { ...trim, m: wood });
      k.faceted(c, [3.2, y + 1.2], [3.95, y + 3.5], 8, 2, 0.05, 1, { m: glass });
      for (let s = 0; s < 8; s++) { const e = Math.PI / 4 * s + Math.PI / 8, r = 3.2 / Math.cos(Math.PI / 8) - 0.05, r2 = r + 0.81; k.strut([c[0] + r * Math.sin(e), y + 1.2, c[1] + r * Math.cos(e)], [c[0] + r2 * Math.sin(e), y + 3.5, c[1] + r2 * Math.cos(e)], 0.13, dark); }
      for (const [x, z] of [[-1.2, 0.6], [0, 0.9], [1.2, 0.6]]) k.one([x, y + 0.72, z + c[1] + 0.9], [0.9, 0.85, 0.6], paint(0x3c4247, wood, { firm: 0.4 })); // the desks
      k.faceted(c, [4.5, y + 3.85], [0, y + 3.85], 8, 3, 0.35, 4, { m: wood, skin: SKIN.gravel, tint: 0x8a867c, inner: SKIN.paint, innerTint: 0x24282c, firm: 2.5 });
      k.lathe([0.4, c[1] - 0.6], [[1.05, y + 3.85], [1.35, y + 4.55], [1.2, y + 5.3], [0.7, y + 5.85], [0.07, y + 6.05]], 10, 0.12, paint(WHITE, wood)); // the radar under its dome
      for (const [x, z, h] of [[-2.6, -2.8, 4.2], [2.6, -3, 3], [2.9, 0.9, 2.2], [-2.8, 0.7, 2.6]]) for (let i = 0, n = Math.ceil(h / 1.5); i < n; i++) k.one([x, y + 3.85 + h * (i + 0.5) / n, z], [0.1, h / n, 0.1], paint(0x85888a, steel, { round: true, tie: true, firm: 1.6 }));
    }),
  },

  highrise: {
    name: 'HIGH-RISE', pad: [19, 19], firm: 0.08, blocks: kit((k) => {
      const w = 15, H = 3.2, floors = 18, c = w / 2, gray = { m: concrete, skin: SKIN.panels, tint: 0xaaa69c };
      for (let f = 0; f < floors; f++) {
        const y = f * H, inner = 2.4;
        for (const x of [-6, -2, 2, 6]) for (const z of [-6, -2, 2, 6]) if (Math.max(Math.abs(x), Math.abs(z)) > 3) k.fill([x - 0.32, y, z - 0.32], [x + 0.32, y + H - 0.3, z + 0.32], [0.64, 0.98, 0.64], { firm: 1.2 });
        k.walls([0, 0], 2 * inner, 2 * inner, y, H - 0.3, 0.3, [1.2, 0.97], { m: concrete, sides: { front: { holes: [{ at: 1.8, w: 1.2, y: 0, h: 1.94 }] } } }); // stairs and elevators
        k.fill([-c + 0.3, y + H - 0.3, -c + 0.3], [c - 0.3, y + H, c - 0.3], [1.2, 0.3, 1.2]);
        if (!f) k.walls([0, 0], w, w, 0, H, 0.3, [1.25, 0.8], { ...gray, tint: 0x6f7479, sides: each(() => ({ holes: windows([[1.25, 3.75, 3], [6.2, 2.5, 2], [9.9, 3.75, 3]], 0, 2.4, { up: 1 }) })) });
        else k.walls([0, 0], w, w, y, H, 0.3, [1.25, 0.8], { ...gray, frame: paint(0x33383d, steel, { firm: 0.2 }), sides: each((i) => ({ holes: windows(Array.from({ length: 5 }, (_, j) => [(i % 2 ? 0.2 : 0.5) + j * 2.9, 2.5, 2]), 0.8, 1.6, { up: 1 }) })) });
      }
      const top = floors * H;
      k.walls([0, 0], w, w, top, 0.9, 0.3, [1.25, 0.45], gray);
      k.walls([-1, -1], 6, 5, top, 2.4, 0.3, [1, 0.8], { ...gray, tint: 0x8d9298 }).fill([-4, top + 2.4, -3.5], [2, top + 2.65, 1.5], [1, 0.25, 1], { ...FLAT, m: concrete });
      for (const [x, z] of [[4.4, 3.6], [4.4, 0.8]]) k.fill([x - 0.9, top, z - 0.9], [x + 0.9, top + 1.2, z + 0.9], [0.9, 1.2, 0.9], paint(0x8a9094, sheet)).one([x, top + 1.32, z], [1.4, 0.24, 1.4], paint(0x33383d, sheet, { round: true })); // the air conditioning
    }),
  },

  castle: {
    name: 'CASTLE', pad: [36, 36], firm: 0.6, blocks: kit((k) => {
      const w = 13, rock = { m: stone, skin: SKIN.ashlar, tint: 0x9d937f }, dark = { ...rock, tint: 0x887f6d }, floor = { m: wood, skin: SKIN.planks, tint: 0x5d4731, firm: 4 }, roof = { m: wood, skin: SKIN.shingles, inner: SKIN.planks, tint: 0x2f4256, firm: 2 };
      const teeth = (from, to, y, t, inward, gate) => { // what one can hide behind
        const l = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.floor(l / 1.5), ux = (to[0] - from[0]) / l, uz = (to[1] - from[1]) / l;
        for (let i = 0; i < n; i++) { const s = (i + 0.5) * l / n; if (gate && Math.abs(from[0] + ux * s) < 4.6) continue; k.one([from[0] + ux * s + inward[0] * t / 2, y + 0.45, from[1] + uz * s + inward[1] * t / 2], [Math.abs(ux) > 0.5 ? 0.8 : t, 0.9, Math.abs(ux) > 0.5 ? t : 0.8], dark); }
      };
      for (const [a, b, inward, front] of [[[-w, w], [w, w], [0, -1], true], [[w, w], [w, -w], [-1, 0]], [[w, -w], [-w, -w], [0, 1]], [[-w, -w], [-w, w], [1, 0]]]) {
        const ux = Math.sign(b[0] - a[0]), uz = Math.sign(b[1] - a[1]), p = [a[0] + ux * 2.4, a[1] + uz * 2.4], q = [b[0] - ux * 2.4, b[1] - uz * 2.4];
        k.wall(p, q, 0, 6.3, 1.2, [1.3, 0.7], { ...rock, holes: front ? [{ at: 8.8, w: 3.6, y: 0, h: 4.2 }] : [] });
        teeth(p, q, 6.3, 0.5, inward, front);
      }
      for (const x of [-1, 1]) for (const z of [-1, 1]) { // the round towers
        k.round([x * w, z * w], [3, 0], [3, 9.8], 14, 0.9, 14, { ...rock, skip: (b, y) => y > 5 && y < 6.6 && Math.abs(Math.abs(b) - (z > 0 ? 0 : Math.PI)) < 0.2 });
        k.disc([x * w, z * w], 2.5, 9.8, 0.3, { ...floor, firm: 2 }).round([x * w, z * w], [3.3, 9.8], [3.3, 10.75], 14, 0.45, 1, dark);
        k.round([x * w, z * w], [3.72, 10.4], [0.16, 16.6], 14, 0.16, 6, roof).drums([x * w, z * w], [[0.16, 16.4], [0.05, 17.6]], paint(0x8a6a2f, steel, { tie: true }));
      }
      for (const x of [-1, 1]) k.fill([x * 3 - 1.1, 0, w - 0.3], [x * 3 + 1.1, 8.4, w + 1.7], [1.1, 0.7, 1], { ...rock, shift: true }); // the gate
      k.fill([-4.1, 8.4, w - 0.3], [4.1, 9.1, w + 1.7], [1.02, 0.7, 1], { ...dark, firm: 3 }).fill([-1.9, 4.2, w - 0.1], [1.9, 4.9, w + 1.1], [0.95, 0.7, 1.2], { ...rock, firm: 4 });
      k.fill([-1.9, 0, w - 0.05], [1.9, 4.2, w + 0.15], [0.63, 1.05, 0.2], { m: wood, skin: SKIN.planks, tint: 0x4a3724 });
      for (let i = 0; i < 5; i++) k.one([-3.4 + 1.7 * i, 9.55, w + 1.45], [0.8, 0.9, 0.5], dark);
      const slits = { holes: [{ at: 3.2, w: 0.7, y: 7, h: 1.4 }] };
      k.walls([0, -3], 9, 9, 0, 14, 1, [1.3, 0.7], { ...rock, sides: { front: { holes: [{ at: 3.8, w: 1.4, y: 0, h: 2.8 }, { at: 1.8, w: 0.7, y: 7, h: 1.4 }, { at: 6.5, w: 0.7, y: 7, h: 1.4 }] }, right: slits, left: slits } });
      for (const y of [4.6, 9.2, 13.7]) k.fill([-3.5, y, -6.5], [3.5, y + 0.3, 0.5], [1, 0.3, 1], floor);
      for (const [a, b, inward] of [[[-4.5, 1.5], [4.5, 1.5], [0, -1]], [[4.5, 1.5], [4.5, -7.5], [-1, 0]], [[4.5, -7.5], [-4.5, -7.5], [0, 1]], [[-4.5, -7.5], [-4.5, 1.5], [1, 0]]]) teeth(a, b, 14, 0.5, inward);
      for (let j = 0; j < 3; j++) k.one([0, 14.8 + 1.6 * j, -3], [0.16, 1.6, 0.16], paint(0x6a5a45, wood, { round: true, tie: !j, firm: 8 }));
      k.one([0.95, 18, -3], [1.7, 1, 0.05], paint(0x9c1f1a, wood, { tie: true, firm: 6 }));
    }),
  },

  water: {
    name: 'WATER TOWER', pad: [14, 14], firm: 0.5, blocks: kit((k) => {
      const n = 6, H = 18.4, leg = paint(0x9fb0b4), thin = paint(0x7f9095), at = (i, y) => { const a = 2 * Math.PI * i / n, r = 6.1 - 0.85 * y / H; return [r * Math.sin(a), y, r * Math.cos(a)]; };
      for (let i = 0; i < n; i++) {
        k.one([at(i, 0)[0], 0.25, at(i, 0)[2]], [1.2, 0.5, 1.2], { firm: 4 }).strut(at(i, 0.5), at(i, H), 0.4, { ...leg, cut: 1.7, firm: 1.5 });
        for (const [y0, y1] of [[1, 9], [9, 17.2]]) k.strut(at(i, y1), at((i + 1) % n, y1), 0.2, leg).strut(at(i, y0), at((i + 1) % n, y1), 0.1, thin).strut(at((i + 1) % n, y0), at(i, y1), 0.1, thin);
      }
      k.drums([0, 0], Array.from({ length: 10 }, (_, j) => [0.55, 1.65 * j]), { ...leg, firm: 1.5 });
      const tank = { m: steel, skin: SKIN.tank, tint: 0xa9babd, innerTint: 0x16324a, firm: 1.2 };
      k.lathe([0, 0], [[0.55, 14.85], [2.1, 15.4]], 10, 0.14, tank).lathe([0, 0], [[2.1, 15.4], [3.8, 16.6], [4.9, 18.2], [5.25, 20], [5.05, 21.8], [4.1, 23.4], [2.5, 24.5]], 20, 0.14, tank).lathe([0, 0], [[2.5, 24.5], [0.5, 25]], 10, 0.14, tank).drums([0, 0], [[0.5, 24.95], [0.42, 25.5]], { ...thin, tie: true });
      k.round([0, 0], [6.1, 18.5], [5.05, 18.5], 24, 0.08, 1, thin).round([0, 0], [6.1, 18.5], [6.1, 19.4], 24, 0.05, 1, thin); // where one can walk around it
    }),
  },

  gas: {
    name: 'GAS STATION', pad: [26, 22], firm: 0.7, blocks: kit((k) => {
      const red = paint(0xa3221b, steel, { firm: 0.4 }), white = { ...red, tint: WHITE };
      k.at([0, 0, -6], 0, () => { // the shop
        k.walls([0, 0], 13, 7, 0, 3.5, 0.25, [1.05, 0.5], { m: brick, skin: SKIN.brick, inner: SKIN.paint, innerTint: 0xbcb6a8, frame: paint(0x33383d, steel, { firm: 0.3 }), sides: {
          front: { holes: [{ at: 0.8, w: 4.4, y: 0.5, h: 2.5, pane: 3, up: 1 }, { at: 5.7, w: 1.6, y: 0, h: 2.5, pane: 1, up: 2 }, { at: 7.8, w: 4.4, y: 0.5, h: 2.5, pane: 3, up: 1 }] }, right: { holes: windows([[2, 2.4, 2]], 1, 1.5, { up: 1 }) } } });
        k.fill([-6.9, 3.5, -3.9], [6.9, 3.75, 3.9], [1.06, 0.25, 1.1], { ...FLAT, inner: SKIN.paint, innerTint: 0xa3221b, firm: 2 });
        k.fill([-6.9, 3.75, 3.6], [6.9, 4.7, 3.9], [1.38, 0.95, 0.3], paint(0xa3221b, wood, { firm: 1.4 }));
        k.one([0, 4.23, 3.94], [2.6, 0.7, 0.06], { m: steel, skin: SKIN.sign, tint: 3, innerTint: 0xa3221b, out: 4, tie: true });
        for (const x of [-3.5, -1, 1.5, 4]) for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) k.one([x, 0.3 + 0.6 * i, -1.6 + 1.1 * j], [0.5, 0.6, 1.05], paint([0xb04c37, 0xc0923a, 0x4f7f8c, 0x6b8f4e][(i + j + Math.round(x)) & 3], plastic, { firm: 0.1 })); // shelves
      });
      for (const x of [-5.2, 5.2]) for (const z of [3, 6.4]) k.drums([x, z], [0, 1.2, 2.4, 3.6, 4.8].map((y) => [0.2, y]), { ...white, firm: 1.2 }); // the roof over the pumps
      k.fill([-7.8, 4.8, 0.6], [7.8, 5.05, 8.8], [1.3, 0.25, 1.17], { ...FLAT, tint: 0x8f8b81, inner: SKIN.paint, innerTint: WHITE, firm: 2.5 });
      k.walls([0, 4.7], 15.6, 8.2, 5.05, 0.75, 0.12, [1.3, 0.75], { ...red, m: wood, firm: 1.4 });
      for (const x of [-3.2, 0, 3.2]) { k.fill([x - 0.5, 0, 3.1], [x + 0.5, 0.18, 6.3], [1, 0.18, 1.07]); for (const z of [3.8, 5.6]) k.one([x, 0.63, z], [0.6, 0.9, 0.5], { ...red, boom: true, firm: 0.6 }).one([x, 1.38, z], [0.6, 0.6, 0.5], { ...white, boom: true, firm: 0.6 }); }
      k.drums([10.5, 7.5], [0, 1.2, 2.4, 3.6, 4.8, 6].map((y) => [0.2, y]), { ...white, firm: 2 }).one([10.5, 7, 7.5], [2.6, 2, 0.3], { m: steel, skin: SKIN.sign, tint: 0, innerTint: 0xa3221b, out: 4, firm: 2 });
      k.at([-1.6, 0, 4.8], 0, () => k.car(0x24507c)).at([4.9, 0, -0.6], 1.45, () => k.car(0xaaa69c)).at([-9.6, 0, -3], 0.1, () => k.car(0x7d2b24));
    }),
  },

  garage: {
    name: 'PARKING GARAGE', pad: [32, 20], firm: 0.09, blocks: kit((k) => {
      const X = 14, Z = 8, H = 3.1, n = 5, tints = [0x9c2f25, 0x24507c, 0xaaa69c, 0x33383d, 0x5b7049, 0xa67a30, 0x7a8086], rail = { skin: SKIN.panels, tint: 0x9e9a90 };
      for (let f = 0; f < n; f++) {
        const y = f * H;
        if (f) k.fill([-X, y - 0.3, -Z], [X, y, Z], [1.17, 0.3, 1.14], { firm: 3 }).walls([0, 0], 2 * X, 2 * Z, y, 1, 0.18, [1.17, 1], rail);
        if (f < n - 1) for (const x of [-13.65, -9.1, -4.55, 0, 4.55, 9.1, 13.65]) for (const z of [-Z + 0.35, -2.55, 2.55, Z - 0.35]) k.fill([x - 0.3, y, z - 0.3], [x + 0.3, y + H - 0.3, z + 0.3], [0.6, 0.93, 0.6], { firm: 1.5 });
        for (let i = 0; i < 12; i++) for (const s of [-1, 1]) if ((i * 7 + f * 5 + (s > 0 ? 3 : 0)) % 9 < 4) k.at([-11.375 + 4.55 * Math.floor(i / 2) + (i % 2 ? 0.99 : -0.99), y, s * 5.1], s > 0 ? Math.PI : 0, () => k.car(tints[(i * 3 + f + (s > 0 ? 2 : 0)) % 7]));
      }
      k.one([X + 0.14, 7.6, 5.5], [0.25, 2.4, 2.4], { m: sheet, skin: SKIN.sign, tint: 2, innerTint: 0x1b4583, out: 0, tie: true });
    }),
  },

  overpass: {
    name: 'OVERPASS', pad: [48, 15], firm: 0.14, blocks: kit((k) => {
      const X = 23, y = 6.2;
      for (const x of [-X + 1, -7.4, 7.4, X - 1]) { for (const z of [-3.6, 0, 3.6]) k.drums([x, z], Array.from({ length: 6 }, (_, j) => [0.45, (y - 1.4) * j / 5]), { firm: 1.5 }); k.fill([x - 0.6, y - 1.4, -5], [x + 0.6, y - 0.6, 5], [1.2, 0.8, 1.11], { firm: 3 }); }
      for (const z of [-4.2, -2.1, 0, 2.1, 4.2]) k.fill([-X, y - 0.6, z - 0.25], [X, y, z + 0.25], [1.53, 0.6, 0.5], paint(0x41594a, steel, { firm: 1.2 }));
      k.fill([-X, y, -5.4], [X, y + 0.28, 5.4], [1.15, 0.28, 1.08], { out: 2, skin: SKIN.gravel, tint: 0x45474a, inner: SKIN.raw, firm: 1.5 });
      for (const z of [-5.25, 5.25, 0]) k.fill([-X, y + 0.28, z - 0.15], [X, y + 1.1, z + 0.15], [1.53, 0.82, 0.3], { firm: 1 });
      [[-17, 2.4, 0x9c2f25], [-8, 2.6, 0x24507c], [6, 2.4, 0xaaa69c], [16, 2.6, 0x33383d], [-13, -2.6, 0x5b7049], [1, -2.4, 0xa67a30]].forEach(([x, z, c]) => k.at([x, y + 0.28, z], z > 0 ? Math.PI / 2 : -Math.PI / 2, () => k.car(c)));
      k.at([11, y + 0.28, -2.6], -Math.PI / 2, () => { // a truck
        const q = yaw(-Math.PI / 2), cab = { q, m: sheet, skin: SKIN.paint, tint: 0xa3221b, tie: true };
        k.fill([-1.2, 0.95, -5], [1.2, 3.75, 1.4], [1.2, 0.93, 1.07], paint(WHITE, sheet, { firm: 1.2 })).fill([-1.1, 0.75, -5], [1.1, 0.95, 4.2], [1.1, 0.2, 1.5], paint(0x24272b, steel, { firm: 1 }));
        k.one([0, 1.5, 3], [2.2, 1.1, 2.2], { ...cab, slant: [0, 0.12] }).one([0, 2.4, 2.75], [1.6, 0.7, 2.1], { q, m: glass, tint: 0x0a0d0f, full: 0.08, tie: true, firm: 4, slant: [0, 0.35] }).one([0, 2.8, 2.6], [1.3, 0.12, 2.1], cab);
        for (const x of [-0.95, 0.95]) for (const z of [-4.2, -3.1, 3.2]) k.one([x, 0.48, z], [0.96, 0.3, 0.96], paint(0x101214, plastic, { round: true, tie: true, q: about(0, 0, 1, Math.PI / 2) }));
      });
      k.fill([-7.7, y + 1.1, -5.4], [-7.4, y + 5.6, -5.1], [0.3, 1.5, 0.3], paint(0x85888a, steel, { firm: 4 })).one([-7.55, y + 4.75, -3.95], [0.12, 1.5, 2.3], { m: plastic, skin: SKIN.sign, tint: 5, innerTint: 0x0f5230, out: 0, tie: true, firm: 4 });
    }),
  },

  ferris: {
    name: 'FERRIS WHEEL', pad: [20, 13], firm: 1, blocks: kit((k) => { // its axle only lies in its forks: hit it well and it rolls away
      const R = 10.5, Y = 12.4, n = 24, w = 1.5, bar = paint(WHITE), hues = [0x9c2f25, 0xa67a30, 0x2f6b4f, 0x24507c, 0x6d3f7a, 0x2b7f86], on = (a, r, z) => [r * Math.sin(a), Y + r * Math.cos(a), z];
      for (const z of [-w, w]) {
        for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n, l = 2 * R * Math.tan(Math.PI / n); k.one(on(a, R, z), [l, 0.42, 0.3], { ...bar, tint: hues[(i >> 1) % 6], q: about(0, 0, 1, -a), tie: true, firm: 3 }); }
        for (let i = 0; i < 12; i++) { const a = 2 * Math.PI * i / 12; k.strut(on(a, 0.9, z), on(a, R - 0.2, z), 0.16, { ...bar, firm: 2 }).strut(on(a, 0.62 * R, z), on(a + Math.PI / 6, 0.62 * R, z), 0.1, bar); }
        k.one([0, Y, z], [2, 0.36, 2], { ...bar, tint: 0x33383d, round: true, tie: true, firm: 4, q: about(1, 0, 0, Math.PI / 2) });
        const o = Math.sign(z), out = z + o * 0.75; // the legs, with a fork on top
        for (const x of [-1, 1]) k.strut([x * 6.4, 0.5, out + o * 1.6], [x * 0.55, Y - 0.55, out], 0.42, { ...bar, tint: 0x24507c, cut: 1.9, firm: 2 }).one([x * 6.4, 0.25, out + o * 1.6], [1.2, 0.5, 1.2], { firm: 4 }).one([x * 0.5, Y, out], [0.3, 1, 0.4], { ...bar, tint: 0x24507c, tie: true });
        k.one([0, Y - 0.65, out], [1.4, 0.3, 0.5], { ...bar, tint: 0x24507c, tie: true, firm: 2 }).strut([-4.3, 4.6, out + o * 1.05], [4.3, 4.6, out + o * 1.05], 0.26, { ...bar, tint: 0x24507c });
      }
      for (let z = -2; z <= 2; z++) k.one([0, Y, z * 0.98], [0.6, 0.98, 0.6], { ...bar, tint: 0x33383d, round: true, firm: z % 2 ? 4 : 1, q: about(1, 0, 0, Math.PI / 2), free: true });
      for (let i = 0; i < 12; i++) { const a = 2 * Math.PI * i / 12, [x, y] = on(a, R, 0), c = hues[i % 6]; k.one([x, y, 0], [0.16, 0.16, 2.8], { ...bar, tie: true, firm: 2 }).one([x, y - 0.55, 0], [0.12, 0.95, 0.12], { ...bar, tie: true }).one([x, y - 1.4, 0], [1.3, 0.75, 1.6], paint(c, sheet, { tie: true })).one([x, y - 0.42, 0], [1.5, 0.08, 1.7], paint(c, sheet, { tie: true })); }
    }),
  },

  lighthouse: {
    name: 'LIGHTHOUSE', pad: [13, 13], firm: 0.25, blocks: kit((k) => {
      const H = 19.6, black = paint(0x1c1f22);
      k.round([0, 0], [3.4, 0], [2.15, H], 16, 0.55, 28, { m: brick, skin: SKIN.bands, tint: 0x9a1e17, inner: SKIN.brick, flush: 3, skip: (b, y) => Math.abs(b) < 0.1 && (y < 2 || (y % 5.6 > 3.5 && y % 5.6 < 4.9)) });
      k.one([0, 1.03, 3.02], [1.1, 2.06, 0.1], { m: wood, skin: SKIN.planks, tint: 0x2e4a50 });
      for (const y of [5.6, 11.2, 16.8]) k.disc([0, 0], 3.4 - 1.25 * y / H - 0.5, y, 0.2, { m: wood, skin: SKIN.planks, tint: 0x6a4e32 });
      k.round([0, 0], [2.15, H - 0.9], [3.1, H], 16, 0.3, 1, { firm: 2 }).disc([0, 0], 3.1, H + 0.25, 0.25, { firm: 2 }).round([0, 0], [3.05, H + 0.25], [3.05, H + 1.25], 16, 0.06, 1, { ...black, firm: 1.2 });
      k.round([0, 0], [1.75, H + 0.25], [1.75, H + 0.85], 10, 0.2, 1, paint(WHITE, brick)).faceted([0, 0], [1.66, H + 0.85], [1.66, H + 3], 10, 1, 0.04, 1, { m: glass });
      for (let i = 0; i < 10; i++) { const e = 2 * Math.PI * (i + 0.5) / 10; k.strut([1.72 * Math.sin(e), H + 0.85, 1.72 * Math.cos(e)], [1.72 * Math.sin(e), H + 3, 1.72 * Math.cos(e)], 0.09, { ...black, firm: 2 }); }
      k.drums([0, 0], [[0.45, H + 0.25], [0.45, H + 1.2], [0.62, H + 1.6], [0.45, H + 2.2]], paint(0xd9b85e));
      k.disc([0, 0], 1.95, H + 3.14, 0.14, { ...black, m: wood, firm: 2 }).lathe([0, 0], [[2.1, H + 3.1], [1.75, H + 3.8], [1, H + 4.45], [0.22, H + 4.75]], 10, 0.1, paint(0x7d1f17, wood, { firm: 2 })).drums([0, 0], [[0.22, H + 4.7], [0.06, H + 5.5]], { ...black, tie: true });
    }),
  },

  chimney: {
    name: 'SMOKESTACK', pad: [10, 10], firm: 0.5, blocks: kit((k) => {
      const r = (y) => 2.6 - 0.0326 * y, part = (y0, y1, t, tint) => k.round([0, 0], [r(y0), y0], [r(y1), y1], 18, t, Math.round((y1 - y0) / 0.42), { m: brick, skin: SKIN.brick, tint });
      part(0, 8.4, 0.62, 0);
      part(8.4, 30.24, 0.46, 0);
      part(30.24, 33.6, 0.46, 0xa9a298);
      k.round([0, 0], [r(33.6), 33.6], [1.75, 34.86], 18, 0.46, 3, { m: brick, skin: SKIN.brick }).round([0, 0], [1.75, 34.86], [1.75, 35.28], 18, 0.5, 1, { m: concrete });
      for (const y of [10, 20, 29]) k.round([0, 0], [r(y) + 0.07, y], [r(y) + 0.07, y + 0.3], 18, 0.08, 1, paint(0x3a3d40, steel, { firm: 0.1 }));
    }),
  },

  church: {
    name: 'CHURCH', pad: [15, 28], firm: 0.5, blocks: kit((k) => {
      const w = 9, l = 16, z0 = -3, t = 0.24, white = { m: wood, skin: SKIN.siding, inner: SKIN.paint, tint: 0xc9c6bd, innerTint: 0xb9b3a4 }, rock = { m: stone, skin: SKIN.ashlar, tint: 0x8d8574 }, tall = [1.6, 5, 8.4, 11.8].map((at) => ({ at, w: 1.2, y: 1.3, h: 3.25, pane: 1, up: 3 })), roof = { ...SLATE, firm: 1.6 };
      k.fill([-w / 2, 0, z0 - l / 2], [w / 2, 0.4, z0 + l / 2], [1.12, 0.4, 1], rock);
      k.walls([0, z0], w, l, 0.4, 5.85, t, [1.1, 0.65], { ...white, sides: { right: { holes: tall }, left: { holes: tall }, front: { holes: [{ at: 3.7, w: 1.6, y: 0, h: 2.6 }] } } });
      for (let i = 0; i < 5; i++) for (const x of [-2.1, 2.1]) k.one([x, 0.7, z0 - 4.5 + 2 * i], [2.6, 0.6, 0.6], { m: wood, skin: SKIN.planks, tint: 0x5d4731, firm: 0.2 }); // the pews
      for (const z of [z0 - l / 2 + t / 2, z0 - 2.6, z0 + 2.6, z0 + l / 2 - t / 2]) k.trap([0, 6.25, z], w, 0, 4.6, t, 7, 1.1, { ...white, firm: 1.4 });
      for (const s of [Math.PI / 2, -Math.PI / 2]) k.slope([Math.sign(s) * (w / 2 + 0.45), 6.25 - 0.45 * 4.6 / 4.5 + 0.01, z0], [4.6 * (w / 2 + 0.45) / (w / 2), w / 2 + 0.45], l + 0.7, 0.14, [1.1, 1], s, roof);
      k.fill([-0.13, 10.95, z0 - l / 2 - 0.35], [0.13, 11.07, z0 + l / 2], [0.26, 0.12, 1.1], { ...roof, tie: true });
      const c = [0, z0 + l / 2 + 2.05], s = 4, opening = { holes: [{ at: 1.2, w: 1.1, y: 5.2, h: 1.95, pane: 1, up: 2 }] }; // the steeple in front
      k.fill([-2.1, 0, c[1] - 1.9], [2.1, 0.4, c[1] + 2.2], [1.05, 0.4, 1.02], rock).fill([-1.2, 0, c[1] + 2.2], [1.2, 0.2, c[1] + 2.9], [1.2, 0.2, 0.7], rock);
      k.walls(c, s, s, 0.4, 13.65, t, [1, 0.65], { ...white, sides: { front: { holes: [{ at: 1.2, w: 1.6, y: 0, h: 2.6 }, { at: 1.4, w: 1.2, y: 5.2, h: 1.95, pane: 1, up: 2 }] }, right: opening, left: opening } });
      for (const y of [4.4, 9.2]) k.fill([-1.76, y, c[1] - 1.76], [1.76, y + 0.2, c[1] + 1.76], [0.88, 0.2, 0.88], { m: wood, skin: SKIN.planks, tint: 0x6a4e32 });
      const trim = paint(0xc9c6bd, wood);
      k.fill([-2.2, 14.05, c[1] - 2.2], [2.2, 14.3, c[1] + 2.2], [1.1, 0.25, 1.1], { ...trim, firm: 1.6 });
      for (const x of [-1.45, 1.45]) for (const z of [-1.45, 1.45]) k.fill([x - 0.2, 14.3, c[1] + z - 0.2], [x + 0.2, 16.7, c[1] + z + 0.2], [0.4, 0.8, 0.4], { ...trim, firm: 2 });
      k.drums(c, [[0.55, 15], [0.42, 15.2], [0.34, 15.7], [0.18, 15.95]], paint(0x8a6a2f, wood, { firm: 2 })).one([0, 16.33, c[1]], [0.2, 0.76, 0.2], paint(0x2a2d30, wood, { firm: 2 })); // the bell
      k.fill([-2, 16.7, c[1] - 2], [2, 16.95, c[1] + 2], [1, 0.25, 1], { ...trim, firm: 2 });
      k.faceted(c, [1.95, 16.95], [0.05, 25.7], 4, 3, 0.14, 9, { ...roof, firm: 1.4 });
      k.strut([0, 25.5, c[1]], [0, 27.2, c[1]], 0.1, paint(0xa8842f)).strut([-0.45, 26.6, c[1]], [0.45, 26.6, c[1]], 0.1, paint(0xa8842f));
    }),
  },

  barn: {
    name: 'BARN AND SILO', pad: [24, 22], firm: 0.45, blocks: kit((k) => {
      const w = 10.4, l = 16, x0 = -2.4, t = 0.2, red = { m: wood, skin: SKIN.siding, inner: SKIN.planks, tint: 0x7c241a, innerTint: 0x7f6445 }, bays = { holes: windows([[2.2, 1.2], [7.2, 1.2], [12.2, 1.2]], 1.4, 1.4, { up: 1 }) }, door = { holes: [{ at: 3.5, w: 3.4, y: 0, h: 3.5 }] }, white = paint(WHITE, wood);
      k.at([x0, 0, 0], 0, () => {
        k.walls([0, 0], w, l, 0, 4.2, t, [1.1, 0.7], { ...red, sides: { front: door, back: door, right: bays, left: bays } });
        for (const x of [-1.75, 1.75]) k.fill([x + Math.sign(x) * 0.95 - 0.9, 0.05, l / 2 + 0.03], [x + Math.sign(x) * 0.95 + 0.9, 3.35, l / 2 + 0.13], [1.8, 1.65, 0.1], { ...red, tie: true, firm: 0.4 }).strut([x + Math.sign(x) * 0.1, 0.2, l / 2 + 0.16], [x + Math.sign(x) * 1.8, 3.2, l / 2 + 0.16], 0.1, { ...white, tie: true }); // the doors stand open
        k.fill([-w / 2 + t, 3.4, -l / 2 + t], [w / 2 - t, 3.6, l / 2 - t], [1, 0.2, 1.1], { m: wood, skin: SKIN.planks, tint: 0x7f6445, firm: 1.4, skip: (x, y, z) => Math.abs(z) < 2.4 && Math.abs(x) < 3 });
        for (const z of [-5, 0, 5]) for (const x of [-1.9, 1.9]) k.fill([x - 0.15, 0, z - 0.15], [x + 0.15, 3.4, z + 0.15], [0.3, 1.13, 0.3], { m: wood, skin: SKIN.planks, tint: 0x5d4731, firm: 1.4 });
        for (const z of [-l / 2 + t / 2, -l / 6, l / 6, l / 2 - t / 2]) k.trap([0, 4.2, z], w, w - 3.9, 2.6, t, 4, 1.1, { ...red, firm: 1.4 }).trap([0, 6.8, z], w - 3.9, 0, 1.9, t, 3, 1.1, { ...red, firm: 1.4 }); // the ends, and two frames in between: steep at first, then flat
        for (const s of [Math.PI / 2, -Math.PI / 2]) { const e = Math.sign(s); k.slope([e * (w / 2 + 0.3), 3.81, 0], [3, 2.25], l + 0.8, 0.1, [1.12, 0.95], s, TIN).slope([e * (w / 2 - 1.95), 6.81, 0], [1.9, w / 2 - 1.95], l + 0.8, 0.1, [1.12, 0.95], s, TIN); }
        k.fill([-0.2, 8.72, -l / 2 - 0.4], [0.2, 8.84, l / 2 + 0.4], [0.4, 0.12, 1.4], { ...TIN, tie: true });
      });
      k.round([7.4, -4], [2.2, 0], [2.2, 12.6], 12, 0.22, 14, { m: concrete, skin: SKIN.raw }).lathe([7.4, -4], [[2.3, 12.55], [2.05, 13.4], [1.4, 14.1], [0.5, 14.5]], 12, 0.1, TIN).drums([7.4, -4], [[0.5, 14.45], [0.45, 14.9]], { ...TIN, tie: true });
      for (let i = 0; i < 9; i++) k.one([4.8 + 1.3 * (i % 3), 0.6 + 1.2 * Math.floor(i / 6), 4.2 + 1.35 * (Math.floor(i / 3) % 2)], [1.2, 1.2, 1.2], { m: plastic, skin: SKIN.gravel, tint: 0x9c823f, round: true, firm: 0 }); // bales of hay
    }),
  },

  mast: {
    name: 'RADIO TOWER', pad: [13, 13], firm: 0.45, blocks: kit((k) => {
      const legs = [[1, 1], [1, -1], [-1, -1], [-1, 1]], n = 13, H = 4.2, red = { skin: SKIN.bands }, half = (y) => 3.6 * (1 - y / (n * H)) + 0.55, at = ([x, z], y) => [x * half(y), y, z * half(y)], gray = paint(0x85888a);
      for (const [x, z] of legs) k.one([x * 4.15, 0.3, z * 4.15], [1.3, 0.6, 1.3], { firm: 4 });
      for (let j = 0; j < n; j++) {
        const y0 = j * H + 0.6, y1 = y0 + H, thick = 0.3 - 0.012 * j;
        for (let i = 0; i < 4; i++) {
          const a = legs[i], b = legs[(i + 1) % 4];
          k.strut(at(a, y0), at(a, y1), thick, red).strut(at(a, y1), at(b, y1), 0.13, { ...red, cut: 2.6 });
          if (half(y0) > 1.2) k.strut(at(a, y0), at(b, y1), 0.11, red).strut(at(b, y0), at(a, y1), 0.11, red); else k.strut(at(j % 2 ? a : b, y0), at(j % 2 ? b : a, y1), 0.11, red);
        }
      }
      const top = n * H + 0.6;
      k.fill([-0.62, top, -0.62], [0.62, top + 0.12, 0.62], [0.62, 0.12, 0.62], { ...gray, tie: true });
      for (let j = 0; j < 5; j++) { k.one([0, top + 0.12 + 0.9 + 1.8 * j, 0], [0.34, 1.8, 0.34], paint(WHITE, steel, { round: true, firm: 1.5 })); if (j) for (const x of [-1, 1]) k.one([x * 0.55, top + 0.4 + 1.8 * j, 0], [0.76, 0.09, 0.09], { ...gray, tie: true }); }
      for (const [y, a, r] of [[17, 0.4, 1.5], [26, 2.6, 1.2], [33, -1.7, 1.2], [39, 1.2, 0.9]]) { const d = half(y) + 0.45; k.one([d * Math.sin(a) * 0.95, y, d * Math.cos(a) * 0.95], [r, 0.5, r], paint(WHITE, wood, { round: true, tie: true, q: spin(yaw(a), about(1, 0, 0, Math.PI / 2)) })); }
      k.walls([0, 0], 3.4, 3, 0, 2.6, 0.2, [0.9, 0.65], { m: brick, skin: SKIN.brick, sides: { front: { holes: [{ at: 1.2, w: 1, y: 0, h: 1.95 }] } } }).fill([-1.9, 2.6, -1.7], [1.9, 2.8, 1.7], [0.95, 0.2, 0.85], { ...FLAT, m: concrete, inner: SKIN.raw });
    }),
  },

  turbine: {
    name: 'WIND TURBINE', pad: [11, 11], firm: 0.5, blocks: kit((k) => {
      const H = 40, white = paint(0xbfc1bf), hub = [0, H + 1.15, 3.3], lie = about(1, 0, 0, Math.PI / 2), root = { ...white, tie: true, firm: 3 };
      k.disc([0, 0], 3.2, 0.8, 0.8, { firm: 4 }).round([0, 0], [1.75, 0.8], [1.05, H], 10, 0.14, 24, white);
      k.disc([0, 0], 1.3, H + 0.2, 0.25, root);
      for (let i = 0; i < 4; i++) k.one([0, hub[1], 1.65 - 1.35 * i], [2.1 - 0.12 * i, 1.35, 2.1 - 0.12 * i], paint(0xbfc1bf, sheet, { round: true, tie: true, firm: 4, taper: -0.06, q: lie })); // the housing lies on top
      k.one([0, hub[1], 2.9], [1.6, 1.15, 1.6], { ...root, round: true, q: lie });
      const first = k.list.length - 1;
      k.one([0, hub[1], 3.9], [1.05, 0.85, 1.05], { ...root, m: plastic, round: true, taper: 1, q: lie });
      for (let b = 0; b < 3; b++) { // what sticks out this far also holds on to the piece after the next one
        const a = 2 * Math.PI * b / 3 + 0.35, q = about(0, 0, 1, -a), from = k.list.length, wide = (r) => (r < 2.5 ? 0.6 + 0.4 * r : 1.72 - 0.072 * r);
        for (let j = 0; j < 9; j++) {
          const r = 1.5 + 2 * j, w0 = wide(r - 1), w1 = wide(r + 1), s = (w0 - w1) / 2;
          k.one([hub[0] + r * Math.sin(a), hub[1] + r * Math.cos(a), hub[2]], [(w0 + w1) / 2, 2, 0.42 - 0.035 * j], paint(j === 7 ? 0xa3221b : 0xbfc1bf, wood, { tie: !j, q: spin(q, about(0, 1, 0, 0.25)), firm: 6, slant: [s, s] }));
          if (j > 1) k.links.push([from + j, from + j - 2]);
          if (j > 2) k.links.push([from + j, from + j - 3]);
          if (j < 4) k.links.push([from + j, first]);
        }
      }
    }),
  },

  temple: {
    name: 'TEMPLE', pad: [24, 38], loose: true, blocks: kit((k) => { // nothing but weight holds it, like the real ones
      const marble = { m: stone, skin: SKIN.stucco, tint: 0xb3ab99 }, X = 8.25, Z = 15.125, nx = 7, nz = 12, y = 1.2;
      [[10.6, 17.6], [10.1, 17.1], [9.6, 16.6]].forEach(([x, z], i) => k.fill([-x, 0.4 * i, -z], [x, 0.4 * i + 0.4, z], [1.96, 0.4, 1.96], marble));
      const spots = [];
      for (let i = 0; i < nx; i++) for (const z of [-Z, Z]) spots.push([-X + 2 * X * i / (nx - 1), z]);
      for (let j = 1; j < nz - 1; j++) for (const x of [-X, X]) spots.push([x, -Z + 2 * Z * j / (nz - 1)]);
      for (const at of spots) k.drums(at, [...Array.from({ length: 7 }, (_, j) => [0.78 - 0.0033 * j * j - 0.012 * j, y + 0.9 * j]), [0.58, y + 6.1], [0.85, y + 6.3]], marble).one([at[0], y + 6.45, at[1]], [1.75, 0.3, 1.75], marble);
      const top = y + 6.6, dx = 2 * X / (nx - 1), dz = 2 * Z / (nz - 1);
      for (let i = 0; i < nx - 1; i++) for (const z of [-Z, Z]) k.one([-X + dx * (i + 0.5), top + 0.5, z], [dx - 0.02, 1, 1.35], marble);
      for (let j = 0; j < nz - 1; j++) for (const x of [-X, X]) { const a = -Z + dz * j + (j ? 0.01 : 0.69), b = -Z + dz * (j + 1) - (j < nz - 2 ? 0.01 : 0.69); k.one([x, top + 0.5, (a + b) / 2], [1.35, 1, b - a], marble); }
      for (const z of [-Z, Z]) k.trap([0, top + 1, z], 2 * X + 1.5, 0, 3.1, 1.2, 5, 1.9, marble);
      k.walls([0, 0], 9.6, 20, y, 6.6, 0.8, [1.9, 0.66], { ...marble, skin: SKIN.ashlar, tint: 0xa79f8d, sides: { front: { holes: [{ at: 3, w: 3.6, y: 0, h: 4.6 }] } } });
    }),
  },

  stones: {
    name: 'STONE CIRCLE', pad: [30, 30], blocks: kit((k) => { // what stands is set into the ground, what lies on top only lies there
      const rock = { m: stone, skin: SKIN.stucco, tint: 0x7f7b70 }, n = 28, R = 11.5, ring = (r, a, y) => [r * Math.sin(a), y, r * Math.cos(a)];
      const stand = ([x, , z], a, w, h, t, s) => { for (const i of [0, 1]) k.one([x, (i + 0.5) * h / 2, z], [w - s / 2 - i * s, h / 2, t], { ...rock, q: yaw(a), slant: [s / 2, s / 2], firm: 3 }); }, lie = (at, a, s) => k.one(at, s, { ...rock, q: yaw(a), firm: 0.02 });
      for (let i = 0; i < n; i++) { const a = 2 * Math.PI * (i + 0.5) / n, b = a + Math.PI / n; stand(ring(R, a), a, 1.6, 4, 1, 0.1 + 0.04 * (i % 3)); lie(ring(R, b, 4.4), b, [2 * R * Math.sin(Math.PI / n) - 0.15, 0.8, 1]); }
      for (let i = -2; i <= 2; i++) { // five gates inside, open to the front
        const a = Math.PI + 0.95 * i, m = ring(5.6, a);
        for (const s of [-1.05, 1.05]) stand([m[0] + s * Math.cos(a), 0, m[2] - s * Math.sin(a)], a, 1.45, 5.4, 1.1, 0.14);
        lie([m[0], 5.85, m[2]], a, [2.8, 0.9, 1.15]);
      }
    }),
  },

  skyscraper: {
    name: 'SKYSCRAPER', pad: [25, 25], firm: 0.1, blocks: kit((k) => {
      const H = 3.6, face = { m: stone, skin: SKIN.panels, tint: 0x9f9786 }, steps = [[0, 11, 21.3], [11, 30, 13.3], [30, 36, 5.3]]; // columns stand 4 m apart and right above each other
      for (const [from, to, w] of steps) for (let f = from; f < to; f++) {
        const y = f * H, c = w / 2, n = Math.round((w - 1.3) / 4), bays = Math.round(w / 2.2);
        for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const x = -c + 0.65 + (w - 1.3) * i / n, z = -c + 0.65 + (w - 1.3) * j / n; k.fill([x - 0.35, y, z - 0.35], [x + 0.35, y + H - 0.3, z + 0.35], [0.7, 1.1, 0.7], { m: steel, firm: 0.25 }); }
        k.fill([-c + 0.3, y + H - 0.3, -c + 0.3], [c - 0.3, y + H, c - 0.3], [1.56, 0.3, 1.56]);
        k.walls([0, 0], w, w, y, H, 0.3, [1.2, 1.2], { ...face, frame: paint(0x3a3227, steel, { firm: 0.2 }), sides: each((q) => { const len = q % 2 ? w - 0.6 : w; return { holes: Array.from({ length: bays }, (_, i) => ({ at: (i + 0.5) * len / bays - 0.7, w: 1.4, y: f ? 1.2 : 0, h: f ? 1.2 : 2.4, pane: 1, up: 1 })) }; }) });
      }
      const top = 36 * H, crown = { m: sheet, skin: SKIN.ribs, tint: 0x8d9698, firm: 1 };
      for (const [y, w, h] of [[11 * H, 21.3, 1.1], [30 * H, 13.3, 1.1], [top, 5.3, 1.2]]) k.walls([0, 0], w, w, y, h, 0.3, [1.2, h], face);
      for (const x of [-1, 1]) for (const z of [-1, 1]) for (const [y, at] of [[11 * H, 8.6], [30 * H, 4.65]]) k.fill([x * at - 0.7, y, z * at - 0.7], [x * at + 0.7, y + 2.8, z * at + 0.7], [0.7, 0.93, 0.7], face).faceted([x * at, z * at], [0.7, y + 2.8], [0.05, y + 5], 4, 1, 0.12, 2, crown); // small towers on the corners
      k.faceted([0, 0], [1.95, top], [1.95, top + 4.5], 8, 1, 0.3, 4, { ...face, m: sheet }).faceted([0, 0], [2.05, top + 4.5], [1.2, top + 7.5], 8, 1, 0.14, 3, crown).faceted([0, 0], [1.2, top + 7.5], [0.2, top + 13], 8, 1, 0.14, 5, crown);
      k.drums([0, 0], Array.from({ length: 9 }, (_, j) => [0.24 - 0.022 * j, top + 12.8 + 1.6 * j]), paint(0xb1b3b2, steel, { tie: true, firm: 6 }));
    }),
  },

  bowling: {
    name: 'BOWLING', pad: [16, 22], firm: 2, blocks: kit((k) => { // ten pins as tall as a house, in their real shape
      const inch = 0.36, line = [[1.01, 0], [1.41, 0.75], [1.95, 2.25], [2.25, 3.375], [2.383, 4.5], [2.28, 5.875], [1.85, 7.25], [1.25, 8.625], [0.93, 9.7], [0.92, 10.6], [1.08, 11.75], [1.24, 12.8], [1.23, 13.7], [0.9, 14.6], [0.42, 15]].map(([r, y]) => [r * inch, y * inch]);
      for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) { const from = k.list.length; k.drums([(i - r / 2) * 3.3, 6 - 2.86 * r], line, paint(0xc6c3ba, wood)); for (const j of [7, 9]) k.list[from + j].tint = 0x9a1e17; }
    }),
  },

  jenga: {
    name: 'JENGA', pad: [9, 9], loose: true, blocks: kit((k) => {
      const m = { m: wood, skin: SKIN.planks }, tints = [0xb08a56, 0xa37c4a, 0xb99566, 0x9a7444];
      for (let j = 0; j < 24; j++) for (let i = 0; i < 3; i++) if (!([4, 9, 13, 18].includes(j) && i === 1)) { const a = (i - 1) * 0.92, tint = tints[(i * 5 + j * 3) & 3]; k.one([j % 2 ? 0 : a, 0.28 + 0.56 * j, j % 2 ? a : 0], j % 2 ? [2.72, 0.56, 0.9] : [0.9, 0.56, 2.72], { ...m, tint }); }
    }),
  },

  wall: {
    name: 'BRICK WALL', pad: [28, 4], firm: 0.7, blocks: kit((k) => {
      const m = { m: brick, skin: SKIN.brick };
      k.wall([-12, 0.3], [12, 0.3], 0, 6, 0.6, [0.8, 0.4], m);
      for (const x of [-12, -4, 4, 12]) k.fill([x - 0.4, 0, -0.9], [x + 0.4, 6.4, -0.3], [0.8, 0.4, 0.6], m);
    }),
  },

  crates: {
    name: 'CRATES', pad: [15, 15], loose: true, blocks: kit((k) => {
      const n = 12;
      for (let j = 0; j < n; j++) for (let i = 0; i < n - j; i++) for (let l = 0; l < n - j; l++) k.one([i - (n - j - 1) / 2, j + 0.5, l - (n - j - 1) / 2], [0.98, 1, 0.98], { m: wood, skin: SKIN.planks, tint: [0x9a7748, 0x8c6a3e, 0xa5824f][(i * 7 + j * 5 + l * 3) % 3] });
    }),
  },

  dominoes: {
    name: 'DOMINOES', pad: [31, 31], loose: true, blocks: kit((k) => { // a spiral from the outside in: the first one stands at the near edge
      const gap = 1.15;
      let a = Math.PI / 2, r = 14.2;
      while (r > 2) { k.one([r * Math.cos(a), 1.2, r * Math.sin(a)], [1.1, 2.4, 0.3], { q: yaw(-a), ...paint([0xc4c0b5, 0xb04c37, 0xc0923a, 0x4f7f8c][k.list.length % 4], wood) }); a += gap / r; r -= 1.75 * gap / (2 * Math.PI * r) * 1.15; }
    }),
  },
};
