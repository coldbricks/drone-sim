// Adds up what a hit does, from what the physics says about every piece: how much of it moves and how fast, what broke, what flew farthest, how many g the ball took, and how the ground shakes under the one who looks on.
import { G, blow, shake, size } from './newton.js';

export const NAMES = ['A BRICK', 'CONCRETE', 'A BOARD', 'STEEL', 'PLASTIC', 'GLASS', 'A STONE', 'DRYWALL', 'SHEET METAL'], LONG = 12, RATE = 120; // seconds on the strips, and how many dots of the ground's one has
const SUM = 1 / 30, FELT = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'], WORDS = ['NOT FELT', 'WEAK', 'WEAK', 'LIGHT', 'MODERATE', 'STRONG', 'VERY STRONG', 'SEVERE', 'VIOLENT', 'EXTREME'];
const WAVES = [{ hz: 21, fast: 900, part: 0.35, dies: 0.12 }, { hz: 6.5, fast: 220, part: 1, dies: 0.07 }]; // what comes first through the ground, and what comes after it along the top

/** How strong that feels, on the scale from I to X (Modified Mercalli), from how fast the ground moves in mm/s (Wald 1999). */
export function feels(v) {
  const cm = v / 10, x = cm > 5.8 ? 3.47 * Math.log10(cm) + 2.35 : 2.1 * Math.log10(Math.max(1e-6, cm)) + 3.4, i = Math.min(9, Math.max(0, Math.round(x) - 1));
  return { level: FELT[i], word: WORDS[i], n: i + 1 };
}

/** The needle of a seismograph: every blow comes over the ground a moment later, and rings out. */
export class Needle {
  list = new Float32Array(LONG * RATE); // the last seconds, the newest at `end`
  end = 0;
  most = 0;
  #t = null;
  #due = [];
  #rings = WAVES.map(() => [0, 0]);
  #odd = 1;

