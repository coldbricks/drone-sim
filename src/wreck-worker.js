// Runs the smashing (smash.js) away from the picture. Nothing else is done here that takes long, or everything that falls would stand still for a moment: buildings are made in cook-worker.js.
import { MADE } from './kit.js';
import { STEP, Smash } from './smash.js';
import { SIZES } from './smash.wgsl.js';

const GRID = SIZES.grid, CALM = 0.05; // slower than this counts as standing still, in m/s
let S, run = 0, awake = false, still = 0, tired = 0, burst = null, hung = -1, broken = 0, bounds = null, there = false, quake = null, burns = false;
let stamp = 0; // counts everything that is added: a report that was on its way already does not have the newest things yet
const born = new Map(); // balls and parts of the drone: their own number -> stamp
let groups = 0, single = new Map(); // balls and parts of the drone: their own number -> place among the things
const cracks = []; // panes a blow of air breaks: { i, at }
const bombs = new Map(), fuses = [], blasts = []; // what blows up when it breaks or hits something: place among the things -> { reach, out, p, v }
const built = [], spare = [], land = [null, null];
const packs = new Map(), waiting = new Map(); // kind -> what cook-worker.js made of it; and who waits for that
let cook = null, told = 0; // the way to it
let done = 0, pressed = 0; // when the last answer was ready, and how long the steps take, measured by the time they stand for: over 1 it falls behind

const begin = Smash.create().then((s) => { S = s; S.singles = 160; S.clear(); });

/** A finished building, as soon as it is here. made: which one it has to be at least, as a house may be made anew. */
const pack = (kind, made = 0) => (packs.get(kind)?.made >= made ? packs.get(kind) : new Promise((ok) => { waiting.set(kind, [...(waiting.get(kind) ?? []), ok]); }));

