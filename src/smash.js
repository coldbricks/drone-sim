// Feeds the physics on the graphics card (smash.wgsl.js) and brings back where everything went. No picture in here: it runs in a worker.
// One step is 1/120 s. When nothing moves anymore it stops, so what stands costs nothing.
import { MANY, BALANCE, LEARN, SIZES, WGSL } from './smash.wgsl.js';
import { BARS, gives } from './tough.js';

export const STEP = 1 / 120;
const EASY = 0.03; // so much farther, in meters, a joint may give that was set aside and comes back: at first nothing leans on anything there, and for a few steps it carries more than its share
const { things: MOST, bonds: BONDS, contacts: CONTACTS, hits: HITS, colors: COLORS, grid: GRID, big: BIG, wires: WIRES, places: PLACES } = SIZES;
const LAST = COLORS - 4, SPILL = COLORS - 1; // whose turn it is: up to LAST the ordinary ones, then three for what is large, and the very last for what found no place in its own
const FIRST = 2 * (BONDS + CONTACTS), TOTAL = FIRST + MOST * (1 + SIZES.near), NONE = 0xffffffff, HIT0 = 64, ALIVE = 0x10000, PART = 0x20000, APART = 0x40000, LEAFY = 0x80000, WILD = 0x100000, FELLED = 0x200000, AIRY = 0x400000, SWAYS = 0x800000;
const BYTES = { pose: MOST * 32, motion: MOST * 32, go: MOST * 32, things: (MOST + WIRES) * 64, marks: MOST * 20 + WIRES * 4, boxes: MOST * 32, holds: (BONDS + CONTACTS) * 304, memory: CONTACTS * 4 * 48, glue: BONDS * 144, links: (TOTAL + 1 + COLORS * MOST) * 8,
  cells: SIZES.cells * 4, entries: SIZES.entries * 12, pairs: SIZES.pairs * 8, hash: SIZES.hash * 8, out: (HIT0 + 8 * HITS) * 4 };
const LAND = 12, BLAST = LAND + 4 * PLACES, END = BLAST + 24 + BIG, AT = { storm: BLAST + 16, big: BLAST + 24, rope: END, tune: END + 4, room: END + 12, late: END + 28, base: END + 32, tears: END + 36, seas: END + 40, all: END + 40 + 4 * Math.ceil(PLACES / 4) }; // where what is in `now`, see Now in smash.wgsl.js
const WET = 65536, NOWHERE = [0, 0, 0, 0]; // the bed of a lake is written so much higher into the map: one number says both
const ORDER = ['pose', 'motion', 'go', 'things', 'marks', 'boxes', 'holds', 'memory', 'glue', 'links', 'cells', 'entries', 'pairs', 'hash', 'out'], READ = new Set(['things']);
const PROGRAMS = ['predict', 'insert', 'argsEntries', 'meet', 'meetBig', 'argsPairs', 'touch', 'stand', 'hang', 'guys', 'bind', 'argsContacts', 'color', 'ready', 'crack', 'keepInMind', 'speed', 'finish'];

/** Is it on the list of what is large? A ball is, whatever its size: it is so heavy that it gets its turn after all that it touches. */
const large = (t) => Boolean(t.ball) || Math.max(...t.s) > 5.6;

/** Two directions along a surface, the same as in smash.wgsl.js. */
export function sides([x, y, z]) {
  const flat = Math.abs(y) < 0.25, l = 1 / Math.hypot(z, flat ? x : y), a = flat ? [z * l, 0, -x * l] : [0, z * l, -y * l];
  return [a, [y * a[2] - z * a[1], z * a[0] - x * a[2], x * a[1] - y * a[0]]];
}

/** Whatever is still on its way down when nobody is there anymore to see it lies on the ground from now on. What holds together goes down in one piece, as it is: a car that rolls stays a car. What falls off something that stands is torn off, and that
 *  and every single board lie down flat. thing, pose, motion, gone: as lift() has them, hold: which two hold on to each other. Moves the poses, and gives which pieces hold nothing anymore. */
export function laid({ n, m, thing, pose, motion, gone, hold }, floor) {
  const up = Int32Array.from({ length: n }, (_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, stuck = new Uint8Array(n), fast = (i) => Math.hypot(motion[8 * i], motion[8 * i + 1], motion[8 * i + 2]) >= 1.2;
  for (let o = 0; o < 76 * m; o += 76) if (hold[o + 2]) { const a = hold[o], b = hold[o + 1]; if (b === NONE) stuck[a] = 1; else if (!gone[a] && !gone[b]) up[root(a)] = root(b); }
  const many = new Int32Array(n), moves = new Int32Array(n), stands = new Uint8Array(n), low = new Float64Array(n).fill(Infinity), fell = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (!gone[i]) { const r = root(i); many[r]++; if (fast(i)) moves[r]++; if (stuck[i]) stands[r] = 1; }
  for (let i = 0; i < n; i++) {
    const r = root(i), o = 8 * i, t = 16 * i;
    if (gone[i] || !moves[r]) continue;
    const [hx, hy, hz, ball] = thing.subarray(t, t + 4), [x, y, z, w] = pose.subarray(o + 4, o + 8), A = [[1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)], [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)], [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]], h = [hx, hy, hz]; // which way its three sides point
    if (stands[r] ? fast(i) : many[r] === 1) {
      const k = h.indexOf(Math.min(...h)), s = A[k][1] < 0 ? -1 : 1, [a, b, c] = A[k].map((v) => s * v), l = 1 / Math.hypot(c, 1 + b, a), [p, q, e] = [-c * l, a * l, (1 + b) * l]; // the shortest turn that lays it on its broad side
      if (!ball) pose.set([e * x + p * w - q * y, e * y - p * z + q * x, e * z + p * y + q * w, e * w - p * x - q * z], o + 4);
      pose[o + 1] = floor(pose[o], pose[o + 2]) + (ball || h[k]) + 0.02;
      fell[i] = 1;
    } else if (2 * moves[r] > many[r]) low[r] = Math.min(low[r], pose[o + 1] - (ball || Math.abs(A[0][1]) * hx + Math.abs(A[1][1]) * hy + Math.abs(A[2][1]) * hz) - floor(pose[o], pose[o + 2]));
  }
  for (let i = 0; i < n; i++) { const d = low[root(i)]; if (!gone[i] && d < Infinity && d > 0.03) pose[8 * i + 1] -= d - 0.02; }
  return fell;
}

