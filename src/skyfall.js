// Planes that somebody brings down. Whatever is in the air is looked at once per picture: does it touch one of them? Then the plane comes apart where it was hit (downed.js), some of its fuel burns, everybody on board leaves it on a parachute, and every part of it
// falls on its own way until it is on the ground, or in a house. Numbers in, numbers out: in meters, in the frame of the smashing, x to the east, y up, z to the south. main.js brings the planes and the weapons along, and draws what is left of them.
import { BUILD, comesApart, gap, snaps, spun, trim, weightOf, within } from './downed.js';

const STEP = 1 / 120, MOST = 44, SHREDS = 46, HARD = 9; // so many parts at once; faster than that, in m/s, whatever hits the ground goes to pieces, and from so many on downwards one hears it
/** How many leave it: everybody has a seat that throws them out, and a parachute. */
export const ABOARD = { a320: 12, b737: 12, b767: 14, b777: 16, a380: 22, e170: 9, crj9: 8, e145: 7, cl60: 4, c130: 5, c17: 6, c172: 2, heli: 4, as35: 3 };
const size = (v) => Math.hypot(...v), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Which of these things touches which plane on its way from the last picture to this one. planes: [{ id, model, long, p, q, was }], things: [{ id, p, was, r, reach }]: reach: of its explosion, it goes off a bit before it is there. Gives the first hit of each plane: [{ plane, thing, at: in lengths of the plane, p: where }]. */
export function meets(planes, things) {
  const hits = [];
  for (const plane of planes) {
    let first = null;
    for (const t of things) {
      const near = Math.max(t.r, 0.22 * (t.reach ?? 0)), a = t.was.map((x, k) => x - plane.was[k]), b = t.p.map((x, k) => x - plane.p[k]), d = b.map((x, k) => x - a[k]), l = size(d), u = l ? clamp(-(a[0] * d[0] + a[1] * d[1] + a[2] * d[2]) / (l * l), 0, 1) : 0;
      if (Math.hypot(...a.map((x, k) => x + u * d[k])) > 0.75 * plane.long + near) continue; // it goes past all of it
      for (let i = 0, n = Math.min(40, Math.max(1, Math.ceil(l / Math.max(0.6, 0.5 * near)))); i <= n; i++) {
        const v = i / n, spot = a.map((x, k) => x + v * d[k]), at = within({ p: [0, 0, 0], q: plane.q, long: plane.long }, spot);
        if (gap(plane.model, at) * plane.long > near) continue;
        if (!first || v < first.v) first = { v, plane, thing: t, at, p: spot.map((x, k) => x + plane.was[k] + v * (plane.p[k] - plane.was[k])) };
        break;
      }
    }
    if (first) hits.push(first);
  }
  return hits;
}

/** Is something in front of a plane, so that whoever aims there hits that instead? plane: { far } or null, far: how far away that is, or null when there is nothing. One that stands on the ground has it right behind itself. */
export const hidden = (plane, far) => Boolean(plane && far !== null && far !== undefined && far < 0.85 * plane.far - 30);

export class Skyfall {
  parts = []; // { part, looks, id, burns, fuel, low: how high the ground is under it, seen: when that was found out, down: it was on the ground, rests: for how long it has been lying still, trail }
  chutes = []; // { p, v, t, opens, wide, down, turn, sway }
  count = 0; // so many planes came down
  #left = 0;
  #id = 0;

  /** floor(x, y, z): how high the ground or a roof is there, or null when nobody knows. told: { burst(p, v, kg): fuel burns in the air, crash({ p, v, mass, r, kg, part }): something hit the ground hard, down(plane, by): one more, lands(chute) }. luck(): 0 to 1. */
  constructor({ floor = () => null, told = {}, luck = Math.random } = {}) { Object.assign(this, { floor, told, luck }); }

