// On a strong card there can be twice as many things. All of them have to be on the tape, also those in the second half.
import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.MANY = true;
const { Tape } = await import('../src/tape.js'), { SIZES } = await import('../src/smash.wgsl.js');

test('what lies in the second half of a strong card is on the tape, too', () => {
  const pose = new Float32Array(8 * SIZES.things), i = SIZES.things - 300, tape = new Tape();
  assert.equal(SIZES.things, 65536);
  for (let k = 0; k < SIZES.things; k++) pose.set([0, -5000, 0, 1, 0, 0, 0, 1], 8 * k);
  pose.set([5, 50, 7, 0, 0, 0, 0, 1], 8 * i);
  tape.clear(pose);
  assert.equal(tape.start.length, pose.length);
  for (let s = 1; s <= 30; s++) { pose[8 * i + 1] = 50 - s; tape.add({ time: s / 60, pose, n: SIZES.things, down: 0, awake: true, hits: new Float32Array(0), single: [], bang: null }); }
  assert.ok(tape.frames.some((f) => f.which.includes(i)));
});
