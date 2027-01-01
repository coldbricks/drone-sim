// Everything between the planes in the sky and the smashing: who gets hit, what is left of them, and what that does on the ground. skyfall.js and downed.js work out how it falls, here it meets the sky (skies.js), what was thrown (wreck.js), and fire and
// smoke (puffs.js). All of it counts in the frame of the smashing: meters, x to the east, y up, z to the south.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { Chutes } from './chutes.js';
import { ball } from './downed.js';
import { nose, painted } from './planes.js';
import { FLAME, MIST, SMOKE, Trail } from './puffs.js';
import { Skyfall, meets } from './skyfall.js';

const RAD = Math.PI / 180, SIGHT = 14000, OWN = new Set(['a5c911', '1a']); // meters: nobody hits anything farther away. And who is not up for that: the helicopter of the news has a way of its own to come down, and the big plane drops our bombs
const _m = new Matrix4(), _q = new Quaternion(), _p = new Vector3(), _s = new Vector3();

/** What a new one costs, in dollars, as good as anybody knows: that is what the bill says. */
export const WORTH = { a320: 1.1e8, b737: 1.2e8, b767: 2.2e8, b777: 3.7e8, a380: 4.4e8, e170: 5e7, crj9: 4.8e7, e145: 2.1e7, cl60: 3.2e7, c130: 1.1e8, c17: 3.8e8, c172: 4.5e5, heli: 2.1e7, as35: 3.5e6 };

/** Planes as skyfall.js wants them. list: the ones of planes.js after its tick, into(v), lies(q): from the scene into the frame. */
export function targets(list, into, lies, aims = false) {
  const out = [];
  for (const p of list) {
    if (!p.spot || !p.turned || !(p.far < SIGHT) || (OWN.has(p.hex) && !(aims && p.hex === 'a5c911'))) continue;
    const { at, speed, down } = p, is = painted(p), way = at.way * RAD, up = (at.climb ?? 0) * RAD, flat = speed * Math.cos(up);
    if (!is) continue;
    out.push({ id: p.hex, call: p.call, type: p.type, model: is.model, long: p.long, p: into(p.spot), q: lies(p.turned), v: down && speed < 1 ? [0, 0, 0] : [flat * Math.sin(way), speed * Math.sin(up), -flat * Math.cos(way)], up: nose({ climb: at.climb, speed, down }) - (at.climb ?? 0), down: Boolean(down), army: p.army, of: p });
  }
  return out;
}

export class Skyhigh {
  #was = new Map(); // where everything was one picture ago
  #frame = null;
  #trails = new Map(); // part of a plane -> the smoke it leaves
  #glow = 0;

  /** wreck, skies, light: see main.js. told: { down(plane, by, total), boom(p, kg, far), crash(p, hard), snap(p), lands(chute) }: what one hears and reads about it, places in the frame. */
  constructor({ wreck, skies, light, told = {} }) {
    Object.assign(this, { wreck, skies, light, told });
    this.chutes = new Chutes(light);
    wreck.things.add(this.chutes);
    this.fall = new Skyfall({ floor: (x, y, z) => wreck.floorUnder([x, y, z]), told: {
      burst: (p, v, kg) => this.#fireball(p, v, kg),
      crash: (hit) => this.#crash(hit),
      down: (plane, by) => { skies.lose(plane.id); wreck.bill.plane(WORTH[plane.model] ?? 5e7); told.down?.(plane, by, this.fall.count); },
      snap: (p) => told.snap?.(p),
      lands: (c) => told.lands?.(c),
    } });
  }