  clear() { this.parts = []; this.chutes = []; this.count = 0; this.#left = 0; }
  get busy() { return this.parts.length > 0 || this.chutes.length > 0; }
  /** Is anything of it still in the air, or sliding? */
  get falls() { return this.parts.some((e) => !(e.rests > 0.5)); }

  /** One of them is hit. plane: { id, model, long, p, q, v, up: how much higher its nose is than the way it goes, looks, down: it stands on the ground }, at: where, in its own lengths, reach: of what blew up there, or 0. */
  hit(plane, at, { reach = 0, by = null } = {}) {
    const { model, long, p, q, v } = plane, { luck } = this, b = BUILD[model] ?? BUILD.a320, speed = size(v), kg = weightOf(model, long) * b.fuel, burns = reach > 0 || luck() < 0.75;
    const parts = comesApart({ model, long, p, q, v, set: plane.down ? null : trim(model, long, speed, plane.up ?? 0) }, at, { reach, burns, luck }), wing = (e) => (e.has.left ? 0.36 : 0) + (e.has.right ? 0.36 : 0) + (e.has.hull && e.has.hull[0] < 0 && e.has.hull[1] > 0 ? 0.28 : 0);
    const spill = burns ? (reach ? 0.3 : 0.1) * kg : 0, spot = p.map((x, k) => x + spun(q, at)[k] * long);
    for (const part of parts) this.#add(part, plane.looks, burns ? (part.has.hull || luck() < 0.7 ? 1 : 0.4) : 0, (kg - spill) * wing(part));
    if (spill > 5) this.told.burst?.(spot, v, spill);
    for (let i = 0, n = ABOARD[model] ?? 6; i < n; i++) {
      const back = -0.36 + 0.62 * (i + luck()) / n, from = spun(q, [0, b.r, back]), up = spun(q, [0, 1, 0]), wait = 0.1 + 1.5 * luck(), out = 17 + 9 * luck();
      this.chutes.push({ p: p.map((x, k) => x + from[k] * long), v: v.map((x, k) => 0.8 * x + out * (0.75 * up[k] + (k === 1 ? 0.35 : 0)) + 5 * (luck() - 0.5)), t: -wait, ride: [...v], opens: 1 + 0.9 * luck(), wide: 0, down: false, turn: 2 * Math.PI * luck(), sway: 2 * Math.PI * luck(), dye: Math.floor(4 * luck()) });
    }
    this.chutes.splice(0, Math.max(0, this.chutes.length - 90));
    this.count++;
    this.told.down?.(plane, by);
    return parts;
  }

  #add(part, looks, burns, fuel, more = {}) {
    const e = { part, looks, id: ++this.#id, burns, fuel, luck: this.luck(), low: null, seen: Infinity, down: false, rests: 0, t: 0, ...more };
    this.parts.push(e);
    while (this.parts.length > MOST) { const old = this.parts.findIndex((x) => x.rests > 1); this.parts.splice(old < 0 ? 0 : old, 1); }
    return e;
  }

  /** Something blew up: what lies around there is thrown away. */
  blown(p, reach, out) {
    for (const e of this.parts) {
      const d = e.part.p.map((x, k) => x - p[k]), far = Math.max(0, size(d) - 0.4 * e.part.size), hard = far > 1.6 * reach ? 0 : out * (1 - far / (1.6 * reach)) * clamp(9000 / e.part.mass, 0.12, 1.2);
      if (hard < 0.6) continue;
      const l = size(d) || 1;
      e.part.v = e.part.v.map((x, k) => x + hard * (0.75 * d[k] / l + (k === 1 ? 0.55 : 0)));
      e.part.w = e.part.w.map((x) => x + (this.luck() - 0.5) * Math.min(6, hard));
      e.rests = e.slides = 0; e.seen = Infinity;
    }
  }

  /** wind: [x, y, z] in m/s. */
  step(dt, wind = [0, 0, 0]) {
    this.#left = Math.min(0.1, this.#left + dt);
    const n = Math.floor(this.#left / STEP);
    this.#left -= n * STEP;
    for (const e of [...this.parts]) {
      const { part } = e;
      e.t += dt;
      e.seen += dt;
      if (e.burns) e.burns = Math.min(2, e.burns + (e.down ? dt / 50 : 0)); // on the ground it burns out: from 1 to 2 it only stays black
      if (e.rests > 0.5) { if (e.seen > 0.7) { e.seen = 0; const low = this.floor(...part.p); if (low !== null && low < e.low - 0.4) { e.rests = e.slides = 0; e.low = low; } } continue; } // the ground under it is gone
      const high = part.p[1] - (e.low ?? -1e9), near = high < part.size + 12 + 0.12 * size(part.v);
      if (e.seen > (near ? 0.05 : high < 150 ? 0.2 : 0.6)) { e.seen = 0; const x = part.p.map((c, k) => c + 0.05 * part.v[k]); e.low = this.floor(...x) ?? e.low; }
      let hard = 0, was = null;
      for (let i = 0; i < n && !hard; i++) { was = [...part.v]; hard = part.step(STEP, wind, near ? e.low : null); if (hard && !e.down) break; hard = 0; }
      if (part.p.some((x) => !Number.isFinite(x)) || part.p[1] < -3000) { this.parts.splice(this.parts.indexOf(e), 1); continue; }
      if (hard) { this.#lands(e, was); continue; }
      if (!e.down) { const off = snaps(part); if (off) { this.parts.splice(this.parts.indexOf(e), 1); for (const p of off) this.#add(p, e.looks, e.burns, e.fuel / off.length, { t: e.t }); this.told.snap?.(part.p); } } else e.rests = size(part.v) < 0.5 && size(part.w) < 0.2 ? e.rests + dt : 0;
      if (e.down && (e.slides = (e.slides ?? 0) + dt) > 40) e.rests = 1; // nobody slides forever
    }
    this.#float(dt, wind);
  }

  /** It is on the ground now, or on a roof. was: how fast it was right before that. */
  #lands(e, was) {
    const { part } = e, { luck } = this, speed = size(was);
    e.down = true;
    if (speed < HARD) return;
    this.told.crash?.({ p: [part.p[0], e.low, part.p[2]], v: was, mass: part.mass, r: clamp(0.35 * part.size, 0.4, 3), kg: e.fuel, burns: e.burns > 0, part });
    if (speed < SHREDS && part.has.hull === null) return; // a wing that flutters down stays a wing
    const { hull, left, right } = part.has, bits = [], cuts = speed > SHREDS ? 3 : 2;
    if (hull) { const l = hull[1] - hull[0], m = l > 0.5 ? cuts : l > 0.24 ? 2 : 1, at = Array.from({ length: m + 1 }, (_, i) => hull[0] + l * (i === 0 || i === m ? i / m : (i + 0.4 * (luck() - 0.5)) / m)); for (let i = 0; i < m; i++) bits.push({ hull: [at[i], at[i + 1]], left: null, right: null }); }
    for (const [k, s] of [['left', left], ['right', right]]) if (s) bits.push({ hull: null, left: null, right: null, [k]: s });
    this.parts.splice(this.parts.indexOf(e), 1);
    const [x, , z] = was, keeps = speed > 120 ? 0.3 : speed > SHREDS ? 0.42 : 0.6, up = Math.min(17, 0.12 * speed);
    for (const has of bits) {
      const p = part.piece(has);
      p.v = [x * keeps * (0.6 + 0.8 * luck()) + 0.1 * speed * (luck() - 0.5), up * (0.4 + luck()), z * keeps * (0.6 + 0.8 * luck()) + 0.1 * speed * (luck() - 0.5)];
      p.w = [0, 1, 2].map(() => (luck() - 0.5) * Math.min(9, 0.12 * speed));
      p.set = null;
      this.#add(p, e.looks, e.burns ? 1 : 0, 0, { down: true, low: e.low, seen: 0, t: 0 });
    }
  }

  /** Those on the parachutes. */
  #float(dt, wind) {
    for (const c of this.chutes) {
      c.t += dt;
      if (c.t < 0) { c.p = c.p.map((x, k) => x + c.ride[k] * dt); continue; } // still in there
      if (c.down) continue;
      c.wide = clamp((c.t - c.opens) / 0.8, 0, 1);
      const k = c.wide ? 2.4 * c.wide + 0.2 : 0.12, goes = [wind[0], c.wide ? -5.4 : 0, wind[2]];
      for (let i = 0; i < 3; i++) c.v[i] += (goes[i] - c.v[i]) * Math.min(1, k * dt * (i === 1 && !c.wide ? 0.3 : 1));
      c.v[1] -= 9.81 * dt * (1 - c.wide);
      c.p = c.p.map((x, i) => x + c.v[i] * dt);
      c.seen = (c.seen ?? 1) + dt;
      if (c.seen > 0.35) { c.seen = 0; c.low = this.floor(...c.p); }
      if (c.low !== null && c.low !== undefined && c.p[1] <= c.low) { c.p[1] = c.low; c.down = true; c.landed = c.t; this.told.lands?.(c); }
    }
    this.chutes = this.chutes.filter((c) => !(c.down && c.t - c.landed > 40) && c.t < 900);
  }

  /** Which plane somebody looks at: the one closest to the cross, no farther from it than it looks large, or a degree and a half. eye, dir: in the frame, planes: as above. Gives { plane, far }, or null. */
  static aimed(planes, eye, dir, { most = 9000, wide = 0.026 } = {}) {
    let best = null;
    for (const plane of planes) {
      const d = plane.p.map((x, k) => x - eye[k]), far = size(d), along = d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2];
      if (along < 4 || far > most) continue;
      const off = Math.acos(Math.min(1, along / far)) / (wide + 0.5 * plane.long / far);
      if (off < (best?.off ?? 1)) best = { plane, far, off };
    }
    return best;
  }
}
