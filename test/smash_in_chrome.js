// Runs inside Chrome for smash_in_chrome.py: puts up one building after the other, hits it, and puts it back up.
import { MADE, weight } from '../src/kit.js';
import { PLANS } from '../src/plans.js';
import { settle } from '../src/settle.js';
import { Smash } from '../src/smash.js';

const far = (blocks, r, first) => Math.max(...blocks.map((b, i) => { const o = 8 * (first + i); return Math.hypot(b.p[0] - r.pose[o], b.p[1] - r.pose[o + 1], b.p[2] - r.pose[o + 2]); }));

window.kinds = Object.keys(PLANS);
window.start = async (plain) => { window.S = await Smash.create({ plain }); window.stage = S.twin(); for (const s of [S, stage]) s.ground(new Float32Array(1024 * 1024), -128, -128, 0.25); return `${S.card}${S.wide ? '' : ', without subgroups'}`; };

/** Balls alone, where nothing was built: one is thrown at a wall in the ground, one falls on the lawn, one hangs on the cable and is dragged along. Gives what went wrong. */
window.alone = async () => {
  const N = 1024, land = new Float32Array(N * N), wrong = [], look = async (name, i, where) => { const r = await S.report(), p = [...r.pose.slice(8 * i, 8 * i + 3)]; if (!p.every(Number.isFinite)) wrong.push(`${name}: lost`); else if (!where(p)) wrong.push(`${name}: at ${p.map((v) => v.toFixed(1))}`); };
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (-128 + (x + 0.5) * 0.25 > 6) land[z * N + x] = 5; // a wall of 5 m
  S.ground(land, -128, -128, 0.25);
  const ball = { w: [0, 0, 0], ball: 0.31, mass: 1000, made: MADE.steel, grip: 0.5 };
  for (const [name, p, v, where] of [['thrown at a wall', [0, 3, 0], [12, 3, 0], (q) => q[0] < 6 && q[1] > 0], ['dropped', [-20, 6, 3], [0, 0, 0], (q) => Math.abs(q[1] - 0.31) < 0.1]]) { S.clear(); const i = S.put({ ...ball, p, v }); for (let k = 0; k < 12; k++) S.steps(20); await look(name, i, where); }
  S.clear();
  const i = S.put({ ...ball, p: [0, 2, 0], v: [0, 0, 0] });
  S.rope = { i, length: 7.31 };
  for (let k = 0, x = 0; k < 300; k++) { x += 0.1; S.fly([x, 9.31, 0], [6, 0, 0]); S.steps(2); }
  await look('dragged over a wall', i, (q) => q[0] > 6 && q[1] > 5);
  S.clear();
  S.rope = null;
  S.ground(new Float32Array(N * N), -128, -128, 0.25);
  // two heavy ones that meet high in the air: together they may not get faster, and what one loses the other has
  const heavy = { w: [0, 0, 0], ball: 1, mass: 32660, made: MADE.steel, grip: 0.5 }, swift = async (list) => (await Promise.all(list.map((k) => S.read('motion', 32 * k, 32)))).map((m) => [...m.slice(0, 3)]);
  for (const [name, a, b] of [['from behind', [20, 0, 0], [0, 0, 0]], ['head on', [17, 0, 0], [-17, 0, 0]], ['off the middle', [30, 0, 0.0], [0, 0, 0], 0.9]]) {
    S.clear();
    const two = [S.put({ ...heavy, p: [-6, 60, name === 'off the middle' ? 0.9 : 0], v: a }), S.put({ ...heavy, p: [6, 60, 0], v: b })], sum = (v, f) => v.reduce((n, x) => n + f(x), 0), was = [sum([a, b], (v) => v[0]), sum([a, b], (v) => v[0] ** 2 + v[2] ** 2)];
    S.steps(110);
    const now = await swift(two), is = [sum(now, (v) => v[0]), sum(now, (v) => v[0] ** 2 + v[2] ** 2)];
    window.met = [...(window.met ?? []), `${name}: ${now.map((v) => v[0].toFixed(1)).join(' and ')} m/s`];
    if (Math.abs(is[0] - was[0]) > 0.6) wrong.push(`two balls, ${name}: together they had ${was[0].toFixed(1)} and now have ${is[0].toFixed(1)}`);
    if (is[1] > 1.03 * was[1]) wrong.push(`two balls, ${name}: faster than before, ${(is[1] / was[1]).toFixed(2)} times the energy`);
  }
  // after everything was cleared away the drone still pushes, and the ground does not go on shaking
  const push = async () => { const k = S.put({ ...ball, ball: 0.31, mass: 5, p: [3, 0.31, 0], v: [0, 0, 0] }); for (let s = 0, x = 0; s < 60; s++) { x += 0.1; S.fly([x, 0.4, 0], [12, 0, 0], 0.5); S.steps(1); } const [x] = await S.read('pose', 32 * k, 32); return x; };
  S.clear();
  if (!(await push() > 4)) wrong.push('the drone pushes nothing');
  S.clear();
  if (!(await push() > 4)) wrong.push('the drone pushes nothing after a reset');
  S.push = [9, -9.81, 0];
  S.clear();
  S.fly(null);
  const calm = S.put({ ...ball, p: [0, 0.31, 0], v: [0, 0, 0] });
  S.steps(120);
  const [x] = await S.read('pose', 32 * calm, 32);
  if (Math.abs(x) > 0.05) wrong.push(`after a reset in an earthquake a ball still rolls ${x.toFixed(1)} m`);
  S.clear();
  return wrong;
};

