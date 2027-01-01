// What the traffic worker does with the messages of the page. No worker in here, so the tests can talk to it, too.
import { Count, Drivers, NUMBERS, RESCUE, corridor, grade } from './drivers.js';
import { posts, shown } from './posts.js';
import { LOOPS } from './sirens.js';
import { STEP as SAMPLE, drape, local, net } from './roads.js';

export const STEP = 50; // squares per degree, as in roads.py
const SIDE = 256, R = 6378137, RAD = Math.PI / 180, COLUMN = 25; // heights along a side of a square; meters per cell in the picture of speed over space and time

/** The bare ground under all squares, in the frame of the net: x to the east, z to the south, without sea level taken into account. grounds: { row, col, y } each. Null where nobody knows. */
export function bare(grounds, lat0, lon0) {
  const p = lat0 * RAD, e = 0.00669437999014, w = Math.sqrt(1 - e * Math.sin(p) ** 2), M = R * (1 - e) / w ** 3, N = R / w, all = new Map(grounds.filter((g) => g.y.some((v) => v !== 0)).map((g) => [`${g.row},${g.col}`, g.y]));
  if (!all.size) return () => null;
  const list = [...all].map(([k, y]) => [...k.split(',').map(Number), y]);
  return (x, z) => {
    const lat = lat0 + (-z - x * x * Math.tan(p) / (2 * R)) / M / RAD, lon = lon0 + x / (N * Math.cos(lat * RAD)) / RAD;
    let r = Math.floor(lat * STEP), c = Math.floor(lon * STEP), y = all.get(`${r},${c}`);
    if (!y) { let low = Infinity; for (const [i, j, h] of list) { const d = Math.hypot(Math.max(i - lat * STEP, lat * STEP - i - 1, 0), Math.max(j - lon * STEP, lon * STEP - j - 1, 0)); if (d < low) { low = d; r = i; c = j; y = h; } } if (low > 1) return null; } // just outside: as at the edge
    const u = Math.max(0, Math.min(SIDE - 1.001, (lon * STEP - c) * SIDE - 0.5)), v = Math.max(0, Math.min(SIDE - 1.001, (1 - (lat * STEP - r)) * SIDE - 0.5)), i = Math.floor(u), j = Math.floor(v), o = j * SIDE + i, a = u - i, b = v - j;
    return (y[o] * (1 - a) + y[o + 1] * a) * (1 - b) + (y[o + SIDE] * (1 - a) + y[o + SIDE + 1] * a) * b - (x * x + z * z) / (2 * R);
  };
}

/** The same for a picture of heights from above, rows from south to north, 5000 added, 0 where nothing is. */
export const above = ({ px, n, x: x0, z: z0, half }, beyond = false) => (x, z) => { // beyond: outside of it as at its edge
  const c = 2 * half / n, on = (v) => (beyond ? Math.max(0, Math.min(n - 1, v)) : v), i = on(Math.floor((x - x0 + half) / c)), j = on(Math.floor((half - (z - z0)) / c));
  if (i < 0 || j < 0 || i >= n || j >= n) return null;
  const h = px[j * n + i];
  return h > 0 ? h - 5000 : null;
};

/** The squares a window touches: [row, col, how far its middle is from the middle of the window, in squares], the closest first. */
export function around(lat, lon, half) {
  const up = half / 111132 * STEP, side = half / (111320 * Math.cos(lat * RAD)) * STEP, a = lat * STEP, b = lon * STEP, out = [];
  for (let r = Math.floor(a - up); r <= Math.floor(a + up); r++) for (let c = Math.floor(b - side); c <= Math.floor(b + side); c++) out.push([r, c, Math.hypot(r + 0.5 - a, c + 0.5 - b)]);
  return out.sort((p, q) => p[2] - q[2]);
}

