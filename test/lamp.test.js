// All that burns and goes off near each other, as one lamp.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { together } from '../src/lamp.js';

const far = (l, d) => l.k * l.r * l.r / (d * d); // how bright it is far away

test('one alone stays as it is, and nothing gives no light', () => {
  const one = together([{ p: [3, 4, 5], r: 2, k: 7 }]);
  assert.deepEqual(one.p, [3, 4, 5]);
  assert.ok(Math.abs(one.r - 2) < 1e-9 && Math.abs(one.k - 7) < 1e-9);
  assert.deepEqual(one.tint, [1, 0.52, 0.2]);
  assert.equal(together([]), null);
  assert.equal(together([{ p: [0, 0, 0], r: 2, k: 0 }]), null);
});

test('a car that blows up next to a ball of fire does not take its light away', () => {
  const ball = { p: [0, 20, 0], r: 15.7, k: 60 }, car = { p: [30, 1, 0], r: 5.8, k: 112 }, both = together([ball, car]);
  assert.ok(Math.abs(far(both, 500) - far(ball, 500) - far(car, 500)) < 1e-9, 'from far away it is exactly both');
  assert.ok(both.p[0] < 9 && both.p[1] > 14, 'and it comes from the ball');
  assert.ok(both.r > 5.8 && both.r < 15.7);
});

test('an electric arc is blue, and a fire next to it makes it less so', () => {
  const arc = { p: [0, 0, 0], r: 1, k: 10, cold: true };
  assert.ok(together([arc]).tint[2] === 1);
  const t = together([arc, { p: [1, 0, 0], r: 1, k: 10 }]).tint;
  assert.ok(Math.abs(t[2] - 0.6) < 1e-9 && Math.abs(t[0] - 0.71) < 1e-9);
});
