// Gets buildings ready: plans them, glues them together and lets them find their rest (settle.js), on a stage of its own that nobody sees. That takes a third of a second for a house. The physics
// (wreck-worker.js) must not wait for it while something is falling, so it is done here, and what is finished goes over there as plain numbers that only have to be put into place.
import { outside } from './front.js';
import { TREES, grow, packed } from './grow.js';
import { MADE, PIECES, WALL, form, grove } from './kit.js';
import { PLANS, RIDES } from './plans.js';
import { measured, openings, outer, raise } from './real.js';
import { settle } from './settle.js';
import { Smash } from './smash.js';
import { Spans } from './spans.js';
import { SIZES } from './smash.wgsl.js';

let stage, there = null, busy = 0, full = 0, made = 0, now = ''; // there: the way to the physics; busy, full: until when it needs most of the graphics card, or all of it
let line = Promise.resolve(); // one building at a time
const hurry = new Set(); // what somebody waits for
let rush = 0; // until when somebody waits for all of it
let hand = false, turn = null; // hand: a headset is on, and there is only time right after one of its pictures, see go()
const begin = Smash.create().then((s) => { stage = s; s.ground(new Float32Array(SIZES.grid * SIZES.grid), -128, -128, 0.25); });

const spans = new Spans(async (row, col) => { const r = await fetch(`/api/spans?row=${row}&col=${col}`, { headers: { 'X-Drone-Sim': '1' } }); if (!r.ok) throw new Error(`The bridges: ${r.status}`); return r.json(); });

const plain = (shape) => shape?.kind === 'house' || shape?.kind === 'shed';

/** What the picture needs to know of the blocks: four times four numbers each, see blocks.js. at: where they stand. shape: a real house, whose walls get the color they have in Google's picture. */
function looks(blocks, at, shape = null) {
  const look = new Float32Array(blocks.length * 16);
  blocks.forEach((b, i) => look.set([...b.s, b.m, ...(at ? at.subarray(8 * i, 8 * i + 3) : b.p), (b.bare ?? 63) + 64 * (b.out ?? 6) + (shape && outer(b, plain(shape)) ? WALL : 0), ...(at ? at.subarray(8 * i + 4, 8 * i + 8) : b.q ?? [0, 0, 0, 1]), form(b), (b.skin ?? 0) + 32 * (b.inner ?? b.skin ?? 0) + 1024 * (b.style ?? 0), b.tint ?? 0, b.style >= PIECES ? b.dye : b.innerTint ?? b.tint ?? 0], 16 * i));
  return look;
}

/** While something falls it only sips from the graphics card: one step, and then a pause, or a long one while the physics falls behind. Unless somebody waits for this one. */
async function breathe() {
  const nap = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
  if (hand) return new Promise((ok) => { turn = ok; setTimeout(ok, 300, 1); }); // that long only when nobody says anything anymore
  const soon = () => hurry.has(now) || performance.now() < rush;
  while (performance.now() < full && !soon()) await nap(40);
  if (performance.now() >= busy || soon()) return 3;
  await nap(13);
  return 1;
}

/** real: { plan, part } of one that stands on the map (town.js), or one of the plans. */
async function cook(kind, real = null) {
  now = kind;
  const plan = PLANS[kind] ?? RIDES[kind], shape = real?.plan ? measured(real.plan) : null, blocks = plan ? plan.blocks() : shape ? raise(shape, real.part) : grove(real.trees), c = await settle(stage, blocks, { ...(plan ?? (shape ? { firm: shape.firm, sound: true } : {})), breathe }), { at, n } = c;
  if (real?.trees) { // they found their rest on level ground, each of them stands as high as the ground is there
    blocks.forEach((b, i) => { at[8 * i + 1] += b.up; });
    for (const b of c.bonds) if (b.b < 0) b.lb = b.lb.map(([x, y, z]) => [x, y + blocks[b.a].up, z]);
  }
  const pack = Smash.pack(c.list.map((t, i) => ({ ...t, p: at.subarray(8 * i, 8 * i + 3), q: at.subarray(8 * i + 4, 8 * i + 8) })), c.bonds, c.colors), box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const x = at[8 * i + k]; if (x < box[k]) box[k] = x; if (x > box[k + 3]) box[k + 3] = x; }
  const crowns = blocks.from?.map((a, t) => { // each tree has a box of its own, or a drone between two of them would touch both
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = a; i < (blocks.from[t + 1] ?? n); i++) for (let k = 0; k < 3; k++) { const x = at[8 * i + k], r = Math.max(...blocks[i].s) / 2; b[k] = Math.min(b[k], x - r); b[k + 3] = Math.max(b[k + 3], x + r); }
    return b;
  });
  if (stage.lost) throw new Error(stage.lost);
  hurry.delete(kind);
  there.postMessage({ kind, made: ++made, pack, box, crowns, from: blocks.from, glass: blocks.flatMap((b, i) => (b.m === MADE.glass ? [i] : [])), booms: blocks.flatMap((b, i) => (b.boom ? [i] : [])) }, Smash.parts(pack));
  return { kind, made, n, look: looks(blocks, at, shape), opens: shape && openings(shape, blocks), tall: Math.max(...blocks.map((b) => b.p[1] + b.s[1] / 2 + (b.up ?? 0))), still: c.still, shape, from: blocks.from };
}

const jobs = {
  hand({ on }) { hand = on; if (!on) { turn?.(1); turn = null; } },
  /** The card is free for a moment: enough for n steps. */
  go({ n }) { turn?.(n); turn = null; },
  hurry({ kind, all = 0 }) { if (all) rush = performance.now() + all; else hurry.add(kind); }, // all: everything there is, for so many milliseconds
  port({ port }) { there = port; port.onmessage = ({ data }) => { busy = performance.now() + data.busy; if (data.full) full = busy; }; },
  tree({ n, less }) { return { tree: packed(grow(TREES[n], less)) }; },
  /** The bridges around a spot. */
  async spans({ lat, lon }) { return { spans: await spans.near(lat, lon) }; },
  sketch({ kind }) { return { look: looks(PLANS[kind].blocks()) }; },
  /** Only the outside of a house, for the ones nobody has touched yet. It does not have to find its rest: nothing ever moves it. */
  async front({ real }) {
    const job = line.then(() => { const shape = measured(real.plan), { blocks } = outside(raise(shape, real.part)); return { look: looks(blocks, null, shape), tall: Math.max(...blocks.map((b) => b.p[1] + b.s[1] / 2)), shape }; });
    line = job.catch(() => {});
    return job;
  },
  async cook({ kind, real }) { await begin; const job = line.then(() => cook(kind, real)); line = job.catch(() => {}); return { cooked: await job }; },
};

self.onmessage = async ({ data }) => {
  const { do: what, ask } = data;
  try { const out = await jobs[what](data); if (ask) self.postMessage({ ask, ...out }); } catch (err) { self.postMessage({ ask, error: err.message ?? String(err) }); }
};
