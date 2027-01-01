// Made-up traffic around the place where somebody flies, for when nobody tells where the real planes are, or because it is more fun: picks the airport, the runway into the wind and the one beside it, lets half an hour go by before anybody looks, and puts
// the planes where the real ones would be (traffic.js), each marked as made up. tracon.js works them. Knows nothing of the screen.
import { RADIO, away } from './sky.js';
import { best, ends } from './approach.js';
import { Tracon } from './tracon.js';
import { NM, RAD } from './wings.js';

const HUGE = new Set('ATL BOS CLT ORD CVG CLE DFW DEN DTW HNL IAH MCI LAS LAX MEM MIA MSP MSY EWR JFK LGA MCO PHL PHX PIT STL SLC SAN SFO SEA TPA BWI DCA IAD'.split(' ')), BEFORE = 1700;
export const BUSY = { quiet: 0.5, normal: 1, push: 1.75 };

/** The airport everything is about: large ones count from farther away. only: it is this one. Gives { field, size }: 3 like Atlanta, 2 with an approach control of its own, 1 with a tower, 0 without anybody, or null. */
export function airport({ fields, spaces }, here, only = null) {
  let one = null;
  for (const field of only ? [only] : fields) {
    if (field.pad || field.private) continue;
    const long = Math.max(0, ...ends(field, 450).map((e) => e.long)), far = Math.hypot(...away(here, { lon: field.at[0], lat: field.at[1] })) / NM, tower = Boolean(RADIO[field.id]?.[0]), kind = (c) => spaces.some((s) => s.class === c && s.id === field.id);
    const size = HUGE.has(field.id) ? 3 : tower && kind('C') ? 2 : tower && long > 900 ? 1 : 0;
    if (!long || far > (size ? 32 : 11)) continue;
    const cost = far - [0, 5, 15, 17][size];
    if (!one || cost < one.cost) one = { field, size, cost };
  }
  return one;
}

/** Which runway one lands on, and from which they take off: into the wind, and on two if there are two beside each other. want: the name of the one somebody has asked for. */
export function runways(field, here, weather, want = null) {
  const end = ends(field).find((e) => e.name === want) ?? best([field], here, weather);
  if (!end) return null;
  const same = ends(field, Math.min(1200, end.long * 0.6)).filter((e) => e.name !== end.name && Math.abs(((e.course - end.course + 540) % 360) - 180) < 4).map((e) => { const [x, y] = away({ lon: end.from[0], lat: end.from[1] }, { lon: e.from[0], lat: e.from[1] }); return { e, apart: Math.abs(x * Math.cos(end.course * RAD) - y * Math.sin(end.course * RAD)) }; }).filter((x) => x.apart > 200).sort((a, b) => b.apart - a.apart);
  return { end, leave: same[0]?.e ?? end };
}

export class MadeUp {
  tracon = null;
  log = []; // what was said last: [{ t, show, pilot: who, or null for the controller }]
  busy = 'normal';
  size = 0;
  #sky = null;
  #check = 0;
  #late = 0; // so many seconds have to go by before anybody looks
  #asked = false;
  #own = null; // { end, sec, in }: the drone flies an approach of its own

