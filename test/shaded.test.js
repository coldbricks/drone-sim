// Houses under trees: the laser saw the leaves, and the house must not become a tower. See shaded() in src/roof.js.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shaded } from '../src/roof.js';
import { survey } from '../src/real.js';

const dice = (n) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
/** What the laser saw of a house of 12 by 9 meters, every 60 cm. */
const seen = (high) => { const out = [], roll = dice(5); for (let z = -4.2; z < 4.5; z += 0.6) for (let x = -5.7; x < 6; x += 0.6) out.push([x, z, high(x, z, roll)]); return out; };
const gable = (x, z) => 7.5 - 0.5 * Math.abs(z), leaves = (x, z, roll) => 11 + 8 * roll();

test('a roof is a roof, also a steep one, and a tall flat one', () => {
  assert.equal(shaded(seen(gable), 0, true), null);
  assert.equal(shaded(seen((x, z) => 9 - 1.1 * Math.abs(z)), 0, true), null);
  assert.equal(shaded(seen(() => 15.2), 0, false), null);
  assert.equal(shaded(seen((x) => (x < -2 ? 4.5 : 14.1)), 0, false), null, 'a low part in the back');
  assert.equal(shaded(seen((x) => (x < -3 ? 0.3 : 13.8)), 0, false), null, 'an outline that is off shows the yard');
});

test('with a tree above half of it the house keeps its own height', () => {
  const half = shaded(seen((x, z, roll) => (x > 1 ? leaves(x, z, roll) : gable(x, z))), 0, true);
  assert.ok(half > 5 && half < 8, String(half));
  assert.equal(shaded(seen((x, z, roll) => (x > -2 ? leaves(x, z, roll) : gable(x, z))), 6.6, true), 6.6, 'the list knows better');
  const all = shaded(seen(leaves), 0, true);
  assert.ok(all >= 3 && all <= 9.5, String(all));
});

test('so a house in the woods has two floors and not six', () => {
  const at = [-89.8501, 41.7501], k = 111320 * Math.cos(at[1] * Math.PI / 180), W = 12, D = 9, ring = [[0, 0], [W, 0], [W, D], [0, D]], nx = 20, nz = 15;
  const scan = (high) => { const roll = dice(9), h = Buffer.alloc(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = Math.min(254, Math.round(high(i * 0.6 - 5.7, j * 0.6 - 4.2, roll) * 4)); return h; };
  const make = (high) => survey({ id: 'w1', kind: 'house', ring: ring.map(([x, z]) => [at[0] + x / k, at[1] - z / 110950]), scan: { x: 0, z: 0, s: 0.6, nx, nz, u: 0.25, h: scan(high).toString('base64') } }, ring);
  const plain = make(gable), woods = make((x, z, roll) => (x > 0 ? leaves(x, z, roll) : gable(x, z)));
  assert.equal(woods.kind, 'house');
  assert.ok(Math.abs(woods.floors - plain.floors) <= 1 && woods.floors < 4, `${woods.floors} and ${plain.floors}`);
  assert.ok(woods.seen.every((q) => q[2] < 11));
});
