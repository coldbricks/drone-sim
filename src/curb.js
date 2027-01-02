// What stands along the streets: hydrants, lamps, benches, signs, power poles. Where they stand says the public map (curb.py), the signs and lights at the junctions come from the traffic (posts.js), so they show what the drivers see.
// They are only drawn (stands.js) until something is about to hit one of them. Then it goes over to the physics, stands there for another moment, and breaks like everything else.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { kit, weight } from './kit.js';
import { PROPS } from './props.js';
import { NAMES, Stands } from './stands.js';

const SIDE = 100, REACH = 850, SEEN = 1150, FAR = 4000; // squares per degree; so far around the drone the squares are fetched, so far one can see anything of it, and so far away its frame begins somewhere else, in meters
const SOON = 0.5, G = 9.81, CELL = 4, BLOCK = 170; // so many seconds before something hits it the physics gets it; the size of a cell; how far around a transformer the lights go out
const DYES = [0x1b1d1f, 0x1b1d1f, 0xd9d8d2, 0x9aa0a3, 0x2c4a35, 0x7c2420, 0x26364f]; // mailboxes
const _v = new Vector3(), _w = new Vector3(), _m = new Matrix4(), _q = new Quaternion(), UP = new Vector3(0, 1, 0), DOWN = new Vector3(0, -1, 0), STILL = new Vector3();
const luck = (n, k = 0) => { const v = Math.sin((n % 100003) * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

/** The boxes of every kind, [half the size, middle] each, and what it weighs. */
export const SHAPES = Object.fromEntries(NAMES.map((name) => { const all = kit((k) => PROPS[name].build(k, true))(); return [name, { boxes: all.map(({ p, s }) => [s.map((x) => x / 2), p]), mass: all.reduce((n, b) => n + weight(b), 0), wide: Math.max(...all.flatMap(({ p, s }) => [Math.abs(p[0]) + s[0] / 2, Math.abs(p[2]) + s[2] / 2])) }]; }));

/** How far a spot is from one of them, 0 inside. t: { name, x, y, z, turn }. */
export function beside(t, x, y, z) {
  const c = Math.cos(t.turn), s = Math.sin(t.turn), dx = x - t.x, dz = z - t.z, u = dx * c - dz * s, w = dz * c + dx * s, v = y - t.y;
  let best = Infinity;
  for (const [h, m] of SHAPES[t.name].boxes) { const d = Math.hypot(Math.max(0, Math.abs(u - m[0]) - h[0]), Math.max(0, Math.abs(v - m[1]) - h[1]), Math.max(0, Math.abs(w - m[2]) - h[2])); if (d < best) best = d; }
  return best;
}

/** When something that flies meets one of them, in seconds from now, or null if that is not soon. ball: { p, v, r }. It falls on its way. */
export function meets(ball, t, soon = SOON) {
  const [x, y, z] = ball.p, [a, b, c] = ball.v, fast = Math.hypot(a, b, c), { wide } = SHAPES[t.name], { tall } = PROPS[t.name], near = ball.r + 0.3 + 0.012 * fast, reach = near + fast * soon;
  if (Math.abs(x - t.x) > wide + reach || Math.abs(z - t.z) > wide + reach || y < t.y - near - 1 || y - reach > t.y + tall + near) return null;
  const n = Math.min(60, Math.max(1, Math.ceil(fast * soon / Math.max(0.25, 0.6 * near))));
  for (let i = 0; i <= n; i++) { const s = soon * i / n; if (beside(t, x + a * s, y + b * s - G * s * s / 2, z + c * s) < near) return s; }
  return null;
}

/** How far along a line one of them is, or Infinity. o, d: where the line begins and its way, one meter long, in the same frame as the thing. A post is thin, and far away it is thinner than any crosshair: so it counts as a bit thicker, the more the farther away. */
export function struck(t, [x, y, z], [a, b, c], far = Infinity) {
  const cos = Math.cos(t.turn), sin = Math.sin(t.turn), dx = x - t.x, dz = z - t.z, o = [dx * cos - dz * sin, y - t.y, dz * cos + dx * sin], d = [a * cos - c * sin, b, c * cos + a * sin], fat = 0.08 + 0.004 * Math.hypot(...o);
  let best = Infinity;
  for (const [h, m] of SHAPES[t.name].boxes) {
    let near = 0, end = Math.min(far, best);
    for (let k = 0; k < 3; k++) { const u = (m[k] - h[k] - fat - o[k]) / (d[k] || 1e-9), v = (m[k] + h[k] + fat - o[k]) / (d[k] || 1e-9); near = Math.max(near, Math.min(u, v)); end = Math.min(end, Math.max(u, v)); }
    if (near < end) best = near;
  }
  return best;
}

/** What an explosion does to one the physics has not taken over yet: { v, w }, or null if it does not feel it. The same law as for every single piece, see predict() in smash.wgsl.js, but what is light for its size
 *  is still blown away where a wall no longer minds: a sign almost twice as far out. */
export function push(t, { p, reach, out }) {
  const { tall } = PROPS[t.name], { mass, wide } = SHAPES[t.name], gets = Math.max(0.3, Math.min(1.8, Math.sqrt(150 * 1.4 * Math.min(wide, 1) * tall / mass))), d = [t.x - p[0], t.y + 0.45 * tall - p[1], t.z - p[2]], far = Math.hypot(...d), k = 1 - far / (reach * (0.82 + 0.6 * gets));
  if (!(k > 0.04)) return null;
  const v = d.map((e, i) => k * gets * (out * e / (far + 0.2) + (i === 1 ? 0.35 * out : 0))), l = Math.hypot(v[0], v[2]) || 1;
  return { v, w: [v[2] / l, 0, -v[0] / l].map((e) => e * Math.min(6, Math.hypot(...v) / Math.max(0.6, tall))) }; // it topples away from there
}

const foot = (lon, lat) => `${Math.round(lon * 1e6)},${Math.round(lat * 1e6)}`, AROUND = [[0, 0], [1e-6, 0], [-1e-6, 0], [0, 1e-6], [0, -1e-6], [1e-6, 1e-6], [-1e-6, 1e-6], [1e-6, -1e-6], [-1e-6, -1e-6]]; // poles and the ends of wires are written down the same way, or off by the last digit

export class Curb {
  on = true;
  far = 1; // from how many times as far away as usual one can see it
  things = []; // { key, name, i: its number in NAMES, lat, lon, x, y, z, turn, base: about how high the ground is, ok: does it stand on it already, off: when it became a thing, light, phase, dye }
  stands = 0; // how many are in the picture
  trouble = null;
  #squares = new Map(); // 'row,col' -> { things, wires, later: the public map did not answer, so there is only what stands along every street }
  #asked = new Map();
  #busy = false;
  #frame = null; // { lat, lon }
  #posts = { list: [], made: 0 };
  #off = new Map(); // key -> what the clock of the smashing said when it became a thing
  #dark = []; // where the power is gone: { x, z, at }
  #near = [];
  #here = []; // those the physics could take over, in its frame: { t, x, y, z, turn, name }
  #cells = new Map();
  #turn = 0;
  #check = 0;
  #due = 0;
  #looked = 0;
  #where = 0;
  #blasts = [];
  #lift = []; // by how much the picture lies higher than the maps say, lately
  #ordered = new Set();

  /** ask(row, col): what stands in a square, see square() in curb.py. told: { took(name, n): one more of them became a thing }. */
  constructor({ world, light, wreck, roadway, ask, told = {} }) { Object.assign(this, { world, light, wreck, roadway, ask, told }); this.draw = new Stands(light); this.group = this.draw.group; }

  /** Gets the models, and then it can begin. */
  async start(renderer) { this.world.geo.add(this.group); await this.draw.warm(renderer); }

  /** The signs and lights of the roads around: see posts.js. */
  posts(d) {
    this.#posts = { list: d.posts.map(([name, x, y, z, look, key, light, phase]) => ({ key, name, i: NAMES.indexOf(name), at: [x, y, z], from: d, look, light, phase, n: Math.round(Math.abs(x) * 31 + Math.abs(z) * 17) })), made: d.made };
    if (this.#frame) { for (const t of this.#posts.list) this.#put(t); this.#all(); }
  }

  /** Everything stands again. */
  clear() { this.#off.clear(); this.#dark = []; this.#blasts = []; for (const t of this.things) t.off = undefined; this.#due = this.#strung = 0; }

  /** Something blew up. at: a spot in the scene. */
  boom(at, reach, out) { if (this.on) this.#blasts.push({ at: at.clone(), reach, out }); }

  /** One of them just broke, see gush.js. at: in the scene. Without its transformer the block has no light. */
  broke(name, at) { if (!PROPS[name].wires && name !== 'powerbox') return; const p = this.#into(at); this.#dark.push({ x: p.x, z: p.z, at: performance.now() }); if (this.#dark.length > 12) this.#dark.shift(); }

  #into(v) { return _v.copy(v).applyMatrix4(_m.copy(this.group.matrixWorld).invert()); }

  /** Its place in the frame, from where it is on Earth or on the net of the roads. */
  #put(t) {
    const { world, group } = this;
    if (t.at) { if (!t.from.m) { t.from.m = new Matrix4(); world.frame(t.from.lat, t.from.lon, 0, 0, t.from.m); } _w.set(t.at[0], Number.isFinite(t.at[1]) ? t.at[1] : 0, t.at[2]).applyMatrix4(t.from.m).applyMatrix4(world.geo.matrixWorld); } else world.toWorld(t.lat, t.lon, (t.high ?? 0) + this.sea, _w);
    this.#into(_w);
    Object.assign(t, { x: _v.x, z: _v.z, base: (t.at ? Number.isFinite(t.at[1]) : t.high !== null) ? _v.y : null, turn: Math.PI - (t.look ?? 360 * luck(t.n)) * Math.PI / 180, lean: t.lean ?? [0, 0], off: this.#off.get(t.key) });
    const had = this.#known.get(t.key); // when the net is made anew the same sign stands there again
    if (had && had !== t && had.ok && Math.hypot(had.x - t.x, had.z - t.z) < 1.5) Object.assign(t, { y: had.y, ok: had.ok, lean: had.lean, asked: had.asked }); else if (!t.ok) t.y = t.base ?? 0;
    return t;
  }
  #known = new Map();

  #all() { this.things = [...[...this.#squares.values()].flatMap((s) => s.things), ...this.#posts.list]; this.#known = new Map(this.things.map((t) => [t.key, t])); this.#poles = new Map(this.things.filter((t) => PROPS[t.name].wires).map((t) => [foot(t.lon, t.lat), t])); this.#looked = this.#where = 0; }
  #poles = new Map(); // by where they stand

  /** Where the drone is now: gets what is missing, one square after the other, and forgets what is far away. */
  #around(at) {
    const f = this.#frame, { world, group } = this;
    if (!f || Math.hypot(at.lat - f.lat, (at.lon - f.lon) * Math.cos(at.lat * Math.PI / 180)) * 111_000 > FAR) {
      this.#frame = { lat: at.lat, lon: at.lon };
      world.frame(at.lat, at.lon, 0, 0, group.matrix);
      group.updateWorldMatrix(true, false);
      this.#lift = []; this.#known.clear(); this.#dark = [];
      for (const s of this.#squares.values()) for (const t of s.things) { t.ok = false; this.#put(t); }
      for (const t of this.#posts.list) { t.ok = false; this.#put(t); }
      this.#all();
    }
    const up = REACH / 111_000 * SIDE, side = up / Math.cos(at.lat * Math.PI / 180), a = at.lat * SIDE, b = at.lon * SIDE, want = [];
    for (let r = Math.floor(a - up); r <= Math.floor(a + up); r++) for (let c = Math.floor(b - side); c <= Math.floor(b + side); c++) want.push([`${r},${c}`, r, c, Math.hypot(r + 0.5 - a, (c + 0.5 - b) * Math.cos(at.lat * Math.PI / 180))]);
    let less = false;
    for (const [k] of this.#squares) { const [r, c] = k.split(',').map(Number); if (Math.abs(r + 0.5 - a) > 3 || Math.abs(c + 0.5 - b) > 4) { this.#squares.delete(k); less = true; } }
    if (less) this.#all();
    const now = performance.now(), next = want.sort((p, q) => p[3] - q[3]).find(([k]) => (this.#squares.get(k)?.later ?? true) && !(this.#asked.get(k) > now));
    if (!next || this.#busy) return;
    this.#busy = true;
    this.#asked.set(next[0], now + 45_000); // when it does not work, again after a while
    this.ask(next[1], next[2]).then((d) => {
      const things = d.things.filter(([name]) => PROPS[name]).map(([name, lon, lat, look, n, high]) => ({ key: `${name}:${n}`, name, i: NAMES.indexOf(name), lat, lon, look, n, high: high ?? null, dye: name === 'letterbox' ? DYES[Math.floor(luck(n, 3) * DYES.length)] : 0 }));
      for (const t of things) this.#put(t);
      this.#squares.set(next[0], { things, wires: d.wires.map((w) => ({ at: w, a: null, b: null })), later: Boolean(d.later) });
      this.trouble = null;
      this.#all();
    }).catch((e) => { this.trouble = String(e.message ?? e); if (/on its way/.test(this.trouble)) this.#asked.set(next[0], performance.now() + 8000); }).finally(() => { this.#busy = false; this.#due = 0; });
  }

  /** How high the ground is under one of them, and how it slopes. Where the physics knows the ground it is that one, else what one sees: a look down from a bit over where the maps say it is. A car or a hedge that sticks out there is not the ground. */
  #ground(t) {
    const { world, wreck, group } = this, spot = (x, y, z) => _v.set(x, y, z).applyMatrix4(group.matrixWorld), here = wreck.on ? wreck.groundAt(spot(t.x, t.y, t.z)) : null;
    const lift = this.#lift.length > 6 ? this.#lift.toSorted((a, b) => a - b)[this.#lift.length >> 1] : 0, from = t.base === null ? 400 : t.base + lift + 2.6;
    const high = (x, z) => { const h = world.hit(spot(x, from, z).clone(), DOWN, t.base === null ? 1500 : 9, true); return h ? this.#into(h).y : h; };
    let y = here === null ? high(t.x, t.z) : this.#into(_w.copy(_v).setY(here)).y;
    if (y === undefined) { t.soon = true; return; }
    if (y === null) return;
    if (t.base !== null) { const off = y - t.base; if (here === null && Math.abs(off) < 2.2) { this.#lift.push(off); if (this.#lift.length > 60) this.#lift.shift(); } if (off - lift > (here === null ? 0.8 : 1.6)) y = t.base + lift; } // for the physics a roof is ground, too, until somebody breaks the house
    if (!t.sloped && (PROPS[t.name].tall > 2 || PROPS[t.name].lamp)) { const e = high(t.x + 3, t.z), s = high(t.x, t.z + 3), flat = (h) => (h === null || h === undefined || Math.abs(h - y) > 0.5 ? 0 : (h - y) / 3); t.lean = [flat(e), flat(s)]; t.sloped = true; }
    t.to = y;
    if (!t.ok) { t.y = y; t.ok = true; }
  }

  /** Once per picture. pos: where the drone is, camera: what one looks through, pixel, wide, dark: see tick() in cars.js, sea: how high sea level is over the ellipsoid. film: what the clock of the smashing says in a replay, else null. */
  tick(now, dt, { pos, camera, pixel, wide, dark, sea }, film = null) {
    const { group, draw, world } = this;
    group.visible = this.on && draw.ready && Boolean(this.#frame);
    if (!this.on || !draw.ready) return;
    if (now > this.#due) { this.#due = now + 700; this.sea = sea; this.#around(world.toEarth(pos)); }
    const courts = dark > 0.1 ? this.wreck?.forecourts?.() ?? [] : []; // the roofs over the pumps, see below
    if (!this.things.length && !courts.length) return;
    group.updateWorldMatrix(true, false);
    const eye = this.#into(_w.setFromMatrixPosition(camera.matrixWorld)).clone(), ahead = _w.set(0, 0, -1).transformDirection(camera.matrixWorld).transformDirection(_m).clone();
    if (now > this.#looked) { this.#looked = now + 400; this.#near = this.things.filter((t) => (t.d = Math.hypot(t.x - eye.x, t.z - eye.z)) < SEEN).sort((a, b) => a.d - b.d); }
    const near = this.#near, new1 = near.findIndex((t) => !t.ok && !(t.wait > now) && t.d < PROPS[t.name].far * 1.1);
    const again = () => { for (let k = 0; k < 24; k++) { const t = near[this.#turn++ % near.length]; if (t?.ok && t.off === undefined && t.d < PROPS[t.name].far * 1.1) return t; } return null; };
    const due = now > this.#check; if (due) this.#check = now + 60; // a look at the ground takes a tenth of a millisecond, and most things need three
    for (const t of [near[new1], due ? again() : null]) if (t) { this.#ground(t); if (!t.ok) t.wait = now + (t.soon ? 250 : 1500); t.soon = false; } // one that is new, and one that has been looked at before: finer pictures may have come
    const { lights } = this.roadway ?? {}, brains = lights?.made === this.#posts.made ? lights.state : null, wink = now % 1000 < 520 ? 0 : 4, step = 1 - Math.exp(-6 * dt);
    this.#dark = this.#dark.filter((o) => now - o.at < 600_000);
    draw.begin({ dark, pixel, clock: now / 1000 });
    for (const t of near) {
      if (!t.ok || (t.off !== undefined && (film === null || t.off <= film))) continue;
      const { tall, lamp } = PROPS[t.name], far = PROPS[t.name].far * this.far, x = t.x - eye.x, y = t.y + 0.5 * tall - eye.y, z = t.z - eye.z, d = Math.sqrt(x * x + y * y + z * z) || 1;
      if (Math.abs(t.to - t.y) > 1e-3) t.y += (t.to - t.y) * step;
      if (d > far || (d > 30 && (x * ahead.x + y * ahead.y + z * ahead.z) / d < wide - (6 + 1.4 * tall + (lamp && dark > 0.1 ? 1.4 * lamp[3] : 0)) / d)) continue; // its light may still be in the picture
      const out = lamp || t.light >= 0 ? this.#outage(t, now) : 1, there = Math.min(1, (far - d) / (0.14 * far));
      draw.put(t.i, [t.x, t.y, t.z], t.turn, { tall: tall / (d * pixel), there, lit: lamp ? out * Math.max(0, Math.min(1, (dark - 0.1 - 0.12 * luck(t.n, 1)) * 6)) : 0, dye: t.dye, lean: t.lean, shows: t.light >= 0 ? (out < 0.5 ? 4 : brains ? (brains[t.light] >> (2 * t.phase)) & 3 : wink) : -1 });
    }
    if (film !== null || this.#loose || now > this.#strung) { // the wires hang there as they are, until one of them comes down
      this.#strung = now + 250;
      this.#loose = false;
      draw.string();
      for (const s of this.#squares.values()) for (const w of s.wires) this.#wire(w, eye, film);
    }
    for (const c of courts) { // under them it is as bright as day
      const { x, z } = this.#into(_v.copy(c.lamps[0])), lit = Math.min(1, (dark - 0.1) * 6) * c.whole * this.#outage({ x, z, n: c.n }, now);
      if (lit > 0.01 && Math.hypot(x - eye.x, z - eye.z) < SEEN) for (const l of c.lamps) { const q = this.#into(_v.copy(l)); draw.shine([q.x, q.y, q.z], q.y - c.high, c.wide, 2.4 * lit); }
    }
    draw.end();
    this.stands = draw.seen;
  }

  /** How much power there is: when a transformer goes, everything around it flickers and is dark. */
  #outage(t, now) { let k = 1; for (const o of this.#dark) if (Math.hypot(t.x - o.x, t.z - o.z) < BLOCK) { const s = (now - o.at) / 1000 - 0.25 * luck(t.n, 2); k = Math.min(k, s > 0.7 ? 0 : s < 0 ? 1 : Math.sin(s * 61 + t.n) > 0.1 ? 0.7 : 0); } return k; }

  /** Where the power is gone, for the windows: fills in [x and z in the scene, how far around it, for how many seconds], the latest first, and 0 for how far when there are no more. */
  outages(list, now) { const l = this.on ? this.#dark : []; list.forEach((v, i) => { const o = l[l.length - 1 - i]; if (!o) { v.set(0, 0, 0, 0); return; } _v.set(o.x, 0, o.z).applyMatrix4(this.group.matrixWorld); v.set(_v.x, _v.z, BLOCK, (now - o.at) / 1000); }); }

  #strung = 0; // when they are looked at again
  #loose = false; // one of them is on its way down
  /** The wires between two poles. When one of the poles goes, they come down on that side and hang from the other one. */
  #wire(w, eye, film) {
    if (!w.a || !w.b) { if (w.tried === this.#squares.size) return; w.tried = this.#squares.size; w.a ??= this.#pole(w.at[0], w.at[1]); w.b ??= this.#pole(w.at[2], w.at[3]); if (!w.a || !w.b) return; }
    const now = film ?? this.wreck.clock, gone = (t) => (t.off !== undefined && t.off <= now ? now - t.off : null);
    let { a, b } = w, fell = gone(b);
    if (!a.ok || !b.ok || Math.min(Math.hypot(a.x - eye.x, a.z - eye.z), Math.hypot(b.x - eye.x, b.z - eye.z)) > 620) return;
    if (gone(a) !== null) { if (fell !== null) return; fell = gone(a); [a, b] = [b, a]; }
    const ca = Math.cos(a.turn), sa = Math.sin(a.turn), cb = Math.cos(b.turn), sb = Math.sin(b.turn), side = ca * cb + sa * sb < 0 ? -1 : 1, dx = b.x - a.x, dz = b.z - a.z, long = Math.hypot(dx, dz) || 1, sag = 0.25 + 0.016 * long;
    PROPS[a.name].wires.forEach(([u, v, q], i) => {
      const thick = v < 9 ? 0.032 : 0.014, from = [a.x + u * ca + q * sa, a.y + v, a.z - u * sa + q * ca], to = [b.x + side * u * cb + q * sb, b.y + v, b.z - side * u * sb + q * cb];
      if (fell === null) { this.draw.wire(from, to, v < 9 ? 1.4 * sag : sag, thick); return; }
      const k = Math.min(1, fell * fell * 1.15), far = Math.min(0.62 * long, 5 + 2.6 * i), end = [a.x + dx / long * far + 0.9 * (i - 1.5) * dz / long, a.y + (b.y - a.y) * far / long + 0.05, a.z + dz / long * far - 0.9 * (i - 1.5) * dx / long], foot = [from[0] + (end[0] - from[0]) * 0.16, end[1] + 0.02, from[2] + (end[2] - from[2]) * 0.16], at = (p) => p.map((x, j) => to[j] + (x - to[j]) * k);
      if (k < 1) { this.#loose = true; this.draw.wire(from, at(end), sag * (1 - k), thick); } else { this.draw.wire(from, foot, -0.12, thick); this.draw.wire(foot, end, 0, thick); } // it hangs down from the pole and lies on the ground from there on
    });
  }
  #pole(lon, lat) { for (const [u, v] of AROUND) { const t = this.#poles.get(foot(lon + u, lat + v)); if (t && Math.hypot(t.lon - lon, t.lat - lat) < 1e-6) return t; } return null; }

  /** How far away the first of them is that somebody points at, or Infinity. eye, dir: in the scene. */
  aim(eye, dir, far = 400) {
    if (!this.on) return Infinity;
    const m = _m.copy(this.group.matrixWorld).invert(), o = eye.clone().applyMatrix4(m), d = dir.clone().transformDirection(m), O = o.toArray(), D = d.toArray();
    let best = far;
    for (const t of this.things) {
      if (!t.ok || t.off !== undefined) continue;
      const { tall } = PROPS[t.name], x = t.x - o.x, y = t.y + tall / 2 - o.y, z = t.z - o.z, along = x * d.x + y * d.y + z * d.z, r = tall / 2 + SHAPES[t.name].wide + 0.1 + 0.004 * along;
      if (along > -r && along - r < best && x * x + y * y + z * z - along * along < r * r) best = Math.min(best, struck(t, O, D, best));
    }
    return best < far ? best : Infinity;
  }

  /** Is a spot of the scene in one of them? Gives it, or null. */
  hit(pos, r = 0) {
    if (!this.on || !this.draw.ready || !this.#near.length) return null;
    const p = this.#into(pos).clone();
    return this.#near.find((t) => t.ok && t.off === undefined && Math.abs(t.x - p.x) < 14 && Math.abs(t.z - p.z) < 14 && beside(t, p.x, p.y, p.z) < r) ?? null;
  }

  /** Once per picture, after the physics: whoever is about to be hit goes over to it. drone: a tough one runs them down. */
  meet(now, drone) {
    const { wreck } = this, s = wreck.known;
    if (!this.on || !this.draw.ready || !this.#frame || !wreck.on || wreck.failed || !s.length) { this.#blasts = []; return; }
    if (now > this.#where) { // who the physics could take: this changes slowly
      this.#where = now + 350;
      const m = _m.copy(wreck.group.matrixWorld).invert().multiply(this.group.matrixWorld).clone(), turn = Math.atan2(m.elements[8], m.elements[10]);
      this.#cells.clear();
      this.#here = this.#near.filter((t) => t.ok && t.off === undefined).map((t) => { const p = _v.set(t.x, t.y, t.z).applyMatrix4(m); return { t, name: t.name, x: p.x, y: p.y, z: p.z, turn: t.turn + turn }; }).filter((o) => s.some((g) => Math.abs(o.x - g.x) < g.half - 10 && Math.abs(o.z - g.z) < g.half - 10));
      for (const o of this.#here) { const r = SHAPES[o.name].wide + 0.6; for (let i = Math.floor((o.x - r) / CELL); i <= Math.floor((o.x + r) / CELL); i++) for (let j = Math.floor((o.z - r) / CELL); j <= Math.floor((o.z + r) / CELL); j++) { const k = i * 8192 + j; (this.#cells.get(k) ?? this.#cells.set(k, []).get(k)).push(o); } }
      const far = new Map(); for (const t of this.#near) if (t.ok && t.d < 200) far.set(t.name, Math.min(far.get(t.name) ?? 200, t.d)); const need = [...far.keys()].filter((n) => !wreck.garaged(n) && !this.#ordered.has(n)).sort((a, b) => far.get(a) - far.get(b)); // what is around the drone, the closest first: the physics itself only comes along once somebody throws something
      if (need.length) { for (const n of need) this.#ordered.add(n); wreck.garage(need).finally(() => { for (const n of need) this.#ordered.delete(n); }); } // whatever did not work out is ordered once more
    }
    const { balls, bits } = wreck.threats(), here = this.#here, open = (o) => o.t.off === undefined && !(o.t.asked > now);
    if (drone.kind.tough && !drone.crashed) balls.push({ p: wreck.into(drone.pos), v: wreck.toward(drone.vel), r: drone.kind.r });
    for (const b of balls) {
      for (const o of here) if (open(o) && meets(b, o) !== null) this.#take(o, now);
      if (b.boom) { const p = wreck.lands(b, SOON + 0.1); if (p) for (const o of here.filter((o) => open(o) && Math.hypot(o.x - p[0], o.y + 1 - p[1], o.z - p[2]) < 1.05 * b.boom + 2).sort((a, c) => Math.hypot(a.x - p[0], a.z - p[2]) - Math.hypot(c.x - p[0], c.z - p[2])).slice(0, 26)) this.#take(o, now); } // a bomb is about to go off beside it: it should be a thing by then, so every piece of it feels the blow
    }
    for (let i = 0; i < bits.length; i += 6) {
      const ball = { p: [bits[i], bits[i + 1], bits[i + 2]], v: [bits[i + 3], bits[i + 4], bits[i + 5]], r: 0.2 };
      for (const t of [0, SOON / 2, SOON]) for (const o of this.#cells.get(Math.floor((ball.p[0] + ball.v[0] * t) / CELL) * 8192 + Math.floor((ball.p[2] + ball.v[2] * t) / CELL)) ?? []) if (open(o) && meets(ball, o) !== null) this.#take(o, now);
    }
    for (const b of this.#blasts) { const p = wreck.into(b.at); for (const o of here) { const hit = open(o) && push(o, { p, reach: b.reach, out: b.out }); if (hit) this.#take(o, now, hit); } }
    this.#blasts = [];
  }

  #took = 0;
  /** It goes over to the physics. hit: { v, w }, what an explosion adds. */
  #take(o, now, hit = null) {
    const { wreck, group } = this, { t } = o;
    t.asked = now + 1200;
    if (!wreck.garaged(t.name)) return;
    const at = new Vector3(t.x, t.y, t.z).applyMatrix4(group.matrixWorld), q = new Quaternion().setFromRotationMatrix(group.matrixWorld).multiply(_q.setFromAxisAngle(UP, t.turn)), v = hit ? new Vector3(...hit.v).applyQuaternion(wreck.turned) : STILL;
    wreck.ride({ kind: t.name, prop: true, at, q, v, w: hit?.w, paint: t.dye || undefined }, () => { t.off = wreck.clock; this.#off.set(t.key, wreck.clock); this.#strung = 0; }).then((there) => { if (there) this.told.took?.(t.name, ++this.#took); }).catch((err) => console.warn('That one stays where it is:', err.message));
  }
}
