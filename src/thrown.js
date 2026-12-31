// What somebody throws leaves the drone at once, even when the place it flies to is not ready yet: nobody waits at the trigger. It flies by itself here until the physics takes it over, somewhere on its way.
// Is something still missing when it is almost there, a plain ball hangs in the air for that long, as if time stood still. What blows up never waits: it goes off there, and what it broke follows. Only numbers: meters and seconds, y is up.
import { at, toward, way } from './fall.js';

export const NEAR = 0.32, GAP = 1.6; // so many seconds before it arrives it begins to slow down, and so many meters from where it hits it stands still
const between = (x, a, b) => Math.max(a, Math.min(b, x));

export class Thrown {
  t = 0; // for how long it has been flying
  ready = false; // it may go all the way
  sent = 0; // when the physics got it, by the clock of the page
  off = null; // it went off before the physics had it: { p, v, at }: where, how fast it was, and when, by the clock of the page

  /** p, v: where it leaves, and how fast. hit: in how many seconds it is there, Infinity if it is only thrown away. more: whatever belongs to it. */
  constructor({ p, v, hit = Infinity, r = 0.5, ...more }) { Object.assign(this, { p: [...p], v: [...v], hit, r }, more); }

  /** Where it is, now or after t seconds in the air. */
  at(t = this.t) { return at(this.p, this.v, t); }
  /** Which way it goes then, and how fast. */
  way(t = this.t) { return way(this.v, t); }
  /** So many seconds until it is there. */
  get left() { return this.hit - this.t; }
  /** So many seconds before that it stands still, if it has to: it is fast by then. */
  get stop() { return Math.max(0.05, (this.r + GAP) / Math.max(1, Math.hypot(...this.way(this.hit < Infinity ? this.hit : 0)))); }
  /** Does it hang in the air, because something is not ready? */
  get waits() { return !this.ready && !this.boom && this.left < this.stop + 0.03; }
  /** Is it there, and blows up, no matter who is ready? */
  get due() { return Boolean(this.boom) && !this.ready && !this.off && this.left <= 0; }

  step(dt) {
    this.t += dt * (this.ready || this.boom || this.hit === Infinity ? 1 : between((this.left - this.stop) / NEAR, 0, 1));
    if (this.boom && !this.ready && this.t > this.hit) this.t = this.hit;
  }

  /** From here on it goes for that spot, and is there when it would have been anyway, but not in no time. */
  aim(to) {
    const t = Math.max(0.03, this.left), q = this.at();
    this.v = toward(q, to, t);
    this.p = q;
    this.t = 0;
    this.hit = t;
  }
}
