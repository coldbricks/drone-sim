// One instrument approach from beginning to end: takes the drone to where it begins, brings the clouds and the lights, asks for the runway's real height, follows how it goes (approach.js), and flies it by itself if one only wants to watch.
import { Vector3 } from 'three';
import { Approach, Final, MINIMUMS, best, ends, three } from './approach.js';
import { Beacons, lamps } from './beacons.js';
import { declination } from './magnet.js';
import { needles } from './needles.js';
import { plain } from './phrases.js';
import { Soup } from './soup.js';

const RAD = Math.PI / 180, STORE = 'drone_landing', _v = new Vector3();

/** What the sticks have to do so that the needles stay in the middle. s: Approach.at(), d: { speed, way: its nose (degrees), sink, most: its fastest }, course: degrees. The answer: { yaw, pitch, throttle, roll }, -1 to 1. */
export function steer(s, { speed, way, slip = 0, sink, most, down }, course, caught) {
  const turn = (a) => ((a + 540) % 360) - 180, fast = Math.min(62, (most < 25 ? 0.95 : 0.82) * most), near = Math.max(0, s.out + 250), close = s.up < 25;
  const want = close ? Math.max(0, Math.min(fast, (s.out + 300) / 6)) : Math.min(fast, 8 + near / 7); // it slows down for the runway, and hovers onto it
  const to = caught ? turn(course - Math.max(-30, Math.min(30, s.loc * 9 + s.side * (close ? 0.6 : 0.03)))) : null, sinks = s.gs > -0.35 || s.up < 60 || s.out < 0 ? (s.out < 0 || s.up < 8 ? Math.min(1.1, 0.35 + s.up * 0.25) : speed * Math.tan(3 * RAD) * (1 + s.gs * 0.7)) : 0;
  const c = (v) => Math.max(-1, Math.min(1, v));
  return { yaw: to === null ? 0 : c(turn(to - way) / 22), roll: c(-slip * 0.12), pitch: c(0.62 * want / Math.max(1, most) + (want - speed) * 0.09), throttle: c(-Math.sign(sinks) * 0.9 * (Math.abs(sinks) / Math.max(1, down)) ** 0.7 + (sink - sinks) * 0.16) };
}

export class Landing {
  final = null;
  clouds = true; // down to 200 feet
  auto = false;
  busy = false;
  #run = 0; // counts up whenever one is over
  #news = false;
  #origin = null; // the scene moves its middle along on a long way, and then everything here has another place in it
  #pin = new Vector3(); // where the threshold was in it
  #seen = null;

  /** go(area): takes everybody there, speak(text, who), tell(text, level, seconds), relight(gray), see soup.js, free(): ends every other game, sport(): for slow drones, or it takes all day. */
  constructor({ world, scene, light, air, skies, drone, call, go, speak, tell, relight, free, sport, nice }) {
    Object.assign(this, { world, light, skies, drone, call, go, speak, tell, free, sport, nice, soup: new Soup({ scene, light, air, relight }), beacons: new Beacons(light) });
    scene.add(this.beacons);
    try { const k = JSON.parse(localStorage.getItem(STORE) ?? '{}'); this.clouds = k.clouds ?? true; this.auto = k.auto ?? false; } catch { /* then as usual */ }
  }

