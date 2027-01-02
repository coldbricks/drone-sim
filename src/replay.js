// Watching it again. The tape (tape.js) says what happened, wreck.js shows any moment of it, and this here says which moment and from where: the way the director cut it (shots.js), or from wherever one flies the camera.
// Nothing on the page is touched here, see main.js.
import { mast } from './masts.js';
import { called, headline, spent } from './newscast.js';
import { PLANS } from './plans.js';
import { beside, within } from './real.js';
import { Vector3 } from 'three';
import { Flown, LONGEST, angles, direct, straight } from './shots.js';
import { star } from './stars.js';

export const ANGLES = { director: 'DIRECTOR', sky: 'SKY ONE', along: 'BEHIND IT', street: 'FROM THE STREET', above: 'FROM ABOVE', star: 'FOLLOW THE STAR', drone: 'AS IT WAS', free: 'BY HAND' };
export const SPEEDS = [null, 1, 0.5, 0.25, 0.1]; // null: as the director says
const TICK = 1 / 240, RAD = Math.PI / 180, LOG = LONGEST + 2;
const YAW = 4, PITCH = 5, ROLL = 6, GIMBAL = 7, WHOLE = 8, RUNS = 9, EYE = 10, TURNED = 13, FOV = 17, FALLS = 18, VEL = 19, SHOWN = 22, KIND = 23; // where things are in a line of the tape: see track() in wreck.js
const _v = new Vector3(), _w = new Vector3();
const inside = (a, b, p, r) => { const x = b.x - a.x, z = b.z - a.z, l = x * x + z * z || 1, k = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.z - a.z) * z) / l)); return Math.hypot(a.x + x * k - p.x, a.z + z * k - p.z) < r ? a.y + (b.y - a.y) * k : null; };

export class Replay {
  on = false;
  playing = false;
  view = 'director';
  speed = null;
  s = 0; // the second of the film
  rate = 1; // how fast time goes by right now, for the ears
  making = null; // the film that is made into a clip right now
  touched = false; // has anybody said something against the director?
  #log = []; // what was watched, picture by picture
  #real = 0;
  #part = -1;
  #hand = null; // the camera in one's hands: { eye, yaw, pitch, v, w }
  #now = null; // what the film says for this moment
  #let = null; // lets go of the surroundings again
  #seen = false; // are they there?
  ready = Promise.resolve(); // when the cameras have seen all of them

  constructor({ wreck, world, drone }) { Object.assign(this, { wreck, world, drone }); }

  get tape() { return this.wreck.tape; }
  get take() { return this.tape.takes[this.n]; }
  get long() { return this.film?.long ?? 0; }
  get over() { return this.s >= this.long - 1e-6; }

