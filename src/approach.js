// An instrument approach, like on an ILS: a beam down the middle of the runway and one that comes down to it at three degrees, two needles that say how far off one is, a controller who clears one in, and minimums: whoever does not see the runway
// 200 feet over it goes around. The numbers are the usual ones: the beam is 700 feet wide at the threshold, the path crosses it at 50 feet. Knows nothing of the screen. Meters over the sea, lat and lon in degrees.
import { FOOT, RADIO, away, bearing, tower } from './sky.js';

const RAD = Math.PI / 180, MILE = 1852, GLIDE = 3 * RAD, CROSS = 50 * FOOT, HALF = 350 * FOOT, BEHIND = 300;
export const DOTS = 2, MINIMUMS = 200 * FOOT, OFF = 2.4; // so many dots to each side, and where a needle leaves the scale

/** "01" is runway 1, "19L" is runway 19 left. */
export const runway = (name) => name.replace(/^0/, '').replace(/L$/, ' LEFT').replace(/R$/, ' RIGHT').replace(/C$/, ' CENTER');
/** A direction as it is said: three digits, and north is 360. */
export const three = (deg) => String((Math.round(deg) % 360 + 359) % 360 + 1).padStart(3, '0');

/** Every end of a runway one can come in on: [{ field, name, from, to, long, course }]. from: where one may land, [lon, lat], pavement: where it begins, which is not always the same. */
export const ends = (field, short = 700) => field.runways.flatMap(({ name, ends: [a, b] }) => {
  const [e, n] = away({ lon: a[0], lat: a[1] }, { lon: b[0], lat: b[1] }), long = Math.hypot(e, n);
  if (long < short || name.length !== 2) return [];
  const late = new Map((RADIO[field.id]?.[10] ?? '').split(' ').filter(Boolean).map((x) => x.split(':'))), one = (name, pavement, to, course) => { const cut = Math.min(0.5 * long, Number(late.get(name) ?? 0)), k = cut / long; return { field, name, from: k ? pavement.map((v, i) => v + (to[i] - v) * k) : pavement, pavement, to, long: long - cut, course }; }; // some begin before the spot where one may land
  return [one(name[0], a, b, bearing(e, n)), one(name[1], b, a, bearing(-e, -n))];
});

/** Where one would land right now: the closest real airport, and there into the wind, on the longest runway if there is none. wind: { from, wind } as in the weather report. */
export function best(fields, here, report = null) {
  const near = fields.filter((f) => !f.pad && !f.private).map((f) => ({ far: Math.hypot(...away(here, { lon: f.at[0], lat: f.at[1] })), list: ends(f) })).filter((x) => x.list.length);
  const cost = (x) => x.far / MILE - Math.min(8, Math.max(...x.list.map((r) => r.long)) / 300); // a long runway is worth a few miles
  const at = near.sort((a, b) => cost(a) - cost(b))[0];
  const knots = (r) => (report?.from ?? null) === null ? 0 : (report.wind / 0.514444) * Math.cos((report.from - r.course) * RAD);
  return at?.list.sort((a, b) => (knots(b) + b.long / 400) - (knots(a) + a.long / 400))[0] ?? null;
}

export class Approach {
  /** end: one of ends(), ground: how high the runway is where one touches down, over the sea. */
  constructor(end, ground = end.field.high) {
    Object.assign(this, end, { ground });
    this.full = Math.min(3, Math.max(1.5, Math.atan(HALF / (this.long + BEHIND)) / RAD)); // degrees from the middle to the edge of the beam
    this.u = [Math.sin(this.course * RAD), Math.cos(this.course * RAD)];
  }

  /** The spot so far before the threshold (minus: past it) and so far to the right of the middle. */
  spot(out, side = 0) {
    const e = -out * this.u[0] + side * this.u[1], n = -out * this.u[1] - side * this.u[0], [lon, lat] = this.from, to = lat + n / 110950;
    return { lat: to, lon: lon + e / (111320 * Math.cos((lat + to) / 2 * RAD)) };
  }

