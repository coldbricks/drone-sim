// The traffic around the drone. A worker has the roads and the drivers (commute.js); here everybody gets on the picture. Ten times a second it says where they are, and what is shown runs a moment behind, so there are always two moments to go between.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { Cars, MOST, PARKED } from './cars.js';
import { NUMBERS } from './drivers.js';

const STEP = 0.1, AHEAD = 2, LOOK = 1000, DOTS = 2000, KEEP = 90, NEAR = 340; // seconds from one moment to the next, how many are asked for ahead, how far the picture from above reaches and how many dots it has along a side; for the replay: so many seconds, and everybody so many meters around
const _m = new Matrix4(), _s = new Matrix4(), _e = new Vector3(), _a = new Vector3();
export const MODES = ['off', 'clock', 'rush'];

export class Roadway {
  mode = 'off';
  about = null; // what the worker says about the roads: how many there are, and whether anybody counted cars there
  drove = 0; // how many cars there are
  trouble = null;
  busy = 1;
  walled = 0; // how many lanes something lies on
  run = 0; // goes up when the drivers begin anew and know nothing
  shut = 0; // on how many lanes of one road nobody gets through anymore
  crashed = []; // who could not stop anymore, until somebody asks
  rescue = []; // who was called, see call(): [number, kind, is its siren on]
  #worker = null;
  #frame = null; // { lat, lon, m }
  #queue = [];
  #spare = [];
  #asked = 0;
  #n = 0;
  #time = 0; // since the older one of the two moments
  #told = 0;
  #looked = null; // where the last picture from above was taken
  #looking = false;
  #hour = -1;
  #paves = new Map(); // number -> who waits for it
  #paved = 0;
  clock = null; // () => what the clock of the smashing says while something can break, else null: then it is noted who was where
  #log = []; // { at, ids, d }: from that time on this was the newer one of the two moments
  #taken = []; // { id, born, at }: when somebody became a thing
  #film = null; // what is shown of it, and what was there before

  /** terrain: takes pictures of heights. told: { look(numbers), posts({ posts, lat, lon, made }): the signs and lights along the roads, see posts.js } what others want to know. hour(): what time it is there. */
  constructor({ world, light, terrain, renderer, told = {}, hour = () => 13 }) {
    Object.assign(this, { world, light, terrain, renderer, told, hour });
    this.cars = new Cars(light);
    this.group = this.cars.group;
    this.group.matrixAutoUpdate = false;
  }

  lights = null; // { made, state }: what the traffic lights show, see shown() in posts.js

