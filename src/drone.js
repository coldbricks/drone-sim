// How the drones fly: the Mini 4 Pro, and the faster ones in fleet.js. No screen and no map in here, so it can be tested on its own.
// World: x east, y up, z south, meters. Heading: radians clockwise from north.
import { Vector3 } from 'three';
import { feels, shake } from './gusts.js';

const RAD = Math.PI / 180, G = 9.81;

// Speeds, the 35 degree tilt, the gimbal range and the sensing ranges are DJI's (dji.com/mini-4-pro/specs, read 2026-12-27).
// DJI does not publish how hard each mode accelerates or turns: accel, tau, yaw and yawTau are set by feel.
export const MODES = {
  C: { name: 'CINE', h: 12, up: 3, down: 3, accel: 2.4, tau: 0.8, yaw: 32, yawTau: 0.35, senses: true },
  N: { name: 'NORMAL', h: 12, up: 5, down: 5, accel: 4.6, tau: 0.5, yaw: 75, yawTau: 0.18, senses: true },
  S: { name: 'SPORT', h: 16, up: 5, down: 5, accel: G * Math.tan(35 * RAD), tau: 0.4, yaw: 110, yawTau: 0.12, senses: false },
};
export const RANGE = { front: 18, back: 15, left: 12, right: 12, up: 15, down: 12 };
export const GIMBAL = { min: -90, max: 60, speed: 100 };
const MINI = { modes: MODES, tilt: 35 * RAD, roll: 35 * RAD, bank: 0, wide: 0, r: 0.2 }; // the rest of it is in fleet.js
export const RADIUS = 0.2, LEGS = 0.08; // half its size, and how high the body sits when it has landed
export const STOP = 2.0, BRAKE = 4.5, CRASH = 2.5, ROOM = 3; // meters left in front of a wall, planned braking, a bump harder than this breaks it, and what is this far beside the path does not matter
const SOFT = 4.5; // so fast it may fall on its legs, in m/s: that is from three feet up
const RTH_HEIGHT = 40, CLEAR = 1.5; // while slewing it stays that far over everything

const expo = (x) => 0.65 * x + 0.35 * x * x * x;
const ease = (dt, tau) => 1 - Math.exp(-dt / tau);
const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const forward = (yaw, out = new Vector3()) => out.set(Math.sin(yaw), 0, -Math.cos(yaw));
export const rightOf = (yaw, out = new Vector3()) => out.set(Math.cos(yaw), 0, Math.sin(yaw));

const _f = new Vector3(), _r = new Vector3(), _cmd = new Vector3(), _a = new Vector3(), _next = new Vector3(), _way = { dir: new Vector3() };

/** Does a flight in this direction pass it with room to spare? What it is heading for is found by the look-ahead. */
const passes = (v, { dir, dist }) => { const h = Math.hypot(v.x, v.z); return h < 0.3 || Math.abs(v.x * dir.z - v.z * dir.x) * dist / h > ROOM; };

/** How something the sensors see limits the flight: in which direction, how far away it is, how much room stays (stop) and what speed is
 *  always allowed (least). Null for the ground below, which has its own rule. */
function inTheWay({ dir, dist, normal }) {
  if (dir.y < -0.8) return null;
  const flat = Math.hypot(dir.x, dir.z);
  if (normal?.y > 0.7) { _way.dir.copy(normal).negate(); return Object.assign(_way, { dist: -dist * dir.dot(normal), stop: 0.5, least: 0.5 }); } // rising ground: it may come close, and lifts the flight along
  if (normal) _way.dir.copy(dir); // in the flight path
  else if (dir.y > flat) { _way.dir.set(0, 1, 0); dist *= dir.y; } // a ceiling
  else { _way.dir.set(dir.x / flat, 0, dir.z / flat); dist *= flat; } // a wall: never a reason to climb or to sink slower
  return Object.assign(_way, { dist, stop: STOP, least: 0 });
}

/** A gear with more in it. k: how much of that, 0 to 1. */
const hurried = (m, k) => ({ ...m, h: m.h * (1 + 0.6 * k), up: m.up * (1 + 0.6 * k), down: m.down * (1 + 0.6 * k), accel: m.accel * (1 + 0.5 * k), lift: (m.lift ?? 7) * (1 + 0.5 * k) });

