// How a plane flies that is only made up: what its type can do, an autopilot that holds a heading, a line, a height, a speed or the glide path, what the wind makes of it, and how it rolls along a runway. The same few lines fly the planes one sees and
// the ones a controller only thinks through ("if I turn this one in now, how far behind the other will it be?"). Knows nothing of the screen. Meters and seconds, e to the east and n to the north of the threshold, heights over the sea, ways in degrees.
export const KT = 0.514444, FT = 0.3048, NM = 1852, G = 9.81, RAD = Math.PI / 180, GLIDE = Math.tan(3 * RAD), CROSS = 50 * FT;

// knots over the threshold, feet per minute it climbs, how it stirs the air (A to I, FAA Order JO 7110.126), how long it rolls before it flies, in meters, and knots it flies at below 10,000 feet
const TYPES = {
  B737: [134, 3000, 'F', 1500], B738: [144, 2700, 'F', 1850], B38M: [143, 2800, 'F', 1800], B739: [148, 2500, 'F', 2050], A319: [128, 2800, 'F', 1500], A320: [136, 2600, 'F', 1700], A321: [142, 2400, 'F', 1950], A20N: [134, 2700, 'F', 1650], A21N: [140, 2500, 'F', 1900],
  BCS1: [124, 2800, 'F', 1400], BCS3: [128, 2700, 'F', 1500], B752: [134, 3400, 'E', 1700], B763: [142, 2500, 'C', 2100], A306: [138, 2500, 'C', 2000], MD11: [158, 2300, 'C', 2600], B772: [140, 2400, 'B', 2400], A333: [138, 2200, 'B', 2300], B789: [145, 2500, 'B', 2300], B77L: [143, 2400, 'B', 2800], B744: [150, 2000, 'B', 2900], B748: [155, 2000, 'B', 2700],
  E75L: [127, 2700, 'G', 1500], E170: [125, 2800, 'G', 1450], E190: [130, 2600, 'F', 1650], E145: [128, 2400, 'G', 1650], CRJ2: [140, 2200, 'G', 1650], CRJ7: [137, 2600, 'G', 1550], CRJ9: [141, 2500, 'G', 1700], DH8D: [118, 1800, 'G', 1300, 220],
  C56X: [112, 3000, 'H', 1000], CL35: [120, 3400, 'G', 1300], GLF5: [118, 3600, 'G', 1400], C25B: [108, 2800, 'H', 1000], C130: [122, 1600, 'F', 1100, 210], C17: [130, 2400, 'D', 1400], B350: [106, 2000, 'I', 800, 220], C208: [82, 800, 'I', 480, 150], PC12: [86, 1400, 'I', 600, 200],
  SR22: [80, 1000, 'I', 400, 150], C182: [66, 850, 'I', 330, 130], C172: [64, 650, 'I', 300, 105], P28A: [66, 600, 'I', 330, 110],
  QUAD: [40, 1000, 'I', 1, 100], // the one that is really there: the drone
};
/** What a type can do. One that is not in the list flies like a 737, and test/clearances.test.js sees to it that nobody who comes here is one of those. */
export const type = (t) => { const [ref, climb, wake, roll, usual = 250] = TYPES[t] ?? TYPES.B738; return { ref: ref * KT, climb: climb * FT / 60, wake, roll, usual: usual * KT, small: ref < 100, prop: usual < 250 }; };
export const KNOWN = Object.keys(TYPES);

// So many miles have to be between two on the same final when the first one is over the threshold (FAA Order JO 7110.65, TBL 5-5-2).
const ORDER = 'ABCDEFGHI', WAKE = { A: [3, 5, 6, 6, 7, 7, 7, 8, 8], B: [3, 3, 4, 4, 5, 5, 5, 5, 6], C: [3, 3, 3, 3, 3.5, 3.5, 3.5, 5, 6], D: [3, 3, 4, 4, 5, 5, 5, 6, 6], E: [3, 3, 3, 3, 3, 3, 3, 3, 4], F: [3, 3, 3, 3, 3, 3, 3, 3, 4] };
export const behind = (first, next) => WAKE[type(first).wake]?.[ORDER.indexOf(type(next).wake)] ?? 3;