  get on() { return Boolean(this.final); }
  /** Whether nothing can be seen but white right now. */
  get blind() { return Boolean(this.soup.now) && this.light.uniforms.airClouds.value > 0.6; }
  turn(what) { this[what] = !this[what]; localStorage.setItem(STORE, JSON.stringify({ clouds: this.clouds, auto: this.auto })); if (what === 'clouds' && this.on) this.#weather(); }

  /** Which runways there are at the closest real airport, the one into the wind first. */
  choices(here) {
    const first = best(this.skies.sky.fields, here, this.skies.weather);
    return first ? [first, ...ends(first.field).filter((e) => e.name !== first.name)] : [];
  }

  /** From a button: the same one again, or another. */
  start(end) { this.free(); if (this.drone.gear.h < 25) this.sport(); return this.fly(end); }

  /** Begins. end: one of the choices, or none for the best one. */
  async fly(end = this.choices(this.world.toEarth(this.drone.pos))[0]) {
    if (!end) { this.tell('There is no airport with a real runway around here.', 'warn', 5); return; }
    if (this.busy) return;
    this.stop(false);
    const run = this.#run;
    this.busy = true;
    try {
      const sea = this.skies.sky.sea ?? 0, a = new Approach(end), start = a.begin(Math.min(130, this.drone.gear.h * 0.8)), spot = { lat: start.lat, lon: start.lon, h: start.msl + sea, heading: start.way, gimbal: -4 };
      const area = { name: `${end.field.id} RUNWAY ${end.name}`, lat: start.lat, lon: start.lon, start: spot, rings: [], models: [], layers: [], landing: true, story: `${end.field.name}. ${start.miles.toFixed(1)} miles out.` };
      if (!await this.go(area) || run !== this.#run) return; // the pilot is somewhere else by now, or it is not there
      Object.assign(this, { end, outset: start, sea });
      this.#begin(a);
    } finally { this.busy = false; }
  }

  #begin(a) {
    const { outset: start, end, skies: { weather } } = this;
    this.final = new Final(a, { call: this.call, say: (text, who) => this.#say(text, who), turn: declination(start.lat, start.lon, start.msl), report: weather, start, before: () => this.skies.made?.before ?? null });
    const most = this.drone.gear.h, fast = Math.min(62, (most < 25 ? 0.95 : 0.82) * most);
    this.skies.made?.land(end, start.miles * 1852 / (0.85 * fast) + 22); // where the traffic is made up, it is one of them now
    this.#news = false;
    this.#seen = null;
    this.#weather();
    this.#lights();
    this.final.clear();
    this.#ask(a, this.final);
    return end;
  }

  /** The runway's real height, from Google's picture of it. Until that is there, the one from the FAA's list has to do. */
  async #ask(a, final) {
    const heights = [];
    for (const out of [-290, -a.long + 150]) { const p = a.spot(out); heights.push(await this.world.surface(p.lat, p.lon).catch(() => null)); if (this.final !== final) return; }
    const [near, far] = heights;
    if (near === null || Math.abs(near - this.sea - this.end.field.high) > 40) return;
    a.ground = near - this.sea;
    this.rise = far === null || Math.abs(far - near) > 40 ? 0 : (far - near) / (a.long - 440); // most runways are not quite level
    this.#lights();
    if (this.soup.now) this.#weather(true);
  }

  /** How high the runway lies over the ellipsoid, so far before its threshold (minus: past it). */
  #floor(out) { const a = this.final.approach; return a.ground + this.sea + (this.rise ?? 0) * (Math.min(0, out) * -1 - 290) * (out < 0 ? 1 : 0); }

  #lights() {
    const a = this.final.approach, wide = this.end.field.runways.find((r) => r.name.includes(a.name)).wide;
    this.beacons.set(lamps(a.long, wide), (l) => { const p = a.spot(l.out, l.side); return this.world.toWorld(p.lat, p.lon, this.#floor(l.out) + 0.9, _v); });
  }

  #weather(moved = false) {
    const a = this.final?.approach;
    if (!a || !this.clouds) { this.soup.set(null); return; }
    const p = a.spot(0), y = this.world.toWorld(p.lat, p.lon, a.ground + this.sea, _v).y, top = Math.max(110, Math.min(330, this.outset.msl - a.ground - 45));
    const layer = { base: y + MINIMUMS + 7, top: y + top, sees: 800 };
    if (moved && this.soup.now) { this.soup.shift(_v.x - this.#pin.x, _v.z - this.#pin.z); Object.assign(this.soup.now, layer); } else this.soup.set(layer);
    this.#pin.copy(_v);
  }

  /** Back to the start of the same one. */
  again() { if (this.on) this.#begin(new Approach(this.end, this.final.approach.ground)); }

  stop(tell = true) {
    this.#run++; // one that is still loading does not begin anymore
    if (!this.on && !this.soup.now) return;
    this.final = null;
    this.skies.made?.land();
    this.rise = 0;
    this.beacons.visible = false;
    this.soup.set(null);
    if (tell) this.tell('Approach canceled. The sky is clear again.', '', 3);
  }

  #say(text, who) { if (who !== 'plane') this.tell(plain(text), 'warn', 11); this.speak(text, who); }

  /** Once per picture, when everybody knows where the eye is. */
  tick(dt, { eye, now, dot, sun }) {
    if (this.world.origin !== this.#origin && this.on && !this.busy) { this.#origin = this.world.origin; this.#lights(); if (this.soup.now) this.#weather(true); }
    this.soup.tick(dt, eye, dot);
    if (this.beacons.visible) this.beacons.tick(now, dot, this.soup.now ? 0 : sun);
    const { final, drone, world } = this;
    if (!final || this.busy) return;
    const p = world.toEarth(drone.pos), s = final.tick({ lat: p.lat, lon: p.lon, msl: p.h - this.sea }, { dt, landed: drone.landed, crashed: Boolean(drone.crashed), sink: -drone.vel.y });
    this.#seen = s;
    final.report = this.skies.weather ?? final.report; // it comes a moment after one is there
    if (final.over && !this.#news) {
      this.#news = true;
      const [what, how] = final.verdict();
      if (final.over === 'landed') this.nice?.(); else this.skies.made?.land();
      this.tell(`${what} ${how}`, final.over === 'landed' ? 'good' : final.over === 'crashed' ? 'bad' : '', 12);
      if (final.over === 'left') this.stop(false);
    }
  }

  /** What the sticks do, if it flies by itself. Whoever moves a stick has it. */
  hands(st) {
    const { final, drone } = this;
    if (!this.auto || !final || final.over || drone.landed || drone.crashed || Math.max(Math.abs(st.pitch), Math.abs(st.roll), Math.abs(st.throttle), Math.abs(st.yaw)) > 0.12 || !this.#seen) return st;
    const way = drone.yaw / RAD, slip = drone.vel.x * Math.cos(drone.yaw) + drone.vel.z * Math.sin(drone.yaw), speed = drone.vel.x * Math.sin(drone.yaw) - drone.vel.z * Math.cos(drone.yaw);
    return { ...st, ...steer(this.#seen, { speed, way, slip, sink: -drone.vel.y, most: drone.gear.h, down: drone.gear.down }, final.approach.course, final.caught) };
  }

  /** What is on the scales, as text: so that it is only drawn when it changed. */
  get key() { const s = this.#seen; return s && this.final ? `${s.loc.toFixed(2)} ${s.gs.toFixed(2)} ${s.miles.toFixed(1)} ${this.auto} ${this.final.over} ${Boolean(this.final.decided)} ${this.final.caught}` : ''; }

  draw(c, w, { look, high, above = false }) {
    const { final } = this, s = this.#seen;
    if (!final || !s) return;
    needles(c, w, { ...s, long: final.approach.long }, { name: final.name, course: three(final.approach.course - final.turn), ground: final.approach.ground, look, high, above, auto: this.auto, over: final.over, decided: Boolean(final.decided), caught: final.caught });
  }
}
