import test from 'node:test';
import assert from 'node:assert/strict';
import { Ground, NONE } from '../src/terrain.js';

/** 100 x 100 meters, half a meter apart, from a formula. */
const land = (f) => { const n = 200, y = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) y[j * n + i] = f((i + 0.5) / 2 - 50, (j + 0.5) / 2 - 50); return new Ground(y, n, 0, 0, 50); };

test('heights in between are read off the slope, and outside there is nothing', () => {
  const g = land((x, z) => 3 + 0.1 * x - 0.2 * z);
  for (const [x, z] of [[0, 0], [12.3, -7.9], [-44.4, 30.1]]) assert.ok(Math.abs(g.at(x, z) - (3 + 0.1 * x - 0.2 * z)) < 1e-4);
  assert.equal(g.at(51, 0), NONE);
});

test('a look meets the ground where it should', () => {
  const g = land((x) => (x > 20 ? 15 : 0));
  assert.ok(Math.abs(g.meet([0, 10, 0], [0, -1, 0], 100) - 10) < 0.02);
  const s = Math.SQRT1_2;
  assert.ok(Math.abs(g.meet([-20, 10, 0], [s, -s, 0], 100) - 10 / s) < 0.05);
  assert.ok(Math.abs(g.meet([0, 10, 0], [1, 0, 0], 100) - 20) < 0.6, 'the wall of a house');
  assert.equal(g.meet([0, 10, 0], [0, 1, 0], 100), null);
});

test('level ground is taken where one looks, a lamp post does not matter, and it faces the one who looks', () => {
  const g = land((x, z) => (Math.hypot(x - 1, z - 1) < 0.4 ? 9 : 0.2)), s = g.spot([12, 10], [0, 0, 0], [0, 5, 40]);
  assert.deepEqual(s.at.map((v) => Math.round(v * 100) / 100), [0, 0.2, 0]);
  assert.ok(Math.abs(s.turn) < 1e-9 && !s.moved);
});

test('on a slope or on a house it goes to the closest level spot, never onto another building or the one who looks', () => {
  const g = land((x) => (x < 0 ? 0 : x * 0.6)), s = g.spot([10, 10], [8, 5, 0], [-40, 5, 0]);
  assert.ok(s.moved && s.at[0] < 0 && s.at[0] > -12, `${s.at}`);
  const t = g.spot([10, 10], [8, 5, 0], [-40, 5, 0], [{ x: s.at[0], z: s.at[2], half: 5 }]);
  assert.ok(Math.hypot(t.at[0] - s.at[0], t.at[2] - s.at[2]) > 11);
  const u = land(() => 0).spot([10, 10], [0, 0, 0], [1, 2, 0]);
  assert.ok(Math.hypot(u.at[0] - 1, u.at[2]) >= 12);
  assert.equal(land((x, z) => x * 0.6 + z).spot([10, 10], [0, 0, 0], [-40, 5, 0]), null);
});
