// The air where it moves: over a fire, and when something blows up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { above, blast, feels, hearths, plume, shake, shoved } from '../src/gusts.js';

const near = (a, b, by) => assert.ok(Math.abs(a - b) < by, `${a} instead of ${b}`);

test('over a fire the air rises and is hot, less so the higher one is', () => {
  for (const kw of [300, 5000, 60000, 800000]) {
    let last = { v: Infinity, hot: Infinity };
    for (let y = 0.24 * kw ** 0.4; y < 400; y *= 1.3) { const p = plume(kw, y); assert.ok(p.v < last.v && p.hot < last.hot); last = p; }
    for (const z of [0.08, 0.2]) { const y = z * kw ** 0.4, a = plume(kw, y * 0.999), b = plume(kw, y * 1.001); near(a.v / b.v, 1, 0.04); near(a.hot / b.hot, 1, 0.05); } // the three parts fit together
  }
  near(plume(30000, 20).v, 12.6, 0.5); // a house that burns all over: 28 miles an hour, straight up
  near(plume(30000, 10).hot, 410, 40);
  assert.ok(plume(30000, 40).hot < 60, 'and from 130 feet up one feels it, but it does not hurt');
  assert.deepEqual([plume(0, 5).v, plume(100, -1).v], [0, 0]);
});

test('many small fires next to each other are one large one, and far apart they are not', () => {
  const room = Array.from({ length: 16 }, (_, i) => ({ x: 1 + (i % 4), y: 0, z: 1 + Math.floor(i / 4), r: 0.6 })), one = hearths(room), kw = one.reduce((s, h) => s + h.kw, 0);
  assert.equal(one.length, 1);
  near(kw, 16 * 450 * Math.PI * 0.36, 1);
  const split = hearths(room.map((f) => ({ ...f, x: f.x + 4.5 }))); // the same, but the border of a cell goes through it
  assert.ok(split.length === 2);
  near(above(split, 7, 25, 2.5).up / above(one, 2.5, 25, 2.5).up, 1, 0.12);
  assert.ok(hearths([{ x: 0, y: 0, z: 0, r: 1, oil: true }])[0].kw > 3 * hearths([{ x: 0, y: 0, z: 0, r: 1 }])[0].kw);
  assert.equal(hearths([{ x: 0, y: 0, z: 0, r: 1, k: 0 }]).length, 0);
  const heap = hearths(Array.from({ length: 200 }, () => ({ x: 1, y: 0, z: 1, r: 1.5 })))[0];
  assert.ok(heap.kw < 450 * 50 && heap.kw > 20000 && heap.r < 4, 'a heap of burning things is not a volcano');
});

test('beside it there is nothing, and with wind the fountain leans', () => {
  const fire = hearths(Array.from({ length: 30 }, (_, i) => ({ x: i % 6, y: 2, z: Math.floor(i / 6), r: 0.8 })));
  assert.equal(above(fire, 60, 20, 0), null);
  assert.equal(above(fire, 2.5, 1, 2), null, 'under it, too');
  const still = above(fire, 2.5, 30, 2).up, blown = above(fire, 2.5, 30, 2, [8, 0])?.up ?? 0, lee = above(fire, 2.5 + 8 * 0.75 * 28 / plume(fire.reduce((s, h) => s + h.kw, 0), 28).v, 30, 2, [8, 0])?.up ?? 0;
  assert.ok(blown < 0.4 * still && lee > 0.7 * still, `${still}, ${blown}, ${lee}`);
});

test('a blast is what the books say', () => {
  // one kilogram of TNT: the pressure at 1, 5 and 20 meters
  const kg = 10 / Math.cbrt(430); // reach
  near(blast(kg, 1).p, 990, 250);
  near(blast(kg, 5).p, 29, 5);
  near(blast(kg, 20).p, 4.6, 1);
  near(blast(10, 343).late, 1, 1e-9);
  assert.ok(blast(10, 20).p > 100 && blast(10, 35).p < 40, 'closer than 65 feet to a large bomb nothing stays in one piece');
  assert.ok(blast(10, 25, true).p < 0.35 * blast(10, 25).p);
});

test('a light drone is thrown away, a heavy one is hardly moved', () => {
  const at = (id, far) => shoved(id, blast(10, far));
  assert.ok(at('mavic', 25) > 3 && at('mavic', 25) < 10, `${at('mavic', 25)}`);
  assert.ok(at('mavic', 60) > 0.4 && at('mavic', 60) < 2, `${at('mavic', 60)}`);
  assert.ok(at('mini', 30) > at('mavic', 30) && at('mavic', 30) > 4 * at('tank', 30), [at('mini', 30), at('mavic', 30), at('tank', 30)].join());
  assert.ok(at('mini', 1) <= 22);
});

test('who rides on every gust, and who does not', () => {
  const all = Object.fromEntries(['mini', 'mavic', 'racer', 'tank', 'quadjet', 'mach'].map((id) => [id, feels(id)]));
  assert.ok(all.mini.takes > all.mavic.takes && all.mavic.takes > all.racer.takes && all.racer.takes > all.tank.takes);
  assert.ok(all.mini.holds > 6 && all.mini.holds < 10, `${all.mini.holds}`);
  assert.ok(all.tank.holds > 2 * all.mini.holds);
  assert.ok(all.mini.melts < all.tank.melts && all.mini.warms < all.tank.warms);
});

test('it shakes, but it does not carry anybody away', () => {
  const sum = [0, 0, 0], n = 6000;
  for (let i = 0; i < n; i++) shake(i / 60, 1.3).forEach((v, k) => { assert.ok(Math.abs(v) <= 1); sum[k] += v / n; });
  for (const v of sum) near(v, 0, 0.02);
});
