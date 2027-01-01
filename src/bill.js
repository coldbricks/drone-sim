// What it costs. Every piece of a building has a price: what it takes to have it back new, with the work, in the United States of 2026. Wires, pipes, paint, permits and the contractor hide in there, too: together the pieces of a house cost what such a house costs.
import { GOODS, MADE, PIECES } from './kit.js';
import { mast, price as steel } from './masts.js';
import { PROPS } from './props.js';

/** In dollars: for a cubic meter of it, and for a square meter of its largest side. In the order of MADE. */
const RATE = [[700, 150], [520, 32], [1500, 30], [4200, 48], [800, 36], [0, 520], [1300, 130], [250, 26], [1900, 70]];
const REST = { house: 3.1, shed: 1, garage: 1.8, flats: 5, office: 8, school: 5.6, shop: 3.2, church: 2.4, works: 2.6, parking: 3.6, bridge: 4, tank: 3, canopy: 9 }, MADE_UP = 2.4; // so many times that with everything nobody sees, see above: for real buildings, and for what we thought up
const WORTH = { tower: 3.2e7, wheel: 2.6e6, bridge: 5.5e6 }; // what the pieces do not show: the radios of a control tower alone cost more than its walls
const WATCHED = ['toilet', 'bath', 'fridge', 'tv']; // whose flights are measured
export const PRICE = { sofa: 1400, bed: 1600, chair: 180, shelf: 450, fridge: 2100, bath: 1900, toilet: 420, tv: 1100, dresser: 650, desk: 1900, counter: 9500, table: 900, car: 32000, suv: 46000, pickup: 58000, boxtruck: 72000, tractor: 175000, schoolbus: 135000, trailer: 52000, garbage: 290000, firetruck: 780000, ambulance: 260000, citybus: 560000, police: 61000, service: 115000, towtruck: 145000, taxi: 34000, mail: 58000 };
const WINDOW = 650; // a pane, somebody who puts it in, and somebody who sweeps the street
const TREE = 240; // for every meter of its height: what a gardener takes to put a grown one there

/** What one piece costs. s: its size, m: what it is made of. */
export function price([a, b, c], m) {
  const r = RATE[m];
  if (!r) return 0;
  const thin = Math.min(a, b, c), v = a * b * c;
  return v * r[0] + v / Math.max(thin, 0.004) * r[1];
}

/** What every piece of a thing costs. look: 16 numbers for each, see blocks.js. */
export function prices(look, n, rest = 1) { // rest: how many times that the finished building costs
  const out = new Float32Array(n), style = (i) => look[16 * i + 13] >> 10;
  for (let i = 0; i < n;) {
    const s = style(i);
    if (s < PIECES) { out[i] = rest * price([look[16 * i], look[16 * i + 1], look[16 * i + 2]], look[16 * i + 3]); i++; continue; }
    let j = i + 1; // a piece of furniture: all of its pieces share one price
    while (j < n && style(j) >= PIECES && style(j) % PIECES !== 0) j++;
    out.fill((PRICE[GOODS[Math.floor(s / PIECES) - 1]] ?? 500) / (j - i), i, j);
    i = j;
  }
  return out;
}

export class Bill {
  total = 0; // dollars
  homes = new Map(); // number of a building -> { all, down: pieces, panes, burst, cost, worth }
  cars = 0; // how many of them are scrap
  panes = 0; // windows that burst all around
  props = new Map(); // what of the things along the street is broken: name -> how many
  far = {}; // how far the best things flew, in meters: toilet, bath, ...
  #items = new Map();

  planes = 0; // how many of them came down
  /** One that somebody shot down. dollars: what a new one costs. */
  plane(dollars) { this.planes++; this.total += dollars; }

  /** So many windows of other buildings, all around a blast. */
  windows(n) { this.panes += n; this.total += WINDOW * n; }

