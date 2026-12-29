// ANIMAL RESCUE: an animal is lost on a field at night, and there is one battery to find it with the heat camera. Only the rules are in here: who is lost and where, how
// the animals behave, what counts as found. No screen and no map, so it can be tested on its own. x east, z south, meters from the middle of the field.
export const BATTERY = 30 * 60, WRONG = 60, CRASHED = 120, CLOSE = 90, HINTS = [10 * 60, 20 * 60]; // seconds, what the wrong animal costs, and a crash, from how far away one can tell what it is, when somebody calls with a hint
export const MEDALS = [['GOLD', 6 * 60], ['SILVER', 13 * 60], ['BRONZE', BATTERY]];

/** kind: see animals.js. reach: how far from the middle it may be. from: on which side of the field one starts, in degrees. others: who else is out there. snow: how hard it falls, 0 to 1. */
export const MISSIONS = [
  { id: 'bella', name: 'BELLA', kind: 'husky', what: 'a husky', her: 'she', place: 'Five Rivers meadow, Delmar NY', at: { lat: 42.6134, lon: -73.8873 }, reach: 260, snow: 0.35, others: { deer: 4, fox: 1 }, story: 'She slipped her collar at dusk. She is white and gray, and tonight so is everything else.' },
  { id: 'ollie', name: 'OLLIE', kind: 'retriever', what: 'a golden retriever', her: 'he', place: 'Great Lawn, Central Park, New York', at: { lat: 40.7815, lon: -73.9666 }, reach: 280, snow: 0.6, others: { raccoon: 5, coyote: 1 }, story: 'A snowplow scared him, and he ran into the park. There are raccoons in there, and a coyote.' },
  { id: 'maple', name: 'MAPLE', kind: 'calf', what: 'a calf, two days old', her: 'she', place: 'Saratoga Battlefield, Stillwater NY', at: { lat: 43.0038, lon: -73.6439 }, reach: 300, snow: 0.25, others: { cow: 6, deer: 3 }, story: 'She got through the fence, and it is getting cold. The herd is out there, too. She is the small one.' },
  { id: 'pepper', name: 'PEPPER', kind: 'cat', what: 'a cat', her: 'she', place: 'Albany Pine Bush', at: { lat: 42.7190, lon: -73.8685 }, reach: 200, snow: 0, others: { rabbit: 5, fox: 2, deer: 2 }, story: 'She jumped out of the car at the trailhead. She is small, and she does not come when one calls.' },
  { id: 'duke', name: 'DUKE', kind: 'horse', what: 'an old horse', her: 'he', place: 'Valley Forge, Pennsylvania', at: { lat: 40.1002, lon: -75.4430 }, from: 311, reach: 420, snow: 1, others: { deer: 6, coyote: 2, fox: 1 }, story: 'He walked off in a snowstorm and keeps on walking. It is a very large field, and one sees little.' },
];

/** How they are. rest: how much of the time they lie down. walk, run: m/s. shy: how close the drone may come, in meters, before they run. size: length of the body in meters. herd: they stay together. */
export const KINDS = {
  husky: { name: 'HUSKY', rest: 0.7, walk: 1.1, run: 7, shy: 13, size: 1.0 }, retriever: { name: 'GOLDEN RETRIEVER', rest: 0.6, walk: 1.2, run: 7, shy: 12, size: 1.0 }, coyote: { name: 'COYOTE', rest: 0.15, walk: 1.7, run: 9, shy: 26, size: 0.95 },
  fox: { name: 'FOX', rest: 0.2, walk: 1.6, run: 8, shy: 22, size: 0.7 }, cat: { name: 'CAT', rest: 0.75, walk: 0.7, run: 7, shy: 11, size: 0.48 }, raccoon: { name: 'RACCOON', rest: 0.3, walk: 0.6, run: 3.5, shy: 14, size: 0.6 }, rabbit: { name: 'RABBIT', rest: 0.6, walk: 0.8, run: 8, shy: 15, size: 0.36 },
  deer: { name: 'DEER', rest: 0.45, walk: 0.8, run: 11, shy: 30, size: 1.5, herd: true }, cow: { name: 'COW', rest: 0.5, walk: 0.6, run: 4, shy: 12, size: 2.1, herd: true }, calf: { name: 'CALF', rest: 0.75, walk: 0.7, run: 4, shy: 10, size: 1.05 }, horse: { name: 'HORSE', rest: 0, walk: 1.2, run: 10, shy: 18, size: 2.2 },
};

