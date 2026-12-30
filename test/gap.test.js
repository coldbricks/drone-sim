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

test('it moves along: what is open stays open where it is, and what lies too far away is whole again', () => {
  const g = whole(), m = new Matrix4(), from = () => [g.from.x, g.from.z], put = (x, z) => { const list = g.rounds([{ x, z, r: 1.2 }], 0.4).flatMap((c) => [c.i, c.k, 255, -2]); g.column(list, -2, 9); return list; };
  const near = put(40.5, 3.5), far = put(-90.5, 0.5), was = from();
  g.follow(5, 0, 5, 20, 90, m);
  assert.deepEqual(from(), was, 'as long as it fits nothing happens');
  g.follow(100, 0, 0, 20, 90, m);
  assert.notDeepEqual(from(), was);
  assert.ok(g.holds(100, 0, 90) && at(g, 40.5, 5, 3.5) === 255 && at(g, 40.5, -1.5, 3.5) === 255 && at(g, 40.5, 12, 3.5) === 0 && at(g, 44.5, 5, 3.5) === 0);
  assert.ok(!g.holds(-90.5, 0.5));
  const now = g.again(near, ...was), lost = g.again(far, ...was);
  assert.equal(now.length, near.length);
  assert.equal(lost.length, 0);
  g.shut(now);
  assert.equal(at(g, 40.5, 5, 3.5), 0);
});

test('a place that lies lower, or has taller houses, fits as well, and the holes keep their height', () => {
  const g = whole(), m = new Matrix4();
  g.column(g.rounds([{ x: 10.5, z: 0.5, r: 1 }], 0.4).flatMap((c) => [c.i, c.k, 255, 0.4]), 0, 12);
  g.follow(60, -70, 0, 20, 90, m);
  assert.ok(g.from.y <= -73 && g.from.y + 192 * g.cell.y >= -43);
  assert.ok(at(g, 10.5, 6, 0.5) === 255 && at(g, 10.5, 14.5, 0.5) === 0 && at(g, 10.5, -2.5, 0.5) === 0);
  g.follow(60, -70, 0, 300, 90, m);
  assert.ok(g.cell.y > 1.5 && at(g, 10.5, 6, 0.5) === 255 && at(g, 10.5, 16, 0.5) === 0 && at(g, 10.5, -4, 0.5) === 0);
});

test('it stays one meter fine as long as what is opened fits, however tall the tower next to it is', () => {
  const g = whole(), m = new Matrix4();
  assert.ok(g.reaches(0, 60));
  g.follow(0, -14, 0, 34, 90, m);
  assert.ok(g.cell.y === 1 && g.reaches(-14, 34) && g.reaches(-14, 150));
  assert.ok(!g.reaches(-14, 340) && !g.reaches(-60, 34), 'for the tower itself, and for what lies much lower, it has to change');
  g.follow(0, -14, 0, 340, 90, m);
  assert.ok(g.reaches(-14, 340) && g.reaches(-14, 34) && g.cell.y > 1.5);
});

test('all the holes, put away and back, take no more room than they have', () => {
  const g = whole(), list = g.rounds([{ x: 3.5, z: -7.5, r: 2 }], 0.4).flatMap((c) => [c.i, c.k, 255, -1]);
  assert.equal(g.copy(), null);
  g.column(list, -1, 6);
  const kept = g.copy(), cells = () => g.texture.image.data.reduce((n, v) => n + (v > 0), 0), had = cells();
  assert.ok(kept.data.length < 600);
  g.close();
  assert.equal(cells(), 0);
  g.fill(kept);
  assert.ok(had > 0 && cells() === had && at(g, 3.5, 3, -7.5) === 255);
  g.fill(null);
  assert.equal(cells(), 0);
});

test('a place much farther away than the map is wide: nothing stays open, and nothing breaks', () => {
  for (const [x, z] of [[1400, 300], [-1400, -300], [300, -1400], [-300, 1400], [-256, 0], [0, 256]]) {
    const g = whole(), m = new Matrix4();
    g.keep(SQUARE, 0.3, 3, () => 0.4);
    g.open(0, 5, 0, 3, 2, 0.6, 1, 0);
    assert.ok(g.used);
    g.follow(x, 0, z, 20, 90, m);
    assert.ok(g.holds(x, z, 60), `${x}, ${z}`);
    if (Math.abs(x) + Math.abs(z) > 1000) assert.ok(!g.used, 'what was open there is far behind');
  }
});
