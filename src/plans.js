// What can be built and smashed. Every plan is a list of blocks: p the middle, s the size (x, y, z), turn around the upright axis, m what it is
// made of. In meters, standing on the ground at 0, facing you. pad: how much ground it needs. step: meters that are built at a time.

export const MADE = { brick: 0, concrete: 1, wood: 2, steel: 3, plastic: 4 };
const { brick, concrete, wood } = MADE;
const block = (x, y, z, w, h, d, m, turn = 0) => ({ p: [x, y + h / 2, z], s: [w, h, d], m, turn });

/** One round of bricks along the edge of a rectangle. Every other round starts at the other corner, so the joints do not lie on top of each other.
 *  holes: doors and windows as { wall: 'front' | 'back' | 'left' | 'right', from, to, low, high }; the bricks beside them are cut to size. */
function round(out, y, w, d, flip, holes = []) {
  const t = 0.5, h = 0.5, walls = [['front', w, 1, 1], ['back', w, -1, 1], ['right', d, 1, 0], ['left', d, -1, 0]];
  for (const [wall, len, s, wide] of walls) {
    const open = holes.filter((o) => o.wall === wall && y + 0.01 >= o.low && y + h - 0.01 <= o.high), n = Math.round(len - t), l = (len - t) / n;
    for (let i = 0; i < n; i++) {
      const start = (wide ? s : -s) * (flip ? 1 : -1) * t / 2, mid = (i + 0.5) * l - (len - t) / 2 + start; // it runs around the corner like in a real wall
      let parts = [[mid - l / 2, mid + l / 2]];
      for (const o of open) parts = parts.flatMap(([a, b]) => (b <= o.from || a >= o.to ? [[a, b]] : [[a, o.from], [o.to, b]].filter(([p, q]) => q - p > 0.12)));
      for (const [a, b] of parts) out.push(wide ? block((a + b) / 2, y, s * (d - t) / 2, b - a, h, t, brick) : block(s * (w - t) / 2, y, (a + b) / 2, t, h, b - a, brick));
    }
  }
}

export const PLANS = {
  tower: { name: 'TOWER', step: 1.3, pad: [6, 6], blocks() { const out = []; for (let k = 0; k < 26; k++) round(out, k * 0.5, 4.5, 4.5, k % 2); return out; } },

  highrise: {
    name: 'HIGH-RISE', step: 2.9, pad: [9, 9], blocks() {
      const out = [], bay = 3.6, tall = 2.6, slab = 0.3;
      for (let f = 0; f < 13; f++) {
        const y = f * (tall + slab);
        for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) out.push(block(i * bay, y, j * bay, 0.6, tall, 0.6, concrete));
        for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) out.push(block(i * (bay / 2 + 0.075), y + tall, j * (bay / 2 + 0.075), bay + 0.14, slab, bay + 0.14, concrete));
      }
      return out;
    },
  },

  wall: {
    name: 'WALL', step: 0.7, pad: [18, 3], blocks() {
      const out = [];
      for (let k = 0; k < 11; k++) for (let i = 0; i < 16; i++) { // running bond, with a half brick at the end of every other row
        const x = i - 8 + 0.5 + (k % 2 ? 0.5 : 0);
        if (k % 2 && i === 15) { out.push(block(-7.75, k * 0.5, 0, 0.5, 0.5, 0.6, brick), block(7.75, k * 0.5, 0, 0.5, 0.5, 0.6, brick)); } else out.push(block(x, k * 0.5, 0, 1, 0.5, 0.6, brick));
      }
      return out;
    },
  },

  pyramid: { name: 'CRATES', step: 1, pad: [11, 11], blocks() { const out = [], n = 9, a = 1; for (let k = 0; k < n; k++) for (let i = 0; i < n - k; i++) for (let j = 0; j < n - k; j++) out.push(block((i - (n - k - 1) / 2) * a, k * a, (j - (n - k - 1) / 2) * a, a * 0.98, a, a * 0.98, wood)); return out; } },

  dominoes: {
    name: 'DOMINOES', step: 1, pad: [23, 23], blocks() {
      const out = [], gap = 1.15; // a spiral from the outside in: the first one stands at the near edge
      let a = Math.PI / 2, r = 10.4;
      while (r > 2.2) { out.push(block(r * Math.cos(a), 0, r * Math.sin(a), 1.1, 2.4, 0.3, wood, -a)); a += gap / r; r -= 1.75 * gap / (2 * Math.PI * r) * 1.15; }
      return out;
    },
  },

  house: {
    name: 'HOUSE', step: 0.6, pad: [12, 10], blocks() {
      const out = [], w = 8.5, d = 6.5, up = 3, open = (wall, from, to, low = 1) => ({ wall, from, to, low, high: 2.5 });
      const holes = [open('front', -0.7, 0.7, 0), open('front', -3.2, -1.8), open('front', 1.8, 3.2), open('back', -3, -1.4), open('back', 1.4, 3), open('left', -0.8, 0.8), open('right', -0.8, 0.8)];
      for (let k = 0; k < 5; k++) round(out, k * 0.5, w, d, k % 2, holes);
      for (const s of [-1, 1]) { for (const x of [-2.84, 0, 2.84]) out.push(block(x, 2.5, s * (d - 0.5) / 2, 2.82, 0.3, 0.5, wood)); out.push(block(s * (w - 0.5) / 2, 2.5, 0, 0.5, 0.3, d - 1.02, wood)); } // beams on top of the walls
      for (let k = 0; k < 8; k++) for (let i = 0; i < 9; i++) out.push(block(i - 4, up - 0.2 + k * 0.32, 0, 0.98, 0.32, d + 0.9 - k * 0.9, wood)); // the roof, one layer of planks on the other
      for (let k = 0; k < 13; k++) out.push(block(-w / 2 - 0.78, k * 0.5, 0, 0.9, 0.5, 1.3, brick)); // the chimney
      return out;
    },
  },
};
