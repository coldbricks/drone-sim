// The sky over the place, all of it together: who flies there right now (traffic.js, planes.js, tags.js), whose air it is (sky.js, walls.js), who complains about it (radio.js), and what the weather report says. main.js tells it once per picture where the
// drone is, and has it laid over the picture at the end.
import { plain as words } from './phrases.js';
import { Vector3 } from 'three';
import { FOOT, Sky, Watch, away, brasher, town } from './sky.js';
import { Traffic, advisory, alert, conflict } from './traffic.js';
import { MadeUp } from './made.js';
import { Planes } from './planes.js';
import { COLORS, Walls } from './walls.js';
import { Letters } from './letters.js';
import { declination } from './magnet.js';
import { Places, STYLES, lines } from './tags.js';

export const CALL = 'COLDBRICKS 1';
const STORE = 'drone_sky', EVERY = 2.5, REPORT = 300, SEEN = 60000, _v = new Vector3(), _w = new Vector3();
/** Whose voices one hears on the radio: everybody's, only what is said to the drone, or nobody's. */
export const LISTEN = { all: 'EVERYBODY', mine: 'ONLY WHAT IS FOR YOU', off: 'OFF' };
const USUAL = { planes: true, from: 'lol', busy: 'normal', listen: 'all', tags: 'radar', space: true, grid: false, watch: true };
const hex = (css, name, or) => { const v = css(name).trim(); return /^#[0-9a-f]{6}$/i.test(v) ? v : or; };

const after = (list, one) => list[(list.indexOf(one) + 1) % list.length];

export class Skies {
  traffic = new Traffic();
  watch = null;
  weather = null;
  east = 0; // how far compasses point to the east of north here, in degrees
  #turned = null;
  cleared = false; // somebody asked first, and may be there
  danger = null; // the plane that comes too close
  lost = null; // why there are no planes, if there are none
  wants = false; // somebody else needs the planes, too: the scope
  extra = []; // planes that nobody on the radio knows of: the one that drops bombs
  from = ''; // who told of the planes: 'lol', 'fi', 'own', somebody's own receiver, or 'sim': nobody, they are made up
  again = 0; // when the service that has had enough of us can be asked again, as Date.now()
  #places = new Places();
  #next = -Infinity;
  #wait = EVERY;
  #asking = false;
  #report = -Infinity;
  #told = new Map();
  #looked = -Infinity;

  /** ask(what, lat, lon): the server. told: { say(text, level, seconds), voice(text), alarm() }. store: where the switches are kept. */
  constructor({ world, light, finish, depth, ask, told, store = localStorage }) {
    let kept = {};
    try { kept = JSON.parse(store.getItem(STORE) ?? '{}'); } catch { /* then as usual */ }
    if (!(kept?.listen in LISTEN)) kept = { ...kept, listen: kept?.listen === false ? 'mine' : 'all' }; // it was only on or off before
    Object.assign(this, { world, ask, told, store, set: { ...USUAL, ...kept } });
    this.sky = new Sky((lat, lon) => ask('sky', lat, lon));
    this.watch = new Watch(this.sky);
    this.made = new MadeUp({ sky: this.sky, speak: (part) => (this.set.listen === 'all' ? told.radio?.(part) ?? null : null), taken: () => told.taken?.() ?? false, can: (text, one) => told.can?.(text, one) ?? true, prefers: (one, list, luck) => told.prefers?.(one, list, luck), words: (one, text) => told.words?.(one, text) ?? text, height: (lat, lon) => world.surface(lat, lon) });
    this.made.busy = this.set.busy;
    this.planes = new Planes(light);
    this.walls = new Walls(world, { DEPTH: depth, u: finish.u });
    this.letters = new Letters();
    this.letters.scene.add(this.walls.group, this.walls.lines);
    this.letters.mesh.renderOrder = 1;
    this.colors(() => '');
  }

  colors(css) { this.look = { name: hex(css, '--kit-callsign', hex(css, '--bright', '#f1fcff')), text: hex(css, '--text', '#e6edee'), dim: hex(css, '--muted', '#a2b9ca'), bad: hex(css, '--alarm', '#ff1320'), ok: hex(css, '--ok', '#65e7b1'), near: hex(css, '--caution', '#f8c475'), field: hex(css, '--bg', '#04090e') }; }

  /** Turns one of its switches. */
  turn(what, value = what === 'tags' ? after(STYLES, this.set.tags) : what === 'listen' ? after(Object.keys(LISTEN), this.set.listen) : !this.set[what]) {
    this.set[what] = value;
    this.store.setItem(STORE, JSON.stringify(this.set));
    if (what === 'busy') { this.made.busy = value; this.made.stop(this.traffic); }
    if (what === 'planes' || what === 'from') { this.made.stop(this.traffic); this.again = 0; this.lost = null; this.#next = -Infinity; this.#wait = EVERY; if (!value && !this.wants) this.traffic.planes.clear(); }
    return value;
  }

  /** Are the planes made up right now? When somebody wants it like that, or for as long as nobody tells where the real ones are. */
  get invents() { return (this.set.planes || this.wants) && (this.set.from === 'sim' || (this.lost !== null && (this.again > Date.now() || performance.now() - this.#gone > 25000))); } // once is not enough
  #gone = 0;

  /** Somewhere else: nobody there knows of anything that happened. */
  fresh() { this.traffic.gone.clear(); this.watch.fresh(); this.#told.clear(); this.made.stop(this.traffic); this.traffic.planes.clear(); this.#next = this.#report = -Infinity; this.weather = null; }

  /** One of them came down: from now on nobody sees it up there, and the radio does not know it anymore. */
  lose(hex) { this.traffic.lose(hex); this.made.lose(hex); }

  #fetch({ lat, lon }, now) {
    if (now > this.#report) { this.#report = now + REPORT; this.ask('weather', lat, lon).then((w) => { this.weather = w.id ? w : null; }, () => { this.#report = now + 60; }); }
    if (this.#asking || now < this.#next || !(this.set.planes || this.wants) || this.set.from === 'sim') return;
    this.#asking = true;
    this.ask('planes', lat, lon).then((d) => { if (this.made.on) this.made.stop(this.traffic); this.traffic.take(d, performance.now() / 1000, { sea: this.sky.sea, pressure: this.weather?.pressure }); this.lost = null; this.again = 0; this.from = d.from; this.#wait = d.every ?? EVERY; }, (err) => { if (this.lost === null) this.#gone = performance.now(); this.lost = err.message; this.again = err.again ? Date.now() + 1000 * err.again : 0; this.#wait = err.again ? Math.min(600, err.again) : Math.min(60, this.#wait * 2); })
      .finally(() => { this.#asking = false; this.#next = performance.now() / 1000 + this.#wait; });
  }

  #spotted = 0;
  #inside;

  /** The closest airport of a plane, looked up now and then, and how high the ground under it is, if anybody knows. */
  #under(p, now, drone) {
    if (!p.base || now > p.base.t) {
      const f = this.sky.field(p.at.lat, p.at.lon), field = f && f.far < 30000 ? f.field.high + (this.sky.sea ?? 0) : null;
      let floor = null;
      if (p.at.h === null || field === null || p.at.h < field + 450) { // low enough to touch something
        this.world.toWorld(p.at.lat, p.at.lon, (p.at.h ?? field ?? 0), _v);
        if (_v.distanceTo(drone.pos) < 5000) { const y = this.world.floorAt(_v.x, _v.z); if (y !== null) floor = this.world.toEarth(_v.setY(y)).h; }
        if (floor === null && p.down) floor = field;
      }
      p.base = { t: now + (p.down && p.speed < 1 ? 5 : 0.7), field, floor };
    }
    return p.base;
  }

  /** Once per picture. earth: where the drone is, { lat, lon, h }, agl: how high over the ground, or null, high: how high a line of text is, in pixels or { angle }, dot: how large a pixel is one meter away. clear: nobody
   *  looks at the airspace right now, there is something to smash, plain: nothing is written, somebody is looking for something. */
  tick(dt, { drone, earth, agl, flying, camera, size, high, dot, night = 0, clear = false, plain = false }) {
    const now = performance.now() / 1000, { set, sky, traffic, letters, planes, world } = this, space = set.space && !clear, on = set.planes, sea = sky.sea ?? 0;
    sky.look(earth);
    if (!this.#turned || Math.abs(earth.lat - this.#turned.lat) + Math.abs(earth.lon - this.#turned.lon) > 0.2) { this.#turned = earth; this.east = declination(earth.lat, earth.lon, earth.h); }
    this.#fetch(earth, now);
    traffic.step(dt, now);
    if (this.invents) {
      const up = flying && (agl === null || agl > 25);
      this.from = 'sim';
      this.made.tick(dt, earth, { weather: this.weather, east: this.east, night, sea, drone: { lat: earth.lat, lon: earth.lon, msl: earth.h - sea, vel: [drone.vel.x, -drone.vel.z, drone.vel.y], down: !up, landed: !flying } }, traffic, now);
      if (this.made.ready) for (const [id, p] of traffic.planes) if (!p.made) traffic.planes.delete(id); // the last real ones, whom nobody has heard of since
    } else if (this.made.on) this.made.stop(traffic);
    const list = on ? [...traffic.planes.values()] : [];
    planes.group.visible = list.length + this.extra.length > 0;
    if (planes.group.visible) planes.tick([...list, ...this.extra], { world, camera, dot, night, clock: now, floor: (p) => (p.free ? null : this.#under(p, now, drone).floor), low: (p) => { if (p.free) return null; const { field } = this.#under(p, now, drone); return field === null || p.at.h === null ? null : p.at.h - field; } });

    // who complains
    this.watch.on = set.watch;
    const said = sky.sea === null ? null : this.watch.step(dt, { lat: earth.lat, lon: earth.lon, msl: earth.h - sea, agl, flying });
    if (said && !this.cleared) { const text = brasher(said, CALL); this.told.say(words(text), 'warn', 12); this.told.voice(text); }
    const own = { lat: earth.lat, lon: earth.lon, h: earth.h, way: (drone.yaw * 180 / Math.PI + 360) % 360, vel: [drone.vel.x, -drone.vel.z, drone.vel.y] }, sees = flying && (on || this.wants), c = sees ? conflict(traffic.planes.values(), own) : null;
    this.danger = c?.plane ?? null;
    if (c && set.watch && !(now - (this.#told.get(c.plane.hex) ?? -1e9) < 60)) { this.#told.set(c.plane.hex, now); const text = alert(c, CALL, sea); this.told.say(words(text), 'bad', 9); this.told.voice(text); this.told.alarm(); }
    if (c && c.miles < 0.35 && Math.abs(c.up) < 450) this.told.near?.();
    // not close, but on its way here: worth a word, now and then, and once for everybody
    if (sees && !c && set.watch && now - this.#spotted > 75) {
      const far = conflict(traffic.planes.values(), own, { side: 1.6 * 1852, tall: 1300 * FOOT, ahead: 110 });
      this.#spotted = far ? now : now - 72;
      if (far && far.miles > 0.8 && far.miles < 6.4 && !(now - (this.#told.get(far.plane.hex) ?? -1e9) < 900)) { this.#told.set(far.plane.hex, now); const text = advisory(far, CALL, sea); this.told.say(words(text), 'near', 8); this.told.voice(text); }
    }
    const { space: where, over } = this.watch.now, inside = flying && where && 'BCD'.includes(where.class) && !over ? where.id : null;
    if (inside !== this.#inside) { if (inside && this.#inside !== undefined) this.told.enter?.(); this.#inside = inside; }

    // the walls, and what is written into the air
    if (space) this.walls.set(sky, earth);
    this.walls.tick(space && !plain, dt);
    letters.begin(high, size, camera);
    const named = [...list, ...this.extra.filter((p) => p.call)];
    if (on && set.tags !== 'off' && !plain) this.#tags(clear ? named.sort((a, b) => (b.hex === this.locked) - (a.hex === this.locked) || a.far - b.far).slice(0, 4) : named, camera, sea, now); // over something that falls down only the closest ones say who they are
    if (space && !plain) this.#names(earth, camera, sea, now);
    if (set.grid && !plain) this.#squares(earth, camera, now); else this.walls.grid([], 120);
    letters.end();
  }

  /** Where a spot is on the picture, in lines of text from its middle, or null when it is behind one. */
  #at(p, camera) { _w.copy(p).applyMatrix4(camera.matrixWorldInverse); const { line } = this.letters; return _w.z > -1 ? null : [_w.x / -_w.z / line, _w.y / -_w.z / line]; }

  locked = null; // hex of the one that is under the cross, for somebody who shoots at planes
  #tags(list, camera, sea, now) {
    const { letters, look, set } = this, e = camera.projectionMatrixInverse.elements, X = e[0] / letters.line, Y = e[5] / letters.line, all = [];
    for (const p of list) {
      if (!p.spot || p.far > SEEN || (p.down && p.far > 6000)) continue;
      const q = this.#at(p.spot, camera);
      if (!q || Math.abs(q[0]) > X + 6 || Math.abs(q[1]) > Y + 3) continue;
      const text = lines(p, { style: set.tags, sea, far: p.far }), r = Math.min(9, 0.5 * p.long / p.far / letters.line);
      all.push({ id: p.hex, p, text, r, x: q[0], y: q[1], w: Math.max(...text.map((l) => l.text.length)) * letters.wide, h: text.length, danger: p === this.danger });
    }
    all.sort((a, b) => b.danger - a.danger || a.p.far - b.p.far);
    all.length = Math.min(all.length, 40);
    this.#places.put(all, 2.4);
    for (const { p, text, r, x, y, x0, y0, w, h, way, danger } of all) {
      const at = p.spot, a = danger ? 1 : Math.max(0.5, Math.min(1, 1.2 - p.far / SEEN)), bad = danger || p.trouble, ink = bad ? look.bad : look.name, dx = x0 - x + way[0] * Math.max(0, r * 0.7), dy = y0 - y + way[1] * Math.max(0, r * 0.7), from = Math.max(0.75, r * 0.75);
      if (p.hex === this.locked) { const e = Math.max(1.5, 1.2 * r), x = e, s = 0.38; for (const a of [-1, 1]) for (const b of [-1, 1]) { letters.line2(at, a * x, b * e, a * x * (1 - s), b * e, look.near, 1, 2); letters.line2(at, a * x, b * e, a * x, b * e * (1 - s), look.near, 1, 2); } } // that is the one a missile would go for: a corner around it on every side
      else if (r < 1.6) letters.sign(at, danger ? 'square' : 'corners', danger ? 0.85 : 1.05, danger ? look.bad : look.dim, danger ? (now % 0.8 < 0.4 ? 1 : 0.35) : a);
      letters.line2(at, way[0] * from, way[1] * from, way[0] * (2.2 + r * 0.7), way[1] * (2.2 + r * 0.7), bad ? look.bad : look.dim, a * 0.9);
      letters.field(at, dx - 0.25, dy - 0.12, dx + w + 0.25, dy + h + 0.12, look.field, 0.62 * a);
      text.forEach((l, i) => letters.text(at, dx, dy + h - 1 - i, l.text, l.bad || bad ? look.bad : i === 0 || (text[0].bad && i === 1) ? ink : look.text, a));
    }
  }

  /** What airspace it is, on its walls: the name, and from where to where, in hundreds of feet as on a chart. */
  #names(earth, camera, sea, now) {
    const { sky, letters, look, world } = this, taken = [];
    if (now > this.#looked) { // the spot of each that is closest
      this.#looked = now + 1;
      for (const s of sky.spaces) {
        let near = Infinity;
        for (const [ring] of s.shapes) for (let i = 1; i < ring.length; i++) {
          const a = away(earth, { lon: ring[i - 1][0], lat: ring[i - 1][1] }), b = away(earth, { lon: ring[i][0], lat: ring[i][1] }), d = [b[0] - a[0], b[1] - a[1]], t = Math.max(0, Math.min(1, -(a[0] * d[0] + a[1] * d[1]) / (d[0] ** 2 + d[1] ** 2 || 1))), far = Math.hypot(a[0] + d[0] * t, a[1] + d[1] * t);
          if (far < near) { near = far; s.spot = [ring[i - 1][0] + (ring[i][0] - ring[i - 1][0]) * t, ring[i - 1][1] + (ring[i][1] - ring[i - 1][1]) * t]; }
        }
        s.far = near;
      }
    }
    const msl = earth.h - sea;
    for (const s of sky.spaces) {
      if (!(s.far < 25000) || !s.spot) continue;
      const top = s.high ?? s.low + 900, y = Math.max(s.low + Math.min(60, (top - s.low) / 2), Math.min(top - Math.min(60, (top - s.low) / 2), msl + 20)), p = world.toWorld(s.spot[1], s.spot[0], y + sea, _v), q = this.#at(p, camera);
      if (!q) continue;
      const c = `#${(COLORS[s.class] ?? 0x9aa3ab).toString(16).padStart(6, '0')}`, one = s.class === 'P' || s.class === 'R' ? s.name : `CLASS ${s.class} ${town(s.name)}`, two = `${s.high === null ? '' : Math.round(s.high / FOOT / 100)} / ${s.ground ? 'SFC' : Math.round(s.low / FOOT / 100)}`.replace(/^ \/ /, 'FROM '), w = Math.max(one.length, two.length) * letters.wide, a = Math.max(0.55, Math.min(1, 1.2 - s.far / 25000));
      let y0 = 0;
      while (taken.some(([x1, y1, w1]) => Math.abs(x1 - q[0]) < (w1 + w) / 2 + 0.8 && Math.abs(y1 - q[1] - y0) < 2.4)) y0 -= 0.4; // not on top of the last one
      taken.push([q[0], q[1] + y0, w]);
      letters.field(p, -w / 2 - 0.35, y0 - 1.12, w / 2 + 0.35, y0 + 1.12, look.field, 0.7 * a);
      letters.text(p, -one.length * letters.wide / 2, y0, one, c, a);
      letters.text(p, -two.length * letters.wide / 2, y0 - 1, two, look.text, a);
    }
  }

  /** How high a drone may go without asking anybody, square by square, as the FAA draws it: every square lies as high as that is over the ground there. */
  #squares(earth, camera, now) {
    const { sky, letters, look, world } = this, i0 = Math.floor(earth.lon * 120), j0 = Math.floor(earth.lat * 120), g = this.floors ??= new Map(), list = [];
    let looked = 0;
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
      const lat = (j0 + j + 0.5) / 120, lon = (i0 + i + 0.5) / 120, feet = sky.ceiling(lat, lon), key = `${i0 + i},${j0 + j}`;
      if (feet === null) continue;
      let had = g.get(key);
      if ((!had || (had.y === null && now > had.t)) && looked < 2) { // how high the ground is there: two of them per picture
        looked++;
        const at = world.toWorld(lat, lon, earth.h, _v), y = world.floorAt(at.x, at.z);
        if (g.size > 400) g.clear();
        g.set(key, had = { t: now + 2, y: y === null ? null : world.toEarth(_v.setY(y)).h });
      }
      if (had?.y == null) continue;
      const h = had.y + Math.max(1, feet * FOOT), c = feet >= 400 ? '#23e162' : feet > 0 ? look.near : look.bad, mine = !i && !j, p = world.toWorld(lat, lon, h, _v), q = this.#at(p, camera);
      list.push([lon, lat, h, c]);
      if (!q) continue;
      const text = `${feet}`, big = mine ? 1.5 : 1.1, w = text.length * letters.wide * big;
      letters.field(p, -w / 2 - 0.4, -0.75, w / 2 + 0.4, mine ? 1.05 : 0.6, look.field, 0.6);
      letters.text(p, -w / 2, -0.6, text, c, mine ? 1 : 0.8, big);
    }
    this.walls.grid(list, 120);
  }

  /** One line for the screen: whose air this is and how high a drone may go, or nothing where nobody minds. over: it is too high. */
  get line() {
    const { space, may, over } = this.watch.now;
    if (!space) return over ? { text: `OVER ${may} FT`, over } : null;
    return { text: space.class === 'P' || space.class === 'R' ? space.name : `CLASS ${space.class} ${town(space.name)} · ${may ? `DRONES TO ${may} FT` : 'NO DRONES'}`, over };
  }

  /** Lays it over a finished picture. */
  draw(renderer, camera, to, w, h) { if (this.letters.n || this.walls.group.visible || this.walls.lines.visible) this.letters.draw(renderer, camera, to, w, h); }
}
