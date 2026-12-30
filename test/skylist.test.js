import test from 'node:test';
import assert from 'node:assert/strict';
import { around, soon, whereabouts } from '../src/skylist.js';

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

test('a spot without a name is called by the closest airport, the way a controller would say it', () => {
  const field = { id: 'ALB', at: [-73.8017, 42.7483] }, near = (north, east) => { const at = { lat: field.at[1] + north / 60, lon: field.at[0] + east / 60 / Math.cos(field.at[1] * Math.PI / 180) }; return whereabouts(at, { field, far: Math.hypot(north, east) * 1852 }); };
  assert.equal(near(0.2, 0.3), 'OVER ALB');
  assert.equal(near(3, -3), '4.2 NM NW OF ALB');
  assert.equal(near(-12, 0.5), '12 NM S OF ALB');
  assert.equal(near(0, 9.97), '10 NM E OF ALB');
  assert.equal(whereabouts({ lat: 0.12345, lon: -30 }, null), '0.1235, -30.0000', 'out on the ocean');
  assert.equal(near(70, 0), '43.9150, -73.8017', 'nobody would say it from that far away');
});
