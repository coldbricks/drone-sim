// Where the traffic meets the smashing. Whoever is about to be hit stops being a driver and becomes a heap of parts that has their speed, and what lies on the road afterwards stops everybody else.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { BUILT } from './cars.js';
import { CARS } from './drivers.js';
import { PLANS } from './plans.js';

const SOON = 0.42, G = 9.81, CELL = 4; // so many seconds ahead somebody becomes a thing: the physics needs a moment to take them in
/** Half the width, the height, and how far it reaches to the back and to the front of its middle, for every kind. */
export const BOXES = CARS.map(({ name, len }) => { const { low, high } = BUILT[name]; return { wide: Math.max(low[0], high[0]), tall: Math.max(low[2], high[2]), back: Math.min(low[3], high[3], -len / 2), front: Math.max(low[4], high[4], len / 2) }; });

/** How far a spot is from a car's box, 0 inside. c: { p, h: the heading, kind }. */
export function beside(c, x, y, z) {
  const b = BOXES[c.kind], s = Math.sin(c.h), k = Math.cos(c.h), u = x - c.p[0], v = z - c.p[2], ahead = u * s - v * k, side = u * k + v * s;
  return Math.hypot(Math.max(0, Math.abs(side) - b.wide), Math.max(0, y - c.p[1] - b.tall, c.p[1] - y), Math.max(0, ahead - b.front, b.back - ahead));
}

/** When a ball meets a car, in seconds from now, or null if that is not soon. ball: { p, v, r }, c: also with v. Both go on as they do, and the ball falls. */
export function meets(ball, c, soon = SOON) {
  const b = BOXES[c.kind], dx = ball.p[0] - c.p[0], dy = ball.p[1] - c.p[1], dz = ball.p[2] - c.p[2], vx = ball.v[0] - c.v[0], vy = ball.v[1] - c.v[1], vz = ball.v[2] - c.v[2], fast = Math.hypot(vx, vy, vz), reach = ball.r + Math.max(b.front, -b.back) + 0.6;
  if (Math.hypot(dx, dy, dz) > reach + fast * soon + 1) return null;
  const n = Math.min(60, Math.max(1, Math.ceil(fast * soon / Math.max(0.3, 0.5 * ball.r)))), near = ball.r + 0.35 + 0.012 * fast;
  for (let i = 0; i <= n; i++) { const t = soon * i / n; if (beside(c, c.p[0] + dx + vx * t, c.p[1] + dy + vy * t - G * t * t / 2, c.p[2] + dz + vz * t) < near) return t; }
  return null;
}

/** What an explosion does to a car that is close to it: { v, w }, how fast it flies off and how it spins, or null if it does not feel it. The same as the physics does to every single piece (see blast in smash.wgsl.js). */
export function push(c, { p, reach, out }) {
  const at = (x, y, z) => { const d = [x - p[0], y - p[1], z - p[2]], far = Math.hypot(...d), k = Math.max(0, 1 - far / reach); return d.map((e, i) => k * ((i === 1 ? 0.3 * out : 0) + out * e / (far + 0.2))); };
  const s = Math.sin(c.h), k = Math.cos(c.h), b = BOXES[c.kind], y = c.p[1] + b.tall * 0.35, l = 0.35 * b.front, w = 0.7 * b.wide, on = (a, o) => at(c.p[0] + a * s + o * k, y, c.p[2] - a * k + o * s);
  const [front, back, right, left] = [on(l, 0), on(-l, 0), on(0, w), on(0, -w)], v = [0, 1, 2].map((i) => (front[i] + back[i] + right[i] + left[i]) / 4);
  if (Math.hypot(...v) < 0.7) return null;
  const spin = ([ax, ay, az], d, r) => [(ay * d[2] - az * d[1]) / r, (az * d[0] - ax * d[2]) / r, (ax * d[1] - ay * d[0]) / r], a = spin([s, 0, -k], front.map((e, i) => e - back[i]), 2 * l), o = spin([k, 0, s], right.map((e, i) => e - left[i]), 2 * w);
  const long = (b.front - b.back) ** 2, wide = (2 * b.wide) ** 2; // around the upright axis both of them say something, and the one that has more of the weight far out counts more
  return { v, w: a.map((e, i) => Math.max(-5, Math.min(5, i === 1 ? (long * e + wide * o[i]) / (long + wide) : e + o[i]))) };
}

