// The ground around a house: what the laser saw of it, and what the aerial photo shows there.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { foot, gain, ground, level, outward, patch, surfaces } from '../src/yard.js';

const text = (v) => btoa(String.fromCharCode(...v)), near = (a, b, d = 1e-3) => assert.ok(Math.abs(a - b) < d, `${a} instead of ${b}`);

test('the ground goes on under a house, and one knows where the laser really saw it', () => {
  const g = ground({ x: -3, z: -3, s: 3, nx: 3, nz: 3, v: text([100, 100, 100, 110, 255, 110, 120, 120, 120]) }); // one meter up for every three to the south, a house in the middle
  near(g(-1.5, -1.5), 0);
  near(g(1.5, 1.5), 1);
  near(g(4.5, 4.5), 2);
  near(g(0, 3), 1.5, 0.01);
  near(g(-50, 50), 2); // farther out it goes on as at the edge
  assert.deepEqual([[-1.5, -1.5], [1.5, 1.5], [50, 0]].map(([x, z]) => g.seen(x, z)), [true, false, false]);
  assert.equal(ground(null), null);
  assert.equal(ground({ x: 0, z: 0, s: 3, nx: 2, nz: 2, v: text([255, 255, 255, 255]) }), null);
});

test('a lawn says how high the ground is, not the trees and not the flat roof next door', () => {
  near(foot([-12.1, -12, -11.9, -12.05, -12, -9, -7.2, -5.1, -3, -8.1, -8, -8.05, -8, -7.95, -8.1]), -12.01, 0.05);
  assert.equal(foot([]), null);
});

test('right at the wall the photo shows the edge of the roof, so one looks farther out', () => {
  const house = [[0, 8], [10, 8], [10, 0], [0, 0]];
  assert.deepEqual(outward(house, 5, -3, 1.5), [5, -3]);
  near(outward(house, 5, -0.2, 1.5)[1], -1.5);
  near(outward(house, 11, 4, 1.5)[0], 11.5);
  const [x, z] = outward(house, 5, 0.4, 1.5); // from inside, too
  near(x, 5);
  near(z, -1.5);
});

test('lawns get green, driveways stay gray, shade becomes like the rest', () => {
  const lawn = { rgb: [70, 84, 62], rough: 0.05 }, drive = { rgb: [92, 93, 95], rough: 0.03 }, shade = { rgb: [24, 30, 38], rough: 0.04 }, bush = { rgb: [88, 84, 86], rough: 0.3 };
  const [a, b, c, d, none] = surfaces([lawn, drive, shade, bush, null, lawn, lawn, lawn, lawn, lawn, lawn]);
  assert.equal(none, null);
  assert.ok(a.grass > 0.95 && a.rgb[1] > 1.4 * a.rgb[0] && a.rgb[1] > 2 * a.rgb[2], 'the lawn');
  assert.ok(b.grass < 0.05 && Math.max(...b.rgb) < 1.15 * Math.min(...b.rgb), 'the driveway');
  assert.ok(c.grass > 0.95 && c.rgb[1] > 0.6 * a.rgb[1], 'the shade');
  assert.ok(d.grass > 0.7, 'a bush without leaves stands on a lawn');
});

test('the colors get the balance the roofs have', () => {
  const look = () => [100, 100, 120], s = { x: 0, z: 0, s: 1, nx: 4, nz: 4, p: text(Array.from({ length: 16 }, () => [110, 100, 102]).flat()) };
  gain(s, look).forEach((v, i) => near(v, [1.1, 1, 0.85][i]));
  assert.deepEqual(gain(null, look), [1, 1, 1]);
  assert.ok(patch((x) => (x > 0 ? [200, 200, 200] : [20, 20, 20]), 0, 0).rough > 0.5);
  near(patch(look, 0, 0).rough, 0);
});

test('the ground shows its color where it is known or flat, but no roof, no tree and no car does', () => {
  const n = 64, m = n / 2, raw = new Float32Array(n * n).fill(5050), bare = new Float32Array(n * n), house = new Uint8Array(m * m), at = (i, j) => (n - 1 - j) * n + i, box = (a, b, c, d, put) => { for (let j = b; j < d; j++) for (let i = a; i < c; i++) put(i, j); };
  box(8, 8, 20, 20, (i, j) => { raw[at(i, j)] = 5057; house[(j >> 1) * m + (i >> 1)] = 1; }); // a house with a flat roof: i to the east, j to the south
  box(30, 8, 42, 20, (i, j) => { raw[at(i, j)] = 5050 + 3 + 2 * Math.sin(1.9 * i) * Math.cos(2.3 * j); }); // a tree
  box(30, 40, 38, 48, (i, j) => { raw[at(i, j)] = 5051.5; bare[at(i, j)] = 5050; }); // a car on a driveway the laser knows
  raw[at(60, 60)] = 0;
  const out = level({ raw, bare, house }, n), see = (i, j) => out[Math.floor((n - 1 - j) / 2) * m + (i >> 1)];
  assert.equal(out.length, m * m);
  assert.ok(see(14, 14) === 0 && see(50, 30) === 5050 && see(4, 50) === 5050, 'the roof is none, the lawn is');
  assert.equal(see(34, 44), 5050); // the ground under the car, not the car
  let tree = 0;
  box(31, 9, 41, 19, (i, j) => { if (see(i, j)) tree++; });
  assert.ok(tree < 25, `${tree} of 100 spots of the tree`);
  assert.equal(level({ raw, bare: null, house: null }, n).length, m * m); // nobody knows anything there
});
