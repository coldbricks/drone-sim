// Everything that can be smashed: blocks, balls, the parts of a drone that came apart. No screen in here, so it runs in a worker and in tests.
// The physics is Rapier's. One step is 1/120 s. What stands goes to sleep within a second, until something touches it, so a tower costs
// nothing before you hit it. (Never create things asleep: their contacts are then only found once they have moved.)
import { MADE, PLANS } from './plans.js';

export const STEP = 1 / 120, MOST = 2600; // bodies at once
//                brick  concrete wood  steel plastic
export const HEAVY = [1900, 2300, 650, 7800, 420], GRIP = [0.75, 0.7, 0.55, 0.5, 0.45], BOUNCE = [0.05, 0.05, 0.12, 0.08, 0.35];
export const TOUGH = [4.2e6, 4.6e6, 1e7, Infinity, Infinity]; // newtons per square meter of its size before it breaks. Tried out: 33 tons bring the high-rise down with one hit, the tower with two.
const DRONE = 900, HARD = 2.5; // kilograms it pushes with, and from how many meters per second on it bursts. A real one weighs half a pound and would only tickle a wall.
const GROUND = 1, THING = 2, FLIER = 4, PART = 8, groups = (is, meets) => (is << 16) | meets;

export class Rubble {
  items = []; // { body, size, m, ball, home } or null once it broke into smaller ones
  free = []; // places in items that can be used again
  grounds = new Map(); // id -> { shape, position, index, cut: whether something was taken out }
  pads = [];
  sites = []; // where buildings stand: x, z, half their size, w and d of their concrete, turn, top and how tall
  log = []; // since the last report, in this order: [index, ball, m, size, tone, place, turn, tag, layer] is new, a bare index is gone
  all = 0; // blocks that were built, and how many of them are not in their place anymore
  down = 0;
  hits = []; // hard knocks since the last report: x, y, z, force, m
  touched = new Map(); // pairs that met within the last three steps, and when
  crash = 0; // how fast the drone ran into something
  time = 0;
  owed = 0;
  deep = -400;

