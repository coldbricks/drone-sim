// What happens when something breaks that belongs to the town: a hydrant without its head shoots water as high as a house, a lamp goes out with a few sparks, and a transformer with a bang.
// In reality a valve under the ground keeps the water in when somebody knocks a hydrant over. Nobody has ever wanted to see that.
import { PROPS } from './props.js';
import { LONG, hard } from './spray.js';

const HIGH = 14.2, MAIN = 0.55; // how fast it shoots up, in m/s, and how many of the craters in roads hit a pipe
const any = (a, b) => a + (b - a) * Math.random();

/** Which piece of it has to go for the rest to break, and how far, in meters: a lamp that only shakes stays on. */
const FAR = 0.22;

export class Gush {
  jets = []; // { p, from, at, mark, high, wide, hole, big }: hydrants, and pipes under a road
  shots = []; // splashes, over after a moment: see show() in spray.js

  /** to: { embers, floor(x, z, y), puff(x, y, z, r, more), mark(m), flash(f), told } of what is smashed. */
  constructor(to) { this.to = to; }

  clear() { this.jets = []; this.shots = []; }

  /** Something hits the water. up: how fast it shoots up, wide: and to the sides, hole: how large the spot is, in meters. from: on the clock of the air. */
  splash([x, y, z], up, wide, hole, big, from) { this.shots.push({ p: [x, y + 0.05, z], v: [0, up, 0], wide, hole, big, from, until: from + 0.1 + 0.09 * hole, floor: y }); if (this.shots.length > 24) this.shots.shift(); }

  /** A crater in a road: now and then the water main lies right there. The same spot always gives the same answer. low: how deep the hole is by now, y: how high the road is. True if it broke. */
  main([x, y, z], low, air, clock) {
    const luck = Math.sin(Math.round(x / 9) * 12.9898 + Math.round(z / 9) * 78.233) * 43758.5453;
    if (luck - Math.floor(luck) > MAIN || this.jets.some((j) => Math.hypot(j.p[0] - x, j.p[2] - z) < 45)) return false;
    this.jets.push({ p: [x, low + 0.15, z], from: air, at: clock, mark: null, high: 16.5, wide: 2.4, hole: 0.3, big: 1.8, road: y });
    return true;
  }

  /** Everything that sprays right now, for the drawing. */
  spray(air) { this.shots = this.shots.filter((s) => air < s.until + 6); return [...this.shots, ...this.jets.filter((j) => j.shows)]; }

  /** Is this one still what it was? item: see ride() in wreck.js, now and base: where every piece is and stood, eight numbers each. */
  static whole(item, now, base) {
    for (let i = item.first; i < item.first + item.parts; i++) { const o = 8 * i; if (!(now[o + 1] > -4000) || now[o + 3] > 0.75 || Math.abs(now[o] - base[o]) + Math.abs(now[o + 1] - base[o + 1]) + Math.abs(now[o + 2] - base[o + 2]) > FAR) return false; }
    return true;
  }

  /** One of them just broke. at: where it stood, turn: which way it looked, air: what the clock of the air says, clock: that of the physics. */
  broke({ name, at: [x, y, z], turn }, air, clock) {
    const what = PROPS[name], { to } = this, c = Math.cos(turn), s = Math.sin(turn), spot = ([u, v, w]) => [x + u * c + w * s, y + v, z - u * s + w * c];
    if (what.water) this.jets.push({ p: [x, y + 0.2, z], from: air, at: clock, mark: null, high: HIGH, wide: 1.55, hole: 0.11, big: 1 });
    if (!what.sparks) return;
    const big = Boolean(what.wires) || name === 'powerbox', p = spot(name === 'pole' ? [0.43, 9.2, 0] : what.wires ? [0, 10.9, 0.2] : name === 'powerbox' ? [0, 0.9, 0.2] : what.lamp ?? [0, 0.75 * what.tall, 0]), floor = to.floor(p[0], p[2], p[1]);
    to.embers(big ? 210 : 34, p, big ? 0.35 : 0.1, [0, big ? 2.5 : 0.6, 0], big ? 9 : 3.6, 0.6, big ? 0.03 : 0.014, big ? 1.9 : 0.7, floor, clock, 1.6);
    to.flash({ p, r: big ? 9 : 2.6, light: big ? 26 : 5, from: clock, long: big ? 0.16 : 0.07, cold: true });
    if (big) { for (let k = 0; k < 9; k++) to.puff(p[0] + any(-0.3, 0.3), p[1] + any(0, 0.6), p[2] + any(-0.3, 0.3), any(0.4, 0.9), { dust: 0.3, tone: 0.5, swell: 2.4, v: [any(-1.2, 1.2), any(0.8, 3), any(-1.2, 1.2)] }); to.bang(p, 3.2); }
  }

  /** How loud the water is right now: { at: [x, y, z], hard } of every hydrant. */
  get roar() { return this.jets.filter((j) => j.shows).map((j) => ({ at: j.p, hard: j.hard })); }

  /** Once per picture. dt: seconds of the air. film: in a replay only the clock of the physics counts. */
  tick(dt, air, clock, film = false) {
    const { to } = this;
    for (const j of this.jets) {
      const t = film ? clock - j.at : air - j.from, [x, y, z] = j.p, k = hard(t);
      j.shows = clock >= j.at - 0.01 && t >= 0 && t < LONG + 14;
      j.hard = k;
      if (!j.shows || k < 0.12) continue;
      const up = j.high * k, high = up * up / 19.62, floor = to.floor(x, z, y), many = Math.min(1, 3 / this.jets.length);
      Object.assign(j, { v: [0, j.high, 0], valve: true, floor: j.road ?? floor, since: air - t }); // what the drawing needs
      for (let n = Math.floor(dt * 9 * many + Math.random()); n > 0; n--) { const h = 0.35 + 0.65 * Math.random(), v = up * Math.sqrt(Math.max(0, 1 - h)); to.puff(x + any(-0.3, 0.3) * (1 + 3 * h), y + 0.2 + 0.96 * h * high, z + any(-0.3, 0.3) * (1 + 3 * h), 0.3 + 0.7 * h, { dust: 0.2 * k * (1 - 0.45 * h), tone: 2, swell: 1.8, v: [any(-0.9, 0.9), 0.4 * v - 1.2 * h, any(-0.9, 0.9)] }); } // and a little mist hangs around it
      if (!j.mark || !to.marked(j.mark)) j.mark = to.mark({ p: [x, j.road ?? floor, z], r: 1.2, k: 0, full: 0.9, from: clock, long: 1.6, wet: true });
      j.mark.r = Math.min(j.road === undefined ? 9.5 : 15, 1.2 + 1.15 * j.big * Math.sqrt(t) * k ** 0.3 + 0.04 * t);
    }
  }
}