const LARGE = 5000, KEPT = MANY ? [14336, 65536] : [0, 0]; // the end of the store is only for what is large, like the highest tower in town: between all the rest there never would be so much room in one piece
/** How many things and bonds there are for something with n things. */
const upTo = (n) => (n < LARGE ? [MOST - KEPT[0], BONDS - KEPT[1]] : [MOST, BONDS]);
/** Where n fit between those that are taken, [first, how many] each: what is large into the first gap, what is small into the smallest, so that the large ones stay whole. Behind all of them if there is none. */
export function between(taken, n, from = 0) {
  let best = null, least = Infinity;
  for (const [a, long] of [...taken].sort((x, y) => x[0] - y[0])) {
    if (a - from >= n && a - from < least) { best = from; least = a - from; if (n > 1500) break; }
    from = Math.max(from, a + long);
  }
  return best ?? from;
}

/** Who has to go so that something with n things and m bonds fits between the rest: those with the fewest pieces. taken: [first, n, bond, bonds] each, may: the first things of those that can go, from: where the things begin. Null when that is not enough. */
export function clearing(taken, may, n, m, from = 2, things = MOST, bonds = BONDS) {
  const free = new Set(may), gaps = (k, lo, long, end) => {
    if (!long) return [[]];
    const all = taken.filter((r) => r[k + 1]);
    return [lo, ...all.map((r) => r[k] + r[k + 1])].filter((a) => a >= lo && a + long <= end).map((a) => all.filter((r) => r[k] < a + long && r[k] + r[k + 1] > a)).filter((who) => who.every((r) => free.has(r[0])));
  };
  let best = null, least = Infinity;
  const next = gaps(2, 0, m, bonds);
  for (const p of gaps(0, from, n, things)) for (const q of next) { const who = new Set([...p, ...q]), cost = [...who].reduce((sum, r) => sum + r[1], 0); if (cost < least) { least = cost; best = [...who].map((r) => r[0]); } }
  return best;
}

export class Smash {
  n = 2; // things so far, with the ground and the drone
  bonds = 0;
  singles = 0; // so many places at the front are kept for balls and parts
  free = []; // which of them nobody has
  ranges = []; // what the buildings have: [first, n, bond, bonds] each, in order
  big = [1]; // what is too large for the cells: the drone, balls, long beams
  rope = null; // { i, length }
  wires = []; // what holds up a mast: { i, la: where it is fixed to that thing, to: the spot in the ground, long, pull: newtons, snapped }, or null where one was. See guys() in smash.wgsl.js
  push = [0, -9.81, 0];
  #lows = new Array(PLACES).fill(0); // the lowest ground there is at each of its places
  seas = new Array(PLACES).fill(null); // how high the water stands there, if there is any: whatever lies more than 3.5 meters under that is under water
  late = 0; // 0 to 1: is the worst over? Then it goes by these rules, and things come to rest sooner. Up to 2: boards that are stuck in each other tremble, and are held tighter and tighter
  later = { stiff: 4, fade: 0.995, learn: 1, rub: 8 }; // stiff: much more than while it moves, and a tower of forty floors begins to shiver, stretches by an inch and bursts its own windows. rub: how hard wood rubs on wood, see the shader. A stronger calm on top of that would hold a floor in the air whose posts are gone
  flies = null; // where the drone is, and how large
  girth = 0;
  era = 0; // goes up when everything is cleared away: what was asked before that does not count anymore
  #gave = { last: 0, holds: 0 }; // for how much there was room in the last steps
  #told = true; // was everything reported that happened? Then the counting begins anew
  tune = { rounds: 12, /* with fewer than 12 a hard hit makes more energy than it brings: a house blows up instead of coming down */ colors: 3, grow: 0.3, fade: 0.98, start: 0.6, top: 60, hold: 1, learn: 0.7, stiff: 4, apart: 0.2, firm: 4, quick: 2, touch: 0.0005, aparts: 1, over: 1.2, calm: 0.03, bars: [BARS.pull, BARS.shear] };
  time = 0;
  colors = LAST; // in use
  contacts = CONTACTS; // how many there were lately
  turns = null; // how many things of each color there were lately
  #staging = [];
  #now = new ArrayBuffer(4 * AT.all);
  #land = new Array(PLACES).fill(NOWHERE);
  #blast = null;

