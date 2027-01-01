// Runs inside Chrome for smash_in_chrome.py: puts up one building after the other, hits it, and puts it back up.
import { MADE, weight } from '../src/kit.js';
import { steel } from '../src/masts.js';
import { PLANS } from '../src/plans.js';
import { settle } from '../src/settle.js';
import { Smash } from '../src/smash.js';
import { SIZES } from '../src/smash.wgsl.js';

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
    if (Math.abs(is[0] - was[0]) > 0.5) wrong.push(`two balls, ${name}: together they had ${was[0].toFixed(1)} and now have ${is[0].toFixed(1)}`);
    if (is[1] > 1.03 * was[1]) wrong.push(`two balls, ${name}: faster than before, ${(is[1] / was[1]).toFixed(2)} times the energy`);
  }
  // however many lie around, the next one hits like the first one
  for (const many of [0, 30, 80]) {
    S.clear();
    for (let i = 0; i < many; i++) S.put({ ...ball, p: [-60 + 3 * (i % 12), 0.31, 60 + 3 * Math.floor(i / 12)], v: [0, 0, 0] });
    const wall = Array.from({ length: 36 }, (_, i) => S.put({ p: [(i % 6) - 2.5, 0.5 + Math.floor(i / 6), 0], q: [0, 0, 0, 1], v: [0, 0, 0], w: [0, 0, 0], s: [0.98, 1, 0.4], mass: 940, made: MADE.concrete, grip: 0.6 })), k = S.put({ ...ball, ball: 0.7, mass: 10886, p: [0, 3, 9], v: [0, 1, -34] });
    S.steps(60);
    const [vx, vy, vz] = await S.read('motion', 32 * k, 32), { pose } = await S.report(), moved = wall.filter((i) => Math.abs(pose[8 * i + 2]) > 0.3).length;
    if (moved < 2 || Math.hypot(vx, vy, vz) > 33) wrong.push(`with ${many} balls lying around the next one flies through a wall: ${moved} stones moved, still ${Math.hypot(vx, vy, vz).toFixed(1)} m/s`);
  }
  // a hole is dug under one that lies there: it falls in, and one beside it does not notice
  S.clear();
  const [over, beside] = [0, 9].map((x) => S.put({ ...ball, p: [x, 0.31, 0], v: [0, 0, 0] }));
  S.steps(20);
  S.dig(new Float32Array(1600).fill(-2), 492, 492, 40, 40); // ten meters wide
  S.steps(150);
  await look('over a hole', over, (q) => Math.abs(q[1] + 2 - 0.31) < 0.12);
  await look('beside a hole', beside, (q) => Math.abs(q[1] - 0.31) < 0.05);
  S.ground(new Float32Array(N * N), -128, -128, 0.25);
  // a river beside a bank: concrete goes down in it, a beam of wood swims, steel plate goes down slowly, and beside it nothing changes
  S.clear();
  const bed = new Float32Array(N * N);
  const lake = new Uint8Array(N * N); // and a dry hole, just as deep, on the other side
  for (let z = 0; z < N; z++) for (let x = 0; x < 512; x++) { bed[z * N + x] = -5; lake[z * N + x] = 1; if (x > 100) bed[z * N + x + 512] = -5; }
  S.ground(bed, -128, -128, 0.25, 0, lake, 0);
  const box = (x, m, dense, s = [1, 0.5, 1]) => S.put({ p: [x, 4, 0], q: [0, 0, 0, 1], v: [0, 0, 0], w: [0, 0, 0], s, mass: 1000 * dense * s[0] * s[1] * s[2], made: m, grip: 0.6 }), fell = [box(-20, MADE.concrete, 2.4), box(-14, MADE.wood, 0.5), box(-8, MADE.sheet, 0.4), box(20, MADE.concrete, 2.4), box(50, MADE.wood, 0.5)], went = [];
  for (let k = 0; k < 60; k++) { S.steps(12); const { hits } = await S.report(); for (let i = 0; i < hits.length; i += 7) if (hits[i + 4] & 0x400) went.push(fell.indexOf(hits[i + 6])); if (k === 14) await look('steel plate goes down slowly', fell[2], (q) => q[1] < -0.2 && q[1] > -4.4); }
  await look('concrete in a river', fell[0], (q) => Math.abs(q[1] + 4.75) < 0.1);
  await look('wood in a river', fell[1], (q) => Math.abs(q[1]) < 0.12);
  await look('steel plate in a river', fell[2], (q) => q[1] < -4);
  await look('concrete beside it', fell[3], (q) => Math.abs(q[1] - 0.25) < 0.05);
  await look('wood in a dry hole beside it', fell[4], (q) => Math.abs(q[1] + 4.75) < 0.05);
  if (went.sort().join() !== '0,1,2') wrong.push(`into the river fell ${went.join()}`);
  S.ground(new Float32Array(N * N), -128, -128, 0.25);
  // two more places far away, one of them on a hill and one with a river: whatever comes down there lies on the ground of that place, all at the same time
  S.clear();
  S.ground(new Float32Array(N * N).fill(40), 700 - 128, -900 - 128, 0.25, 3);
  S.ground(new Float32Array(N * N).fill(-25), -1500 - 128, 400 - 128, 0.25, 7, new Uint8Array(N * N).fill(1), -20);
  const three = [[0, 0, 0], [700, 40, -900], [-1500, -20, 400]].map(([x, y, z]) => [S.put({ ...ball, p: [x, y + 5, z], v: [2, 0, 0] }), S.put({ p: [x + 6, y + 4, z], q: [0, 0, 0, 1], v: [0, 0, 0], w: [0, 0, 0], s: [1, 0.5, 1], mass: 250, made: MADE.wood, grip: 0.6 })]);
  for (let k = 0; k < 40; k++) S.steps(12);
  for (const [k, [name, x, y, z, float]] of [['here', 0, 0, 0], ['on the hill', 700, 40, -900], ['in the river', -1500, -25, 400, 5]].entries()) {
    await look(`a ball ${name}`, three[k][0], (q) => Math.abs(q[1] - y - 0.31) < 0.06 && Math.abs(q[0] - x) < 9 && Math.abs(q[2] - z) < 0.5);
    await look(`a beam ${name}`, three[k][1], (q) => Math.abs(q[1] - y - (float ?? 0.25)) < 0.13 && Math.abs(q[0] - x - 6) < 0.5);
  }
  for (const k of [3, 7]) S.noGround(k);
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
  let most = 0, skipped = 0, cracks = 0;
  for (let k = 0; k < 24; k++) { S.steps(10); r = await S.report(); most = Math.max(most, r.fast); skipped = Math.max(skipped, r.skipped); cracks += r.broken; }
  Object.assign(out, { down: r.down, cracks, ms: (performance.now() - t) / 240, most, sound: r.pose.subarray(0, 8 * r.n).every(Number.isFinite) });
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

