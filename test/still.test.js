// What only lies there: where it is in the scene is worked out once, and again when the frame moves.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, Mesh, Scene, Vector3 } from 'three';
import { Still } from '../src/still.js';

const where = (o) => new Vector3().setFromMatrixPosition(o.matrixWorld).toArray();

test('it is where it should be from the start, and goes along with the frame', () => {
  const scene = new Scene(), frame = new Group(), still = new Still(), early = new Mesh(), inside = new Mesh();
  frame.matrixAutoUpdate = false;
  frame.matrix.makeTranslation(100, 0, 0);
  scene.add(frame);
  frame.add(still);
  early.position.set(1, 2, 3);
  inside.position.set(0, 10, 0);
  early.add(inside);
  frame.updateMatrixWorld(true);
  still.add(early);
  assert.deepEqual([where(early), where(inside)], [[101, 2, 3], [101, 12, 3]]);
  frame.matrix.makeTranslation(0, 0, 50);
  frame.updateMatrixWorld(true);
  scene.updateMatrixWorld();
  assert.deepEqual([where(early), where(inside)], [[1, 2, 53], [1, 12, 53]]);
});

test('nobody looks at them at every picture, only at what moves', () => {
  const scene = new Scene(), still = new Still(), rope = still.moves(new Mesh()), lies = new Mesh();
  let looks = 0;
  scene.add(still);
  still.add(rope, lies);
  const was = lies.updateMatrixWorld;
  lies.updateMatrixWorld = function (force) { looks++; was.call(this, force); };
  rope.position.set(0, 7, 0);
  for (let k = 0; k < 5; k++) scene.updateMatrixWorld();
  assert.equal(looks, 0);
  assert.deepEqual(where(rope), [0, 7, 0]);
});
