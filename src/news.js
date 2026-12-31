// The helicopter of the news. When enough blew up somewhere it comes over, circles above the place that burns, and leaves again when nothing happens anymore. Whoever hits it brings it down: it turns around itself, smokes, and lands wherever it is.
// Numbers in, numbers out: where it is counts in meters to the east and north of where it all began, heights over the ellipsoid. planes.js draws it, main.js tells it what happened.
const RAD = Math.PI / 180, G = 9.81, NORTH = 110950;
export const RING = 215, OVER = 135; // meters: how far from the fire it flies its circle, and how high over it
const ENOUGH = 6, AWAY = 2600, FAST = 58, SLOW = 21, BORED = 210; // so many bangs bring it, from how far away, how fast it flies there and around, in m/s, and after so many seconds without another one it goes home
const STANDS = 1.9; // its middle is that high over its wheels
const near = (v, a, b) => (v < a ? a : v > b ? b : v), turn = (from, to) => ((to - from + 540) % 360 + 360) % 360 - 180;

export class News {
  at = null; // { e, n, h, way, speed, climb, bank, spin }, once it is there
  job = 'home'; // 'home', 'come', 'ring', 'leave', 'fall', 'down'
  #zero = null; #fire = null; #heat = 0; #last = -Infinity; #due = Infinity; #floor = -Infinity; #looked = -Infinity; #since = 0; #shy = 0; #tops = new Float64Array(24).fill(-Infinity); #next = 0;

  /** told(what): something worth a word on the radio: 'hello', 'over', 'another', 'close', 'bye', 'hit', 'down'. dice(): 0 to 1. */
  constructor({ told = () => {}, dice = Math.random } = {}) { Object.assign(this, { told, dice }); }

