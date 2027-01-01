// What is left of a plane that something hit: it comes apart where it was hit, and every part of it falls the way it has to. Nobody decided that a plane without its left wing rolls over: its wings, its tail and its hull
// are strips the air pushes on, each one for itself, and what is missing does not push anymore. A wing that is alone flutters down like a leaf, and a hull without a tail tumbles.
// Numbers in, numbers out. Lengths along the plane count in its own length: its nose is at -0.5, its tail at 0.5, x is to the right, y up. Outside x is east, y up and z south, in meters.
const G = 9.81, STEP = 1 / 120, AIR = 1.225;

/** How each kind is built. kg: its weight for every cubic meter of its length, r: half as wide as its hull, wing: from where to where it has wings, tail: from there on whatever is beside the hull is its tail, or an engine back there,
 *  half: half its span, area: of its wings, for every square meter of its length, rear: how much of its weight is in the back, fuel: how much of its weight burns. */
export const BUILD = {
  a320: { kg: 1.2, r: 0.053, wing: [-0.22, 0.13], tail: 0.25, half: 0.477, area: 0.086, rear: 0.12, fuel: 0.16 },
  b737: { kg: 1.05, r: 0.048, wing: [-0.2, 0.14], tail: 0.25, half: 0.395, area: 0.08, rear: 0.12, fuel: 0.16 },
  b767: { kg: 0.95, r: 0.047, wing: [-0.15, 0.15], tail: 0.25, half: 0.422, area: 0.095, rear: 0.12, fuel: 0.2 },
  b777: { kg: 0.93, r: 0.043, wing: [-0.2, 0.2], tail: 0.26, half: 0.447, area: 0.105, rear: 0.12, fuel: 0.24 },
  a380: { kg: 1.25, r: 0.054, wing: [-0.25, 0.3], tail: 0.31, half: 0.579, area: 0.16, rear: 0.12, fuel: 0.26 },
  e170: { kg: 1.3, r: 0.048, wing: [-0.2, 0.15], tail: 0.25, half: 0.432, area: 0.08, rear: 0.12, fuel: 0.15 },
  crj9: { kg: 0.73, r: 0.038, wing: [-0.06, 0.145], tail: 0.146, half: 0.32, area: 0.053, rear: 0.26, fuel: 0.14 },
  e145: { kg: 0.75, r: 0.037, wing: [-0.06, 0.142], tail: 0.143, half: 0.343, area: 0.057, rear: 0.26, fuel: 0.14 },
  cl60: { kg: 1.9, r: 0.061, wing: [-0.16, 0.098], tail: 0.099, half: 0.467, area: 0.11, rear: 0.26, fuel: 0.2 },
  c130: { kg: 2.2, r: 0.064, wing: [-0.2, 0.06], tail: 0.2, half: 0.588, area: 0.18, rear: 0.12, fuel: 0.2 },
  c17: { kg: 1.34, r: 0.064, wing: [-0.3, 0.12], tail: 0.22, half: 0.487, area: 0.126, rear: 0.13, fuel: 0.2 },
  c172: { kg: 1.84, r: 0.071, wing: [-0.32, -0.04], tail: 0.15, half: 0.678, area: 0.235, rear: 0.08, fuel: 0.1 },
  heli: { kg: 1.6, r: 0.13, wing: null, tail: 0.02, half: 0.13, area: 0, rear: 0.12, fuel: 0.12 },
  as35: { kg: 1.6, r: 0.13, wing: null, tail: 0.02, half: 0.13, area: 0, rear: 0.1, fuel: 0.12 },
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const weightOf = (model, long) => (BUILD[model] ?? BUILD.a320).kg * long ** 3;

// ------------------------------------------------ turning things
const mul = ([ax, ay, az, aw], [bx, by, bz, bw]) => [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
export const spun = ([x, y, z, w], [a, b, c]) => { const tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx]; };
const back = ([x, y, z, w], v) => spun([-x, -y, -z, w], v);
const about = (axis, a) => { const s = Math.sin(a / 2); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(a / 2)]; };
/** How a plane lies that flies that way, in degrees: way from the north, up its nose, over to the right. */
export const lies = (way, up = 0, bank = 0) => { const R = Math.PI / 180; return mul(mul(about([0, 1, 0], -way * R), about([1, 0, 0], up * R)), about([0, 0, 1], -bank * R)); };