/** What a sign calls it. what: the kinds of things that lie there, see litter() in wreck.js. */
export function called(what) {
  const own = [...what].find((k) => PLANS[k] && k !== 'house');
  return what.has('bridge') ? 'BRIDGE' : what.has('building') ? 'BUILDING' : what.has('house') ? 'HOUSE' : own ? PLANS[own].name : what.has('crater') ? 'CRATER' : what.has('tree') ? 'TREE' : [...what].some((k) => k !== 'car') ? 'DEBRIS' : null;
}

const _m = new Matrix4(), _o = new Vector3(), _d = new Vector3();
export class Crash {
  on = false;
  took = 0; // how many of them became things since the last time everything was cleared
  mover = null; // the best hit on somebody who drove: { far: from the drone, fast }
  lead = 0.05; // how much later the picture has them than asked for, in seconds: measured, see #seen
  what = null; // what lies on the road right now
  near = []; // everybody close to where things break, in the frame of the smashing: { id, kind, p, v, h, pair }
  #asked = new Map(); // id -> until when nobody asks again
  #blasts = [];
  #ready = false;
  #lying = new Map(); // what the drivers know about: where it comes from -> { id, l: what was said, sum }
  #count = 0;
  #where = ''; // how the two frames lay to each other when it was said
  #due = 0;
  #struck = 0;

  /** told: { struck(car, speed): the drone flew into one of them, took(n): one more of them became a thing } */
  constructor({ wreck, roadway, told = {} }) { Object.assign(this, { wreck, roadway, told }); }

