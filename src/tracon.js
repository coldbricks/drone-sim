// Made-up traffic at a real airport, worked by a controller who follows the book: planes come from four corners, get headings and heights, are turned in so that the right number of miles is between them, land, and in the gaps others take off. Before it turns
// one in, the controller flies it ahead in thought (wings.js) and looks where it would end up behind the others. Everything is said on the radio first (clearances.js), and a plane only does what it has heard. Knows nothing of the screen.
import { away, bearing } from './sky.js';
import { ATC, GOSSIP, PILOT } from './clearances.js';
import { aloud } from './phrases.js';
import { letter, next, pupils } from './roster.js';
import { called } from './traffic.js';
import { CROSS, FT, GLIDE, KT, LEVELS, Line, NM, RAD, Wing, aloft, behind, crab, radius, reach, round, thin, turn, type } from './wings.js';

const BESIDE = 1900, WIDE = 5.5 * NM, FAR = 36 * NM, GONE = 45 * NM, LAG = 5, HEARS = 5; // HEARS: seconds until somebody has heard something and does it. how far to the side the small ones and the large ones go past the airport, where they come in and where nobody looks anymore, and how long it takes from thinking of something to a plane that does it
const near = (v, a, b) => (v < a ? a : v > b ? b : v), up = (v, step) => Math.ceil(v / step - 1e-6) * step;
const words = (say) => say.split(/\s+/).length;
/** So long it takes to say something, in seconds, when nobody really does. */
export const lasts = (say) => 0.35 + 0.33 * words(say);
/** o'clock */
const clock = (off) => ((Math.round(off / 30) % 12) + 12) % 12 || 12;

/** The radio: one speaks, and all others wait. What has to be said right now comes first. */
export class Talk {
  busy = false;
  #list = [];
  #parts = null;
  #end = 0;
  #rest = 0;

  /** speak(part): somebody really says it: gives how long that takes, or nothing. dice(): 0 to 1. taken(): is somebody else talking right now? */
  constructor(speak = null, dice = Math.random, taken = () => false) { Object.assign(this, { speak, dice, taken }); }