// ------------------------------------------------ what the air does

/** Lift and drag of something flat at that angle, any angle: up to about fifteen degrees it is a wing, after that a door in the wind. */
export function polar(a) {
  const s = Math.sin(a), c = Math.cos(a), off = clamp((Math.abs(a) - 0.24) / 0.12, 0, 1), k = off * off * (3 - 2 * off), l0 = 5 * a, d0 = 0.018 + 0.05 * l0 * l0, l1 = 1.1 * 2 * s * c, d1 = 0.03 + 1.25 * s * s;
  return [l0 + (l1 - l0) * k, d0 + (d1 - d0) * k];
}

/** How far it is from the front of a wing to its back, k: how far out, 0 to 1, and where the air lifts it, all in lengths. */
const deepAt = (b, k) => b.area / 2 * (1.36 - 0.72 * k) / (b.half - b.r), lifts = (b) => 0.03 + (b.wing[0] + b.wing[1]) / 2;

/** All the strips of a whole plane: { at: where in lengths, s: how large in square lengths, deep: from its front to its back, how: 'wing' lies flat, 'fin' stands, 'hull' is round, of: 'left', 'right' or 'hull', x: how far out on that wing, or how far back }. */
export function strips(model) {
  const b = BUILD[model] ?? BUILD.a320, out = [];
  if (b.wing) for (const side of [-1, 1]) for (const k of [0.17, 0.5, 0.83]) { const x = b.r + (b.half - b.r) * k, deep = deepAt(b, k), s = deep * (b.half - b.r) / 3; out.push({ at: [side * x, 0, lifts(b) + deep / 4], s, how: 'wing', of: side < 0 ? 'left' : 'right', x, deep }); }
  const S = b.area || 0.05;
  if (b.wing) for (const side of [-1, 1]) out.push({ at: [side * 0.08, 0.02, 0.44], s: S * 0.13, how: 'wing', of: 'hull', x: 0.44, deep: 0.06, tail: true });
  out.push({ at: [0, 0.07, b.wing ? 0.42 : 0.45], s: S * (b.wing ? 0.19 : 0.12), how: 'fin', of: 'hull', x: 0.42, deep: 0.08, tail: true });
  for (let i = 0; i < 6; i++) { const z = -0.5 + (i + 0.5) / 6; out.push({ at: [0, 0, z], s: 2 * b.r * (b.wing || z < 0.15 ? 1 : 0.3) / 6, how: 'hull', of: 'hull', x: z }); }
  return out;
}
/** Where its weight is: [x, y, z, share]. */
function lumps(model) {
  const b = BUILD[model] ?? BUILD.a320, out = [], wings = b.wing ? (b.rear > 0.2 ? 0.28 : 0.42) : 0, hull = 1 - wings - b.rear;
  if (b.wing) for (const side of [-1, 1]) for (const [k, w] of [[0.1, 0.4], [0.35, 0.35], [0.7, 0.25]]) out.push([side * (b.r + (b.half - b.r) * k), 0, lifts(b) + 0.19 * deepAt(b, k), wings / 2 * w, side < 0 ? 'left' : 'right']);
  for (let i = 0; i < 8; i++) out.push([0, 0, -0.46 + 0.74 * i / 7, hull / 8, 'hull']);
  for (const z of b.rear > 0.2 ? [0.2, 0.26, 0.42] : [0.36, 0.42, 0.46]) out.push([0, b.r * 0.6, z, b.rear / 3, 'hull']);
  return out;
}

