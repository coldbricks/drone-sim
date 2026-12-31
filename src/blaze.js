// How a fire walks through a building: every burning piece heats the ones around it, those above it most of all, and the wind helps. What gets hot enough burns, too, and what has burned is gone, so the house comes down piece by piece. A real one takes half an hour for that, ours a few minutes.
import { LEAF, MADE, PIECES } from './kit.js';

const CELL = 1.2, WALKS = 0.25, MOST = 460; // meters: how the pieces are sorted by where they are, seconds: how often the fire goes on, and so many pieces burn at once at most
const NO = Infinity;
/** How much heat each material takes before it burns, how many seconds it burns for every centimeter of its thickness, and what becomes of it: 'ash' it is gone, 'burst' it breaks from the heat, 'stay' it only turns black. In the order of MADE. */
const STUFF = [];
STUFF[MADE.brick] = STUFF[MADE.concrete] = STUFF[MADE.steel] = STUFF[MADE.stone] = { need: NO };
STUFF[MADE.wood] = { need: 5, lasts: 5.2, then: 'ash' };
STUFF[MADE.plastic] = { need: 4, lasts: 4, then: 'ash' };
STUFF[MADE.glass] = { need: 4.5, lasts: 0, then: 'burst' };
STUFF[MADE.plaster] = { need: 15, lasts: 0, then: 'burst' }; // drywall holds a fire back, and then it falls off the studs
STUFF[MADE.sheet] = { need: 11, lasts: 9, then: 'stay' };
STUFF[LEAF] = { need: 2.4, lasts: 26, then: 'ash' };
const SOFT = { need: 2.6, lasts: 1.6, then: 'ash' }; // furniture: foam, cloth and varnish

export class Blaze {
  burning = new Map(); // place among the things -> { i, from, until, big, k: how strong right now }
  black = new Set(); // what has burned or is burning
  lit = []; // what caught fire since somebody looked, for the picture and the tape: the same as in burning
  #heat = new Map(); // what is warm already
  #due = 0;
  #cells = new Map();
  #sorted = -9;