  get waiting() { return this.#list.length; }
  /** p: which plane it is about, build(): what is said, when it is its turn: [{ p: who speaks, or null for the controller, show, say, then }]. first: the lower, the sooner. */
  ask(p, build, first = 5) { this.#list.push({ p, build, first, t: this.#t }); }
  #t = 0;
  /** Gives whether there was something nobody has begun to say yet. */
  forget(p) { const n = this.#list.length; this.#list = this.#list.filter((x) => x.p !== p); return this.#list.length < n; }

  #begin(t) { const part = this.#parts[0]; this.#end = t + (this.speak?.(part) || lasts(part.say)); }

  step(t) {
    this.#t = t;
    if (this.#parts) {
      if (t < this.#end || this.taken()) return;
      const part = this.#parts.shift();
      part.then?.();
      if (this.#parts.length) { this.#begin(t); return; }
      this.#parts = null;
      this.#rest = t + 0.5 + 1.6 * this.dice();
    }
    this.busy = false;
    while (!this.#parts && t >= this.#rest && this.#list.length && !this.taken()) {
      const due = (x) => x.first + (x.t - t) / 18, one = this.#list.reduce((a, b) => (due(b) < due(a) ? b : a)); // the longer somebody waits, the more it matters
      this.#list.splice(this.#list.indexOf(one), 1);
      const parts = one.build();
      if (parts?.length) { this.#parts = parts; this.busy = true; this.#begin(t); }
    }
  }
}

export class Tracon {
  t = 0;
  planes = [];
  landed = 0; left = 0; around = 0;
  #second = 0;
  #n = 0;
  #queue = []; // who waits in front of the runway
  #rolled = null; // the last one that took off: { t, wake, p }
  #come = 0; #leave = 20; #over = 60; #lesson = 30;

  /** field: an airport of sky.js, end: the runway one lands on, as ends() of approach.js gives it, leave: the one they take off from. wind: { from (true), speed (m/s), gust }, east: how far compasses point to the east, names: { name, tower, center, freq }, size: 1 to 3, rate: how many come in an hour,
   *  visual: is the weather good enough to see the airport from the air? speak(part, plane): somebody says it. */
  constructor({ field, end, leave = end, wind = null, east = 0, altimeter = '2992', names, size = 2, rate = [0, 5, 9, 24][size], visual = true, night = false, hour = 12, speak = null, taken = () => false, dice = Math.random, pattern = 0, right = false, ils = false }) {
    Object.assign(this, { field, end, leave, wind, east, size, rate, visual, night, dice, pattern, speak, taken, right });
    this.home = { lat: end.from[1], lon: end.from[0] };
    this.final = Object.assign(new Line(0, 0, end.course), { ground: field.high });
    const begin = leave.pavement ?? leave.from, [e, n] = this.to({ lat: begin[1], lon: begin[0] });
    this.runway = Object.assign(new Line(e, n, leave.course), { ground: field.high });
    this.one = leave === end || leave.name === end.name;
    this.tight = this.one || (!visual && Math.abs(this.final.at(e, n).side) < 762); // two runways less than 2,500 feet apart are one when nobody sees anything
    const [fe, fn] = this.to({ lat: field.at[1], lon: field.at[0] });
    this.hand = this.final.at(fe, fn).side < 0 ? -1 : 1; // on which side of the runway everything else is
    const high = field.high / FT, w = this.wind, knots = w ? Math.round(w.speed / KT) : 0;
    this.low = up(high + 2000, 500); this.mid = up(high + 5500, 1000); this.first = this.mid - 1000;
    this.gate = Math.max(5, (this.low * FT - field.high - CROSS) / GLIDE / NM + 0.6) * NM; // whoever follows the needles is on the final before that, and under the path: 5-9-1
    // feet: where one is turned in, where one goes past the airport, and how high the others may climb below that
    this.said = { ils, name: names.name, tower: names.tower, center: names.center, freq: names.freq, runway: end.name, leave: leave.name, altimeter, letter: letter('ABCDEFGH'[Math.floor(hour) % 8]) };
    this.report = knots < 3 || !w ? { calm: true } : { from: String(Math.round(round(w.from - east) / 10) * 10 || 360).padStart(3, '0'), at: knots, gust: w.gust > w.speed + 3 ? Math.round(w.gust / KT) : 0 };
    const twist = 10 * Math.floor(dice() * 4) - 15;
    this.posts = [45, 135, 225, 315].map((a) => a + twist);
    this.ways = [0, 90, 180, 270].map((a) => a + twist);
    this.air = (h) => aloft(this.wind, h, field.high);
    this.talk = new Talk((part) => this.speak?.(part, this) ?? null, dice, () => this.taken());
    this.#come = 5;
  }

  /** How high the runway really is. */
  level(h) { this.final.ground = this.runway.ground = this.field.ground = h; for (const p of this.planes) if (p.down) p.h = h; }
  /** Meters to the east and north of the threshold, and back. */
  to({ lat, lon }) { return away(this.home, { lat, lon }); }
  back(e, n) { const lat = this.home.lat + n / 110950; return { lat, lon: this.home.lon + e / (111320 * Math.cos((this.home.lat + lat) / 2 * RAD)) }; }

  // ------------------------------------------------- how a controller speaks

  /** A heading that takes a plane into a direction: as it is said, in steps of five degrees, and what the plane flies then. */
  #heading(p, course, h = p.h) { const said = Math.round(round(crab(course, p.ias * thin(h), this.air(h)) - this.east) / 5) * 5 % 360 || 360; return { heading: String(said).padStart(3, '0'), to: round(said + this.east) }; }
  #by(p, to) { return turn(p.heading, to) < 0 ? 'L' : 'R'; }

  /** One exchange: a plane and the controller. kind: what of clearances.js, x: what it is about, or a function that gives it when it is said. first: how urgent. hello: what the plane says before that. then(): what the plane does when it has heard it. */
  #tell(p, kind, x, then, { first = 5, hello = null, back = kind, plan = null, still = null } = {}) {
    p.waits = kind;
    p.plan = plan; // { high, to }: what it will do once it has heard this. now: it keeps two apart, so it is said next
    this.talk.ask(p, () => {
      if (!this.planes.includes(p)) return null;
      const v = still && !still() ? null : typeof x === 'function' ? x() : x ?? {}; // the radio was busy for a while: is it still a good idea?
      if (!v) { p.waits = p.plan = null; return null; }
      const c = p.known ? 'short' : 'say', s = p.known ? 'brief' : 'show', pick = (l) => l[Math.floor(this.dice() * l.length)], parts = [], line = (who, f, pilot, done) => {
        const luck = this.dice(); // what is written is what is said, and a pilot says it the way that is easiest for that voice
        let at = null;
        const one = (l) => l[pilot ? at ??= this.prefers?.(p.one, l, luck) ?? Math.floor(luck * l.length) : Math.floor(luck * l.length)], words = (t) => (pilot && this.words?.(p.one, t)) || t, say = words(f(p.one[c], this.said, v, one));
        parts.push({ p: pilot ? p : null, about: p, kind: who, show: words(f(p.one[s], this.said, v, one)), say, then: done });
      };
      if (hello) line(hello, PILOT[hello], true);
      line(kind, ATC[kind], false, () => { p.known = true; setTimeoutless(p, () => { p.waits = p.plan = null; then?.(v); }); });
      if (PILOT[back]) line(back, PILOT[back], true);
      return parts;
    }, first);
  }

  // ------------------------------------------------- those who come

  /** Everything about a plane on its way in that a pilot does alone: how fast. */
  #pace(p, s) {
    const { can } = p, o = s.out / NM, far = Math.hypot(p.e, p.n) / NM, ref = can.ref + 4 * KT;
    let v;
    if (p.vfr) v = p.job === 'final' ? (o > 1.3 ? 1.2 * can.ref : ref) : p.job === 'base' ? 1.22 * can.ref : p.job === 'down' || far < 3 ? Math.min(can.usual, 1.42 * can.ref) : can.usual;
    else if (p.job === 'final') v = o > 8 ? 180 * KT : o > 6 ? 175 * KT : o > 3.6 ? Math.max(ref, 160 * KT) : ref;
    else v = p.job === 'base' ? (far > 20 ? 230 : 190) * KT : p.job === 'down' ? 210 * KT : far > 26 ? 250 * KT : 220 * KT;
    if (p.limit && !(p.job === 'final' && o < 5)) v = Math.min(v, p.limit);
    p.fast = Math.max(Math.min(v, can.usual), p.job === 'final' ? 0 : ref);
    if (p.sees && !p.vfr && !p.sliding && (p.job === 'final' || p.job === 'base')) p.high = Math.min(p.high, this.final.ground + Math.max(180, CROSS + (Math.max(0, s.out) + 0.6 * Math.abs(s.side)) * GLIDE)); // cleared for a visual approach, it comes down by itself
  }

  /** So far from the middle it has to begin its last turn. */
  #late(p, s) { const off = Math.min(90, Math.abs(turn(p.way, this.final.course))), r = radius(p.ias * thin(p.h)); return reach(p.gs, 30) + r * Math.max(0, Math.cos(30 * RAD) - Math.cos(off * RAD)) + 350 + (p.gs * Math.sin(off * RAD)) * LAG; }

  /** What a controller has to say next to somebody who comes in, from where it is alone: { kind, x, then }, or null. now: is it to be turned in? */
  #due(p, s, now = false) {
    const { final } = this, side = Math.abs(s.side), sign = Math.sign(p.hand), o = s.out / NM;
    if (p.vfr) return this.#sight(p, s, now);
    if (p.job === 'in') {
      if (!p.met) return { kind: 'hello' };
      if (p.goes === 'down' && side < WIDE + radius(p.ias * thin(p.h)) * (1 - Math.cos(turn(p.way, final.course + 180) * RAD)) + p.gs * LAG * Math.abs(Math.sin(turn(p.way, final.course) * RAD))) return { kind: 'down' };
      if (p.goes === 'base' && p.high / FT > this.low + 50 && Math.hypot(p.e, p.n) < 25 * NM) return { kind: 'lower' };
      if (p.goes === 'base' && s.out < 17 * NM && side < this.#late(p, s)) return { kind: p.sees ? 'sure' : 'clear' };
      if (p.goes === 'base' && p.visual && !p.sees && !p.asked && Math.hypot(p.e, p.n) < 14.5 * NM && p.high / FT < this.low + 50) return { kind: 'look' };
    } else if (p.job === 'down') {
      if (now) return { kind: 'base' };
      if (p.high / FT > this.low + 50 && o > (p.can.small ? -6 : -3)) return { kind: 'lower' };
      if (p.visual && !p.sees && o > 0.5 && o < 4 && !p.asked) return { kind: 'look' };
      if (Math.abs(side - WIDE) > 1.1 * NM && Math.abs(turn(p.way, final.course + 180)) < 12 && p.t0 + 40 < this.t) return { kind: 'fix' };
    } else if (p.job === 'cross') { // it went around, and comes back
      if (!p.met) return s.out < -this.end.long - 1.2 * NM ? { kind: 'back' } : null;
      if (side > WIDE - radius(p.ias * thin(p.h)) - p.gs * LAG) return { kind: 'down' };
    } else if (p.job === 'base') { if (side < this.#late(p, s)) return { kind: p.sees ? 'own' : 'clear' }; } else if (p.job === 'final' && p.along && !p.with && o < 7.5) return { kind: 'tower' };
    return null;
  }

  /** The same for somebody who looks out of the window: along the runway, a mile beside it, and around. */
  #sight(p, s, now) {
    const side = s.side * p.hand, r = radius(p.gs, 22);
    if (p.job === 'in') { if (!p.met) return Math.hypot(p.e, p.n) < 11 * NM ? { kind: 'enter' } : null; if (side < BESIDE + r && s.out < 1.2 * NM && Math.abs(side - BESIDE) < 1.4 * r + 200) return { kind: 'beside' }; return null; }
    if (p.job === 'vup') { if (p.h > this.field.high + 210 && s.out < -this.end.long - 200) return { kind: 'cross' }; return null; }
    if (p.job === 'cross') { if (side > BESIDE - r) return { kind: 'beside' }; return null; }
    if (p.job === 'down') { if (now) return { kind: 'base' }; if (s.out > -this.end.long * 0.4 && !p.cleared) return { kind: 'ask' }; }
    return null;
  }

  /** Does it: what a plane flies after it has heard it. x: what was said, or nothing when somebody only thinks it. */
  #do(p, kind, x = null) {
    const { final } = this, s = final.at(p.e, p.n), sign = p.hand, { high } = this.field;
    if (p.vfr) {
      if (kind === 'enter') { p.met = true; p.high = high + 460; const [e, n] = final.spot(-this.end.long * 0.6, sign * BESIDE); p.vector(bearing(e - p.e, n - p.n)); } else if (kind === 'beside') { p.job = 'down'; p.t0 = this.t; p.high = high + (p.can.ref > 40 ? 400 : 305); const [e, n] = final.spot(0, sign * BESIDE); p.to = null; p.along = new Line(e, n, round(final.course + 180)); }
      else if (kind === 'cross') { p.job = 'cross'; p.high = high + 305; p.vector(final.course + 90 * sign, sign > 0 ? 'R' : 'L'); } else if (kind === 'base') { p.job = 'base'; p.high = high + 150; p.along = null; p.vector(crab(final.course - 90 * sign, 1.22 * p.can.ref, this.air(p.h)), sign > 0 ? 'R' : 'L'); p.join = p.glide = final; }
      return;
    }
    if (kind === 'hello') { p.met = true; const h = x ?? this.#heading(p, this.#aim(p, s)); p.vector(h.to); p.high = (x?.high ?? (p.goes === 'down' ? this.mid : this.mid - 1000)) * FT; } else if (kind === 'lower') p.high = this.low * FT;
    else if (kind === 'down') { p.job = 'down'; p.t0 = this.t; const h = x ?? this.#heading(p, final.course + 180); p.vector(h.to, h.by); } else if (kind === 'fix') { const h = x ?? this.#fix(p, s); p.vector(h.to); p.t0 = this.t; } else if (kind === 'back') { p.met = true; const h = x ?? this.#heading(p, final.course + 90 * sign); p.vector(h.to, h.by); }
    else if (kind === 'base') { p.job = 'base'; p.high = Math.min(p.high, this.low * FT); const h = x ?? this.#heading(p, final.course - 90 * sign); p.vector(h.to, sign > 0 ? 'R' : 'L'); if (p.sees) p.own = true; } else if (kind === 'clear' || kind === 'own' || kind === 'sure') {
      const h = x ?? this.#heading(p, this.#cut(p, s));
      if (Math.abs(turn(p.way, final.course)) > 32 || Math.sign(s.side) !== sign || Math.abs(turn(p.way, final.course)) < 12) p.vector(h.to, h.by);
      Object.assign(p, { job: 'final', join: final, glide: final, high: Math.min(p.high, this.low * FT), limit: kind === 'clear' && this.#keeps(p) ? p.limit : null }); // with the clearance a speed from before is over, unless it is said again: 5-7-1
    } else if (kind === 'tower') p.with = 'tower';
  }
  /** The speed it has to keep until five miles before the runway, or null. Whoever flies there so fast anyway needs none. */
  #keeps(p) { return p.limit && p.limit < 178 * KT ? Math.round(p.limit / KT / 10) * 10 : null; }
  /** Where it is in a moment, if nobody says anything. */
  #later(p, sec) { const g = p.ghost(); for (let i = 0; i < sec; i++) g.step(1, this.air); return g; }
  /** A turn onto the final, for the place where the plane is once it has heard all of it. */
  #onto(p) { const g = this.#later(p, 7), h = this.#heading(g, this.#cut(g, this.final.at(g.e, g.n))); return { ...h, by: this.#by(g, h.to), miles: Math.max(3, Math.round(this.#far(p) / NM)), high: this.low, speed: this.#keeps(p) }; }
  /** How far it is to the airport. */
  #far(p) { const [e, n] = this.to({ lat: this.field.at[1], lon: this.field.at[0] }); return Math.hypot(e - p.e, n - p.n); }
  /** The course that meets the final at 30 degrees, from the side it is on. */
  #cut(p, s) { return this.final.course - 30 * (Math.abs(s.side) > 150 ? Math.sign(s.side) : p.hand); }
  /** Which height somebody gets who says hello: those who go past the airport stay a thousand feet over those who come straight in, and each of them on one side has a height of its own. */
  #height(p, to) { const base = p.goes === 'down' ? this.mid : this.mid - 1000; for (let high = base; high < base + 5000; high += 1000) if (!this.#shared(p, high) && this.#clear(p, { high, to, sec: 150 })) return high; return [0, 1, 2, 3, 4, 5].map((k) => base + 1000 * k).map((high) => [high, this.#closest(p, { high, to, sec: 150 })]).sort((a, b) => b[1] - a[1])[0][0]; }
  #shared(p, high) { return p.goes === 'down' && this.planes.some((q) => q !== p && q.met && !q.vfr && !q.down && q.goes === 'down' && q.hand === p.hand && (q.job === 'base' ? Math.abs(q.h / FT - high) < 950 : (q.job === 'in' || q.job === 'down' || q.job === 'cross') && Math.abs(q.high / FT - high) < 900)); }
  #aim(p, s) { const to = this.final.spot(p.goes === 'down' ? near(s.out + 14 * NM, -9 * NM, 2 * NM) : 11 * NM, p.goes === 'down' ? p.hand * WIDE : 0); return bearing(to[0] - p.e, to[1] - p.n); }
  #fix(p, s) { const off = (Math.abs(s.side) - WIDE) / (4 * NM); return this.#heading(p, this.final.course + 180 + p.hand * near(Math.asin(near(off, -0.4, 0.4)) / RAD, -20, 20)); }

  /** Flies one ahead in thought until it touches the ground: { T: when it is over the threshold, path: [[t, e, n, h, out], ...] every five seconds }. turned: it is turned in right now. */
  foresee(p, turned = false) {
    const g = p.ghost(), path = [];
    let T = null, wait = null, late = 0, on = Boolean(g.along);
    if (turned) wait = { kind: 'base' };
    for (let i = 0; i < 1500; i++) {
      const s = this.final.at(g.e, g.n);
      if (!(i % 5)) path.push([this.t + i, g.e, g.n, g.h, s.out]);
      if (g.vfr && g.job === 'base' && g.along) g.job = 'final';
      if (!on && g.along && g.job === 'final') { on = true; if (!g.vfr && !g.sees && (s.out < this.gate || g.h > this.final.ground + CROSS + s.out * GLIDE + 40)) break; } // too close in for that, or too high
      if (s.out <= 0 && g.job === 'final' && Math.abs(s.side) < 300) { if (g.h - this.final.ground < 60 && Math.abs(s.side) < 14) T = this.t + i; break; } // too high is no landing, and neither is one on the grass
      if (!wait) { wait = this.#due(g, s); late = i + (wait?.kind === 'own' ? 0 : LAG); if (wait?.kind === 'look') { g.asked = true; wait = null; } else if (wait?.kind === 'ask') wait = null; }
      if (wait && i >= late) { this.#do(g, wait.kind); wait = null; }
      this.#pace(g, s);
      g.step(1, this.air);
      if (g.job === 'down' && i > 600) break; // it is not turned in, so nobody knows
    }
    return { T, path };
  }

  /** Where it is on a way that was thought ahead. */
  static #along(path, t) { const i = near((t - path[0][0]) / 5, 0, path.length - 1), a = path[Math.floor(i)], b = path[Math.min(path.length - 1, Math.floor(i) + 1)], u = i % 1; return a.map((v, k) => v + (b[k] - v) * u); }

  /** Everybody who is on the way to the runway for good, with the time they will be there. */
  get #sure() { return this.planes.filter((p) => p.eta && p.eta > this.t && (p.job === 'final' || p.job === 'base' || p.goes === 'base')); }

  /** Who lands right before it. */
  #lead(p) { return this.#sure.filter((q) => q !== p && q.eta < p.eta).sort((a, b) => b.eta - a.eta)[0]; }

  /** Is there room for one that is over the threshold at such a time? Gives how many miles are missing, or 0. ahead: only those before it count. */
  #room(p, { T, path }, extra = 0, ahead = false) {
    let short = 0;
    for (const q of this.#sure) {
      if (q === p || !q.future || (ahead && q.eta > T)) continue;
      const first = q.eta <= T, [a, b, way, at] = first ? [q, p, path, q.eta] : [p, q, q.future, T], out = Tracon.#along(way, at)[4] / NM;
      const need = behind(a.type, b.type) + (this.#queue.length && this.one ? 2.1 : 0.5) + extra;
      if (p.vfr || q.vfr) { if (Math.abs(q.eta - T) < (a.vfr ? (b.vfr ? (a.pupil > 1 ? 48 : 66) : 82) : 84) + 15 * extra) short = Math.max(short, 1); continue; } // they see each other, so only the runway has to be free
      short = Math.max(short, need - out);
      for (const [t, e, n, h] of path) { // and three miles or a thousand feet on the way there
        if (t > Math.min(q.eta, T)) break;
        const w = Tracon.#along(q.future, t);
        if (Math.abs(w[3] - h) < 1010 * FT && Math.hypot(w[1] - e, w[2] - n) < 3.1 * NM) { short = Math.max(short, 0.5); break; }
      }
    }
    return short;
  }

  #arrive() {
    const one = this.#who();
    if (!one) return;
    const can = type(one.type), far = FAR, h = (this.mid + 5000) * FT;
    if (can.small) { // it comes low, and from its own side
      const a = 360 * this.dice(), rel = turn(this.final.course, a), hand = Math.sin(rel * RAD) > 0 ? 1 : -1, high = this.field.high + 760, e = 17 * NM * Math.sin(a * RAD), n = 17 * NM * Math.cos(a * RAD);
      if (Math.abs(rel) > 128 || this.planes.some((q) => q.vfr && !q.down && Math.hypot(q.e - e, q.n - n) < 2 * NM)) return null;
      const p = this.#add(one, { e, n, h: high, high, ias: can.usual, heading: round(a + 180), job: 'in', goes: 'down', hand, vfr: true });
      const [x, y] = this.final.spot(-this.end.long * 0.6, hand * BESIDE);
      p.vector(p.heading = p.way = bearing(x - e, y - n));
      return p;
    }
    for (const a of this.posts.toSorted(() => this.dice() - 0.5)) {
      const rel = turn(this.final.course, a), e = far * Math.sin(a * RAD), n = far * Math.cos(a * RAD), goes = Math.abs(rel) < 108 ? 'down' : 'base', hand = Math.sin(rel * RAD) > 0 ? 1 : -1;
      if (this.planes.some((q) => !q.down && Math.hypot(q.e - e, q.n - n) < 7 * NM && Math.abs(q.h - h) < 4000 * FT)) continue;
      const line = this.planes.filter((q) => !q.vfr && (q.job === 'down' || (q.job === 'in' && q.goes === 'down'))), far0 = Math.max(0, ...line.filter((q) => q.job === 'down' && !q.eta).map((q) => this.final.at(q.e, q.n).out / NM)); // how far out the last one has to go to find a gap
      if (goes === 'down' ? line.length > (far0 > 17 ? 1 : far0 > 13 ? 2 : 3) : far0 > 13) continue;
      const p = this.#add(one, { e, n, h, high: h, ias: Math.min(can.usual, 250 * KT), heading: round(a + 180), job: 'in', goes, hand, visual: this.visual && this.dice() < 0.62 });
      p.heading = p.way = round(this.#aim(p, this.final.at(e, n)));
      p.to = p.heading;
      if (goes === 'base') { // it comes straight in, so there has to be room for it already
        Object.assign(p, this.#eta(p));
        const wait = this.planes.filter((q) => q !== p && !q.vfr && q.goes === 'down' && !q.eta).length; // somebody else needs a gap, too
        if (!p.eta || this.#room(p, { T: p.eta, path: p.future }, wait > 1 ? 4.5 : wait ? 2.5 : 1) > 0) { this.planes.pop(); continue; }
      }
      return p;
    }
    return null;
  }
  #eta(p) { const { T, path } = this.foresee(p); return { eta: T, future: path, seen: this.t }; }

  #who() { const list = this.#busy; for (let i = 0; i < 9; i++) { const one = next({ field: this.field, size: this.size, night: this.night, here: this.home, small: [1, 1, 0.2, 0.04][this.size] }, list, this.dice); if (one && ((this.look && this.size < 3) || !type(one.type).small)) return one; } return null; }
  get look() { return this.visual && !this.night; } // can one fly by looking out of the window?
  get #busy() { return new Set([...this.planes.map((p) => p.one.call), ...this.#heard]); } // nobody comes back a moment later
  #heard = [];
  #add(one, o) { const p = new Wing({ ...o, type: one.type }); Object.assign(p, { one, id: (0xf00000 + (this.#n++ % 0x7fff)).toString(16), squawk: String(1000 + Math.floor(this.dice() * 6000)).replace(/[89]/g, '3'), born: this.t, luck: this.dice() }); this.planes.push(p); return p; }

  /** Works a small one: where to enter, behind whom, and when to turn. */
  #small(p, s) {
    if (p.job === 'base' && p.along) p.job = 'final';
    const d = this.#sight(p, s), doit = () => this.#do(p, d.kind);
    if (d && d.kind !== 'ask') { if (d.kind === 'enter') this.#tell(p, 'enter', { by: p.hand > 0 ? 'R' : 'L', miles: Math.round(Math.hypot(p.e, p.n) / NM), from: WAYS[Math.round(bearing(p.e, p.n) / 45) % 8] }, doit, { hello: 'enterHello' }); else doit(); return; }
    if (p.job !== 'down') return;
    const o = s.out / NM;
    if (d && !p.asked) { // it is beside the runway: who is before it?
      p.asked = true;
      const lead = this.#sure.filter((q) => q !== p && q.eta < this.t + 200).sort((a, b) => b.eta - a.eta), first = lead[0], x = first ? { after: called(first), number: lead.length + 1, miles: Math.max(1, Math.round(final0(this, first).out / NM)), wake: 'ABCDEF'.includes(first.can.wake) } : {};
      this.#tell(p, p.pupil > 1 ? 'option' : 'number', { ...x, by: p.hand > 0 ? 'R' : 'L' }, () => { p.cleared = true; }, { hello: p.pupil ? 'pattern' : null, first: 3 });
      return;
    }
    if (!p.cleared || o < (p.can.ref > 38 ? 1.1 : 0.75)) return;
    const f = this.foresee(p, true);
    if (f.T && this.#room(p, f) <= 0 && !this.#taking(f.T)) {
      Object.assign(p, { eta: f.T, future: f.path, seen: this.t });
      if (p.long0) this.#tell(p, 'base', {}, () => this.#do(p, 'base'), { first: 1 }); else this.#do(p, 'base');
    } else if (o > 1.15 && !p.long0) { p.long0 = true; this.#tell(p, 'extend', {}, null, { first: 2 }); }
  }
  /** Will somebody who takes off still be on the runway at that time? */
  #taking(T) { return this.one && this.planes.some((q) => q.job === 'line' || (q.job === 'go' && T < this.t + 30)) && T < this.t + 75; }

  /** Down to the lowest height, if it is its turn and nobody will be there, or a step down, or not yet. */
  #lower(p) {
    if (this.t < (p.t7 ?? 0)) return;
    p.t7 = this.t + 5;
    const base = p.goes === 'down' ? this.mid : this.mid - 1000, turns = p.job !== 'down' || !this.planes.some((q) => q !== p && !q.vfr && q.job === 'down' && q.hand === p.hand && q.t0 < p.t0), say = (high, sec) => this.#tell(p, 'lower', () => ({ high, now: Math.round(p.h / FT / 100) * 100 }), () => { p.high = high * FT; }, { first: 4, plan: { high }, still: () => this.#clear(p, { high, sec }) }), long = p.job === 'down' ? 240 : 120;
    if (turns && this.#clear(p, { high: this.low, sec: long })) return say(this.low, long);
    for (let high = base; high * FT < p.high - 100; high += 1000) if (!this.#shared(p, high) && this.#clear(p, { high, sec: 150 })) return say(high, 150);
  }

  /** Two on their way in that will be too close if nobody does anything: one stays higher, or turns away for a moment. */
  #part(p) {
    if (this.t < (p.t6 ?? 0) || !p.met) return;
    p.t6 = this.t + 4;
    const s = this.final.at(p.e, p.n);
    if (p.aside) { // it was turned away: may it go on now?
      const since = this.t - p.aside, long = since > (p.job === 'down' ? 90 : 150);
      if (since < 20) return;
      const h = p.job === 'down' ? this.#fix(p, s) : this.#heading(p, this.#aim(p, s)), still = () => long || this.#clear(p, { to: h.to, sec: 90 });
      if (still()) { this.#tell(p, 'turn', () => ({ ...h, by: this.#by(p, h.to) }), (x) => { p.aside = null; p.vector(x.to, x.by); }, { first: 1, plan: h, still }); return; }
    }
    if (this.#clear(p, { sec: 75 })) return;
    const stay = Math.ceil(this.#levels(p) / FT / 1000 - 0.05) * 1000, more = [1000, 2000].map((x) => Math.max(stay, Math.round(p.high / FT)) + x).filter((high) => high < 15000 && !this.#shared(p, high)); // until it has heard it, it goes on down
    const turns = p.job === 'down' ? [round(this.final.course + 180 - 30 * p.hand)] : p.job === 'in' && Math.abs(s.side) > WIDE ? [35, -35, 60, -60].map((by) => round(p.way + by)) : []; // beside the runway only away from it
    const best = this.#best(p, [...(p.high / FT < stay - 100 ? [{ high: stay }] : []), ...turns.map((way) => this.#heading(p, way)), ...more.map((high) => ({ high }))]);
    if (best) this.#keep(p, best, best.high === stay ? 'stop' : 'higher', () => { if (best.high) p.t7 = this.t + 30; else p.aside = this.t; });
  }

  /** Works one that comes in. */
  #work(p, s) {
    if (p.waits && /slow|look|lower/.test(p.waits) && !p.vfr && /clear|sure|own/.test(this.#due(p, s)?.kind) && this.talk.forget(p)) p.waits = p.plan = null; // that can wait, and the turn onto the final cannot
    if (p.waits) return;
    if (p.vfr) return this.#small(p, s);
    if (p.job === 'in' || p.job === 'down' || p.job === 'cross') { this.#part(p); if (p.waits || p.aside) return; }
    const { final } = this;
    if (p.job === 'down' && s.out > (p.can.small ? 2.6 : p.sees ? 4.3 : 5.4) * NM && p.t1 !== Math.floor(this.t / 2)) {
      p.t1 = Math.floor(this.t / 2); // every two seconds: how would it be now?
      const f = this.foresee(p, true), first = this.planes.find((q) => q !== p && q.job === 'down' && q.t0 < p.t0 && q.waits !== 'base'), free = (path) => this.#clear(p, { path, sec: 100 });
      if (f.T && this.#room(p, f) <= 0 && free(f.path) && !(first && first.t2 && this.t - first.t2 > 90)) {
        Object.assign(p, { eta: f.T, future: f.path, seen: this.t });
        const still = () => { // the radio was busy, so is it still a good idea?
          const g = this.foresee(p, true);
          if (!g.T || this.#room(p, g) > 0.15 || !free(g.path)) { p.eta = p.future = null; return null; }
          Object.assign(p, { eta: g.T, future: g.path, seen: this.t });
          const lead = this.#lead(p), to = this.#heading(p, final.course - 90 * p.hand), apart = lead && Math.hypot(lead.e - p.e, lead.n - p.n) / NM;
          return { ...to, by: p.hand > 0 ? 'R' : 'L', high: p.high / FT > this.low + 50 ? this.low : 0, ...(lead && { type: called(lead), miles: Math.max(2, Math.round(apart)), wake: 'ABCDE'.includes(lead.can.wake) }) };
        }, lead = this.#lead(p);
        if (p.sees) this.#tell(p, lead && Math.hypot(lead.e - p.e, lead.n - p.n) < 9 * NM ? 'follow' : 'visual', still, (x) => this.#do(p, 'base', { heading: x.heading, to: x.to }), { first: 1 });
        else this.#tell(p, 'turn', still, (x) => this.#do(p, 'base', x), { first: 1 });
        return;
      }
      p.t2 ??= this.t;
    }
    const d = this.#due(p, s);
    if (d) {
      const { kind } = d, course = { down: final.course + 180, back: final.course + 90 * p.hand }[kind], doit = (x) => this.#do(p, kind, x);
      if (kind === 'hello') { const h = this.#heading(p, this.#aim(p, s)); this.#tell(p, 'hello', () => ({ ...h, high: this.#height(p, h.to), now: Math.round(p.h / FT / 100) * 100, visual: p.visual }), doit, { hello: 'hello', back: 'helloBack', first: 4 }); }
      else if (kind === 'lower') this.#lower(p);
      else if (kind === 'down') { const ways = [0, -20, -35].map((x) => this.#heading(p, course + x * p.hand)), h = this.#best(p, ways, 90) ?? ways[0]; this.#tell(p, 'turn', { ...h, by: this.#by(p, h.to) }, doit, { first: 3, plan: h }); }
      else if (kind === 'fix') { const h = this.#fix(p, s); if (Math.abs(turn(p.heading, h.to)) < 8) { p.t0 = this.t; return; } const still = () => this.#clear(p, { to: h.to, sec: 90 }); if (still()) this.#tell(p, 'turn', { ...h, by: this.#by(p, h.to) }, doit, { plan: h, still }); }
      else if (kind === 'clear') this.#tell(p, 'clear', () => this.#onto(p), doit, { first: 0 });
      else if (kind === 'back') { const h = this.#heading(p, course); this.#tell(p, 'back', { ...h, by: this.#by(p, h.to) }, doit, { first: 1 }); }
      else if (kind === 'sure') { const lead = this.#lead(p), apart = lead && Math.hypot(lead.e - p.e, lead.n - p.n) / NM; this.#tell(p, lead && apart < 9 ? 'follow' : 'visual', lead && { type: called(lead), miles: Math.max(2, Math.round(apart)), wake: 'ABCDE'.includes(lead.can.wake) }, () => this.#do(p, 'own'), { first: 1 }); }
      else if (kind === 'own') doit();
      else if (kind === 'look') { p.asked = true; const [e, n] = this.to({ lat: this.field.at[1], lon: this.field.at[0] }); this.#tell(p, 'look', () => ({ clock: clock(turn(p.heading, bearing(e - p.e, n - p.n))), miles: Math.max(1, Math.round(Math.hypot(e - p.e, n - p.n) / NM)) }), () => { p.sees = true; }); }
      else if (kind === 'tower') this.#tell(p, 'tower', { night: this.night }, doit, { first: 2 });
      return;
    }
    if (p.job === 'final' && p.with === 'tower' && !p.may) { // it calls the tower
      p.may = true;
      this.#tell(p, 'land', () => { const lead = this.#sure.filter((q) => q !== p && q.eta < (p.eta ?? 1e9) && q.job === 'final').sort((a, b) => a.eta - b.eta), last = lead.at(-1), o = last && Math.max(1, Math.round(this.final.at(last.e, last.n).out / NM)); return { visual: p.sees, wind: this.report, ...(last && !last.down ? { after: called(last), number: lead.length + 1, miles: o } : {}) }; }, () => { p.cleared = true; }, { hello: 'landHello', first: 2 });
    }
    if (p.job === 'final' && !p.down && !p.vfr) { // did it miss the line, because the radio was busy, or is it too high to land?
      const off = p.to === null ? 0 : turn(final.course, p.to);
      if (p.join && Math.abs(s.side) > 500 && off * s.side > 0 && Math.abs(off) > 6 && Math.abs(turn(p.heading, p.to)) < 25) { if (s.out > 6 * NM) { p.eta = p.future = null; p.sees = false; this.#tell(p, 'clear', () => this.#onto(p), (x) => this.#do(p, 'clear', x), { first: 0 }); } else this.#again(p); return; }
      if (s.out < 0.9 * NM && (!p.sliding || (s.out > 60 && p.h - final.ground > CROSS + s.out * GLIDE + 22) || s.out < -1200)) { this.#again(p); return; }
    }
    if (p.job === 'final' && s.out > 1.3 * NM && !p.down) {
      const lead = this.#lead(p), d = lead && !lead.down && lead.job === 'final' ? s.out - final0(this, lead).out : Infinity;
      if (p.sees && d < 2.6 * NM) p.limit = Math.max(p.can.ref, Math.min(p.limit ?? 999, lead.ias - 6)); // whoever follows somebody stays behind
      else if (!p.sees && d < 2.35 * NM) { this.#again(p); return; } // that is too close
    }
    // too close behind another one: slower
    if ((p.goes === 'base' || p.job === 'final') && p.eta && !p.can.small && p.job !== 'land' && s.out > 7 * NM && (p.limit ?? 999) > 175 * KT && this.t - (p.t3 ?? 0) > 25 && this.#room(p, { T: p.eta, path: p.future }, 0, true) > 0.1) {
      p.t3 = this.t;
      const v = (p.limit ?? p.ias) > 215 * KT ? 210 : (p.limit ?? p.ias) > 190 * KT ? 190 : 170;
      this.#tell(p, 'slow', { speed: v }, () => { p.limit = v * KT; p.seen = -1e9; }, { first: 3 });
    }
  }

  // ------------------------------------------------- the runway

  /** Who is on it. */
  get #on() { return this.planes.filter((p) => (p.job === 'land' && !p.clear) || p.job === 'line' || p.job === 'go' || p.job === 'touch'); }
  /** Seconds until the next one is over the threshold. */
  #soon(but = null) { return Math.min(Infinity, ...this.planes.filter((p) => p !== but && (p.job === 'final' || p.job === 'base' || p.goes === 'base') && !p.down && p.eta).map((p) => p.eta - this.t)); }

  /** Rolls off the runway and to where everything else is. */
  #off(p) {
    const { final, hand } = this, s = final.at(p.e, p.n), at = (o, q) => final.spot(o, q * hand), x = s.out - 55, y = Math.max(75, (this.end.wide ?? 45) / 2 + 55);
    p.follow([at(x + 10, 0), at(x - 30, y - 10), at(x - 34, y + 78), at(near(x + 700, -this.end.long + 200, x + 700), y + 78)], 8.5);
  }

  #roll(p) { p.job = 'go'; p.takeoff = this.runway; p.hurry = 200; this.#rolled = { t: this.t, wake: p.can.wake, p }; }

  /** So many miles the next one is from the runway in a few seconds. Whoever begins to roll needs two of them: 5-8-4. */
  #gap(sec) {
    if (!this.tight) return Infinity;
    return Math.min(Infinity, ...this.#sure.filter((q) => !q.vfr && !q.down && q.future && (this.one || q.eta > this.t + sec - 6)).map((q) => (q.eta <= this.t + sec ? 0 : Tracon.#along(q.future, this.t + sec)[4] / NM)));
  }

  #tower() {
    const { runway } = this, on = this.#on.filter((p) => this.one || p.job !== 'land'), line = this.planes.find((p) => p.job === 'line'), soon = this.one ? this.#soon() : Infinity, last = this.#rolled;
    // is it far enough behind the last one that took off? The book wants 6,000 feet, two minutes behind a heavy, and nobody wants to catch up with it
    const wake = last && 'ABCD'.includes(last.wake) ? 120 : last?.wake === 'E' ? 90 : 0, since = last ? this.t - last.t : 1e9, missed = this.planes.some((q) => q.job === 'cross' && !q.vfr && !q.met), free = (p) => !missed && since > wake && since > (!last || last.p.vfr === p.vfr ? 64 : last.p.vfr ? (Math.abs(turn(last.p.way, runway.course)) > 25 || last.p.pupil ? 62 : 110) : 60); // a fast one does not follow a slow one that has not turned yet
    const mile = () => { const q = this.planes.filter((x) => x.job === 'final' && !x.down).map((x) => this.final.at(x.e, x.n).out / NM).filter((o) => o > 0.5).sort((a, b) => a - b)[0]; return this.one && q && q < 9 ? Math.max(1, Math.round(q)) : 0; };
    if (line) {
      const s = runway.at(line.e, line.n);
      if (!line.path && !line.waits && Math.abs(turn(line.heading, runway.course)) < 8 && Math.abs(s.side) < 8 && !on.some((p) => p !== line) && free(line) && soon > 50 && (line.vfr || soon < 60 || this.#gap(7) > 2.05)) this.#tell(line, line.pupil ? 'closed' : 'go', () => (this.one || this.#gap(7) > 2.03 ? { wind: this.report, by: line.hand > 0 ? 'R' : 'L' } : null), () => this.#roll(line), { first: 1 });
      return;
    }
    const p = this.#queue.find((q) => q.job === 'hold' && !q.path);
    if (!p || p.waits) return;
    const busy = on.length, onto = (go) => { this.#queue.splice(this.#queue.indexOf(p), 1); p.job = 'line'; p.follow([runway.spot(-28, 0), runway.spot(-95, 0)], 8); p.rush = go; };
    const hello = p.called ? null : p.pupil ? 'readyClosed' : 'ready';
    if (!busy && free(p) && soon > 88 && (p.vfr || this.#gap(hello ? 38 : 33) > 2.1)) this.#tell(p, p.pupil ? 'closed' : 'go', () => (p.vfr || this.#gap(hello ? 38 : 33) > 2.03 ? { wind: this.report, by: p.hand > 0 ? 'R' : 'L' } : null), () => { onto(true); p.may = true; }, { first: 2, hello });
    else if (busy < 2 && soon > 125 && since > wake - 30 && since > 30) this.#tell(p, 'wait', () => ({ traffic: mile() }), () => onto(false), { first: 3, hello });
    else if (!p.called) this.#tell(p, 'hold', () => ({ traffic: mile() }), null, { hello });
    else return;
    p.called = true;
  }

  // ------------------------------------------------- those who leave

  #depart(pupil = null) {
    if (this.#queue.length > 3) return;
    const one = pupil ?? this.#who();
    if (!one) return;
    const { runway, hand } = this, k = this.#queue.length, side = Math.max(75, (this.leave.wide ?? 45) / 2 + 55) + 78 - 55, [e, n] = runway.spot(-Math.min(900, this.leave.long * 0.4), hand * side), h = this.field.ground ?? this.field.high, way = this.ways[Math.floor(this.dice() * 4)];
    const p = this.#add(one, { e, n, h, ias: 0, heading: round(runway.course + 180), down: true, job: 'taxi', leaves: way, vfr: type(one.type).small });
    if (pupil) Object.assign(p, { pupil: 3 + Math.floor(4 * this.dice()), hand: this.right ? 1 : -1 });
    p.follow([runway.spot(-28, hand * side), runway.spot(-28, hand * 82)], 9);
    this.#queue.push(p);
  }

  /** The one behind stops behind the one before it. */
  #jam() {
    const { runway } = this;
    this.#queue.forEach((p, i) => {
      const q = this.#queue[i - 1], d = q ? Math.hypot(q.e - p.e, q.n - p.n) : Infinity;
      p.hurry = !p.path || d < 85 ? 0 : d < 150 ? 4 : 9;
      if (p.job === 'taxi' && !p.path) p.job = 'hold';
    });
  }

  /** Climbs, turns, and leaves. */
  #out(p, s) {
    const over = p.h - this.field.high, past = -s.out - this.leave.long;
    if (p.job === 'go') { if (!p.down) { p.job = p.pupil ? 'vup' : 'up'; p.high = p.pupil ? this.field.high + 305 : (p.vfr ? this.low + 500 * (1 + this.left % 4) : this.first) * FT; p.fast = p.can.ref + (p.can.small ? 12 : 18) * KT; this.left++; } return; }
    if (p.vfr) { // on its own, and away
      if (over > 200) p.fast = p.can.usual;
      if (over > 240 && past > 100 && !p.sent && this.t > (p.t4 ?? 0)) { p.t4 = this.t + 5; if (this.#clear(p, { to: p.leaves, tight: true })) { p.sent = p.leaves; p.vector(p.leaves); } }
      if (p.sent && !p.waits && Math.hypot(p.e, p.n) > 9 * NM && p.with !== 'gone') { p.with = 'gone'; this.#tell(p, 'free', { night: this.night }, null, { first: 5 }); }
      return;
    }
    if (over > 450 && !p.can.small) p.fast = over > 900 ? p.can.usual : 210 * KT;
    if (p.h > 10200 * FT && !p.can.small) p.fast = Math.max(p.can.usual, p.can.prop ? 0 : 300 * KT);
    if (p.waits) return;
    if (p.job === 'out' && p.met && p.with !== 'gone') { this.#apart(p); if (p.waits) return; }
    if (p.job === 'up') { if (over > 215 && past > 300) { p.job = 'out'; this.#tell(p, 'departure', {}, () => { p.with = 'departure'; }, { first: 3 }); } return; }
    if (p.with !== 'departure' && p.with !== 'gone') return;
    if (!p.met) { p.met = true; this.#tell(p, 'met', () => ({ now: Math.round(p.h / FT / 100) * 100, to: this.first, high: this.#clear(p, { high: 10000 }) ? 10000 : 0 }), (x) => { if (x.high) p.high = x.high * FT; }, { hello: 'metHello', first: 3 }); return; }
    const goal = turn(this.runway.course, p.leaves), wide = Math.abs(s.side) > 13 * NM || past > 20 * NM, to = Math.abs(goal) > 115 && !wide ? this.runway.course + Math.sign(goal) * 95 : p.leaves; // nobody turns back right through those who come in
    if (over > 760 && past > 1.6 * NM && Math.abs(turn(p.sent ?? this.runway.course, to)) > 6 && this.t > (p.t5 ?? 0)) { p.t5 = this.t + 6; const h = this.#heading(p, to); if (!this.#clear(p, { to: h.to })) return; this.#tell(p, 'turn', { ...h, by: this.#by(p, h.to) }, (x) => { p.sent = to; p.vector(x.to, x.by); }, { first: 4, plan: h, still: () => this.#clear(p, { to: h.to }) }); return; }
    const next = p.high < 9900 * FT ? 10000 : 17000;
    if (p.high < 16900 * FT && !(p.can.small && next > 10000) && p.h > p.high - 2600 * FT && this.t > (p.t4 ?? 0)) { p.t4 = this.t + 10; if (this.#clear(p, { high: next })) { this.#tell(p, 'higher', { high: next }, () => { p.high = Math.max(p.high, next * FT); }, { plan: { high: next }, still: () => this.#clear(p, { high: next }) }); return; } }
    if (Math.hypot(p.e, p.n) > 27 * NM && p.with === 'departure') this.#tell(p, 'center', { night: this.night }, () => { p.with = 'gone'; p.high = (p.can.prop ? 19000 : 23000) * FT; }, { first: 4 });
  }

  /** Two that will be too close if nobody does anything: the one who leaves stops its climb, or turns away. */
  #apart(p) {
    if (p.waits || p.vfr || this.t < (p.t6 ?? 0)) return;
    p.t6 = this.t + 4;
    if (this.#clear(p, { sec: 75 })) return;
    const stop = Math.max(this.first, Math.ceil(this.#levels(p) / FT / 1000 - 0.05) * 1000); // until it has heard it, it goes on up
    const best = this.#best(p, [...[stop, stop + 1000].filter((high) => high * FT < p.high - 100).map((high) => ({ high })), ...[30, -30, 60, -60, 90, -90].map((by) => this.#heading(p, round(p.way + by)))]);
    if (best) this.#keep(p, best, 'stop', () => { if (best.high) p.t4 = this.t + 25; else { p.t5 = this.t + 40; p.sent = null; } });
  }

  /** Where it can be level at the earliest: it has to hear it, and then to stop its climb. */
  #levels(p) { return p.h + p.up * HEARS + (Math.sign(p.up) * p.up * p.up) / (2 * LEVELS); }

  /** The first of these that keeps it away from everybody for two minutes, or if none does the one that is best, as long as that is better than nothing. Each is { high }, or a heading: { heading, to }. */
  #best(p, ways, sec = 120) {
    for (const w of ways) if (this.#clear(p, { sec, ...w })) return w;
    let most = this.#closest(p, { sec }) + 0.12, best = null;
    for (const w of ways) { const c = this.#closest(p, { sec, ...w }); if (c > most) { most = c; best = w; } }
    return best;
  }

  /** Says it, to keep it away from somebody: before everything else, and only if it still helps by then. */
  #keep(p, way, kind, then) {
    const still = () => { const now = this.#closest(p, { sec: 120 }); return now < 1 && this.#closest(p, { sec: 120, ...way }) > now + 0.05; }, plan = { ...way, now: true };
    if (way.high) this.#tell(p, kind, { high: way.high }, () => { p.high = way.high * FT; then(); }, { first: -1, plan, still });
    else this.#tell(p, 'turn', () => ({ heading: way.heading, to: way.to, by: this.#by(p, way.to) }), (x) => { p.vector(x.to, x.by); then(); }, { first: -1, plan, still });
  }

  /** Can it climb so high, or turn there, without coming too close to anybody within the next minutes? */
  #clear(p, o) { return this.#closest(p, o, true) >= 1; }

  /** How close it gets to anybody then: 1 is as close as they may be, less is closer. path: it flies that way, see foresee(). tight: it looks out of the window, so half of that is enough. quick: too close is all one wants to know. It does what it is told once it has heard it, and so does everybody else who is being told something right now. */
  #closest(p, { high = null, to = null, path = null, sec = 210, tight = false }, quick = false) {
    const g = p.ghost(), side = (tight ? 1.2 : 3.5) * NM, tall = (tight ? 600 : 1080) * FT, mine = path ?? (to === null && p.eta && p.job !== 'down' ? p.future : null), others = [], told = high !== null || to !== null ? HEARS : -1; // whoever is turned in flies a way that is known, everybody else goes on as it is
    for (const q of this.planes) {
      if (q === p || q.down || (q.vfr && Math.hypot(q.e, q.n) < 6 * NM)) continue;
      if (q.eta && q.future && q.job !== 'down') others.push({ path: q.future });
      if (!(q.eta && (q.job === 'final' || q.job === 'base'))) { if (!q.plan?.now) others.push({ g: q.ghost() }); if (q.plan) others.push({ g: q.ghost(), plan: q.plan }); }
    }
    let least = Infinity;
    for (let i = 0; i <= sec; i++) {
      if (i === told) { if (high !== null) g.high = high * FT; if (to !== null) g.vector(to); }
      g.step(1, this.air);
      for (const o of others) { if (o.plan && i === HEARS) { if (o.plan.high) o.g.high = o.plan.high * FT; if (o.plan.to !== undefined) o.g.vector(o.plan.to); } o.g?.step(1, this.air); }
      if (i % 5) continue;
      const [x, y, z] = mine ? Tracon.#along(mine, this.t + i).slice(1, 4) : [g.e, g.n], mh = path ? z : g.h;
      for (const o of others) { const [e, n, h] = o.g ? [o.g.e, o.g.n, o.g.h] : Tracon.#along(o.path, this.t + i).slice(1, 4), c = Math.max(Math.abs(h - mh) / tall, Math.hypot(e - x, n - y) / side); if (c < least) { least = c; if (quick && c < 1) return c; } }
    }
    return least;
  }

  // ------------------------------------------------- those who only fly over, high up

  #pass() {
    const one = next({ field: this.field, size: 2, here: this.home, night: this.night }, this.#busy, this.dice);
    if (!one || type(one.type).small || type(one.type).prop) return;
    const west = this.dice() < 0.5, course = (west ? 270 : 90) + (this.dice() - 0.5) * 70, a = course + 180 + (this.dice() - 0.5) * 50, e = 43 * NM * Math.sin(a * RAD), n = 43 * NM * Math.cos(a * RAD), h = 28000 + 2000 * Math.floor(this.dice() * 6) + (west ? 0 : 1000); // to the east odd, to the west even
    if (this.planes.some((p) => p.job === 'over' && Math.abs(p.h / FT - h) < 900)) return;
    this.#add(one, { e, n, h: h * FT, ias: 268 * KT, heading: round(course), to: round(course), job: 'over' });
  }

  // ------------------------------------------------- the one who flies along

  guest = null; // the drone, for as long as it is cleared for the same approach as everybody else
  /** Would there be room for one that is over the threshold in so many seconds? out: how far out it is now, in meters. Whoever lands before it has to be in front of it already: nobody overtakes anybody on the final. */
  gap(sec, out = Infinity) {
    const T = this.t + sec;
    return !this.planes.some((p) => p.job === 'line' || p.job === 'go' || (p.eta && p.eta > this.t && (p.job === 'final' || p.job === 'base' || p.goes === 'base') && ((p.eta > T - 55 && p.eta < T + (p.can.small ? 60 : 90)) || (p.eta < T && this.final.at(p.e, p.n).out > out - 1.5 * NM))));
  }
  /** The drone is one of them now. Where it is, step() is told. */
  admit() { this.dismiss(); const p = this.guest = new Wing({ type: 'QUAD', e: 1e6, n: 1e6, h: this.final.ground, ias: 20, heading: this.final.course, one: { call: '', show: '', say: '' }, id: '', job: 'final', goes: 'base', hand: 1, visual: false }); p.step = () => p; this.planes.push(p); return p; }
  dismiss() { if (this.guest) this.planes.splice(this.planes.indexOf(this.guest), 1); this.guest = null; }
  /** Who is right before it on the final: { type, miles, number }, or null. */
  get before() {
    const all = this.guest && this.#sure.filter((q) => q !== this.guest && q.job === 'final' && !q.down && q.eta < (this.guest.eta ?? 0)).sort((a, b) => b.eta - a.eta);
    return all?.length ? { type: called(all[0]), miles: Math.max(1, Math.round(final0(this, all[0]).out / NM)), number: all.length + 1 } : null;
  }
  #host(p) {
    const s = this.final.at(p.e, p.n), v = Math.max(12, 0.85 * p.gs), sec = Math.max(3, s.out / v + 8);
    if (s.out < 0 && !p.landed && p.h > this.final.ground + 15) { this.dismiss(); return; } // it is off again, on its own
    if (s.out < 0 || p.landed) { Object.assign(p, { job: 'land', down: true, eta: null, future: null, clear: Math.abs(s.side) > 58 || s.out < -this.end.long }); return; }
    Object.assign(p, { job: 'final', down: false, eta: this.t + sec, future: [] });
    for (let i = 0; i <= sec + 5; i += 5) { const u = Math.min(1, i / sec), [e, n] = this.final.spot(0); p.future.push([this.t + i, p.e + (e - p.e) * u, p.n + (n - p.n) * u, p.h + (this.final.ground - p.h) * u, s.out * (1 - u)]); }
  }

  // ------------------------------------------------- the one nobody has cleared

  /** Tells everybody around about the drone, and sends those around who would hit it. drone: { e, n, h, vel: [east, north, up] }. */
  #watch(drone) {
    const s = this.final.at(drone.e, drone.n), runway = drone.h - this.final.ground < 12 && Math.abs(s.side) < 45 && s.out < 150 && s.out > -this.end.long;
    if (this.guest || (drone.down && !runway)) return;
    for (const p of this.planes) {
      if (p.down || !(p.with === 'tower' || p.vfr || p.job === 'up')) continue;
      const x = drone.e - p.e, y = drone.n - p.n, far = Math.hypot(x, y);
      if (far > 5 * NM) continue;
      const a = p.way * RAD, u = drone.vel[0] - p.gs * Math.sin(a), v = drone.vel[1] - p.gs * Math.cos(a), t = near(-(x * u + y * v) / Math.max(1, u * u + v * v), 0, 70), miss = Math.hypot(x + u * t, y + v * t), tall = Math.abs(drone.h + drone.vel[2] * t - p.h - p.up * t);
      if (p.job === 'final' && miss < 140 && tall < 55 && t > 4 && t < 24 && this.final.at(p.e, p.n).out > 500) { this.fault = { t: this.t, p }; this.#again(p, runway ? 'RUNWAY' : 'FINAL'); return; }
      if (!drone.down && miss < 0.7 * NM && tall < 300 && t < 60 && far > 400 && !p.waits && this.t - (p.warned ?? -1e9) > 150) { p.warned = this.t; this.#tell(p, 'uas', () => ({ clock: clock(turn(p.heading, bearing(drone.e - p.e, drone.n - p.n))), miles: Math.round(Math.hypot(drone.e - p.e, drone.n - p.n) / NM - 0.2) || 0.5, high: Math.max(100, Math.round(drone.h / FT / 100) * 100) }), null, { first: 1 }); }
    }
  }

  #gossip = -1e9;
  #old = new Set();
  /** Something happened down there: somebody up here has seen it, and has to say something. can(text, plane): is there a voice for it? */
  gossip(what, can = () => true) {
    const list = GOSSIP[what];
    if (!list || !this.said.tower || this.t - this.#gossip < 100 || this.talk.waiting > 1) return false;
    const all = this.planes.filter((p) => p.known && !p.waits && p.with !== 'gone' && p.job !== 'over' && Math.hypot(p.e, p.n) < 22 * NM), seen = what === 'around' ? all.filter((p) => p.sent0) : all, fresh = list.filter((x) => !this.#old.has(x[0])), pairs = (fresh.length ? fresh : list).flatMap((x) => seen.filter((p) => can(`${p.one.short}, ${x[0]}`, p) && can(`${p.one.short}, ${x[1]}`, null)).map((p) => [x, p]));
    if (!pairs.length) return false;
    const [[asks, says], p] = pairs[Math.floor(this.dice() * pairs.length)];
    this.#gossip = this.t;
    this.#old.add(asks);
    this.talk.ask(p, () => (this.planes.includes(p) ? [{ p, about: p, kind: 'gossip', show: `${p.one.brief}, ${asks}`, say: `${p.one.short}, ${asks}` }, { p: null, about: p, kind: 'gossip', show: `${p.one.brief}, ${says}`, say: `${p.one.short}, ${says}` }] : null), 3);
    return true;
  }

  // ------------------------------------------------- time goes by

  /** drone: where the one is that somebody really flies: { e, n, h, vel: [east, north, up], down: is it on the ground, or so low that nobody minds, landed: does it stand }, or null. */
  step(dt, drone = null) {
    if (this.guest && drone) Object.assign(this.guest, { e: drone.e, n: drone.n, h: drone.h, gs: Math.hypot(drone.vel[0], drone.vel[1]), landed: Boolean(drone.landed) });
    for (let left = dt; left > 1e-6; left -= 0.5) this.#step(Math.min(0.5, left), drone);
  }

  #step(dt, drone) {
    this.t += dt;
    this.talk.step(this.t);
    this.#second += dt;
    if (this.#second >= 1) { this.#second -= 1; this.#think(drone); }
    for (const p of this.planes) p.step(dt, this.air);
  }

  #think(drone) {
    const { t, final } = this, every = 3600 / this.rate;
    if (this.guest) this.#host(this.guest);
    if (t > this.#come) this.#come = t + (this.#arrive() ? every * (0.45 + 1.1 * this.dice()) : 12);
    if (t > this.#leave) { this.#depart(); this.#leave = t + every * (0.45 + 1.1 * this.dice()); }
    if (t > this.#lesson) { this.#lesson = t + 200; if (this.look && this.planes.filter((p) => p.pupil).length < this.pattern && this.#queue.length < 2) { const one = pupils.find((x) => !this.#busy.has(x.call)); if (one) this.#depart(one); } }
    if (t > this.#over) { this.#pass(); this.#over = t + 90 + 180 * this.dice(); }
    for (const p of [...this.planes]) {
      if (p === this.guest) continue;
      const s = (p.job === 'go' || p.job === 'up' || p.job === 'out' ? this.runway : final).at(p.e, p.n);
      if (p.late && t >= p.late.t) { const f = p.late.f; p.late = null; f(); }
      if (p.bends && p.h > this.field.high + 120) { p.vector(p.bends.to, p.bends.by); p.bends = null; } // nobody turns before 400 feet
      if (Math.hypot(p.e, p.n) > GONE) { this.#drop(p); continue; }
      if (p.job === 'in' || p.job === 'down' || p.job === 'cross' || p.job === 'base' || p.job === 'final') {
        this.#pace(p, s);
        if (!p.down && t - (p.seen ?? -1e9) > 8) { const f = this.#eta(p); if (f.eta || !p.eta || (p.job === 'final' && Math.abs(s.side) > 1500)) Object.assign(p, f); else p.seen = t; }
        if (p.down && p.pupil > 1) { // it touches the ground, and goes again
          Object.assign(p, { job: 'touch', pupil: p.pupil - 1, hurry: 0.62 * p.can.ref, brake: 1.6, eta: null, future: null, t0: t, asked: false, cleared: false, long0: false, glide: null, join: null, sliding: false });
          this.landed++; continue;
        }
        if (p.down) { Object.assign(p, { job: 'land', hurry: 12, brake: p.can.small ? 1.5 : 2.2, eta: null, future: null }); this.landed++; continue; }
        if (p.job === 'final' && p.sliding && s.out < 0.9 * NM && s.out > 0 && this.one && this.#on.length && this.#blocked(p, s)) { this.#again(p, this.guest?.job === 'land' && !this.guest.clear ? 'RUNWAY' : null); continue; }
        this.#work(p, s);
      } else if (p.job === 'touch') {
        if (p.down && !p.takeoff && t - p.t0 > 7) { p.takeoff = final; p.along = null; p.hurry = 200; this.#rolled = { t, wake: p.can.wake, p }; } else if (!p.down) { Object.assign(p, { job: 'vup', high: this.field.high + 305, fast: p.can.ref + 12 * KT }); }
      } else if (p.job === 'vup') { if (p.vfr) this.#work(p, s);
      } else if (p.job === 'land') {
        if (!p.path && !p.off && p.ias < 13.5) { p.off = true; this.#off(p); this.#tell(p, 'exit', { by: this.hand > 0 ? 'R' : 'L' }, null, { first: 4 }); }
        if (Math.abs(s.side) > 58 && !p.clear) p.clear = true;
        if (p.off && !p.path) { p.stood = (p.stood ?? 0) + 1; if (p.stood > 20) this.#drop(p); }
      } else if (p.job === 'line') {
        if (p.path) continue;
        const off = turn(p.heading, this.runway.course);
        if (p.rush && p.may && Math.abs(off) <= 6) this.#roll(p); else p.heading = round(p.heading + near(off, -12, 12));
      } else if (p.job === 'go' || p.job === 'up' || p.job === 'out') this.#out(p, s);
    }
    this.#jam();
    this.#tower();
    if (drone) this.#watch(drone);
  }

  /** One of them is not up there anymore, for whatever reason. True if it was one of these. */
  lose(id) { const p = this.planes.find((q) => q.id === id); if (p) this.#drop(p); return Boolean(p); }
  #drop(p) { this.#heard.push(p.one.call); if (this.#heard.length > 45) this.#heard.shift(); this.planes.splice(this.planes.indexOf(p), 1); this.talk.forget(p); const i = this.#queue.indexOf(p); if (i >= 0) this.#queue.splice(i, 1); }

  /** Will somebody still be on the runway when it gets there? */
  #blocked(p, s) { const t = s.out / Math.max(30, p.gs); return this.#on.some((q) => (q.job === 'line' ? t < 14 : q.job === 'go' ? !(-this.runway.at(q.e, q.n).out > 600 && q.ias > 45) && t < 14 : t < 9 && Math.abs(final0(this, q).side) < 40)); }

  /** Not this time. drone: that is why, and where it is. */
  #again(p, drone = null) {
    this.around++;
    this.talk.forget(p);
    if (p.vfr) { // a small one climbs straight ahead and flies the pattern once more
      this.#tell(p, 'around', { drone, loop: p.hand > 0 ? 'R' : 'L' }, null, { first: -2 });
      Object.assign(p, { job: 'vup', sliding: false, glide: null, join: null, along: null, to: this.final.course, by: null, high: this.field.high + 305, fast: p.can.ref + 12 * KT, cleared: false, asked: false, long0: false, eta: null, future: null, sees: false, limit: null, own: false, sent0: true });
      return;
    }
    const high = this.first - 1000 > this.low ? this.first - 1000 : this.first, beside = this.one ? 0 : Math.sign(this.final.at(...this.runway.spot(0)).side); // on which side they take off, if that is another runway
    const off = this.planes.find((q) => q !== p && !q.vfr && /^(go|up|out)$/.test(q.job) && q.h < (high + 2000) * FT && Math.hypot(q.e - p.e, q.n - p.n) < 6 * NM), hand = off ? -(beside || Math.sign(turn(this.runway.course, off.leaves)) || this.hand) : -(beside || this.hand);
    const turns = off ? { ...this.#heading(p, this.final.course + 40 * hand), by: hand > 0 ? 'R' : 'L' } : null; // somebody has just taken off: away from that one, by more than the 30 degrees of 5-8-5
    this.#tell(p, 'around', { high, drone, ...turns }, () => { p.bends = turns; }, { first: -2 });
    Object.assign(p, { sliding: false, glide: null, along: null, to: this.final.course, by: null, high: high * FT, fast: p.can.ref + 25 * KT, job: 'cross', goes: 'down', met: false, hand, with: null, may: false, cleared: false, eta: null, future: null, sees: false, asked: false, limit: null, own: false, sent0: true });
  }
}
const WAYS = ['NORTH', 'NORTHEAST', 'EAST', 'SOUTHEAST', 'SOUTH', 'SOUTHWEST', 'WEST', 'NORTHWEST'];
const final0 = (w, q) => w.final.at(q.e, q.n);
/** What a plane does, it does a moment after it has heard it. */
function setTimeoutless(p, f) { p.late = { t: 0, f }; }