/** How far a spot is from the closest part of a whole plane, all of it in its own lengths: nothing is left when it touches. */
export function gap(model, [x, y, z]) {
  const b = BUILD[model] ?? BUILD.a320, a = Math.abs(x), to = (p, q, thick) => { const d = q.map((v, k) => v - p[k]), l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, t = clamp(((a - p[0]) * d[0] + (y - p[1]) * d[1] + (z - p[2]) * d[2]) / l, 0, 1); return Math.hypot(a - p[0] - t * d[0], y - p[1] - t * d[1], z - p[2] - t * d[2]) - thick; };
  if (!b.wing) return Math.max(0, Math.min(to([0, 0, -0.34], [0, 0, 0], 0.13), to([0, 0.03, 0], [0, 0.07, 0.48], 0.03), Math.hypot(Math.max(0, Math.hypot(x, z + 0.1) - 0.45), y - 0.14) - 0.012));
  const k = clamp((a - b.r) / (b.half - b.r), 0, 1), deep = deepAt(b, k), mid = b.wing[0] + deepAt(b, 0) / 2 + k * (b.wing[1] - deepAt(b, 1) / 2 - b.wing[0] - deepAt(b, 0) / 2);
  return Math.max(0, Math.min(to([0, 0, -0.5 + b.r], [0, 0, 0.42], b.r), Math.hypot(Math.max(0, a - b.half), Math.max(0, Math.abs(y) - 0.015), Math.max(0, Math.abs(z - mid) - deep / 2)), to([0, 0.02, 0.4], [0, 0.18, 0.47], 0.035), to([0, 0.03, 0.43], [0.16, 0.03, 0.47], 0.025)));
}

/** What a part of a plane has: hull: from where to where of it, left and right: from where to where of that wing, each of them null when it is gone. */
const holds = (has, of, at) => { const s = has[of]; return Boolean(s) && at >= s[0] && at < s[1]; };
export const WHOLE = { hull: [-0.5, 0.5], left: [0, 1], right: [0, 1] };

export class Part {
  t = 0;

  /** model, long: which plane, and how long it is in meters. has: what of it. p: where the middle of the whole plane would be, q: how it lies, v, w: how fast, and how it turns, in turns of a radian around the axes outside. set: how its strips are set, see trim(). burns: 0 to 1. */
  constructor({ model, long, has, p, q, v, w = [0, 0, 0], set = null, burns = 0, id = 0, heavy = weightOf(model, long), rotor = 0 }) {
    Object.assign(this, { model, long, has, q: [...q], v: [...v], w: [...w], burns, id, heavy, set, rotor });
    const wing = (l) => (l[4] === 'hull' ? l[2] : Math.abs(l[0])), mine = lumps(model).filter((l) => holds(has, l[4], wing(l))), all = mine.reduce((s, l) => s + l[3], 0) || 0.01;
    this.mass = heavy * all;
    this.mid = [0, 1, 2].map((k) => (mine.length ? mine.reduce((s, l) => s + l[k] * l[3], 0) / all : k === 2 ? ((has.hull?.[0] ?? 0) + (has.hull?.[1] ?? 0)) / 2 : 0)); // where its weight is, in lengths
    if (!mine.length && !has.hull) this.mid[0] = has.left ? -(has.left[0] + has.left[1]) / 2 : (has.right[0] + has.right[1]) / 2;
    const near = 0.02, I = [near ** 2, near ** 2, near ** 2];
    for (const l of mine) { const d = [0, 1, 2].map((k) => l[k] - this.mid[k]), f = l[3] / all; I[0] += f * (d[1] ** 2 + d[2] ** 2); I[1] += f * (d[0] ** 2 + d[2] ** 2); I[2] += f * (d[0] ** 2 + d[1] ** 2); }
    this.turns = I.map((i) => i * this.mass * long * long);
    const at = spun(this.q, this.mid.map((x) => x * long));
    this.p = p.map((x, k) => x + at[k]);
    this.strips = strips(model).filter((s) => holds(has, s.of, s.x));
    // where it touches the ground
    const b = BUILD[model] ?? BUILD.a320, feet = [], tips = [has.left, has.right];
    if (has.hull) for (let i = 0, n = Math.max(2, Math.ceil((has.hull[1] - has.hull[0]) / 0.12)); i <= n; i++) { const z = has.hull[0] + (has.hull[1] - has.hull[0]) * i / n, r = b.r * (z < -0.44 || z > 0.4 ? 0.5 : 0.95) * (b.wing || z < 0.1 ? 1 : 0.3); feet.push([0, r, z], [0, -r, z], [r, 0, z], [-r, 0, z]); }
    if (has.hull && has.hull[1] > 0.45) feet.push([0, 0.17, 0.46], ...(b.wing ? [[0.15, 0.03, 0.46], [-0.15, 0.03, 0.46]] : []));
    if (b.wing) tips.forEach((s, j) => { if (s) for (const k of [Math.max(b.r, s[0]), (Math.max(b.r, s[0]) + Math.min(b.half, s[1])) / 2, Math.min(b.half, s[1])]) { const u = clamp((k - b.r) / (b.half - b.r), 0, 1), z = b.wing[0] + deepAt(b, 0) / 2 + u * (b.wing[1] - deepAt(b, 1) / 2 - b.wing[0] - deepAt(b, 0) / 2), d = deepAt(b, u) / 2; for (const e of [-d, d]) feet.push([(j ? 1 : -1) * k, 0.012, z + e], [(j ? 1 : -1) * k, -0.012, z + e]); } });
    this.feet = feet;
    // a torn end is blunt: the air piles up in it
    this.open = has.hull ? Math.PI * (BUILD[model] ?? BUILD.a320).r ** 2 * long * long * ((has.hull[0] > -0.49 ? 0.8 : 0) + (has.hull[1] < 0.49 ? 0.25 : 0)) : 0;
  }

