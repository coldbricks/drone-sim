import test from 'node:test';
import assert from 'node:assert/strict';
import { fly } from './fly.js';
import { RUN, drop, falls, lane, plane, row } from '../src/strike.js';

test('nine bombs in a row, as far apart as they should be, and the middle one goes where one looks', () => {
  const s = row([10, -4], 0.7);
  assert.equal(s.length, RUN.many);
  assert.deepEqual(s[4].map((v) => +v.toFixed(9)), [10, -4]);
  for (let k = 1; k < s.length; k++) assert.ok(Math.abs(Math.hypot(s[k][0] - s[k - 1][0], s[k][1] - s[k - 1][1]) - RUN.gap) < 1e-9);
});

test('the row goes where it hits the most houses', () => {
  const street = Array.from({ length: 7 }, (_, i) => [(i - 3) * 14, 5 * Math.sin(i)]), at = (turn) => street.map(([x, z]) => [x * Math.cos(turn) - z * Math.sin(turn), x * Math.sin(turn) + z * Math.cos(turn)]);
  for (const turn of [0, 0.5, 1.2, 2.4]) {
    const homes = at(turn), { a } = lane([0, 0], [-60, -45], (x, z) => homes.flatMap(([u, v], id) => (Math.hypot(u - x, v - z) < 8 ? [{ id, worth: 3 }] : [])));
    const off = Math.abs(((a - turn) % Math.PI + 1.5 * Math.PI) % Math.PI - Math.PI / 2);
    assert.ok(off < 0.27, `the street runs at ${turn}, the row at ${a}`);
  }
});

test('with nothing to hit it goes across the picture, and never over the one who looks', () => {
  const { a } = lane([0, 0], [-80, 0], () => []);
  assert.ok(Math.abs(Math.cos(a)) < 1e-9);
  const close = lane([0, 0], [-30, 0], (x, z) => (Math.abs(z) < 3 ? [{ id: Math.round(x), worth: 0.4 }] : [])); // everything lies on the way to the one who looks
  assert.ok(close.spots.every(([x, z]) => Math.hypot(x + 30, z) > RUN.close));
});

test('a bomb lands on its spot, one after the other', () => {
  const a = 0.9, spots = row([3, 8], a), hits = spots.map(([x, z], k) => {
    const y = 2 * Math.sin(k), { from, v, at, hit } = drop([x, y, z], k, y + 140, a), there = fly(from, v, hit - at);
    assert.ok(Math.hypot(there[0] - x, there[1] - y, there[2] - z) < 0.3, `${there} instead of ${[x, y, z]}`);
    return hit;
  });
  assert.ok(hits.every((t) => t > 2 && t < 6));
});

test('the plane is over a spot when its bomb gets there, and flies away afterward', () => {
  const a = -0.4, y = 30, spots = row([0, 0], a);
  spots.forEach(([x, z], k) => { const { at, hit } = drop([x, y, z], k, y + RUN.high, a), p = plane(hit, [0, 0], y, a).at, q = plane(at, [0, 0], y, a).at; assert.ok(Math.hypot(p[0] - x, p[2] - z) < 9, 'the air holds back the bomb, not the plane'); assert.ok(Math.hypot(q[0] - drop([x, y, z], k, y + RUN.high, a).from[0], q[2] - drop([x, y, z], k, y + RUN.high, a).from[2]) < 1e-6, 'it falls out of the plane, not out of nowhere'); });
  const { over } = plane(0, [0, 0], y, a);
  assert.ok(plane(over + 6, [0, 0], y, a).at[1] > plane(over, [0, 0], y, a).at[1] + 10);
  assert.ok(falls(100, 100) === 0 && falls(100, 120) === 0);
});