  /** off, clock: as many as there are at this hour of the day, rush: as at the worst time. */
  async turn(mode) {
    this.mode = mode;
    if (mode === 'off') { this.group.visible = false; this.#worker?.terminate(); this.#worker = null; this.#queue = []; this.#asked = 0; this.#frame = null; this.about = this.lights = null; this.drove = this.walled = 0; this.crashed = []; this.rescue = []; this.cars.gone.fill(0); this.#gone.clear(); this.#log = []; this.#taken = []; this.#film = null; for (const ok of this.#paves.values()) ok(null); this.#paves.clear(); this.watched = null; return; }
    if (!this.#worker) {
      this.#worker = new Worker('roads-worker.js', { type: 'module' });
      this.run++;
      this.#worker.onmessage = ({ data }) => this.#hear(data);
      this.#worker.onerror = (e) => { this.trouble = e.message; };
      this.#told = this.#looked = 0;
      this.#hour = -1;
      this.world.geo.add(this.group);
      await this.cars.warm(this.renderer);
    } else this.#say(true);
  }

  /** Does anybody drive around here already? */
  get placed() { return Boolean(this.#frame); }

  /** How many moments are here already that nobody has seen yet. */
  get ahead() { return this.#queue.length; }

  #say(fill) { if (this.mode === 'off' || !this.#worker || !this.at) return; const h = this.mode === 'rush' ? 'rush' : this.hour(); if (!fill && typeof h === 'number' && typeof this.#hour === 'number' && Math.abs(h - this.#hour) < 0.05) return; if (h === this.#hour && !fill) return; this.#hour = h; this.#worker.postMessage({ do: 'set', hour: h, busy: this.busy, most: MOST, fill }); }

  #hear(d) {
    if (d.trouble) { this.trouble = d.trouble; return; }
    if (d.roads) { this.trouble = null; this.about = d.roads; this.#looked = null; return; }
    if (d.posts) { this.told.posts?.(d); return; }
    if (d.watch !== undefined) { this.watched = d.watch; return; }
    if (d.called !== undefined) { this.told.called?.(d); return; }
    if (d.lost) { this.told.lost?.(d.lost); return; }
    if (d.siren) { this.told.siren?.(d.what, d.siren); return; }
    if (d.walled !== undefined) { this.walled = d.walled; this.shut = d.closed; return; }
    if (d.paved) { this.#paves.get(d.id)?.(d.paved); this.#paves.delete(d.id); return; }
    if (!d.out) return;
    this.#asked--;
    if (d.none) { this.#spare.push(d.out); return; }
    if (d.look) { this.look = d.look; this.told.look?.(d.look); }
    this.#queue.push(d);
  }

  /** Once per picture. dt: seconds since the last one (less in slow motion), pos: where the drone is, camera: what one looks through, pixel: how large one pixel is a meter away, wide: the cosine of half the picture's angle. sea: how high sea level is over the ellipsoid there. */
  tick(dt, { pos, camera, pixel, wide, dark, sea = 0, calm = true }) {
    const w = this.#worker, now = performance.now();
    if (this.#film) this.#back();
    if (!w || this.mode === 'off') return;
    if (now - this.#told > 900) { this.at = this.world.toEarth(pos); this.#say(); if (this.#told === 0 || now - this.#told > 900) w.postMessage({ do: 'around', lat: this.at.lat, lon: this.at.lon, sea, half: 2200 }); this.#told = now; }
    if (!this.about) return;
    while (this.#asked + this.#queue.length < AHEAD) { this.#asked++; const out = this.#spare.pop() ?? new Float32Array(MOST * NUMBERS); w.postMessage({ do: 'step', dt: STEP, out, at: ++this.#n }, [out.buffer]); }
    this.#time += dt;
    while (this.#time >= STEP) {
      const d = this.#queue.shift();
      if (!d) { this.#time = STEP; break; } // the worker is late: they wait
      this.#time = Math.min(this.#time - STEP, STEP);
      this.#show(d);
    }
    if (!this.#frame) return;
    this.#draw(Math.min(1, this.#time / STEP), { camera, pixel, wide, dark });
    if (calm) this.#above(pos, now);
  }

  #draw(mix, { camera, pixel, wide, dark }) {
    const eye = _e.setFromMatrixPosition(camera.matrixWorld), ahead = _a.set(0, 0, -1).transformDirection(camera.matrixWorld);
    this.group.updateWorldMatrix(true, false);
    _m.copy(this.group.matrixWorld).invert();
    this.cars.tick({ mix, eye: eye.applyMatrix4(_m), ahead: ahead.transformDirection(_m), wide, pixel, dark, clock: performance.now() / 1000 });
  }

  /** Who is where, for the replay: only those around the camera. */
  #note(d) {
    const at = this.clock?.(), log = this.#log;
    if (at === null || at === undefined) { if (log.length) { this.#log = []; this.#taken = []; } return; }
    const from = at - this.#time, { eye } = this.cars, ids = [];
    if (log.length && from <= log.at(-1).at + 1e-4) log.pop(); // the clock stands still while nothing moves
    for (let i = 0, o = 0; i < MOST + PARKED; i++, o += NUMBERS) if (d[o + 11] && !this.cars.gone[i] && Math.abs(d[o] - eye.x) < NEAR && Math.abs(d[o + 2] - eye.z) < NEAR) ids.push(i);
    const some = new Float32Array(ids.length * NUMBERS);
    ids.forEach((i, k) => some.set(d.subarray(i * NUMBERS, (i + 1) * NUMBERS), k * NUMBERS));
    log.push({ at: from, ids, d: some });
    while (log[0].at < at - KEEP) log.shift();
    while (this.#taken.length && this.#taken[0].at < at - KEEP) this.#taken.shift();
  }

  /** The replay: everybody where they were when the clock of the smashing said this. The traffic of now waits meanwhile. */
  film(at, view) {
    const log = this.#log;
    if (!this.#worker || this.mode === 'off' || !this.#frame) return;
    this.#film ??= { b: null, was: this.cars.both() };
    if (log.length < 2 || at < log[0].at - 0.3) { this.group.visible = false; return; }
    let k = log.length - 1;
    while (k > 1 && log[k].at > at) k--;
    const b = log[k], long = Math.max(0.02, (log[k + 1]?.at ?? b.at + STEP) - b.at);
    if (this.#film.b !== b) { this.#film.b = b; this.cars.pair(log[k - 1], b); }
    this.cars.gone.fill(0);
    for (const t of this.#taken) if (t.at <= at && this.cars.born(t.id) === t.born) this.cars.drop(t.id, 1);
    this.#draw(Math.max(0, Math.min(1, (at - b.at) / long)), view);
  }

  /** And back to now. */
  #back() {
    this.cars.both(this.#film.was);
    this.#film = null;
    this.cars.gone.fill(0);
    for (const [id, until] of this.#gone) this.cars.gone[id] = until;
    for (let id = MOST; id < MOST + PARKED; id++) if (this.#stood.has(id)) this.#stand(id); else this.cars.stand(id, null);
  }

  #stood = new Map(); // those that are parked: number -> { m: where it stands, on Earth, kind, paint, born }
  #births = 1e6;

  /** Can anybody be parked here right now? */
  get open() { return this.mode !== 'off' && Boolean(this.#frame) && this.cars.ready; }

  /** For how many more there is room. */
  get room() { return PARKED - this.#stood.size; }

  /** Cars that stand on a parking lot. list: { at, q: where and how it stands in the scene, looking along +z, kind, paint } each. Gives their numbers, fewer when there is no more room. */
  park(list) {
    const out = [];
    if (!this.open) return out;
    this.group.updateWorldMatrix(true, false);
    const geo = this.group.parent.matrixWorld.clone().invert();
    let id = MOST;
    for (const { at, q, kind, paint } of list) {
      while (id < MOST + PARKED && this.#stood.has(id)) id++;
      if (id === MOST + PARKED) break;
      this.#stood.set(id, { m: new Matrix4().makeRotationFromQuaternion(q).setPosition(at).premultiply(geo), kind, born: this.#births++ });
      this.cars.paint[id] = paint;
      this.cars.gone[id] = 0;
      this.#stand(id);
      out.push(id);
    }
    return out;
  }

  /** Those with these numbers are not there anymore. */
  unpark(ids) { for (const id of ids) if (this.#stood.delete(id)) this.cars.stand(id, null); }

  /** Which of these still stand there. */
  still(ids) { return ids.filter((id) => this.#stood.has(id)); }

  /** Its numbers in the frame everybody drives in. */
  #stand(id) {
    const { m, kind, born } = this.#stood.get(id), e = _s.copy(this.group.matrix).invert().multiply(m).elements, h = Math.atan2(e[8], -e[10]);
    this.cars.stand(id, [e[12], e[13], e[14], 0, h, Math.asin(Math.max(-1, Math.min(1, e[9]))), -e[1] / Math.hypot(e[0], e[2]), 0, -2, 0, born, kind + 1, 0, 0, 0, 0]);
  }

  #show(d) {
    const f = this.#frame;
    if (!f || f.lat !== d.lat || f.lon !== d.lon) { this.#frame = { lat: d.lat, lon: d.lon }; this.world.frame(d.lat, d.lon, 0, 0, this.group.matrix); this.group.matrixWorldNeedsUpdate = true; this.#looked = null; for (const id of this.#stood.keys()) this.#stand(id); }
    for (let i = 0; i < d.paint.length; i += 2) this.cars.paint[d.paint[i]] = d.paint[i + 1];
    this.cars.take(d.out);
    this.#note(this.cars.now);
    for (const [i, until] of this.#gone) if (d.at > until) { this.cars.gone[i] = 0; this.#gone.delete(i); } // from here on that number belongs to nobody, or to somebody new
    this.#spare.push(d.out);
    this.drove = d.cars;
    this.rescue = d.rescue;
    this.lights = { made: d.made, state: d.lights };
    if (d.crashed.length) { this.crashed.push(...d.crashed); if (this.crashed.length > 40) this.crashed.splice(0, this.crashed.length - 40); }
  }

  /** How high the roads are in Google's picture: seen from above, whenever the drone is somewhere else or finer pictures came. */
  async #above(pos, now) {
    const l = this.#looked, { version = 0 } = this.light;
    if (this.#looking || !this.about || (l && now - l.at < (Math.hypot(pos.x - l.x, pos.z - l.z) > 180 ? 1000 : l.version !== version ? 6000 : Infinity))) return; // it takes a moment, so only when there is something new to see
    this.#looking = true;
    this.#looked = { x: pos.x, z: pos.z, at: now, version };
    const at = _e.copy(pos).applyMatrix4(_m.copy(this.group.matrixWorld).invert()), run = this.#frame, x = Math.round(at.x), z = Math.round(at.z), y = at.y;
    try {
      const frame = this.group.matrixWorld.clone(), px = await this.terrain.raw(frame, [x, y - 300, z], LOOK, DOTS, Boolean(this.world.open)); // a road goes on under its trees
      if (this.#frame === run && this.#worker) this.#worker.postMessage({ do: 'top', px, n: DOTS, x, z, half: LOOK }, [px.buffer]);
    } catch (e) { this.trouble = String(e); } finally { this.#looking = false; }
  }

  /** Which road an operator looks at: the most important one close to a spot in the scene. null: none. */
  watch(pos) {
    if (!this.#worker || !this.#frame) return;
    if (!pos) { this.#worker.postMessage({ do: 'watch' }); return; }
    const p = _e.copy(pos).applyMatrix4(_m.copy(this.group.matrixWorld).invert());
    this.#worker.postMessage({ do: 'watch', x: p.x, z: p.z });
  }

  /** Something blew up there: police, a fire engine or an ambulance has to come. pos: in the scene, site: a number for the place, there: it was there already, and only the road was gone for a while. told.called gets the answer: how far it has to drive, or null when nobody can come. */
  call(pos, what, site, there = false) {
    if (!this.#worker || !this.#frame) { this.told.called?.({ called: null, what, site, there }); return; }
    const p = _e.copy(pos).applyMatrix4(_m.copy(this.group.matrixWorld).invert());
    this.#worker.postMessage({ do: 'call', x: p.x, z: p.z, what, site, there });
  }
  /** Has a siren worked out: told.siren gets it. */
  tune(what) { this.#worker?.postMessage({ do: 'siren', what }); }
  /** They can go home: all of them, or those from one place. */
  leave(site = null) { this.#worker?.postMessage({ do: 'leave', site }); }

  /** What lies on the road: see walls() in commute.js, in the frame of the group. */
  walls(m, move = []) { if (m.grids === null) this.walled = this.shut = 0; this.#worker?.postMessage({ do: 'walls', ...m }, move); }

  #gone = new Map(); // id -> the last moment that still has them
  /** One of them is not a driver anymore, and from now on not on the picture either. */
  take(id) { const until = Math.max(1, this.#n), at = this.clock?.() ?? null; if (at !== null) this.#taken.push({ id, born: this.cars.born(id), at }); if (id >= MOST) { this.unpark([id]); return; } this.cars.drop(id, until); this.#gone.set(id, until); this.#worker?.postMessage({ do: 'take', id }); }

  /** One of them as it is shown right now, in the scene: { kind, at, q, v, paint }. Null: nobody has that number. */
  car(id) {
    const b = this.#frame && this.cars.body(id);
    if (!b) return null;
    const s = Math.sin(b.h), c = Math.cos(b.h), p = Math.cos(b.up), ahead = new Vector3(s * p, Math.sin(b.up), -c * p), left = new Vector3(-c, -b.lean, -s).normalize(), m = this.group.matrixWorld;
    const q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(left, ahead.clone().cross(left), ahead)); // it looks along +z, with its left side toward +x
    return { kind: b.kind, at: new Vector3(...b.p).applyMatrix4(m), q: q.premultiply(new Quaternion().setFromRotationMatrix(m)), v: new Vector3(...b.v).applyQuaternion(new Quaternion().setFromRotationMatrix(m)), paint: this.cars.paint[id] };
  }

  /** How high the roads are around a spot of the scene, in the frame of `into`: n by n, rows from north to south, NaN where no road is. Null without traffic. */
  async paved(at, half, n, into) {
    if (!this.#worker || !this.#frame || !this.about) return null;
    const p = at.clone().applyMatrix4(_m.copy(this.group.matrixWorld).invert()), id = ++this.#paved;
    const y = await new Promise((ok) => { this.#paves.set(id, ok); setTimeout(() => { if (this.#paves.delete(id)) ok(null); }, 2500); this.#worker.postMessage({ do: 'pave', x: p.x, z: p.z, half, n, id }); });
    if (!y) return null;
    const e = into.matrixWorld.clone().invert().multiply(this.group.matrixWorld).elements, cell = 2 * half / n, x0 = e[1] * (p.x - half + cell / 2) + e[9] * (p.z - half + cell / 2) + e[13]; // both frames stand upright, but not quite the same way
    for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o++) if (y[o] === y[o]) y[o] = e[5] * y[o] + x0 + e[1] * cell * i + e[9] * cell * j;
    return y;
  }
}
