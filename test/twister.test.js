import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gale } from '../src/twister.js';
import { crumble } from '../src/crumble.js';

const storm = { x: 100, z: -50, r: 15, v: 90, low: 12, way: [0, 0] };

test('a tornado turns against the clock as seen from above, and is fastest at the rim of its core', () => {
  const east = gale(storm, [115, 300, -50]), north = gale(storm, [100, 300, -65]); // x is east, z is south
  assert.ok(east[2] < -85 && Math.abs(east[0]) < 20, `in the east it blows north: ${east.map(Math.round)}`);
  assert.ok(north[0] < -85, `in the north it blows west: ${north.map(Math.round)}`);
  const fast = (r) => Math.hypot(...[0, 2].map((k) => gale(storm, [100 + r, 300, -50])[k]));
  assert.ok(fast(15) > fast(5) && fast(15) > fast(40) && fast(40) > fast(120));
});

test('near the ground it pulls things in, and in the middle it lifts them', () => {
  const low = gale(storm, [130, 14, -50]), high = gale(storm, [130, 250, -50]);
  assert.ok(low[0] < 2 * high[0] && high[0] < 0, 'both go in, down there much more');
  assert.ok(gale(storm, [101, 14, -50])[1] > 40 && gale(storm, [160, 14, -50])[1] < 1);
  assert.equal(Math.round(gale({ ...storm, way: [13, 0] }, [100, 14, -50])[0]), 13, 'all of it moves along');
});

test('a blow along a line goes through all floors, and leaves what stands beside it alone', () => {
  const look = [], base = [];
  for (let y = 0; y < 10; y++) for (let x = -4; x <= 4; x++) { look.push(2, 0.3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0); base.push(3 * x, 3 * y + 1, 0, 0, 0, 0, 0, 1); }
  const how = (blow) => crumble({ look: Float32Array.from(look), base: Float32Array.from(base), blows: [blow], floor: () => 0, seed: 3 }).how, at = (h, x, y) => h[9 * y + x + 4];
  const line = how({ p: [0, 32, 0], to: [0, -3, 0], reach: 4 }), spot = how({ p: [0, 32, 0], reach: 4 });
  for (let y = 0; y < 9; y++) assert.ok(at(line, 0, y), `floor ${y} is open in the middle`);
  assert.equal(at(spot, 0, 2), 0, 'one that goes off on the roof does not get down there');
});