  /** Gets it out and starts with what was thrown last. False if there is nothing to see. */
  async open() {
    if (this.on) return true;
    if (!(await this.wreck.watch())) return false;
    this.on = true;
    this.view = 'director';
    this.speed = null;
    this.#hand = null;
    this.choose(this.#latest());
    return true;
  }

  /** The last one that is about something: when a last stone slips a minute later that is a scene of its own, but nobody asks for it. */
  #latest() { const { tape } = this, { takes } = tape, n = takes.findLastIndex((t) => t.name || tape.about(t).hit !== null); return n < 0 ? takes.length - 1 : n; }

  close() { if (!this.on) return; this.on = this.playing = false; this.film = this.making = this.#now = null; this.#log = []; this.#let?.(); this.#let = null; this.wreck.leave(); }

  /** Another one of the things that happened. */
  choose(n) {
    this.n = Math.max(0, Math.min(this.tape.takes.length - 1, n));
    this.facts = this.#facts();
    this.cams = angles(this.facts);
    this.#cut();
    this.again();
    this.ready = this.#scout();
  }

  /** Of Google's world only that is there in detail which somebody looked at. So the surroundings are loaded during the first shot, and then the other cameras look for their spots once more. */
  async #scout() {
    const { facts: f, world, wreck, n, take } = this, at = wreck.spot(f.mid, new Vector3()), far = Math.min(110, Math.max(...[f.size + 34, 2.1 * f.boom + f.size + 12, 1.7 * f.tall + 14])), old = this.#let;
    this.#let = world.pin(at, far, far > 70 ? 5 : 3);
    old?.();
    this.#seen = false;
    await world.fineAt(at, far, 3000);
    if (!this.on || this.n !== n || this.take !== take) return;
    this.#seen = true;
    this.cams = angles(f);
    if (this.view === 'director') this.film.swap?.(this.cams, this.#part);
  }

  /** The film for what is chosen. */
  #cut() {
    const { facts: f, cams, view } = this;
    this.film = view === 'director' ? direct(f, cams) : straight(f, cams[view] ?? cams.along);
  }

  /** From the beginning. */
  again() { this.s = 0; this.playing = true; this.#part = -1; this.#log = []; this.#real = 0; if (this.view === 'director' && this.speed === null) this.touched = false; }

  /** On, or a pause; and at the end from the beginning. */
  toggle() { if (this.over) this.again(); else this.playing = !this.playing; return this.playing; }

  /** To a part of the film, 0 to 1. */
  seek(part) { this.s = Math.max(0, Math.min(1, part)) * this.long; this.#log = []; this.#real = 0; if (this.over) this.playing = false; }

  /** Another camera. The moment stays the same. */
  look(view) {
    const t = this.#now?.t ?? this.facts.from, was = this.view;
    if (view === was) return;
    this.view = view;
    this.touched = view !== 'director' || this.speed !== null;
    if (view === 'free') return;
    this.#hand = null;
    this.#cut();
    this.s = this.film.when(t);
    if (view === 'director' && this.over) this.again();
  }

  turn(step = 1) { const all = Object.keys(ANGLES).filter((v) => v !== 'free' && (v !== 'star' || this.facts.star)), i = all.indexOf(this.view); this.look(all[(i + step + all.length) % all.length]); return this.view; }

  /** Faster or slower. */
  gear(step) { const i = SPEEDS.indexOf(this.speed); this.speed = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, i + step))]; this.touched ||= this.speed !== null; return this.speed; }

  // ------------------------------------------------ what it is about

