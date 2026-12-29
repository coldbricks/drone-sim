// Runs the smashing (smash.js) away from the picture. It also prepares the buildings on a second stage nobody sees (settle.js), and keeps them like that.
import { yaw } from './glue.js';
import { MADE, form } from './kit.js';
import { PLANS } from './plans.js';
import { measured, openings, raise as realBlocks } from './real.js';
import { settle } from './settle.js';
import { STEP, Smash } from './smash.js';
import { SIZES } from './smash.wgsl.js';

const GRID = SIZES.grid, CALM = 0.05; // slower than this counts as standing still, in m/s
let S, stage, run = 0, owed = 0, awake = false, still = 0, tired = 0, burst = null, hung = -1, broken = 0, bounds = null, there = false, quake = null;
let stamp = 0; // counts everything that is added: a report that was on its way already does not have the newest things yet
const born = new Map(); // balls and parts of the drone: their own number -> stamp
let groups = 0, single = new Map(); // balls and parts of the drone: their own number -> place among the things
const cracks = []; // panes a blow of air breaks: { i, at }
const bombs = new Map(), fuses = [], blasts = []; // what blows up when it breaks or hits something: place among the things -> { reach, out, p, v }
const built = [], ready = new Map(), spare = [], land = [null, null];
let line = Promise.resolve(); // the stage takes one building at a time

const begin = Smash.create().then((s) => { S = s; stage = s.twin(); S.singles = 160; S.clear(); const flat = new Float32Array(GRID * GRID); stage.ground(flat, -128, -128, 0.25); });

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const turn = (q, v) => { const t = cross(q, v).map((x) => 2 * x), u = cross(q, t); return [v[0] + q[3] * t[0] + u[0], v[1] + q[3] * t[1] + u[1], v[2] + q[3] * t[2] + u[2]]; };
const spin = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const side1 = (n) => { const s = n[2] >= 0 ? 1 : -1, a = -1 / (s + n[2]); return [1 + s * n[0] * n[0] * a, s * n[0] * n[1] * a, -s * n[0]]; }; // the same two directions as in smash.wgsl.js

/** Gets a building ready to be put somewhere. real: { plan, part } of one that stands on the map (town.js). Gives back what the picture needs of it. */
function cook(kind, real = null) {
  if (!ready.has(kind)) ready.set(kind, line = line.then(async () => {
    const plan = PLANS[kind], shape = real && measured(real.plan), blocks = plan ? plan.blocks() : realBlocks(shape, real.part), c = await settle(stage, blocks, plan ?? { firm: shape.firm, sound: true });
    return { kind, ...c, shape, look: looks(blocks, c.at), opens: real && openings(shape, blocks), tall: Math.max(...blocks.map((b) => b.p[1] + b.s[1] / 2)) };
  }));
  return ready.get(kind);
}