/** Hits a building, takes it out as it lies there, and puts it back in another place of the memory: nothing may have changed, and nothing may jump. */
window.aside = async (kind, [x0, z0] = [0, 0]) => { // x0, z0: miles from the middle of the frame
  const flat = (x, z) => S.ground(new Float32Array(1024 * 1024), x0 + x - 128, z0 + z - 128, 0.25);
  const { list, bonds, at: stood, colors } = await settle(stage, PLANS[kind].blocks(), PLANS[kind]), n = list.length, pack = Smash.pack(list.map((t, i) => ({ ...t, p: [...stood.subarray(8 * i, 8 * i + 3)], q: [...stood.subarray(8 * i + 4, 8 * i + 8)] })), bonds, colors), blocks = PLANS[kind].blocks(), high = blocks.reduce((m, b) => m + b.p[1] * weight(b), 0) / blocks.reduce((m, b) => m + weight(b), 0);
  S.clear();
  flat(0, 0);
  const first = S.place(pack, { at: [x0 + 12, 0, z0 - 9], turn: 0.6, group: 3 }), ball = S.put({ p: [x0 + 12 + 14, Math.max(1.5, high), z0 - 9 + 14], // at the height of most of its weight
    ball: 1, mass: 32660, made: MADE.steel, grip: 0.5, v: [-26, 2, -26] });
  let r, broke = 0;
  for (let k = 0; k < 60; k++) { S.late = Math.max(0, Math.min(1, (k / 6 - 4) / 3)); S.steps(20); r = await S.report(); broke += r.broken; if (k > 12 && r.fast < 0.2) break; } // late: like in the wreck-worker, or a wheel would swing on and on. A chimney that is still tipping over goes on tipping when it is back
  const still = r.fast, { late } = S;
  S.remove([ball]);
  const was = r.pose.slice(8 * first, 8 * (first + n)), { down } = r, out = await S.lift(first, pack), holds = (p) => { const h = new Uint32Array(p.hold); let c = 0; for (let k = 0; k < p.m; k++) if (h[76 * k + 2]) c++; return c; };
  let alone = 0, goes = 0;
  for (let k = 0; k < 12; k++) { S.steps(10); r = await S.report(); alone = Math.max(alone, r.fast); goes += r.broken; } // what it does when nobody takes it out
  S.clear();
  S.late = late; // by the same rules as before, or one would compare two different things
  flat(48, -32); // the physics looks at a place next to it when it comes back
  S.add(Array.from({ length: 5 }, (_, i) => ({ p: [x0 + 80 + 3 * i, 0.5, z0 + 80], s: [1, 1, 1], mass: 400, made: MADE.wood, grip: 0.5 }))); // so it gets other numbers
  const again = S.place(out);
  S.steps(1, { dry: true });
  r = await S.report();
  const same = Math.max(...was.map((v, i) => (i % 8 !== 3 ? Math.abs(v - r.pose[8 * again + i]) : 0)));
  S.rest();
  r = await S.report();
  const start = r.pose.slice(), downs = r.down; // before anything moves: a wheel that hangs by its last bolts may come down some more, with or without being set aside
  let jump = 0, more = 0, was2 = start, fell = 0;
  for (let k = 0; k < 12; k++) { // faster than something that falls: then it was pushed
    S.steps(10);
    r = await S.report();
    more += r.broken;
    fell = 0;
    for (let i = 8 * again; i < 8 * (again + n); i += 8) {
      if (r.pose[i + 3] > 0.75 || start[i + 3] > 0.75 || r.pose[i + 1] < -4000) continue;
      const drop = Math.max(0, start[i + 1] - r.pose[i + 1]), v = Math.hypot(...[0, 1, 2].map((q) => r.pose[i + q] - was2[i + q])) * 12;
      if (drop > 1) fell++;
      jump = Math.max(jump, v - Math.sqrt(2 * 9.81 * drop));
    }
    was2 = r.pose.slice();
  }
  const back = await S.lift(again, out);
  S.late = 0;
  return { kind, still, moved: again - first, same, broke, held: holds(out), of: out.m, after: holds(back), down, downs, jump, alone, more, goes, tipped: fell, sound: r.pose.subarray(0, 8 * r.n).every(Number.isFinite) };
};