  /** Gets the graphics card ready. Throws when the browser has no WebGPU. */
  static async create(more = {}) {
    const adapter = await globalThis.navigator?.gpu?.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) throw new Error('This browser cannot compute on the graphics card (WebGPU). Chrome and Edge can.');
    const l = adapter.limits, need = { maxStorageBuffersPerShaderStage: ORDER.length, maxStorageBufferBindingSize: BYTES.holds, maxBufferSize: BYTES.holds };
    for (const k in need) if (l[k] < need[k]) throw new Error(`This graphics card is too small for the smashing (${k})`);
    const wide = !more.plain && adapter.features.has('subgroups') && adapter.info.subgroupMinSize >= 32, device = await adapter.requestDevice({ requiredLimits: need, requiredFeatures: [...(wide ? ['subgroups'] : []), ...(more.features ?? [])] }), s = new Smash(device);
    s.wide = wide;
    s.card = `${adapter.info.vendor} ${adapter.info.architecture}`;
    await s.#compile();
    return s;
  }

  constructor(device) {
    this.device = device;
    device.lost.then((e) => { this.lost = e.message || 'the graphics driver restarted'; });
    const { COPY_SRC, COPY_DST, STORAGE, UNIFORM, INDIRECT } = GPUBufferUsage;
    this.b = Object.fromEntries(ORDER.map((name) => [name, device.createBuffer({ size: BYTES[name], usage: STORAGE | COPY_SRC | COPY_DST })]));
    this.b.now = device.createBuffer({ size: this.#now.byteLength, usage: UNIFORM | COPY_DST });
    this.b.args = device.createBuffer({ size: 48, usage: INDIRECT | COPY_DST });
    this.map = device.createTexture({ size: [GRID, GRID, PLACES], format: 'r32float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    this.clear();
  }

  async #compile() {
    const { device } = this, visibility = GPUShaderStage.COMPUTE;
    /** Programs that see these buffers: name -> may it write there? */
    const make = async (code, sees, land) => {
      const module = device.createShaderModule({ code }), info = await module.getCompilationInfo(), bad = info.messages.filter((m) => m.type === 'error');
      if (bad.length) throw new Error(bad.map((m) => `${m.lineNum}:${m.linePos} ${m.message}`).join('\n'));
      const layout = device.createBindGroupLayout({ entries: [{ binding: 0, visibility, buffer: { type: 'uniform' } }, ...Object.entries(sees).map(([name, writes]) => ({ binding: ORDER.indexOf(name) + 1, visibility, buffer: { type: writes ? 'storage' : 'read-only-storage' } })), ...(land ? [{ binding: 16, visibility, texture: { sampleType: 'unfilterable-float', viewDimension: '2d-array' } }] : [])] });
      const whole = device.createPipelineLayout({ bindGroupLayouts: [layout] });
      return { layout, sees: Object.keys(sees), land, make: (entryPoint, constants) => device.createComputePipelineAsync({ layout: whole, compute: { module, entryPoint, constants } }) };
    };
    const [rest, balance, learn] = this.kinds = await Promise.all([make(WGSL, Object.fromEntries(ORDER.map((name) => [name, !READ.has(name)])), true), make(BALANCE(this.wide), { pose: false, motion: false, go: true, things: false, holds: false, links: false }), make(LEARN, { go: false, holds: true, links: false })]);
    const every = (more) => Promise.all(Array.from({ length: COLORS }, (_, c) => balance.make('solve', { COLOR: c, ...more })));
    const [all, solve, apart, learns] = await Promise.all([Promise.all(PROGRAMS.map((p) => rest.make(p))), every({}), every({ APART: 1 }), learn.make('learn')]);
    this.programs = { run: Object.fromEntries(PROGRAMS.map((p, i) => [p, all[i]])), solve, apart, learn: learns };
    this.#join();
  }

  #join() {
    this.groups = this.kinds.map(({ layout, sees, land }) => this.device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: this.b.now } }, ...sees.map((name) => ({ binding: ORDER.indexOf(name) + 1, resource: { buffer: this.b[name] } })), ...(land ? [{ binding: 16, resource: this.map.createView() }] : [])] }));
  }

  // ------------------------------------------------ what is there

  /** x and z in the frame of what the graphics card counts from. Its numbers have seven digits, and the place may be miles from the middle of the frame: a wall whose stones are half a millimeter off is not at rest. It only moves while nothing is there. */
  mid = [0, 0];
  #near(p) { return [p[0] - this.mid[0], p[1], p[2] - this.mid[1]]; }

  /** Everything gone, except the ground. */
  clear() {
    const q = this.device.queue;
    this.n = 2 + this.singles;
    this.bonds = 0;
    this.free = Array.from({ length: this.singles }, (_, i) => 2 + i);
    this.ranges = [];
    this.big = [1];
    this.rope = this.flies = null; // the drone is told anew, too
    this.wires = [];
    this.girth = 0;
    this.push = [0, -9.81, 0]; // whatever shook
    this.late = 0;
    this.colors = LAST;
    this.contacts = CONTACTS;
    this.turns = null;
    this.era++;
    this.#told = true;
    const first = new Float32Array(16 * this.n), pose = new Float32Array(8 * this.n); // the ground, and the drone and the others, which are not there yet
    first[13] = 0.8;
    for (let i = 0; i < this.n; i++) pose.set([0, i ? -5000 : 0, 0, i > 1 ? 1 : 0, 0, 0, 0, 1], 8 * i);
    q.writeBuffer(this.b.things, 0, first);
    q.writeBuffer(this.b.pose, 0, pose);
    q.writeBuffer(this.b.motion, 0, new Float32Array(8 * this.n));
    q.writeBuffer(this.b.links, FIRST * 8, new Uint32Array(2 * MOST).fill(NONE));
    this.#encode((e) => e.clearBuffer(this.b.hash));
  }

  #encode(f) { const e = this.device.createCommandEncoder(); f(e); this.device.queue.submit([e.finish()]); }

  /** The numbers of one thing as the programs want them. t: { p, s: size, ball: radius or 0, mass, made, grip, drag, group, part, apart: stands in a building without being joined to it, sways: part of a slim mast, which nothing keeps from tipping over, airy: the air is against it also while others hold on to it } */
  static #thing(f, u, o, t) {
    const [x, y, z] = t.ball ? [2 * t.ball, 2 * t.ball, 2 * t.ball] : t.s, m = t.mass / 12;
    f.set([x / 2, y / 2, z / 2, t.ball || 0, ...(t.ball ? [0.4 * t.mass * t.ball ** 2, 0.4 * t.mass * t.ball ** 2, 0.4 * t.mass * t.ball ** 2] : [m * (y * y + z * z), m * (x * x + z * z), m * (x * x + y * y)]), t.mass, ...t.p], o);
    u[o + 11] = t.made | ((t.group ?? 0) << 8) | ALIVE | (t.part ? PART : 0) | (t.apart ? APART : 0) | (t.leafy ? LEAFY : 0) | (t.wild ? WILD : 0) | (t.airy ? AIRY : 0) | (t.sways ? SWAYS : 0);
    f[o + 12] = t.drag ?? 0;
    f[o + 13] = t.grip;
  }

  /** Many things, glued together, as plain numbers the graphics card takes as they are: a whole building goes into its place in a few milliseconds, and another worker can make it (cook-worker.js).
   *  wires: what holds it up, see tie(): i counted within the list, to within its frame. k: its number, which it keeps whatever happens to the others.
   *  bonds: [{ a, b, n: direction from b to a as a sees it, la, lb: four points each, pull, shear: how much a point holds, force: what each point carried when it stood before, five numbers each }], a and b counted within the list, b = -1 is the ground. */
  static pack(list, bonds = [], colors = null, wires = []) {
    const n = list.length, m = bonds.length, thing = new ArrayBuffer(n * 64), f = new Float32Array(thing), u = new Uint32Array(thing), pose = new Float32Array(n * 8), motion = new Float32Array(n * 8), mark = new Uint32Array(n), big = [];
    list.forEach((t, i) => { Smash.#thing(f, u, 16 * i, t); pose.set([...t.p, 0, ...(t.q ?? [0, 0, 0, 1])], 8 * i); motion.set([...(t.v ?? [0, 0, 0]), t.v?.[1] ?? 0, ...(t.w ?? [0, 0, 0]), 0], 8 * i); mark[i] = colors?.[i] ?? 0; if (large(t)) big.push(i); });
    const glue = new Float32Array(m * 36), hold = new ArrayBuffer(m * 304), hf = new Float32Array(hold), hu = new Uint32Array(hold), next = new Uint32Array(4 * m).fill(NONE), start = new Uint32Array(2 * n).fill(NONE); // see links in smash.wgsl.js
    bonds.forEach((g, k) => {
      glue.set([...g.n, gives(list[g.a], g.b < 0 ? null : list[g.b], g)], 36 * k);
      g.la.forEach((p, x) => glue.set(p, 36 * k + 4 + 4 * x));
      g.lb.forEach((p, x) => glue.set(p, 36 * k + 20 + 4 * x));
      const o = 76 * k, ground = g.b < 0, ma = list[g.a].mass, mb = ground ? 1e9 : list[g.b].mass, unit = ma * mb / (ma + mb) / (STEP * STEP);
      hu.set([g.a, ground ? NONE : g.b, g.la.length, 1], o);
      hf.set([...g.n, g.grip ?? 0.7, g.pull, g.shear, unit, 0], o + 4);
      for (let x = 0; x < g.la.length; x++) { const p = o + 12 + 16 * x, w = g.force; hf[p + 7] = w ? w[5 * x + 3] : unit; hf[p + 11] = w ? w[5 * x + 4] : unit; if (w) hf.set([w[5 * x], w[5 * x + 1], w[5 * x + 2]], p + 8); }
      next.set([start[2 * g.a], ground ? NONE : g.b], 4 * k);
      start[2 * g.a] = 2 * k;
      if (!ground) { next.set([start[2 * g.b], g.a], 4 * k + 2); start[2 * g.b] = 2 * k + 1; }
    });
    return { n, m, thing, pose, motion, mark, big, glue, hold, next, start, wires: wires.map((q, k) => ({ k, ...q })) };
  }

  /** What became of a building, as a pack that place() puts back just the way it is now: where every piece lies and how fast it is, which joints still hold, and what they carry. first: as place() gave it, pack: what was put there. The building stays where it is.
   *  floor(x, z): how high the ground is. With that, whatever is still in the air lies on the ground instead, by itself: nobody is there anymore to see it fall. */
  async lift(first, pack, floor = null) {
    const range = this.ranges.find((r) => r[0] === first);
    if (!range) return null;
    const mid = [...this.mid], [, n, k0, m] = range, mark = (k) => this.read('marks', (k * MOST + first) * 4, n * 4, Uint32Array);
    const [thing, pose, motion, color, gone, torn, hold, glue] = await Promise.all([this.read('things', first * 64, n * 64), this.read('pose', first * 32, n * 32), this.read('motion', first * 32, n * 32), mark(1), mark(2), mark(3), m ? this.read('holds', k0 * 304, m * 304, Uint32Array) : new Uint32Array(0), m ? this.read('glue', k0 * 144, m * 144) : new Float32Array(0)]);
    for (let o = 0; o < 76 * m; o += 76) { hold[o] -= first; hold[o + 1] = hold[o + 1] === 0 ? NONE : hold[o + 1] - first; }
    const tied = this.wires.map((q, w) => ({ q, w })).filter(({ q }) => q && q.i >= first && q.i < first + n), carry = tied.length ? await this.read('marks', 5 * MOST * 4, this.wires.length * 4, Uint32Array) : null, load = carry && new Float32Array(carry.buffer), wires = tied.filter(({ w }) => carry[w] !== NONE).map(({ q, w }) => ({ ...q, i: q.i - first, force: load[w] }));
    const fell = floor ? laid({ n, m, thing, pose, motion, gone, hold }, (x, z) => floor(x + mid[0], z + mid[1])) : new Uint8Array(n);
    motion.fill(0);
    const gave = new Float32Array(hold.buffer);
    for (let k = 0; k < m; k++) {
      const o = 76 * k, a = hold[o], b = hold[o + 1], ground = b === NONE;
      gave[o + 11] -= EASY;
      if (!hold[o + 2] || !(fell[a] || (!ground && fell[b]))) continue;
      hold[o + 2] = 0;
      torn[a]++;
      if (!ground) torn[b]++;
    }
    for (let i = 0; i < n; i++) if (!gone[i]) pose[8 * i + 3] = Math.min(0.5, 0.125 * torn[i]); // as finish() in smash.wgsl.js tells it
    return { n, m, mid, thing: thing.buffer, pose, motion, mark: color, gone, torn, big: pack.big, glue, hold: hold.buffer, next: pack.next, start: pack.start, wires };
  }

  /** Where every piece of a pack is in the frame, eight numbers each. */
  static spots({ pose, mid: [x, z] = [0, 0] }) { const out = pose.slice(); if (x || z) for (let o = 0; o < out.length; o += 8) { out[o] += x; out[o + 2] += z; } return out; }

  /** All that belongs to a pack, to hand it to another worker without a copy. */
  static parts(p) { return [p.thing, p.pose.buffer, p.motion.buffer, p.mark.buffer, p.glue.buffer, p.hold, p.next.buffer, p.start.buffer]; }

  /** Puts a pack among the things, and leaves it as it is. to: { at, turn: around the upright axis, group }. pack.mid: what its places are counted from, x and z in the frame. Returns the number of the first thing, or -1 when there is no room. */
  place(pack, to = null) {
    const { device: { queue }, b } = this, { n, m } = pack, first = this.#gap(0, 2 + this.singles, n), k0 = this.#gap(2, 0, m), [things, bonds] = upTo(n);
    if (first + n > things || k0 + m > bonds) return -1;
    this.ranges.push([first, n, k0, m]);
    this.last = k0; // where its bonds begin
    const thing = pack.thing.slice(0), pose = pack.pose.slice(), f = new Float32Array(thing), u = new Uint32Array(thing), [px, pz] = pack.mid ?? [0, 0], [x0, y0, z0] = this.#near(to?.at ?? [0, 0, 0]), moves = Boolean(to || x0 + px || z0 + pz), a = to?.turn ?? 0, [qx, qy, qz, qw] = to?.q ?? [0, Math.sin(a / 2), 0, Math.cos(a / 2)], turned = Boolean(to?.q || a), v = to?.v;
    const R = [1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * qw), 2 * (qx * qz + qy * qw), 2 * (qx * qy + qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * qw), 2 * (qx * qz - qy * qw), 2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qy * qy)];
    if (moves) for (let i = 0, o = 0, t = 0; i < n; i++, o += 8, t += 16) {
      const x = pose[o] + px, y = pose[o + 1], z = pose[o + 2] + pz, q0 = pose[o + 4], q1 = pose[o + 5], q2 = pose[o + 6], q3 = pose[o + 7];
      pose[o] = x0 + R[0] * x + R[1] * y + R[2] * z; pose[o + 1] = y0 + R[3] * x + R[4] * y + R[5] * z; pose[o + 2] = z0 + R[6] * x + R[7] * y + R[8] * z;
      pose[o + 4] = qw * q0 + qx * q3 + qy * q2 - qz * q1; pose[o + 5] = qw * q1 - qx * q2 + qy * q3 + qz * q0; pose[o + 6] = qw * q2 + qx * q1 - qy * q0 + qz * q3; pose[o + 7] = qw * q3 - qx * q0 - qy * q1 - qz * q2;
      const hx = f[t + 8] + px, hy = f[t + 9], hz = f[t + 10] + pz; // where it belongs moves along, wherever it lies by now
      f[t + 8] = x0 + R[0] * hx + R[1] * hy + R[2] * hz; f[t + 9] = y0 + R[3] * hx + R[4] * hy + R[5] * hz; f[t + 10] = z0 + R[6] * hx + R[7] * hy + R[8] * hz;
      if (to) u[t + 11] = (u[t + 11] & ~0xff00) | ((to.group ?? 0) << 8);
    }
    let motion = pack.motion;
    if (v) { motion = motion.slice(); for (let i = 0; i < 8 * n; i += 8) { const [a, b, c] = to.w ?? [0, 0, 0], x = pose[i] - x0, y = pose[i + 1] - y0, z = pose[i + 2] - z0; motion[i] = v[0] + b * z - c * y; motion[i + 1] = motion[i + 3] = v[1] + c * x - a * z; motion[i + 2] = v[2] + a * y - b * x; motion[i + 4] = a; motion[i + 5] = b; motion[i + 6] = c; } } // it comes along with a speed of its own
    for (const i of pack.big) f[16 * i + 14] = this.#big(first + i);
    queue.writeBuffer(b.things, first * 64, thing);
    queue.writeBuffer(b.pose, first * 32, pose);
    queue.writeBuffer(b.motion, first * 32, motion);
    queue.writeBuffer(b.marks, (MOST + first) * 4, pack.mark);
    [pack.gone, pack.torn].forEach((had, k) => queue.writeBuffer(b.marks, ((k + 2) * MOST + first) * 4, had ?? new Uint32Array(n)));
    if (m) {
      const hold = pack.hold.slice(0), hu = new Uint32Array(hold), hf = new Float32Array(hold), next = pack.next.slice(), start = pack.start.slice(), l0 = 2 * k0, P = pack.pose;
      let glue = pack.glue;
      if (moves) glue = glue.slice();
      for (let k = 0; k < m; k++) {
        const o = 76 * k, i = hu[o], ground = hu[o + 1] === NONE;
        if (moves && ground) for (let g = 36 * k + 20, x = 0; x < 4; x++, g += 4) { const lx = glue[g] + px, ly = glue[g + 1], lz = glue[g + 2] + pz; glue[g] = x0 + R[0] * lx + R[1] * ly + R[2] * lz; glue[g + 1] = y0 + R[3] * lx + R[4] * ly + R[5] * lz; glue[g + 2] = z0 + R[6] * lx + R[7] * ly + R[8] * lz; } // where it holds on to the ground
        if (turned) { // what its points carry is written along the direction of the bond and across it: that turns along
          const p = 8 * i, q0 = P[p + 4], q1 = P[p + 5], q2 = P[p + 6], q3 = P[p + 7], nx = hf[o + 4], ny = hf[o + 5], nz = hf[o + 6], tx = 2 * (q1 * nz - q2 * ny), ty = 2 * (q2 * nx - q0 * nz), tz = 2 * (q0 * ny - q1 * nx);
          const ax = nx + q3 * tx + q1 * tz - q2 * ty, ay = ny + q3 * ty + q2 * tx - q0 * tz, az = nz + q3 * tz + q0 * ty - q1 * tx, bx = R[0] * ax + R[1] * ay + R[2] * az, by = R[3] * ax + R[4] * ay + R[5] * az, bz = R[6] * ax + R[7] * ay + R[8] * az; // its direction before, and now
          const e0 = ay < 0.25 && ay > -0.25, g0 = 1 / Math.sqrt(az * az + (e0 ? ax * ax : ay * ay)), sx = e0 ? az * g0 : 0, sy = e0 ? 0 : az * g0, sz = (e0 ? -ax : -ay) * g0, ux = ay * sz - az * sy, uy = az * sx - ax * sz, uz = ax * sy - ay * sx; // sides(), written out: there are tens of thousands of them
          const e1 = by < 0.25 && by > -0.25, g1 = 1 / Math.sqrt(bz * bz + (e1 ? bx * bx : by * by)), vx = e1 ? bz * g1 : 0, vy = e1 ? 0 : bz * g1, vz = (e1 ? -bx : -by) * g1, wx = by * vz - bz * vy, wy = bz * vx - bx * vz, wz = bx * vy - by * vx;
          for (let x = 0, r = o + 20; x < hu[o + 2]; x++, r += 16) {
            const f0 = hf[r], f1 = hf[r + 1], f2 = hf[r + 2], X = ax * f0 + sx * f1 + ux * f2, Y = ay * f0 + sy * f1 + uy * f2, Z = az * f0 + sz * f1 + uz * f2, Q = R[0] * X + R[1] * Y + R[2] * Z, S = R[3] * X + R[4] * Y + R[5] * Z, T = R[6] * X + R[7] * Y + R[8] * Z;
            hf[r] = Q * bx + S * by + T * bz; hf[r + 1] = Q * vx + S * vy + T * vz; hf[r + 2] = Q * wx + S * wy + T * wz;
          }
        }
        hu[o] = first + i;
        hu[o + 1] = ground ? 0 : first + hu[o + 1];
        for (let e = 4 * k; e < 4 * k + 4; e += 2) { if (next[e] !== NONE) next[e] += l0; if (e === 4 * k) next[e + 1] = ground ? 0 : first + next[e + 1]; else if (!ground) next[e + 1] += first; }
      }
      for (let i = 0; i < 2 * n; i += 2) if (start[i] !== NONE) start[i] += l0;
      queue.writeBuffer(b.glue, k0 * 144, glue);
      queue.writeBuffer(b.holds, k0 * 304, hold);
      queue.writeBuffer(b.links, 2 * k0 * 8, next);
      queue.writeBuffer(b.links, (FIRST + first) * 8, start);
    }
    if (pack.wires?.length) this.#tie(pack.wires.map((q) => { const x = q.to[0] + px, y = q.to[1], z = q.to[2] + pz; return { ...q, i: first + q.i, first, to: [x0 + R[0] * x + R[1] * y + R[2] * z, y0 + R[3] * x + R[4] * y + R[5] * z, z0 + R[6] * x + R[7] * y + R[8] * z] }; }));
    this.#ends();
    if (n > 1) { this.colors = LAST; this.contacts = CONTACTS; this.turns = null; } // it has to look again
    return first;
  }

  /** Adds many things at once, see pack. Returns the number of the first, or -1 when there is no room. */
  add(list, bonds = [], colors = null, wires = []) { return this.place(Smash.pack(list, bonds, colors, wires)); }

  /** See above. */
  clearing(n, m, may) { return clearing(this.ranges, may, n, m, 2 + this.singles, ...upTo(n)); }
  /** Where so many fit between those that are taken: see between(). k: 0 for things, 2 for bonds. */
  #gap(k, from, n) { return between(this.ranges.filter((r) => r[k + 1]).map((r) => [r[k], r[k + 1]]), n, from); }
  #ends() { this.n = this.ranges.reduce((n, r) => Math.max(n, r[0] + r[1]), 2 + this.singles); this.bonds = this.ranges.reduce((n, r) => Math.max(n, r[2] + r[3]), 0); }

  /** The leaves of a tree that comes down lie on what is under them from now on, see meets() in smash.wgsl.js. pack: with the tree in it, first and group: where place() put that, from and to: which of its things belong to this tree. */
  fell(pack, first, group, from, to) {
    const u = new Uint32Array(pack.thing);
    for (let i = from; i < to; i++) if (u[16 * i + 11] & LEAFY) this.device.queue.writeBuffer(this.b.things, (first + i) * 64 + 44, new Uint32Array([(u[16 * i + 11] & ~0xff00) | (group << 8) | FELLED]));
  }

  /** A whole building is cleared away; its places can be used again. */
  drop(first) {
    const i = this.ranges.findIndex((r) => r[0] === first);
    if (i < 0) return;
    this.cut(this.wires.flatMap((q, w) => (q && q.i >= first && q.i < first + this.ranges[i][1] ? [w] : [])));
    const [[, n, bond, bonds]] = this.ranges.splice(i, 1), pose = new Float32Array(8 * n);
    for (let k = 0; k < n; k++) pose.set([0, -5000, 0, 1, 0, 0, 0, 1], 8 * k);
    this.device.queue.writeBuffer(this.b.pose, first * 32, pose);
    this.#encode((e) => { e.clearBuffer(this.b.things, first * 64, n * 64); e.clearBuffer(this.b.motion, first * 32, n * 32); if (bonds) e.clearBuffer(this.b.holds, bond * 304, bonds * 304); });
    this.device.queue.writeBuffer(this.b.links, (FIRST + first) * 8, new Uint32Array(2 * n).fill(NONE));
    this.big = this.big.filter((j) => j < first || j >= first + n);
    this.#ends();
    this.colors = LAST;
    this.contacts = CONTACTS;
    this.turns = null;
  }

  /** Puts it on the list of what is large, if there is room. Gives what the shader wants to know about that, see Thing. */
  #big(i) { if (this.big.length >= BIG) return 0; this.big.push(i); return 1; }

  /** One single thing, in the place that has been free for the longest time: the graphics card still remembers what touched the one that was there last. */
  put(t) {
    if (!this.free.length) return this.add([t]);
    t = { ...t, p: this.#near(t.p) };
    const i = this.free.shift(), thing = new ArrayBuffer(64), { queue } = this.device;
    Smash.#thing(new Float32Array(thing), new Uint32Array(thing), 0, t);
    if (large(t)) new Float32Array(thing)[14] = this.#big(i);
    queue.writeBuffer(this.b.things, i * 64, thing);
    queue.writeBuffer(this.b.pose, i * 32, new Float32Array([...t.p, 0, ...(t.q ?? [0, 0, 0, 1])]));
    queue.writeBuffer(this.b.motion, i * 32, new Float32Array([...(t.v ?? [0, 0, 0]), t.v?.[1] ?? 0, ...(t.w ?? [0, 0, 0]), 0]));
    for (const k of [1, 2, 3]) queue.writeBuffer(this.b.marks, (k * MOST + i) * 4, new Uint32Array(1));
    return i;
  }

  /** Ties things to the ground: { i, la, to, long, pull, force: what it carries already } each, see wires. Gives their numbers, -1 for whom there is no room. */
  tie(list) { return this.#tie(list.map((q) => ({ ...q, to: this.#near(q.to) }))); }
  #tie(list) {
    return list.map((q) => {
      let w = this.wires.indexOf(null);
      if (w < 0) w = this.wires.length < WIRES ? this.wires.push(null) - 1 : -1;
      if (w < 0) return -1;
      this.wires[w] = { ...q };
      const f = new Float32Array(16), u = new Uint32Array(f.buffer);
      f.set([...q.la, q.long, ...q.to, q.pull]);
      u[11] = q.i;
      this.device.queue.writeBuffer(this.b.things, (MOST + w) * 64, f);
      this.device.queue.writeBuffer(this.b.marks, (5 * MOST + w) * 4, new Float32Array([q.force ?? 0]));
      return w;
    });
  }

  /** Which wires snapped, out of what a report says was heard: [the first thing of what they held up, which of its wires] each. From then on it is told as if the thing had broken where the wire was fixed. */
  snapped(hits) {
    const out = [];
    for (let o = 0; o < hits.length; o += 7) if (hits[o + 4] & 0x800) { const w = hits[o + 6] - MOST, q = this.wires[w]; hits[o + 4] = 0x103; hits[o + 6] = q?.i ?? 1; if (q) { out.push([q.first, q.k]); this.cut([w]); } }
    return out;
  }

  /** These wires are cut. */
  cut(list) { for (const w of list) if (this.wires[w]) { this.wires[w] = null; this.device.queue.writeBuffer(this.b.things, (MOST + w) * 64, new Uint32Array(16)); } while (this.wires.length && this.wires.at(-1) === null) this.wires.pop(); }

  /** Takes single things away. */
  remove(list) {
    for (const i of list) { this.device.queue.writeBuffer(this.b.things, i * 64 + 44, new Uint32Array(1)); this.free.push(i); this.big = this.big.filter((j) => j !== i); if (this.rope?.i === i) this.rope = null; }
  }

  /** These bonds hold nothing anymore. */
  tear(list) { const none = new Uint32Array(1); for (const k of list) this.device.queue.writeBuffer(this.b.holds, k * 304 + 8, none); }
  /** Things lie still somewhere else: [number, the eight numbers of its pose] each. */
  lay(list) { const { queue } = this.device, still = new Float32Array(8); for (const [i, pose] of list) { queue.writeBuffer(this.b.pose, i * 32, new Float32Array([...this.#near(pose), ...pose.subarray(3)])); queue.writeBuffer(this.b.motion, i * 32, still); } }

  /** Things that are gone from now on, although nothing broke them. */
  smash(list) { for (const i of list) this.device.queue.writeBuffer(this.b.marks, (2 * MOST + i) * 4, new Uint32Array([1])); }

  /** Where the drone is and how fast, or null when it is not there. */
  fly(p, v, r = 0.24) {
    const { queue } = this.device, thing = new ArrayBuffer(64);
    if (Boolean(p) !== Boolean(this.flies) || (p && r !== this.girth)) { this.girth = r; if (p) Smash.#thing(new Float32Array(thing), new Uint32Array(thing), 0, { p: [0, 0, 0], ball: r, mass: 900, made: 4, grip: 0.4 }); new Float32Array(thing)[14] = 1; queue.writeBuffer(this.b.things, 64, thing); }
    this.flies = p;
    if (!p) return;
    queue.writeBuffer(this.b.pose, 32, new Float32Array([...this.#near(p), 0, 0, 0, 0, 1]));
    queue.writeBuffer(this.b.motion, 32, new Float32Array([...v, 0, 0, 0, 0, 0]));
  }

  /** The ground at one of its places: GRID x GRID heights in rows from north to south, x and z of the corner, size of a cell. which: the number of that place, they may lie anywhere. wet: where there is water, in the same rows, sea: how high it stands. */
  ground(y, x, z, cell, which = 0, wet = null, sea = null) {
    this.device.queue.writeTexture({ texture: this.map, origin: [0, 0, which] }, this.#soaked(y, wet), { bytesPerRow: GRID * 4 }, [GRID, GRID]);
    if (!this.ranges.length && !this.flies && this.free.length === this.singles && this.#land.every((l, k) => k === which || !l[3])) this.mid = [x, z].map((v) => 16 * Math.round((v + GRID * cell / 2) / 16));
    this.#land[which] = [x, z, cell, 1];
    this.seas[which] = wet ? sea : null;
    let low = Infinity;
    for (let i = 0; i < y.length; i += 41) if (y[i] < low && y[i] > -4000) low = y[i];
    this.#lows[which] = Number.isFinite(low) ? low : 0;
  }
  #soaked(y, wet) { if (!wet) return y; const all = y.slice(); for (let i = 0; i < all.length; i++) if (wet[i]) all[i] += WET; return all; }

  /** Only a piece of it, from this cell on. */
  dig(y, i, j, w, h, which = 0, wet = null) { this.device.queue.writeTexture({ texture: this.map, origin: [i, j, which] }, this.#soaked(y, wet), { bytesPerRow: w * 4 }, [w, h]); }

  /** That place is not known anymore. */
  noGround(which) { this.#land[which] = NOWHERE; this.seas[which] = null; }
  /** The lowest ground there is anywhere. */
  get low() { return this.#land.reduce((m, l, k) => (l[3] ? Math.min(m, this.#lows[k]) : m), Infinity); }

  /** Something bursts at p: within reach everything is torn loose and thrown along v, and away with `out` meters per second. only: [from, to], just these things feel it, or everybody. to: it bursts along a whole line from p to there. whirl: how fast it goes around, in meters per second. pull: what is heavy feels it just as much as what is light. */
  burst(p, reach, v, out, tear = 0.55, over = -1e6, only = [0, 0], { to = null, whirl = 0, pull = false } = {}) { this.#blast = { is: [...this.#near(p), reach, ...v, out, ...only, whirl, pull ? 1 : 0, ...(to ? [...this.#near(to), 1] : [0, 0, 0, 0])], tears: [tear, over] }; }

  storm = null; // a tornado: { x, z, r, v, low, high, way: [x, z] }, see gale()

  /** Another stage on the same graphics card, with its own things and ground. */
  twin() { const s = new Smash(this.device); Object.assign(s, { programs: this.programs, kinds: this.kinds, wide: this.wide }); s.#join(); return s; }

  /** Reads a piece of a buffer. */
  async read(name, at, size, As = Float32Array) {
    const s = this.device.createBuffer({ size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    this.#encode((e) => e.copyBufferToBuffer(this.b[name], at, s, 0, size));
    await s.mapAsync(GPUMapMode.READ);
    const out = new As(s.getMappedRange().slice(0));
    s.destroy();
    return out;
  }

  // ------------------------------------------------ time

  /** How many things of each color get a turn: as many colors as were in use lately and one to spare, and some room. What does not fit goes last, together with what is large. */
  #room() {
    const { n, turns, braced } = this, used = this.#used(), large = this.big.length - 1; // without the drone, which moves on its own
    return Array.from({ length: COLORS }, (_, c) => (c >= LAST && c < SPILL ? (large > (c > LAST ? 1 : 0) ? large : 0) : c >= used && c < SPILL ? 0 : turns ? Math.min(n, Math.max(Math.ceil(turns[c] * 1.3) + (c < SPILL ? 128 : 512), braced ? Math.ceil(n / (c < SPILL ? 7 : 4)) : 0)) : n));
  }

  /** As long as little touches, a blow can wake thousands of things from one step to the next, and what the graphics card has to do then was said before that. So there is room for them from the start, or they would sit out just the moment that counts. */
  get braced() { return this.contacts < 1.2 * this.n; }
  #used() { return Math.min(LAST, this.braced ? Math.max(10, this.colors + 1) : this.colors + 1); }

  #tell(settle, room) {
    const f = new Float32Array(this.#now), u = new Uint32Array(this.#now), { tune, push, rope, big, late, later } = this, to = (what) => tune[what] + (later[what] - tune[what]) * Math.min(1, late);
    f[0] = STEP; u[1] = this.n; u[2] = this.bonds; u[3] = big.length;
    f[4] = to('stiff'); f[5] = tune.grow; f[6] = to('fade'); u[7] = settle ? 1 : 0; // a heap lies still when its joints are stiff and remember for long what they carry. In a hard hit that would make more energy than there is
    f.set(push, 8);
    f[11] = tune.calm;
    f.set(this.#land.flatMap(([x, z, cell, is]) => [x - this.mid[0], z - this.mid[1], cell, is]), LAND);
    f.set(this.seas.map((y) => y ?? -1e6), AT.seas);
    f.set(this.#blast?.is ?? new Array(16).fill(0), BLAST);
    { const s = this.storm, m = s && this.#near([s.x, 0, s.z]); f.set(s ? [m[0], m[2], s.r, s.v, s.low, s.high, ...s.way] : new Array(8).fill(0), AT.storm); }
    f.set([...(this.#blast?.tears ?? [0, 0]), ...this.tune.bars], AT.tears);
    u.set(big, AT.big);
    f.set([rope?.i ?? 0, rope?.length ?? 0, this.#used(), tune.over], AT.rope);
    u.set(room, AT.room);
    f.set([later.rub * Math.min(1, late), Math.max(0, late - 1), 0, 0], AT.late);
    f[AT.base] = Number.isFinite(this.low) ? this.low - 200 : -200;
    f[AT.base + 1] = this.wires.length;
    f.set([tune.start, tune.top, tune.hold, to('learn'), tune.apart, tune.firm, tune.quick, tune.touch], AT.tune);
    this.device.queue.writeBuffer(this.b.now, 0, this.#now);
  }

  /** What was taken out as it lay there and is put back has forgotten which stone leans on which: for a quarter of a second nothing breaks and everything is slow, until each of them carries its load again. */
  rest(steps = 30) { const t = this.time; this.steps(1, { dry: true }); this.steps(steps, { settle: true }); this.time = t; }

  /** Lets n steps pass. settle: a new building finds its rest, nothing breaks. rounds: how often everything is balanced per step. dry: only finds out what touches what, and gives neighbors different colors. single: each of them goes to the graphics card on its own, so that a picture can go in between. */
  steps(n, { settle = false, rounds = this.tune.rounds, dry = false, single = false } = {}) {
    const { device, b, groups: [group, balance, learning], programs: { run, solve, apart, learn } } = this, all = Math.ceil(this.n / 64), glue = Math.ceil(this.bonds / 64), holds = Math.ceil((this.bonds + Math.min(CONTACTS, Math.max(Math.ceil(this.contacts * 1.3) + 4096, this.braced ? 6 * this.n : 0))) / 16);
    const room = this.#room(), turn = (p, list) => list.forEach((c, i) => { if (room[i]) { p.setPipeline(c); p.dispatchWorkgroups(this.wide ? room[i] : Math.ceil(room[i] / 64)); } }); // one color after the other
    this.#tell(settle, room);
    this.#gave = { last: room[SPILL], holds: 16 * holds - this.bonds };
    this.#blast = null;
    let e = device.createCommandEncoder();
    const pass = (f) => { const p = e.beginComputePass(); p.setBindGroup(0, group); f((name, x) => { p.setPipeline(run[name]); if (x === undefined) return p; p.dispatchWorkgroups(x); return p; }, p); p.end(); };
    if (this.#told || settle || dry) e.clearBuffer(b.out, 24, 40); // an explosion is a step of its own, and what it broke is told together with the next ones
    this.#told = false;
    for (let s = 0; s < n; s++) {
      if (s && single) { device.queue.submit([e.finish()]); e = device.createCommandEncoder(); }
      e.clearBuffer(b.out, 0, 24);
      e.clearBuffer(b.out, 128, 64);
      e.clearBuffer(b.cells);
      pass((go) => { go('predict', all); go('insert', all); go('argsEntries', 1); });
      e.copyBufferToBuffer(b.out, 96, b.args, 32, 12);
      pass((go) => { go('meet').dispatchWorkgroupsIndirect(b.args, 32); go('meetBig', all); go('argsPairs', 1); });
      e.copyBufferToBuffer(b.out, 64, b.args, 0, 12);
      pass((go) => { go('touch').dispatchWorkgroupsIndirect(b.args, 0); go('stand', all); if (this.rope) go('hang', 1); if (this.wires.length) go('guys', Math.ceil(this.wires.length / 16)); if (glue) go('bind', glue); go('argsContacts', 1); });
      e.copyBufferToBuffer(b.out, 80, b.args, 16, 12);
      pass((go, p) => {
        for (let i = 0; i < (dry ? 40 : this.tune.colors); i++) go('color', all);
        if (dry) return;
        go('ready', all);
        for (let i = 0; i < rounds; i++) {
          p.setBindGroup(0, balance);
          turn(p, solve);
          p.setBindGroup(0, learning);
          p.setPipeline(learn);
          p.dispatchWorkgroups(holds);
        }
        p.setBindGroup(0, group);
        if (glue) go('crack', glue);
        go('speed', all);
        p.setBindGroup(0, balance);
        for (let i = 0; i < (this.late > 0.5 ? 0 : this.tune.aparts); i++) turn(p, apart); // studs that are stuck in each other are pushed apart, and their nails pull them back: a heap that should come to rest never would
      });
      if (dry) continue;
      e.clearBuffer(b.hash, 0, SIZES.hash * 4);
      pass((go) => { go('keepInMind').dispatchWorkgroupsIndirect(b.args, 16); go('finish', all); });
    }
    if (!dry) this.time += n * STEP;
    device.queue.submit([e.finish()]);
  }

  /** Waits until the graphics card is through with all of that. */
  done() { return this.device.queue.onSubmittedWorkDone(); }

  /** Brings back where everything is. room: memory from an earlier one that can be used again. {  n, pose: eight numbers each, fast, down, moving, broken, drone, contacts, pairs, hits: [x, y, z, energy, what, speed, thing] each }. */
  async report(room) {
    const { device, b, era, mid: [mx, mz] } = this, gave = this.#gave, n = this.n, at = this.time, head = BYTES.out, size = head + MOST * 32;
    const s = this.#staging.pop() ?? device.createBuffer({ size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    this.#encode((e) => { e.copyBufferToBuffer(b.out, 0, s, 0, head); e.copyBufferToBuffer(b.pose, 0, s, head, n * 32); });
    this.#told = true;
    await s.mapAsync(GPUMapMode.READ, 0, head + n * 32);
    const all = s.getMappedRange(0, head + n * 32), u = new Uint32Array(all, 0, head / 4), f = new Float32Array(all, 0, head / 4), k = Math.min(u[6], HITS), hits = new Float32Array(k * 7);
    for (let i = 0; i < k; i++) { const o = HIT0 + 8 * i; for (let j = 0; j < 7; j++) hits[7 * i + j] = j === 4 || j === 6 ? u[o + j] : f[o + j]; hits[7 * i] += mx; hits[7 * i + 2] += mz; }
    const pose = room?.length >= n * 8 ? room : new Float32Array(MOST * 8);
    pose.set(new Float32Array(all, head, n * 8));
    if (mx || mz) for (let o = 0; o < 8 * n; o += 8) { pose[o] += mx; pose[o + 2] += mz; }
    const r = { n, time: at, pose, entries: u[0], pairs: u[1], contacts: u[2], fast: u[3] / 1e6, down: u[4], moving: u[5], heard: u[6], broken: u[7], drone: u[8] / 1000, clash: u[9], colors: u[10], hits, skipped: Math.max(0, u[32 + SPILL] - gave.last) + Math.max(0, u[2] - gave.holds) }; // skipped: what there was no room for, that should never be
    if (era === this.era) {
      this.colors = u[10] || LAST;
      this.contacts = u[2];
      this.turns = u.subarray(32, 32 + COLORS).some(Boolean) ? [...u.subarray(32, 32 + COLORS)] : null; // after a dry run nobody had a turn yet
    }
    s.unmap();
    this.#staging.push(s);
    return r;
  }
}
