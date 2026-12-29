import test from 'node:test';
import assert from 'node:assert/strict';
import { glueUp, patch, yaw } from '../src/glue.js';

const near = (a, b) => assert.ok(a.every((x, i) => Math.abs(x - b[i]) < 1e-6), `${a} is not ${b}`);

test('two bricks touch in the part that both cover', () => {
  const f = patch({ p: [0.5, 0.75, 0], s: [1, 0.5, 0.5] }, { p: [0, 0.25, 0], s: [1, 0.5, 0.5] });
  near(f.n, [0, 1, 0]);
  assert.ok(Math.abs(f.area - 0.25) < 1e-9);
  assert.equal(f.points.length, 4);
  for (const p of f.points) assert.ok(Math.abs(p[1] - 0.5) < 1e-9 && p[0] > -1e-9 && p[0] < 0.5 + 1e-9);
});

test('apart, or only along an edge, they do not', () => {
  assert.equal(patch({ p: [0, 1.1, 0], s: [1, 1, 1] }, { p: [0, 0, 0], s: [1, 1, 1] }), null);
  assert.equal(patch({ p: [1, 1, 0], s: [1, 1, 1] }, { p: [0, 0, 0], s: [1, 1, 1] }), null);
});

test('a turned block has a smaller patch, and its corners are where both of them see them', () => {
  const a = { p: [0, 1, 0], s: [1, 1, 1], q: yaw(Math.PI / 4) }, b = { p: [0, 0, 0], s: [1, 1, 1] }, [g] = glueUp([b, a], () => [1, 1]).filter((x) => x.b >= 0);
  assert.ok(g.area > 0.8 && g.area < 0.83, `${g.area}`);
  g.la.forEach((p) => assert.ok(Math.abs(p[1] + 0.5) < 1e-9));
});

test('a wall is glued to the ground and to itself, every pair once', () => {
  const wall = [];
  for (let k = 0; k < 4; k++) for (let i = 0; i < 5; i++) wall.push({ p: [i + (k % 2) / 2, 0.25 + k / 2, 0], s: [1, 0.5, 0.5] });
  const g = glueUp(wall, () => [1000, 2000]), pairs = new Set(g.map((x) => `${Math.min(x.a, x.b)} ${Math.max(x.a, x.b)}`));
  assert.equal(pairs.size, g.length);
  assert.equal(g.filter((x) => x.b < 0).length, 5);
  assert.equal(g.filter((x) => x.b >= 0).length, 4 * 4 + 3 * 9);
  assert.ok(Math.abs(g[0].pull * g[0].la.length - 1000 * g[0].area) < 1e-9);
});

test('a shingle that keeps only a few nails keeps the ones into the board under it', () => {
  const nail = () => [1e4, 1e4], board = { p: [0, 0, 0], s: [1.2, 0.02, 3], lay: 1 }, shingle = { p: [0, 0.02, 0], s: [1.1, 0.02, 0.6], lay: 2, few: 3 };
  const caps = [-0.5, -0.3, -0.1, 0.1, 0.3, 0.5].map((x) => ({ p: [x, 0.04, 0.22], s: [0.19, 0.02, 0.14], lay: 3, few: 4 })); // every one of these hangs on that shingle alone
  const others = [-1.2, -0.9, -0.6, 0.8, 1.2].map((z) => ({ p: [0, 0.02, z], s: [1.1, 0.02, 0.25], lay: 2 })); // so the board has plenty to spare
  const all = [board, shingle, ...caps, ...others], bonds = glueUp(all, (a, b) => (b && Math.abs(a.lay - b.lay) === 1 ? nail() : null)), of = (i, j) => bonds.filter((g) => (g.a === i && g.b === j) || (g.a === j && g.b === i));
  assert.equal(of(0, 1).length, 1, 'the board has let go of it');
  assert.ok(caps.every((_, i) => of(1, i + 2).length === 1), 'a cap hangs on nothing');
});
