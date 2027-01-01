// Runs the smashing (smash.js) away from the picture. Nothing else is done here that takes long, or everything that falls would stand still for a moment: buildings are made in cook-worker.js.
import { arrived } from './charges.js';
import { MADE } from './kit.js';
import { STEP, Smash } from './smash.js';
import { SIZES } from './smash.wgsl.js';

const DEEP = 5; // how far the bottom of a lake or a river lies under the water, in meters
const HARD = 1.5; // so much faster than its `out` an explosion throws what is right next to it, in the middle between light and heavy. The picture of it is made for `out`
const GRID = SIZES.grid, PLACES = SIZES.places, CALM = 0.05; // slower than this counts as standing still, in m/s
let last = null; // where everything was a moment ago, when it is about to fall asleep
let S, run = 0, awake = false, still = 0, tired = 0, burst = null, hung = -1, broken = 0, notice = [], there = false, quake = null, burns = false, doze = false; // doze: something burns, but nothing moves. The time goes on, and nobody has to work for it. notice: boxes around all that is at rest: a drone that comes into one of them wakes it
const CALMED = 7; // so many seconds after the worst everything goes by the calm rules (smash.js, late). What still trembles three seconds later is held tight, until something new happens
let lull = CALMED, flow = 0, least = Infinity; // how many seconds nothing new began to fall (at first everything is calm, or a ruin that comes back would crumble once more), how many things move by now, and the fewest that did since
let odd = false, loose = [], boxes = 0; // loose: where balls and parts are, boxes: when it was found out how far everything reaches
let stamp = 0; // counts everything that is added: a report that was on its way already does not have the newest things yet
const born = new Map(); // balls and parts of the drone: their own number -> stamp
let groups = 0, single = new Map(); // balls and parts of the drone: their own number -> place among the things
const cracks = []; // panes a blow of air breaks: { i, at }
const TANK = { reach: 8, out: 21, tear: 0.28 }; // what is in a car: it throws everything around, but it does not cut through a column like a bomb
const PUMP = { reach: 6.6, out: 16, tear: 0.24, gas: true, wait: 1.3 }; // a gas pump that was torn off burns first, for up to so many seconds: so they go one after the other, all along the row
const belated = []; // a building that came a moment too late for a blast gets its share of it: { p, reach, out, tear, lift, first }
let ray = null, hole = null; // a beam that cuts: { p, to, reach, out, eats }, and a black hole: { p, long, reach, eats, t }, see below
const bombs = new Map(), fuses = [], blasts = []; // what blows up when it breaks or hits something: place among the things -> { reach, out, p, v }
const built = [], spare = [], land = new Array(PLACES).fill(null); // land: the ground at every place the physics knows: { x, z, half, y, hard, wet }
const aside = new Map(); // number -> a building that left for a while, with all that became of it: see lift() and back()
const packs = new Map(), waiting = new Map(); // kind -> what cook-worker.js made of it; and who waits for that
let cook = null, told = 0; // the way to it
let done = 0, pressed = 0; // when the last answer was ready, and how long the steps take, measured by the time they stand for: over 1 it falls behind

let gone = false; // there is no graphics card for this, and never will be
const begin = Smash.create().then((s) => { S = s; S.singles = 160; S.clear(); });
begin.catch(() => { gone = true; });

/** A finished building, as soon as it is here. made: which one it has to be at least, as a house may be made anew. */
const pack = (kind, made = 0) => (packs.get(kind)?.made >= made ? packs.get(kind) : new Promise((ok) => { waiting.set(kind, [...(waiting.get(kind) ?? []), ok]); }));

/** The box around some spots: the lowest three numbers, and the highest three. */
const boxed = (spots) => { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (const q of spots) for (let k = 0; k < 3; k++) { if (q[k] < b[k]) b[k] = q[k]; if (q[k] > b[k + 3]) b[k + 3] = q[k]; } return b; };

/** Does an explosion get to anything here? One that does not has to be told all the same, but nobody has to work it out. */
const touches = ({ p, far, to }) => Boolean(to) || loose.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < far + 2) || built.some(({ box: b }) => !b || Math.hypot(Math.max(b[0] - p[0], 0, p[0] - b[3]), Math.max(b[1] - p[1], 0, p[1] - b[4]), Math.max(b[2] - p[2], 0, p[2] - b[5])) < far + 4);

