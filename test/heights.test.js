// The heights of the map without Google: what is broken in the public ones is repaired, and what is only steep stays.
import assert from 'node:assert/strict';
import test from 'node:test';
import { dry, mend } from '../src/heights.js';

const S = 64, land = (f) => Float32Array.from({ length: S * S }, (_, i) => f(i % S, Math.floor(i / S))), most = (h) => h.reduce((a, b) => Math.max(a, b), -Infinity), least = (h) => h.reduce((a, b) => Math.min(a, b), Infinity);
/** What is left of a dot without a height when a picture is made smaller: a hole, and rings around it. */
const hole = (h, x, y, deep) => { for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const d = Math.max(Math.abs(a), Math.abs(b)); h[(y + b) * S + x + a] += d === 0 ? -deep : d === 1 ? 0.08 * deep : -0.01 * deep; } };

test('a river at sea level with holes in it, and needles on its shore', () => {
  const h = land((x) => (x < 24 || x > 40 ? 6 : 0.5)), good = h.slice();
  hole(h, 30, 20, 32768); hole(h, 33, 24, 2400); hole(h, 41, 50, 9000);
  assert.ok(most(h) > 2000 && least(h) < -30000);
  assert.ok(mend(h, S, 9) > 60);
  for (let i = 0; i < h.length; i++) assert.ok(Math.abs(h[i] - good[i]) < 6, `${i % S}, ${Math.floor(i / S)}: ${h[i]} and not ${good[i]}`);
});

test('pits and peaks side by side in a flat country', () => {
  const h = land(() => 252); [[0, 0, 88], [1, 0, 99], [3, 0, 754], [4, 0, 978], [5, 0, 954], [4, 1, 754], [5, 1, 518], [0, 1, 141], [4, -1, 707]].forEach(([x, y, v]) => { h[(30 + y) * S + 20 + x] = v; });
  mend(h, S, 113);
  assert.ok(most(h) < 320 && least(h) > 190, `${least(h)} to ${most(h)}`);
});

test('a butte, a canyon and a mountain ridge stay as they are', () => {
  const butte = land((x, y) => (Math.hypot(x - 30, y - 30) < 4 ? 1900 : 1600)), canyon = land((x) => (x > 20 && x < 40 ? 760 : 2100)), ridge = land((x, y) => 3000 - 60 * Math.abs(x - 32) + 40 * Math.sin(y / 3));
  for (const h of [butte, canyon, ridge]) { const was = h.slice(); assert.equal(mend(h, S, 30), 0); assert.deepEqual(h, was); }
});

test('the sea is flat, and Death Valley is not the sea', () => {
  const floor = (x) => 20 - 3 * x;
  const coast = land(floor); mend(coast, S, 30);
  assert.equal(least(coast), 0); assert.equal(coast[5], 5);
  const valley = land((x) => floor(x) / 2); mend(valley, S, 30, { below: dry(36.23, -116.77) });
  assert.ok(least(valley) < -80);
  for (const [lat, lon, yes] of [[36.23, -116.77, true], [33.3, -115.9, true], [32.7, -117.25, false], [42.65, -73.75, false], [21.3, -157.8, false], [29.95, -90.07, false]]) assert.equal(dry(lat, lon), yes, `${lat}, ${lon}`);
});