  /** energy: joules, far: meters from here, t: when. */
  blow(energy, far, t) {
    const v = shake(energy, far);
    if (v < 1e-3) return;
    this.#odd = (this.#odd * 16807) % 2147483647; // the blows of a thousand bricks do not all push the same way
    const way = (this.#odd % 1000 / 1000 < 0.5 ? -1 : 1) * (0.6 + 0.4 * (this.#odd % 97) / 97);
    WAVES.forEach((w, k) => this.#due.push({ at: t + far / w.fast, k, v: v * w.part * way }));
  }

  /** Writes on until then. push(t): how fast the ground moves by itself, in an earthquake. */
  write(t, push = null) {
    if (this.#t === null || t < this.#t - 1 || t > this.#t + LONG) { this.#t = t; return; }
    while (this.#t + 1 / RATE <= t) {
      this.#t += 1 / RATE;
      for (const d of this.#due) if (d.at <= this.#t) this.#rings[d.k][0] += d.v;
      this.#due = this.#due.filter((d) => d.at > this.#t);
      let y = push?.(this.#t) ?? 0;
      WAVES.forEach((w, k) => { const r = this.#rings[k], a = 2 * Math.PI * w.hz / RATE, e = Math.exp(-w.dies * a), [x, z] = r; r[0] = e * (x * Math.cos(a) - z * Math.sin(a)); r[1] = e * (x * Math.sin(a) + z * Math.cos(a)); y += r[1]; });
      this.list[this.end = (this.end + 1) % this.list.length] = y;
      if (Math.abs(y) > this.most) this.most = Math.abs(y);
    }
  }
}

export class Sums {
  hit = null; // the last one: { name, kg, v, energy, momentum, tnt, size, g, far }
  now = { moving: 0, pieces: 0, tons: 0 }; // what moves right now, in joules and in pieces
  peak = 0;
  broken = 0; // joints since then, and all there are
  bonds = 0;
  moved = 0; // kilograms that are not where they were
  fastest = null; // { v, name }
  farthest = null; // { far, name }
  strip = new Float32Array(LONG * 30); // what was in motion, 30 times a second
  end = 0;
  needle = new Needle();
  #next = -Infinity;
  #broke = 0; // since everything was cleared away, and how much of that was there before the last hit
  #was = 0;
  #gone = 0;
  #had = 0;
  #ball = null;
  #quake = null;
  #boom = null; // something blew up, so far away

  /** Something was thrown, or began to shake. id: which ball it is, home: where the one stands who looks on. */
  start({ name, kg = 0, v = 0, id = null, quake = null }, t) {
    this.hit = { name, kg, g: 0, struck: false, quake: Boolean(quake), ...blow(kg, v), v };
    if (quake) { const M = 6.7 + Math.log10(quake.hard / 16); Object.assign(this.hit, { size: M, energy: 10 ** (1.5 * M + 4.8) }); } // right on top of one that size the ground moves like this (Northridge 1994: 1.8 m/s)
    this.#ball = id === null ? null : { id, v: null, at: 0, there: false, most: 1.5 * v + 40 };
    this.#quake = quake && { ...quake, at: t };
    this.peak = 0;
    this.#was = this.#broke;
    this.#had = this.#gone;
    this.broken = this.moved = 0;
    this.fastest = this.farthest = null;
    this.needle.most = 0;
    this.#next = -Infinity;
  }

  clear() {
    this.hit = this.fastest = this.farthest = this.#ball = this.#quake = null;
    this.now = { moving: 0, pieces: 0, tons: 0 };
    this.peak = this.broken = this.bonds = this.moved = this.#broke = this.#was = this.#gone = this.#had = 0;
    this.#next = -Infinity;
    this.strip.fill(0);
    this.needle = new Needle();
  }

  /** One report of the physics. built: [{ first, n, mass, bonds }], now and was: where everything is and was (8 numbers each), base: where it stood, look: what it is made of (the fourth of 16), single: Map id -> place, hits: 7 numbers each, home: [x, y, z]. */
  take({ t, dt, built, now, was, base, look, single, hits, broken, home, bang = null }) {
    if (!(dt > 0)) return;
    this.#broke = broken;
    this.broken = Math.max(0, broken - this.#was);
    const { hit } = this, b = this.#ball, i = b ? single.get(b.id) : undefined;
    if (i !== undefined) { // what threw itself at it
      const o = 8 * i, v = [0, 1, 2].map((k) => (now[o + k] - was[o + k]) / dt), known = b.there && was[o + 1] > -4000 && Math.hypot(...v) < b.most; // in the first report its place still has somebody else before it
      b.there = true;
      if (known && b.v && t - b.at > 0) {
        const g = Math.hypot(v[0] - b.v[0], v[1] - b.v[1] + G * dt, v[2] - b.v[2]) / dt / G;
        if (g > 4 && !hit.struck) { hit.struck = true; Object.assign(hit, blow(hit.kg, Math.hypot(...b.v)), { v: Math.hypot(...b.v) }); }
        if (hit.struck && g > hit.g) hit.g = g;
        const lost = hit.struck ? 0.5 * hit.kg * (b.v[0] ** 2 + b.v[1] ** 2 + b.v[2] ** 2 - v[0] ** 2 - v[1] ** 2 - v[2] ** 2) + hit.kg * G * (was[o + 1] - now[o + 1]) : 0; // what it does not have anymore went into the ground, or into the house, and from there into the ground
        if (lost > 100) this.needle.blow(lost, hit.far ??= Math.hypot(now[o] - home[0], now[o + 2] - home[2]), t);
      }
      if (known) { b.v = v; b.at = t; }
    }
    let sum = 0, x = 0, z = 0; // where it hit the hardest is where the shaking comes from
    for (let k = 0; k < hits.length; k += 7) { const e = hits[k + 3]; if (!(e > 0)) continue; sum += e; x += e * hits[k]; z += e * hits[k + 2]; }
    if (sum > 0) { const far = Math.hypot(x / sum - home[0], z / sum - home[2]); if (hit) hit.far ??= far; this.needle.blow(sum, far, t); }
    const q = this.#quake;
    if (q && t - q.at > q.long + 1) this.#quake = null;
    this.needle.write(t, q && ((s) => { const w = s - q.at, k = q.hard * Math.min(1, w * 2, (q.long - w) * 0.7); return k > 0 ? 1000 * k * (Math.cos(w * 13.1) / 13.1 + 0.7 * Math.cos(w * 21.7) / 21.7) : 0; })); // the push of the physics, summed up over time

    if (bang) { this.#boom = Math.hypot(bang.p[0] - home[0], bang.p[2] - home[2]); this.#next = t + 0.05; } // it takes a moment until everything flies
    if (t < this.#next) return;
    this.#next = Math.max(this.#next, t - SUM) + SUM;
    let joules = 0, pieces = 0, kg = 0, moved = 0, bonds = 0, fast = 0, far = 0, who = -1, whose = -1;
    for (const { first, n, mass, bonds: m = 0 } of built) {
      if (first === undefined || !mass) continue;
      bonds += m;
      for (let k = 0; k < n; k++) {
        const o = 8 * (first + k), y = now[o + 1];
        if (y < -4000 || was[o + 1] < -4000) { moved += mass[k]; continue; }
        const dx = now[o] - was[o], dy = y - was[o + 1], dz = now[o + 2] - was[o + 2], v = Math.sqrt(dx * dx + dy * dy + dz * dz) / dt, away = Math.hypot(now[o] - base[o], now[o + 2] - base[o + 2]);
        if (now[o + 3] > 0.75 || away > 0.5 || Math.abs(y - base[o + 1]) > 0.5) moved += mass[k];
        if (v > 0.3 && v < 300) { joules += 0.5 * mass[k] * v * v; pieces++; kg += mass[k]; if (v > fast && mass[k] > 0.4) { fast = v; who = first + k; } }
        if (away > far && now[o + 3] < 1 && mass[k] > 0.4) { far = away; whose = first + k; }
      }
    }
    this.now = { moving: joules, pieces, tons: kg };
    if (this.#boom !== null) { this.needle.blow(joules, this.#boom, t); if (hit) hit.far ??= this.#boom; this.#boom = null; }
    this.bonds = bonds;
    this.#gone = moved;
    this.moved = Math.max(0, moved - this.#had);
    if (hit) {
      if (joules > this.peak) this.peak = joules;
      if (who >= 0 && fast > (this.fastest?.v ?? 1)) this.fastest = { v: fast, name: NAMES[look[16 * who + 3]] ?? 'SOMETHING' };
      if (whose >= 0 && far > (this.farthest?.far ?? 1)) this.farthest = { far, name: NAMES[look[16 * whose + 3]] ?? 'SOMETHING' };
    }
    this.strip[this.end = (this.end + 1) % this.strip.length] = joules;
  }

  /** How large the earthquake was: of the ball, or of all that came down with it. */
  get size() { return this.hit?.quake ? this.hit.size : size(Math.max(this.hit?.energy ?? 0, this.peak)); }
}
