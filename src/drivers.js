// Everybody who drives around here. Each one has a car, a way to go, and a temper: how fast it likes to go, how close it follows, how hard it brakes. They keep their distance (the "Intelligent Driver Model" by Treiber,
// Hennecke and Helbing, in the form that never drives into the one ahead), change lanes when that helps more than it hurts others (MOBIL, by Kesting, Treiber and Helbing), stop at red lights and stop signs, and let others in.
// Nobody tells them about traffic jams. Those come by themselves when there are too many, and roll backward against the traffic, like the real ones. Only numbers, so it runs in a worker and in the tests.
import { flow, trucks } from './roads.js';
import { stop, ways } from './ways.js';

/** The kinds there are. len: how long it is, nose: from its front to its first axle, base: from there to the last one, part: which model. A semi pulls a trailer: king is where that hangs, as far behind the front, axle where its wheels are, tail its middle. */
export const CARS = [
  { name: 'car', len: 4.56, wide: 1.8, nose: 0.83, base: 2.66, mid: 2.26 },
  { name: 'suv', len: 4.7, wide: 1.95, nose: 0.84, base: 2.8, mid: 2.35 },
  { name: 'pickup', len: 5.8, wide: 2, nose: 0.925, base: 3.71, mid: 2.9 },
  { name: 'boxtruck', len: 7.4, wide: 2.5, nose: 1.035, base: 3.895, mid: 3.7, heavy: true },
  { name: 'tractor', len: 19.7, wide: 2.6, nose: 1.07, base: 4.84, mid: 3.8, heavy: true, king: 6, axle: 17.57, tail: 12.4 },
  { name: 'schoolbus', len: 8.8, wide: 2.6, nose: 0.9, base: 5.45, mid: 4.4, heavy: true },
  { name: 'trailer', len: 14.6, wide: 2.6 }, // never on its own
  // own: always in the same colors
  { name: 'garbage', len: 8.57, wide: 2.65, nose: 1.43, base: 4.44, mid: 4.29, heavy: true, own: true },
  { name: 'firetruck', len: 9.52, wide: 2.52, nose: 2.25, base: 4.7, mid: 4.76, heavy: true, own: true },
  { name: 'ambulance', len: 7.31, wide: 2.48, nose: 0.94, base: 4.24, mid: 3.66, own: true },
  { name: 'citybus', len: 11.94, wide: 2.55, nose: 2.3, base: 7.25, mid: 5.97, heavy: true, own: true },
  { name: 'police', len: 5.38, wide: 1.87, nose: 1.13, base: 2.88, mid: 2.69, own: true },
  { name: 'service', len: 5.96, wide: 2.12, nose: 1.06, base: 3.37, mid: 2.98, own: true },
  { name: 'towtruck', len: 8.33, wide: 2.5, nose: 1.32, base: 4.32, mid: 4.16, heavy: true, own: true },
  { name: 'taxi', len: 5.35, wide: 1.88, nose: 1.09, base: 2.91, mid: 2.67, own: true },
  { name: 'mail', len: 5.77, wide: 2.07, nose: 1.04, base: 3.49, mid: 2.88, own: true },
];
const SEMI = 4, BUS = 5, TRAILER = 6, GARBAGE = 7, ENGINE = 8, AMBULANCE = 9, CITYBUS = 10, POLICE = 11, SERVICE = 12, TOW = 13, TAXI = 14, MAIL = 15;
/** What else counts as a truck: [which, so many of them, from when to when, and how many of those also on a freeway]. */
const WORK = [[GARBAGE, 0.12, 5, 15, 0.15], [CITYBUS, 0.16, 5, 24, 0.05], [SERVICE, 0.08, 0, 24, 1], [TOW, 0.07, 0, 24, 1], [AMBULANCE, 0.03, 0, 24, 1], [ENGINE, 0.015, 0, 24, 0.3]];
const HOME = new Set([BUS, GARBAGE]); // the large ones that also drive where people live
/** Those who come when something happens: how much faster than allowed they drive, in m/s, and how well they accelerate. */
export const RESCUE = { police: { kind: POLICE, over: 11, a: 3 }, fire: { kind: ENGINE, over: 5, a: 1.3 }, ambulance: { kind: AMBULANCE, over: 8, a: 2 } };
const GIVE = 75, SHOULDER = 2.1; // meters ahead of a siren where everybody makes way, and how far to the right those park who have arrived
const CLOSE = 2, HARD = 8.5; // meters between two cars that stand, and m/s^2: as hard as anybody can brake
const YELLOW = 3.8, CLEAR = 1.6, LONGEST = [48, 26], SHORTEST = 8; // seconds of a traffic light
export const NUMBERS = 16; // per body in poses()

/** What color a car has: as people buy them. Not quite black and not quite white, as those would show no shape. */
const PAINTS = [[25, 0xe8e9e6], [23, 0x14161a], [17, 0x5a5f66], [11, 0xb4b8bb], [9, 0x20406e], [7, 0x8c1a1c], [2.5, 0x3d4a35], [2, 0x7a6a55], [1.5, 0xc4581a], [1, 0xd9b21c], [1, 0x4d1f24]], WHITES = [[60, 0xe6e7e4], [14, 0x9aa0a4], [10, 0x24507c], [8, 0x7d1f1c], [8, 0x23272c]];

const dice = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** How hard one accelerates or brakes behind another one. gap: meters to its rear, u: how fast that one is. */
export function follow({ v, T, h = T, a, b }, gap, u) { const want = CLOSE + Math.max(0, v * h + v * (v - u) / (2 * Math.sqrt(a * b))); return Math.max(-HARD, a * (1 - (want / Math.max(0.3, gap)) ** 2)); }
/** How fast somebody wants to go where a sign says so much. */
const likes = (c, limit) => Math.max(0.78 * limit, limit + c.over);
/** And on a free road. */
export const free = ({ v, a }, v0) => (v <= v0 ? a * (1 - (v / Math.max(0.1, v0)) ** 4) : Math.max(-2.6, (v0 - v) * 0.7));

/** How many seconds something needs for a way, that is v fast now, gains a, and never gets faster than top. */
const needs = (d, v, a, top) => { const m = Math.max(v, top), to = (m * m - v * v) / (2 * a); return d <= to ? (Math.sqrt(v * v + 2 * a * d) - v) / a : (m - v) / a + (d - to) / m; };

export class Drivers {
  cars = [];
  clock = 0;
  crashed = []; // who has just driven into something: whoever smashes things takes these over
  rescue = []; // who was called, see call()
  lost = []; // and those whose road is not on the map anymore: [what, site]
  counts = { in: 0, out: 0, late: 0, gone: 0 };
  eye = null; // where somebody looks from: [x, z] on the map
  #tidy = 0;
  #blocked = false; // does something lie on a road?
  closed = 0; // the most lanes of one road on which nobody gets through
  #free = [];
  #n = 0;
  #eye = null;

  /** hour: of the day, or 'rush'. busy: how many times as many cars as were counted. most: never more bodies than that. */
  constructor(net, { hour = 17, busy = 1, seed = 7, most = 4000, onRed = true, keep = null, covered = null } = {}) { // keep: who drove here before the map changed, covered(x, z): was this spot on it
    Object.assign(this, { net, hour, busy, most, onRed, chance: dice(seed) });
    this.#free = Array.from({ length: most }, (_, i) => most - 1 - i);
    for (const t of net.tracks) { t.cars = []; t.users = []; t.walls = null; t.parked = 0; }
    for (const l of net.lights) Object.assign(l, { on: 0, t: this.chance() * 20, state: 2, asked: [false, false] });
    this.merges = net.tracks.filter((t) => t.edge && t.prev.length > 1 && t.prev[0].joint.free);
    this.sources = net.edges.filter((e) => !e.trap && e.from.ins.every((o) => o.link === e.link || o.trap)).map((e) => ({ e, due: 0, queue: [] }));
    for (const s of this.sources) s.due = this.#gap(s.e);
    this.#n = keep?.newest ?? 0;
    if (keep) this.#keep(keep);
    this.#fill(keep ? covered : null);
  }
  get newest() { return this.#n; }

  // ---------------------------------------------------- who comes, and where they go

  /** Is there room on a ring for one more, and still a gap? When one of its lanes is full all the way around, nobody in it can move anymore. */
  #gap2(ring, i, car) {
    const { len, lanes, ways } = ring[Math.min(i, ring.length - 1)];
    let left = Math.min(len - 7, len * 0.85) - car.len - 2;
    for (const t of lanes) for (const c of t.cars) left -= c.len + 2;
    for (const w of ways) for (const u of w.users) if (u.car.t.edge ? u.from === Infinity && u.car.t.edge.ring !== ring : u.car.t === w) left -= u.car.len + 2; // on their way in, or from one part to the next
    return left > 0;
  }