  clear() { this.lit.length = 0; this.burning.clear(); this.black.clear(); this.#heat.clear(); this.#cells.clear(); this.#due = 0; this.#sorted = -9; }

  /** Something else has these places from now on: n of them, from the first one on. */
  forget(first, n) { for (let i = first; i < first + n; i++) { this.burning.delete(i); this.black.delete(i); this.#heat.delete(i); } }

  /** Sets fire to one of the pieces, if it can burn at all. */
  light(i, look, t, big = null) {
    const o = 16 * i, stuff = this.#stuff(look, o);
    if (!(stuff.need < NO) || stuff.lasts === 0 || this.burning.has(i) || this.black.has(i)) return false;
    const s = [look[o], look[o + 1], look[o + 2]].sort((a, b) => a - b), thick = Math.max(1, Math.min(14, 100 * s[0]));
    const f = { i, from: t, until: t + 7 + stuff.lasts * thick * (0.8 + 0.4 * ((i * 0.618) % 1)), big: big ?? Math.max(0.28, Math.min(1.15, 0.62 * Math.sqrt(s[1] * s[2]) + 0.12)), k: 0, then: stuff.then };
    this.burning.set(i, f);
    this.lit.push(f);
    this.black.add(i);
    this.#heat.delete(i);
    return true;
  }

  #stuff(look, o) { return look[o + 13] >> 10 >= PIECES && look[o + 3] !== MADE.sheet && look[o + 3] !== MADE.steel && look[o + 3] !== MADE.stone ? SOFT : STUFF[look[o + 3]] ?? STUFF[0]; }

  /** Once per report of the physics. built: what stands there, now: where everything is (8 numbers each), look: 16 each, wind: [x, z] in m/s, wet: 0 to 1, rain or snow, sea: how high a lake or a river stands there, if there is one. Gives back { ash: what is gone now, burst: what breaks from the heat }, or null when nothing burns. */
  tick(t, { built, now, look, wind = [0, 0], wet = 0, sea = null }) {
    if (!this.burning.size) return null;
    const ash = [], burst = [];
    for (const f of this.burning.values()) {
      f.k = Math.min(1, (t - f.from) / 3.5) * Math.min(1, Math.max(0, f.until - t) / 5);
      const gone = now[8 * f.i + 1] < -4000 || now[8 * f.i + 3] > 0.75, out = sea !== null && now[8 * f.i + 1] < sea + 0.06;
      if (t < f.until && !gone && !out) continue;
      this.burning.delete(f.i);
      if (!gone && !out && f.then === 'ash') ash.push(f.i);
    }
    if (t < this.#due) return { ash, burst };
    const dt = Math.min(1, this.#due ? t - this.#due + WALKS : WALKS);
    this.#due = t + WALKS;
    if (t - this.#sorted > 0.6) { this.#sorted = t; this.#sort(built, now); }
    const got = new Map(), fast = Math.hypot(...wind);
    for (const f of this.burning.values()) {
      if (f.k < 0.15) continue;
      const o = 8 * f.i, x = now[o], y = now[o + 1], z = now[o + 2], out = 0.5 + 0.8 * f.big, up = 0.6 + 2 * f.big;
      for (let i = Math.floor((x - out) / CELL); i <= Math.floor((x + out) / CELL); i++) for (let j = Math.floor((y - 0.6) / CELL); j <= Math.floor((y + up) / CELL); j++) for (let k = Math.floor((z - out) / CELL); k <= Math.floor((z + out) / CELL); k++) {
        for (const q of this.#cells.get(key(i, j, k)) ?? []) {
          if (this.black.has(q)) continue;
          const stuff = this.#stuff(look, 16 * q);
          if (!(stuff.need < NO)) continue;
          const p = 8 * q, l = 16 * q, dx = now[p] - x, dy = now[p + 1] - y, dz = now[p + 2] - z, far = Math.hypot(dx, dy, dz) + 0.05, size = 0.36 * (Math.max(look[l], look[l + 1], look[l + 2]) + f.big), gap = Math.max(0, far - size);
          if (gap > (dy > 0 ? up : out)) continue;
          const climbs = dy > 0 ? 1 + 2.4 * dy / far : 1 + 0.72 * dy / far, blows = fast > 0.5 ? Math.max(0.4, 1 + 0.09 * (dx * wind[0] + dz * wind[1]) / far) : 1;
          got.set(q, (got.get(q) ?? 0) + f.k * f.big * climbs * blows / (1 + (gap / 0.5) ** 2));
        }
      }
    }
    const cool = Math.exp(-dt / 9);
    for (const [i, h] of this.#heat) if (!got.has(i)) { if (h * cool < 0.05) this.#heat.delete(i); else this.#heat.set(i, h * cool); }
    for (const [i, g] of got) {
      const h = (this.#heat.get(i) ?? 0) * (g > 0.4 ? 1 : cool) + Math.min(3.4, g) * dt * 0.3 * (1 - 0.45 * wet), stuff = this.#stuff(look, 16 * i), thin = Math.min(look[16 * i], look[16 * i + 1], look[16 * i + 2]);
      if (h < stuff.need * (stuff === SOFT ? 1 : 0.75 + Math.min(1.6, 5 * thin)) * (0.8 + 0.4 * ((i * 0.754) % 1))) { this.#heat.set(i, h); continue; }
      this.#heat.delete(i);
      if (stuff.lasts === 0) { this.black.add(i); burst.push(i); } else if (this.burning.size < MOST) this.light(i, look, t);
    }
    return { ash, burst };
  }

  /** Where everything is, in cells. */
  #sort(built, now) {
    const cells = this.#cells = new Map(), on = new Set([...this.burning.keys()].map((i) => built.find((b) => i >= b.first && i < b.first + b.n)));
    for (const b of built) { // what burns, and what stands close to that
      if (b.first === undefined || (!on.has(b) && ![...on].some((c) => c && Math.hypot(b.at[0] - c.at[0], b.at[2] - c.at[2]) < b.size + c.size + 3))) continue;
      for (let i = b.first; i < b.first + b.n; i++) {
        const o = 8 * i;
        if (now[o + 1] < -4000 || now[o + 3] > 0.75 || this.black.has(i)) continue;
        const k = key(Math.floor(now[o] / CELL), Math.floor(now[o + 1] / CELL), Math.floor(now[o + 2] / CELL)), c = cells.get(k);
        if (c) c.push(i); else cells.set(k, [i]);
      }
    }
  }
}
const key = (i, j, k) => (i + 4096) * 67108864 + (j + 4096) * 8192 + (k + 4096);