  clear() { this.total = this.cars = this.panes = this.planes = 0; this.props = new Map(); this.far = {}; this.homes = new Map(); this.#items.clear(); }

  /** A few times a second. built: see wreck.js, now and base: where every piece is and stood (8 numbers each), look: 16 numbers each. */
  take({ built, now, base, look }) {
    for (const b of built) {
      if (b.trees) { this.#trees(b); continue; }
      if (b.first === undefined || !b.n) continue;
      const it = this.#of(b, look), { cost, lost } = it;
      let more = 0;
      for (let k = 0; k < b.n; k++) {
        if (lost[k]) continue;
        const o = 8 * (b.first + k), y = now[o + 1];
        if (b.car && !b.prop) { // one that only drives on is still whole
          const m = 8 * b.first, far = Math.hypot(now[o] - now[m], y - now[m + 1], now[o + 2] - now[m + 2]) - Math.hypot(base[o] - base[m], base[o + 1] - base[m + 1], base[o + 2] - base[m + 2]);
          if (Math.abs(far) < 0.14 && now[o + 3] < 0.75) continue;
        } else if (!(y < -4000) && now[o + 3] <= 0.75 && Math.abs(now[o] - base[o]) + Math.abs(now[o + 2] - base[o + 2]) < 0.5 && Math.abs(y - base[o + 1]) < 0.5) continue;
        lost[k] = 1;
        it.down++;
        more += cost[k];
        if (it.pane[k]) it.burst++;
      }
      if (b.car && it.down) {
        const part = Math.min(1, 1.7 * it.down / b.n), was = it.spent;
        it.spent = Math.max(was, part * it.worth);
        more = it.spent - was;
        if (part > (b.prop ? 0.4 : 0.6) && !it.scrap) { it.scrap = true; if (b.prop) this.props.set(b.name, (this.props.get(b.name) ?? 0) + 1); else this.cars++; }
      }
      for (const [k, what] of it.stars) { const o = 8 * (b.first + k), away = Math.hypot(now[o] - base[o], now[o + 2] - base[o + 2]); if (away > (this.far[what] ?? 0.5) && now[o + 1] > -4000) this.far[what] = away; }
      this.total += more;
      if (b.home) this.#home(b, it, more);
    }
  }

  #of(b, look) {
    const had = this.#items.get(b);
    if (had && had.first === b.first) return had;
    const cost = prices(look.subarray(16 * b.first, 16 * (b.first + b.n)), b.n, b.home ? b.home.plan?.own?.rest ?? REST[b.home.b?.kind] ?? REST.house : MADE_UP), pane = new Uint8Array(b.n), stars = [];
    let panes = 0;
    for (let k = 0; k < b.n; k++) {
      const style = look[16 * (b.first + k) + 13] >> 10, what = style >= PIECES && style % PIECES === 0 ? GOODS[style / PIECES - 1] : null;
      if (WATCHED.includes(what)) stars.push([k, what]);
      if (look[16 * (b.first + k) + 3] === MADE.glass && style < PIECES) { pane[k] = 1; panes++; }
    }
    if (WORTH[b.kind]) { const s = WORTH[b.kind] / cost.reduce((sum, v) => sum + v, 0); for (let k = 0; k < b.n; k++) cost[k] *= s; }
    const it = { first: b.first, stars, cost, pane, panes, burst: 0, down: 0, lost: new Uint8Array(b.n), worth: b.prop ? PROPS[b.name]?.price ?? steel(mast(b.name)) : b.car ? PRICE[b.name] ?? 32000 : cost.reduce((s, v) => s + v, 0), spent: 0 };
    this.#items.set(b, it);
    return it;
  }

  /** What it cost so far does not count anymore: it comes once more, and all of it with it. */
  undo(b) {
    const it = this.#items.get(b), h = b?.home && this.homes.get(b.home.id), sum = it ? it.cost.reduce((s, v, k) => s + (it.lost[k] ? v : 0), 0) : 0;
    this.#items.delete(b);
    this.total -= sum;
    if (h) { h.cost -= sum; h.parts.delete(b.kind); }
  }

  /** A large building stands there in parts: they count together. */
  #home(b, it, more) {
    const h = this.homes.get(b.home.id) ?? this.homes.set(b.home.id, { id: b.home.id, kind: b.home.b?.kind, x: b.home.x, z: b.home.z, cost: 0, parts: new Map() }).get(b.home.id);
    h.cost += more;
    h.parts.set(b.kind, it);
    let all = 0, down = 0, panes = 0, burst = 0, worth = 0;
    for (const p of h.parts.values()) { all += p.lost.length; down += p.down; panes += p.panes; burst += p.burst; worth += p.worth; }
    Object.assign(h, { all, down, panes, burst, worth });
  }

  #trees(b) {
    const had = this.#items.get(b) ?? this.#items.set(b, new Set()).get(b);
    for (const t of b.trees) if (t.down && !had.has(t)) { had.add(t); this.total += TREE * (t.h ?? 10); }
  }
}

/** Dollars the way a newspaper writes them. */
export const dollars = (x) => (x < 1000 ? `$${Math.round(x)}` : x < 1e6 ? `$${(Math.round(x / 100) * 100).toLocaleString('en-US')}` : x < 9.995e8 ? `$${(x / 1e6).toFixed(x < 1e7 ? 2 : 1)} MILLION` : `$${(x / 1e9).toFixed(2)} BILLION`);
