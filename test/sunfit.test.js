import test from 'node:test';
import assert from 'node:assert/strict';
import { camera, sunFit } from '../src/sunfit.js';

const RAD = Math.PI / 180;
/** A made-up village: houses and round trees on a lawn, lit by a sun we choose. */
function village(az, h, n = 220) {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, y = new Float32Array(n * n), c = new Float32Array(n * n * 4), s = [Math.sin(az * RAD) * Math.cos(h * RAD), Math.sin(h * RAD), -Math.cos(az * RAD) * Math.cos(h * RAD)], base = new Float32Array(n * n * 3);
  for (let k = 0; k < n * n; k++) base.set([0.16, 0.22, 0.07].map((v) => v * (0.7 + 0.6 * rnd())), 3 * k);
  for (let q = 0; q < 70; q++) {
    const x = rnd() * n, z = rnd() * n, r = 4 + rnd() * 5, tree = q % 2, up = 5 + rnd() * 8;
    for (let j = Math.max(0, Math.floor(z - r)); j < Math.min(n, z + r); j++) for (let i = Math.max(0, Math.floor(x - r)); i < Math.min(n, x + r); i++) {
      const d = Math.hypot(i - x, j - z) / r, k = j * n + i;
      if (tree && d < 1) { y[k] = Math.max(y[k], up * Math.sqrt(1 - d * d) + 2); base.set([0.05, 0.09, 0.03], 3 * k); } else if (!tree) { y[k] = Math.max(y[k], up * 0.7 + (1 - Math.abs(i - x) / r) * 3); base.set([0.2, 0.17, 0.16], 3 * k); }
    }
  }
  const at = (i, j) => (i < 0 || j < 0 || i > n - 1.001 || j > n - 1.001 ? 0 : y[Math.round(j) * n + Math.round(i)]);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, gx = (at(i + 1, j) - at(i - 1, j)) / 2, gz = (at(i, j + 1) - at(i, j - 1)) / 2, l = Math.hypot(gx, 1, gz);
    let lit = Math.max(0, (-gx * s[0] + s[1] - gz * s[2]) / l);
    for (let t = 1.5; t < 40 && lit; t += 0.7) if (at(i + s[0] / Math.cos(h * RAD) * t, j + s[2] / Math.cos(h * RAD) * t) > y[k] + t * Math.tan(h * RAD) + 0.3) lit = 0;
    for (let q = 0; q < 3; q++) c[4 * k + q] = base[3 * k + q] * (0.17 + lit) + [0.0055, 0.0135, 0.031][q];
    c[4 * k + 3] = 1;
  }
  return [y, c, n];
}

for (const [az, h] of [[208, 53], [175, 55], [110, 35], [245, 28]]) test(`finds a sun at ${az} degrees, ${h} high, from the shadows alone`, () => {
  const t = performance.now(), r = sunFit(...village(az, h)), ms = performance.now() - t;
  assert.ok(Math.abs(r.azimuth - az) <= 4 && Math.abs(r.height - h) <= 4 && r.fit > 0.4, JSON.stringify(r));
  assert.ok(ms < 4000, `${ms} ms`);
});

test('gray streets show how far off the camera is', () => {
  const n = 100, c = new Float32Array(n * n * 4);
  for (let k = 0; k < n * n; k++) { const street = k % 5 === 0, v = street ? [0.33, 0.29, 0.32] : [0.04, 0.09, 0.03]; c.set([...v, 1], 4 * k); }
  const { white, expose } = camera(c, [0, 0, 0], () => true), gray = [0.33 * white[0], 0.29 * white[1], 0.32 * white[2]];
  assert.ok(Math.abs(gray[0] / gray[1] - 1.03) < 0.01 && Math.abs(gray[2] / gray[1] - 0.95) < 0.01, String(gray));
  assert.ok(expose > 1.15 && expose <= 1.25, String(expose));
  const lake = c.slice();
  for (let k = 0; k < n * n; k += 2) lake.set([0.004, 0.006, 0.01, 1], 4 * k);
  assert.ok(Math.abs(camera(lake, [0, 0, 0], () => true).expose - expose) < 0.12, 'a lake does not change the exposure');
  assert.deepEqual(camera(new Float32Array(400).fill(0.02), [0, 0, 0], () => true).white, [1, 1, 1]);
});

test('says so when there is nothing to see', () => {
  const n = 120, c = new Float32Array(n * n * 4).fill(0.2);
  assert.ok(sunFit(new Float32Array(n * n), c, n).fit < 0.1);
});