  /** Where the middle of the whole plane would be: that is what gets drawn. */
  get whole() { const at = spun(this.q, this.mid.map((x) => x * this.long)); return this.p.map((x, k) => x - at[k]); }
  /** How far it reaches around its middle, in meters. */
  get size() { const { hull, left, right } = this.has, b = BUILD[this.model] ?? BUILD.a320, wing = Math.max(left?.[1] > 0 ? Math.min(left[1], b.half) - (hull || right ? 0 : left[0]) : 0, right?.[1] > 0 ? Math.min(right[1], b.half) - (hull || left ? 0 : right[0]) : 0); return this.long * Math.max(b.r, hull ? (hull[1] - hull[0]) / 2 : 0, hull || (left && right) ? wing : wing / 2); }

  /** What the air does to it right now: { F: in newtons, outside, M: in newton meters, in its own axes, load: how much each of its wings and its tail carries }. */
  air(wind = [0, 0, 0]) {
    const { q, w, long, mid, set } = this, v = back(q, this.v.map((x, k) => x - wind[k])), o = back(q, w), F = [0, 0, 0], M = [0, 0, 0], load = { left: 0, right: 0, tail: 0 }, dense = AIR * Math.exp(-Math.max(0, this.p[1]) / 8800);
    for (const s of this.strips) {
      const r = s.at.map((x, k) => (x - mid[k]) * long), area = s.s * long * long;
      let f, u = [v[0] + o[1] * r[2] - o[2] * r[1], v[1] + o[2] * r[0] - o[0] * r[2], v[2] + o[0] * r[1] - o[1] * r[0]];
      if (s.how === 'hull') { // round: across it the air pushes, along it hardly
        const c = Math.hypot(u[0], u[1]), k = -0.5 * dense * area * 0.9 * c;
        f = [k * u[0], k * u[1], -0.5 * dense * area * 0.012 * Math.abs(u[2]) * u[2]];
      } else {
        const side = s.how === 'fin' ? 0 : 1, lean = s.how === 'fin' ? 0 : set?.[s.tail ? 'tail' : 'wing'] ?? 0, a0 = Math.atan2(-u[side], -u[2]), deep = s.deep * long * (u[2] < 0 ? 1 : -1) * (1 - clamp((Math.min(Math.abs(a0), Math.PI - Math.abs(a0)) - 0.2) / 0.7, 0, 1));
        // as long as the air follows it, it lifts at a quarter of its depth, and what counts is how the air meets it at three quarters: so a wing that is alone never glides on its edge, it turns over and flutters
        u = [u[0] + o[1] * deep / 4, u[1] - o[0] * deep / 4, u[2]];
        r[2] -= deep / 4;
        const n = u[side], ahead = -u[2], V2 = n * n + ahead * ahead, V = Math.sqrt(V2);
        if (V < 0.1) continue;
        const [cl, cd] = polar(Math.atan2(-n, ahead) + lean), Q = 0.5 * dense * V2 * area;
        f = [0, 0, 0];
        f[side] = Q * (cl * ahead / V - cd * n / V);
        f[2] = Q * (cl * n / V + cd * ahead / V);
        load[s.tail ? 'tail' : s.of] += Math.abs(f[side]);
      }
      for (let k = 0; k < 3; k++) F[k] += f[k];
      M[0] += r[1] * f[2] - r[2] * f[1]; M[1] += r[2] * f[0] - r[0] * f[2]; M[2] += r[0] * f[1] - r[1] * f[0];
    }
    // whatever is long turns its broad side to the air that comes along it: Munk's moment. The tail of a whole plane is there to be stronger than that
    const { hull, left, right } = this.has, b = BUILD[this.model] ?? BUILD.a320, wide = b.wing ? (b.half - b.r) * long : 0, flat = (s) => (s ? Math.max(0, Math.min(1, s[1] / b.half) - Math.max(b.r, s[0]) / b.half) : 0), wing = b.wing ? (flat(left) + flat(right)) * wide * Math.PI * (b.area / 2 / (b.half - b.r) * long / 2) ** 2 * dense : 0, tube = hull ? dense * Math.PI * (b.r * long) ** 2 * (hull[1] - hull[0]) * long : 0;
    M[0] += tube * v[1] * v[2]; M[1] -= tube * v[0] * v[2]; M[2] -= wing * v[1] * v[0];
    if (this.open) { const k = -0.5 * dense * this.open * Math.hypot(...v); for (let i = 0; i < 3; i++) F[i] += k * v[i]; }
    if (this.rotor > 0) F[1] += this.rotor * this.mass * G; // what its rotor still carries
    return { F: spun(q, F), M, load };
  }