  /** Everything is whole again. It never was there, or it flies home. */
  clear() { this.#heat = 0; this.#due = Infinity; this.#fire = null; if (this.job === 'down' || this.job === 'fall') this.home(); else if (this.at) this.#go('leave'); }
  /** At once: somebody jumped to another place, or wants no planes. */
  home() { this.at = this.#zero = this.#fire = null; this.job = 'home'; this.#heat = 0; this.#due = Infinity; }

  #go(job) { this.job = job; this.#since = 0; }
  #flat({ lat, lon }) { const z = this.#zero; return [(lon - z.lon) * NORTH * 1.0033 * Math.cos(z.lat * RAD), (lat - z.lat) * NORTH]; }
  /** Where it is on Earth. */
  get earth() { const { at } = this, z = this.#zero; return at && { lat: z.lat + at.n / NORTH, lon: z.lon + at.e / (NORTH * 1.0033 * Math.cos(z.lat * RAD)), h: at.h }; }

  /** Something blew up. where: { lat, lon, h }, reach: how far that was felt, in meters. */
  bang(where, now, reach = 10) {
    const { at } = this;
    if (at) { const [e, n] = this.#flat(where); if (this.job !== 'fall' && this.job !== 'down') { if (Math.hypot(e - at.e, n - at.n, where.h - at.h) < 1.3 * reach + 5) { this.hit(); return; } if (Math.hypot(e - at.e, n - at.n) > 9000) return; } }
    if (!this.#zero) this.#zero = { ...where };
    const [e, n] = this.#flat(where), f = this.#fire;
    if (Math.hypot(e, n) > 30000) { this.home(); this.#zero = { ...where }; }
    if (!f || Math.hypot(f.e - e, f.n - n) > 700) { this.#fire = { e, n, h: where.h }; this.#heat = 0; } else { f.e += (e - f.e) * 0.25; f.n += (n - f.n) * 0.25; f.h += (where.h - f.h) * 0.25; } // the hottest place is where the last ones were
    this.#heat += reach > 9 ? 2 : 1;
    if (this.job === 'ring' && now - this.#last > 25) this.told('another');
    this.#last = now;
    if (this.job === 'home' && this.#heat >= ENOUGH && this.#due === Infinity) this.#due = now + 14 + 22 * this.dice();
    if (this.job === 'leave') this.#go('come');
  }

  /** Something flew into it. */
  hit() { if (!this.at || this.job === 'fall' || this.job === 'down') return false; this.#go('fall'); this.at.spin = (this.dice() < 0.5 ? -1 : 1) * 25; this.told('hit'); return true; }

  /** Goes on for dt seconds. floor(lat, lon): how high the highest thing is there, or null. drone: { lat, lon, h }, or null. Gives what planes.js draws, or null. */
  tick(dt, now, { floor = () => null, drone = null } = {}) {
    if (this.job === 'home') {
      if (now < this.#due || !this.#fire) return null;
      if (now - this.#last > 60) { this.#due = Infinity; this.#heat = 0; return null; } // it is over before anybody took off
      const a = 360 * this.dice() * RAD, f = this.#fire;
      this.at = { e: f.e + AWAY * Math.sin(a), n: f.n + AWAY * Math.cos(a), h: f.h + OVER + 60, way: ((a / RAD) + 180) % 360, speed: FAST, climb: 0, bank: 0, spin: 0 };
      this.#due = Infinity; this.#floor = -Infinity; this.#tops.fill(-Infinity);
      this.#go('come');
      this.told('hello');
    }
    const { at } = this, f = this.#fire;
    dt = Math.min(dt, 0.1);
    this.#since += dt;
    if (this.job === 'down') { at.speed = at.climb = 0; at.bank *= Math.exp(-3 * dt); return this.#seen(true); }
    if (now > this.#looked + 0.35) { // the roofs under it, and where it will be in a moment
      this.#looked = now;
      const s = Math.sin(at.way * RAD), c = Math.cos(at.way * RAD), z = this.#zero, spot = (d) => floor(z.lat + (at.n + c * d) / NORTH, z.lon + (at.e + s * d) / (NORTH * 1.0033 * Math.cos(z.lat * RAD)));
      const all = (this.job === 'fall' ? [0] : [0, 2.5 * at.speed, 5 * at.speed]).map(spot).filter((h) => h !== null && h !== undefined);
      this.#floor = all.length ? Math.max(...all) : -Infinity;
      if (f) for (let k = 0; k < 2; k++) { const i = this.#next = (this.#next + 7) % 24, a = i * 15 * RAD, h = floor(z.lat + (f.n + RING * Math.cos(a)) / NORTH, z.lon + (f.e + RING * Math.sin(a)) / (NORTH * 1.0033 * Math.cos(z.lat * RAD))); this.#tops[i] = h ?? -Infinity; } // and those along its whole circle, a few at a time: it takes a while to climb over a tower
    }
    let want = at.way, speed = SLOW, high = at.h, quick = 9;
    if (this.job === 'fall') { // the tail does nothing anymore: it turns, sinks on its own wind, and is caught just above the ground
      const left = this.#floor > -Infinity ? at.h - STANDS - this.#floor : 200;
      at.spin += Math.sign(at.spin) * 60 * dt * (left > 25 ? 1 : 0); at.spin = near(at.spin, -190, 190) * (left < 25 ? Math.exp(-0.7 * dt) : 1);
      at.way = (at.way + at.spin * dt + 360) % 360;
      at.speed += (left > 25 ? 9 - at.speed : -at.speed) * Math.min(1, 0.6 * dt);
      const sink = left > 40 ? -11 : -Math.max(1.4, left * 0.26);
      at.climb += (sink - at.climb) * Math.min(1, 1.4 * dt);
      at.bank = 9 * Math.sin(1.7 * this.#since);
      const [e, n] = this.#drift ??= [Math.sin(at.way * RAD), Math.cos(at.way * RAD)];
      at.e += e * at.speed * dt; at.n += n * at.speed * dt; at.h += at.climb * dt;
      if (this.#floor > -Infinity && at.h <= this.#floor + STANDS + 0.05) { at.h = this.#floor; this.#drift = null; this.#go('down'); this.told('down'); }
      return this.#seen(false);
    }
    if (this.job === 'leave' || !f) { speed = FAST; high = (f?.h ?? at.h - OVER) + OVER + 90; const [e, n] = [Math.sin(at.way * RAD), Math.cos(at.way * RAD)]; if (this.#since > 100 && e * e + n * n) { this.home(); return null; } } else {
      const dx = f.e - at.e, dy = f.n - at.n, far = Math.hypot(dx, dy), to = Math.atan2(dx, dy) / RAD;
      want = to + 90 - Math.atan(2.6 * (far - RING) / RING) / RAD; // far away straight there, and closer to it around it, always with the fire on its left
      speed = near(SLOW + (far - 1.6 * RING) * 0.05, SLOW, FAST);
      high = Math.max(f.h + OVER, Math.max(...this.#tops) + 42);
      if (this.job === 'come' && far < 1.25 * RING) { this.#go('ring'); this.told('over'); }
      if (now - this.#last > BORED && this.job === 'ring') { this.#go('leave'); this.#heat = 0; this.told('bye'); }
    }
    if (drone) { // it does not want to meet a drone
      const [e, n] = this.#flat(drone), d = Math.hypot(e - at.e, n - at.n), up = drone.h - at.h;
      if (d < 70 && Math.abs(up) < 35) { high = Math.max(high, drone.h + 45); quick = 14; if (d < 45 && now > this.#shy) { this.#shy = now + 90; this.told('close'); } }
    }
    high = Math.max(high, this.#floor + 55);
    const off = turn(at.way, want), rate = near(off * 0.55, -quick, quick) * near(26 / Math.max(at.speed, 18), 0.45, 1.2);
    at.rate = (at.rate ?? 0) + (rate - (at.rate ?? 0)) * Math.min(1, 1.6 * dt);
    at.way = (at.way + at.rate * dt + 360) % 360;
    at.bank += (Math.atan(at.speed * at.rate * RAD / G) / RAD - at.bank) * Math.min(1, 2.5 * dt);
    at.speed += near(speed - at.speed, -2.4 * dt, 2.4 * dt);
    at.climb += near(near((high - at.h) * 0.35, -5, 7) - at.climb, -2.2 * dt, 2.2 * dt);
    at.e += Math.sin(at.way * RAD) * at.speed * dt; at.n += Math.cos(at.way * RAD) * at.speed * dt; at.h += at.climb * dt;
    return this.#seen(false);
  }
  #drift = null;

  /** The way planes.js and tags.js know a plane. */
  #seen(down) { const { at } = this, e = this.earth; return { hex: 'a5c911', type: 'AS65', call: 'SKY1', free: true, down, gear: this.job === 'fall', turns: !down || this.#since < 9, speed: at.speed, rate: at.climb, at: { ...e, way: at.way, bank: at.bank, climb: Math.atan2(at.climb, Math.max(12, at.speed)) / RAD } }; }
}