/** Puts a finished building on the ground. */
function raise(c, [x, y, z], a, group, more = {}) {
  const { pack: p, kind, box } = c, first = S.place(p, { at: [x, y, z], turn: a, group, ...more }), bond = S.last;
  if (first < 0) return null;
  const co = Math.cos(a), si = Math.sin(a), put = (u, v, w) => [x + u * co + w * si, y + v, z - u * si + w * co], b = { kind, first, n: p.n, bond, bonds: p.m, pack: p, group, booms: c.booms, stamp: ++stamp, spot: (i) => put(...p.pose.subarray(8 * i, 8 * i + 3)), glass: c.glass.map((i) => [first + i, put(...p.pose.subarray(8 * i, 8 * i + 3))]) };
  if (/^(ride:)?mast\./.test(kind)) Object.assign(b, { peak: c.peak, top: b.spot(c.peak), tied: p.wires?.length ?? 0 }); // see gust()
  built.push(b);
  if (c.pumps) b.pumps = true;
  for (const i of c.booms) bombs.set(first + i, { ...(c.pumps ? PUMP : TANK) });
  if (c.crowns) { // trees, never turned: they notice a drone one by one, not all of the place
    b.crowns = c.crowns.map((q) => q.map((v, k) => v + [x, y, z][k % 3]));
    Object.assign(b, { from: c.from, felled: new Set() });
    b.rest = Float32Array.from({ length: 3 * p.n }, (_, k) => p.pose[8 * Math.floor(k / 3) + k % 3] + [x, y, z][k % 3]);
    return b;
  }
  notice.push(boxed(Array.from({ length: 8 }, (_, e) => put(box[e & 1 ? 3 : 0], box[e & 2 ? 4 : 1], box[e & 4 ? 5 : 2])))); // so that it notices the drone
  return b;
}

/** A mast that lost its feet or most of its wires does not balance on the stump for long: the wind takes it, as it would outside. pose: where everything is. */
function gust(b, pose) {
  if (!b.top || (b.gusts ?? 0) > 30) return;
  const o = 8 * (b.first + b.peak), [x, y, z] = pose.subarray(o, o + 3), high = y - (floor(x, z) ?? y);
  if (!(y > -4000) || high < 9) return;
  const left = b.tied && S.wires.reduce((n, q) => n + (q && q.first === b.first ? 1 : 0), 0), dx = x - b.top[0], dz = z - b.top[2], far = Math.hypot(dx, dz);
  if ((b.top[1] - y < 0.5 && !(b.tied && left < 0.5 * b.tied)) || far > 0.1 * high) return; // it still holds, or it is on its way already
  still = 0; // nobody goes to sleep before it lies there
  if (S.time < (b.next ?? 0)) return;
  const a = far > 0.1 ? Math.atan2(dz, dx) : (b.way ??= 6.28 * Math.random());
  S.burst([x, y, z], 0.4 * high, [1.1 * Math.cos(a), 0, 1.1 * Math.sin(a)], 0, 1e-4);
  S.steps(1);
  Object.assign(b, { next: S.time + 0.8, gusts: (b.gusts ?? 0) + 1 });
}

/** A thing with something in it broke: it blows up, or, when it waits, a moment later. */
function broke(i, p) {
  const b = bombs.get(i);
  if (b.lit) return;
  if (!b.wait) { blow(i, p); return; }
  b.lit = true;
  fuses.push({ j: i, at: S.time + 0.06 + b.wait * Math.random() ** 1.3 });
}

/** Something blows up, and what else can blow up around it does so, too, a moment later. */
function blow(i, p) {
  const b = bombs.get(i);
  if (!b) return;
  if (!(p[1] > -4000)) p = b.p; // it is gone already
  bombs.delete(i);
  if (!p) return;
  blasts.push({ p, reach: b.fire ?? b.reach, out: b.out, gas: b.gas, tnt: b.tnt, rock: b.rock, far: b.reach, lift: b.lift, tear: b.tear, over: b.over, up: b.up }); // reach: how large it looks, far: how far it throws things
  S.smash([i]);
  for (const [id, j] of single) if (j === i) { single.delete(id); if (j === hung) { hung = -1; S.rope = null; } rid((k) => k === j); S.remove([j]); }
  for (const [j, c] of bombs) if (c.p && Math.hypot(...c.p.map((x, k) => x - p[k])) < 1.3 * (b.fire ?? b.reach)) fuses.push({ j, at: S.time + 0.06 + 0.3 * Math.random() });
}

/** Everything that holds together, one after the other: hold(number of the bond, first piece, second piece or -1 for the ground, building). What it says yes to is torn. */
function tear(says) {
  const torn = [];
  for (const b of built) {
    const range = S.ranges.find((r) => r[0] === b.first);
    if (!range) continue;
    const u = b.pack.hold instanceof ArrayBuffer ? new Uint32Array(b.pack.hold) : b.pack.hold, [, , k0, m] = range;
    for (let k = 0; k < m; k++) if (says(b.first + u[76 * k], u[76 * k + 1] === 0xffffffff ? -1 : b.first + u[76 * k + 1], b)) torn.push(k0 + k);
  }
  if (torn.length) S.tear(torn);
}

/** It goes to sleep, and something still hangs in the air: that lies on the ground now, as in lift(). pose: where everything is, and what the picture gets. long: seconds since the last one. */
function settle(pose, n, long) {
  if (!last) return;
  const down = new Set();
  for (let i = 2 + S.singles; i < n; i++) {
    const o = 8 * i;
    if (pose[o + 1] < -4000 || Math.hypot(pose[o] - last[o], pose[o + 1] - last[o + 1], pose[o + 2] - last[o + 2]) < 1.2 * long) continue;
    const y = floor(pose[o], pose[o + 2]);
    if (y === null || pose[o + 1] - y < 0.5) continue;
    pose[o + 1] = y + 0.15;
    down.add(i);
  }
  if (!down.size) return;
  tear((a, b) => down.has(a) || down.has(b));
  S.lay([...down].map((i) => [i, pose.slice(8 * i, 8 * i + 8)]));
}