export const turn = (from, to) => ((to - from + 540) % 360) - 180;
export const round = (a) => (a % 360 + 360) % 360;
const near = (v, a, b) => (v < a ? a : v > b ? b : v);
/** How much faster one really is than the needle says, up there where the air is thin. */
export const thin = (h) => (1 - 2.25577e-5 * near(h, -200, 11000)) ** -2.128;
/** The wind up there: stronger than on the ground, and from a bit farther to the right. wind: { from, speed }, ground: how high the ground is. Gives what it does to a plane in a second, to the east and north. */
export function aloft(wind, h, ground = 0) {
  if (!wind?.speed) return [0, 0];
  const up = near((h - ground) / 900, 0, 1), a = (wind.from + 25 * up) * RAD, v = wind.speed * (1 + 0.8 * up);
  return [-v * Math.sin(a), -v * Math.cos(a)];
}

/** A line on the ground: from a spot in a direction. */
export class Line {
  constructor(e, n, course) { Object.assign(this, { e, n, course, x: Math.sin(course * RAD), y: Math.cos(course * RAD) }); }
  /** Where something is on it: out: so far before the spot, side: to the right of it. */
  at(e, n) { const a = e - this.e, b = n - this.n; return { out: -(a * this.x + b * this.y), side: a * this.y - b * this.x }; }
  spot(out, side = 0) { return [this.e - out * this.x + side * this.y, this.n - out * this.y - side * this.x]; }
}

export const LEVELS = 0.55; // how gently a plane stops its climb or its descent, m/s²: a twentieth of what everybody on board weighs
const SOFT = 0.55; // how softly a plane swings onto a line: with 1 it would end up on the other side of it first
const ahead = (gs) => Math.max(400, 18 * gs);
/** So far from a line it begins to swing onto it, when it flies toward it at an angle. */
export const reach = (gs, angle = 30) => (ahead(gs) / SOFT + 2.4 * gs) * Math.sin(near(angle, 0, 45) * RAD);
/** How much room a turn needs. */
export const radius = (tas, bank = 25) => tas * tas / (G * Math.tan(bank * RAD));
/** The heading that takes one over the ground in a direction, in spite of the wind. */
export function crab(course, tas, [e, n]) { const a = course * RAD, across = e * Math.cos(a) - n * Math.sin(a); return round(course - Math.asin(near(across / Math.max(20, tas), -0.7, 0.7)) / RAD); }

/** A way along the ground with round corners, [[e, n, how far that is, how fast one can be there], ...]: slowly around the corners, and at the end one stands. */
export function trail(spots, cut = 34) {
  const out = [spots[0]], far = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let i = 1; i < spots.length - 1; i++) {
    const [a, b, c] = [spots[i - 1], spots[i], spots[i + 1]], la = far(a, b), lc = far(b, c), r = Math.min(cut, la / 2, lc / 2);
    if (r < 1) continue;
    for (let k = 0; k <= 6; k++) { const u = k / 6, v = 1 - u, p = (x) => b[x] + (a[x] - b[x]) * r / la, q = (x) => b[x] + (c[x] - b[x]) * r / lc; out.push([0, 1].map((x) => v * v * p(x) + 2 * u * v * b[x] + u * u * q(x))); }
  }
  out.push(spots.at(-1));
  const list = out.filter((p, i) => !i || far(out[i - 1], p) > 0.05).map((p) => [p[0], p[1], 0, 99]), n = list.length;
  for (let i = 1; i < n; i++) list[i][2] = list[i - 1][2] + far(list[i - 1], list[i]);
  for (let i = 1; i < n - 1; i++) { const [a, b, c] = [list[i - 1], list[i], list[i + 1]], off = Math.abs(turn(Math.atan2(b[0] - a[0], b[1] - a[1]) / RAD, Math.atan2(c[0] - b[0], c[1] - b[1]) / RAD)) * RAD, long = (far(a, b) + far(b, c)) / 2; list[i][3] = off > 0.01 ? Math.max(3.4, Math.sqrt(1.1 * long / off)) : 99; }
  list[n - 1][3] = 0;
  for (let i = n - 2; i >= 0; i--) list[i][3] = Math.min(list[i][3], Math.sqrt(list[i + 1][3] ** 2 + 1.6 * (list[i + 1][2] - list[i][2])));
  return list;
}

