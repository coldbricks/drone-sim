// Gets buildings ready: plans them, glues them together and lets them find their rest (settle.js), on a stage of its own that nobody sees. That takes a third of a second for a house. The physics
// (wreck-worker.js) must not wait for it while something is falling, so it is done here, and what is finished goes over there as plain numbers that only have to be put into place.
import { MADE, PIECES, form } from './kit.js';
import { PLANS } from './plans.js';
import { measured, openings, raise } from './real.js';
import { settle } from './settle.js';
import { Smash } from './smash.js';
import { SIZES } from './smash.wgsl.js';

let stage, there = null, busy = 0, full = 0, made = 0, now = ''; // there: the way to the physics; busy, full: until when it needs most of the graphics card, or all of it
let line = Promise.resolve(); // one building at a time
const hurry = new Set(); // what somebody waits for
const begin = Smash.create().then((s) => { stage = s; s.ground(new Float32Array(SIZES.grid * SIZES.grid), -128, -128, 0.25); });

/** What the picture needs to know of the blocks: four times four numbers each, see blocks.js. at: where they stand. */
function looks(blocks, at) {
  const look = new Float32Array(blocks.length * 16);
  blocks.forEach((b, i) => look.set([...b.s, b.m, ...(at ? at.subarray(8 * i, 8 * i + 3) : b.p), (b.bare ?? 63) + 64 * (b.out ?? 6), ...(at ? at.subarray(8 * i + 4, 8 * i + 8) : b.q ?? [0, 0, 0, 1]), form(b), (b.skin ?? 0) + 32 * (b.inner ?? b.skin ?? 0) + 1024 * (b.style ?? 0), b.tint ?? 0, b.style >= PIECES ? b.dye : b.innerTint ?? b.tint ?? 0], 16 * i));
  return look;
}

/** While something falls it only sips from the graphics card: one step, and then a pause, or a long one while the physics falls behind. Unless somebody waits for this one. */
async function breathe() {
  const nap = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
  while (performance.now() < full && !hurry.has(now)) await nap(40);
  if (performance.now() >= busy || hurry.has(now)) return 3;
  await nap(13);
  return 1;
}

/** real: { plan, part } of one that stands on the map (town.js), or one of the plans. */
async function cook(kind, real = null) {
  now = kind;
  const plan = PLANS[kind], shape = real && measured(real.plan), blocks = plan ? plan.blocks() : raise(shape, real.part), c = await settle(stage, blocks, { ...(plan ?? { firm: shape.firm, sound: true }), breathe }), { at, n } = c;
  const pack = Smash.pack(c.list.map((t, i) => ({ ...t, p: at.subarray(8 * i, 8 * i + 3), q: at.subarray(8 * i + 4, 8 * i + 8) })), c.bonds, c.colors), box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const x = at[8 * i + k]; if (x < box[k]) box[k] = x; if (x > box[k + 3]) box[k + 3] = x; }
  if (stage.lost) throw new Error(stage.lost);
  hurry.delete(kind);
  there.postMessage({ kind, made: ++made, pack, box, glass: blocks.flatMap((b, i) => (b.m === MADE.glass ? [i] : [])), booms: blocks.flatMap((b, i) => (b.boom ? [i] : [])) }, Smash.parts(pack));
  return { kind, made, n, look: looks(blocks, at), opens: real && openings(shape, blocks), tall: Math.max(...blocks.map((b) => b.p[1] + b.s[1] / 2)), still: c.still, shape };
}

const jobs = {
  hurry({ kind }) { hurry.add(kind); },
  port({ port }) { there = port; port.onmessage = ({ data }) => { busy = performance.now() + data.busy; if (data.full) full = busy; }; },
  sketch({ kind }) { return { look: looks(PLANS[kind].blocks()) }; },
  async cook({ kind, real }) { await begin; const job = line.then(() => cook(kind, real)); line = job.catch(() => {}); return { cooked: await job }; },
};

self.onmessage = async ({ data }) => {
  const { do: what, ask } = data;
  try { const out = await jobs[what](data); if (ask) self.postMessage({ ask, ...out }); } catch (err) { self.postMessage({ ask, error: err.message ?? String(err) }); }
};
