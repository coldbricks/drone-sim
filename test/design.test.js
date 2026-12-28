// Finding the parts of a drone in a 3D file that is one single skin.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, BufferGeometry, CylinderGeometry, Matrix4 } from 'three';
import { takeApart } from '../src/design.js';

/** Many small shapes as one, like the files from Tripo. */
function skin(shapes) {
  const pos = [], index = [];
  for (const [g, m] of shapes) { const p = g.clone().applyMatrix4(m), n = pos.length / 3; pos.push(...p.attributes.position.array); index.push(...Array.from(p.index.array, (i) => i + n)); }
  return [new Float32Array(pos), new Uint32Array(index)];
}
const at = (x, y, z, turn = 0) => new Matrix4().makeRotationY(turn).setPosition(x, y, z);

test('a drone falls apart into body, arms, motors and propellers', () => {
  const shapes = [[new BoxGeometry(0.26, 0.1, 0.42, 16, 8, 24), at(0, 0.05, 0)]];
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const long = Math.hypot(0.27, 0.17), arm = new BoxGeometry(0.03, 0.03, long, 3, 3, 24);
    shapes.push([arm, new Matrix4().makeRotationY(Math.atan2(x * 0.27, z * 0.17)).setPosition(x * 0.235, 0.07, z * 0.215)]);
    shapes.push([new CylinderGeometry(0.035, 0.035, 0.07, 24, 6), at(x * 0.37, 0.085, z * 0.3)]);
    shapes.push([new BoxGeometry(0.26, 0.006, 0.022, 40, 1, 4), at(x * 0.37, 0.128, z * 0.3, x * z * 0.7)]);
  }
  const made = takeApart(...skin(shapes));
  assert.ok(made, 'it has propellers');
  assert.equal(made.rotors.length, 4);
  for (const r of made.rotors) assert.ok(Math.abs(Math.abs(r.x) - 0.37) < 0.03 && Math.abs(Math.abs(r.z) - 0.3) < 0.03, `a propeller at ${r.x}, ${r.z}`);
  const count = (name) => made.parts.filter((p) => p.name === name).length;
  assert.equal(count('blades'), 4);
  assert.equal(count('motor'), 4);
  assert.ok(count('body') === 1 && count('arm') >= 2);
  const [pos, index] = skin(shapes);
  assert.equal(made.parts.reduce((n, p) => n + p.index.length, 0), index.length, 'no triangle is lost and none is there twice');
  assert.ok(pos.length);
});

test('a house is not a drone', () => {
  assert.equal(takeApart(...skin([[new BoxGeometry(1, 0.8, 0.7, 12, 10, 9), at(0, 0.4, 0)]])), null);
  assert.ok(new BufferGeometry());
});