const wake = () => { awake = true; doze = false; still = tired = 0; lull = Math.min(lull, CALMED); };
/** Nothing that was going to happen to these happens anymore: soon somebody else has their places. */
const rid = (is) => { for (const i of [...bombs.keys()]) if (is(i)) bombs.delete(i); for (const [list, k] of [[fuses, 'j'], [cracks, 'i']]) for (let n = list.length - 1; n >= 0; n--) if (is(list[n][k])) list.splice(n, 1); };
/** Everything that was thrown or came off the drone. */
const sweep = (which = () => true) => { const gone = [...single].filter(([id, i]) => which(id, i)), places = new Set(gone.map(([, i]) => i)); rid((i) => places.has(i)); S.remove([...places]); for (const [id, i] of gone) { single.delete(id); if (i === hung) hung = -1; } };
const put = (id, t) => { const i = S.put(t); if (i >= 0) { single.set(id, i); born.set(id, ++stamp); } wake(); return i; };

/** Which of the places counts at a spot: the one whose middle is the closest, as on the graphics card. Null where nobody knows the ground. */
const place = (x, z) => { let best = null, low = Infinity; for (const l of land) { const d = l ? Math.max(Math.abs(x - l.x), Math.abs(z - l.z)) : Infinity; if (d < low && d < l.half) { low = d; best = l; } } return best; };
/** How high the ground is at a spot, or null where nobody knows. */
const floor = (x, z, l = place(x, z)) => { const i = l ? Math.floor((x - l.x + l.half) / (2 * l.half) * GRID) : -1, j = l ? Math.floor((z - l.z + l.half) / (2 * l.half) * GRID) : -1; return i < 0 || j < 0 || i >= GRID || j >= GRID ? null : l.y[j * GRID + i]; };

const turned = ([x, y, z, w], [a, b, c]) => { const t = [2 * (y * c - z * b), 2 * (z * a - x * c), 2 * (x * b - y * a)]; return [a + w * t[0] + y * t[2] - z * t[1], b + w * t[1] + z * t[0] - x * t[2], c + w * t[2] + x * t[1] - y * t[0]]; };
/** What gets into a beam or into a black hole is gone. And when the hole had enough, it lets go of the rest at once. */
function swallowed({ pose, n }) {
  const gone = [];
  if (ray) {
    const [x, y, z] = ray.p, [a, b, c] = ray.to.map((v, k) => v - ray.p[k]), l = a * a + b * b + c * c || 1, r = ray.eats * ray.eats, had = new Set();
    for (const h of built) { // what it goes through is cut, no matter where it hits it: a pillar in its middle as well as at its foot
      const size = h.sizes ??= new Float32Array(h.pack.thing instanceof ArrayBuffer ? h.pack.thing : h.pack.thing.buffer, h.pack.thing.byteOffset ?? 0);
      for (let k = 0; k < h.n; k++) {
        const i = h.first + k, o = 8 * i, s = 16 * k;
        had.add(i);
        if (pose[o + 3] > 0.75) continue;
        const u = pose[o] - x, v = pose[o + 1] - y, w = pose[o + 2] - z, t = Math.max(0, Math.min(1, (u * a + v * b + w * c) / l)), far = Math.hypot(u - t * a, v - t * b, w - t * c);
        if (far > Math.hypot(size[s], size[s + 1], size[s + 2]) + 0.1) continue;
        const q = [-pose[o + 4], -pose[o + 5], -pose[o + 6], pose[o + 7]], [ox, oy, oz] = turned(q, [-u, -v, -w]), [dx, dy, dz] = turned(q, [a, b, c]);
        let near = 0, end = 1;
        for (const [e, d, g] of [[ox, dx, size[s] + 0.12], [oy, dy, size[s + 1] + 0.12], [oz, dz, size[s + 2] + 0.12]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(e) > g) end = -1; continue; } const m = (-g - e) / d, j = (g - e) / d; near = Math.max(near, Math.min(m, j)); end = Math.min(end, Math.max(m, j)); }
        if (near <= end) gone.push(i);
      }
    }
    for (let i = 2, o = 16; i < n; i++, o += 8) { if (pose[o + 3] > 0.75 || had.has(i)) continue; const u = pose[o] - x, v = pose[o + 1] - y, w = pose[o + 2] - z, t = Math.max(0, Math.min(1, (u * a + v * b + w * c) / l)); if ((u - t * a) ** 2 + (v - t * b) ** 2 + (w - t * c) ** 2 < r) gone.push(i); }
  }
  if (hole) {
    const [x, y, z] = hole.p, r = (hole.eats * Math.min(1, 0.3 + hole.t)) ** 2;
    for (let i = 2, o = 16; i < n; i++, o += 8) if (pose[o + 3] <= 0.75 && (pose[o] - x) ** 2 + (pose[o + 1] - y) ** 2 + (pose[o + 2] - z) ** 2 < r) gone.push(i);
    if (hole.t >= hole.long) { const { p, reach } = hole; hole = null; blasts.push({ p, reach: 0.42 * reach, far: 0.8 * reach, out: 34, tear: 0.5 }); }
  }
  const live = gone.filter((i) => !bombs.has(i) && ![...single.values()].includes(i));
  if (live.length) S.smash(live);
}