export class Commute {
  net = null;
  drivers = null;
  picture = null; // what one sees from above
  made = 0; // which net it is: the lights are counted anew in every one of them
  off = 0; // how much higher Google's picture lies than the ground of the maps
  told = null; // hands over what comes by itself: the roads arrive one square after the other
  #squares = new Map(); // "row,col" -> { roads, ground, at: when it was needed last }
  #asked = new Map();
  #busy = 0;
  #want = [];
  #frame = null; // { lat, lon }: where x and z are 0
  #had = null; // what the net was made of
  #born = 0;
  #watch = null;
  #set = { hour: 17, busy: 1, most: 4000 };
  #run = 0;
  #timer = null;

  /** get(what, row, col): gets the roads or the ground of one square. */
  constructor(get) { this.get = get; }

  do(m) { return this[m.do]?.(m); }

  /** Where the drone is: { lat, lon, sea: how high sea level is over the ellipsoid }. What is missing is fetched, the closest first. */
  async around({ lat, lon, sea = 0, half = 2200 }) {
    const f = this.#frame, spot = f && local(f.lat, f.lon), [x, , north] = spot ? spot(lat, lon, 0) : [Infinity, 0, 0];
    if (!f || Math.hypot(x, north) > 9000) { this.#frame = { lat, lon }; this.picture = null; this.off = sea; if (this.drivers?.rescue.length) this.told?.({ lost: this.drivers.rescue.map((c) => [Object.keys(RESCUE).find((k) => RESCUE[k].kind === c.kind), c.site.n]) }); this.drivers = this.net = this.#had = this.#watch = null; return this.around({ lat, lon, sea, half }); }
    const list = around(lat, lon, half + 300), now = ++this.#run, have = this.#had;
    this.#want = list.map(([r, c]) => `${r},${c}`);
    for (const k of this.#want) { const s = this.#squares.get(k); if (s) s.at = now; }
    if (this.#squares.size > 60) for (const [k, s] of [...this.#squares].sort((a, b) => a[1].at - b[1].at).slice(0, this.#squares.size - 50)) if (s.at !== now) this.#squares.delete(k);
    this.mid = [x, -north]; this.half = half;
    if (this.drivers) this.drivers.eye = this.mid;
    this.#fetch();
    if (have ? Math.hypot(have.mid[0] - x, have.mid[1] + north) > 700 : this.#want.some((k) => this.#squares.has(k))) this.#build(); // somewhere else by now, or back at a place whose squares are still there
  }

  #fetch() {
    for (const k of this.#want) {
      if (this.#busy > 1) return;
      const last = this.#asked.get(k) ?? 0, now = Date.now();
      if (this.#squares.has(k) || now < last) continue;
      this.#asked.set(k, now + 30000); // when it does not work, again after a while
      this.#busy++;
      const [row, col] = k.split(',').map(Number);
      Promise.all([this.get('roads', row, col), this.get('ground', row, col).catch(() => null)]).then(([roads, ground]) => {
        this.#squares.set(k, { roads, ground: ground && { row, col, y: ground }, at: this.#run });
        if (this.#want.includes(k)) this.#soon();
      }).catch((e) => { const why = String(e.message ?? e); if (/on its way|\b503\b/.test(why)) this.#asked.set(k, Date.now() + 8000); this.told?.({ trouble: why }); }).finally(() => { this.#busy--; this.#fetch(); });
    }
  }

  /** Several squares often come at once: they are built together. */
  #soon() { this.#timer ??= setTimeout(() => { this.#timer = null; this.#build(); }, this.net ? 500 : 60); }

  /** Makes the net out of what is there. Whoever drives on a road that is still there stays there. */
  #build() {
    const { mid, half } = this, keys = this.#want.filter((k) => this.#squares.has(k)), had = this.#had, { lat, lon } = this.#frame;
    if (!keys.length) return;
    const fresh = net(keys.map((k) => this.#squares.get(k).roads), lat, lon, { half, mid }), e = 0.00669437999014, w = Math.sqrt(1 - e * Math.sin(lat * RAD) ** 2), M = R * (1 - e) / w ** 3, N = R / w;
    const covered = had && ((x, z) => { if (Math.abs(x - had.mid[0]) > had.half - 1 || Math.abs(z - had.mid[1]) > had.half - 1) return false; const la = lat + (-z - x * x * Math.tan(lat * RAD) / (2 * R)) / M / RAD; return had.keys.has(`${Math.floor(la * STEP)},${Math.floor((lon + x / (N * Math.cos(la * RAD)) / RAD) * STEP)}`); });
    this.net = fresh;
    this.grounds = [...this.#squares.values()].map((s) => s.ground).filter(Boolean);
    const was = this.drivers;
    if (was) for (const c of was.cars) c.was = was.high(c);
    this.#lay();
    this.drivers = new Drivers(fresh, { ...this.#set, seed: this.#run + 7, keep: was, covered });
    if (this.drivers.lost.length) this.told?.({ lost: this.drivers.lost });
    if (was) { const old = new Map(was.cars.map((c) => [c.born, c.was])); for (const c of this.drivers.cars) { const d = (old.get(c.born) ?? NaN) - this.drivers.high(c); if (Math.abs(d) < 6) c.dy = (c.dy ?? 0) + d; } }
    this.#block(this.drivers); // the new ones do not know yet what lies on the road
    if (!was) this.#born = 0; // whoever was put on the road since the last step has not been told to anybody yet
    this.drivers.eye = mid;
    this.#had = { mid, half, keys: new Set(keys) };
    if (this.#watch) this.watch(this.#watch.asked);
    this.told?.({ posts: posts(fresh), lat, lon, made: ++this.made });
    this.told?.({ roads: { lat, lon, squares: keys.length, of: this.#want.length, edges: fresh.edges.length, lights: fresh.lights.length, long: fresh.long, cars: this.drivers.cars.length, counted: fresh.edges.some((q) => q.busy.counted) } });
  }

  /** A new picture of heights: { px, n, x, z, half } in the frame of the net. */
  top({ px, n, x, z, half }) { if (!this.net) return; this.picture = { px, n, x, z, half }; const was = new Map(this.drivers.cars.map((c) => [c, this.drivers.high(c)])); this.#lay(); for (const [c, y] of was) { const d = y - this.drivers.high(c); if (Math.abs(d) < 6) c.dy = (c.dy ?? 0) + d; } }

  #lay() {
    const { net } = this, low = bare(this.grounds, net.lat, net.lon), high = this.picture ? above(this.picture) : () => null, apart = [];
    if (this.picture) for (const e of net.edges) { if (e.link.spans.some((p) => p.bridge || p.tunnel)) continue; for (const t of e.lanes) for (let i = 0; i < t.n; i += 3) { const x = t.x[i] * net.flip, z = t.z[i], a = low(x, z), b = high(x, z); if (a !== null && b !== null) apart.push(b - a); } }
    if (apart.length > 20) { apart.sort((a, b) => a - b); this.off = apart[Math.floor(apart.length * 0.4)]; } // trees and trucks only ever make it higher
    drape(net, low, high, this.off ?? 0, this.picture ? above(this.picture, true) : undefined);
  }

  /** hour: of the day, or 'rush', busy: how many times as many cars as there really are. fill: put them there at once instead of letting them come. */
  set({ hour = this.#set.hour, busy = this.#set.busy, most = this.#set.most, fill }) { Object.assign(this.#set, { hour, busy, most }); if (this.drivers) { Object.assign(this.drivers, { hour, busy }); if (fill) { this.drivers = null; this.#had = null; this.#build(); } } }

  /** One step: { dt, out: an array to write into }. Answers with everybody's place and the colors of who is new. */
  step({ dt, out, at }) {
    const d = this.drivers;
    if (!d) return { reply: { at, out: out.fill(0), none: true }, move: [out.buffer] };
    d.step(dt);
    d.poses(out);
    const paint = [], from = this.#born, { lat, lon } = this.net;
    for (let i = d.cars.length; i--;) { const c = d.cars[i]; if (c.born <= from) break; paint.push(c.id, c.paint); if (c.tow >= 0) paint.push(c.tow, c.paintTow); this.#born = Math.max(this.#born, c.born); }
    const crashed = d.crashed.splice(0).map((c) => c.id), reply = { at, out, paint, crashed, rescue: d.rescue.map((c) => [c.id, c.kind, c.siren]), cars: d.cars.length, lat, lon, lights: shown(this.net), made: this.made };
    if (this.#watch) this.#look(dt, reply);
    return { reply, move: [out.buffer] };
  }

  take({ id }) { this.drivers?.take(id); }

  /** Something blew up there: one of those has to come. what: see RESCUE in drivers.js, site: a number for the place. Answers with how far it has to drive, or null when nobody can. */
  call({ x, z, what, site, there }) { return { reply: { called: this.drivers?.call(x, z, what, site, there) ?? null, what, site, there } }; }
  /** What a siren sounds like: worked out here, where nobody has to wait for it. */
  siren({ what }) { const d = LOOPS[what](); return { reply: { siren: d, what }, move: [d.buffer] }; }
  /** And they can go home again: all of them, or those from one place. */
  leave({ site = null }) { this.drivers?.leave(site); }

  /** How high the roads are around a spot, seen from above: n by n, rows from north to south, NaN beside them. */
  pave({ x: x0, z: z0, half, n, id }) {
    const out = new Float32Array(n * n).fill(NaN), cell = 2 * half / n, step = 0.7 * cell, { flip = 1, tracks = [] } = this.net ?? {}, far = half + 6;
    for (const t of tracks) {
      if (t.edge?.link.spans.some((p) => p.tunnel)) continue;
      const w = (t.edge?.wide ?? 3.3) / 2 + 0.6;
      for (let i = 0; i + 1 < t.n; i++) {
        const a = t.x[i], b = t.z[i], dx = t.x[i + 1] - a, dz = t.z[i + 1] - b, l = Math.hypot(dx, dz);
        if (!(l > 0) || Math.abs(a * flip - x0) > far || Math.abs(b - z0) > far) continue;
        for (let s = 0; s < l; s += step) for (let o = -w; o <= w; o += step) { // o: to the right of the middle of the lane
          const u = s / l, p = Math.floor(((a + dx * u - dz / l * o) * flip - x0 + half) / cell), q = Math.floor((b + dz * u + dx / l * o - z0 + half) / cell);
          if (p < 0 || q < 0 || p >= n || q >= n) continue;
          const y = t.y[i] + (t.y[i + 1] - t.y[i]) * u + o * (t.bank[i] + (t.bank[i + 1] - t.bank[i]) * u), k = q * n + p;
          if (!(out[k] > y)) out[k] = y; // where two of them cross, the upper one is what one sees
        }
      }
    }
    return { reply: { paved: out, id }, move: [out.buffer] };
  }
  #lying = new Map(); // id -> what lies there
  #where = new Map(); // and in which squares of 32 m: "i,j" -> those

  /** What lies on the road: { id, box, cell, n, on: 1 for every cell something lies in }. put: these are new or changed, drop: the ids of those that are gone, grids: all there is, null: nothing. */
  walls({ grids, put = grids ?? [], drop = [] }) {
    const { drivers } = this, all = this.#lying, where = this.#where, squares = ({ box: [x0, z0, x1, z1] }, f) => { for (let i = Math.floor((x0 - 8) / 32); i <= Math.floor((x1 + 8) / 32); i++) for (let j = Math.floor((z0 - 8) / 32); j <= Math.floor((z1 + 8) / 32); j++) f(`${i},${j}`); }; // a bit more, or a road would only be looked at from its next corner on
    if (grids !== undefined) { all.clear(); where.clear(); }
    const out = (id) => { const g = all.get(id); if (!g) return; all.delete(id); squares(g, (k) => { const l = where.get(k); l.splice(l.indexOf(g), 1); if (!l.length) where.delete(k); }); };
    for (const id of drop) out(id);
    put.forEach((g, i) => { const id = g.id ?? `-${i}`; out(id); all.set(id, g); squares(g, (k) => { const l = where.get(k); if (l) l.push(g); else where.set(k, [g]); }); });
    return { reply: { walled: this.#block(drivers), closed: drivers?.closed ?? 0 } };
  }
  #block(drivers) {
    const here = (x, z) => this.#where.get(`${Math.floor(x / 32)},${Math.floor(z / 32)}`);
    return drivers?.walls((x, z) => Boolean(here(x, z)?.some(({ box, cell, n, on }) => { const i = Math.floor((x - box[0]) / cell), j = Math.floor((z - box[1]) / cell); return i >= 0 && j >= 0 && i < n && j < n && on[j * n + i] > 0; })), this.#where.size ? here : null) ?? 0;
  }

  /** Which road an operator looks at: the busiest one close to a spot. null: none. */
  watch({ x, z } = {}) {
    if (x === undefined || !this.net) { this.#watch = null; return { reply: { watch: null } }; }
    let best = null, low = Infinity;
    for (const e of this.net.edges) {
      if (e.ramp || e.round || e.len < 40) continue;
      const t = e.lanes[0];
      for (let i = 0; i < t.n; i += 2) { const d = Math.hypot(t.x[i] * this.net.flip - x, t.z[i] - z), bad = d + 260 * Math.max(0, 8 - e.rank) + (d > 900 ? 1e4 : 0); if (bad < low) { low = bad; best = [e, i * t.step]; } }
    }
    if (!best) { this.#watch = null; return { reply: { watch: null } }; }
    const [e, s] = best, line = corridor(e), from = Math.max(line[0].from, s - 1500), to = Math.min(line.at(-1).from + line.at(-1).e.len, s + 1500), dirs = ['NORTH', 'EAST', 'SOUTH', 'WEST'], a = line[0].e.lanes[0], b = line.at(-1).e.lanes[0], h = Math.atan2((b.x.at(-1) - a.x[0]) * this.net.flip, a.z[0] - b.z.at(-1));
    this.#watch = { asked: { x, z }, e, s, line, from, to, count: new Count(line, s - 200, s + 200), left: 0, sum: null };
    return { reply: { watch: { name: e.name, ref: e.ref, kind: e.kind, way: dirs[((Math.round(h / (Math.PI / 2)) % 4) + 4) % 4], lanes: e.n, limit: e.limit, counted: e.busy.counted, day: e.link.w.count?.[0] ?? Math.round(e.busy.cars), both: !e.link.w.count?.[5], now: Math.round(this.drivers.rate(e) * 3600), long: to - from, at: s - from, freeway: e.rank > 7.4 } } };
  }

  /** What the operator reads: every second the speeds along the road, every half minute how many cars there were. */
  #look(dt, reply) {
    const w = this.#watch, n = Math.ceil((w.to - w.from) / COLUMN);
    w.count.add(dt);
    w.left -= dt;
    w.sum ??= [new Float32Array(n), new Float32Array(n)];
    for (const { e, from } of w.line) for (const t of e.lanes) for (const c of t.cars) { const i = Math.floor((from + c.s - w.from) / COLUMN); if (i >= 0 && i < n) { w.sum[0][i] += c.v; w.sum[1][i]++; } }
    if (w.left > 0.01) return;
    w.left = 1;
    const speed = Float32Array.from(w.sum[0], (v, i) => (w.sum[1][i] ? v / w.sum[1][i] : -1));
    w.sum = null;
    reply.look = { speed, limit: w.e.limit };
    if (w.count.over >= 29.9) { const r = w.count.take(); reply.look.count = { ...r, grade: grade(w.e.rank > 7.4, r.density, (r.speed ?? w.e.limit) / w.e.limit) }; }
  }
}
export { NUMBERS, SAMPLE, local };