  /** How high the path is there, over the sea. */
  high(out) { return this.ground + CROSS + out * Math.tan(GLIDE); }

  /** Where something is on it. loc, gs: dots, plus is right of the middle and over the path. out: meters to the threshold, side: to the right, up: over the runway. */
  at({ lat, lon, msl }) {
    const [e, n] = away({ lon: this.from[0], lat: this.from[1] }, { lon, lat }), out = -(e * this.u[0] + n * this.u[1]), side = e * this.u[1] - n * this.u[0], up = msl - this.ground, reach = out + CROSS / Math.tan(GLIDE);
    const loc = Math.atan2(side, Math.max(1, out + this.long + BEHIND)) / RAD / this.full * DOTS, gs = reach > 1 ? (Math.atan2(up, reach) - GLIDE) / (0.7 * RAD) * DOTS : 0;
    return { out, side, up, loc, gs, miles: out / MILE, angle: reach > 1 ? Math.atan2(up, reach) / RAD : 90, over: out < 0 && out > -this.long && Math.abs(side) < 60 };
  }

  /** Where one begins: a bit to the side, below the path, and on the way to the beam. sec: how long it may take, speed: how fast one gets there. */
  begin(speed, left = true, sec = 100) {
    const out = Math.min(6 * MILE, Math.max(1.5 * MILE, speed * sec)), side = (left ? -1 : 1) * 0.13 * out, hundred = Math.ceil(this.high(0.72 * out) / FOOT / 100) * 100;
    return { ...this.spot(out, side), msl: hundred * FOOT, feet: hundred, way: (this.course + (left ? 25 : -25) + 360) % 360, miles: out / MILE };
  }
}

/** Follows one approach: what happens when, what is said, and how good it was. */
export class Final {
  over = null; // how it ended: 'landed', 'crashed', 'around'
  now = null;
  #was = null;
  #said = new Set();
  #sum = { n: 0, loc: 0, gs: 0, worst: 0 };

  /** call: who flies, say(text, who): 'approach', 'tower', or 'plane' for the voice in the cockpit, turn: how far compasses point to the east here, before(): who lands right before it: { type, miles, number }, or null. */
  constructor(approach, { call, say, turn = 0, report = null, start, before = null }) { Object.assign(this, { approach, call, say, turn, report, start, before }); }

  get place() { return tower(this.approach.field); }
  get name() { return `${this.approach.field.id} ${this.approach.name}`; }
  /** Does this end of the runway have an instrument landing system? */
  get ils() { return (RADIO[this.approach.field.id]?.[8] ?? '').split(' ').includes(this.approach.name); }

  /** The clearance, in the order of the book: position, turn, altitude, clearance (FAA Order JO 7110.65, 5-9-4). */
  clear() {
    const { approach: a, call, start, turn } = this;
    const miles = Math.max(1, Math.round(start.miles + a.long / 2 / MILE)); // to the middle of the airport
    this.say(`${call}, ${miles} ${miles === 1 ? 'MILE' : 'MILES'} FROM THE AIRPORT, FLY HEADING ${three(Math.round((start.way - turn) / 5) * 5)}, MAINTAIN ${start.feet.toLocaleString('en-US')} UNTIL ESTABLISHED ON THE ${this.ils ? 'LOCALIZER' : 'FINAL APPROACH COURSE'}, CLEARED ${this.ils ? 'ILS' : 'RNAV'} RUNWAY ${runway(a.name)} APPROACH.`, 'approach');
  }

  #once(what, f) { if (this.#said.has(what)) return; this.#said.add(what); f(); }

