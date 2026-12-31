// Oil tanks and silos: found by their round outline, measured in a picture, and built.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { next, oil } from '../src/charges.js';
import { glueUp } from '../src/glue.js';
import { hold, kit } from '../src/kit.js';
import { raise, survey } from '../src/real.js';
import { circle, gauge, holes, tank, vat } from '../src/tanks.js';

const round = (r, n = 16, [x, z] = [0, 0]) => Array.from({ length: n }, (_, i) => [x + r * Math.cos(2 * Math.PI * i / n), z + r * Math.sin(2 * Math.PI * i / n)]);
/** A picture of a tank: r wide, H high, with a cone, a dome or a floating roof, beside the place the lists say. */
const seen = ({ r, H, rise = 0, deck = null, by = [0, 0] }) => (x, z) => { const d = Math.hypot(x - by[0], z - by[1]), wavy = 0.04 * Math.sin(5 * x + 3 * z) + 50; return d > r ? wavy : d > r - 0.5 || deck === null ? wavy + H + (deck === null ? rise * (1 - d / r) : 0) : wavy + deck; };

test('a circle is a circle, and a square house with a bay window is none', () => {
  const c = circle(round(18.7, 16, [3, -2]));
  assert.ok(Math.hypot(c.x - 3, c.z + 2) < 0.01 && Math.abs(c.r - 18.7) < 0.01);
  assert.ok(circle([...round(6, 36), round(6, 36)[0]]), 'closed or not');
  assert.equal(circle(round(6, 8)), null, 'an octagon is a gazebo');
  assert.equal(circle([[0, 0], [10, 0], [10, 3], [11, 4], [11, 6], [10, 7], [10, 10], [0, 10], [0, 7], [0, 5], [0, 3]]), null);
  assert.equal(circle(round(6, 20).map(([x, z]) => [x, 0.8 * z])), null, 'an egg is none either');
});

test('round things in the lists become tanks and silos', () => {
  const s = survey({ id: 'w1', kind: 'works', h: 14.8 }, round(18.7));
  assert.deepEqual([s.kind, s.oil, s.silo], ['tank', true, false]);
  assert.ok(Math.abs(s.tall - 15) < 1.5);
  assert.equal(survey({ id: 'w2', kind: 'works', h: 29.5 }, round(5, 24)).silo, true);
  assert.notEqual(survey({ id: 'w3', kind: 'office', h: 28 }, round(40, 40)).kind, 'tank', 'an arena stays one');
  assert.equal(survey({ id: 'w4', kind: 'office', h: 14.8, farm: 5 }, round(22.6)).kind, 'tank', 'in a tank farm it is a tank, whatever the lists call it');
});

test('the picture says where it stands, how wide and high it is, and what is on top', async () => {
  const p = vat({ id: 'w1' }, { x: 0, z: 0, r: 18 }, null, 5);
  const cone = await gauge(p, seen({ r: 18.8, H: 14.2, rise: 1.5, by: [1.2, -0.8] }));
  assert.ok(Math.hypot(cone.by[0] - 1.2, cone.by[1] + 0.8) < 0.15 && Math.abs(cone.plan.r - 18.8) < 0.15 && Math.abs(cone.plan.H - 14.2) < 0.15, JSON.stringify([cone.by, cone.plan.r, cone.plan.H]));
  assert.ok(cone.plan.lid === 'cone' && Math.abs(cone.plan.rise - 1.5) < 0.4);
  const open = await gauge(p, seen({ r: 18, H: 14.6, deck: 6 }));
  assert.ok(open.plan.lid === 'float' && Math.abs(open.plan.deck - 6) < 0.1 && Math.abs(open.plan.H - 14.6) < 0.2);
  assert.equal(await gauge(p, () => 50), null, 'nothing stands there anymore');
});

for (const [name, plan] of Object.entries({ 'a big one with a cone': { r: 18.7, H: 14.6, rise: 1.7, lid: 'cone' }, 'one whose roof floats': { r: 22.8, H: 14.9, rise: 0, lid: 'float', deck: 7.5 }, 'a small one': { r: 6, H: 9, rise: 0.6, lid: 'cone' }, 'a silo': { r: 4.4, H: 28, rise: 2, lid: 'dome', silo: true } })) test(`${name} holds together`, () => {
  const list = kit((k) => tank(k, { deck: 0, silo: false, seed: 77, ...plan }))(), bonds = glueUp(list, hold), on = new Set([-1]), next2 = [-1], to = new Map();
  for (const { a, b } of bonds) for (const [i, j] of [[a, b], [b, a]]) to.set(i, [...to.get(i) ?? [], j]);
  while (next2.length) for (const j of to.get(next2.pop()) ?? []) if (!on.has(j)) { on.add(j); next2.push(j); }
  assert.ok(list.length > 60 && list.length < 1250, `${list.length} pieces`);
  assert.ok(list.every((b) => b.s.every((v) => v > 0.02 && v <= 5.5)), 'none too large: ' + JSON.stringify(list.filter((b) => b.s.some((v) => v <= 0.02 || v > 5.5)).slice(0, 4).map((b) => [b.p, b.s])));
  assert.deepEqual(list.flatMap((b, i) => (on.has(i) ? [] : [[i, b.p.map((v) => +v.toFixed(1)).join(' '), b.s.map((v) => +v.toFixed(2)).join(' ')].join(': ')])), [], 'every piece holds on to the ground somehow');
});

test('it is built as the kind of thing it is', () => {
  const s = survey({ id: 'w1', kind: 'works', h: 14.8 }, round(12));
  assert.ok(raise(s).length > 200);
});

test('a big one goes up harder, and takes along what stands close', () => {
  const [big, small] = [oil(20, 14), oil(4, 8)];
  assert.ok(big[0].reach > 1.4 * small[0].reach && big[0].fire > 1.4 * small[0].fire && big.length === 6 && small.length === 3 && big.every((c) => c.gas) && big[0].lift > 20);
  const share = (gap, away) => { let n = 0; for (let k = 0; k < 400; k++) if (next(gap, 18, away, () => (k + 0.5) / 400) !== null) n++; return n / 400; };
  assert.ok(share(6, 0) === 1 && share(24, 0) > 0.6 && share(24, 0) < 0.8 && share(60, 0) === 0 && share(6, 9) < 0.8);
});

test('a hole in the shell leaks where it is, and only below the surface', () => {
  const n = 40, rows = 5, wall = [], B = new Float32Array(8 * n * rows), r = 12;
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const k = j * n + i, a = 2 * Math.PI * i / n; B.set([5 + r * Math.cos(a), 100 + 1.2 + 2.4 * j, -3 + r * Math.sin(a)], 8 * k); wall.push(k); }
  const P = B.slice(), at = [5, 100, -3];
  assert.deepEqual(holes(wall, P, B, at, 9, () => 5), []);
  P[8 * (1 * n + 10) + 3] = 1; // one plate at 90 degrees, 3.6 m up, is gone
  P[8 * (4 * n + 30)] += 9; // and one far above the oil
  const [h, ...more] = holes(wall, P, B, at, 9, () => 5);
  assert.ok(more.length === 0 && Math.abs(h.a - Math.PI / 2) < 0.02 && Math.abs(h.y - 3.6) < 0.01 && h.area === 5 && h.flow > 40, JSON.stringify(h));
});