  /** Cars per second on an edge. */
  rate(e) { return flow(e.busy, this.hour) * this.busy / 3600; }
  /** Seconds until the next one comes. */
  #gap(e) { const q = this.rate(e); return q > 1e-6 ? -Math.log(1 - this.chance() * 0.9999) / q : 1e9; }

  #kind(e) {
    const r = this.chance(), more = trucks(this.hour), part = Math.min(1, 0.6 / Math.max(1e-6, (e.busy.semis + e.busy.single) * more)) * more, semis = e.busy.semis * part, single = e.busy.single * part, h = this.hour === 'rush' ? 7.5 : this.hour, school = e.rank < 8 && ((h > 6.3 && h < 9) || (h > 13.8 && h < 16)) ? 0.012 : 0.0008;
    if (r < semis) return SEMI;
    if (r < semis + school) return BUS;
    if (r < semis + school + single) { let w = this.chance(); for (const [what, part, from, to, fast] of WORK) { const p = h >= from && h < to ? part * (e.rank > 7.4 ? fast : 1) : 0; if (w < p) return what; w -= p; } return 3; }
    const k = this.chance();
    if (k > 0.978) return k < 0.984 ? POLICE : k < 0.994 ? TAXI : h > 8 && h < 19 ? MAIL : 0;
    return k < 0.17 ? 2 : k < 0.58 ? 1 : 0;
  }

  /** One more on a lane, with its front at s. */
  #make(t, s, v, kind = this.#kind(t.edge)) {
    const { chance } = this, k = CARS[kind], wants = kind === SEMI ? 2 : 1;
    if (this.#free.length < wants) return null;
    const bell = Math.max(-2.2, Math.min(2.8, (chance() + chance() + chance() + chance() - 2) * 1.75)), pick = (list) => { let r = chance() * list.reduce((n, [w]) => n + w, 0); return list.find(([w]) => (r -= w) <= 0)?.[1] ?? list[0][1]; };
    const c = { id: this.#free.pop(), tow: wants > 1 ? this.#free.pop() : -1, kind, len: k.len, wide: k.wide, heavy: !!k.heavy, t, s, v, k: 0, over: k.heavy ? 0.4 + 1.5 * bell : 1.9 + 2.5 * bell, // meters per second over the limit, as measured at 25,000 places in New York: half drive some 4 mph too fast, every seventh 10
      T: k.heavy ? 1.6 + 0.2 * bell : Math.max(0.7, 1.12 - 0.2 * bell), h: 1, a: k.heavy ? (kind === SEMI ? 0.6 : 0.85) : 1.7 + 0.3 * bell, b: k.heavy ? 1.7 : 2.2, acc: 0, odo: chance() * 100, lat: 0, side: 0, stood: 0, route: [], plan: [], go: [], held: [], trail: [], next: chance() * 0.7, wait: 0, zip: null, blink: 0, paint: kind === BUS || k.own ? 0 : pick(k.heavy ? WHITES : PAINTS), polite: 0.1 + 0.3 * chance(), aside: 0, want: 0, slide: 0, give: 0, siren: false, there: 0, site: null, goal: null, born: ++this.#n };
    c.h = c.T;
    if (kind === SEMI) c.paintTow = pick(WHITES);
    let i = 0;
    while (i < t.cars.length && t.cars[i].s > s) i++;
    t.cars.splice(i, 0, c);
    this.#number(t);
    this.cars.push(c);
    this.#route(c);
    return c;
  }
  #number(t) { for (let i = 0; i < t.cars.length; i++) t.cars[i].k = i; }

  /** Takes over everybody who is on a road that is still there: each stays exactly where it is, with the number it had. Traffic lights go on, too. */
  #keep(old) {
    const CELL = 6, at = (x, z) => Math.floor(x / CELL) * 100003 + Math.floor(z / CELL), cells = new Map(), name = (t) => (t.edge ? `${t.edge.key}/${t.i}` : `${t.from.edge.key}/${t.from.i}>${t.to.edge.key}/${t.to.i}`), named = new Map(this.net.tracks.map((t) => [name(t), t])), used = new Set();
    for (const t of this.net.tracks) for (let i = 0; i < t.n; i++) { const k = at(t.x[i], t.z[i]), l = cells.get(k); if (l) l.push(t, i); else cells.set(k, [t, i]); }
    const same = old.net.flip === this.net.flip ? 1 : -1, find = (c) => { // the lane that runs through the spot where it is
      const o = c.t, u = Math.min(o.n - 1.0001, c.s / o.step), i = Math.floor(u), x = (o.x[i] + (o.x[i + 1] - o.x[i]) * (u - i)) * same, z = o.z[i] + (o.z[i + 1] - o.z[i]) * (u - i), hx = (o.x[i + 1] - o.x[i]) * same, hz = o.z[i + 1] - o.z[i], hl = Math.hypot(hx, hz) || 1, first = named.get(name(o));
      let best = null, low = 2;
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) {
        const l = cells.get(at(x + a * CELL, z + b * CELL)) ?? [];
        for (let k = 0; k < l.length; k += 2) for (let q = Math.max(0, l[k + 1] - 1); q <= Math.min(l[k].n - 2, l[k + 1]); q++) {
          const t = l[k], dx = t.x[q + 1] - t.x[q], dz = t.z[q + 1] - t.z[q], ll = Math.hypot(dx, dz) || 1, w = Math.max(0, Math.min(1, ((x - t.x[q]) * dx + (z - t.z[q]) * dz) / (ll * ll)));
          if ((dx * hx + dz * hz) / ll / hl < 0.9) continue;
          const d = Math.hypot(t.x[q] + dx * w - x, t.z[q] + dz * w - z) + (t === first ? 0 : 0.3) + (!t.edge === !o.edge ? 0 : 0.5);
          if (d < low) { low = d; best = [t, (q + w) * t.step]; }
        }
      }
      return best;
    };
    for (const c of old.cars) {
      const [t, s] = (c.id < this.most && c.tow < this.most && find(c)) || [];
      if (!t || t.cars.some((o) => Math.abs(o.s - s) < 1)) continue;
      const m = this.#make(t, s, c.v, c.kind);
      if (!m) continue;
      this.#free.push(m.id, ...(m.tow >= 0 ? [m.tow] : []));
      for (const k of ['id', 'tow', 'over', 'T', 'h', 'a', 'b', 'acc', 'odo', 'paint', 'paintTow', 'born', 'dy', 'lat', 'side', 'stood', 'blink', 'polite']) m[k] = c[k];
      if (!t.edge) { const u = { car: m, from: m.odo - s }; t.users.push(u); m.held.push([t, u, u.from + t.len + m.len]); } // it is on its way through a junction, so that way is taken
      if (c.site) { // somebody who was called stays that
        for (const k of ['siren', 'there', 'site', 'aside', 'want', 'set', 'lights']) m[k] = c[k];
        this.rescue.push(m);
        if (m.there) { m.goal = { t, s }; t.parked++; } else { this.#lead(m); this.#route(m); }
      }
      for (const o of c.trail) { const w = named.get(name(o)); if (!w) break; m.trail.push(w); }
      used.add(c.id); if (c.tow >= 0) used.add(c.tow);
    }
    this.#free = this.#free.filter((i) => !used.has(i));
    for (const c of old.rescue) if (!used.has(c.id)) this.lost.push([Object.keys(RESCUE).find((k) => RESCUE[k].kind === c.kind), c.site.n]);
    this.cars.sort((a, b) => a.born - b.born);
    const lights = new Map(old.net.lights.flatMap((l) => l.phases.flatMap((p, i) => p.map((e) => [e.key, [l, i]]))));
    for (const l of this.net.lights) { const [o, i] = lights.get(l.phases[0][0]?.key) ?? []; if (o) Object.assign(l, { on: i ? 1 - o.on : o.on, t: o.t, state: o.state, asked: i ? [...o.asked].reverse() : [...o.asked] }); }
  }

  /** As many as belong on every road at this hour, standing there from the start. covered(x, z): is this a spot where they are already? */
  #fill(covered) {
    const { flip } = this.net;
    for (const e of this.net.edges) {
      if (e.trap) continue;
      const v = Math.min(e.limit, 27) * (e.to.light ? 0.75 : 0.95), each = this.rate(e) / v / e.n;
      for (const t of e.lanes) {
        let s = t.len + Math.log(1 - this.chance() * 0.9999) / Math.max(each, 1e-6);
        while (s > 1 && each > 1e-6) {
          const kind = this.#kind(e), len = CARS[kind].len, i = Math.min(t.n - 1, Math.floor(s / t.step)), k = kind === SEMI && e.n > 2 && t.i === 0 ? 0 : kind;
          if (s > Math.min(6, t.len * 0.5) && !covered?.(t.x[i] * flip, t.z[i])) this.#make(t, s, Math.min(v, t.cap[i]) * 0.92, k);
          s -= len + CLOSE + v * 0.7 + Math.max(0, -Math.log(1 - this.chance() * 0.9999) * (1 / each - len - CLOSE - v * 0.7));
        }
      }
    }
  }

  /** Goes on planning which roads it takes, far enough ahead. */
  #route(c) {
    let e = c.route.at(-1) ?? c.t.edge ?? c.t.to.edge, far = c.route.reduce((s, r) => s + r.len, 0);
    const want = Math.max(500, 22 * e.limit);
    for (let i = 0; far < want && e.next.length && i < 12; i++) {
      const wayOut = e.wayOut, sum = [];
      let all = 0;
      for (const f of e.next) {
        const bend = Math.abs(Math.atan2(Math.sin(f.wayIn - wayOut), Math.cos(f.wayIn - wayOut)));
        let w = (c.kind === SEMI ? f.busy.cars * f.busy.semis + 0.3 : c.heavy && c.kind !== BUS ? f.busy.cars * f.busy.single + 1 : f.busy.cars + 40) * (bend > 1.95 ? 0.04 : 1 - 0.25 * Math.min(2, bend)) * (c.route.includes(f) || f === c.t.edge ? 0.02 : 1);
        if (c.heavy && f.rank < 3 && !HOME.has(c.kind)) w *= 0.03;
        sum.push(all += w);
      }
      const r = this.chance() * all;
      e = e.next[Math.max(0, sum.findIndex((s) => r <= s))];
      c.route.push(e);
      far += e.len;
    }
    this.#plan(c);
  }

  /** From lane a, how does it get to road e, and best to a lane that leads on to road f? */
  #way(a, e, f) {
    let best = null, low = Infinity;
    for (const c of a.next) {
      if (c.to.edge !== e) continue;
      const miss = f ? Math.min(9, ...c.to.edge.lanes.filter((l) => l.next.some((x) => x.to.edge === f)).map((l) => Math.abs(l.i - c.to.i))) : 0, bad = miss * 3 + (c.to.cars.length ? c.to.cars.length * 5 / c.to.len : 0) + (c.to.left && c.from.edge.kind !== 'motorway' ? 0 : 0.01);
      if (bad < low) { low = bad; best = c; }
    }
    return best;
  }

  /** The lanes it will really drive along from here, one after the other. fresh: all of it anew, else only what is missing at its end. */
  #plan(c, fresh = false) {
    const plan = c.plan;
    let t = c.t, i = 0, far = 0;
    if (fresh || plan.lost !== undefined || !plan.length) {
      plan.length = 0;
      delete plan.lost;
      if (t.joint) { t = t.to; plan.push(t); far = t.len; if (c.route[0] === t.edge) i = 1; }
    } else for (const q of plan) { far += q.len; if (q.edge) { t = q; if (c.route[i] === q.edge) i++; } }
    while (i < c.route.length + 1 && far < 420) {
      const e = c.route[i], w = e ? this.#way(t, e, c.route[i + 1]) : null, x = w ?? t.next[0];
      if (!x) break;
      plan.push(x, x.to);
      far += x.len + x.to.len;
      if (!w) { if (!e) break; plan.lost = i; break; } // this lane does not lead there
      t = x.to; i++;
    }
    if (plan.lost !== undefined && plan.length && c.route[plan.lost] && plan.at(-1).edge === c.route[plan.lost]) delete plan.lost;
    for (const g of [...c.go]) if (!plan.includes(g.c)) this.#back(c, g); // it goes elsewhere now
  }

  // ---------------------------------------------------- lights, and who goes first

  /** What a light shows for a way through: 2 green, 1 yellow, 0 red. State 3 is the green arrow: only those who turn left may go. */
  static shows(light, phase, turn = 0) { return light.on !== phase ? 0 : light.state === 3 ? (turn < 0 ? 2 : 0) : light.state; }

  #light(l, dt) {
    l.t += dt;
    if (l.until > this.clock) { // a siren is on its way: green for it, as soon as the others are out of there
      if (l.state > 1 && (l.on !== l.first || l.state === 3)) { l.state = 1; l.t = 0; l.again = l.on === l.first; } else if (l.state === 2) { l.t = Math.min(l.t, SHORTEST); return; } else if (l.state === 1 && l.on === l.first) l.again = true;
    }
    if ((l.look = (l.look ?? 0) - dt) < 0) { l.look = 0.5; l.asked = l.phases.map((all) => all.some((e) => e.lanes.some((t) => { const c = t.cars.find((x) => x.s < e.stop + 1 && !x.there); return c && e.stop - c.s < 42; }))); }
    const { on } = l, other = 1 - on, lefts = () => l.phases[on].some((e) => e.lanes.some((t) => { const c = t.cars.find((x) => x.s < e.stop + 1); return c && e.stop - c.s < 9 && (c.go.length || c.stood > 4) && c.plan[0]?.turn < 0 && !c.plan[0].joint.free; }));
    if (l.state === 3) { if (l.t > 14 || (l.t > 4 && !lefts())) { l.state = 2; l.t = 0; } }
    else if (l.state === 2 && l.t > LONGEST[on] - 8 && l.phases[on].some((e) => e.lanes.some((t) => t.cars.some((c) => c.wait > 35 && e.stop - c.s < 9 && c.s < e.stop + 1 && c.plan[0]?.turn < 0)))) { l.state = 1; l.t = 0; l.again = !l.asked[other]; }
    else if (l.state === 2) { if (l.asked[other] && l.t > SHORTEST && (l.t > LONGEST[on] || !l.asked[on])) { l.state = 1; l.t = 0; } else if (!l.asked[other] && l.t > LONGEST[on]) l.t = LONGEST[on] - 6; }
    else if (l.state === 1) { if (l.t > YELLOW) { l.state = 0; l.t = 0; } }
    else if (l.t > CLEAR) { const to = l.on = l.again ? on : other; l.again = false; l.t = 0; l.state = 2; if (!(l.until > this.clock) && l.phases[to].some((e) => e.lanes.some((t) => t.cars.some((c) => c.s < e.stop + 1 && e.stop - c.s < 16 && c.stood > 4 && c.plan[0]?.turn < 0)))) l.state = 3; }
  }

  /** Does somebody on the way o go before somebody on the way c? all: c waits for everybody. */
  #before(o, c, all) {
    const j = c.joint, a = o.from.edge, b = c.from.edge;
    if (j.light) {
      const go = Drivers.shows(j.light, a.phase, o.turn);
      if (go === 0) return false;
      if (all) return true;
    } else if (j.every) return false;
    else if (!!a.waits !== !!b.waits) return !!b.waits;
    if (c.turn < 0 && o.turn >= 0 && Math.cos(a.wayOut - b.wayOut) < -0.3) return true; // left turns wait for those coming the other way
    if (o.turn < 0 && c.turn >= 0) return false;
    return !j.light && a.rank > b.rank + 0.2;
  }

  /** May it go through there now? d: from its front to the line. */
  #may(car, c, d) {
    const j = c.joint, e = c.from.edge, { v } = car;
    let all = false;
    if (j.light) {
      const g = Drivers.shows(j.light, e.phase, c.turn);
      if (g === 1 && d > v * v / 6.4 && !(c.turn < 0 && car.stood > 2 && d < 4)) return false;
      if (g === 0) { if (c.turn <= 0 || !this.onRed || car.stood < 1 || d > 4) return false; all = true; }
    } else if (!car.siren && (j.every || e.sign === 'stop') && (car.stood < 0.5 || d > 4)) return false;
    if (!car.siren && !this.#room(c, car)) return false;
    if (c.to.edge.ring && !e.ring && !this.#gap2(c.to.edge.ring, c.to.i, car)) return false;
    if (car.wait < 25 && d > v * v / 4.4) for (const x of c.conflicts) { const f = x.with.from.cars[0]; if (f && f.wait > 40 && !f.there && !f.go.length && f.plan[0] === x.with && x.with.from.edge.stop - f.s < 4 && !(j.light && !Drivers.shows(j.light, x.with.from.edge.phase, x.with.turn))) return false; } // who has waited that long is let in
    const skip = car.len + (e.len - e.stop), top = Math.max(3, Math.min(c.limit, c.cap[0]) + 1);
    for (const x of c.conflicts) {
      const o = x.with;
      for (const u of o.users) if (u.car !== car && !(u.car.odo - u.from > x.oOut + u.car.len)) return false;
      if (car.siren) continue; // only who is in there already
      if (this.rescue.length && o.from.cars.some((f) => f.siren && f.plan[0] === o && o.from.edge.stop - f.s < GIVE)) return false;
      if (j.every) { const f = o.from.cars[0]; if (f && !f.there && f.stood > car.stood && o.from.edge.stop - f.s < 4 && f.stood < 25 && f.plan[0] === o) return false; continue; }
      if (!this.#before(o, c, all)) continue;
      const mine = needs(Math.max(0, d) + skip + x.out, v, car.a, top) + 0.8;
      for (const f of o.from.cars) {
        if (f.go.length || f.there || f.s > o.from.edge.stop + 1) continue;
        if (f.plan[0] !== o || (car.wait > 45 && f.wait < car.wait)) break; // who has waited that long goes, but not in front of somebody who has waited longer
        const far = o.from.edge.stop - f.s + x.oIn;
        if (needs(far, f.v, f.a, Math.max(f.v, 0.8 * o.limit)) < mine && (f.stood < 5 || this.#room(o, f))) return false; // unless that one cannot go on anyway
        break;
      }
    }
    return true;
  }

  /** Is there a place for it behind the junction? Nobody stops in the middle of one. */
  #room(c, car) {
    const to = c.to.parked ? { ...c.to, cars: c.to.cars.filter((x) => !x.there) } : c.to, [last, gap] = Drivers.ahead(to, 0, to.cars.length);
    let room = last ? Math.min(to.len, gap + last.v * 1.6) : to.len, stand = (to.edge ? Math.min(to.len, to.edge.stop) : to.len) + 1.2; // now, and if everybody there had to stop: the light behind it may turn red
    for (const x of to.cars) stand -= x.len + 2;
    if (stand < room) room = stand;
    let others = to.cars.length;
    for (const p of to.prev) for (const u of p.users) if (u.car !== car && (u.from === Infinity ? p !== c : u.car.t === p)) { room -= u.car.len + 2; others++; } // who is still coming. On its own way only those behind it are not in yet
    return !others || room > Math.min(car.len + 1.2, to.len - 0.5); // an empty one always takes one, however short it is
  }

  #let(car, c) { const u = { car, from: Infinity }; c.users.push(u); car.go.push({ c, u }); }
  #back(car, g) { const i = g.c.users.indexOf(g.u); if (i >= 0) g.c.users.splice(i, 1); car.go.splice(car.go.indexOf(g), 1); }

  // ---------------------------------------------------- driving

  /** Where lanes flow into each other, everybody lets one in: whoever is closer to that spot goes first. */
  #zipper() {
    for (const c of this.cars) c.zip = null;
    for (const t of this.merges) {
      let some = 0;
      for (const p of t.prev) if (p.cars.length || p.from.cars.length) some++;
      if (some < 2) continue;
      const list = [], reach = Math.min(180, 25 + t.limit * 6);
      for (const p of t.prev) {
        for (const c of p.cars) list.push([p.len - c.s, c, p]);
        for (const c of p.from.cars) { const d = p.from.len - c.s + p.len; if (d > reach) break; if (c.plan[0] === p) list.push([d, c, p]); }
      }
      list.sort((a, b) => a[0] - b[0] || a[1].born - b[1].born);
      for (let i = 1; i < list.length; i++) {
        const [d, c, p] = list[i];
        for (let k = i - 1; k >= 0; k--) { const [e, o, q] = list[k]; if (q === p) break; if (q.from === p.from) continue; c.zip = [d - e - o.len, o.v, d, o.len]; break; }
      }
    }
  }

  // ---------------------------------------------------- when something blew up

  /** Something happened there: one of that kind (RESCUE) comes from somewhere around, as fast as it can. x, z: on the map, site: a number for that place, see leave(), there: it has been there for a while already. Gives how far it has to drive, in meters, or null when nobody can get there. */
  call(x, z, what = 'police', site = 0, there = false) {
    const { kind, over, a } = RESCUE[what], k = CARS[kind], place = { x, z, n: site, tries: 0 }, goal = this.#place(place, k.len);
    if (!goal) return null;
    if (there) {
      if (goal.t.cars.some((c) => c.s - c.len < goal.s + 2 && c.s > goal.s - k.len - 2)) return null; // somebody is right there: later
      const c = this.#make(goal.t, goal.s, 0, kind);
      if (!c) return null;
      Object.assign(c, { site: place, goal, there: this.clock || 0.1, aside: SHOULDER, want: SHOULDER, set: { over, a, b: 3, T: 0.8, polite: 0 } });
      goal.t.parked++;
      this.rescue.push(c);
      return 0;
    }
    const all = ways(goal.t.edge), want = 420 + 480 * this.chance(), { flip } = this.net;
    let best = null, low = Infinity;
    for (const [e, { far }] of all) {
      if (e === goal.t.edge || far < 240 || e.len < 35 || e.round || e.link.spans.some((p) => p.tunnel)) continue;
      const t = e.lanes.at(-1), s = t.len * (0.35 + 0.4 * this.chance()), i = Math.floor(s / t.step), seen = this.eye ? Math.hypot(t.x[i] * flip - this.eye[0], t.z[i] - this.eye[1]) : 999;
      if (t.walls || t.cars.some((c) => c.s - c.len < s + 9 && c.s > s - k.len - 14)) continue;
      const bad = Math.abs(far - want) + 3 * Math.max(0, 240 - seen) + (e.rank < 3 ? 120 : 0) + 150 * this.chance(); // nobody should see where it comes from
      if (bad < low) { low = bad; best = [t, s, i]; }
    }
    const c = best && this.#make(best[0], best[1], 0.9 * Math.min(best[0].limit, best[0].cap[best[2]]), kind);
    if (!c) return null;
    Object.assign(c, { siren: true, site: place, goal, set: { over, a, b: 3, T: 0.8, polite: 0 } });
    this.rescue.push(c);
    this.#lead(c, all);
    this.#route(c);
    return Math.round(all.get(best[0].edge).far);
  }
  /** Where one of them can stop. The next one stops a little farther away. */
  #place({ x, z, n }, long, but = null) { const taken = this.rescue.filter((o) => o !== but && o.goal).map((o) => ({ ...o.goal, long: o.len })); return stop(this.net, x, z, { want: 18 + 6 * this.rescue.filter((o) => o !== but && o.site.n === n).length, long, taken }); }

  /** The way to where it has to be. When that is closed by now, it stops somewhere else. */
  #lead(c, all = null) {
    const { goal } = c, here = c.t.edge ?? c.t.to.edge;
    Object.assign(c, c.set, { h: Math.min(c.h, c.set.T) });
    if (!goal || !this.net.edges.includes(goal.t.edge) || goal.t.walls?.some((w) => w < goal.s + 2)) { c.goal = this.#place(c.site, c.len, c); all = null; }
    c.route.length = c.plan.length = 0;
    if (!c.t.edge) c.route.push(here);
    all = c.goal && (all ?? ways(c.goal.t.edge));
    if (!all?.has(here) && ++c.site.tries > 6) { this.#home(c); return; } // it does not find a way
    for (let m = all?.get(here); m?.next; m = all.get(m.next)) c.route.push(m.next);
  }
  /** It is not needed anymore, and from now on drives like everybody else. */
  #home(c) {
    if (c.there) c.t.parked--;
    const k = CARS[c.kind], i = this.rescue.indexOf(c);
    if (i >= 0) this.rescue.splice(i, 1);
    Object.assign(c, { siren: false, there: 0, site: null, goal: null, want: 0, over: 1, a: k.heavy ? 0.85 : 1.7, b: k.heavy ? 1.7 : 2.2, T: k.heavy ? 1.6 : 1.1, polite: 0.25, stood: 0, wait: 0 });
    c.route.length = c.plan.length = 0;
    if (!c.t.edge) c.route.push(c.t.to.edge);
  }
  /** All of them go home, or only those from one place. */
  leave(site = null) { for (const c of [...this.rescue]) if (site === null || c.site.n === site) { this.#home(c); this.#route(c); } }

  /** Ahead of a siren the lights turn green, as they do for the real ones, and everybody makes way, also those who come the other way. */
  #clear(c) {
    const { t, s } = c, until = this.clock + 1.2, give = (o, far) => { if (far > -8 && far < GIVE && !o.site) o.give = until; }, other = (e, at) => {
      if (e.n > 1 || e.one) return;
      e.twin ??= this.net.edges.find((o) => o.link === e.link && o.dir !== e.dir) ?? false;
      if (e.twin) for (const o of e.twin.lanes[0].cars) give(o, e.len - o.s - at);
    };
    for (let k = c.k - 1; k >= 0; k--) give(t.cars[k], t.cars[k].s - s);
    if (t.edge) other(t.edge, s);
    let d = t.len - s, edge = t.edge;
    for (const q of c.plan) {
      if (d > 170) break;
      if (q.joint?.light && edge) Object.assign(q.joint.light, { first: edge.phase, until: this.clock + 1.5 });
      if (d < GIVE) for (const o of q.cars) give(o, d + o.s);
      if (d < GIVE && q.edge) other(q.edge, -d);
      d += q.len;
      edge = q.edge ?? null;
    }
  }
  /** Can c drive past o on the same lane? Everybody gets past those who have parked there, and a siren past everybody who has pulled over or hardly moves. */
  static past(c, o) { return o.there ? o.aside > 1.1 : c.siren && !o.site && o.v < 4.5; }

  #think(c, dt) {
    if (c.there) { c.v = c.acc = c.wait = c.stood = c.blink = 0; return; }
    const { t, v, s } = c, reach = Math.max(28, v * 3 + v * v / 3.4), i = Math.max(0, Math.min(t.n - 1, Math.floor(s / t.step)));
    let v0 = Math.min(likes(c, t.limit), t.cap[i] >= t.limit - 0.01 ? Infinity : t.cap[i] * 1.04), a = Infinity, d = t.len - s;
    const behind = (gap, u, by) => { const x = follow(c, gap, u); if (x < a) { a = x; c.by = by; } };
    c.by = null; // whom, or what, it is waiting for
    c.hold = Infinity; // it must not roll any farther
    let k = c.k - 1, tight = 0; // how far it has to go to the left, to get past somebody
    const stops = c.goal?.t.edge, beside = (o, gap = 0) => { if (gap < 45 && gap < end) tight = Math.max(tight, Math.min(2.4, (c.wide + o.wide) / 2 + 0.35 - o.aside)); };
    let end = stops && stops === t.edge ? c.goal.s - s : Infinity; // so far it still has to go
    if (c.siren || t.parked) {
      while (k >= 0 && (Drivers.past(c, t.cars[k]) || (c.siren && !t.cars[k].site && t.cars[k].s - t.cars[k].len < s))) { // whoever is beside somebody already does not fall back anymore
        beside(t.cars[k], t.cars[k].s - t.cars[k].len - s); k--; }
      for (let j = c.k + 1; j < t.cars.length && t.cars[j].s > s - c.len - 1.5; j++) if (c.siren || Drivers.past(c, t.cars[j])) beside(t.cars[j]);
    }
    const ahead = t.cars[k];
    let open = !ahead;
    c.h += (c.T - c.h) * dt / 14;
    if (ahead && ahead !== c.lead) { const g = (ahead.s - ahead.len - s - CLOSE) / Math.max(1, v); if (g < c.h) c.h = Math.max(0.4, g); } // somebody has moved in there: one bears that for a while, and only then falls back
    c.lead = ahead;
    if (ahead) behind(ahead.s - ahead.len - s, ahead.v, ahead);
    else if (t.edge) for (const x of t.next) { const l = x.cars.at(-1); if (l && l.s - l.len < 1 && x !== c.plan[0]) behind(d + l.s - l.len, l.v, l); } // it turns off, but its tail is still here
    if (t.walls) for (const w of t.walls) if (w > s - 3) { behind(Math.max(0.2, w - s - 1.5), 0, 'wall'); break; }
    let edge = t.edge;
    const park = (far) => { behind(Math.max(0.2, far + CLOSE), 0, 'goal'); if (far < 40) c.want = SHOULDER; if (v < 0.4 && far < 3.5) { c.there = this.clock; c.siren = false; c.want = SHOULDER; t.parked++; for (const g of [...c.go]) this.#back(c, g); } };
    c.want = 0;
    if (end < Infinity) park(end);
    for (const q of c.plan) {
      if ((d > reach && !(q.joint && d < 60)) || d > end) break;
      if (stops && stops === q.edge && end === Infinity) end = d + c.goal.s;
      if (open && q.cars.length) {
        let j = q.cars.length - 1;
        if (c.siren || q.parked) while (j >= 0 && Drivers.past(c, q.cars[j])) { beside(q.cars[j], d + q.cars[j].s - q.cars[j].len); j--; }
        const l = q.cars[j];
        if (l && l !== c) { behind(d + l.s - l.len, l.v, l); open = false; }
      }
      if (stops && stops === q.edge) park(end);
      if (q.walls) for (const w of q.walls) { behind(Math.max(0.2, d + w - 1.5), 0, 'wall'); break; }
      const top = Math.min(q.cap[0] >= q.limit - 0.01 ? Infinity : q.cap[0] * 1.04, likes(c, q.limit));
      if (top < v0) v0 = Math.min(v0, Math.sqrt(top * top + 3.2 * Math.max(0, d)));
      if (q.joint && !q.joint.free && edge) {
        const line = d - (edge.len - edge.stop), g = c.go.find((x) => x.c === q), slow = !q.joint.light && edge.waits;
        if (g && g.u.from === Infinity && q.joint.light && Drivers.shows(q.joint.light, edge.phase, q.turn) < 2 && line > v * v / 6.4 + 1 && !(line < 4)) this.#back(c, g);
        else if (g && g.u.from === Infinity && v < 1 && line > 7) this.#back(c, g);
        if (!c.go.some((x) => x.c === q)) {
          if (slow) v0 = Math.min(v0, Math.sqrt(16 + 3.2 * Math.max(0, line)));
          const turn = edge === t.edge ? !ahead || ahead.go.length > 0 : open; // not before the one ahead
          if (line > -edge.len + edge.stop - 1 && line < v * v / 4.4 + v * 0.8 + 7) { if (turn && this.#may(c, q, line)) this.#let(c, q); else { const x = Math.max(-HARD, follow({ v, T: 0.35, a: c.a, b: c.b }, Math.max(0.3, line + CLOSE - 1.1), 0)); if (x < a) { a = x; c.by = q; } if (edge === t.edge) c.hold = t.len - 0.05; } }
        }
      }
      d += q.len;
      edge = q.edge ?? null;
    }
    if (tight > 0 && !c.there) { v0 = Math.min(v0, c.siren ? 11 : 7); c.want = -tight; }
    if (c.give > this.clock && !c.siren && !tight && t.edge && !t.right && t.len - s > 6) { v0 = Math.min(v0, 3); c.want = 1.4; } // to the right, and slow
    if (c.zip) { // the one from the other lane counts as the one ahead, more and more the closer they get: so they sort themselves in on the way there, and nobody has to stop
      const [gap, u, far, len] = c.zip, near = 10 + 0.8 * v, zone = Math.max(near + 12, Math.min(180, 25 + 6 * v)), x = far < zone ? follow({ v, h: 0.5, a: c.a, b: c.b }, Math.max(0.4, gap + (len + CLOSE + 0.5 * v) * Math.max(0, (far - near) / (zone - near))), u) : Infinity;
      if (x < a) a = x;
    }
    if (c.let) { const x = follow({ v, T: c.T * 0.6, a: c.a, b: c.b }, Math.max(1, c.let[0]), c.let[1]); if (x < a) a = Math.min(a, Math.max(x, -1.4)); c.let = null; }
    c.acc += (Math.max(-HARD, Math.min(a, free(c, v0))) - c.acc) * Math.min(1, dt / 0.18);
    if (c.acc < 0 && a < c.acc) c.acc = Math.max(-HARD, a); // the foot is faster on the brake than on the gas
    c.wait = v < 0.5 ? c.wait + dt : 0;
    c.stood = v < 0.35 ? c.stood + dt : v > 1 ? 0 : c.stood;
  }

  #move(c, dt) {
    if (c.aside !== c.want) { const most = Math.max(c.site ? 0.6 : 0, Math.min(1.5, 0.28 * c.v)) * dt, to = c.want - c.aside, by = Math.abs(to) <= most ? to : Math.sign(to) * most; c.aside += by; c.slide = by / dt; } else c.slide = 0;
    if (c.there) return true;
    const v = Math.max(0, c.v + c.acc * dt), way = (c.v + v) / 2 * dt;
    c.v = v < 0.02 && c.acc < 0.05 ? 0 : v;
    c.s += way;
    c.odo += way;
    if (c.s > c.hold && v < 3) { c.odo -= c.s - c.hold; c.s = c.hold; c.v = 0; }
    if (c.lat) { const step = Math.max(0.35, Math.min(1.25, 0.35 + v * 0.06)) * dt * (0.35 + 1.3 * Math.sin(Math.PI * Math.min(1, Math.max(0.06, 1 - Math.abs(c.lat) / c.width)))) * (v > 0.3 ? 1 : 0); c.lat = Math.abs(c.lat) <= step ? 0 : c.lat - Math.sign(c.lat) * step; c.side = -Math.sign(c.lat) * step / dt; if (!c.lat) { c.side = 0; c.blink = 0; } }
    if (c.k > 0 && (c.siren || c.t.parked)) while (c.k > 0 && c.t.cars[c.k - 1].s < c.s) { const l = c.t.cars, i = c.k, o = l[i - 1]; l[i - 1] = c; l[i] = o; c.k = i - 1; o.k = i; } // it is past that one
    while (c.s > c.t.len) {
      const from = c.t, to = c.plan.shift();
      if (!to) return false;
      if (to.walls && c.v > 3 && to.walls[0] < 1) { this.crashed.push(c); return false; }
      from.cars.splice(c.k, 1);
      this.#number(from);
      c.s -= from.len;
      c.t = to;
      c.trail.unshift(from);
      if (c.trail.length > 7) c.trail.pop();
      let i = to.cars.length;
      while (i > 0 && to.cars[i - 1].s < c.s) i--; // hardly ever: two that came from different lanes
      to.cars.splice(i, 0, c);
      this.#number(to);
      if (to.joint) { const g = c.go.find((x) => x.c === to); if (g) { g.u.from = c.odo - c.s; c.held.push([to, g.u, g.u.from + to.len + c.len]); c.go.splice(c.go.indexOf(g), 1); } c.blink = to.turn && !to.joint.free ? to.turn : 0; } else {
        c.blink = 0;
        if (c.route[0] === to.edge) c.route.shift(); else { c.route.length = c.plan.length = 0; if (c.goal) this.#lead(c); } // it had to go another way
        this.#route(c);
      }
    }
    for (let i = c.held.length; i--;) if (c.odo > c.held[i][2]) { const [x, u] = c.held[i], k = x.users.indexOf(u); if (k >= 0) x.users.splice(k, 1); c.held.splice(i, 1); }
    if (c.t.walls && c.v > 3 && c.t.walls.some((w) => w > c.s - 1.5 && w < c.s + c.v * dt + 0.2)) { this.crashed.push(c); return false; }
    return true;
  }

  /** Lanes from which it can go where it wants to. Null: all of them. */
  #good(c) { const e = c.t.edge, f = c.route[0]; if (!f || e.n < 2) return null; const all = e.lanes.filter((t) => t.next.some((x) => x.to.edge === f)); return all.length && all.length < e.n ? all : null; }

  /** Who is ahead of s on a lane, also with only its tail there: [car, how far ahead its rear is]. */
  static ahead(t, s, i) {
    if (i > 0) { const l = t.cars[i - 1]; return [l, l.s - l.len - s]; }
    let best = null, low = Infinity;
    for (const x of t.next) for (const [q, d] of [[x, t.len], [x.to, t.len + x.len]]) { const l = q.cars.at(-1), gap = l ? d + l.s - l.len - s : Infinity; if (gap < low) { low = gap; best = l; } }
    return [best, low];
  }
  /** And who comes behind: [car, how far its front is behind s]. */
  static behind(t, s, i) {
    if (i < t.cars.length) return [t.cars[i], s - t.cars[i].s];
    let best = null, low = Infinity;
    for (const x of t.prev) for (const [q, d] of [[x, x.len], [x.from, x.len + x.from.len]]) { const f = q === x ? q.cars[0] : q.cars.find((c) => c.plan[0] === x), gap = f ? s + d - f.s : Infinity; if (gap < low) { low = gap; best = f; } }
    return [best, low];
  }

  /** How little one likes to be on a lane that flows into another one soon: better to get out of the way in time. */
  static narrow(t, s, sure) { let bad = 0; if (t.len - s < 600) for (const x of t.next) if (x.merge && (!sure || x.to.edge === sure)) bad = Math.max(bad, (1 - (t.len - s) / 600) * (t.right ? 0.55 : 1.1)); return bad; }

  /** Would another lane be better? */
  #lane(c) {
    const { t, s } = c, e = t.edge;
    if (!e || e.n < 2 || c.lat || c.there || c.go.length || s < c.len + 3 || t.len - s < Math.max(8, c.v * 0.7) || (e.round && e.n < 2)) return;
    const last = c.goal?.t.edge === e, good = last ? [c.goal.t] : this.#good(c), left = (last ? c.goal.s : e.stop) - s, need = good && !good.includes(t), toward = need ? Math.sign(good.reduce((b, g) => (Math.abs(g.i - t.i) < Math.abs(b.i - t.i) ? g : b)).i - t.i) : 0, many = need ? Math.min(...good.map((g) => Math.abs(g.i - t.i))) : 0;
    const press = need ? Math.max(0, Math.min(1, 1.15 - left / (many * Math.max(160, 9 * c.v)))) : 0; // how close it gets
    const [ahead, gap] = Drivers.ahead(t, s, c.k), now = this.#on(c, t, ahead, gap), back = t.cars[c.k + 1];
    const tight = need ? 0 : Drivers.narrow(t, s, c.route[0]);
    let best = null, gain = need ? -Infinity : c.siren ? 0.08 : 0.22;
    for (const o of [t.left, t.right]) {
      if (!o) continue;
      const dir = o.i - t.i;
      if (need && dir !== toward) continue;
      if (!need && good && !good.includes(o)) continue;
      if (c.heavy && o.i === 0 && e.n > 2 && !need && !c.siren) continue; // no trucks in the left lane
      let i = 0;
      while (i < o.cars.length && o.cars[i].s > s) i++;
      const [lead, room] = Drivers.ahead(o, s, i), [next, after] = Drivers.behind(o, s - c.len, i);
      if (room < 1.5 + 0.25 * c.v * (1 - 0.6 * press) || after < 1.2 + 0.18 * (next?.v ?? 0) * (1 - 0.6 * press) || (next && next.lat) || (lead && lead.lat && room < 8)) { if (need && press > 0.25) this.#ask(c, next, after, lead, room, dir); continue; }
      const mine = this.#on(c, o, lead, room), theirs = next ? follow({ v: next.v, h: next.T * 0.6, a: next.a, b: next.b }, after, c.v) : 0, before = next ? (lead ? follow(next, after + c.len + room, lead.v) : free(next, likes(next, o.limit))) : 0;
      if (theirs < -(2.6 + 3.2 * press) || mine < -(2.6 + 3.2 * press)) { if (need && press > 0.25) this.#ask(c, next, after, lead, room, dir); continue; }
      const old = back ? (ahead ? follow(back, s - back.s + gap, ahead.v) : 0.3) - follow(back, s - c.len - back.s, c.v) : 0;
      const plus = need ? press * 6 + 1 + mine - now : mine - now + tight - Drivers.narrow(o, s, c.route[0]) + c.polite * (Math.max(-2, theirs - before) + Math.min(1, Math.max(0, old))) + (dir > 0 ? 0.1 : -0.06) + (c.heavy && dir > 0 ? 0.25 : 0);
      if (plus > gain) { gain = plus; best = [o, dir, i]; }
    }
    if (!best) return;
    const [o, dir, i] = best;
    t.cars.splice(c.k, 1);
    o.cars.splice(i, 0, c);
    this.#number(t); this.#number(o);
    c.t = o;
    c.lat = -dir * e.wide;
    c.width = e.wide;
    c.blink = dir;
    this.#plan(c, true);
  }

  /** How it would drive on a lane behind that one. */
  #on(c, t, lead, gap) {
    let a = lead ? follow(c, gap, lead.v) : free(c, likes(c, t.limit));
    if (t.walls) for (const w of t.walls) if (w > c.s - 2) { const d = w - c.s - 1.5; if (d < 160) a = Math.min(a, d < 1 ? -HARD : follow(c, d, 0) - Math.max(0, 1.4 - d / 100)); break; }
    return a;
  }
  /** It has to get over: whoever is there now makes some room. */
  #ask(c, next, after, lead, room, dir) { c.blink = dir; if (next && !next.heavy && after < 40) next.let = [Math.max(1, after), c.v]; if (lead && room < 30) c.let = [Math.max(1, room), lead.v]; }

  /** One tenth of a second or so. */
  step(dt = 0.1) {
    this.clock += dt;
    for (const c of this.rescue) if (c.siren) this.#clear(c);
    for (const l of this.net.lights) this.#light(l, dt);
    this.#come(dt);
    this.#zipper();
    for (const c of this.cars) this.#think(c, dt);
    const gone = [];
    for (const c of this.cars) if (!this.#move(c, dt)) gone.push(c);
    for (const c of gone) { if (!this.crashed.includes(c)) this.counts.out++; this.#drop(c); }
    if ((this.#tidy -= dt) < 0) { // in a gridlock, where everybody waits for everybody, one after the other gives up, as long as nobody is there to see it
      this.#tidy = 2;
      if (!this.#blocked) for (const c of this.cars.filter((o) => o.wait > 165 && o.by?.joint)) { const { flip } = this.net, x = c.t.x[0] * flip, z = c.t.z[0]; if (!this.eye || Math.hypot(x - this.eye[0], z - this.eye[1]) > 260) { this.#drop(c); this.counts.gone++; } }
    }
    for (const c of this.cars) if ((c.next -= dt) < 0) { c.next = 0.5 + 0.3 * this.chance(); this.#lane(c); }
  }

  #come(dt) {
    for (const o of this.sources) {
      if ((o.due -= dt) < 0) { o.due = this.#gap(o.e); if (o.queue.length < 6) o.queue.push(this.#kind(o.e)); else this.counts.late++; }
      if (!o.queue.length) continue;
      const { e } = o, kind = o.queue[0], heavy = CARS[kind].heavy, lanes = heavy && e.n > 2 ? e.lanes.slice(1) : e.lanes, room = (t) => Math.min(99, Drivers.ahead(t, 0, t.cars.length)[1]); // also past the end of a short piece of road
      const t = lanes.reduce((a, b) => (room(b) > room(a) + 3 ? b : a)), r = room(t), [l] = Drivers.ahead(t, 0, t.cars.length), v = Math.min(e.limit * 0.97, t.cap[0], t.next.some((x) => !x.joint.free) ? Math.sqrt(5 * t.len) : 99, l ? Math.max(l.v, 1) + Math.max(0, r - 25) * 0.12 : 99);
      if (r < CLOSE + 1 + v * 0.95 && r < 60) { if (r > 9 && l && l.v < 3) { if (this.#make(t, 0.1, 0, kind)) { o.queue.shift(); this.counts.in++; } } continue; }
      if (this.#make(t, 0.1, v, kind)) { o.queue.shift(); this.counts.in++; }
    }
  }

  /** Takes one off the road. */
  #drop(c) {
    const i = c.t.cars.indexOf(c);
    if (i >= 0) { c.t.cars.splice(i, 1); this.#number(c.t); }
    for (const g of [...c.go]) this.#back(c, g);
    for (const [x, u] of c.held) { const k = x.users.indexOf(u); if (k >= 0) x.users.splice(k, 1); }
    this.cars.splice(this.cars.indexOf(c), 1);
    if (c.site) { if (c.there) c.t.parked--; this.rescue.splice(this.rescue.indexOf(c), 1); }
    this.#free.push(c.id);
    if (c.tow >= 0) this.#free.push(c.tow);
    c.gone = true;
  }
  take(id) { const c = this.cars.find((x) => x.id === id || x.tow === id); if (c) this.#drop(c); return c ?? null; }

  /** What lies on the road: at(x, z) says if there is something. box: [x0, z0, x1, z1], where that is known. Lanes that lead through it end there. */
  walls(at, boxes) {
    const { flip } = this.net;
    let n = 0;
    for (const t of this.net.tracks) {
      let list = null;
      for (let i = 0; i < t.n; i++) {
        const x = t.x[i] * flip, z = t.z[i];
        if (!boxes.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1)) continue;
        const j = Math.min(t.n - 1, i + 1), dx = (t.x[j] - t.x[i]) * flip, dz = t.z[j] - t.z[i], l = Math.hypot(dx, dz) || 1, ux = -dz / l, uz = dx / l, parts = Math.max(1, Math.ceil(l / 1.4));
        for (let k = 0; k < parts; k++) { const u = k / parts, p = x + dx * u, q = z + dz * u; if (at(p, q) || at(p + ux * 0.75, q + uz * 0.75) || at(p - ux * 0.75, q - uz * 0.75)) { (list ??= []).push((i + u) * t.step); break; } }
      }
      t.walls = list;
      if (list && t.edge) n++;
    }
    this.#blocked = n > 0;
    for (const c of [...this.rescue]) if (!c.there) { this.#lead(c); this.#route(c); } // maybe there is a better way now
    this.closed = 0;
    if (n) { // how many lanes of one road are closed, all of them in one direction or in both: a highway is two roads next to each other
      const roads = new Map();
      for (const e of this.net.edges) {
        if (!e.lanes.every((t) => t.walls)) continue;
        const key = e.ref || e.name || `${e.link.w.id}`, r = roads.get(key) ?? roads.set(key, { way: e.wayIn, n: [0, 0] }).get(key), side = Math.cos(e.wayIn - r.way) > 0 ? 0 : 1;
        r.n[side] = Math.max(r.n[side], e.n);
      }
      for (const { n: [a, b2] } of roads.values()) this.closed = Math.max(this.closed, a + b2);
    }
    return n;
  }

  // ---------------------------------------------------- what one sees of it

  /** Where a spot of a car is that lies `back` meters behind its front, on the way it has come: [x, y, z, bank]. */
  #spot(c, back, out) {
    let t = c.t, s = c.s - back, i = 0;
    while (s < 0 && c.trail[i]) { t = c.trail[i++]; s += t.len; }
    const u = Math.max(0, Math.min(t.n - 1.0001, s / t.step)), k = Math.floor(u), f = u - k;
    out[0] = t.x[k] + (t.x[k + 1] - t.x[k]) * f; out[1] = t.y[k] + (t.y[k + 1] - t.y[k]) * f; out[2] = t.z[k] + (t.z[k + 1] - t.z[k]) * f; out[3] = t.bank[k] + (t.bank[k + 1] - t.bank[k]) * f;
    if (s < 0 || s > t.len) { const w = s < 0 ? s : s - t.len, q = s < 0 ? 0 : t.n - 2, dx = t.x[q + 1] - t.x[q], dz = t.z[q + 1] - t.z[q], l = Math.hypot(dx, dz) || 1; out[0] += dx / l * w; out[2] += dz / l * w; }
    const q = Math.min(t.n - 2, k), dx = t.x[q + 1] - t.x[q], dz = t.z[q + 1] - t.z[q], l = Math.hypot(dx, dz) || 1, late = Math.min(3, back / Math.max(2, c.v)), lat = (c.lat ? c.lat - c.side * late : 0) + (c.aside || c.slide ? c.aside - c.slide * late : 0); // its rear is not as far over yet
    out[0] -= dz / l * lat; out[2] += dx / l * lat;
    return out;
  }

  /** How high the road is where one of them is. */
  high(c) { return this.#spot(c, c.len / 2, [0, 0, 0, 0])[1]; }

  /** How high the road is so far ahead of its front, on the way it will take. */
  #rise(c, far) {
    let t = c.t, s = c.s + far, i = 0;
    while (s > t.len && c.plan[i]) { s -= t.len; t = c.plan[i++]; }
    const u = Math.max(0, Math.min(t.n - 1.0001, s / t.step)), k = Math.floor(u);
    return t.y[k] + (t.y[k + 1] - t.y[k]) * (u - k);
  }

  /** Where everybody is, NUMBERS per body, at the place of its number: x, y, z, how far it has driven, heading, pitch, bank, how its front wheels are turned, what is lit (1 brakes, 2 blinks left, 4 blinks right, 8 the lights on its roof, 16 and one hears it, too), how fast it is, whose it is, its kind (0: nobody), and how much higher the road is 16 and 42 meters on. */
  poses(out) {
    const { flip } = this.net, f = [0, 0, 0, 0], r = [0, 0, 0, 0], g = [0, 0, 0, 0];
    out.fill(0);
    const put = (id, a, b, ahead, c, kind, steer, lit) => {
      const dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2], l = Math.hypot(dx, dz) || 1, o = id * NUMBERS, u = ahead / l;
      out[o] = (a[0] - dx * u) * flip; out[o + 1] = a[1] - dy * u + (c.dy ?? 0); out[o + 2] = a[2] - dz * u; out[o + 3] = c.odo; out[o + 4] = Math.atan2(dx * flip, -dz); out[o + 5] = Math.atan2(dy, l); out[o + 6] = (a[3] + b[3]) / 2 * flip; out[o + 7] = steer * flip; out[o + 8] = lit; out[o + 9] = c.v; out[o + 10] = c.born; out[o + 11] = kind + 1;
    };
    for (const c of this.cars) {
      if (c.dy) c.dy = Math.abs(c.dy) < 0.004 ? 0 : c.dy * 0.86; // the road turned out to be a bit higher or lower
      const k = CARS[c.kind], way = c.give > this.clock && c.want > 0 ? 1 : c.blink, blink = flip < 0 ? -way : way, lit = (c.acc < -0.7 && c.v > 0.3 || c.v < 0.4 ? 1 : 0) + (blink < 0 ? 2 : blink > 0 ? 4 : 0) + (c.siren ? 24 : c.there ? 8 : 0);
      this.#spot(c, k.nose, f);
      this.#spot(c, k.nose + k.base, r);
      this.#spot(c, k.nose - 1.2, g);
      const steer = Math.max(-0.6, Math.min(0.6, Math.atan2(g[0] - f[0], -(g[2] - f[2])) - Math.atan2(f[0] - r[0], -(f[2] - r[2])))), bend = Math.atan2(Math.sin(steer), Math.cos(steer));
      put(c.id, f, r, k.mid - k.nose, c, c.kind, c.v > 0.2 || c.steer === undefined ? (c.steer = bend) : c.steer, lit);
      { const o = c.id * NUMBERS, y = out[o + 1] - (c.dy ?? 0); out[o + 12] = this.#rise(c, 16 - k.mid) - y; out[o + 13] = this.#rise(c, 42 - k.mid) - y; }
      if (c.tow >= 0) { this.#spot(c, k.king, f); this.#spot(c, k.axle, r); put(c.tow, f, r, k.tail - k.king, c, TRAILER, 0, lit); }
    }
    return out;
  }

  /** What color a body has, by its number. */
  paint(id) { for (const c of this.cars) if (c.id === id) return c.paint; else if (c.tow === id) return c.paintTow; return 0; }
}

// ---------------------------------------------------- what an operator wants to know

/** How well a road flows, from A to F, as the Highway Capacity Manual has it: on a freeway by how many cars there are per mile and lane, elsewhere by how much slower they are than on an empty road. */
export const grade = (freeway, perMile, part) => (freeway ? 'ABCDEF'[[11, 18, 26, 35, 45].filter((x) => perMile > x).length] : 'ABCDEF'[[0.8, 0.67, 0.5, 0.4, 0.3].filter((x) => part <= x).length]);

/** The road ahead and behind of a spot on an edge, as one long line: [{ e, from }], so far each way. */
export function corridor(e, reach = 1600) {
  const main = (list, f) => list.filter((x) => x.rank > e.rank - 1.2).sort((a, b) => Math.abs(b.rank - e.rank) * -1 + Math.abs(a.rank - e.rank) || Math.abs(Math.sin(f(a) / 2)) - Math.abs(Math.sin(f(b) / 2)))[0], out = [{ e, from: 0 }], seen = new Set([e]);
  for (let x = e, d = e.len; d < reach;) { const n = main(x.next.filter((y) => !seen.has(y)), (y) => y.wayIn - x.wayOut); if (!n) break; seen.add(n); out.push({ e: n, from: d }); d += n.len; x = n; }
  for (let x = e, d = 0; d > -reach;) { const n = main(x.prev.filter((y) => !seen.has(y)), (y) => x.wayIn - y.wayOut); if (!n) break; seen.add(n); d -= n.len; out.unshift({ e: n, from: d }); x = n; }
  return out;
}

/** Flow, density and speed of a stretch of road over some time, the way Edie defined them: all meters driven and all seconds spent there, over the size of that piece of space and time. */
export class Count {
  constructor(line, from, to) { Object.assign(this, { line, from, to, way: 0, time: 0, over: 0, lanes: 0, dry: 0 }); let n = 0, l = 0; for (const { e, from: f } of line) { const a = Math.max(from, f), b = Math.min(to, f + e.len); if (b > a) { n += (b - a) * e.n; l += b - a; } } this.lanes = l ? n / l : 1; this.long = l; this.limit = line.find(({ e, from: f }) => f + e.len > (from + to) / 2)?.e.limit ?? 20; }
  add(dt) { for (const { e, from: f } of this.line) { if (f + e.len < this.from || f > this.to) continue; for (const t of e.lanes) for (const c of t.cars) { const x = f + c.s; if (x >= this.from && x < this.to) { this.way += c.v * dt; this.time += dt; } } } this.over += dt; }
  /** { flow: cars per hour, all lanes, density: cars per mile and lane, speed: m/s, or null when nobody came } and starts again. */
  take() { const area = this.long * this.over || 1, out = { flow: this.way / area * 3600, density: this.time / area / this.lanes * 1609.344, speed: this.time ? this.way / this.time : null, lanes: Math.round(this.lanes) }; this.way = this.time = this.over = 0; return out; }
}