window.check = async (kind) => {
  const blocks = PLANS[kind].blocks(), { list, bonds, at: stood, colors, steps } = await settle(stage, blocks, PLANS[kind]), n = blocks.length, out = { kind, blocks: n, tall: Math.max(...blocks.map((b) => b.p[1])) };
  const pack = Smash.pack(list.map((t, i) => ({ ...t, p: [...stood.subarray(8 * i, 8 * i + 3)], q: [...stood.subarray(8 * i + 4, 8 * i + 8)] })), bonds, colors); // the way the worker puts it up
  S.clear();
  const first = S.place(pack);
  S.steps(1, { dry: true });
  let r = await S.report();
  const rest = r.pose.slice(8 * first, 8 * (first + n));
  let broke = 0;
  for (let k = 0; k < 6; k++) { S.steps(40); r = await S.report(); broke += r.broken; } // two seconds by itself
  Object.assign(out, { still: steps, fast: r.fast, broke, moved: far(blocks, r, first), clash: r.clash });
  const heavy = blocks.reduce((m, b) => m + weight(b), 0), mid = [0, 1, 2].map((a) => blocks.reduce((m, b) => m + b.p[a] * weight(b), 0) / heavy), at = blocks.reduce((x, b) => (Math.hypot(b.p[0] - mid[0], b.p[1] - mid[1]) < Math.hypot(x.p[0] - mid[0], x.p[1] - mid[1]) ? b : x)).p;
  const front = Math.max(...blocks.map((b) => b.p[2])), t = performance.now(); // at the middle of all its weight
  const ball = S.put({ p: [at[0], Math.max(1.5, at[1]), front + 12], ball: 1, mass: 32660, made: MADE.steel, grip: 0.5, v: [0, 2, -34] });
  let most = 0, skipped = 0;
  for (let k = 0; k < 24; k++) { S.steps(10); r = await S.report(); most = Math.max(most, r.fast); skipped = Math.max(skipped, r.skipped); }
  Object.assign(out, { down: r.down, ms: (performance.now() - t) / 240, most, sound: r.pose.subarray(0, 8 * r.n).every(Number.isFinite) });
  S.remove([ball]);
  S.clear(); // and it stands again
  S.place(pack);
  S.steps(1);
  r = await S.report();
  out.back = Math.max(...rest.map((v, i) => (i % 8 < 3 ? Math.abs(v - r.pose[8 * first + i]) : 0)));
  S.burst([0, 2, 0], 19, [0, 11, 0], 36); // a meteor wakes all of it at once, and three orders are always on their way
  S.steps(1);
  const way = [];
  for (let k = 0; k < 9; k++) { S.steps(2); way.push(S.report()); if (way.length > 2) skipped = Math.max(skipped, (await way.shift()).skipped); }
  for (const w of way) skipped = Math.max(skipped, (await w).skipped);
  out.skipped = skipped;
  // put up where a ball is already, and a tree trunk: neither may blow it apart
  S.clear();
  S.put({ p: at, ball: 0.7, mass: 10000, made: MADE.steel, grip: 0.5, v: [0, 0, 0] });
  S.add([{ p: [at[0] + 2.5, at[1], at[2]], s: [0.4, 2.5, 0.4], mass: 250, made: MADE.wood, grip: 0.5, group: 7, wild: true }]);
  S.place(pack, { at: [0, 0, 0], turn: 0, group: 1 });
  let burst = 0;
  for (let k = 0; k < 2; k++) { S.steps(8); burst += (await S.report()).broken; } // later the ball falls on what is under it
  out.burst = burst;
  // turned, somewhere else, and twice, as in a street
  S.clear();
  const two = [S.place(pack, { at: [-34, 0, 21], turn: 0.7, group: 1 }), S.place(pack, { at: [38, 0, -17], turn: -2.2, group: 2 })];
  S.steps(1, { dry: true });
  const was = (await S.report()).pose.slice();
  let lost = 0;
  for (let k = 0; k < 3; k++) { S.steps(40); r = await S.report(); lost += r.broken; }
  Object.assign(out, { street: lost, calm: r.fast, walked: Math.max(...two.map((a) => { let far = 0; for (let i = a; i < a + n; i++) far = Math.max(far, Math.hypot(...[0, 1, 2].map((k) => was[8 * i + k] - r.pose[8 * i + k]))); return far; })) });
  return out;
};