const jobs = {
  /** One building leaves for a while, because the physics is needed somewhere else: all of it is kept just as it lies there now. What still falls is down then. id: the number to ask for it again. Gives where every piece is. It has to be cleared away after that. */
  async lift({ first, id }) {
    const b = built.find((x) => x.first === first);
    if (!b) return { lifted: null };
    const [x0, , z0] = b.spot(0), here = place(x0, z0) ?? land.find(Boolean), p = await S.lift(first, b.pack, awake && here ? (x, z) => floor(x, z) ?? floor(x, z, here) ?? here.y[0] : null);
    if (!p) return { lifted: null };
    aside.set(id, { ...b, pack: p });
    return { lifted: Smash.spots(p) };
  },
  /** And there it is again. by: { at, q }: everything is counted from another spot since then. */
  back({ id, run: from, by = null }) {
    const was = aside.get(id);
    if (!was || from !== run) return { built: null };
    if (by) was.top = null; // it lies somewhere else now
    const { pack: p } = was, spots = Smash.spots(p), u = new Uint32Array(p.thing), f = new Float32Array(p.thing), group = groups = groups % 250 + 1;
    for (let i = 0; i < p.n; i++) u[16 * i + 11] = (u[16 * i + 11] & ~0xff00) | (group << 8);
    const first = S.place(p, by && { ...by, group });
    if (first < 0) return { built: { no: 'full' } };
    aside.delete(id);
    if (!awake) S.rest();
    const b = { ...was, first, bond: S.last, group, stamp: ++stamp, glass: was.glass.filter(([i]) => !p.gone[i - was.first]).map(([i, q]) => [i - was.first + first, q]) };
    built.push(b);
    for (const i of b.booms) if (!p.gone[i]) bombs.set(first + i, { ...(b.pumps ? PUMP : TANK) });
    const moved = ([x, y, z]) => { if (!by) return [x, y, z]; const [a, b, c, w] = by.q, e = b * z - c * y + w * x, f = c * x - a * z + w * y, g = a * y - b * x + w * z; return [by.at[0] + x + 2 * (b * g - c * f), by.at[1] + y + 2 * (c * e - a * g), by.at[2] + z + 2 * (a * f - b * e)]; };
    b.glass = b.glass.map(([i, q]) => [i, moved(q)]);
    b.spot = (i) => moved([...spots.subarray(8 * i, 8 * i + 3)]);
    if (!b.crowns) notice.push(boxed(Array.from({ length: p.n }, (_, i) => i).filter((i) => !p.gone[i]).map((i) => moved(spots.subarray(8 * i, 8 * i + 3))))); // so that it notices the drone
    return { built: { first, n: b.n, stamp: b.stamp, time: S.time, bonds: b.bonds, mass: Float32Array.from({ length: b.n }, (_, i) => f[16 * i + 7]) } };
  },
  /** Nobody will ask for these again. */
  /** Which of those that can leave have to, so that one more building of that kind, or one that lies aside, fits. */
  room({ kind, id, may }) { const p = (id ? aside.get(id) : packs.get(kind))?.pack; return { go: p ? S.clearing(p.n, p.m, may) : null }; },
  lose({ ids }) { for (const id of ids) aside.delete(id); },
  /** One building is cleared away for good. */
  drop({ first }) { const i = built.findIndex((b) => b.first === first); if (i < 0) return; const [b] = built.splice(i, 1); rid((j) => j >= first && j < first + b.n); S.drop(first); },
  /** Real ones nobody looks at anymore. */
  forget({ kinds }) { for (const k of kinds) if (!built.some((b) => b.kind === k)) packs.delete(k); },
  port({ port }) { cook = port; port.onmessage = ({ data }) => { packs.set(data.kind, data); for (const ok of waiting.get(data.kind) ?? []) ok(data); waiting.delete(data.kind); }; },
  /** Heights as the graphics card read them back: rows from south to north, 5000 added, 0 for nothing. which: the number of that place. pads: the concrete under buildings, { x, z, w, d, turn, top }. wet: where there is water, in the same order, sea: how high it stands. */
  ground({ px, x, z, half, pads, which, wet = null, sea = null }) {
    const y = new Float32Array(GRID * GRID), hard = new Uint8Array(GRID * GRID), cell = 2 * half / GRID; // hard: concrete, nothing digs there
    let low = Infinity;
    for (let i = 0; i < px.length; i++) if (px[i] > 0 && px[i] < low) low = px[i];
    if (low === Infinity) { S.noGround(which); land[which] = null; return; } // nothing of the ground is there yet
    const lake = wet ? new Uint8Array(GRID * GRID) : null; // where the bed was really lowered: a dry hole beside a lake stays dry, however deep it is
    for (let j = 0; j < GRID; j++) for (let i = 0, a = (GRID - 1 - j) * GRID, b = j * GRID; i < GRID; i++) { const h = px[a + i]; y[b + i] = (h > 0 ? h : low) - 5000; if (wet?.[a + i] && Math.abs(y[b + i] - sea) < 1) { y[b + i] -= DEEP; if (lake) lake[b + i] = 1; } }
    for (const p of pads) {
      const c = Math.cos(p.turn), s = Math.sin(p.turn), r = Math.hypot(p.w, p.d) / 2 + cell, i0 = Math.max(0, Math.floor((p.x - r - x + half) / cell)), i1 = Math.min(GRID - 1, Math.ceil((p.x + r - x + half) / cell)), j0 = Math.max(0, Math.floor((p.z - r - z + half) / cell)), j1 = Math.min(GRID - 1, Math.ceil((p.z + r - z + half) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const u = x - half + (i + 0.5) * cell - p.x, v = z - half + (j + 0.5) * cell - p.z; if (Math.abs(u * c - v * s) < p.w / 2 && Math.abs(u * s + v * c) < p.d / 2) { y[j * GRID + i] = p.top; hard[j * GRID + i] = 1; } }
    }
    S.ground(y, x - half, z - half, cell, which, lake, sea);
    land[which] = { x, z, half, y, hard, wet: lake };
  },
  /** The physics lets go of a place: nothing of it is left there. */
  leave({ which }) { S.noGround(which); land[which] = null; },
  /** A piece of the ground is another one now: a crater, or a floor that lies open. which: at which place, y: how high it is, row by row from the south, NaN where it is as before. i, j: where the piece begins, w, h: how large it is. wet, sea: see ground(). soft: nothing stands there that would lose its hold. */
  dig({ which, y, i, j, w, h, wet = null, sea = null, soft = false }) {
    const l = land[which];
    if (!l) return;
    if (wet) { l.wet ??= new Uint8Array(GRID * GRID); S.seas[which] = sea; }
    const part = new Float32Array(w * h), sunk = new Uint8Array(w * h), lake = l.wet && new Uint8Array(w * h);
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) {
      const o = (j + b) * GRID + i + a, k = b * w + a;
      if (y[k] === y[k] && !l.hard[o]) { const under = wet?.[k] && Math.abs(y[k] - sea) < 1, v = under ? y[k] - DEEP : y[k]; if (wet) l.wet[o] = under ? 1 : 0; sunk[k] = !soft && l.y[o] - v > 0.35 ? 1 : 0; l.y[o] = v; }
      part[k] = l.y[o];
      if (lake) lake[k] = l.wet[o];
    }
    S.dig(part, i, j, w, h, which, lake);
    if (soft) return;
    const cell = 2 * l.half / GRID, at = (x, z) => { const a = Math.floor((x - l.x + l.half) / cell) - i, b = Math.floor((z - l.z + l.half) / cell) - j; return a >= 0 && b >= 0 && a < w && b < h && sunk[b * w + a]; };
    if (sunk.some(Boolean)) tear((a, b, { spot, first }) => { if (b >= 0) return false; const [x, , z] = spot(a - first); return at(x, z); }); // what stood there stands on nothing now
    wake();
  },
  /** q, v: for a vehicle that comes out of the traffic: how it lies on the road, and how fast it is. */
  async build({ kind, made, at, turn: a, run: from, q, v, w, feet }) {
    const c = await pack(kind, made), f = new Float32Array(c.pack.thing);
    if (from !== run) return { built: null };
    const pack1 = feet && c.pack.wires.length ? { ...c, pack: { ...c.pack, wires: c.pack.wires.map((g) => { const to = [g.to[0], g.to[1] + (feet[g.k] ?? 0), g.to[2]], j = 8 * g.i, from1 = [0, 1, 2].map((x) => c.pack.pose[j + x]), was = Math.hypot(...g.to.map((x, n) => x - from1[n])), now = Math.hypot(...to.map((x, n) => x - from1[n])); return { ...g, to, long: g.long * now / was }; }) } } : c; // on a slope each wire is as long as it has to be
    const b = raise(pack1, at, a, groups = groups % 250 + 1, v && { q, v, w });
    if (b && v) wake();
    return { built: b ? { first: b.first, n: b.n, stamp: b.stamp, time: S.time, bonds: b.bonds, mass: Float32Array.from({ length: b.n }, (_, i) => f[16 * i + 7]) } : { no: 'full' } };
  },
  ball({ id, p, v, r, mass, boom }) { const i = put(id, { p, v, ball: r, mass, made: MADE.steel, grip: 0.5, w: [0, 0, 0] }); if (boom && i >= 0) bombs.set(i, { ...boom, p, v, r, at: stamp, thrown: true, whole: Math.hypot(...v) }); },
  /** That building was not there yet when these blew up beside it. */
  strike({ first, list }) { belated.push(...list.map((q) => ({ ...q, first }))); if (list.length) wake(); },
  /** Something blew up there, and everybody has seen it already: now it breaks what stands around it, right at that spot. */
  blast({ p, reach, out, tnt, rock, tear, lift, to, whirl, pull, quiet }) {
    blasts.push({ p, reach, out, tnt, rock, far: reach, tear, lift, to, whirl, pull, quiet });
    for (const [j, c] of bombs) if (c.p && Math.hypot(...c.p.map((x, k) => x - p[k])) < 1.3 * reach) fuses.push({ j, at: S.time + 0.06 + 0.3 * Math.random() });
    wake();
  },
  /** A beam that cuts: along all of it everything comes loose, and what it touches is gone. Without p it is off. */
  ray({ p, to, reach, out, eats }) { ray = p ? { p, to, reach, out, eats } : null; if (ray) wake(); },
  /** A black hole opens at p: for so many seconds everything around it comes apart, falls into it and is gone. */
  hole({ p, long, reach, eats }) { hole = { p, long, reach, eats, t: 0 }; wake(); },
  /** The tornado is there now, or it is gone. Panes burst as soon as it gets close. */
  storm({ at }) {
    S.storm = at ?? null;
    if (!at) return;
    for (const b of built) for (const [i, q] of b.glass) if (Math.hypot(q[0] - at.x, q[2] - at.z) < 1.9 * at.r && q[1] < at.high && Math.random() < 0.08) cracks.push({ i, at: S.time + 0.1 * Math.random() });
    wake();
  },
  hang({ id, r, mass, p, length }) { if (hung >= 0) { S.rope = null; hung = -1; } if (id) { hung = put(id, { p: [p[0], p[1] - length, p[2]], ball: r, mass, made: MADE.steel, grip: 0.5 }); S.rope = { i: hung, length }; } wake(); },
  parts({ list }) { for (const t of list) put(t.id, { ...t, mass: Math.max(0.03, t.s[0] * t.s[1] * t.s[2] * 420), made: MADE.plastic, grip: 0.5, part: true }); },
  /** These blow up in a while, wherever they are by then. list: { i: place among the things, in: seconds, reach, out }. */
  fuse({ list, run: from }) {
    if (from !== run) return;
    for (const { i, in: long, ...how } of list) { if (bombs.has(i)) continue; bombs.set(i, { ...how, at: stamp }); fuses.push({ j: i, at: S.time + long }); }
    wake();
  },
  snip({ first, list, run: from }) { if (from !== run) return; S.cut(S.wires.flatMap((q, w) => (q && q.first === first && list.includes(q.k) ? [w] : []))); wake(); },
  burst(d) { burst = d; wake(); },
  /** For tests: what holds what right now, two pieces each, 0 is the ground: first every joint, then everything that touches. */
  async probe() {
    const joints = [], touching = [], { bonds, contacts } = SIZES, many = Math.min(contacts, (await S.read('out', 8, 4, Uint32Array))[0]);
    const look = async (from, n, into) => { for (let at = 0; at < n; at += 32768) { const m = Math.min(32768, n - at), h = await S.read('holds', (from + at) * 304, m * 304, Uint32Array); for (let k = 0; k < m; k++) if (h[76 * k + 2]) into.push(h[76 * k], h[76 * k + 1]); } };
    for (const b of built) { const r = S.ranges.find((x) => x[0] === b.first); if (r?.[3]) await look(r[2], r[3], joints); }
    await look(bonds, many, touching);
    return { joints: Int32Array.from(joints), touching: Int32Array.from(touching), awake, late: S.late, tired, lull };
  },
  /** Something burns: as long as it does, nobody here goes to sleep, they only doze. ids: what is gone now. What that carried falls at once or not at all, so a short look is enough. */
  burnt({ on, ids = [] }) { burns = on; if (ids.length) S.smash(ids); if (!on || !awake) wake(); else if (ids.length) { doze = false; lull = Math.min(lull, CALMED); still = Math.min(still, 32); } },

  /** A blow of air: glass within reach bursts, the closest first. */
  shock({ p, reach }) { for (const b of built) for (const [i, q] of b.glass) { const far = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (far < reach) cracks.push({ i, at: S.time + far / 343 + 0.03 * Math.random() }); } if (cracks.length) wake(); },
  quake({ hard, long }) { quake = { hard, long, t: 0 }; wake(); },
  gone({ ids }) { sweep((id) => ids.includes(id)); },
  sweep({ balls, parts }) { sweep((id) => (id > 0 ? balls : parts)); },
  clear({ run: n }) { S.storm = null; cracks.length = 0; S.clear(); single = new Map(); built.length = 0; bombs.clear(); fuses.length = blasts.length = belated.length = 0; hung = -1; run = n; broken = flow = 0; lull = CALMED; least = Infinity; awake = burns = doze = false; notice = []; burst = quake = ray = hole = null; },
  /** n steps. back: memory that can be used again. The next question may come while this one is still being worked on. */
  async tick({ n, p, v, wide, back, single: one = false }) {
    if (back) spare.push(back);
    if (p && !there) there = true;
    if (p && (doze || !awake)) { const far = 1.5 + wide + 0.15 * Math.hypot(...v), in1 = (q) => p.every((x, i) => x > q[i] - far && x < q[i + 3] + far); if (notice.some(in1) || built.some((b) => b.crowns?.some(in1))) wake(); }
    if (p && hung >= 0 && (doze || !awake) && Math.hypot(...v) > 0.15) wake(); // the ball on the cable has to come along
    if (!awake) return null;
    const began = performance.now(), mine = run;
    S.fly(p, v, wide);
    if (quake) { quake.t += n * STEP; const k = quake.hard * Math.min(1, quake.t * 2, (quake.long - quake.t) * 0.7), w = quake.t; S.push = k > 0 ? [k * (Math.sin(w * 13.1) + 0.7 * Math.sin(w * 21.7)), -9.81 + 0.4 * k * Math.sin(w * 17.3), k * (Math.cos(w * 11.3) + 0.7 * Math.sin(w * 24.1 + 1))] : [0, -9.81, 0]; if (k <= 0) quake = null; still = 0; }
    if (S.storm) still = -20;
    const steps = n, did = [], bangs = [], kept = belated.length || burst || ray || hole ? (steps > 1 || (odd = !odd) ? 1 : 0) : 0; // did: who got a blow it came too late for. bangs: what went off, one step each. kept: one of the steps is for those who wait for something else
    while (blasts.length && bangs.length < 3) { // a cluster bomb is two dozen at once: whoever pulled the trigger must not wait until one after the other had its turn
      const [q] = blasts, near = touches(q), hard = q.lift === undefined && !q.pull ? HARD : 1;
      if (near && n <= kept) break;
      bangs.push(blasts.shift());
      still = Math.min(still, 0);
      if (!near) continue;
      S.burst(q.p, q.far, Array.isArray(q.lift) ? q.lift : [0, q.lift ?? 0.3 * hard * q.out, 0], hard * q.out, q.tear, q.over, undefined, q);
      S.steps(1);
      n--;
      still = -90;
    }
    for (let k = 0; belated.length && (n > 1 || (n && !k)); k++) { const q = belated.shift(), b = built.find((x) => x.first === q.first), hard = q.lift === undefined ? HARD : 1; did.push(q.first); if (!b) continue; S.burst(q.p, q.far ?? q.reach, Array.isArray(q.lift) ? q.lift : [0, q.lift ?? 0.3 * hard * q.out, 0], hard * q.out, q.tear, undefined, [b.first, b.first + b.n], q); S.steps(1); n--; still = -30; }
    if (burst && n) { S.burst(burst.p, burst.reach, burst.v, burst.out); burst = null; S.steps(1); n--; }
    if (ray && n) { S.burst(ray.p, ray.reach, [0, 0.2, 0], ray.out, 0.95, undefined, undefined, { to: ray.to }); S.steps(1); n--; still = -20; }
    if (hole && n) { // it grows, and whatever it gets hold of comes loose, circles around it and falls in
      const dt = steps * STEP, k = Math.min(1, (hole.t += dt) / (0.55 * hole.long)), g = k * k * (3 - 2 * k);
      S.burst(hole.p, hole.reach * (0.2 + 0.8 * g), [0, 0.7 * 9.81 * dt, 0], -62 * dt, 0.5, undefined, undefined, { whirl: 30 * dt, pull: true }); S.steps(1); n--; still = -60;
    }
    if (cracks.length) { const now = cracks.filter((c) => c.at <= S.time + n * STEP).map((c) => c.i); if (now.length) { S.smash(now); cracks.splice(0, cracks.length, ...cracks.filter((c) => !now.includes(c.i))); } still = 0; }
    const rests = doze;
    if (rests) S.time += n * STEP; else if (n) S.steps(n, { single: one });
    const seen = stamp, r = await S.report(spare.pop()), now = performance.now(), snapped = S.wires.length ? S.snapped(r.hits) : [];
    if (rests) { r.hits = new Float32Array(0); r.broken = r.drone = 0; } // it would tell its last step again and again
    if ((ray || hole) && mine === run) swallowed(r);
    if (mine !== run) return { time: r.time, pose: r.pose, hits: r.hits, n: r.n, awake }; // everything was cleared away in the meantime: nothing of this counts
    pressed += ((now - Math.max(began, done)) / (1000 * steps * STEP) - pressed) * 0.15;
    done = now;
    if (bombs.size) {
      for (let i = 0; i < r.hits.length; i += 7) if (bombs.has(r.hits[i + 6]) && !(bombs.get(r.hits[i + 6]).at > seen) && (r.hits[i + 4] & 0x400 ? bombs.get(r.hits[i + 6]).thrown : r.hits[i + 4] & 0x200 && !bombs.get(r.hits[i + 6]).through)) broke(r.hits[i + 6], [...r.hits.subarray(i, i + 3)]); // on the water a bomb goes off, too. What is in a house does not
      for (const [i, b] of bombs) { // what was thrown goes off when something stops it. through: a tree or a house does not
        if (b.at > seen) continue;
        const q = [...r.pose.subarray(8 * i, 8 * i + 3)];
        if (b.p && !(q[1] > -4000)) { blow(i, q); continue; } // it went to pieces, and so much else happened that this got lost among it
        const u = b.p && q.map((x, k) => (x - b.p[k]) / (steps * STEP));
        const jolt = b.v && u ? Math.hypot(...u.map((x, k) => x - b.v[k])) : 0, dt = steps * STEP;
        if (b.thrown && u && !b.lit && arrived(b, { q, u, jolt, dt, low: floor(q[0], q[2]) })) b.last = -1; // nothing that was thrown stays there as a dud
        if (b.through && jolt > 7) b.last ??= S.time + 0.4; // whatever it got through, it does not stay in there as a dud
        if (!b.lit && (jolt > (b.through ? Math.max(7, 0.45 * Math.hypot(...b.v)) : 7) || S.time > b.last)) {
          if (b.wait) { broke(i, q); continue; }
          if (!b.fuse) { blow(i, q); continue; }
          fuses.push({ j: i, at: S.time + b.fuse }); // it gets through the wall first
          b.v = null;
          b.lit = true;
          continue;
        }
        if (b.v && u) b.v = u;
        b.p = q;
      }
      for (const f of fuses.splice(0)) if (f.at <= S.time) { if (bombs.has(f.j)) blow(f.j, [...r.pose.subarray(8 * f.j, 8 * f.j + 3)]); } else fuses.push(f);
      if (fuses.length || blasts.length) still = 0;
    }
    if (!bangs.length) for (const b of built) if (b.top) gust(b, r.pose);
    loose = [...single.values()].map((i) => [...r.pose.subarray(8 * i, 8 * i + 3)]).filter((q) => q[1] > -4000);
    if (now > boxes) { boxes = now + 200; for (const b of built) { const q = b.stamp > seen ? null : [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let o = 8 * b.first, e = 8 * (b.first + b.n); q && o < e; o += 8) if (r.pose[o + 1] > -4000) for (let k = 0; k < 3; k++) { const x = r.pose[o + k]; if (x < q[k]) q[k] = x; if (x > q[k + 3]) q[k + 3] = x; } b.box = q; } }
    if (born.size > 600) for (const id of born.keys()) if (!single.has(id)) born.delete(id);
    broken += r.broken;
    tired += n * STEP;
    flow += (r.moving - flow) * Math.min(1, steps * STEP / 0.3);
    if (bangs.length || quake || flow > least + Math.max(90, 0.06 * r.n)) { lull = 0; least = flow; } else { lull += steps * STEP; least = Math.min(least, flow); }
    S.late = Math.max(0, Math.min(1, (lull - 4) / (CALMED - 4))) + Math.max(0, Math.min(1, (lull - CALMED - 3) / 4)); // the worst is over: what still rocks and creeps comes to rest
    still = r.fast < CALM || (lull > 8 && r.fast < 1.2 && r.moving < 3 + 0.002 * r.n) || (tired > 40 && r.moving < 0.002 * r.n && (r.fast < 2.5 || tired > 150)) ? still + steps : 0; // whatever is still falling is faster than that, and nothing stops in the middle of the air
    if (still > 60) { if (burns) doze = true; else awake = false; } // whatever burns gives way sooner or later
    if (!awake && r.fast > 1.2) settle(r.pose, r.n, steps * STEP);
    last = still > 30 ? r.pose.slice(0, 8 * r.n) : null;
    if (cook && r.moving > 150 && now > told) { cook.postMessage({ busy: 260, full: pressed > 0.85 }); told = now + 120; } // it gets by with less of the graphics card as long as so much is falling, and with nothing when the physics does not keep up
    const woods = built.filter((b) => b.crowns), stands = (i) => woods.some((b) => i >= b.first && i < b.first + b.n && Math.abs(r.pose[8 * i] - b.rest[3 * (i - b.first)]) + Math.abs(r.pose[8 * i + 1] - b.rest[3 * (i - b.first) + 1]) + Math.abs(r.pose[8 * i + 2] - b.rest[3 * (i - b.first) + 2]) < 0.6);
    for (const b of woods) if (b.felled.size < b.from.length) b.from.forEach((a, t) => { // whose trunk is out of its place
      if (b.felled.has(t) || stands(b.first + a + 1)) return;
      b.felled.add(t);
      S.fell(b.pack, b.first, b.group, a, b.from[t + 1] ?? b.n);
    });
    if (!awake || doze) { // each of them for itself: they may lie a mile from each other
      const spot = (i) => r.pose.subarray(8 * i, 8 * i + 3), there = (i) => r.pose[8 * i + 1] > -4000;
      notice = [...single.values()].filter(there).map((i) => boxed([spot(i)]));
      for (const b of built) { const all = []; for (let i = b.first; i < b.first + b.n; i++) if (there(i) && !(b.crowns && stands(i))) all.push(spot(i)); if (all.length) notice.push(boxed(all)); }
    }
    return { time: r.time, steps, took: now - began, seen, snapped, pose: r.pose, n: r.n, hits: r.hits, crash: r.drone, down: r.down, broken, fast: r.fast, moving: r.moving, contacts: r.contacts, hung, single: [...single].filter(([id]) => born.get(id) <= seen), awake, doze: doze && awake, late: S.late, bangs, did };
  },
};

self.onmessage = async ({ data }) => {
  const { do: what, ask } = data, tick = what === 'tick', then = run;
  let out;
  try { await begin; out = await jobs[what](data); if (S.lost) throw new Error(S.lost); } catch (err) { return self.postMessage({ ask, tick, error: err.message ?? String(err), fatal: gone || Boolean(S?.lost) }); }
  if (tick || ask) self.postMessage({ ask, tick, at: performance.timeOrigin + performance.now(), ...out, run: tick ? then : run }, out?.pose ? [out.pose.buffer, out.hits.buffer] : []);
};
