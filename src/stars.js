// Who gets a shot of his own when one watches it again: whatever flew off in the most ridiculous way. A toilet bowl over the fence beats a chair leg that went farther.
import { GOODS, PIECES } from './kit.js';

// What the pieces of a thing are called, in the order in which house.js and kit.js build them, and how much one wants to see that fly.
const WHO = {
  sofa: (i) => (i > 3 ? ['A SOFA CUSHION', 1.5] : ['THE SOFA', 2.6]),
  bed: (i) => [['THE BED', 2.6], ['THE HEADBOARD', 1.4], ['THE MATTRESS', 2.8], ['THE BLANKET', 1.8]][i] ?? ['A PILLOW', 1.6],
  table: (i) => (i ? ['A TABLE LEG', 0.6] : ['THE DINING TABLE', 2.2]),
  chair: (i) => (i > 1 ? ['A CHAIR LEG', 0.5] : ['A CHAIR', 1.1]),
  shelf: (i) => (i > 8 ? ['SOME BOOKS', 1.1] : ['THE BOOKCASE', 0.8]),
  fridge: (i) => [['THE FRIDGE', 3.6], ['THE FRIDGE DOOR', 3.2], ['THE FREEZER DOOR', 3]][i],
  counter: (i) => ({ 3: ['THE STOVE', 3], 4: ['THE COUNTERTOP', 1.6], 5: ['THE KITCHEN FAUCET', 1.6], 13: ['THE OVEN DOOR', 2.2] })[i] ?? (i > 5 ? ['A KITCHEN DRAWER', 1.4] : ['A KITCHEN CABINET', 1.6]),
  bath: (i) => (i ? ['THE BATHTUB FAUCET', 1.6] : ['THE BATHTUB', 3.8]),
  toilet: (i) => [['THE TOILET', 3.2], ['THE TOILET BOWL', 3.8], ['THE TOILET LID', 3.4], ['THE TOILET TANK', 3]][i],
  tv: (i) => (i === 3 ? ['THE TV', 3] : ['THE TV STAND', 1.2]),
  dresser: (i) => (i % 4 ? ['A SOCK DRAWER', 1.7] : ['THE DRESSER', 1.8]),
  desk: (i) => ({ 0: ['THE DESK', 1.6], 5: ['THE COMPUTER SCREEN', 2], 6: ['THE KEYBOARD', 1.8], 7: ['THE HOMEWORK', 1.6], 8: ['THE MOUSE', 1.7] })[i] ?? ['A PIECE OF THE DESK', 0.9],
  suv: (i) => (i > 11 ? ['A BUMPER', 2.2] : i > 7 ? ['A CAR WHEEL', 3] : i > 5 ? ['THE ROOF OF THE SUV', 2.6] : i > 2 ? ['A CAR WINDOW', 1.2] : ['THE SUV', 3.4]),
  pickup: (i) => (i === 3 ? ['THE TAILGATE', 2.8] : i > 13 ? ['A BUMPER', 2.2] : i > 9 ? ['A TRUCK WHEEL', 3] : i === 9 ? ['THE ROOF OF THE PICKUP', 2.6] : i > 6 ? ['A TRUCK WINDOW', 1.2] : ['THE PICKUP', 3.5]),
  boxtruck: (i) => (i === 19 ? ['A BUMPER', 2.2] : i > 14 ? ['A TRUCK WHEEL', 3.1] : i > 11 ? ['THE CAB OF THE TRUCK', 3.3] : i === 11 ? ['THE BACK DOOR OF THE TRUCK', 2.4] : i > 3 ? ['A SIDE OF THE TRUCK', 2] : ['THE BOX TRUCK', 3.6]),
  tractor: (i) => (i > 13 ? ['A TRUCK WHEEL', 3.1] : i > 11 ? ['A FUEL TANK', 2.9] : i > 9 ? ['AN EXHAUST STACK', 2.8] : i === 9 ? ['A BUMPER', 2.2] : i === 8 ? ['THE HOOD OF THE SEMI', 3] : ['THE SEMI', 3.7]),
  schoolbus: (i) => (i === 25 ? ['A BUMPER', 2.2] : i > 20 ? ['A BUS WHEEL', 3.1] : i === 20 ? ['THE HOOD OF THE SCHOOL BUS', 3] : i === 18 ? ['THE BACK DOOR OF THE SCHOOL BUS', 2.8] : [5, 11, 17].includes(i) ? ['THE ROOF OF THE SCHOOL BUS', 3] : ['THE SCHOOL BUS', 3.8]),
  trailer: (i) => (i > 18 && i < 23 ? ['A TRAILER WHEEL', 3.1] : i === 17 ? ['THE TRAILER DOORS', 2.6] : [3, 7, 11, 15].includes(i) ? ['THE ROOF OF THE TRAILER', 2.6] : ['THE TRAILER', 3.3]),
  car: (i) => (i > 6 && i < 11 ? ['A CAR WHEEL', 3] : i > 10 ? ['A BUMPER', 2.2] : i === 6 ? ['THE CAR ROOF', 2.6] : i > 2 && i < 5 ? ['A CAR WINDOW', 1.2] : ['THE CAR', 3.4]),
};
const LEAST = 5, SEEN = 2.5, INSIDE = 0.25; // so many meters it has to go to be worth a look, so far it is out of the crowd, and what one that never leaves the house counts: there one sees nothing but rubble