/** Puts a finished building on the ground. */
function raise(c, [x, y, z], a, group, more = {}) {
  const { pack: p, kind, box } = c, first = S.place(p, { at: [x, y, z], turn: a, group, ...more }), bond = S.last;
  if (first < 0) return null;
  const co = Math.cos(a), si = Math.sin(a), put = (u, v, w) => [x + u * co + w * si, y + v, z - u * si + w * co], b = { kind, first, n: p.n, bond, bonds: p.m, stamp: ++stamp, glass: c.glass.map((i) => [first + i, put(...p.pose.subarray(8 * i, 8 * i + 3))]) };
  built.push(b);
  for (const i of c.booms) bombs.set(first + i, { reach: 8, out: 21 });
  if (c.crowns) { // trees, never turned: they notice a drone one by one, not all of the place
    b.crowns = c.crowns.map((q) => q.map((v, k) => v + [x, y, z][k % 3]));
    Object.assign(b, { pack: p, group, from: c.from, felled: new Set() });
    b.rest = Float32Array.from({ length: 3 * p.n }, (_, k) => p.pose[8 * Math.floor(k / 3) + k % 3] + [x, y, z][k % 3]);
    return b;
  }
  bounds ??= [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; // so that it notices the drone
  for (let e = 0; e < 8; e++) { const q = put(box[e & 1 ? 3 : 0], box[e & 2 ? 4 : 1], box[e & 4 ? 5 : 2]); for (let k = 0; k < 3; k++) { if (q[k] < bounds[k]) bounds[k] = q[k]; if (q[k] > bounds[k + 3]) bounds[k + 3] = q[k]; } }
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

const jobs = {
  /** One building is cleared away for good. */
  drop({ first }) { const i = built.findIndex((b) => b.first === first); if (i < 0) return; const [b] = built.splice(i, 1); for (const j of [...bombs.keys()]) if (j >= first && j < first + b.n) bombs.delete(j); S.drop(first); },
  /** Real ones nobody looks at anymore. */
  forget({ kinds }) { for (const k of kinds) if (!built.some((b) => b.kind === k)) packs.delete(k); },
  port({ port }) { cook = port; port.onmessage = ({ data }) => { packs.set(data.kind, data); for (const ok of waiting.get(data.kind) ?? []) ok(data); waiting.delete(data.kind); }; },
  /** Heights as the graphics card read them back: rows from south to north, 5000 added, 0 for nothing. pads: the concrete under buildings, { x, z, w, d, turn, top }. */
  ground({ px, x, z, half, pads, which }) {
    const y = new Float32Array(GRID * GRID), cell = 2 * half / GRID;
    let low = Infinity;
    for (let i = 0; i < px.length; i++) if (px[i] > 0 && px[i] < low) low = px[i];
    if (low === Infinity) { S.noGround(which); land[which] = null; return; } // nothing of the ground is there yet
    for (let j = 0; j < GRID; j++) for (let i = 0, a = (GRID - 1 - j) * GRID, b = j * GRID; i < GRID; i++) { const h = px[a + i]; y[b + i] = (h > 0 ? h : low) - 5000; }
    for (const p of pads) {
      const c = Math.cos(p.turn), s = Math.sin(p.turn), r = Math.hypot(p.w, p.d) / 2 + cell, i0 = Math.max(0, Math.floor((p.x - r - x + half) / cell)), i1 = Math.min(GRID - 1, Math.ceil((p.x + r - x + half) / cell)), j0 = Math.max(0, Math.floor((p.z - r - z + half) / cell)), j1 = Math.min(GRID - 1, Math.ceil((p.z + r - z + half) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const u = x - half + (i + 0.5) * cell - p.x, v = z - half + (j + 0.5) * cell - p.z; if (Math.abs(u * c - v * s) < p.w / 2 && Math.abs(u * s + v * c) < p.d / 2) y[j * GRID + i] = p.top; }
    }
    S.ground(y, x - half, z - half, cell, which);
    land[which] = { x, z, half };
  },
  /** q, v: for a vehicle that comes out of the traffic: how it lies on the road, and how fast it is. */
  async build({ kind, made, at, turn: a, run: from, q, v, w }) {
    const c = await pack(kind, made), f = new Float32Array(c.pack.thing);
    if (from !== run) return { built: null };
    const b = raise(c, at, a, groups = groups % 250 + 1, v && { q, v, w });
    if (b && v) wake();
    return { built: b ? { first: b.first, n: b.n, stamp: b.stamp, time: S.time, bonds: b.bonds, mass: Float32Array.from({ length: b.n }, (_, i) => f[16 * i + 7]) } : { no: 'full' } };
  },
  ball({ id, p, v, r, mass, boom }) { const i = put(id, { p, v, ball: r, mass, made: MADE.steel, grip: 0.5, w: [0, 0, 0] }); if (boom && i >= 0) bombs.set(i, { ...boom, p, v, at: stamp }); },
  hang({ id, r, mass, p, length }) { if (hung >= 0) { S.rope = null; hung = -1; } if (id) { hung = put(id, { p: [p[0], p[1] - length, p[2]], ball: r, mass, made: MADE.steel, grip: 0.5 }); S.rope = { i: hung, length }; } wake(); },
  parts({ list }) { for (const t of list) put(t.id, { ...t, mass: Math.max(0.03, t.s[0] * t.s[1] * t.s[2] * 420), made: MADE.plastic, grip: 0.5, part: true }); },
  burst(d) { burst = d; wake(); },
  /** Something burns: as long as it does, nobody here goes to sleep. ids: what is gone now. */
  burnt({ on, ids = [] }) { burns = on; if (ids.length) S.smash(ids); wake(); },

  /** A blow of air: glass within reach bursts, the closest first. */
  shock({ p, reach }) { for (const b of built) for (const [i, q] of b.glass) { const far = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (far < reach) cracks.push({ i, at: S.time + far / 343 + 0.03 * Math.random() }); } if (cracks.length) wake(); },
  quake({ hard, long }) { quake = { hard, long, t: 0 }; wake(); },
  gone({ ids }) { sweep((id) => ids.includes(id)); },
  sweep({ balls, parts }) { sweep((id) => (id > 0 ? balls : parts)); },
  clear({ run: n }) { cracks.length = 0; S.clear(); single = new Map(); built.length = 0; bombs.clear(); fuses.length = blasts.length = 0; hung = -1; run = n; broken = 0; awake = burns = false; bounds = burst = quake = null; land[1] = null; S.noGround(1); },
  /** n steps. back: memory that can be used again. The next question may come while this one is still being worked on. */
  async tick({ n, p, v, wide, back, single: one = false }) {
    if (back) spare.push(back);
    if (p && !there) there = true;
    if (p && !awake) { const far = 1.5 + wide + 0.15 * Math.hypot(...v), in1 = (q) => p.every((x, i) => x > q[i] - far && x < q[i + 3] + far); if ((bounds && in1(bounds)) || built.some((b) => b.crowns?.some(in1))) wake(); }
    if (p && hung >= 0 && !awake && Math.hypot(...v) > 0.15) wake(); // the ball on the cable has to come along
    if (!awake) return null;
    const began = performance.now(), mine = run;
    S.fly(p, v, wide);
    if (quake) { quake.t += n * STEP; const k = quake.hard * Math.min(1, quake.t * 2, (quake.long - quake.t) * 0.7), w = quake.t; S.push = k > 0 ? [k * (Math.sin(w * 13.1) + 0.7 * Math.sin(w * 21.7)), -9.81 + 0.4 * k * Math.sin(w * 17.3), k * (Math.cos(w * 11.3) + 0.7 * Math.sin(w * 24.1 + 1))] : [0, -9.81, 0]; if (k <= 0) quake = null; still = 0; }
    const steps = n, bang = blasts.shift();
    if (bang) { S.burst(bang.p, bang.reach, [0, 0.3 * bang.out, 0], bang.out); S.steps(1); n--; }
    if (burst && n) { S.burst(burst.p, burst.reach, burst.v, burst.out); burst = null; S.steps(1); n--; }
    if (cracks.length) { const now = cracks.filter((c) => c.at <= S.time + n * STEP).map((c) => c.i); if (now.length) { S.smash(now); cracks.splice(0, cracks.length, ...cracks.filter((c) => !now.includes(c.i))); } still = 0; }
    if (n) S.steps(n, { single: one });
    const seen = stamp, r = await S.report(spare.pop()), now = performance.now();
    if (mine !== run) return { time: r.time, pose: r.pose, hits: r.hits, n: r.n, awake }; // everything was cleared away in the meantime: nothing of this counts
    pressed += ((now - Math.max(began, done)) / (1000 * steps * STEP) - pressed) * 0.15;
    done = now;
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
    if (burns) still = tired = 0; // whatever burns gives way sooner or later
    if (born.size > 600) for (const id of born.keys()) if (!single.has(id)) born.delete(id);
    broken += r.broken;
    tired += n * STEP;
    still = r.fast < CALM || (tired > 12 && r.moving < 3) || (tired > 40 && r.moving < 0.002 * r.n) ? still + n : 0;
    if (still > 60) awake = false;
    if (cook && r.moving > 150 && now > told) { cook.postMessage({ busy: 260, full: pressed > 0.85 }); told = now + 120; } // it gets by with less of the graphics card as long as so much is falling, and with nothing when the physics does not keep up
    bounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    const woods = built.filter((b) => b.crowns), stands = (i) => woods.some((b) => i >= b.first && i < b.first + b.n && Math.abs(r.pose[8 * i] - b.rest[3 * (i - b.first)]) + Math.abs(r.pose[8 * i + 1] - b.rest[3 * (i - b.first) + 1]) + Math.abs(r.pose[8 * i + 2] - b.rest[3 * (i - b.first) + 2]) < 0.6);
    for (const b of woods) if (b.felled.size < b.from.length) b.from.forEach((a, t) => { // whose trunk is out of its place
      if (b.felled.has(t) || stands(b.first + a + 1)) return;
      b.felled.add(t);
      S.fell(b.pack, b.first, b.group, a, b.from[t + 1] ?? b.n);
    });
    for (let i = 2; i < r.n; i++) if (r.pose[8 * i + 1] > -4000 && !(woods.length && stands(i))) for (let k = 0; k < 3; k++) { const x = r.pose[8 * i + k]; if (x < bounds[k]) bounds[k] = x; if (x > bounds[k + 3]) bounds[k + 3] = x; }
    return { time: r.time, seen, pose: r.pose, n: r.n, hits: r.hits, crash: r.drone, down: r.down, broken, fast: r.fast, moving: r.moving, contacts: r.contacts, hung, single: [...single].filter(([id]) => born.get(id) <= seen), awake, bang };
  },
};

self.onmessage = async ({ data }) => {
  const { do: what, ask } = data, tick = what === 'tick', then = run;
  let out;
  try { await begin; out = await jobs[what](data); if (S.lost) throw new Error(S.lost); } catch (err) { return self.postMessage({ ask, tick, error: err.message ?? String(err) }); }
  if (tick || ask) self.postMessage({ ask, tick, at: performance.timeOrigin + performance.now(), ...out, run: tick ? then : run }, out?.pose ? [out.pose.buffer, out.hits.buffer] : []);
};
