// A missile. It drops off the drone, its engine lights, and it turns toward what it is meant for as hard as its fins allow. Its whole way is worked out ahead, so everybody can ask where it will be, just like with everything else that was thrown (thrown.js);
// when what it goes for moves on, it gets a new way from where it is. Only numbers: meters and seconds, y is up.
import { Thrown } from './thrown.js';

const STEP = 1 / 120, G = 9.81;
export const DROP = 0.16, BURN = 2.6, LAST = 22; // it falls for so long before its engine lights, that burns for so long, and after that much time it goes off wherever it is
const PUSH = 240, TURN = 420, SLOWS = 1.6e-4; // meters per second every second: what the engine does, and how hard it can turn; and how much the air slows it down

/** The way of a rocket, from p with v, to a spot. age: how long it has been flying. Gives { path: six numbers for every step, long: in how many seconds it is there, there: did it get there? }. */
export function fly(p, v, to, age = 0) {
  const path = [...p, ...v], n = Math.ceil(Math.max(0.1, LAST - age) / STEP);
  let [x, y, z] = p, [a, b, c] = v;
  for (let i = 1; i <= n; i++) {
    const dx = to[0] - x, dy = to[1] - y, dz = to[2] - z, far = Math.hypot(dx, dy, dz), t = age + i * STEP;
    let s = Math.hypot(a, b, c) || 1;
    if (far <= s * STEP) { path.push(...to, a, b, c); return { path, long: (i - 1 + far / (s * STEP)) * STEP, there: true }; }
    if (t < DROP) b -= G * STEP; else {
      const u = [a / s, b / s, c / s], w = [dx / far, dy / far, dz / far], cos = Math.max(-1, Math.min(1, u[0] * w[0] + u[1] * w[1] + u[2] * w[2])), off = Math.acos(cos), may = Math.min(off, TURN * STEP / Math.max(50, s));
      if (off > 1e-5) { // it turns in the plane both ways lie in
        let e = w.map((k, j) => k - cos * u[j]), l = Math.hypot(...e);
        if (l < 1e-6) { e = Math.abs(u[1]) < 0.9 ? [u[2], 0, -u[0]] : [1, 0, 0]; l = Math.hypot(...e); } // straight behind it
        for (let k = 0; k < 3; k++) u[k] = u[k] * Math.cos(may) + e[k] / l * Math.sin(may);
      }
      s += ((t < BURN ? PUSH : 0) - SLOWS * s * s) * STEP;
      a = u[0] * s; b = u[1] * s; c = u[2] * s;
      if (cos < 0 && far < 7) { path.push(x, y, z, a, b, c); return { path, long: i * STEP, there: true }; } // closer than that it does not get
    }
    x += a * STEP; y += b * STEP; z += c * STEP;
    path.push(x, y, z, a, b, c);
  }
  return { path, long: n * STEP, there: false };
}

export class Rocket extends Thrown {
  rocket = true;
  #from = 0; // when it got the way it is on
  #path = null;

  constructor(o) { super(o); if (o.to) this.aim(o.to); }

  /** Does its engine burn? */
  get burns() { return this.t > DROP && this.t < BURN; }

  aim(to) {
    if (this.#path && this.left <= 0) return; // it is there
    const p = this.at(), v = this.way(), { path, long } = fly(p, v, to, this.t);
    this.#path = path;
    this.#from = this.t;
    this.hit = this.t + long;
  }

  #spot(t, k) {
    const { length } = this.#path, u = Math.max(0, (t - this.#from) / STEP), i = Math.min(Math.floor(u), length / 6 - 1), j = Math.min(i + 1, length / 6 - 1), f = Math.min(1, u - i);
    return [0, 1, 2].map((q) => this.#path[6 * i + k + q] + (this.#path[6 * j + k + q] - this.#path[6 * i + k + q]) * f);
  }
  at(t = this.t) { return this.#path ? this.#spot(t, 0) : [...this.p]; }
  way(t = this.t) { return this.#path ? this.#spot(t, 3) : [...this.v]; }

  step(dt) { this.t = Math.min(this.t + dt, this.hit); }
}