/** Once the worst is over (late): the heap of a house that blew up has to come to rest, and what loses its posts has to fall all the same. low: up to which height all of it is taken away. */
window.later = async (kind, low) => {
  const blocks = PLANS[kind].blocks(), { list, bonds, at: stood, colors } = await settle(stage, blocks, PLANS[kind]), n = blocks.length, pack = Smash.pack(list.map((t, i) => ({ ...t, p: [...stood.subarray(8 * i, 8 * i + 3)], q: [...stood.subarray(8 * i + 4, 8 * i + 8)] })), bonds, colors), go = async (steps) => { let r; for (let k = 0; k < steps; k += 12) { S.steps(12); r = await S.report(); } return r; };
  S.clear();
  let first = S.place(pack), r;
  S.steps(1, { dry: true });
  for (const p of [[-3, 1.4, 1], [3, 1.6, -1], [0, 4, 0]]) { S.burst(p, 8, [0, 6, 0], 21); S.steps(1); await go(36); }
  const before = (await go(960)).moving, falls = [];
  S.late = 1;
  let after = before, took = 0;
  while (after >= 3 + 0.002 * n && took < 20) { S.late = 1 + Math.max(0, Math.min(1, (took - 3) / 4)); after = (await go(60)).moving; took += 0.5; } // like the wreck-worker, which lets it sleep from there on
  for (const late of [0, 1]) {
    S.clear();
    first = S.place(pack);
    S.steps(1, { dry: true });
    S.late = late;
    S.steps(12);
    r = await S.report();
    const top = blocks.map((b, i) => [b.p[1], first + i]).filter(([y]) => y > low + 0.6).map(([, i]) => i), high = () => top.reduce((s, i) => s + r.pose[8 * i + 1], 0) / top.length, y0 = high();
    S.smash(blocks.map((b, i) => [b.p[1], first + i]).filter(([y]) => y > 0.3 && y < low).map(([, i]) => i));
    r = await go(60);
    falls.push(y0 - high());
  }
  S.late = 0;
  return { kind, n, before, after, took, falls, starts: Math.sqrt(2 * falls[0] / 9.81) - Math.sqrt(2 * Math.max(0, falls[1]) / 9.81), sound: r.pose.subarray(0, 8 * r.n).every(Number.isFinite) };
};

