import assert from 'node:assert/strict';
import test from 'node:test';
import { between, clearing } from '../src/smash.js';

const taken = [[10, 30, 0, 50], [40, 20, 50, 10], [70, 10, 60, 20], [85, 10, 90, 10]]; // of 100 things and 100 bonds: free are 60-70, 80-85, 95-100 and the bonds 80-90

test('for something large a stretch in one piece is cleared, and as few pieces go as possible', () => {
  const go = (n, m, may) => clearing(taken, may, n, m, 10, 100, 100);
  assert.deepEqual(go(10, 10, []), [], 'it fits already');
  assert.equal(go(15, 5, []), null, 'there are 20 things free, but not next to each other');
  assert.deepEqual(go(15, 5, [70]), [70], 'with that one gone there are 25 in one piece');
  assert.deepEqual(go(15, 5, [10, 40, 85]), [85], 'the smallest one that will do');
  assert.equal(go(35, 5, [70]), null);
  assert.deepEqual(go(40, 5, [40, 70, 85]).sort((a, b) => a - b), [70, 85]);
  assert.deepEqual(go(5, 45, [10]), [10], 'bonds need room, too');
  assert.deepEqual(go(5, 45, [40, 70, 85]).sort((a, b) => a - b), [40, 70, 85]);
  assert.deepEqual(clearing([], [], 90, 0, 10, 100, 100), []);
  assert.equal(clearing([], [], 95, 0, 10, 100, 100), null, 'larger than all there is');
});

test('what is small goes into the smallest gap, so that the large ones stay whole', () => {
  const taken = [[4000, 6000], [10, 90], [13000, 500], [13800, 200]]; // free are 0-10, 100-4000, 10000-13000, 13500-13800 and all behind 14000
  assert.equal(between(taken, 5), 0);
  assert.equal(between(taken, 6), 0);
  assert.equal(between(taken, 200), 13500);
  assert.equal(between(taken, 1000), 10000);
  assert.equal(between(taken, 2000), 100, 'something larger goes to the front: the graphics card only looks at what is before the last one');
  assert.equal(between(taken, 3500), 100);
  assert.equal(between(taken, 5000), 14000);
  assert.equal(between([], 7, 2), 2);
  assert.equal(between([[2, 5]], 7, 2), 7);
});