  /** What the ground does to it: it holds it up, and whatever slides over it is slowed down. low: how high the ground is there. Adds to F and M, and gives how fast it came down, or 0 when nothing of it touches. */
  #ground(low, F, M) {
    const { q, p, w, long, mass, mid } = this, in1 = [];
    for (const f of this.feet) { const r = spun(q, f.map((x, k) => (x - mid[k]) * long)), deep = low - p[1] - r[1]; if (deep > 0) in1.push([r, deep]); }
    let hard = 0;
    for (const [r, deep] of in1) {
      const u = [this.v[0] + w[1] * r[2] - w[2] * r[1], this.v[1] + w[2] * r[0] - w[0] * r[2], this.v[2] + w[0] * r[1] - w[1] * r[0]], share = mass / Math.max(3, in1.length), N = Math.max(0, share * (420 * Math.min(1.5, deep) - 26 * u[1])), slide = Math.hypot(u[0], u[2]), rub = Math.min(0.62 * N, share * 60 * slide), f = [slide ? -rub * u[0] / slide : 0, N, slide ? -rub * u[2] / slide : 0];
      hard = Math.max(hard, -u[1]);
      for (let k = 0; k < 3; k++) F[k] += f[k];
      const m = back(q, [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]);
      for (let k = 0; k < 3; k++) M[k] += m[k];
    }
    return in1.length ? Math.max(0.01, hard) : 0;
  }

  /** One step of a hundred and twentieth of a second. low: how high the ground is there, if it is anywhere near. Gives how fast it hit that, or 0. */
  step(dt = STEP, wind = undefined, low = null) {
    const { F, M, load } = this.air(wind), hard = low === null ? 0 : this.#ground(low, F, M), I = this.turns, o = back(this.q, this.w), g = [I[0] * o[0], I[1] * o[1], I[2] * o[2]];
    this.load = load;
    for (let k = 0; k < 3; k++) this.v[k] += F[k] / this.mass * dt;
    this.v[1] -= G * dt;
    const a = [(M[0] - (o[1] * g[2] - o[2] * g[1])) / I[0], (M[1] - (o[2] * g[0] - o[0] * g[2])) / I[1], (M[2] - (o[0] * g[1] - o[1] * g[0])) / I[2]];
    for (let k = 0; k < 3; k++) o[k] = clamp(o[k] + clamp(a[k], -60, 60) * dt, -14, 14);
    this.w = spun(this.q, o);
    const [x, y, z] = this.w, l = Math.hypot(x, y, z);
    if (l > 1e-6) { const q = mul(about([x / l, y / l, z / l], l * dt), this.q), n = Math.hypot(...q); this.q = q.map((c) => c / n); }
    for (let k = 0; k < 3; k++) this.p[k] += this.v[k] * dt;
    if (this.rotor > 0) this.rotor = Math.max(0, this.rotor - 0.18 * dt);
    if (hard) for (let k = 0; k < 3; k++) this.w[k] *= 1 - Math.min(1, 1.6 * dt); // what bends takes the turning out of it
    this.t += dt;
    return hard;
  }

  /** The same plane, but only what of it has, as a part of its own. */
  piece(has, more = {}) {
    const { model, long, q, v, w, set, burns, heavy } = this, one = new Part({ model, long, has, p: this.whole, q, v, w, set, burns, heavy, ...more }), r = one.p.map((x, k) => x - this.p[k]);
    one.v = [v[0] + w[1] * r[2] - w[2] * r[1], v[1] + w[2] * r[0] - w[0] * r[2], v[2] + w[0] * r[1] - w[1] * r[0]].map((x, k) => x + (more.kick?.[k] ?? 0)); // it goes on the way that part of the plane went
    return one;
  }
}

