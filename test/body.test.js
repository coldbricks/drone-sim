import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Body } from '../src/body.js';

const drone = { pos: new Vector3(10, 50, -4), yaw: 0.7, gimbal: -20, lean: { pitch: 0.1, roll: -0.05 }, crashed: null, landed: false };

test('a drone comes apart into everything it is made of, right where it flies', () => {
  const b = new Body({ dress() {} });
  b.follow(drone, 1);
  const parts = b.parts();
  assert.equal(parts.length, 21, 'hull, battery, cover, camera, board, and four each of arms, motors, legs, propellers');
  assert.ok(parts[0].s.reduce((x, y) => x * y) >= Math.max(...parts.map((p) => p.s.reduce((x, y) => x * y))) - 1e-9, 'the biggest one first: that is the one the camera follows');
  for (const p of parts) { assert.ok(p.p.distanceTo(drone.pos) < 0.2 && Math.abs(p.q.length() - 1) < 1e-6 && p.s.every((x) => x > 0) && p.drag > 0); assert.ok(p.mesh.visible); }
});

test('too high it loses the small things first, and a new one has everything again', () => {
  const b = new Body({ dress() {} });
  b.follow(drone, 1, 0.5);
  const lost = [];
  for (let p; (p = b.shed()); ) lost.push(p);
  assert.equal(lost.length, 5, 'four legs and the cover');
  assert.equal(b.parts().length, 16);
  b.whole();
  assert.equal(b.parts().length, 21);
});