/** A mast on wires: it stands perfectly still, one wire less only makes it sway, and without all of one side it comes down toward the others. One that is pulled too hard snaps, and only that one. slope: how much higher the ground is where they end. */
window.wired = async (name, slope = 0) => {
  const plan = steel(name), blocks = plan.blocks(), n = blocks.length, peak = blocks.reduce((k, b, i) => (b.p[1] > blocks[k].p[1] ? i : k), 0), { list, bonds, wires, at, colors } = await settle(stage, blocks, plan), pack = Smash.pack(list.map((t, i) => ({ ...t, p: [...at.subarray(8 * i, 8 * i + 3)], q: [...at.subarray(8 * i + 4, 8 * i + 8)] })), bonds, colors, wires), wrong = [];
  const put = () => { S.clear(); S.late = 0; const first = S.place(pack, { at: [4, slope, -3], turn: 0.8, group: 1 }); S.steps(1, { dry: true }); return first; }, top = (r, first) => [0, 1, 2].map((k) => r.pose[8 * (first + peak) + k] - [4, slope, -3][k]);
  const run = async (sec, first) => { let broken = 0; const snapped = []; let r; for (let k = 0; k < sec * 10; k++) { S.steps(12); r = await S.report(); broken += r.broken; snapped.push(...S.snapped(r.hits)); } return { r, broken, snapped, top: top(r, first) }; };
  let first = put();
  const high = blocks[peak].p[1], still = await run(6, first), load = await S.read('marks', 5 * SIZES.things * 4, 4 * S.wires.length);
  if (Math.hypot(still.top[0], still.top[2]) > 0.05 || Math.abs(still.top[1] - high) > 0.1 || still.broken || still.snapped.length) wrong.push(`does not stand still: ${still.top.map((v) => v.toFixed(2))}, ${still.broken} joints, ${still.snapped.length} wires`);
  if (load.some((v, k) => !(v > 0.01 * wires[k].pull && v < 0.2 * wires[k].pull))) wrong.push(`its wires carry ${[...load].map((v) => Math.round(v / 1000))} kN`);
  first = put();
  S.cut([wires.length - 1]);
  const one = await run(5, first);
  if (one.top[1] < 0.97 * high) wrong.push(`falls without one wire: ${one.top.map((v) => v.toFixed(1))}`);
  first = put();
  S.cut(wires.flatMap((_, k) => (k % 3 ? [] : [k]))); // all that go to one side
  const l = Math.hypot(wires[0].to[0], wires[0].to[2]), u = wires[0].to[0] / l, v = wires[0].to[2] / l, way = [u * Math.cos(0.8) + v * Math.sin(0.8), v * Math.cos(0.8) - u * Math.sin(0.8)], all = await run(Math.max(18, 0.16 * high), first), toward = all.top[0] * way[0] + all.top[2] * way[1];
  if (all.top[1] > 0.7 * high || toward > -0.2 * high) wrong.push(`without one side it only leans: ${all.top.map((v) => v.toFixed(1))}`);
  const short = { ...pack, wires: pack.wires.map((w, k) => (k === 4 ? { ...w, long: 0.96 * w.long } : w)) }; // one was cut too short: it snaps, and the others hold
  S.clear();
  first = S.place(short, { at: [4, slope, -3], turn: 0.8, group: 1 });
  const hard = await run(1.5, first);
  if (hard.snapped.length !== 1 || hard.snapped[0][0] !== first || hard.snapped[0][1] !== 4 || S.wires.filter(Boolean).length !== wires.length - 1 || hard.top[1] < 0.97 * high) wrong.push(`too short, and told ${JSON.stringify(hard.snapped)}, left ${S.wires.filter(Boolean).length} of ${wires.length}, ${hard.top.map((v) => v.toFixed(1))}`);
  first = put(); // it is laid aside with a wire gone, and comes back like that
  S.cut([1]);
  await run(1, first);
  const kept = await S.lift(first, pack);
  S.drop(first);
  const none = S.wires.filter(Boolean).length;
  const back = S.place(kept);
  S.steps(1, { dry: true });
  const later = await run(2, back), ties = S.wires.filter(Boolean);
  if (none || ties.length !== wires.length - 1 || ties.some((w) => w.k === 1 || w.first !== back) || later.top[1] < 0.97 * high) wrong.push(`comes back with ${ties.map((w) => w.k)}, ${later.top.map((v) => v.toFixed(1))}, ${none} were left over`);
  S.clear();
  return { name, n, wires: wires.length, wrong, fell: all.top.map(Math.round) };
};