/** Which way that is: x east, z south. */
export const compass = (x, z) => ['NORTH', 'NORTHEAST', 'EAST', 'SOUTHEAST', 'SOUTH', 'SOUTHWEST', 'WEST', 'NORTHWEST'][(Math.round(Math.atan2(x, -z) / (Math.PI / 4)) + 8) % 8];

/** Chance, but the same every time for the same number. */
export function dice(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Heights as seen from above, turned into what an animal needs to know. px: n x n heights in meters or 0 for nothing, the first row at the south end; half: from the middle to the rim. */
export class Field {
  constructor(px, n, half) {
    Object.assign(this, { px, n, half, cell: 2 * half / n });
    // the bare ground: the lowest within some meters, and that evened out
    const r = Math.max(1, Math.round(9 / this.cell)), low = Float32Array.from(px, (v) => (v > 0 ? v : Infinity)), pass = (from, step, line) => { const out = new Float32Array(n * n); for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { let m = Infinity; for (let k = Math.max(0, b - r); k <= Math.min(n - 1, b + r); k++) { const v = from[a * line + k * step]; if (v < m) m = v; } out[a * line + b * step] = m; } return out; };
    const least = pass(pass(low, 1, n), n, 1), mean = (from, step, line) => { const out = new Float32Array(n * n); for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { let s = 0, c = 0; for (let k = Math.max(0, b - r); k <= Math.min(n - 1, b + r); k++) { const v = from[a * line + k * step]; if (v < Infinity) { s += v; c++; } } out[a * line + b * step] = c ? s / c : Infinity; } return out; };
    this.bare = mean(mean(least, 1, n), n, 1);
  }

  #at(x, z) { const i = Math.floor((x + this.half) / this.cell), j = this.n - 1 - Math.floor((z + this.half) / this.cell); return i < 0 || j < 0 || i >= this.n || j >= this.n ? -1 : j * this.n + i; }

  /** How high the ground is there, or null. */
  high(x, z) { const o = this.#at(x, z); return o < 0 || !(this.px[o] > 0) ? null : this.px[o]; }

  /** The bare ground there, also under a tree. */
  floor(x, z) { const o = this.#at(x, z), h = o < 0 ? 0 : this.bare[o]; return h > 0 && h < Infinity ? h : 5000; }

  /** Nothing over it: no tree, no house, no water with holes in it. room: this many meters around it, too. */
  open(x, z, room = 1.5) {
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = this.#at(x + a * room, z + b * room); if (o < 0 || !(this.px[o] > 0) || this.px[o] - this.bare[o] > 1.6 + 0.12 * this.cell) return false; }
    return true;
  }

  /** How much of the ground around a spot is open, 0 to 1: a meadow, or a gap between trees. */
  wide(x, z, r = 14) { let n = 0; for (let k = 0; k < 16; k++) { const a = k * 2.399963, d = r * Math.sqrt((k + 0.5) / 16); if (this.open(x + d * Math.cos(a), z + d * Math.sin(a), 0.5)) n++; } return n / 16; }

  /** A spot on open ground. far: from and to, away from [x, z]. */
  spot(roll, [x0, z0], [near, far], good = () => true) {
    for (let i = 0; i < 600; i++) { const a = 2 * Math.PI * roll(), r = Math.sqrt(near * near + (far * far - near * near) * roll()), x = x0 + r * Math.cos(a), z = z0 + r * Math.sin(a); if (Math.hypot(x, z) < this.half - 8 && this.open(x, z) && this.wide(x, z) > (i < 300 ? 0.6 : 0.3) && good(x, z)) return [x, z]; }
    return null;
  }
}

/** One animal: where it is, which way it looks (radians clockwise from north), and what it does: lie, stand, walk or run. */
class Animal {
  heading = 0; act = 'stand'; until = 0; to = null; speed = 0; marked = false;
  constructor(kind, x, z, lost) { Object.assign(this, { kind, x, z, lost, ...{ is: KINDS[kind] } }); }
}

export class Rescue {
  left = BATTERY; time = 0; state = 'search'; marks = 0; lostAt = null; // state: search, found, empty
  hint = null;
  #hints = 0;

  /** field: a Field. start: where the drone takes off, [x, z]. */
  constructor(mission, field, start, seed = Date.now()) {
    Object.assign(this, { mission, field, start });
    const roll = this.roll = dice(seed), { reach, kind, others } = mission, all = this.animals = [];
    const free = (x, z) => !all.some((a) => Math.hypot(a.x - x, a.z - z) < 35);
    const place = (what, lost, at, range) => { const p = field.spot(roll, at, range, lost ? undefined : free) ?? field.spot(roll, at, range) ?? [at[0], at[1]], a = new Animal(what, ...p, lost); a.heading = 2 * Math.PI * roll(); all.push(a); this.#next(a, true); return a; };
    // not right at the start, or it would be over at once
    let one = null;
    for (let i = 0; i < 40; i++) { const p = field.spot(roll, [0, 0], [0, reach]); if (p && (!one || Math.hypot(p[0] - start[0], p[1] - start[1]) > 0.75 * reach)) { one = p; if (Math.hypot(p[0] - start[0], p[1] - start[1]) > 0.75 * reach) break; } }
    const lost = new Animal(kind, ...(one ?? [0, 0]), true);
    lost.heading = 2 * Math.PI * roll();
    all.push(lost);
    this.lost = lost;
    this.#next(lost, true);
    for (const [what, n] of Object.entries(others)) {
      let first = null;
      for (let i = 0; i < n; i++) if (KINDS[what].herd && first) { const p = field.spot(roll, [first.x, first.z], [4, 26]) ?? [first.x + 5, first.z]; const a = new Animal(what, ...p, false); a.heading = 2 * Math.PI * roll(); a.lead = first; all.push(a); this.#next(a, true); } else first = place(what, false, [0, 0], [0, reach]);
    }
  }

  /** What it does next. */
  #next(a, now = false) {
    const { roll } = this, { rest } = a.is, k = roll();
    if (k < rest) { a.act = 'lie'; a.until = this.time + (now ? 0 : 25) + 30 + 150 * roll(); return; }
    if (k < rest + (1 - rest) * 0.45 && a.kind !== 'horse') { a.act = 'stand'; a.until = this.time + 8 + 30 * roll(); return; }
    this.#go(a, 'walk', 12, 50);
  }

  /** Off to somewhere else. away: from which spot. */
  #go(a, act, near, far, away = null) {
    const { roll, field, mission } = this, home = a.lead ?? { x: 0, z: 0 }, most = a.lead ? 30 : mission.reach;
    for (let i = 0; i < 24; i++) {
      const w = away ? Math.atan2(a.x - away.x, -(a.z - away.z)) + (roll() - 0.5) * (1 + i * 0.12) : 2 * Math.PI * roll(), d = near + (far - near) * roll(), x = a.x + d * Math.sin(w), z = a.z - d * Math.cos(w);
      if (!field.open(x, z) || (!away && Math.hypot(x - home.x, z - home.z) > most) || Math.hypot(x, z) > mission.reach * 1.15) continue;
      if (![0.25, 0.5, 0.75].every((s) => field.open(a.x + (x - a.x) * s, a.z + (z - a.z) * s, 0.6))) continue;
      a.act = act; a.to = [x, z]; a.until = this.time + d / a.is[act] + 4;
      return true;
    }
    a.act = 'stand'; a.until = this.time + 5;
    return false;
  }

  /** drone: { x, z, up }: up is how high it flies over the ground. Time only counts while it flies. */
  tick(dt, drone, flying = true) {
    if (this.state === 'search' && flying) {
      this.time += dt;
      this.left -= dt;
      if (this.left <= 0) { this.left = 0; this.state = 'empty'; }
      if (this.#hints < HINTS.length && this.time > HINTS[this.#hints]) { this.#hints++; this.hint = this.where(); }
    } else this.time += dt; // they go on, but the clock of the search stands
    for (const a of this.animals) {
      const shy = a.is.shy * (a.act === 'lie' ? 0.8 : 1), d = Math.hypot(a.x - drone.x, a.z - drone.z, drone.up);
      if (this.state === 'search' && flying && a.act !== 'run' && d < shy) { this.#go(a, 'run', 30, 75, drone); if (a.lead === undefined && a.is.herd) for (const b of this.animals) if (b.lead === a) this.#go(b, 'run', 30, 75, drone); }
      if (this.time > a.until) this.#next(a);
      const want = a.act === 'walk' ? a.is.walk : a.act === 'run' ? a.is.run : 0;
      a.speed += (want - a.speed) * (1 - Math.exp(-dt / 0.35));
      if (a.to && want) {
        const dx = a.to[0] - a.x, dz = a.to[1] - a.z, far = Math.hypot(dx, dz), aim = Math.atan2(dx, -dz), off = Math.atan2(Math.sin(aim - a.heading), Math.cos(aim - a.heading));
        a.heading += off * (1 - Math.exp(-dt / (a.act === 'run' ? 0.12 : 0.4)));
        if (far < 0.6) { a.to = null; a.until = 0; }
      }
      if (a.speed > 0.02) { a.x += Math.sin(a.heading) * a.speed * dt; a.z -= Math.cos(a.heading) * a.speed * dt; }
    }
  }

  /** What somebody saw or heard: roughly where. */
  where() { return Math.hypot(this.lost.x, this.lost.z) < 0.25 * this.mission.reach ? 'MIDDLE' : compass(this.lost.x, this.lost.z); }

  /** Something went wrong, and that takes time. */
  lose(seconds) { this.left = Math.max(0, this.left - seconds); if (!this.left && this.state === 'search') this.state = 'empty'; }

  /** The shutter: which animal is at the cross? off(a): how far it is from the cross, in degrees, and far(a): from the camera in meters; null when something stands in between. Gives { what, animal }: found, wrong, again (that one was seen already), far or nothing. */
  mark(off, far) {
    if (this.state !== 'search') return null;
    let best = null, least = Infinity;
    for (const a of this.animals) { const o = off(a); if (o === null) continue; const room = Math.max(1.6, Math.atan(0.8 * a.is.size / far(a)) * 180 / Math.PI); if (o < room && o < least) { least = o; best = a; } }
    if (!best) return { what: 'nothing' };
    if (far(best) > CLOSE) return { what: 'far', animal: best };
    if (best.marked) return { what: 'again', animal: best };
    if (!best.lost) { best.marked = true; this.marks++; this.lose(WRONG); return { what: 'wrong', animal: best }; }
    this.state = 'found';
    best.act = 'stand'; best.to = null; best.until = this.time + 1e9;
    this.took = BATTERY - this.left;
    return { what: 'found', animal: best };
  }

  get medal() { return this.state === 'found' ? MEDALS.find(([, t]) => this.took <= t)[0] : null; }
}

/** Which parts of the field the camera has looked at: a grid over all of it, 0 to 1 how well. */
export class Seen {
  constructor(reach, n = 56) { Object.assign(this, { reach, n, cell: 2 * reach / n }); this.how = new Float32Array(n * n); }

  /** sees(x, z, number of the spot): how well it is in the picture right now, 0 to 1. True when something is new. */
  look(sees) {
    const { n, cell, reach, how } = this;
    let fresh = false;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * cell - reach, z = (j + 0.5) * cell - reach; if (Math.hypot(x, z) > reach) continue; const o = j * n + i, s = sees(x, z, o); if (s > how[o] + 0.02) { how[o] = s; fresh = true; } }
    return fresh;
  }

  /** How much of it was searched well enough. */
  get part() { let n = 0, all = 0; for (let j = 0; j < this.n; j++) for (let i = 0; i < this.n; i++) { if (Math.hypot((i + 0.5) * this.cell - this.reach, (j + 0.5) * this.cell - this.reach) > this.reach) continue; all++; if (this.how[j * this.n + i] > 0.25) n++; } return n / all; }
}