/** How the wings and the tail of a plane are set, so that it flies on the way it does right now: they carry all of it, and nothing turns it. up: how much higher its nose is than the way it goes, in degrees. */
export function trim(model, long, speed, up = 0) {
  const b = BUILD[model] ?? BUILD.a320;
  if (!b.wing) return null;
  const Q = 0.5 * AIR * Math.max(35, speed) ** 2, S = b.area * long * long, heavy = weightOf(model, long), wing = clamp(heavy * G / (Q * S) / 5, 0, 0.23) - up * Math.PI / 180;
  const whole = new Part({ model, long, has: WHOLE, p: [0, 0, 0], q: lies(0, up), v: [0, 0, -Math.max(35, speed)], set: { wing, tail: 0 } }), { set } = whole;
  for (let i = 0; i < 4; i++) for (const [k, off] of [['tail', () => whole.air().M[0]], ['wing', () => whole.air().F[1] - heavy * G]]) { // both of them until nothing is left over
    const a = off(), was = set[k];
    set[k] = was + 0.004;
    const slope = (off() - a) / 0.004;
    set[k] = clamp(was - (slope ? a / slope : 0), was - 0.12, was + 0.12);
  }
  return set;
}

/** Which spot of a plane something hit: in its own lengths. p, q: where its middle is, and how it lies, at: where it was hit. */
export const within = ({ p, q, long }, at) => back(q, at.map((x, k) => x - p[k])).map((x) => x / long);

