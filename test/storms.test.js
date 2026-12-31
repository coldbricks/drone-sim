import assert from 'node:assert/strict';
import test from 'node:test';
import { DOTS, LEVELS, NOTHING, SIZE, Storms, falls, level, read, strength } from '../src/storms.js';

const nap = () => new Promise((o) => { setTimeout(o, 0); });
/** A picture in which only the given dots have a color: [x, y, r, g, b]. */
function picture(...dots) { const data = new Uint8ClampedArray(4 * DOTS * DOTS); for (const [x, y, ...c] of dots) data.set([...c, 255], 4 * (y * DOTS + x)); return { data }; }
const RED = [255, 0, 0], GREEN = [14, 214, 20], BLUE = [67, 94, 159];

test('every color stands for how strong the echo is', () => {
  assert.equal(strength(...BLUE), 10);
  assert.equal(strength(...GREEN), 25);
  assert.equal(strength(255, 226, 0), 40);
  assert.equal(strength(...RED), 50);
  assert.ok(Math.abs(strength(134, 188, 10) - 37.5) < 1.6);
  assert.ok(strength(150, 145, 84) < 0, 'the pale brown is hardly anything at all, not a storm');
});

test('the six levels, and how much falls', () => {
  assert.deepEqual([NOTHING, 10, 18, 29, 30, 41, 46, 50, 57, 75].map(level), [0, 0, 1, 1, 2, 3, 4, 5, 6, 6]);
  assert.equal(LEVELS.length, 6);
  assert.equal(falls(NOTHING), 0);
  assert.ok(falls(20) > 0.2 && falls(20) < 0.5);
  assert.equal(falls(60), 1);
  assert.equal(falls(8), 0);
  assert.ok(falls(8, true) > 0.2, 'that weak it can still snow');
});

test('no color, no echo', () => {
  const { dbz, most } = read(picture([3, 0, ...GREEN]).data);
  assert.equal(dbz[3], 25);
  assert.equal(dbz[4], NOTHING);
  assert.equal(most, 25);
});

test('it knows what falls on a spot, and what storms there are around it', async () => {
  const asked = [];
  let now = 0;
  const s = new Storms({ now: () => now, ask: async (row, col) => { asked.push(`${row},${col}`); return row === 21 && col === -37 ? picture([120, 120, ...RED], [10, 230, ...GREEN]) : picture(); } });
  const spot = [(22 - 120.5 / DOTS) * SIZE, (-37 + 120.5 / DOTS) * SIZE];
  assert.equal(s.at(...spot), null, 'nobody asked yet');
  s.near(...spot, 40);
  await nap();
  assert.deepEqual(asked, ['21,-37']);
  assert.equal(s.at(...spot), 50);
  assert.equal(s.at(spot[0] + 0.1, spot[1]), NOTHING);
  assert.equal(s.most(...spot, 5), 5);
  assert.equal(s.most(spot[0] + 0.5, spot[1], 12), 0, 'thirty miles away it is dry');
  s.near(...spot, 40);
  await nap();
  assert.equal(asked.length, 1, 'three minutes a picture is good');
  now += 180_000;
  s.near(...spot, 40);
  await nap();
  assert.equal(asked.length, 2);
});

test('at the edge of a square both are asked for', async () => {
  const asked = [], s = new Storms({ now: () => 0, ask: async (row, col) => { asked.push(`${row},${col}`); return picture(); } });
  s.near(42.1, -73.9, 40);
  await nap();
  assert.deepEqual(asked.sort(), ['20,-37', '20,-38', '21,-37', '21,-38']);
});

test('when NOAA is silent it says so, and the old picture is good for a quarter of an hour', async () => {
  let now = 0, down = false;
  const s = new Storms({ now: () => now, ask: async () => { if (down) throw new Error('down'); return picture([120, 120, ...RED]); } }), spot = [(22 - 120.5 / DOTS) * SIZE, (-37 + 120.5 / DOTS) * SIZE];
  s.near(...spot, 10);
  await nap();
  down = true;
  now = 200_000;
  s.near(...spot, 10);
  await nap();
  assert.equal(s.trouble, 'down');
  assert.equal(s.at(...spot), 50);
  now = 1_000_000;
  s.near(...spot, 10);
  await nap();
  assert.equal(s.at(...spot), null);
});
