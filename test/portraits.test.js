// Room for the pictures of buildings in one large picture, how fine they become, and how many are needed of a building with wings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Rows, grain, slices } from '../src/portraits.js';

const box = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]], lo = (p) => [0, 1].map((k) => Math.min(...p.map((q) => q[k]))), hi = (p) => [0, 1].map((k) => Math.max(...p.map((q) => q[k]))), cut = (p) => slices(p, lo(p), hi(p));

test('nothing in the large picture lies on top of anything else, and what is given back can be used again', () => {
  let seed = 7;
  const roll = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, r = new Rows(4096, 2048), had = [];
  let fits = 0, full = 0;
  for (let i = 0; i < 4000; i++) {
    if (had.length && roll() < 0.45) { r.drop(had.splice(Math.floor(roll() * had.length), 1)[0]); continue; }
    const w = 20 + Math.floor(700 * roll() ** 2), h = 20 + Math.floor(400 * roll() ** 2), at = r.put(w, h);
    if (!at) { full++; continue; }
    fits++;
    assert.ok(at.x >= 0 && at.y >= 0 && at.x + w <= 4096 && at.y + h <= 2048);
    assert.ok(!had.some((q) => at.x < q.x + q.w && q.x < at.x + w && at.y < q.y + q.h && q.y < at.y + h), 'on top of another one');
    had.push({ ...at, w, h });
  }
  assert.ok(fits > 1500, `${fits} ${full}`);
  for (const q of had) r.drop(q);
  assert.deepEqual(r.put(4096, 2048), { x: 0, y: 0 }, 'empty again');
  assert.equal(r.put(10, 10), null);
});

test('a house gets eight dots per meter, a tower as many as there is room for', () => {
  assert.deepEqual(grain(12, 9, 9, 1, 1.5e6, 2046), [8, 8]);
  const [s, r] = grain(79, 37, 183, 1, 1.5e6, 2046);
  assert.ok(s > 5.5 && s < 6.5 && r === 8 && 2 * (79 + 37) * 183 * s * s <= 1.5e6 + 1);
  assert.ok(534 * grain(534, 202, 30, 7, 2.4e6, 2046)[0] <= 2046, 'no picture is wider than there is room to draw it');
});

test('a plain building is seen from outside in one go, one with wings takes slices', () => {
  const plain = box(0, 0, 40, 20), comb = [[0, 0], [80, 0], [80, 60], [68, 60], [68, 14], [46, 14], [46, 60], [34, 60], [34, 14], [12, 14], [12, 60], [0, 60]];
  assert.equal(cut(plain), 1);
  assert.equal(cut([[0, 0], [40, 0], [40, 20], [25, 20], [25, 35], [0, 35]]), 1, 'an L hides nothing');
  assert.ok(cut(comb) > 1 && cut(comb) <= 8, `${cut(comb)}`);
});