  /** sky: see sky.js, speak(part): somebody says it aloud, gives how long that takes, or nothing, taken(): is somebody talking right now, can(text, one): is there a voice for it, prefers(one, list, luck), words(one, text): see radio.js. height(lat, lon): how high the ground really is there, over the ellipsoid. */
  constructor({ sky, speak = null, taken = () => false, can = () => true, prefers = null, words = null, height = null, dice = Math.random }) { this.#sky = sky; Object.assign(this, { speak, taken, can, prefers, words, height, dice }); }

  get on() { return Boolean(this.tracon); }
  get ready() { return this.on && this.#late <= 0; }
  get name() { return this.tracon && this.size ? `${this.tracon.field.id} ${this.tracon.end.name}` : ''; }

  /** The drone flies an approach of its own to that end of a runway, and will be there in so many seconds: from now on everybody lands there, and it is one of them. Nothing: that is over. */
  land(end = null, sec = 0) { this.#own = end && { end, sec, in: false }; if (!end) this.tracon?.dismiss(); this.#check = 0; }
  /** Who is right before it: { type, miles, number }, or null. */
  get before() { return this.ready ? this.tracon.before : null; }

  /** From now on nobody is made up anymore. */
  stop(traffic) { this.tracon = null; this.log.length = 0; this.#check = 0; this.#gone(traffic); }

  /** Those of the last airport are gone. Every controller counts his planes from one, and a new one must not get the name and the trail of an old one. */
  #gone(traffic) { for (const [hex, p] of traffic.planes) if (p.made) traffic.planes.delete(hex); }

  #begin(here, { weather, east, night }) {
    const own = this.#own, at = airport(this.#sky, here, own?.end.field), hour = new Date().getUTCHours(), rules = weather?.rules, ceiling = Math.min(99999, ...(weather?.clouds ?? []).filter(([c, b]) => /BKN|OVC|OVX/.test(c ?? '') && b !== null).map(([, b]) => b)), sees = !(rules === 'IFR' || rules === 'LIFR' || rules === 'MVFR' || ceiling < 3500);
    const wind = weather && weather.from !== null && weather.wind > 0.5 ? { from: weather.from, speed: weather.wind, gust: weather.gust } : null, way = at && runways(at.field, here, weather, own?.end.name);
    if (own) own.in = false;
    this.log.length = 0;
    this.#asked = false;
    if (!way) { // nothing to land on: only those who pass, high up
      const from = [here.lon, here.lat];
      this.size = 0;
      this.tracon = new Tracon({ field: { id: '', at: from, high: 0, runways: [] }, end: { from, to: from, course: 0, long: 1000, name: '36' }, wind, names: { name: '', tower: '', center: '', freq: {} }, size: 0, rate: 0, dice: this.dice });
    } else {
      const { field, size } = at, [tower = '', approach = '', f1 = '', f2 = '', ground = '', f3 = '', center = '', f4 = '', ils = '', right = ''] = RADIO[field.id] ?? [], one = way.leave === way.end, many = Math.min(one ? 15 : 24, [2.5, 4, 9, one ? 13 : 20][size] * BUSY[this.busy] * (night > 0.6 ? 0.45 : 1)); // one runway takes so many, and no more
      this.size = size;
      this.tracon = new Tracon({ field, ...way, wind, east, size, rate: many, visual: sees, night: night > 0.6, hour, altimeter: String(Math.round((weather?.pressure ?? 1013.25) * 2.953)).padStart(4, '0'), dice: this.dice, pattern: [2, 2, 1, 0][size], right: right.split(' ').includes(way.end.name), ils: ils.split(' ').includes(way.end.name),
        names: { name: approach || tower, tower, center, freq: { tower: f1, approach: f2, ground, departure: f3 || f2, center: f4 } } });
    }
    Object.assign(this.tracon, { prefers: this.prefers, words: this.words });
    this.#late = BEFORE;
  }

  /** Once per picture. here: { lat, lon }, around: { weather, east, night, sea, drone: { lat, lon, msl, vel: [east, north, up], down, landed } or null }. now: the clock of `traffic`, in seconds. */
  tick(dt, here, around, traffic, now) {
    if (now > this.#check && this.#sky.version) {
      this.#check = now + 6;
      const w = this.tracon, own = this.#own, at = airport(this.#sky, here, own?.end.field);
      if (!w || (own && !own.in && (w.field.id !== own.end.field.id || w.end.name !== own.end.name)) || (at ? at.field.id !== w.field.id && Math.hypot(...away(here, w.home)) > 14 * NM : Math.hypot(...away(here, w.home)) > 25 * NM)) { this.#begin(here, around); this.#gone(traffic); }
    }
    const w = this.tracon;
    if (!w) return;
    const own = this.#own, wants = own && !own.in && w.field.id === own.end.field.id;
    if (this.#late > 0 || wants) { // a few of them in every picture, so that nobody notices
      const t0 = performance.now(), out = wants && around.drone ? w.final.at(...w.to(around.drone)).out : undefined, fits = () => this.#late <= 0 && (!wants || w.gap(own.sec, out) || this.#late < -900); // and if somebody wants to land, too, until there is a gap
      Object.assign(w, { speak: null, taken: () => false });
      while (!fits() && performance.now() - t0 < 2.2) { w.step(1); this.#late--; }
      if (!fits()) return;
      if (wants) { w.admit(); own.in = true; }
      this.#late = 0;
      w.speak = (part) => this.#said(part);
      w.taken = this.taken;
    }
    if (!this.#asked && this.height && w.end.name && this.size + w.pattern > 0 && Math.hypot(...away(here, w.home)) < 9 * NM) this.#level(w, around.sea);
    const { drone } = around;
    w.step(Math.min(1, dt), drone ? { ...Object.fromEntries(['e', 'n'].map((k, i) => [k, w.to(drone)[i]])), h: drone.msl, vel: drone.vel, down: drone.down, landed: drone.landed } : null);
    this.#show(w, traffic, around.sea, now);
  }

  /** Somebody who is not part of the traffic has something to say, and waits until it is their turn. parts: as in Talk of tracon.js. Gives whether there is a controller who listens. */
  hear(parts) { if (!this.ready || !this.size) return false; this.tracon.talk.ask(null, () => parts, 2); return true; }

  /** Something happened that somebody up there may have seen. Gives whether they talk about it. */
  gossip(what) { return this.ready && this.size > 0 && this.tracon.gossip(what, (text, p) => this.can(text, p?.one ?? null)); }

  #said(part) {
    if (!this.size) return null; // nobody listens where there is no tower
    this.log.push({ t: this.tracon.t, show: part.show.replace(/\{([^|{}]*)[^{}]*\}/g, '$1'), pilot: part.p?.one.call ?? null });
    if (this.log.length > 24) this.log.shift();
    return this.speak?.(part) ?? null;
  }

  /** The runway's real height: the list of the FAA and Google's picture do not always agree. */
  async #level(w, sea) {
    this.#asked = true;
    const spot = w.back(...w.final.spot(-300)), h = await this.height(spot.lat, spot.lon).catch(() => null);
    if (h !== null && w === this.tracon && Math.abs(h - sea - w.field.high) < 40) w.level(h - sea);
  }

  /** One of them was shot down. */
  lose(hex) { this.tracon?.lose(hex); }

  #show(w, traffic, sea, now) {
    const seen = new Set();
    for (const p of w.planes) {
      if (p === w.guest) continue;
      let q = traffic.planes.get(p.id);
      seen.add(p.id);
      if (!q) traffic.planes.set(p.id, q = { hex: p.id, made: true, call: p.one.call, type: p.type, size: null, army: Boolean(p.one.army), squawk: p.vfr ? '1200' : p.squawk, trouble: false, off: [0, 0, 0], trail: [], dot: -Infinity, turn: 0 });
      const h = p.h + sea;
      Object.assign(q, { t: now, ...w.back(p.e, p.n), h, high: h, baro: p.h, down: p.down, speed: p.gs, rate: p.down ? 0 : p.up, way: p.way });
      q.at = { lat: q.lat, lon: q.lon, h, way: p.heading, track: p.way, bank: p.down ? 0 : p.bank, climb: p.gs > 5 && !p.down ? Math.atan2(p.up, p.gs) / RAD : 0 };
    }
    for (const [hex, q] of traffic.planes) if (q.made && !seen.has(hex)) traffic.planes.delete(hex);
    traffic.heard = now;
  }
}
