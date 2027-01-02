// What the laser took for a house or a tree, and is a bridge and its lamps.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { covered, decks, mistaken } from '../src/decks.js';
import { sections } from '../src/spans.js';

const LAT = 41.234167, LON = -89.660833, E = 111320 * Math.cos(LAT * Math.PI / 180), N = 110950, at = ([x, z]) => [LON + x / E, LAT - z / N];
const over = decks(sections([{ id: 1, kind: 'motorway', one: 1, lanes: 3, bridge: 1, layer: 1, pts: [[0, 0], [120, 0], [220, 60]].map(at) }])), on = (x, z) => { const [lon, lat] = at([x, z]); return over(lat, lon); };
const box = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(at);

test('a spot is on a bridge as far as its lanes and its rails go', () => {
  for (const [x, z] of [[2, 0], [60, 5], [60, -5], [118, 3], [170, 30]]) assert.ok(on(x, z), `${x}, ${z}`);
  for (const [x, z] of [[60, 14], [60, -14], [-15, 0], [170, 0], [260, 90]]) assert.ok(!on(x, z), `${x}, ${z}`);
  assert.ok(!decks([])(LAT, LON), 'no bridge anywhere');
});

test('a roof that only the laser has seen, and that lies on a bridge, is none', () => {
  const long = box(10, -7, 110, 7), beside = box(20, 12, 90, 40);
  assert.ok(covered(long, over) > 0.8);
  assert.ok(mistaken({ id: 'l1', ring: long }, over));
  assert.ok(!mistaken({ id: 'w1', ring: long }, over), 'what somebody has drawn stands there: a toll house, or a town on a bridge');
  assert.ok(!mistaken({ id: 'l2', ring: beside }, over), 'next to it there are houses');
  assert.equal(covered(beside, over), 0);
});