  /** Something blew up. at: a spot in the scene. */
  boom(at, reach, out) { if (this.on) this.#blasts.push({ at: at.clone(), reach, out }); }

  /** Everything is whole again. */
  clear() { this.took = 0; this.mover = null; this.#blasts = []; this.#asked.clear(); this.#due = 0; }

  /** Once per picture, after the traffic went on. drone: may break one of them, or itself. */
  tick(now, drone) {
    const { wreck, roadway } = this, runs = roadway.mode !== 'off' && roadway.cars.ready && roadway.placed;
    if (runs && now > this.#struck) this.#touch(drone, now);
    this.on = Boolean(runs && wreck.on && !wreck.failed);
    if (!this.on) { this.#blasts = []; if (this.#lying.size) { this.#lying.clear(); this.what = null; roadway.walls({ grids: null }); } return; }
    if (!this.#ready) { this.#ready = true; wreck.garage(); }
    this.#look();
    const { balls, bits } = wreck.threats(), tough = drone.kind.tough && !drone.crashed;
    if (tough) balls.push({ p: wreck.into(drone.pos), v: wreck.toward(drone.vel), r: drone.kind.r });
    if (this.near.length) {
      for (const b of balls) for (const c of this.near) {
        if (meets(b, c) === null) continue;
        const fast = Math.hypot(...c.v), p = wreck.into(drone.pos), far = Math.hypot(p[0] - c.p[0], p[1] - c.p[1], p[2] - c.p[2]);
        if (b.id > 0 && fast > 7 && far > (this.mover?.far ?? 0)) this.mover = { far, fast };
        this.#over(c, now);
      }
      if (bits.length) this.#rain(bits, now);
      for (const b of this.#blasts) { const p = wreck.into(b.at); for (const c of this.near) { const hit = push(c, { p, reach: b.reach, out: b.out }); if (hit) this.#over(c, now, hit); } }
      if (wreck.gapes) for (const c of this.near) if (wreck.sinks(c.p, c.h)) this.#over(c, now); // the deck goes down under them, or they brake too late
      for (const id of roadway.crashed.splice(0)) { const c = this.near.find((o) => o.id === id); if (c) this.#over(c, now); }
    }
    this.#blasts = [];
    if (now > this.#due) { this.#due = now + 22; this.#walls(); }
  }

  /** From the frame of the traffic to that of the smashing. */
  #frame() { return _m.copy(this.wreck.group.matrixWorld).invert().multiply(this.roadway.group.matrixWorld); }

  /** Who is around, where the physics knows the ground. */
  #look() {
    const { wreck, roadway } = this, s = wreck.known;
    this.near = [];
    if (!s.length) return;
    this.#frame();
    const pairs = new Map(), had = new Set();
    for (const { x, z, half } of s) for (const b of roadway.cars.around(_m, x, z, half - 6)) { if (had.has(b.id)) continue; had.add(b.id); this.near.push(b); if (b.kind === 4 || b.kind === 6) { const o = pairs.get(b.born); if (o) { o.pair = b; b.pair = o; } else pairs.set(b.born, b); } }
  }

  /** Falling and flying pieces that come down on somebody. */
  #rain(bits, now) {
    const cells = new Map();
    for (const c of this.near) { const r = Math.max(BOXES[c.kind].front, 3) + 1; for (let i = Math.floor((c.p[0] - r) / CELL); i <= Math.floor((c.p[0] + r) / CELL); i++) for (let j = Math.floor((c.p[2] - r) / CELL); j <= Math.floor((c.p[2] + r) / CELL); j++) { const k = i * 8192 + j; (cells.get(k) ?? cells.set(k, []).get(k)).push(c); } }
    const ball = { p: [0, 0, 0], v: [0, 0, 0], r: 0.25 };
    for (let i = 0; i < bits.length; i += 6) {
      for (let k = 0; k < 3; k++) { ball.p[k] = bits[i + k]; ball.v[k] = bits[i + 3 + k]; }
      for (const t of [0, SOON / 2, SOON]) for (const c of cells.get(Math.floor((ball.p[0] + ball.v[0] * t) / CELL) * 8192 + Math.floor((ball.p[2] + ball.v[2] * t) / CELL)) ?? []) if (!((this.#asked.get(c.id) ?? 0) > now) && meets(ball, c) !== null) this.#over(c, now); // the physics may have had no room for it a moment ago
    }
  }

  /** One of them, and what it tows, goes over to the physics. hit: { v, w }, what an explosion adds. */
  #over(c, now, hit = null) {
    for (const o of c.pair ? [c, c.pair] : [c]) {
      if ((this.#asked.get(o.id) ?? 0) > now) continue;
      this.#asked.set(o.id, now + 1500);
      const car = this.roadway.car(o.id);
      if (!car) continue;
      const v = car.v.clone(), extra = hit && { v: _d.fromArray(hit.v).applyQuaternion(this.wreck.turned).clone(), w: hit.w };
      if (extra) v.add(extra.v);
      this.wreck.ride({ kind: CARS[car.kind].name, at: car.at.addScaledVector(car.v, this.lead), q: car.q, v, w: extra?.w, paint: car.paint }, (shown) => this.#seen(o.id, shown, car.v, Boolean(hit))).then((there) => { if (!there) return; this.took++; this.told.took?.(this.took, CARS[car.kind].name); }).catch((err) => console.warn('That one keeps driving:', err.message));
    }
  }

  /** From this picture on it is a thing. shown: where that is, in the scene. */
  #seen(id, shown, v, blown) {
    const car = this.roadway.car(id), fast = v.lengthSq();
    if (car && fast > 9 && !blown) { const late = _o.copy(car.at).sub(shown).dot(v) / fast; if (Math.abs(late) < 0.3) this.lead = Math.max(0, Math.min(0.2, this.lead + 0.5 * late)); }
    this.roadway.take(id);
    this.#asked.delete(id);
  }

  /** What lies on the road goes to the drivers: one of the places the physics knows at a time, and what stays there, ruins and craters, only when it is new. */
  #walls() {
    const { wreck, roadway } = this, had = this.#lying, back = _m.copy(roadway.group.matrixWorld).invert().multiply(wreck.group.matrixWorld), where = `${roadway.run} ${back.elements.slice(12).map((v) => v.toFixed(1))}`, put = [], drop = [];
    if (where !== this.#where) { if (had.size) roadway.walls({ grids: null }); had.clear(); this.#where = where; } // somebody else drives there now, or everything is counted from another spot
    const say = (from, l, sum = 0) => {
      const old = had.get(from);
      if (!l) { if (old) { drop.push(old.id); had.delete(from); } return; }
      if (old?.l === l || (old && sum && old.sum === sum)) { old.l = l; return; }
      const { box, cell, n, on } = l, mid = _o.set((box[0] + box[2]) / 2, 0, (box[1] + box[3]) / 2).applyMatrix4(back), h = (box[2] - box[0]) / 2, id = old?.id ?? ++this.#count; // from the frame of the smashing into that of the roads
      had.set(from, { id, l, sum });
      put.push({ id, box: [mid.x - h, mid.z - h, mid.x + h, mid.z + h], cell, n, on: on.slice() });
    };
    const still = [...(wreck.left?.() ?? []), ...(wreck.holes?.() ?? [])], now = wreck.litter?.();
    for (const l of still) say(l, l);
    if (now) { let sum = 1; if (now.lies) { const all = new Uint32Array(now.lies.on.buffer); for (let i = 0; i < all.length; i++) if (all[i]) sum = (Math.imul(sum, 31) + all[i] + i) | 0; } say(now.of, now.lies, sum || 1); }
    if (had.size > still.length) { const here = new Set(still); for (const from of had.keys()) if (!here.has(from) && !wreck.keeps?.(from)) say(from, null); }
    this.what = had.size ? new Set([...had.values()].flatMap(({ l }) => (l.what ? typeof l.what === 'string' ? [l.what] : [...l.what] : []))) : null;
    if (!had.size) { if (drop.length) roadway.walls({ grids: null }); return; }
    if (put.length || drop.length) roadway.walls({ put, drop }, put.map((g) => g.on.buffer));
  }

  /** What is written over the road: what lies on it, and how many lanes are closed by cars. */
  get blocked() { return this.what && this.roadway.walled ? called(this.what) : null; }
  get closed() { return this.what && this.roadway.walled && !called(this.what) ? this.roadway.walled : 0; }

  /** Does the drone fly into one of them? In front of a windshield it has no chance, and the car only gets a scratch. */
  #touch(drone, now) {
    if (drone.crashed || drone.kind.tough) return;
    const c = this.roadway.cars.at(this.roadway.group.matrixWorld, drone.pos, BOXES, 0.55 * drone.kind.r);
    if (!c) return;
    this.#struck = now + 1500;
    this.told.struck?.(c, _d.copy(drone.vel).sub(c.v).length());
  }

  /** Does anybody drive within reach of this spot, in the frame of the smashing? */
  crowd(p, reach) { return this.on && this.roadway.cars.around(this.#frame(), p.x, p.z, reach).length > 0; }

  /** Whoever the cross is on: where they will be after so many seconds, in the scene. Null: nobody. ray: { eye, dir }. */
  prey(ray) {
    if (!this.on) return null;
    const { roadway, wreck } = this, from = wreck.into(ray.eye), d = wreck.toward(ray.dir);
    let best = null, low = Infinity;
    for (const c of roadway.cars.around(this.#frame(), from[0], from[2], 420)) { // also where nothing was ever broken
      const b = BOXES[c.kind], w = [c.p[0] - from[0], c.p[1] + b.tall / 2 - from[1], c.p[2] - from[2]], t = w[0] * d[0] + w[1] * d[1] + w[2] * d[2];
      if (t < 1 || t > 420) continue;
      const off = beside(c, from[0] + d[0] * t, from[1] + d[1] * t, from[2] + d[2] * t);
      if (off < 0.8 + 0.012 * t && off * 20 + t < low) { low = off * 20 + t; best = c; }
    }
    const car = best && roadway.car(best.id);
    return car && ((t) => _o.copy(car.at).addScaledVector(car.v, t).add(_d.set(0, 0.6, 0)).clone());
  }
}