/** One plane in the air or on the ground. What it is told: to (heading), by ('L', 'R' or nothing: the short way), along (a line it follows), join (a line it follows once it is there), high (the height to hold), glide (a line it comes down on), fast (knots on the needle, m/s). */
export class Wing {
  down = false;
  bank = 0;
  up = 0; // so fast it climbs
  gs = 0;
  way = 0; // over the ground
  to = null; by = null; along = null; join = null; high = null; glide = null; fast = null; sliding = false;

  constructor(o) { Object.assign(this, o); this.can = type(this.type); this.heading ??= 0; this.fast ??= this.ias; this.high ??= this.h; this.way = this.heading; this.gs = this.down ? this.ias : this.ias * thin(this.h); }

  /** A copy to think ahead with. */
  ghost() { return Object.assign(new Wing(this), this); }

  /** Told to fly a heading. */
  vector(to, by = null) { this.to = round(to); this.by = by; this.along = null; }

  /** What bank it wants right now. */
  #lean(tas, wind) {
    const { can } = this, most = near(Math.atan(tas * 3 * RAD / G) / RAD, 12, 25); // three degrees in a second, but no more than 25 degrees of bank
    if (this.along) {
      const { side } = this.along.at(this.e, this.n), L = ahead(this.gs) * (this.sliding ? near((this.h - this.along.ground) / 450, 0.45, 1) : 1), steep = near(SOFT * side / L, -0.5, 0.5), want = this.along.course - Math.asin(steep) / RAD, eta = near(turn(this.way, want), -80, 80) * RAD; // it aims at a spot on the line, never at more than 30 degrees to it, and a closer one the lower it is: the wind changes on the way down
      return near(Math.atan(2 * this.gs * this.gs / L * Math.sin(eta) / G) / RAD, -most, most);
    }
    if (this.to === null) return 0;
    let off = turn(this.heading, this.to);
    if (this.by === 'L' && off > 2) off -= 360; else if (this.by === 'R' && off < -2) off += 360; else if (Math.abs(off) < 2) this.by = null;
    return near(off * (can.small ? 1.6 : 1.25), -most, most);
  }

  /** dt: up to a second. wind(h): see aloft(). */
  step(dt, wind) {
    if (this.down) return this.#roll(dt);
    const { can } = this, w = wind(this.h), k = thin(this.h);
    // the needle
    const more = near((this.fast - this.ias) / 4, this.up < -4 ? -0.28 : -0.52, can.small ? 0.7 : 0.8);
    this.ias += more * dt;
    const tas = this.ias * k;
    // the turn
    if (this.join) { const { side } = this.join.at(this.e, this.n), off = turn(this.way, this.join.course); if (Math.abs(side) <= reach(this.gs, Math.abs(off)) + 25 && Math.abs(off) < 125 && (side * off > 0 || Math.abs(side) < 120)) { this.along = this.join; this.join = null; } }
    const lean = this.#lean(tas, w), roll = (can.small ? 9 : 5) * dt;
    this.bank += near(lean - this.bank, -roll, roll);
    this.heading = round(this.heading + G * Math.tan(this.bank * RAD) / Math.max(25, tas) / RAD * dt);
    const a = this.heading * RAD, ve = tas * Math.sin(a) + w[0], vn = tas * Math.cos(a) + w[1];
    this.e += ve * dt; this.n += vn * dt;
    this.gs = Math.hypot(ve, vn);
    this.way = round(Math.atan2(ve, vn) / RAD);
    // up and down
    const s = this.glide?.at(this.e, this.n);
    let climb, quick = 0.8;
    if (s && !this.sliding && this.along === this.glide && Math.abs(s.side) < 700 && Math.abs(turn(this.way, this.glide.course)) < 20 && this.glide.ground + CROSS + s.out * GLIDE <= this.h + 6) this.sliding = true;
    if (this.sliding) {
      const over = this.h - this.glide.ground, path = CROSS + s.out * GLIDE;
      climb = over < (can.small ? 6 : 10) ? -near(0.5 + over * 0.27, 0.6, this.gs * GLIDE) : -this.gs * GLIDE + near((path - over) / 7, -3, 2.5); // and then it flares
      quick = 1.6;
      if (over < 0.25) { this.down = true; this.up = 0; this.bank = 0; this.h = this.glide.ground; this.along = this.glide; return this; }
    } else { // it levels off in time: whoever climbs like a rocket begins with that a thousand feet before
      const left = this.high - this.h, most = Math.sqrt(2 * LEVELS * Math.abs(left));
      climb = near(near(left / 7, -most, most), -(this.ias > 128 ? 11 : can.small ? 3.2 : 8.4), can.climb * near(1.15 - this.h / 14000, 0.3, 1));
    }
    this.up += near(climb - this.up, -quick * dt, quick * dt);
    this.h += this.up * dt;
    return this;
  }

  // ------------------------------------------------- on the ground

  path = null; // the way it rolls along, see trail()
  leg = 0;
  went = 0; // how far it is on that
  brake = 2; // how hard it brakes, m/s²
  hurry = 0; // how fast it may be

  /** Rolls along a few spots, one after the other. */
  follow(spots, hurry = this.hurry) { this.path = trail([[this.e, this.n], ...spots]); this.went = this.leg = 0; this.hurry = hurry; this.along = null; }

  #roll(dt) {
    const { can, path } = this;
    let most = this.hurry;
    if (path) { while (path[this.leg + 1] && path[this.leg + 1][2] <= this.went) this.leg++; const b = path[Math.min(path.length - 1, this.leg + 1)]; most = Math.min(most, Math.sqrt(b[3] ** 2 + 1.6 * Math.max(0, b[2] - this.went)) + 0.3); }
    this.ias = Math.max(0, this.ias + near(most - this.ias, -this.brake * dt, (this.takeoff ? 2.4 - this.ias * 0.011 : 0.8) * dt));
    this.gs = this.ias;
    if (this.takeoff) { // straight ahead, until it flies
      const { side } = this.takeoff.at(this.e, this.n), want = this.takeoff.course - near(side * 0.6, -12, 12);
      this.heading = round(this.heading + near(turn(this.heading, want), -9 * dt, 9 * dt));
      if (this.ias >= 1.06 * can.ref) { this.down = false; this.up = 0; this.to = this.takeoff.course; this.along = null; this.takeoff = null; this.way = this.heading; return this; }
    } else if (path) { // right on its way, and the nose follows
      this.went += this.ias * dt;
      while (path[this.leg + 1] && path[this.leg + 1][2] <= this.went) this.leg++;
      const a = path[this.leg], b = path[this.leg + 1];
      if (!b) { [this.e, this.n] = a; this.path = null; this.hurry = 0; return this; }
      const u = (this.went - a[2]) / (b[2] - a[2]);
      this.e = a[0] + (b[0] - a[0]) * u; this.n = a[1] + (b[1] - a[1]) * u;
      this.way = round(Math.atan2(b[0] - a[0], b[1] - a[1]) / RAD);
      this.heading = round(this.heading + near(turn(this.heading, this.way), -40 * dt, 40 * dt));
      return this;
    } else if (this.along) { const { side } = this.along.at(this.e, this.n); this.heading = round(this.heading + near(turn(this.heading, this.along.course - near(side * 0.5, -8, 8)), -6 * dt, 6 * dt)); }
    this.way = this.heading;
    const a = this.heading * RAD;
    this.e += this.ias * Math.sin(a) * dt; this.n += this.ias * Math.cos(a) * dt;
    return this;
  }
}
