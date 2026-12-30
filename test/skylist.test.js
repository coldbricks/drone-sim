import test from 'node:test';
import assert from 'node:assert/strict';
import { around } from '../src/skylist.js';

test('everybody around, the closest first, and where to look', () => {
  const here = { lat: 42.7473, lon: -73.7991 }, at = (n, e) => ({ at: { lat: here.lat + n / 60, lon: here.lon + e / 60 / Math.cos(here.lat * Math.PI / 180) } }), far = { hex: 'far', ...at(20, 0) }, near = { hex: 'near', ...at(-2, 2) }, lost = { hex: 'lost', at: null };
  const l = around([far, lost, near], here);
  assert.deepEqual(l.map((x) => [x.p.hex, x.way, Math.round(x.far / 1852)]), [['near', 'SE', 3], ['far', 'N', 20]]);
  assert.equal(around(Array.from({ length: 40 }, () => far), here).length, 14);
});