  constructor(R, seed = 1) {
    this.R = R;
    this.seed = seed;
    const w = this.world = new R.World({ x: 0, y: -9.81, z: 0 });
    w.timestep = STEP;
    w.numSolverIterations = 6;
    this.events = new R.EventQueue(true);
    this.drone = w.createRigidBody(R.RigidBodyDesc.dynamic().setGravityScale(0).lockRotations().setTranslation(0, -5000, 0).setCanSleep(false).setCcdEnabled(true));
    this.droneShape = w.createCollider(R.ColliderDesc.ball(0.24).setMass(DRONE).setCollisionGroups(groups(FLIER, THING)), this.drone);
    this.drone.setEnabled(false);
    this.hook = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -5000, 0));
  }

  #random() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }

  /** Google's ground and buildings, as they stand. */
  ground(id, position, index) {
    this.drop(id);
    const { R, world } = this, kept = this.#trim(position, index);
    const shape = world.createCollider(R.ColliderDesc.trimesh(position, kept, R.TriMeshFlags.DELETE_DEGENERATE_TRIANGLES).setFriction(0.8).setRestitution(0.1).setCollisionGroups(groups(GROUND, THING | PART)));
    this.grounds.set(id, { shape, position, index, cut: kept !== index });
  }

  drop(id) { const g = this.grounds.get(id); if (g) { this.world.removeCollider(g.shape, true); this.grounds.delete(id); } }

  /** The triangles of the ground without those that stick up through a building's concrete: a lamp post there would knock the blocks over. */
  #trim(position, index) {
    const out = new Set();
    for (const s of this.sites) {
      const c = Math.cos(s.turn), k = Math.sin(s.turn);
      for (let i = 0; i < position.length; i += 3) {
        if (position[i + 1] <= s.top || position[i + 1] > s.top + s.tall + 2) continue;
        const x = position[i] - s.x, z = position[i + 2] - s.z;
        if (Math.abs(x * c - z * k) < s.w / 2 && Math.abs(x * k + z * c) < s.d / 2) out.add(i / 3);
      }
    }
    if (!out.size) return index;
    const kept = [];
    for (let i = 0; i < index.length; i += 3) if (!out.has(index[i]) && !out.has(index[i + 1]) && !out.has(index[i + 2])) kept.push(index[i], index[i + 1], index[i + 2]);
    return kept.length ? Uint32Array.from(kept) : index;
  }

  /** Once buildings came or went. */
  #retrim() { for (const [id, { position, index, cut }] of [...this.grounds]) if (cut || this.#trim(position, index) !== index) this.ground(id, position, index); }

  /** How high the ground is at a spot, looking down from `from`. */
  floor(x, z, from) { const hit = this.world.castRay(new this.R.Ray({ x, y: from, z }, { x: 0, y: -1, z: 0 }), 400, true, undefined, groups(THING, GROUND)); return hit ? from - hit.timeOfImpact : null; }

  get count() { return this.items.length - this.free.length; }

  /** One thing more. built: in which layer of a building it is (from 1), so it counts when it leaves its place. drag: the air slows it, for light parts of the drone. */
  add({ p, s, m, q = [0, 0, 0, 1], v, w, ball = false, built = 0, drag = 0, tag = 0, tone = this.#random() }) {
    const { R, world, items } = this;
    if (this.count >= MOST) return -1;
    const d = R.RigidBodyDesc.dynamic().setTranslation(...p).setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] });
    if (v) d.setLinvel(...v);
    if (w) d.setAngvel({ x: w[0], y: w[1], z: w[2] });
    if (ball || drag) d.setCcdEnabled(true);
    if (drag) d.setLinearDamping(drag).setAngularDamping(0.4 + drag * 0.3);
    const body = world.createRigidBody(d), i = this.free.pop() ?? items.length, area = Math.cbrt(s[0] * s[1] * s[2]) ** 2;
    const c = (ball ? R.ColliderDesc.ball(s[0] / 2) : R.ColliderDesc.cuboid(s[0] / 2, s[1] / 2, s[2] / 2)).setDensity(HEAVY[m]).setFriction(GRIP[m]).setRestitution(BOUNCE[m]).setCollisionGroups(m === MADE.plastic ? groups(PART, GROUND | THING) : groups(THING, GROUND | THING | FLIER | PART));
    c.setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS | R.ActiveEvents.COLLISION_EVENTS).setContactForceEventThreshold(m === MADE.plastic ? 6 : m === MADE.wood ? 1.5e4 : 6e4);
    const shape = world.createCollider(c, body);
    body.userData = i;
    items[i] = { body, shape, size: s, m, ball, tough: TOUGH[m] * area, home: built ? p : null };
    if (built) this.all++;
    this.log.push([i, ball ? 1 : 0, m, s, tone, p, q, tag, built]);
    return i;
  }

  #remove(i) {
    const it = this.items[i];
    if (it.home) this.down++;
    this.world.removeRigidBody(it.body);
    this.items[i] = null;
    this.free.push(i);
    this.log.push(i);
  }

  /** How uneven the ground under a rectangle is: its lowest and highest spot, or null where Google has none. step: meters between two looks; a parked car hides between wide ones. */
  #level([x, y, z], [w, d], turn, step = 6) {
    const c = Math.cos(turn), s = Math.sin(turn), nx = Math.max(4, Math.ceil(w / step)), nz = Math.max(4, Math.ceil(d / step));
    let low = Infinity, high = -Infinity, holes = 0;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const a = (i / nx - 0.5) * w, b = (j / nz - 0.5) * d, f = this.floor(x + a * c + b * s, z - a * s + b * c, y + 25);
      if (f === null) { if (++holes * 10 > (nx + 1) * (nz + 1)) return null; continue; } // a look can slip through between two triangles
      low = Math.min(low, f);
      high = Math.max(high, f);
    }
    return { low, high };
  }

  /** Level ground for a plan: the spot itself, the closest one on the way back to where one looks from, or else one around it. far: how far back it may go,
   *  wide: how far around. Null if there is none. */
  find(kind, at, from, far = Infinity, wide = 45) {
    const { pad } = PLANS[kind], half = Math.max(...pad) / 2, dx = from[0] - at[0], dz = from[2] - at[2], away = Math.hypot(dx, dz) || 1, ux = dx / away, uz = dz / away;
    const free = from[1] > at[1] + 45 ? 0 : half + 9, back = [], around = []; // never on top of the one who builds it
    for (let s = 0; s <= Math.min(far, away); s += 3) for (const o of [0, -5, 5, -10, 10]) back.push([s + 0.8 * Math.abs(o), s, o]);
    for (let r = 4; r <= wide; r += 4) for (let k = 0; k < 16; k++) around.push([r, r * Math.cos(k * Math.PI / 8), r * Math.sin(k * Math.PI / 8)]);
    let best = null;
    for (const [, s, o] of [...back.sort((a, b) => a[0] - b[0]), ...around]) {
      const p = [at[0] + ux * s - uz * o, best?.y ?? at[1], at[2] + uz * s + ux * o], turn = Math.atan2(from[0] - p[0], from[2] - p[2]);
      if (Math.hypot(from[0] - p[0], from[2] - p[2]) < free) continue;
      if (this.sites.some((b) => Math.hypot(b.x - p[0], b.z - p[2]) < b.half + half + 2)) continue;
      let l = this.#level(p, pad, turn);
      if (!l || l.high - l.low > 2.6 || (best && l.high - l.low > best.off - 0.4)) continue;
      l = this.#level(p, pad, turn, 0.8);
      if (!l || l.high - l.low > 2.6) continue;
      if (!best || l.high - l.low < best.off - 0.4) best = { at: [p[0], l.high, p[2]], off: l.high - l.low, y: l.high, turn };
      if (best.off < 0.8) break;
    }
    return best;
  }

  /** Puts a plan on the ground at [x, y, z], turned by `turn`, with a concrete pad under it that levels the ground. Returns how many blocks, or why not. */
  build(kind, at, turn = 0) {
    const plan = PLANS[kind], blocks = plan.blocks(), c = Math.cos(turn), s = Math.sin(turn), [w, d] = plan.pad;
    if (this.count + blocks.length > MOST) return { no: 'full' };
    const { low, high } = this.#level(at, plan.pad, turn, 0.8) ?? { low: at[1] - 1, high: at[1] };
    const { R, world } = this, top = high + 0.12, tall = top - low + 0.3, q = { x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) };
    this.pads.push(world.createCollider(R.ColliderDesc.cuboid(w / 2, tall / 2, d / 2).setTranslation(at[0], top - tall / 2, at[2]).setRotation(q).setFriction(0.9).setCollisionGroups(groups(GROUND, THING | PART))));
    this.sites.push({ x: at[0], z: at[2], half: Math.max(w, d) / 2, w, d, turn, top, tall: Math.max(...blocks.map((b) => b.p[1] + b.s[1] / 2)) });
    this.#retrim();
    for (const b of blocks) {
      const a = turn + b.turn;
      this.add({ p: [at[0] + b.p[0] * c + b.p[2] * s, top + b.p[1], at[2] - b.p[0] * s + b.p[2] * c], s: b.s, m: b.m, q: [0, Math.sin(a / 2), 0, Math.cos(a / 2)], built: 1 + b.p[1] / plan.step });
    }
    return { count: blocks.length, pad: { p: [at[0], top - tall / 2, at[2]], s: [w, tall, d], turn }, top };
  }

  ball(p, v, r) { return this.add({ p, v, s: [2 * r, 2 * r, 2 * r], m: MADE.steel, ball: true }); }

  /** A heavy ball on a cable under the drone. r = 0 cuts it loose. */
  hang(r, length = 7) {
    if (this.rope) { this.world.removeImpulseJoint(this.rope, true); this.rope = null; }
    if (!r) return -1;
    const { x, y, z } = this.hook.translation(), i = this.ball([x, y - length, z], [0, 0, 0], r);
    this.hung = i;
    if (i >= 0) this.rope = this.world.createImpulseJoint(this.R.JointData.rope(length, { x: 0, y: 0, z: 0 }, { x: 0, y: r, z: 0 }), this.hook, this.items[i].body, true);
    return i;
  }

  /** Where the drone is, or null when it is not there to be hit. */
  fly(p, v) {
    this.at = p && { p, v };
    if (!p) this.burst = false;
    if (Boolean(p) !== this.drone.isEnabled()) this.drone.setEnabled(Boolean(p));
    if (p) { this.drone.setTranslation({ x: p[0], y: p[1], z: p[2] }, true); if (!this.flew) this.hook.setTranslation({ x: p[0], y: p[1] - 0.1, z: p[2] }, true); }
    this.flew = Boolean(p);
  }

  /** Lets time pass. Returns how many steps that were. */
  pass(dt) {
    this.owed = Math.min(this.owed + dt, 5 * STEP);
    let n = 0;
    while (this.owed >= STEP) { this.owed -= STEP; this.#step(); n++; }
    return n;
  }

  #step() {
    const { world, items, drone, droneShape } = this, before = new Map();
    if (this.at) {
      const { p, v } = this.at;
      for (let k = 0; k < 3; k++) p[k] += v[k] * STEP; // between two messages it flies on
      drone.setTranslation({ x: p[0], y: p[1], z: p[2] }, true);
      drone.setLinvel({ x: v[0], y: v[1], z: v[2] }, true);
      this.hook.setNextKinematicTranslation({ x: p[0], y: p[1] - 0.1, z: p[2] });
      world.contactPairsWith(droneShape, (o) => { const b = o.parent(); if (b) before.set(o.handle, b.linvel()); });
    }
    world.step(this.events);
    this.time += STEP;
    if (this.at) world.contactPairsWith(droneShape, (o) => {
      const was = before.get(o.handle) ?? { x: 0, y: 0, z: 0 }, { v } = this.at;
      let touch = false;
      world.contactPair(droneShape, o, (m) => { if (m.numContacts() > 0) touch = true; });
      if (touch) this.crash = Math.max(this.crash, Math.hypot(v[0] - was.x, v[1] - was.y, v[2] - was.z));
    });
    if (this.crash > HARD && this.at && !this.burst) { this.burst = true; this.#blast(this.at.p, this.at.v); }
    const breaks = new Map(), { touched } = this, who = (handle) => world.getCollider(handle)?.parent()?.userData ?? 4095, key = (a, b) => (a < b ? a * 4096 + b : b * 4096 + a);
    for (const [k, t] of touched) if (this.time - t > 3.5 * STEP) touched.delete(k); else break; // oldest first
    this.events.drainCollisionEvents((a, b, began) => { if (began) { const k = key(who(a), who(b)); touched.delete(k); touched.set(k, this.time); } });
    this.events.drainContactForceEvents((e) => {
      const f = e.maxForceMagnitude(), pair = [who(e.collider1()), who(e.collider2())];
      let told = !touched.has(key(...pair));
      for (const i of pair) {
        const it = items[i];
        if (!it) continue;
        if (!told) { const t = it.body.translation(); this.hits.push(t.x, t.y, t.z, f, it.m); told = true; }
        if (f > it.tough && Math.max(...it.size) > 0.45) breaks.set(i, Math.max(f, breaks.get(i) ?? 0));
      }
    });
    for (const [i, f] of breaks) this.#shatter(i, f);
  }

  /** What a drone does to a wall when it bursts on it: it breaks what it hits and throws it out of the way, much harder than a real one could. */
  #blast(p, v) {
    const speed = Math.hypot(...v), reach = 1 + speed * 0.09, off = (it) => { const t = it.body.translation(); return [t.x - p[0], t.y - p[1], t.z - p[2]]; };
    if (speed > 8) this.items.forEach((it, i) => { if (it && it.tough < Infinity && Math.hypot(...off(it)) < reach * 0.5) this.#shatter(i, it.tough * 1.5); });
    for (const it of this.items) {
      if (!it || it.m === MADE.plastic) continue;
      const d = off(it), far = Math.hypot(...d), k = (1 - far / reach) * it.body.mass();
      if (k <= 0) continue;
      const push = (i) => k * (1.1 * v[i] + 0.4 * speed * d[i] / (far + 0.2));
      it.body.applyImpulse({ x: push(0), y: push(1), z: push(2) }, true);
    }
  }

  /** One block becomes several smaller ones that go on with its speed. */
  #shatter(i, f) {
    const it = this.items[i], { body, size, m } = it, most = Math.max(...size);
    const cuts = size.map((s) => (s > 0.62 * most || s > 1.2 ? Math.min(3, Math.max(2, Math.round(s / 0.9))) : 1)), total = cuts[0] * cuts[1] * cuts[2];
    if (total < 2 || this.count + total > MOST) return;
    const t = body.translation(), q = body.rotation(), v = body.linvel(), w = body.angvel();
    const turn = ([x, y, z]) => { const a = 2 * (q.y * z - q.z * y), b = 2 * (q.z * x - q.x * z), c = 2 * (q.x * y - q.y * x); return [x + q.w * a + q.y * c - q.z * b, y + q.w * b + q.z * a - q.x * c, z + q.w * c + q.x * b - q.y * a]; };
    this.#remove(i);
    const lines = cuts.map((n, k) => { const at = [0]; for (let j = 1; j < n; j++) at.push((j + 0.36 * (this.#random() - 0.5)) / n); at.push(1); return at.map((x) => (x - 0.5) * size[k]); });
    const burst = Math.min(2.2, 0.5 * f / it.tough);
    for (let x = 0; x < cuts[0]; x++) for (let y = 0; y < cuts[1]; y++) for (let z = 0; z < cuts[2]; z++) {
      const lo = [lines[0][x], lines[1][y], lines[2][z]], hi = [lines[0][x + 1], lines[1][y + 1], lines[2][z + 1]], mid = turn(lo.map((a, k) => (a + hi[k]) / 2)), r = () => (this.#random() - 0.5) * burst;
      this.add({ p: [t.x + mid[0], t.y + mid[1], t.z + mid[2]], s: lo.map((a, k) => (hi[k] - a) * 0.97), m, q: [q.x, q.y, q.z, q.w],
        v: [v.x + w.y * mid[2] - w.z * mid[1] + r(), v.y + w.z * mid[0] - w.x * mid[2] + r(), v.z + w.x * mid[1] - w.y * mid[0] + r()], w: [w.x + r(), w.y + r(), w.z + r()] });
    }
  }

  /** Everything that moved, for the picture: indices, and seven numbers each: place and turn. */
  moved() {
    const ids = [], xf = [];
    const lost = [];
    this.world.forEachActiveRigidBody((b) => {
      const i = b.userData, it = this.items[i];
      if (!it) return;
      const t = b.translation(), q = b.rotation(), h = it.home;
      if (h && Math.abs(t.x - h[0]) + Math.abs(t.y - h[1]) + Math.abs(t.z - h[2]) > 0.5) { it.home = null; this.down++; }
      if (t.y < this.deep) return lost.push(i); // fell off the edge of the world that is loaded
      ids.push(i);
      xf.push(t.x, t.y, t.z, q.x, q.y, q.z, q.w);
    });
    for (const i of lost) { if (this.rope && i === this.hung) this.hang(0); this.#remove(i); }
    return { ids: Uint16Array.from(ids), xf: Float32Array.from(xf) };
  }

  /** Sweeps up the parts of the drone. */
  whole() { this.items.forEach((it, i) => { if (it?.m === MADE.plastic) this.#remove(i); }); }

  /** Takes away everything that was built and thrown. The ground stays. */
  clear() {
    this.hang(0);
    for (const it of this.items) if (it) this.world.removeRigidBody(it.body);
    for (const p of this.pads) this.world.removeCollider(p, false);
    this.items = [];
    this.free = [];
    this.pads = [];
    this.sites = [];
    this.#retrim();
    this.log = [];
    this.hits = [];
    this.crash = this.all = this.down = 0;
  }
}