  get busy() { return this.fall.busy; }
  clear() { this.fall.clear(); this.#was.clear(); this.#trails.clear(); this.chutes.visible = false; this.skies.planes.broken([], 0); }

  /** The planes one can hit right now. */
  /** aims: also the helicopter of the news, which can be hit, but comes down its own way (news.js). */
  #targets(aims) { const { wreck, skies } = this; return skies.set.planes ? targets([...skies.traffic.planes.values(), ...skies.extra], (v) => wreck.into(v), (q) => wreck.lies(q), aims) : []; }

  /** Which one is under the cross: { plane, far }, or null. eye, dir: in the frame. */
  aimed(eye, dir) { return Skyfall.aimed(this.#targets(true), eye, dir); }
  /** Where one of them will be in s seconds, or null when it is gone. */
  ahead(id, s = 0) { const t = this.#targets(true).find((x) => x.id === id); return t ? t.p.map((x, k) => x + t.v[k] * Math.min(s, 8)) : null; }

  /** Once per picture, after planes.js has put everybody in their place. drone: { p, r } in the frame, or null. play: is anybody breaking things? hold: a film runs, and nothing up here goes on. Gives the plane the drone flew into, or null. */
  tick(dt, { drone = null, clock, play, hold = false }) {
    const { wreck, fall } = this;
    if (!play) { if (this.busy) this.clear(); return null; }
    if (hold) return null;
    if (this.#frame !== wreck.frames) { this.#frame = wreck.frames; this.#was.clear(); } // everything has other numbers now
    const now = new Map(), step = (id, p) => { const was = this.#was.get(id) ?? p; now.set(id, p); return was; };
    const planes = this.#targets().map((t) => ({ ...t, was: step(t.id, t.p) })), things = wreck.airborne().filter((b) => b.p).map((b) => ({ id: b.id, r: b.r, reach: b.reach, p: b.p, was: step(`b${b.id}`, b.p) }));
    if (drone) things.push({ id: 'drone', r: drone.r, reach: 0, p: drone.p, was: step('drone', drone.p) });
    this.#was = now;
    let hit = null;
    for (const { plane, thing, at, p } of meets(planes, things)) {
      this.#down(plane, at, { reach: thing.reach ?? 0, by: thing.id });
      if (thing.id === 'drone') hit = plane; else if (thing.reach) wreck.burst(thing.id, p);
    }
    fall.step(dt, [wreck.wind[0], 0, wreck.wind[1]]);
    this.#smoke(dt, clock);
    this.draw(clock);
    return hit;
  }

  #down(plane, at, how) { this.fall.hit({ ...plane, looks: this.skies.planes.looks(plane.of) }, at, how); }

  /** Something blew up, somewhere: a plane that is close comes apart, and what lies around there flies on. p: in the frame. */
  blown(p, reach, out) {
    for (const t of this.#targets()) {
      const d = p.map((x, k) => x - t.p[k]), far = Math.hypot(...d);
      if (far > 0.5 * t.long + 1.05 * reach) continue;
      _q.set(...t.q).invert();
      const at = _p.set(...d).applyQuaternion(_q).multiplyScalar(1 / t.long).toArray(), k = Math.min(1, 0.45 / (Math.hypot(...at) || 1));
      this.#down(t, at.map((x) => x * k), { reach, by: 'blast' });
    }
    if (this.fall.parts.length) this.fall.blown(p, reach, out);
  }

  /** Its fuel burns in the air: a ball of fire that goes on the way the plane went, and gets slower. */
  #fireball(p, v, kg) {
    const { puffs } = this.wreck.fire, { clock } = this.wreck, [wide, long] = ball(Math.min(kg, 12000)), r = Math.min(75, wide) / 2, n = Math.round(Math.min(90, 14 + 1.4 * r)), t = Math.max(1.3, Math.min(6, long));
    const ways = Array.from({ length: n }, () => { const a = 2 * Math.PI * Math.random(), y = 2 * Math.random() - 1, k = Math.sqrt(1 - y * y), s = Math.cbrt(Math.random()); return [s * k * Math.cos(a), s * y, s * k * Math.sin(a)]; });
    ways.forEach((u, i) => {
      const from = p.map((x, k) => x + 0.25 * r * u[k]), go = v.map((x, k) => 0.55 * x + 1.5 * r / t * u[k] * 1.7);
      if (i % 2) puffs.add(from, go, 0.32 * r, 0.32 * r, t * (0.55 + 0.5 * Math.random()), FLAME, clock, -0.02 * i / n);
      puffs.add(from, go, 0.36 * r, 0.34 * r, 5 * t + 9 * Math.random(), SMOKE, clock, -0.25 * t * Math.random());
    });
    if (kg < 40) for (const u of ways.slice(0, 6)) puffs.add(p, v.map((x, k) => 0.6 * x + 6 * u[k]), 0.6, 1.2, 1.5, MIST, clock);
    this.wreck.fire.on = true;
    this.wreck.flashes?.({ p, r: 5 * r, light: [9, 5.6, 2.4], long: 0.9 * t });
    this.told.boom?.(p, kg);
  }

  /** A part of it is on the ground, or in a house. */
  #crash({ p, v, mass, r, kg, burns }) {
    const { wreck } = this, speed = Math.hypot(...v), fuel = burns ? kg : 0, reach = Math.min(26, 2.1 * Math.cbrt(Math.max(fuel, 0.02 * mass * Math.min(1, speed / 90)))), hard = 0.5 * mass * speed * speed;
    const at = wreck.spot(p, new Vector3()), way = wreck.along(v, new Vector3());
    wreck.ram(at, way, { mass: Math.min(mass, 90000), r: Math.max(0.5, r), boom: reach > 3.4 ? { reach, out: 14 + 0.5 * reach, tear: 0.5, fire: fuel > 60 ? Math.min(60, ball(fuel)[0] / 1.6 / 2) : undefined } : false, name: 'WHAT WAS A PLANE', more: false }).catch(() => {});
    this.told.crash?.(p, hard);
  }

  /** What burns leaves a trail, and what lies on the ground goes on smoking for a while. */
  #smoke(dt, clock) {
    const { fall: { parts }, wreck: { fire, wind } } = this, here = new Set();
    this.#glow += dt;
    for (const e of parts) {
      const { part } = e;
      if (!(e.burns > 0) || e.burns >= 1.96 || dt <= 0) continue;
      here.add(e.id);
      const t = this.#trails.get(e.id) ?? this.#trails.set(e.id, new Trail(fire.puffs, { gap: 2.6, every: e.down ? 0.3 : 0.05 })).get(e.id), big = Math.min(3.4, 0.5 + 0.13 * part.size), left = e.burns > 1 ? 2 - e.burns : 1, v = part.v.map((x) => 0.3 * x);
      t.every = e.rests > 0.3 ? 0.34 : 0.05;
      t.go(part.p, dt, (p, ago) => {
        const j = () => Math.random() - 0.5, spot = [p[0] + big * j(), p[1] + big * 0.5 * j() + (e.down ? 0.4 : 0), p[2] + big * j()];
        if (e.down) { fire.puffs.add(spot, [0.4 * wind[0] + j(), 2.6 + 1.6 * Math.random(), 0.4 * wind[1] + j()], big * 0.8, big * 0.9, 7 + 6 * Math.random(), SMOKE, clock, ago); if (left > 0.3) fire.puffs.add(spot, [j(), 2.2 + 1.8 * Math.random(), j()], big * 0.7 * left, big * 0.4 * left, 0.5 + 0.5 * Math.random(), FLAME, clock, ago); return; }
        fire.puffs.add(spot, v.map((x) => x + 2 * j()), big * 0.7, big * 0.75, 6 + 7 * Math.random(), SMOKE, clock, ago);
        if (Math.random() < 0.75) fire.puffs.add(spot, v.map((x) => 1.6 * x + 2 * j()), big * 0.75, big * 0.5, 0.35 + 0.4 * Math.random(), FLAME, clock, ago);
      });
    }
    if (here.size) fire.on = true;
    for (const id of this.#trails.keys()) if (!here.has(id)) this.#trails.delete(id);
  }

  /** What is left of them, and who hangs on the parachutes. */
  draw(clock) {
    const { fall, wreck, skies } = this, m = wreck.group.matrixWorld;
    skies.planes.broken(fall.parts.map((e) => ({ ...e.looks, long: e.part.long, has: e.part.has, burns: e.burns, luck: e.luck, m: new Matrix4().multiplyMatrices(m, _m.compose(_p.fromArray(e.part.whole), _q.set(...e.part.q), _s.setScalar(e.part.long))) })), clock);
    this.chutes.draw(fall.chutes, clock);
  }
}
