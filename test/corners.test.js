import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROW, Rows, mark, pack } from '../src/corners.js';

test('packed corners are where they were, to a third of a millimeter for a tile of 40 m', () => {
  const n = 900, position = Float32Array.from({ length: 3 * n }, (_, i) => Math.sin(i * 12.9898) * 20 + 5), uv = Float32Array.from({ length: 2 * n }, (_, i) => Math.abs(Math.sin(i * 78.233))), facing = Int8Array.from({ length: 4 * n }, (_, i) => Math.round(Math.sin(i * 3.7) * 127)), index = Array.from({ length: 3000 }, (_, i) => (i * 37) % n);
  const tile = pack(position, uv, facing, index), { corners, count, low, step } = tile, bytes = new Int8Array(corners.buffer);
  assert.equal(count, 3000);
  assert.equal(corners.length, 4 * ROW * 3, 'whole rows');
  mark(tile, 1023);
  mark(tile, 700); // it moved to another slot
  index.forEach((v, i) => {
    const [a, b, c] = corners.subarray(4 * i, 4 * i + 3), p = [a & 65535, a >>> 16, b & 65535].map((x, k) => low[k] + x * step), t = [c & 65535, c >>> 16].map((x) => x / 65535);
    assert.equal(b >>> 16, 700);
    p.forEach((x, k) => assert.ok(Math.abs(x - position[3 * v + k]) < 0.00035));
    t.forEach((x, k) => assert.ok(Math.abs(x - uv[2 * v + k]) < 1e-5));
    for (let k = 0; k < 4; k++) assert.equal(bytes[16 * i + 12 + k], facing[4 * v + k]);
  });
});

test('rows are given out and taken back without ever overlapping, and nothing gets lost', () => {
  const rows = new Rows(400), used = new Map(), taken = new Uint8Array(400);
  let s = 5, given = 0;
  const dice = (n) => { s = (s * 48271) % 2147483647; return s % n; };
  for (let i = 0; i < 20000; i++) {
    if (dice(2)) {
      const n = 1 + dice(9), at = rows.take(n);
      if (at < 0) { assert.ok(!rows.free.some((f) => f[1] >= n)); continue; }
      for (let k = at; k < at + n; k++) { assert.equal(taken[k], 0); taken[k] = 1; }
      used.set(at, n);
      given++;
    } else if (used.size) {
      const [at, n] = [...used][dice(used.size)];
      used.delete(at);
      taken.fill(0, at, at + n);
      rows.give(at, n);
    }
    assert.equal(rows.free.reduce((a, f) => a + f[1], 0), taken.reduce((a, b) => a - b, 400));
  }
  for (const [at, n] of used) rows.give(at, n);
  assert.deepEqual(rows.free, [[0, 400]], 'all back in one piece');
  assert.ok(given > 3000);
});