  /** Once per picture. p: { lat, lon, msl }, landed, crashed: what became of it, sink: how fast it comes down, m/s. */
  tick(p, { landed = false, crashed = false, sink = 0, dt = 0 } = {}) {
    if (this.over) return this.now;
    const s = this.now = this.approach.at(p), was = this.#was ?? s, { report } = this, sum = this.#sum;
    this.#was = s;
    if (Math.abs(s.loc) < 1) this.#once('on it', () => { this.caught = true; });
    const { field } = this.approach, call = RADIO[field.id]?.[2];
    if (call && s.miles < 0.86 * this.start.miles && s.miles > 1.6) this.#once('hand', () => this.say(`${this.call}, CONTACT {${this.place} TOWER|TOWER}, ${call}.`, 'approach')); // 2-1-17
    if (s.miles < Math.max(1.2, 0.62 * this.start.miles)) this.#once('tower', () => {
      const w = !report || !report.wind ? 'WIND CALM' : report.from === null ? `WIND VARIABLE AT ${Math.round(report.wind / 0.514444)}` : `WIND ${three(Math.round((report.from - this.turn) / 10) * 10)} AT ${Math.round(report.wind / 0.514444)}`;
      const q = this.before?.();
      this.say(`${this.call}, {${this.place} TOWER|TOWER}, ${q ? `NUMBER ${q.number}, FOLLOW THE ${q.type} ON A ${q.miles} MILE FINAL, ` : ''}RUNWAY ${runway(this.approach.name)}, ${w}, CLEARED TO LAND.`, 'tower'); // the runway first, the clearance last: 3-10-5
    });
    if (this.caught && s.up > MINIMUMS && s.out > 0) { sum.n += dt; sum.loc += Math.abs(s.loc) * dt; sum.gs += Math.abs(s.gs) * dt; }
    if (s.out > 0) for (const [feet, text] of [[1000, 'ONE THOUSAND'], [500, 'FIVE HUNDRED'], [300, 'APPROACHING MINIMUMS'], [200, 'MINIMUMS']]) if (was.up > feet * FOOT && s.up <= feet * FOOT) this.#once(text, () => { this.say(text, 'plane'); if (feet === 200) this.decided = { ...s }; });
    if (crashed) this.over = 'crashed';
    else if (landed) { this.over = s.over ? 'landed' : 'short'; this.touch = { past: -s.out, side: s.side, sink: this.#sink ?? sink }; }
    else if (this.decided && s.up > MINIMUMS + 60 * FOOT) this.over = 'around';
    else if (this.decided && (Math.abs(this.decided.loc) > OFF || Math.abs(this.decided.gs) > OFF)) { this.over = 'around'; this.say(`${this.call}, GO AROUND.`, 'tower'); }
    else if (s.out < -this.approach.long - 600 || Math.abs(s.side) > 6 * MILE || s.out > this.start.miles * MILE + 4000) this.over = 'left';
    if (sink > 0.05) this.#sink = sink;
    return s;
  }

  #sink = null;

  /** How good it was, as two lines: what happened, and how close to the needles it was flown. */
  verdict(feet = (m) => `${Math.round(m / FOOT).toLocaleString('en-US')} FT`) {
    const { n, loc, gs } = this.#sum, dots = (x) => (x / n).toFixed(1), flown = n > 3 ? `On the way down ${dots(loc)} dots beside the middle and ${dots(gs)} off the path, on average. ${Math.max(loc, gs) / n < 0.5 ? 'That is how it is done.' : Math.max(loc, gs) / n < 1 ? 'Good enough for an airline: they get one dot.' : 'One dot is the limit for an airline.'}` : '';
    const t = this.touch, side = t && (Math.abs(t.side) < 1 ? 'right on the centerline' : `${feet(Math.abs(t.side))} ${t.side > 0 ? 'right' : 'left'} of the centerline`);
    return [{ landed: t && `LANDED, ${feet(t.past)} past the threshold, ${side}.`, short: 'DOWN, BUT NOT ON THE RUNWAY.', around: 'GOING AROUND.', crashed: 'THAT WAS NOT A LANDING.', left: 'APPROACH CANCELED.' }[this.over] ?? '', flown];
  }
}