/** The star of a take of a tape (tape.js), or null when nothing much flew: { name, far, high, fast: meters and meters per second, out: did it leave the house, from, to: when, at(t): where }. */
export function star(tape, take) {
  const { frames } = tape, k0 = Math.max(0, tape.at(take.from)), all = new Map(), mark = new Uint8Array(32768);
  for (const c of tape.stage(k0)) for (let i = 0; i < c.n; i++) {
    const style = c.looks[16 * i + 13] >> 10, who = style >= PIECES ? WHO[GOODS[Math.floor(style / PIECES) - 1]]?.(style % PIECES) : null;
    if (!who) continue;
    all.set(c.first + i, { home: c.item.at && c.item.size ? c.item : null, out: !c.item.at, name: who[0], weight: who[1], p: [...c.base.subarray(8 * i, 8 * i + 3)], from: null, far: 0, high: 0, fast: 0, t: [], q: [] });
    mark[c.first + i] = 1;
  }
  for (let k = 0; k < frames.length && frames[k].time <= take.to; k++) {
    const { which, place, rest, time } = frames[k];
    for (let j = 0; j < which.length; j++) {
      if (!mark[which[j]]) continue;
      const x = all.get(which[j]), p = [place[3 * j], place[3 * j + 1], place[3 * j + 2]];
      if (k <= k0) { x.p = p; continue; } // that was before
      if (p[1] < -4000 || rest[5 * j] > 24000) { mark[which[j]] = 0; continue; } // it went to pieces
      x.o ??= x.p;
      x.t.push(time);
      x.q.push(p);
      x.far = Math.max(x.far, Math.hypot(p[0] - x.o[0], p[2] - x.o[2]));
      x.high = Math.max(x.high, p[1] - x.o[1]);
      if (x.home && !x.out) x.out = Math.hypot(p[0] - x.home.at[0], p[2] - x.home.at[2]) > 0.85 * x.home.size + 1 || p[1] > x.home.at[1] + x.home.tall + 1;
      if (x.from === null && Math.hypot(p[0] - x.o[0], p[1] - x.o[1], p[2] - x.o[2]) > SEEN) x.from = time;
    }
  }
  const worth = (x) => x.weight * (x.out ? 1 : INSIDE) * (x.far + 0.6 * x.high) ** 0.8, best = [...all.values()].filter((x) => x.from !== null && x.far + x.high > LEAST).sort((a, b) => worth(b) - worth(a))[0];
  if (!best) return null;
  const { t: T, q: Q } = best, at = (t) => { let a = 0, b = T.length - 1; if (t <= T[0]) return [...best.o]; if (t >= T[b]) return [...Q[b]]; while (b - a > 1) { const m = (a + b) >> 1; if (T[m] <= t) a = m; else b = m; } const k = (t - T[a]) / (T[b] - T[a]); return Q[a].map((v, c) => v + (Q[b][c] - v) * k); };
  let to = best.from;
  for (let t = best.from; t < T.at(-1); t += 0.05) { const a = at(t), b = at(t + 0.1), v = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.1; if (v < 70) best.fast = Math.max(best.fast, v); if (v > 1.2) to = t; } // until it lies still
  return { name: best.name, out: best.out, far: best.far, high: best.high, fast: best.fast, from: best.from, to, at };
}