/** Puts a finished building on the ground. */
function raise({ list, bonds, at, colors, n, kind }, [x, y, z], a, group) {
  const q = yaw(a), put = (p) => { const v = turn(q, p); return [v[0] + x, v[1] + y, v[2] + z]; };
  const things = list.map((t, i) => ({ ...t, p: put(at.subarray(8 * i, 8 * i + 3)), q: spin(q, at.subarray(8 * i + 4, 8 * i + 8)), group }));
  const glue = bonds.map((b) => {
    const n0 = turn(at.subarray(8 * b.a + 4, 8 * b.a + 8), b.n), n1 = turn(q, n0), s0 = side1(n0), t0 = cross(n0, s0), s1 = side1(n1), t1 = cross(n1, s1), force = b.force.slice();
    for (let k = 0; k < force.length; k += 5) { const w = turn(q, [0, 1, 2].map((i) => n0[i] * force[k] + s0[i] * force[k + 1] + t0[i] * force[k + 2])); force[k] = dot(w, n1); force[k + 1] = dot(w, s1); force[k + 2] = dot(w, t1); }
    return { ...b, force, lb: b.b < 0 ? b.lb.map(put) : b.lb };
  });
  const first = S.add(things, glue, colors), bond = S.last;
  if (first < 0) return null;
  S.keep(first, n, bond, glue.length);
  const b = { kind, first, n, bond, bonds: glue.length, stamp: ++stamp, glass: things.flatMap((t, i) => (t.made === MADE.glass ? [[first + i, t.p]] : [])) };
  built.push(b);
  list.forEach((t, i) => { if (t.boom) bombs.set(first + i, { reach: 8, out: 21 }); });
  bounds ??= [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; // so that it notices the drone
  for (const t of things) for (let k = 0; k < 3; k++) { if (t.p[k] < bounds[k]) bounds[k] = t.p[k]; if (t.p[k] > bounds[k + 3]) bounds[k + 3] = t.p[k]; }
  return b;
}

/** Something blows up, and what else can blow up around it does so, too, a moment later. */
function blow(i, p) {
  const b = bombs.get(i);
  if (!b) return;
  bombs.delete(i);
  blasts.push({ p, reach: b.reach, out: b.out });
  S.smash([i]);
  for (const [id, j] of single) if (j === i) { single.delete(id); if (j === hung) { hung = -1; S.rope = null; } S.remove([j]); }
  for (const [j, c] of bombs) if (c.p && Math.hypot(...c.p.map((x, k) => x - p[k])) < 1.3 * b.reach) fuses.push({ j, at: S.time + 0.06 + 0.3 * Math.random() });
}

const wake = () => { awake = true; still = tired = 0; };
/** Everything that was thrown or came off the drone. */
const sweep = (which = () => true) => { const gone = [...single].filter(([id, i]) => which(id, i)); S.remove(gone.map(([, i]) => i)); for (const [id, i] of gone) { single.delete(id); if (i === hung) hung = -1; } };
const put = (id, t) => { const i = S.put(t); if (i >= 0) { single.set(id, i); born.set(id, ++stamp); } wake(); return i; };

/** What the picture needs to know of the blocks: four times four numbers each, see blocks.js. at: where they stand. */
function looks(blocks, at) {
  const look = new Float32Array(blocks.length * 16);
  blocks.forEach((b, i) => look.set([...b.s, b.m, ...(at ? at.subarray(8 * i, 8 * i + 3) : b.p), (b.bare ?? 63) + 64 * (b.out ?? 6), ...(at ? at.subarray(8 * i + 4, 8 * i + 8) : b.q ?? [0, 0, 0, 1]), form(b), (b.skin ?? 0) + 32 * (b.inner ?? b.skin ?? 0) + 1024 * (b.style ?? 0), b.tint ?? 0, b.innerTint ?? b.tint ?? 0], 16 * i));
  return look;
}

const jobs = {
  /** One building is cleared away for good. */
  drop({ first }) { const i = built.findIndex((b) => b.first === first); if (i < 0) return; const [b] = built.splice(i, 1); for (const j of [...bombs.keys()]) if (j >= first && j < first + b.n) bombs.delete(j); S.drop(first); },
  /** Real ones nobody looks at anymore. */
  forget({ kinds }) { for (const k of kinds) if (!built.some((b) => b.kind === k)) ready.delete(k); },
  sketch({ kind }) { return { look: looks(PLANS[kind].blocks()) }; },
  /** real: { shape, part } of a real building (real.js) instead of one of the plans. */
  async cook({ kind, real }) { const c = await cook(kind, real); return { cooked: { kind, n: c.n, look: c.look, opens: c.opens, tall: c.tall, still: c.still, shape: c.shape } }; },
  /** Heights as the graphics card read them back: rows from south to north, 5000 added, 0 for nothing. pads: the concrete under buildings, { x, z, w, d, turn, top }. */
  ground({ px, x, z, half, pads, which }) {
    const y = new Float32Array(GRID * GRID), cell = 2 * half / GRID;
    let low = Infinity;
    for (let i = 0; i < px.length; i++) if (px[i] > 0 && px[i] < low) low = px[i];
    for (let j = 0; j < GRID; j++) for (let i = 0, a = (GRID - 1 - j) * GRID, b = j * GRID; i < GRID; i++) { const h = px[a + i]; y[b + i] = (h > 0 ? h : low) - 5000; }
    for (const p of pads) {
      const c = Math.cos(p.turn), s = Math.sin(p.turn), r = Math.hypot(p.w, p.d) / 2 + cell, i0 = Math.max(0, Math.floor((p.x - r - x + half) / cell)), i1 = Math.min(GRID - 1, Math.ceil((p.x + r - x + half) / cell)), j0 = Math.max(0, Math.floor((p.z - r - z + half) / cell)), j1 = Math.min(GRID - 1, Math.ceil((p.z + r - z + half) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const u = x - half + (i + 0.5) * cell - p.x, v = z - half + (j + 0.5) * cell - p.z; if (Math.abs(u * c - v * s) < p.w / 2 && Math.abs(u * s + v * c) < p.d / 2) y[j * GRID + i] = p.top; }
    }
    S.ground(y, x - half, z - half, cell, which);
    land[which] = { x, z, half };
  },
  async build({ kind, at, turn: a, run: from }) {
    const c = await cook(kind);
    if (from !== run) return { built: null };
    const b = raise(c, at, a, groups = groups % 250 + 1);
    return { built: b ? { first: b.first, n: b.n, stamp: b.stamp } : { no: 'full' } };
  },
  ball({ id, p, v, r, mass, boom }) { const i = put(id, { p, v, ball: r, mass, made: MADE.steel, grip: 0.5, w: [0, 0, 0] }); if (boom && i >= 0) bombs.set(i, { ...boom, p, v, at: stamp }); },
  hang({ id, r, mass, p, length }) { if (hung >= 0) { S.rope = null; hung = -1; } if (id) { hung = put(id, { p: [p[0], p[1] - length, p[2]], ball: r, mass, made: MADE.steel, grip: 0.5 }); S.rope = { i: hung, length }; } wake(); },
  parts({ list }) { for (const t of list) put(t.id, { ...t, mass: Math.max(0.03, t.s[0] * t.s[1] * t.s[2] * 420), made: MADE.plastic, grip: 0.5, part: true }); },
  burst(d) { burst = d; wake(); },
  /** A blow of air: glass within reach bursts, the closest first. */
  shock({ p, reach }) { for (const b of built) for (const [i, q] of b.glass) { const far = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (far < reach) cracks.push({ i, at: S.time + far / 343 + 0.03 * Math.random() }); } if (cracks.length) wake(); },
  quake({ hard, long }) { quake = { hard, long, t: 0 }; wake(); },
  gone({ ids }) { sweep((id) => ids.includes(id)); },
  sweep({ balls, parts }) { sweep((id) => (id > 0 ? balls : parts)); },
  again() { cracks.length = 0; sweep(); for (const b of built) S.again(b.first, b.n, b.bond, b.bonds); broken = 0; awake = false; burst = quake = null; },
  clear({ run: n }) { cracks.length = 0; S.clear(); single = new Map(); built.length = 0; bombs.clear(); fuses.length = blasts.length = 0; hung = -1; run = n; broken = 0; awake = false; bounds = burst = quake = null; land[1] = null; S.noGround(1); },
  /** back: memory that can be used again. */
  async tick({ dt, p, v, wide, back }) {
    if (back) spare.push(back);
    if (p && !there) there = true;
    if (p && bounds && !awake) { const far = 1.5 + wide + 0.15 * Math.hypot(...v); if (p.every((x, i) => x > bounds[i] - far && x < bounds[i + 3] + far)) wake(); }
    if (p && hung >= 0 && !awake && Math.hypot(...v) > 0.15) wake(); // the ball on the cable has to come along
    owed = Math.min(owed + dt, 6 * STEP);
    if (!awake) { owed = 0; return null; }
    let n = Math.floor(owed / STEP + 1e-6);
    if (!n) return null;
    owed -= n * STEP;
    S.fly(p, v, wide);
    if (quake) { quake.t += n * STEP; const k = quake.hard * Math.min(1, quake.t * 2, (quake.long - quake.t) * 0.7), w = quake.t; S.push = k > 0 ? [k * (Math.sin(w * 13.1) + 0.7 * Math.sin(w * 21.7)), -9.81 + 0.4 * k * Math.sin(w * 17.3), k * (Math.cos(w * 11.3) + 0.7 * Math.sin(w * 24.1 + 1))] : [0, -9.81, 0]; if (k <= 0) quake = null; still = 0; }
    const steps = n, bang = blasts.shift();
    if (bang) { S.burst(bang.p, bang.reach, [0, 0.3 * bang.out, 0], bang.out); S.steps(1); n--; }
    if (burst && n) { S.burst(burst.p, burst.reach, burst.v, burst.out); burst = null; S.steps(1); n--; }
    if (cracks.length) { const now = cracks.filter((c) => c.at <= S.time + n * STEP).map((c) => c.i); if (now.length) { S.smash(now); cracks.splice(0, cracks.length, ...cracks.filter((c) => !now.includes(c.i))); } still = 0; }
    if (n) S.steps(n);
    const seen = stamp, r = await S.report(spare.pop());
    if (bombs.size) {
      for (let i = 0; i < r.hits.length; i += 7) if (r.hits[i + 4] & 0x200 && bombs.has(r.hits[i + 6])) blow(r.hits[i + 6], [...r.hits.subarray(i, i + 3)]);
      for (const [i, b] of bombs) { // what was thrown goes off when something stops it
        if (b.at > seen) continue;
        const q = [...r.pose.subarray(8 * i, 8 * i + 3)], u = b.p && q.map((x, k) => (x - b.p[k]) / (steps * STEP));
        if (b.v && u && Math.hypot(...u.map((x, k) => x - b.v[k])) > 7) { blow(i, q); continue; }
        if (b.v && u) b.v = u;
        b.p = q;
      }
      for (const f of fuses.splice(0)) if (f.at <= S.time) { if (bombs.has(f.j)) blow(f.j, [...r.pose.subarray(8 * f.j, 8 * f.j + 3)]); } else fuses.push(f);
      if (fuses.length || blasts.length) still = 0;
    }
    if (born.size > 600) for (const id of born.keys()) if (!single.has(id)) born.delete(id);
    broken += r.broken;
    tired += n * STEP;
    still = r.fast < CALM || (tired > 12 && r.moving < 3) || (tired > 40 && r.moving < 0.002 * r.n) ? still + n : 0;
    if (still > 60) awake = false;
    bounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 2; i < r.n; i++) if (r.pose[8 * i + 1] > -4000) for (let k = 0; k < 3; k++) { const x = r.pose[8 * i + k]; if (x < bounds[k]) bounds[k] = x; if (x > bounds[k + 3]) bounds[k + 3] = x; }
    return { time: r.time, seen, pose: r.pose, n: r.n, hits: r.hits, crash: r.drone, down: r.down, broken, fast: r.fast, moving: r.moving, contacts: r.contacts, hung, single: [...single].filter(([id]) => born.get(id) <= seen), awake, bang };
  },
};

self.onmessage = async ({ data }) => {
  const { do: what, ask } = data, tick = what === 'tick', then = run;
  let out;
  try { await begin; out = await jobs[what](data); if (S.lost) throw new Error(S.lost); } catch (err) { return self.postMessage({ ask, tick, error: err.message ?? String(err) }); }
  if (tick || ask) self.postMessage({ ask, tick, ...out, run: tick ? then : run }, out?.pose ? [out.pose.buffer, out.hits.buffer] : []);
};