/** It comes apart. plane: { model, long, p, q, v, set }. at: where it was hit, in its own lengths, reach: how far the blow goes, in meters, 0 for something that only flew through it, burns: does it burn? luck(): 0 to 1. Gives its parts. */
export function comesApart({ model, long, p, q, v, set, w }, at, { reach = 0, burns = false, luck = Math.random } = {}) {
  const b = BUILD[model] ?? BUILD.a320, whole = new Part({ model, long, has: WHOLE, p, q, v, w, set, burns: burns ? 1 : 0 }), wide = reach / long, [x, , z] = at, side = x < 0 ? 'left' : 'right', out = [];
  const kick = (from, hard) => { const d = [from[0] - x, from[1] - at[1], from[2] - z], l = Math.hypot(...d) || 1; return spun(q, d.map((c) => c / l * hard)); }, throws = (part) => { const hard = reach ? clamp(5200 * reach * reach / Math.max(900, part.mass), 1.5, 26) : 1.5, k = kick(part.mid, hard); part.v = part.v.map((c, i) => c + k[i]); part.w = part.w.map((c) => c + (luck() - 0.5) * Math.min(5, 1 + hard / 6)); return part; };
  if (!b.wing) { // a helicopter: its tail comes off, and nothing holds it against its own rotor anymore
    const cut = clamp(z, 0.08, 0.3), cabin = whole.piece({ hull: [-0.5, cut], left: [0, 1], right: [0, 1] }, { rotor: reach > 6 ? 0.35 : 0.8 });
    cabin.w = [0.3 * (luck() - 0.5), (luck() < 0.5 ? -1 : 1) * (4 + 3 * luck()), 0.3 * (luck() - 0.5)];
    return [throws(whole.piece({ hull: [cut, 0.5], left: null, right: null })), cabin];
  }
  const has = { hull: [...WHOLE.hull], left: [...WHOLE.left], right: [...WHOLE.right] }, wing = Math.abs(x) > b.r + 0.01 && z < b.tail, hulls = [];
  const lose = (s, from) => { if (!has[s] || from >= has[s][1]) return; out.push(whole.piece({ hull: null, left: null, right: null, [s]: [from, has[s][1]] })); has[s] = from > b.r * 1.3 ? [has[s][0], from] : null; };
  if (wing) lose(side, clamp(Math.abs(x) - 0.3 * wide, b.r, 0.8 * b.half));
  if (!wing || wide > 0.16) {
    const cut = clamp(wing ? z + 0.3 * (luck() - 0.5) : z, -0.36, 0.34);
    hulls.push(...(wide > 0.7 ? [[-0.5, clamp(cut - 0.12, -0.4, 0.2)], [clamp(cut - 0.12, -0.4, 0.2), 0.5]] : [[-0.5, cut], [cut, 0.5]]));
    if (wide > 0.7 || (cut > b.wing[0] + 0.02 && cut < b.wing[1] - 0.02 && wide > 0.12)) { lose(side === 'left' ? 'left' : 'right', b.r); if (wide > 0.3) lose(side === 'left' ? 'right' : 'left', b.r); } // right between the wings, where the fuel is
  } else hulls.push(has.hull);
  const holds2 = hulls.length < 2 ? 0 : hulls[0][1] > (b.wing[0] + b.wing[1]) / 2 ? 0 : 1; // the half with the middle of the wings keeps what is left of them
  hulls.forEach((hull, i) => out.push(whole.piece({ hull, left: i === holds2 ? has.left : null, right: i === holds2 ? has.right : null })));
  return out.map(throws);
}

/** Too much for its wings: what comes off now? Gives the parts it is from now on, or null when everything holds. */
export function snaps(part) {
  const { load, has, heavy } = part, most = 1.9 * heavy * G; // each of them: almost four times what it carries in level flight
  if (!load || !has.hull) return null;
  for (const s of ['left', 'right']) if (has[s] && load[s] > most) return [part.piece({ hull: null, left: null, right: null, [s]: has[s] }), part.piece({ ...has, [s]: null })];
  if (load.tail > 0.9 * heavy * G && has.hull[1] > 0.45 && has.hull[0] < 0.1) return [part.piece({ hull: [0.32, has.hull[1]], left: null, right: null }), part.piece({ ...has, hull: [has.hull[0], 0.32] })];
  return null;
}

/** How large the ball of fire is when this much fuel burns at once, in meters across, and for how long it burns, in seconds. */
export const ball = (kg) => [5.8 * Math.cbrt(kg), 0.45 * Math.cbrt(kg)];
