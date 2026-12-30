import test from 'node:test';
import assert from 'node:assert/strict';
import { around, soon } from '../src/skylist.js';

test('everybody around, the closest first, and where to look', () => {
  const here = { lat: 42.7473, lon: -73.7991 }, at = (n, e) => ({ at: { lat: here.lat + n / 60, lon: here.lon + e / 60 / Math.cos(here.lat * Math.PI / 180) } }), far = { hex: 'far', ...at(20, 0) }, near = { hex: 'near', ...at(-2, 2) }, lost = { hex: 'lost', at: null };
  const l = around([far, lost, near], here);
  assert.deepEqual(l.map((x) => [x.p.hex, x.way, Math.round(x.far / 1852)]), [['near', 'SE', 3], ['far', 'N', 20]]);
  assert.equal(around(Array.from({ length: 40 }, () => far), here).length, 14);
});

test('when the planes come back', () => {
  const now = new Date(2026, 11, 30, 13, 5).getTime();
  assert.equal(soon(new Date(2026, 11, 30, 19, 0).getTime(), now), 'at 7:00 PM');
  assert.equal(soon(new Date(2026, 11, 31, 1, 15).getTime(), now), 'tomorrow at 1:15 AM');
});
