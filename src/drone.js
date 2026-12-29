// How the drones fly: the Mini 4 Pro, and the faster ones in fleet.js. No screen and no map in here, so it can be tested on its own.
// World: x east, y up, z south, meters. Heading: radians clockwise from north.
import { Vector3 } from 'three';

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
  lean = { pitch: 0, roll: 0 };
  home = new Vector3();
  landed = false;
  crashed = null; // { speed, spin }
  auto = null; // null, 'home', 'land'
  braking = 0; // meters to what it is braking for
  time = 0;
  spot = new Vector3(); // where it last moved to, and for how long it has been stuck there on the way down
  still = 0;
  bump = 0; // how hard it last ran into something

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
  }

  /**
   * st: throttle, yaw, pitch, roll, gimbal, zoom, each -1 to 1.
   * env: ground (height of the surface below, or null), under (room below its whole width, if known), near [{dir, dist}] (what the sensors see, with the look-ahead along the
   * flight path), sweep(from, to, radius) -> {normal, safe} or null.
   */
  step(dt, st, env) {
    dt = Math.min(dt, 0.05);
    if (this.crashed) return this.#fall(dt, env);
    const m = this.gear, { tilt, roll, tough, r } = this.kind;
    if (!this.landed) this.time += dt;

    this.#camera(dt, st);

    if (this.auto && Math.max(Math.abs(st.throttle), Math.abs(st.pitch), Math.abs(st.roll)) > 0.3) this.auto = null; // the pilot takes over
    let yawWish = expo(st.yaw) * m.yaw * RAD * this.agile * this.look;

    if (this.landed) {
      if (st.throttle > 0.15) this.landed = false;
      else { this.yawRate = 0; this.lean.pitch = this.lean.roll = 0; this.auto = null; return; }
    }
    const above = env.ground === null ? Infinity : this.pos.y - env.ground, room = Math.min(above, env.under ?? Infinity);
    forward(this.yaw, _f);
    rightOf(this.yaw, _r);
    if (this.auto) yawWish = this.#fly(_cmd, room, env, yawWish);
    else {
      _cmd.set(0, 0, 0).addScaledVector(_f, expo(st.pitch) * m.h).addScaledVector(_r, expo(st.roll) * m.h).clampLength(0, m.h);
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
    this.acc.lerp(_a, ease(dt, 0.1));
    this.vel.addScaledVector(this.acc, dt);
    this.yawRate += (yawWish - this.yawRate) * ease(dt, m.yawTau);
    this.yaw = turn(this.yaw + this.yawRate * dt);

    // Leaning: what pushes it plus what holds it against the air. The Mini: 35 degrees at full sport speed.
    const push = (d, most) => Math.max(-most, Math.min(most, Math.atan((this.acc.dot(d) * 0.6 + this.vel.dot(d) * (G * Math.tan(tilt)) / this.kind.modes.S.h) / G)));
    this.lean.pitch = this.kind.nose ? push(_f, tilt) - Math.atan2(this.vel.y, Math.max(40, Math.abs(this.vel.dot(_f)))) : push(_f, tilt); // an airplane points up when it climbs
    this.lean.roll = push(_r, roll);

    _next.copy(this.pos).addScaledVector(this.vel, dt);
    if (env.ground !== null && _next.y - env.ground <= LEGS && this.vel.y <= 0 && above < 2 && Math.hypot(this.vel.x, this.vel.z) < CRASH) {
      _next.y = env.ground + LEGS;
      this.vel.set(0, 0, 0);
      this.acc.set(0, 0, 0);
      if (_cmd.y < 0) this.landed = true;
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
    else if ((this.still += dt) > 1) { this.landed = true; this.vel.set(0, 0, 0); this.acc.set(0, 0, 0); }
  }

  #camera(dt, st) {
    this.gimbalRate += (expo(st.gimbal) * GIMBAL.speed * 0.6 * this.agile * this.look - this.gimbalRate) * ease(dt, 0.12);
    this.gimbal = Math.max(GIMBAL.min, Math.min(GIMBAL.max, this.gimbal + this.gimbalRate * dt));
    this.zoom = Math.max(1, Math.min(4, this.zoom * Math.exp(st.zoom * 1.1 * dt)));
  }

  /** Slewing, as in a flight simulator: it hangs still wherever it is put, nothing stops or breaks it, and the higher it is the faster it goes.
   *  floor: the height of what is below, which it stays over, or null. pace: faster or slower than usual. */
  slew(dt, st, floor, pace = 1) {
    dt = Math.min(dt, 0.05);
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