  /** What the cameras have to know of the chosen take. */
  #facts() {
    const { tape, wreck, world } = this, take = this.take, about = tape.about(take), meteor = take.name === 'METEOR', boom = { BOMB: 16, METEOR: 42, MISSILE: 14, 'BUNKER BUSTER': 30 }[take.name] ?? 0;
    const hero = this.#hero(take, about.hit ?? take.from + 2), drone = hero?.drone ?? false;
    let hit = about.hit, spot = about.at;
    if (spot && (spot[1] < -4000 || !spot.every(Number.isFinite))) spot = null;
    spot ??= hero?.at(hit ?? tape.to) ?? tape.where(take.from, take)?.slice(1, 4) ?? [0, 0, 0];
    const all = tape.cast.filter((c) => c.item.at && !c.item.trees).map((c) => c.item), near = (b) => Math.hypot(b.at[0] - spot[0], b.at[2] - spot[2]) - b.size, best = all.sort((a, b) => near(a) - near(b))[0], own = best && near(best) < 14 ? best : null;
    const size = own ? Math.min(60, own.size) : 5, tall = own?.tall ?? 4, mid = own ? [own.at[0], own.at[1] + 0.42 * tall, own.at[2]] : [...spot];
    const crowns = tape.cast.filter((c) => c.item.trees).flatMap((c) => c.item.trees), others = all.filter((b) => !b.home && b !== own), scene = (p) => wreck.spot(p);
    const floor = (x, z) => { const p = scene([x, spot[1], z]), y = world.floorAt(p.x, p.z); return y === null || y === undefined ? null : wreck.onTape(_w.set(p.x, y, p.z)).y; };
    const edge = own?.home?.out?.map(([x, z]) => [x - own.home.x + own.at[0], z - own.home.z + own.at[2]]) ?? [], its = (x, z) => (edge.length > 2 ? within(edge, x, z) || beside(edge, x, z) < 3 : Math.hypot(x - mid[0], z - mid[2]) <= size + 2.5);
    const free = (eye, look) => { // Google's world may only be in the way where the building itself stands, not where its neighbors do, and nothing of ours
      const a = scene(eye), b = scene(look), l = a.distanceTo(b), h = world.hit(a, _v.copy(b).sub(a).divideScalar(l).clone(), l), at = h && wreck.onTape(h, _w);
      if (at && !its(at.x, at.z) && Math.hypot(at.x - look[0], at.z - look[2]) > 2.5) return false;
      const e = new Vector3(...eye), f = new Vector3(...look);
      if (crowns.some((t) => { // nobody looks out of a tree, or through the thick of one
        if (Math.hypot(e.x - t.x, e.z - t.z) < t.r + 2 && e.y > t.y + 0.1 * t.h && e.y < t.y + t.h + 1.5) return true;
        const y = Math.hypot(f.x - t.x, f.z - t.z) > t.r ? inside(e, f, t, 0.6 * t.r) : null;
        return y !== null && y > t.y + 0.2 * t.h && y < t.y + 0.95 * t.h;
      })) return false;
      return !others.some((o) => { const y = inside(e, f, { x: o.at[0], z: o.at[2] }, 0.8 * o.size); return y !== null && y < o.at[1] + o.tall; });
    };
    const sees = (eye, p) => { const a = scene(eye), b = scene(p), l = a.distanceTo(b); return l < 6 || !world.hit(a, _v.copy(b).sub(a).divideScalar(l).clone(), l - 5); };
    const from = tape.where(take.from, take), tower = own?.prop ? mast(own.name) : null, falls = tower ? tape.stops(take, tape.cast.find((c) => c.item === own).first + own.peak) : null;
    return { what: own ? called(own.home ? { name: own.home.b?.name, kind: own.home.b?.kind, plan: own.home.plan?.kind } : tower ? { kind: { pole: 'cell tower', stack: 'smokestack' }[tower.kind] ?? 'radio tower' } : own.prop ? { kind: 'street corner' } : own.car ? { kind: 'parked car' } : { kind: PLANS[own.kind]?.name }) : 'QUIET STREET', star: take.star === undefined || take.to === Infinity ? (take.star = star(tape, take)) : take.star, from: take.from, lead: take.lead, hit, calm: Math.max(take.from + 1, Math.min(Math.max(about.calm, falls === null ? 0 : falls + 1.8), (hit ?? take.from) + (tower ? 24 : 14))), spot, mid, size, tall, hero: hero?.at ?? null, drone, meteor, boom, eye: from ? from.slice(EYE, EYE + 3) : null, floor, free, sees };
  }

  /** How long this shot goes on, in seconds. */
  get left() { const p = this.film?.parts?.[this.#part]; return p ? Math.max(0, p.begin + p.long - this.s) : 0; }

  /** Is the one that flew off so ridiculously in the picture right now? */
  get starring() { const { film, view, facts } = this; return this.on && facts.star && (view === 'star' || film.parts?.[this.#part]?.what === 'star') ? facts.star : null; }

  /** What SKY ONE puts on the air right now, see newscast.js, or null when somebody else has the camera. */
  get air() {
    const n = this.#now, { from, hit, what } = this.facts ?? {};
    if (!this.on || !n || !(this.making ? n.live : this.view === 'sky')) return null;
    const s = Math.max(0, n.t - (hit ?? from)), yet = hit === null || n.t >= hit;
    return { head: yet ? headline(this.take?.name ?? '', what) : 'SOMETHING IS ABOUT TO HAPPEN', cost: yet ? spent(this.tape.costs, from, n.t) : 0, clock: `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, s: this.s, first: Math.round(7 * from) };
  }

  /** What came flying: a ball, or the drone itself. { at(t), drone } */
  #hero(take, until) {
    const { tape } = this, { frames } = tape, k0 = Math.max(0, tape.at(take.from)), had = new Set((frames[k0]?.time <= take.from ? frames[k0].single : []).map(([id]) => id));
    let id = 0;
    for (let k = k0; k < frames.length && frames[k].time < until + 0.5 && !id; k++) { id = frames[k].single.find(([x]) => x > 0 && !had.has(x) && (tape.balls.get(x)?.r ?? 0) > 0)?.[0] ?? 0; if (!id && !take.name && frames[k].hung) id = frames[k].hung; }
    if (take.name === 'CRASH' || (!id && !take.name)) return tape.where(take.from, take) ? { drone: true, at: (t) => tape.where(t, take).slice(1, 4) } : null;
    if (!id) return null;
    const T = [], P = [], last = new Map();
    for (let k = Math.max(0, k0 - 1); k < frames.length && frames[k].time < until + 1.5; k++) {
      const i = frames[k].single.find(([x]) => x === id)?.[1], w = frames[k].which;
      if (i === undefined) { if (T.length) break; continue; }
      const j = w.indexOf(i);
      if (j >= 0) last.set(i, [...frames[k].place.subarray(3 * j, 3 * j + 3)]);
      const p = last.get(i);
      if (p && p[1] > -4000) { T.push(frames[k].time); P.push(p); }
    }
    if (!T.length) return null;
    return { drone: false, at: (t) => { let a = 0, b = T.length - 1; if (t <= T[0]) return [...P[0]]; if (t >= T[b]) return [...P[b]]; while (b - a > 1) { const m = (a + b) >> 1; if (T[m] <= t) a = m; else b = m; } const k = (t - T[a]) / (T[b] - T[a]); return P[a].map((x, c) => x + (P[b][c] - x) * k); } };
  }

  // ------------------------------------------------ every picture

  /** Time goes on. hold: how much slower somebody wants it, 0 to 1. sticks: see input.js. camera: the one of the page, where a hand takes over. */
  tick(dt, { sticks = null, hold = 0, camera = null } = {}) {
    const f = this.making ?? this.film, own = Math.max(0.05, f.parts ? this.#pace(f) : 1);
    if (!this.making) {
      const go = (this.speed === null ? 1 : this.speed / own) * (1 - 0.86 * hold);
      this.rate = (this.playing ? own * go : 0.1);
      if (this.playing) { this.s = Math.min(this.long, this.s + dt * go); if (this.over) this.playing = false; }
    }
    if (this.#seen && !this.making) f.warm?.(1);
    const now = this.#now = f.at(this.s), { from } = this.facts;
    this.cut = this.#part !== now.part; // the camera jumps
    this.#part = now.part;
    if (this.making) this.rate = f.parts ? own : Math.max(0.1, Math.min(1, (f.at(this.s + 0.05).t - now.t) / 0.05));
    this.wreck.film.want = Math.max(now.t, from);
    const w = this.wreck.film.hook = this.where(now.t);
    if (w) this.wreck.film.hook = w.pos;
    if (camera && sticks && !this.making) this.#steer(dt, sticks, camera);
    return now;
  }

  #pace(f) { const p = f.parts[Math.max(0, f.parts.findLastIndex((x) => x.begin <= this.s + 1e-9))], i = Math.min(p.times.length - 2, Math.max(0, Math.floor((this.s - p.begin) / TICK))); return (p.times[i + 1] - p.times[i]) / TICK; }

  /** Where the drone was at that moment, in the scene, as body.js and the page want it, or null. */
  where(t = this.#now?.t) {
    const w = this.tape.where(t, this.take);
    if (!w || w.length < KIND) return null;
    const { drone } = this;
    return { pos: this.wreck.spot([w[1], w[2], w[3]], new Vector3()), yaw: w[YAW], lean: { pitch: w[PITCH], roll: w[ROLL] }, gimbal: w[GIMBAL], whole: w[WHOLE] > 0.99, shown: w[SHOWN] > 0.5, kind0: Math.round(w[KIND]), engines: w[RUNS] > 0.5, landed: w[RUNS] < 0.5, falling: w[FALLS] > 0.5, crashed: null, vel: new Vector3(w[VEL], w[VEL + 1], w[VEL + 2]), acc: new Vector3(), kind: drone.kind, gear: drone.gear, power: 1, apart: w.apart, line: w };
  }

  /** A stick or the mouse, and the camera is in one's hands: it flies like a drone that nothing can stop. */
  #steer(dt, { throttle, yaw, pitch, roll, gimbal, turned = 0, tilted = 0 }, camera) {
    const big = Math.max(...[throttle, yaw, pitch, roll, gimbal].map(Math.abs)), moves = big > 0.06 || turned || tilted;
    if (!this.#hand) {
      if (!moves) return;
      const d = camera.getWorldDirection(_v);
      this.#hand = { eye: camera.position.clone(), yaw: Math.atan2(d.x, -d.z), pitch: Math.asin(Math.max(-1, Math.min(1, d.y))), v: new Vector3(), w: [0, 0], fov: Math.max(40, Math.min(70, camera.fov)) };
      this.view = 'free';
      this.touched = true;
    }
    const h = this.#hand, far = h.eye.distanceTo(this.wreck.spot(this.facts.spot, _w)), fast = Math.max(5, Math.min(60, 0.55 * far)), ease = 1 - Math.exp(-dt / 0.18), s = Math.sin(h.yaw), c = Math.cos(h.yaw), curve = (x) => x * Math.abs(x) ** 0.6; // the farther away, the faster
    h.v.lerp(_v.set((curve(pitch) * s + curve(roll) * c) * fast, curve(throttle) * 0.7 * fast, (-curve(pitch) * c + curve(roll) * s) * fast), ease);
    h.w[0] += (curve(yaw) * 1.6 - h.w[0]) * ease;
    h.w[1] += (curve(gimbal) * 1.1 - h.w[1]) * ease;
    h.eye.addScaledVector(h.v, dt);
    h.yaw += h.w[0] * dt + turned;
    h.pitch = Math.max(-1.5, Math.min(1.45, h.pitch + h.w[1] * dt + tilted));
    const floor = this.world.floorAt(h.eye.x, h.eye.z);
    if (floor !== null && h.eye.y < floor + 0.4 && h.eye.y > floor - 3) h.eye.y += (floor + 0.4 - h.eye.y) * (1 - Math.exp(-dt / 0.08));
  }

  /** Puts the camera where the film wants it. */
  aim(camera, dt) {
    const n = this.#now, h = this.making ? null : this.#hand;
    if (h) {
      camera.position.copy(h.eye);
      camera.rotation.set(h.pitch, h.yaw === 0 ? 0 : -h.yaw, 0, 'YXZ');
      camera.fov = h.fov;
    } else if (!this.making && this.view === 'drone') {
      const w = this.where(n.t)?.line;
      if (w) { this.wreck.spot([w[EYE], w[EYE + 1], w[EYE + 2]], camera.position); camera.quaternion.set(w[TURNED], w[TURNED + 1], w[TURNED + 2], w[TURNED + 3]).normalize(); camera.fov = w[FOV]; }
    } else {
      this.wreck.spot(n.eye, camera.position);
      camera.lookAt(this.wreck.spot(n.look, _v));
      camera.fov = n.fov;
    }
    camera.near = (this.making || (!h && this.view !== 'drone') ? n.near : 0) || 0.1;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (!this.making && (this.playing || h)) this.#write(dt, camera);
    return this.cut;
  }

  /** What is watched is written down, so a clip can show just that. */
  #write(dt, camera) {
    this.#real += dt;
    const d = camera.getWorldDirection(_v), e = this.wreck.onTape(camera.position, new Vector3()), l = this.wreck.onTape(_w.copy(camera.position).addScaledVector(d, 20), new Vector3()), log = this.#log;
    log.push([this.#real, this.#now.t, e.x, e.y, e.z, l.x, l.y, l.z, camera.fov, camera.near, this.view === 'sky' ? 1 : 0]);
    while (log[0][0] < this.#real - LOG) log.shift();
  }

  /** The film a clip shows: what the director made of it, or, when somebody flew the camera or changed the speed, just what was watched last. */
  get wanted() {
    const log = this.#log, long = log.length > 1 ? log.at(-1)[0] - log[0][0] : 0;
    return this.touched && long > 1 ? new Flown(long > LONGEST ? log.filter((x) => x[0] >= log.at(-1)[0] - LONGEST) : log) : direct(this.facts, this.cams);
  }

  /** While a clip is made, it is told which second to show. */
  make(film) { this.making = film; this.#part = -1; this.kept ??= { s: this.s, playing: this.playing }; if (!film) { Object.assign(this, this.kept); this.kept = null; this.playing = false; } }
}