export class Drone {
  kind = MINI; // which one it is, see fleet.js
  mode = 'N';
  pos = new Vector3();
  vel = new Vector3();
  acc = new Vector3();
  yaw = 0;
  yawRate = 0;
  gimbal = 0; // degrees, 0 is level
  gimbalRate = 0;
  zoom = 1;
  look = 1; // how fast it and its camera turn, against the usual
  want = null; // while slewing: the height it was sent to, or null
  agile = 1; // how much faster than the real one it turns and tilts its camera, for aiming
  hurry = false; // somebody holds the button for more: then it goes half as fast again, and pulls harder
  rush = 0; // how much of that is there by now, 0 to 1
  lean = { pitch: 0, roll: 0 };
  home = new Vector3();
  landed = false;
  rest = 0; // how far the ground was away from it when it sat down: on a slope or in a bush more than its legs
  lost = 0; // for how many seconds there has been nothing under it anymore
  crashed = null; // { speed, spin }
  auto = null; // null, 'home', 'land'
  braking = 0; // meters to what it is braking for
  time = 0;
  spot = new Vector3(); // where it last moved to, and for how long it has been stuck there on the way down
  still = 0;
  bump = 0; // how hard it last ran into something
  engines = true;
  power = 1; // how much of their push is there: they need a moment to stop and to start
  spin = { pitch: 0, roll: 0, way: 0 }; // how it tumbles while it falls
  warm = 0; // so many degrees hotter than the air of the day: whoever hangs over a fire gets hot
  sway = { pitch: 0, roll: 0, vp: 0, vr: 0 }; // how the air tips it right now, and how fast that changes
  #felt = new Vector3(); // the wind it has noticed, and works against
  #body = null; // how it takes moving air, see gusts.js
  #seed = 6.28 * Math.random();
  extra = 0; // how much it is over its speed by now, and what a dive or a climb does to it, in m/s
  swing = 0;

  /** What it does in the gear it is in. */
  get gear() { return this.kind.modes[this.mode]; }

  place(pos, yaw, gimbal = 0) {
    this.pos.copy(pos);
    this.home.copy(pos);
    this.vel.set(0, 0, 0);
    this.acc.set(0, 0, 0);
    this.lean.pitch = this.lean.roll = this.yawRate = this.gimbalRate = this.braking = this.time = 0;
    this.yaw = turn(yaw);
    this.gimbal = gimbal;
    this.zoom = 1;
    this.landed = false;
    this.crashed = this.auto = null;
    this.engines = true;
    this.power = 1;
    this.extra = this.swing = this.rush = this.warm = 0;
    this.#felt.set(0, 0, 0);
    this.sway = { pitch: 0, roll: 0, vp: 0, vr: 0 };
    this.hurry = false;
  }

  /** Engines off, or on again. In the air it falls until they run again. */
  cut(on = !this.engines) {
    if (this.crashed || on === this.engines) return;
    this.engines = on;
    this.auto = null;
    if (!on) Object.assign(this.spin, { pitch: 0, roll: 0, way: 6.28 * Math.random() });
  }

  get falling() { return this.power < 0.97 && !this.landed && !this.crashed; }

  /** So many meters it needs to catch itself, if the engines were started now. */
  get last() {
    const v = Math.max(0, -this.vel.y), { lift = 7, tau } = this.gear, soft = lift * tau; // its push grows for a moment, then it brakes as hard as it can, and the last bit softly
    return 0.42 * v + (v > soft ? v * v / (2 * lift) + soft * tau / 2 : v * tau) + 1.5;
  }

