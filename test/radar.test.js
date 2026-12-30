import test from 'node:test';
import assert from 'node:assert/strict';
import { HISTORY, Radar, TURN, block, flat, squares, swept } from '../src/radar.js';

const here = { lat: 42.7473, lon: -73.7991, h: 50 };

test('a spot on the charts lies where the FAA puts it', () => {
  const [u, v] = flat(here);
  assert.deepEqual([Math.floor(u * 1024), Math.floor(v * 1024)], [302, 377]);
  const { z, list } = squares(here, 12 * 1852, 220, [8, 12]);
  assert.ok(z === 11 && list.length >= 9 && list.length <= 36, `${z} ${list.length}`);
  assert.equal(squares(here, 40 * 1852, 40, [8, 12]).z, 8, 'there is nothing coarser');
  assert.ok(list.some(([x, y]) => x === Math.floor(u * 2 ** z) && y === Math.floor(v * 2 ** z)), 'the one it stands on is among them');
});

test('the antenna sees what it just passed, also over north', () => {
  assert.ok(swept(10, 40, 20) && !swept(10, 40, 50) && swept(350, 20, 5) && !swept(350, 20, 340));
});

test('three digits for the height, two for the speed', () => {
  assert.equal(block(5830, 272), '058 27');
  assert.equal(block(180, 4), '002 00');
  assert.equal(block(null, 90), 'XXX 09');
  assert.equal(block(300, 8, true), 'GND 01');
});

test('a plane moves on once per turn, and leaves its last spots behind', () => {
  const p = { hex: 'a1', at: { lat: 42.9, lon: -73.7991, h: 1000, way: 180 }, speed: 100, rate: 0, baro: null, call: 'SWA1', trail: [] }, planes = new Map([['a1', p]]), radar = new Radar({ skies: { sky: { sea: 0 }, traffic: { planes } }, here: () => here, own: () => ({}), store: null });
  let seen = 0, last = null;
  for (let t = 0; t < 10 * TURN; t += 0.1) { p.at = { ...p.at, lat: p.at.lat - 0.0001 }; radar.turn(100 + t); const b = radar.known('a1'); if (b.lat !== last) { seen++; last = b.lat; } }
  assert.ok(seen >= 10 && seen <= 12, `${seen} times`);
  assert.equal(radar.known('a1').trail.length, HISTORY);
  planes.clear(); radar.turn(200);
  assert.equal(radar.known('a1'), undefined);
});
