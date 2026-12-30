import test from 'node:test';
import assert from 'node:assert/strict';
import { BOXES, beside, called, meets, push } from '../src/crash.js';
import { PLANS } from '../src/plans.js';
import { CARS } from '../src/drivers.js';

const car = (more = {}) => ({ id: 1, kind: 0, p: [0, 0, 0], h: 0, v: [0, 0, -14], ...more }); // drives north at 50 km/h

test('every kind has a box that is as long as the car', () => {
  assert.equal(BOXES.length, CARS.length);
  for (const [i, b] of BOXES.entries()) { assert.ok(b.front - b.back >= CARS[i].len - 1e-6 && b.front - b.back < CARS[i].len + 1.2, CARS[i].name); assert.ok(b.wide > 0.7 && b.wide < 1.5 && b.tall > 1.2 && b.tall < 4.3, CARS[i].name); }
});

test('how far a spot is from a car, also when it is turned', () => {
  assert.equal(beside(car(), 0, 0.5, 0), 0);
  assert.ok(Math.abs(beside(car(), 3, 0.5, 0) - (3 - BOXES[0].wide)) < 1e-9);
  const east = car({ h: Math.PI / 2 });
  assert.equal(beside(east, 2, 0.5, 0), 0);
  assert.ok(beside(east, 0, 0.5, 2) > 0.8);
  assert.ok(Math.abs(beside(car(), 0, BOXES[0].tall + 2, 0) - 2) < 1e-9);
});

test('a ball that comes down on a car is seen a moment before it hits', () => {
  const down = { p: [0, 8, -4], v: [0, -20, 0], r: 1 }, t = meets(down, car());
  assert.ok(t !== null && t > 0.15 && t < 0.4, `${t}`);
  assert.equal(meets({ ...down, p: [9, 8, -4] }, car()), null); // beside it
  assert.equal(meets({ ...down, p: [0, 40, -14] }, car()), null); // not yet
  assert.equal(meets({ ...down, p: [0, 8, 9] }, car()), null); // it has gone by
});

test('a fast ball does not jump over a car between two looks', () => {
  for (let z = -30; z <= -8; z += 1) assert.ok(meets({ p: [z, 0.8, 0], v: [90, 0, 0], r: 0.3 }, car({ v: [0, 0, 0] })) !== null, `${z}`);
});

test('a car that drives into a ball that lies there meets it, too', () => {
  assert.ok(meets({ p: [0, 1, -6], v: [0, 0, 0], r: 1 }, car()) !== null);
  assert.equal(meets({ p: [0, 1, -6], v: [0, 0, 0], r: 1 }, car({ v: [0, 0, 0] })), null);
});

test('an explosion throws a car away from it and up, the closer the harder, and lets it spin', () => {
  const at = (x, z) => push(car({ v: [0, 0, 0] }), { p: [x, 0, z], reach: 12, out: 24 }), near = at(-3, 0), far = at(-8, 0);
  assert.ok(near.v[0] > 8 && near.v[1] > 3 && Math.abs(near.v[2]) < 1, near.v.join(' '));
  assert.ok(near.v[0] > far.v[0] && far.v[0] > 1);
  assert.equal(at(-13, 0), null);
  const front = at(-2, -3);
  assert.ok(Math.abs(front.w[1]) > 0.5, front.w.join(' ')); // hit at its front corner, it turns
  assert.ok(Math.sign(front.w[1]) === -Math.sign(at(2, -3).w[1]));
  for (const w of front.w) assert.ok(Math.abs(w) <= 5);
});

test('what the sign says about what lies there', () => {
  assert.equal(called(new Set(['car', 'house'])), 'HOUSE');
  assert.equal(called(new Set(['building', 'tree'])), 'BUILDING');
  assert.equal(called(new Set(['tree', 'car'])), 'TREE');
  assert.equal(called(new Set(['tree', 'crater', 'car'])), 'CRATER');
  assert.equal(called(new Set(['wall', 'tree', 'car'])), PLANS.wall.name);
  assert.equal(called(new Set(['cable', 'car'])), 'DEBRIS');
  assert.equal(called(new Set(['car'])), null);
});
