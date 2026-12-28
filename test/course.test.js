import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Matrix4, Vector3 } from 'three';
import { Course } from '../src/course.js';

const world = { geo: new Group(), frame: (lat, lon, h, heading, out = new Matrix4()) => out.makeTranslation(lon, h, -lat) };
const fly = (c, z0, z1, t) => c.check(new Vector3(0, 10, z0), new Vector3(0, 10, z1), t);

test('rings count one after the other, and only when they are switched on', () => {
  const told = [], c = new Course(world, (x) => told.push(x));
  c.set([{ lat: 10, lon: 0, h: 10 }, { lat: 20, lon: 0, h: 10 }]);
  fly(c, -5, -15, 1000);
  assert.equal(told.length, 0);
  assert.equal(c.target(), null);
  assert.equal(c.group.visible, false);
  c.show(true);
  assert.equal(c.target().z, -10);
  fly(c, -5, -15, 2000);
  assert.deepEqual([told.length, told[0].ring, c.next], [1, 1, 1]);
  c.show(false);
  fly(c, -15, -25, 3000);
  assert.equal(told.length, 1);
  c.show(true);
  assert.equal(c.next, 0, 'switched on again it starts over');
  fly(c, -5, -15, 4000);
  fly(c, -15, -25, 6500);
  assert.deepEqual([told[2].done, told[2].t], [true, 2.5]);
  assert.equal(c.list.length, 2, 'switched off or on, they stay in the area');
});
