// The holes in Google's picture: only where something broke, and never where there is ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4 } from 'three';
import { Gap } from '../src/gap.js';

const SQUARE = [[-5, -5], [5, -5], [5, 5], [-5, 5]];
const whole = () => { const g = new Gap({}, null); g.flush = () => { }; g.place(0, 0, 0, 30, new Matrix4()); return g; };
const at = (g, x, y, z) => g.texture.image.data[Math.floor(x - g.from.x) + 256 * (Math.floor((y - g.from.y) / g.cell.y) + 192 * Math.floor(z - g.from.z))];

test('opens a box, turned like the piece, and nothing next to it', () => {
  const g = whole();
  g.keep(SQUARE, 0.3, 3, () => 0.4);
  g.open(0, 5, 0, 3, 2, 0.6, Math.cos(0.5), Math.sin(0.5));
  assert.ok(g.used);
  assert.ok(at(g, 0.2, 5, 0.2) > 200);
  assert.equal(at(g, 0.2, 9, 0.2), 0);
  assert.equal(at(g, -4.5, 5, 4.5), 0);
});

test('what lies lower than the floor of a house stays, next to it what the ground says', () => {
  const g = whole();
  g.keep(SQUARE, 0.3, 3, (x) => (x > 5 ? 2.5 : 0.4));
  g.open(0, 0, 0, 9, 9, 9, 1, 0);
  assert.equal(at(g, 0.5, -1.5, 0.5), 0);
  assert.equal(at(g, 0.5, 1.5, 0.5), 255);
  assert.equal(at(g, 6.5, 1.5, 0.5), 0, 'the ground is higher there');
  assert.ok(at(g, 6.5, 4.5, 0.5) > 0);
  assert.equal(at(g, 12.5, 4.5, 0.5), 0, 'too far from the house');
});

test('whole columns open from where it was hit, the closest first', () => {
  const g = whole();
  g.keep(SQUARE, 0.3, 3, () => 0.4);
  const { list, far } = g.spread(g.columns(SQUARE, 3, 0.3, () => false, () => 0.4), 4, 4);
  assert.ok(far.every((d, i) => !i || d >= far[i - 1]) && list.length === 4 * far.length);
  const [x, z] = g.spot(list, 0);
  assert.ok(Math.hypot(x - 4, z - 4) < 1);
  g.column(list.slice(0, 4), 0, 12);
  assert.equal(at(g, x, 8, z), 255);
  assert.equal(at(g, -4.5, 8, -4.5), 0);
  g.clear();
  assert.equal(at(g, x, 8, z), 0);
  assert.equal(g.used, false);
});

test('the cells around round things: each once, with how far outside of the closest one it lies', () => {
  const g = whole(), cells = g.rounds([{ x: 3, z: 0, r: 2 }, { x: 6, z: 0, r: 2 }], 1.5), key = new Set(cells.map((c) => `${c.i},${c.k}`));
  assert.equal(key.size, cells.length);
  for (const c of cells) {
    const d = Math.min(...[3, 6].map((x) => Math.hypot(c.x - x, c.z)));
    assert.ok(Math.abs(c.far - Math.max(0, d - 2)) < 1e-9 && c.far < 1.5 && Math.abs(c.in - d / 2) < 1e-9);
    assert.deepEqual(g.spot([c.i, c.k, 0, 0], 0), [c.x, c.z]);
  }
  assert.ok(cells.some((c) => c.far > 0) && cells.length > 25);
});

test('a bush at the wall goes as a whole, one farther out stays, and what is ours stops a drone', () => {
  const g = whole(), bush = (x, z) => (Math.hypot(x - 7, z) < 1.8 || Math.hypot(x - 11, z - 4) < 1.2 ? 0.1 : null), list = g.columns(SQUARE, 3.4, 0.3, () => false, () => 0.8, () => true, bush);
  g.column(list, -4, 20);
  assert.ok(at(g, 8.4, 0.6, 0.5) === 255, 'also what reaches farther out than the rim');
  assert.equal(at(g, 11.4, 0.9, 4.5), 0, 'the other one');
  assert.equal(at(g, 7.5, 0.4, -4.5), 0, 'the lawn');
  assert.equal(at(g, 7.5, 5, -4.5), 255);
  const p = { x: 0.5, y: 5, z: 0.5 };
  assert.ok(g.at(p));
  g.firm([list], []);
  assert.ok(!g.at(p), 'our own house stands there');
  g.firm([list], [list]);
  assert.ok(g.at(p), 'but nothing where a tree was');
  g.clear();
  assert.ok(!g.used);
});