  /** Does it still stand on something? The ground may move a little when a sharper picture of it comes in, and then the drone moves along. When it is far below all of a sudden, and nothing else holds it (env.held), what it stood on is gone. */
  #sits(dt, env) {
    this.yawRate = 0;
    this.lean.pitch = this.lean.roll = 0;
    this.auto = null;
    if (env.ground === null) return true; // nobody knows
    const gap = this.pos.y - env.ground - this.rest, gone = gap > 0.45 && !env.held?.();
    this.lost = gone ? this.lost + dt : 0;
    if (Math.abs(gap) <= 0.45 && this.rest < 0.5) this.pos.y -= gap * ease(dt, 0.12);
    return this.lost < 0.12;
  }

  /** How it takes moving air. */
  get feels() { if (this.#body?.of !== this.kind) this.#body = { of: this.kind, ...feels(this.kind.id) }; return this.#body; }

  /** The air around it moves, and takes it along. It notices, and works against that as well as it can: in a strong updraft it sinks as fast as it is able to, and still goes up. air: { up, x, z: in m/s, rough: how much it shakes on top of that, hot: so many degrees }, or null where it stands still. */
  #ride(dt, air) {
    const { feels: { takes, holds }, sway } = this, felt = this.#felt, rough = air?.rough ?? 0, n = shake(this.time, this.#seed), k = ease(dt, 0.45), wind = [air?.x ?? 0, air?.up ?? 0, air?.z ?? 0], most = [1.5 * holds, holds, 1.5 * holds];
    const a = ['x', 'y', 'z'].map((q, i) => { felt[q] += (Math.max(-most[i], Math.min(most[i], wind[i])) - felt[q]) * k; return takes * (wind[i] + rough * n[i] - felt[q]); });
    this.vel.x += a[0] * dt; this.vel.y += a[1] * dt; this.vel.z += a[2] * dt;
    const lean = (d, by, fast) => { const to = -0.55 * Math.atan(by / G); sway[fast] += ((to - sway[d]) * 90 - 7 * sway[fast]) * dt; sway[d] = Math.max(-1, Math.min(1, sway[d] + sway[fast] * dt)); }; // against the push, with a swing in it
    lean('pitch', a[0] * _f.x + a[2] * _f.z + 0.5 * takes * rough * n[1], 'vp');
    lean('roll', a[0] * _r.x + a[2] * _r.z + 0.5 * takes * rough * n[2], 'vr');
  }
  /** Is there anything left of that? */
  get #shaken() { const { sway: s } = this; return this.#felt.lengthSq() > 0.01 || Math.abs(s.pitch) + Math.abs(s.roll) + 0.1 * (Math.abs(s.vp) + Math.abs(s.vr)) > 0.004; }

  /** A blast shoves it: it tips over for a moment, and catches itself. v: how much faster that makes it, and where to. */
  kick(v) {
    if (this.crashed || this.landed) return;
    this.vel.add(v);
    forward(this.yaw, _f);
    rightOf(this.yaw, _r);
    const { sway } = this, most = (x) => Math.max(-7, Math.min(7, x));
    sway.vp += most(1.1 * v.dot(_f));
    sway.vr += most(1.1 * v.dot(_r));
  }

  /** How fast it may go right now. For most that is one number. One with a surge has no such wall: at full stick it keeps pulling, a dive makes it faster, and a climb costs speed. So does a hard turn, but that comes by itself. */
  #top(dt, m, st) {
    if (!m.surge) { this.extra = this.swing = 0; return m.h; }
    const v = Math.hypot(this.vel.x, this.vel.z), flat = Math.min(1, v / m.h), full = st.pitch > 0.92 && v > 0.92 * m.h, t = this.time, want = -(this.vel.y < 0 ? 1.05 : 0.7) * this.vel.y * flat;
    this.extra += ((full ? m.surge : 0) - this.extra) * ease(dt, full ? 6 : 1.2);
    this.swing += (want - this.swing) * ease(dt, want > this.swing ? 1.6 : 0.7);
    return m.h + this.extra + this.swing + 0.045 * this.extra * (Math.sin(1.3 * t) + Math.sin(2.1 * t + 1) + Math.sin(3.7 * t + 4)); // up there the air is never quite still
  }

  /**
   * st: throttle, yaw, pitch, roll, gimbal, zoom, each -1 to 1.
   * env: ground (height of the surface below, or null), under (room below its whole width, if known), near [{dir, dist}] (what the sensors see, with the look-ahead along the
   * flight path), sweep(from, to, radius) -> {normal, safe} or null.
   */
  step(dt, st, env) {
    dt = Math.max(0, Math.min(dt, 0.05));
    if (this.crashed) return this.#fall(dt, env);
    this.rush += ((this.hurry && !this.auto ? 1 : 0) - this.rush) * ease(dt, this.hurry ? 0.25 : 0.7);
    if (this.rush < 0.001) this.rush = 0;
    const m = this.rush ? hurried(this.gear, this.rush) : this.gear, { tilt, roll, tough, r } = this.kind;
    if (!this.landed) this.time += dt;

    this.#camera(dt, st);
    this.power += ((this.engines ? 1 : 0) - this.power) * ease(dt, this.engines ? 0.22 : 0.09);
    if (this.power > 0.985 && this.engines) this.power = 1;

    if (this.auto && Math.max(Math.abs(st.throttle), Math.abs(st.pitch), Math.abs(st.roll)) > 0.3) this.auto = null; // the pilot takes over
    let yawWish = expo(st.yaw) * m.yaw * RAD * this.agile * this.look;

    if (this.landed) {
      if (st.throttle > 0.15) { this.landed = false; this.engines = true; this.power = 1; }
      else if (this.#sits(dt, env)) return;
      else { this.landed = false; this.power = 0; this.vel.set(0, 0, 0); this.acc.set(0, 0, 0); } // the roof it stood on is gone. Its motors need a moment, and without them it falls
    }
    const above = env.ground === null ? Infinity : this.pos.y - env.ground, room = Math.min(above, env.under ?? Infinity);
    forward(this.yaw, _f);
    rightOf(this.yaw, _r);
    if (this.auto) yawWish = this.#fly(_cmd, room, env, yawWish);
    else {
      const h = this.#top(dt, m, st);
      _cmd.set(0, 0, 0).addScaledVector(_f, expo(st.pitch) * h).addScaledVector(_r, expo(st.roll) * h).clampLength(0, h);
      _cmd.y = expo(st.throttle) * (st.throttle > 0 ? m.up : m.down);
    }

    // Brakes for what the sensors see. Sport flies blind, like the real one.
    this.braking = 0;
    const lag = m.tau + 0.1; // it keeps going for this long before a wish shows
    let limit = m.accel;
    if (m.senses || this.auto) for (const o of env.near) {
      const w = inTheWay(o);
      if (!w || (!o.normal && w.dir.y === 0 && _cmd.lengthSq() > 0.1 && passes(_cmd, w) && passes(this.vel, w))) continue;
      const speed = this.vel.dot(w.dir), wish = _cmd.dot(w.dir);
      const most = Math.max(w.least, Math.sqrt(2 * BRAKE * Math.max(0, w.dist - w.stop - Math.max(0, speed) * lag)));
      if (wish > most) {
        _cmd.addScaledVector(w.dir, most - wish);
        if (wish > 0.5 && !w.least) this.braking = this.braking ? Math.min(this.braking, o.dist) : o.dist;
      }
      if (speed > most) limit = Math.max(limit, this.kind.modes.S.accel);
    }
    _cmd.y = Math.max(-m.down, Math.min(m.up, _cmd.y));
    if (_cmd.y < 0 && !(this.kind.dives && st.throttle < -0.92 && Math.hypot(this.vel.x, this.vel.z) > 8)) _cmd.y = Math.max(_cmd.y, -Math.max(0.5, room - 0.5 + this.vel.y * lag)); // slows down for the ground

    // Speed follows the wish as fast as the tilt allows; the tilt itself needs a moment.
    _a.copy(_cmd).sub(this.vel).divideScalar(m.tau);
    const lift = m.lift ?? 7, up = Math.max(-lift, Math.min(lift, _a.y));
    _a.y = 0;
    _a.clampLength(0, limit).setY(up);
    if (this.power < 1) { this.#drop(dt, _a); this.acc.copy(_a); } else this.acc.lerp(_a, ease(dt, 0.1));
    this.vel.addScaledVector(this.acc, dt);
    this.warm += ((env.air?.hot ?? 0) - this.warm) * ease(dt, this.feels.warms);
    const shaken = this.power === 1 && (Boolean(env.air) || this.#shaken);
    if (shaken) this.#ride(dt, env.air);
    this.yawRate += (yawWish - this.yawRate) * ease(dt, m.yawTau);
    this.yaw = turn(this.yaw + this.yawRate * dt);
    if (this.power < 1) this.#tumble(dt); else {
    // Leaning: what pushes it plus what holds it against the air. The Mini: 35 degrees at full sport speed.
    const push = (d, most) => Math.max(-most, Math.min(most, Math.atan((this.acc.dot(d) * 0.6 + this.vel.dot(d) * (G * Math.tan(tilt)) / this.kind.modes.S.h) / G)));
    this.lean.pitch = this.kind.nose ? push(_f, tilt) - Math.atan2(this.vel.y, Math.max(40, Math.abs(this.vel.dot(_f)))) : push(_f, tilt); // an airplane points up when it climbs
    this.lean.roll = push(_r, roll);
    if (shaken) { this.lean.pitch += this.sway.pitch; this.lean.roll += this.sway.roll; }
    }

    _next.copy(this.pos).addScaledVector(this.vel, dt);
    if (env.ground !== null && _next.y - env.ground <= LEGS && this.vel.y <= 0 && above < 2 && Math.hypot(this.vel.x, this.vel.z) < CRASH && (this.power === 1 || this.vel.y > -SOFT)) {
      _next.y = env.ground + LEGS;
      this.vel.set(0, 0, 0);
      this.acc.set(0, 0, 0);
      if (_cmd.y < 0 || !this.engines) { this.landed = true; this.rest = LEGS; this.lost = 0; this.lean.pitch = this.lean.roll = 0; }
      this.pos.copy(_next);
      return;
    }
    const hit = env.sweep(this.pos, _next, Math.min(r, Math.max(0.04, above - 0.03))); // smaller close to the ground, or it would touch before the legs do
    if (hit) {
      const speed = -this.vel.dot(hit.normal);
      this.pos.copy(hit.safe);
      if (speed > CRASH && !tough) this.crashed = { speed: this.vel.length(), t: 0, vel: this.vel.clone() };
      this.bump = speed; // for who wants to hear or feel it
      if (speed > 0) this.vel.addScaledVector(hit.normal, speed * 1.25);
      this.acc.set(0, 0, 0);
    } else this.pos.copy(_next);

    // On a slope or between bushes it cannot get all the way down. Then it sits where it is.
    if (_cmd.y > -0.3 || this.pos.distanceTo(this.spot) > 0.06) { this.spot.copy(this.pos); this.still = 0; }
    else if ((this.still += dt) > 1) { this.landed = true; this.rest = env.ground === null ? LEGS : this.pos.y - env.ground; this.lost = 0; this.vel.set(0, 0, 0); this.acc.set(0, 0, 0); }
  }

  /** What pulls it while its engines are off, or not at full power yet. a: what it would do with them. Falls, the way it falls in fleet.js: v: how fast at most, 'dart': nose first,
   *  'wing': it glides as long as it is fast enough. */
  #drop(dt, a) {
    const { v: most = 14, way } = this.kind.falls ?? {}, p = this.power ** 2, v = this.vel.length(), drag = G * v / (most * most);
    let up = 0;
    if (way === 'wing') { const k = Math.min(1, Math.hypot(this.vel.x, this.vel.z) / 75) ** 2; up = G * 0.93 * k; }
    a.multiplyScalar(p).addScaledVector(this.vel, -(1 - p) * drag);
    a.y += (1 - p) * (up - G);
  }

  /** It turns over and over, faster the faster it falls. Its engines right it again. */
  #tumble(dt) {
    const { spin, lean, power } = this, { v: most = 14, way, turns = 0.55 } = this.kind.falls ?? {}, v = this.vel.length(), p = power ** 2, flat = Math.hypot(this.vel.x, this.vel.z);
    if (way) { // nose first
      const down = Math.atan2(-this.vel.y, Math.max(way === 'wing' ? 25 : 1, flat)), to = way === 'wing' ? down : Math.max(0, down); // forward is down
      lean.pitch += (to * (1 - p) - lean.pitch) * ease(dt, 0.35);
      lean.roll += (way === 'wing' ? -lean.roll : 0.5 * (1 - p)) * (way === 'wing' ? ease(dt, 0.6) : 4 * dt);
      lean.roll = turn(lean.roll);
    } else {
      const fast = 2 * Math.PI * turns * Math.min(1, v / most) * (1 - p);
      spin.way += 0.7 * dt;
      spin.pitch += (fast * Math.cos(spin.way) - spin.pitch) * ease(dt, 0.6);
      spin.roll += (fast * 0.8 * Math.sin(spin.way) - spin.roll) * ease(dt, 0.6);
      lean.pitch = turn(lean.pitch + spin.pitch * dt);
      lean.roll = turn(lean.roll + spin.roll * dt);
      this.yaw = turn(this.yaw + 0.35 * fast * Math.sin(0.6 * spin.way) * dt);
    }
    if (this.engines) { const k = ease(dt, 0.02 + 0.16 / (0.05 + p)); lean.pitch -= lean.pitch * k; lean.roll -= lean.roll * k; spin.pitch -= spin.pitch * k; spin.roll -= spin.roll * k; }
  }

  #camera(dt, st) {
    this.gimbalRate += (expo(st.gimbal) * GIMBAL.speed * 0.6 * this.agile * this.look - this.gimbalRate) * ease(dt, 0.12);
    this.gimbal = Math.max(GIMBAL.min, Math.min(this.kind.gimbal ?? GIMBAL.max, this.gimbal + this.gimbalRate * dt));
    this.zoom = Math.max(1, Math.min(this.kind.zoom ?? 4, this.zoom * Math.exp(st.zoom * 1.1 * dt)));
  }

  /** Slewing, as in a flight simulator: it hangs still wherever it is put, nothing stops or breaks it, and the higher it is the faster it goes.
   *  floor: the height of what is below, which it stays over, or null. pace: faster or slower than usual. */
  slew(dt, st, floor, pace = 1) {
    dt = Math.max(0, Math.min(dt, 0.05));
    const high = floor === null ? 300 : Math.max(0, this.pos.y - floor), most = Math.min(2500, 12 + 1.2 * high) * pace, low = floor === null ? -Infinity : floor + CLEAR;
    this.#camera(dt, st);
    this.yawRate += (expo(st.yaw) * 90 * RAD * this.look - this.yawRate) * ease(dt, 0.1);
    this.yaw = turn(this.yaw + this.yawRate * dt);
    forward(this.yaw, _f);
    rightOf(this.yaw, _r);
    _cmd.set(0, 0, 0).addScaledVector(_f, expo(st.pitch) * most).addScaledVector(_r, expo(st.roll) * most);
    if (Math.abs(st.throttle) > 0.1) this.want = null;
    _cmd.y = expo(st.throttle) * Math.min(900, 6 + 0.9 * high) * pace;
    this.vel.lerp(_cmd, ease(dt, 0.1));
    if (_cmd.lengthSq() === 0 && this.vel.lengthSq() < 0.01) this.vel.set(0, 0, 0);
    if (this.want !== null) { this.want = Math.max(this.want, low); const y = this.want + (this.pos.y - this.want) * Math.exp(-dt / 0.3); this.vel.y = Math.abs(y - this.want) < 0.02 ? 0 : (y - this.pos.y) / dt; if (!this.vel.y) this.pos.y = this.want; }
    this.pos.addScaledVector(this.vel, dt);
    if (this.pos.y < low) { this.pos.y = low; this.vel.y = 0; }
    this.acc.set(0, 0, 0);
    this.lean.pitch = this.lean.roll = this.braking = 0;
    this.landed = false;
    this.auto = null;
  }

  /** Return to home, or land here. Returns the turn rate it wants. */
  #fly(cmd, room, env, yawWish) {
    const dx = this.home.x - this.pos.x, dz = this.home.z - this.pos.z, far = Math.hypot(dx, dz);
    if (this.auto === 'land' || far < 1.2) {
      cmd.set(far < 3 ? dx * 0.6 : 0, room > 8 ? -4 : -0.9, far < 3 ? dz * 0.6 : 0);
      if (this.auto === 'land') cmd.x = cmd.z = 0;
      return yawWish;
    }
    const top = this.home.y + RTH_HEIGHT;
    cmd.set(dx, 0, dz).divideScalar(far);
    const m = this.gear, fast = Math.max(12, Math.min(30, 0.5 * m.h)), blocked = env.near.some((o) => o.dist < 9 + (fast - 12) * 1.6 && o.dir.dot(cmd) > 0.35 && !(o.normal?.y > 0.7));
    if (blocked) return cmd.set(0, 5, 0), 0; // something in the way: straight up until it is clear
    if (this.pos.y < top - 1 && far > 15) return cmd.set(0, 5, 0), turn(Math.atan2(dx, -dz) - this.yaw) * 1.5;
    cmd.multiplyScalar(Math.min(fast, 0.5 + far * 0.45));
    return Math.max(-1.4, Math.min(1.4, turn(Math.atan2(dx, -dz) - this.yaw) * 1.8));
  }

  #fall(dt, env) {
    this.crashed.t += dt;
    if (this.crashed.down) return;
    this.vel.y -= G * dt;
    this.vel.multiplyScalar(Math.exp(-0.25 * dt));
    _next.copy(this.pos).addScaledVector(this.vel, dt);
    const hit = env.sweep(this.pos, _next, RADIUS);
    if (hit) {
      this.pos.copy(hit.safe);
      this.vel.addScaledVector(hit.normal, -1.3 * this.vel.dot(hit.normal)).multiplyScalar(0.55);
      if (hit.normal.y > 0.5 && this.vel.length() < 1.2) this.crashed.down = true;
    } else this.pos.copy(_next);
    if (env.ground !== null && this.pos.y < env.ground + LEGS) {
      this.pos.y = env.ground + LEGS;
      if (this.vel.length() < 3) this.crashed.down = true;
      this.vel.set(this.vel.x * 0.5, Math.abs(this.vel.y) * 0.3, this.vel.z * 0.5);
    }
    if (this.crashed.t > 8) this.crashed.down = true;
  }
}
