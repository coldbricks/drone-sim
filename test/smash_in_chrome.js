// Runs inside Chrome for smash_in_chrome.py: puts up one building after the other, hits it, and puts it back up.
import { MADE, weight } from '../src/kit.js';
import { PLANS } from '../src/plans.js';
import { settle } from '../src/settle.js';
import { Smash } from '../src/smash.js';

const far = (blocks, r, first) => Math.max(...blocks.map((b, i) => { const o = 8 * (first + i); return Math.hypot(b.p[0] - r.pose[o], b.p[1] - r.pose[o + 1], b.p[2] - r.pose[o + 2]); }));

window.kinds = Object.keys(PLANS);
window.start = async (plain) => { window.S = await Smash.create({ plain }); window.stage = S.twin(); for (const s of [S, stage]) s.ground(new Float32Array(1024 * 1024), -128, -128, 0.25); return `${S.card}${S.wide ? '' : ', without subgroups'}`; };

window.check = async (kind) => {
  const blocks = PLANS[kind].blocks(), { list, bonds, at: stood, colors, steps } = await settle(stage, blocks, PLANS[kind]), n = blocks.length, out = { kind, blocks: n, tall: Math.max(...blocks.map((b) => b.p[1])) };
  S.clear();
  const first = S.add(list.map((t, i) => ({ ...t, p: [...stood.subarray(8 * i, 8 * i + 3)], q: [...stood.subarray(8 * i + 4, 8 * i + 8)] })), bonds, colors); // the way the worker puts it up
  S.steps(1, { dry: true });
  S.keep(first, n, 0, bonds.length);
  let r = await S.report();
  const rest = r.pose.slice(8 * first, 8 * (first + n));
  let broke = 0;
  for (let k = 0; k < 6; k++) { S.steps(40); r = await S.report(); broke += r.broken; } // two seconds by itself
  Object.assign(out, { still: steps, fast: r.fast, broke, moved: far(blocks, r, first), clash: r.clash });
  const heavy = blocks.reduce((m, b) => m + weight(b), 0), mid = [0, 1, 2].map((a) => blocks.reduce((m, b) => m + b.p[a] * weight(b), 0) / heavy), at = blocks.reduce((x, b) => (Math.hypot(b.p[0] - mid[0], b.p[1] - mid[1]) < Math.hypot(x.p[0] - mid[0], x.p[1] - mid[1]) ? b : x)).p;
  const front = Math.max(...blocks.map((b) => b.p[2])), t = performance.now(); // at the middle of all its weight
  const ball = S.put({ p: [at[0], Math.max(1.5, at[1]), front + 12], ball: 1, mass: 32660, made: MADE.steel, grip: 0.5, v: [0, 2, -34] });
  let most = 0;
  for (let k = 0; k < 24; k++) { S.steps(10); r = await S.report(); most = Math.max(most, r.fast); }
  Object.assign(out, { down: r.down, ms: (performance.now() - t) / 240, most, sound: r.pose.subarray(0, 8 * r.n).every(Number.isFinite) });
  S.remove([ball]);
  S.again(first, n, 0, bonds.length);
  S.steps(1);
  r = await S.report();
  out.back = Math.max(...rest.map((v, i) => (i % 8 < 3 ? Math.abs(v - r.pose[8 * first + i]) : 0)));
  return out;
};
