// The sharp photos from spring get the colors of summer, and nothing else of them changes. See src/season.js.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { summer } from '../src/season.js';

const ALL = 72, EDGE = 4, K = 2, N = 32, at = (x, y) => 4 * (y * ALL + x);
/** Two photos of the same spot: what(x, y) gives the sharp one's color, green(i, j) the coarse one's. */
function spot(what, coarse) {
  const d = new Uint8ClampedArray(4 * ALL * ALL), c = new Uint8ClampedArray(4 * N * N);
  for (let y = 0; y < ALL; y++) for (let x = 0; x < ALL; x++) d.set([...what(x, y), 255], at(x, y));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) c.set([...coarse(i, j), 255], 4 * (j * N + i));
  return { d, c, was: d.slice() };
}
const GREEN = [70, 104, 60], GRAY = [128, 128, 130], dry = (x, y) => ((x * 7 + y * 13) % 5 < 2 ? [150, 138, 112] : [96, 88, 74]), road = [126, 128, 131];

test('a brown lawn gets green and keeps its pattern', () => {
  const { d, c, was } = spot(dry, () => GREEN);
  assert.ok(summer(d, ALL, EDGE, c, N, 1));
  for (const [x, y] of [[20, 20], [35, 50], [2, 40]]) { const q = at(x, y); assert.ok(d[q + 1] > 1.2 * Math.max(d[q], d[q + 2]), `green at ${x}, ${y}: ${d.slice(q, q + 3)}`); }
  let same = 0, pairs = 0;
  for (let y = 10; y < 60; y++) for (let x = 10; x < 60; x++) { const a = was[at(x, y)] - was[at(x + 1, y)], b = d[at(x, y) + 1] - d[at(x + 1, y) + 1]; if (Math.abs(a) > 20) { pairs++; same += Math.sign(a) === Math.sign(b); } }
  assert.ok(pairs > 300 && same === pairs, `${same} of ${pairs}`);
});

test('a black roof stays black, also when there was a lawn that summer', () => {
  const roofs = new Uint8Array(N * N), look = (x, y) => (x > 24 && x < 50 && y > 20 ? [38, 42, 50] : dry(x, y));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const [x, y] = [EDGE + K * i + 1, EDGE + K * j + 1]; if (x > 23 && x < 51 && y > 19) roofs[j * N + i] = 1; }
  const a = spot(look, () => GREEN), b = spot(look, () => GREEN), q = at(36, 44);
  assert.ok(summer(a.d, ALL, EDGE, a.c, N, 1, roofs) && summer(b.d, ALL, EDGE, b.c, N, 1));
  assert.deepEqual([...a.d.slice(q, q + 3)], [38, 42, 50]);
  assert.ok(b.d[q + 1] > 48, 'without the outlines it would be grass');
  assert.ok(a.d[at(12, 44) + 1] > 1.2 * a.d[at(12, 44)], 'and the lawn beside it is green all the same');
});

test('a street stays gray, also under the trees of summer', () => {
  const { d, c, was } = spot((x, y) => (x > 30 && x < 42 ? road : dry(x, y)), () => GREEN);
  summer(d, ALL, EDGE, c, N, 1);
  for (const y of [12, 36, 60]) { const q = at(36, y); assert.ok(Math.abs(d[q + 1] - was[q + 1]) < 8 && Math.abs(d[q] - was[q]) < 8, `${d.slice(q, q + 3)}`); }
  assert.ok(d[at(12, 36) + 1] > 1.2 * d[at(12, 36)]);
});

test('where the coarse one is not green nothing changes at all', () => {
  const { d, c, was } = spot(dry, () => GRAY);
  assert.equal(summer(d, ALL, EDGE, c, N, 1), false);
  assert.deepEqual(d, was);
  const half = spot(dry, (i) => (i < 12 ? GREEN : GRAY));
  summer(half.d, ALL, EDGE, half.c, N, 1);
  for (let y = 0; y < ALL; y++) for (let x = EDGE + 14 * K; x < ALL; x++) assert.equal(half.d[at(x, y)], half.was[at(x, y)]);
});

test('a photo from summer hardly changes, and what is missing stays missing', () => {
  const lawn = (x, y) => ((x * 7 + y * 13) % 5 < 2 ? [84, 124, 72] : [62, 92, 54]), { d, c, was } = spot(lawn, () => GREEN);
  summer(d, ALL, EDGE, c, N, 1);
  let off = 0;
  for (let q = 0; q < d.length; q++) off = Math.max(off, Math.abs(d[q] - was[q]));
  assert.ok(off < 14, String(off));
  const gone = spot(dry, () => GREEN);
  for (let y = 0; y < ALL; y++) for (let x = 40; x < ALL; x++) gone.d.fill(0, at(x, y), at(x, y) + 4);
  summer(gone.d, ALL, EDGE, gone.c, N, 1);
  for (let y = 0; y < ALL; y++) for (let x = 40; x < ALL; x++) assert.equal(gone.d[at(x, y) + 3] + gone.d[at(x, y) + 1], 0);
  assert.ok(gone.d[at(20, 30) + 1] > 1.2 * gone.d[at(20, 30)]);
});
