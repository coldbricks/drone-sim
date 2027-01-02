// The bare ground around a house that opens: level inside, as the picture or the laser scan has it outside, and how high it is along the walls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crop, lines, net, plot } from '../src/bare.js';
import { beside, within } from '../src/real.js';

const HALF = 128, N = 1024, CELL = 2 * HALF / N;
/** The ground at a place, high(x, z) in meters. */
const place = (x, z, high) => { const raw = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const h = high(x - HALF + (i + 0.5) * CELL, z - HALF + (j + 0.5) * CELL); raw[(N - 1 - j) * N + i] = h === null ? 0 : h + 5000; } return { raw, x, z, half: HALF }; };
const box = (x, z, w, d) => [[x, z], [x + w, z], [x + w, z + d], [x, z + d]];

test('a piece of the ground out of two places that lie next to each other', () => {
  const a = place(0, 0, (x) => 100 + 0.1 * x), b = place(206, 0, () => 50), at = (x, z, c = crop([b, a], CELL, [95, -3, 135, 3])) => c.px[(Math.floor(z / CELL) - c.j0) * c.w + Math.floor(x / CELL) - c.i0];
  assert.ok(Math.abs(at(100.1, 0.1) - 5110.01) < 0.01, 'the last one counts where both know it');
  assert.equal(at(130.1, 0.1), 5050, 'and the other one goes on from there');
  assert.equal(at(130.1, 0.1, crop([a], CELL, [95, -3, 135, 3])), 0, 'nobody knows it there');
});

test('level inside, and outside just under the ground of the picture', () => {
  const out = box(3, 4, 12, 9), slope = (x, z) => 20 + 0.06 * x - 0.02 * z, seen = crop([place(0, 0, slope)], CELL, [-20, -20, 40, 40]), top = 20.6;
  const { at, index, normal, cover, deep, stand, rim } = plot({ out, others: [], corner: out[0], sink: 0, g: null, top, seen, luck: () => 0.7 });
  assert.equal(deep, null); assert.equal(stand, null);
  let in0 = 0, far = 0;
  for (let k = 0; k < at.length / 3; k++) {
    const [x, y, z] = at.subarray(3 * k, 3 * k + 3);
    if (beside(out, x, z) < 0.05) continue; // the step down, right at the wall
    if (within(out, x, z)) { in0++; assert.ok(Math.abs(y - (top - 0.03)) < 1e-4, `${y}`); continue; }
    if (x < -2 || x > 20 || z < -1 || z > 18) { far++; assert.ok(y < slope(x, z) && y > slope(x, z) - 1.2, `${x} ${z}: ${y} and ${slope(x, z)}`); assert.equal(cover[2 * k], 1); }
  }
  assert.ok(in0 > 300 && far > 300, `${in0} ${far}`);
  assert.ok(Array.from({ length: normal.length / 3 }, (_, k) => normal[3 * k + 1]).every((y) => y > 0), 'all of it looks up');
  assert.equal(Math.max(...index), at.length / 3 - 1);
  assert.ok(rim.length % 5 === 0 && rim.length > 5 * 400, `${rim.length}`);
  for (let q = 0; q < rim.length; q += 5) { const x = (rim[q] + 0.5) * CELL, z = (rim[q + 1] + 0.5) * CELL; assert.ok(!within(out, x, z) && x > -0.5 && x < 18.5 && z > 0.5 && z < 16.5); assert.ok(rim[q + 2] <= slope(x, z) + 0.05 && rim[q + 2] > slope(x, z) - 0.5); }
});

test('the laser scan knows it better, a neighbor counts as level, and a ramp goes up to the garage', () => {
  const out = box(0, 0, 10, 8), next = box(11, 0, 8, 8), nx = 60, nz = 60, g = { x: -25, z: -25, s: 1, nx, nz, v: btoa(String.fromCharCode(...new Array(nx * nz).fill(104))) }; // 0.4 m higher than the house stands, everywhere
  const seen = crop([place(0, 0, (x, z) => (within(next, x, z) ? 30 : 10.9))], CELL, [-25, -25, 40, 35]), it = { out, others: [next], corner: out[0], sink: 0, top: 10, seen, deep: true, luck: () => 0.7 };
  const a = plot({ ...it, g }), b = plot({ ...it, g: null, built: [{ x: 5, z: 8, out: [0, 1], half: 1.5, high: 10.5, flat: 0.5, long: 4, soft: 0.5 }] }), near = (r, x, z) => { let best = Infinity, k = 0; for (let i = 0; i < r.at.length / 3; i++) { const d = Math.hypot(r.at[3 * i] - x, r.at[3 * i + 2] - z); if (d < best) { best = d; k = i; } } return k; };
  assert.ok(Math.abs(a.deep[near(a, 5, -8)] - (10.4 - 0.1 - 0.16)) < 0.05, `${a.deep[near(a, 5, -8)]}`);
  assert.ok(a.stand[near(a, 5, -0.4)] > a.deep[near(a, 5, -0.4)] + 0.1, 'as long as it stands the ground goes up to its walls');
  assert.ok(Math.abs(a.deep[near(a, 15, 4)] - 9.97) < 0.06, 'under the house next door it is level');
  const high = (r, x, z) => { for (let q = 0; q < r.rim.length; q += 5) if (r.rim[q] === Math.floor(x / CELL) && r.rim[q + 1] === Math.floor(z / CELL)) return [r.rim[q + 2], r.rim[q + 3]]; return null; };
  const [is, was] = high(b, 5.1, 8.3);
  assert.ok(is > was + 0.2 && is < 10.51, `${is} ${was}`);
  assert.equal(high(b, 12.1, 4.1), null, 'not where the next house stands');
});

test('the net around a house is fine close to it', () => {
  const v = lines([0, 10]), gaps = v.slice(1).map((x, i) => x - v[i]);
  assert.ok(gaps.every((d) => d > 0) && Math.min(...gaps) < 0.43 && v[0] < -13 && v.at(-1) > 23);
  assert.deepEqual([...net(3, 2)], [0, 3, 1, 1, 3, 4, 1, 4, 2, 2, 4, 5]);
});

test('right at the walls the ground is level, also in a narrow gap to a taller house next door', () => {
  const out = box(0, 0, 10, 8), next = box(10.7, -2, 8, 12), nx = 60, nz = 60, g = { x: -25, z: -25, s: 1, nx, nz, v: btoa(String.fromCharCode(...new Array(nx * nz).fill(200))) }; // ten meters up all around: what the laser sees next door
  const { rim } = plot({ out, others: [next], corner: out[0], sink: 0, g, top: 10, seen: crop([place(0, 0, () => 30)], CELL, [-25, -25, 40, 35]), luck: () => 0.7 });
  let at = 0, up = 0;
  for (let q = 0; q < rim.length; q += 5) { const d = beside(out, (rim[q] + 0.5) * CELL, (rim[q + 1] + 0.5) * CELL); if (d < 0.38) { at++; assert.ok(rim[q + 3] < 10.05, `${d}: ${rim[q + 3]}`); } else if (rim[q + 3] > 11) up++; }
  assert.ok(at > 100 && up > 300, `${at} ${up}`);
});
