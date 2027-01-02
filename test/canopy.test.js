// What the laser takes for a tree and is none.
import test from 'node:test';
import assert from 'node:assert/strict';
import { growing } from '../src/canopy.js';

const LAT = 41.7, LON = -89.8, north = 111132, k = 111320 * Math.cos(LAT * Math.PI / 180), at = (x, z) => [LON + x / k, LAT - z / north], tree = (x, z, high, wide) => [...at(x, z), high, wide, 0.3 * high, 0];
const tower = { ring: [at(0, 0), at(30, 0), at(30, 40), at(0, 40)], h: 60 }, house = { ring: [at(100, 0), at(112, 0), at(112, 9), at(100, 9)], h: 8 };

test('the edge of a tower is no tree, and neither is an antenna', () => {
  const edge = tree(31.5, 20, 52, 3), strip = tree(-2, 10, 41, 2), pole = tree(400, 400, 58, 1.5), low = tree(32, 5, 24, 1.8), porch = tree(31.5, 30, 17, 2.5);
  assert.deepEqual(growing([edge, strip, pole, low, porch], [tower, house]), []);
});

test('what grows stays: oaks, poplars, pines in a wood, a tree on the street in front of a tower', () => {
  const all = [tree(200, 50, 22, 6), tree(220, 60, 24, 2.2), tree(260, 90, 33, 3.4), tree(36, 12, 14, 4), tree(33, 20, 17, 3), tree(98, 4, 21, 2.4), tree(33, 30, 9, 0.9)];
  assert.equal(growing(all, [tower, house]), all);
  assert.equal(growing(all, []), all);
});
