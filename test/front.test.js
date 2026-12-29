// The outside of a house: what one sees from the street, and nothing else.
import test from 'node:test';
import assert from 'node:assert/strict';
import { outside } from '../src/front.js';
import { MADE, SKIN } from '../src/kit.js';
import { raise, survey } from '../src/real.js';

const RING = [[0, 9], [13, 9], [13, 0], [0, 0]], house = raise(survey({ id: 'w5', kind: 'house', floors: 2 }, RING)), { blocks, dark } = outside(house);
/** The first box along a line, or null. */
function first(list, from, way) {
  let best = null, near = Infinity;
  for (const b of list) {
    const [x, y, z, w] = b.q ?? [0, 0, 0, 1], back = ([a, c, d]) => { const u = 2 * (-y * d + z * c), v = 2 * (-z * a + x * d), t = 2 * (-x * c + y * a); return [a + w * u + (-y * t + z * v), c + w * v + (-z * u + x * t), d + w * t + (-x * v + y * u)]; };
    const o = back(from.map((v, k) => v - b.p[k])), d = back(way);
    let t0 = 0, t1 = Infinity;
    for (let k = 0; k < 3; k++) { if (Math.abs(d[k]) < 1e-9) { if (Math.abs(o[k]) > b.s[k] / 2) t1 = -1; continue; } const u = (-b.s[k] / 2 - o[k]) / d[k], v = (b.s[k] / 2 - o[k]) / d[k]; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); }
    if (t0 <= t1 && t0 < near) { near = t0; best = b; }
  }
  return best && { b: best, far: near };
}

test('a fraction of the pieces is left, and no furniture', () => {
  assert.ok(blocks.length < 0.42 * house.length, `${blocks.length} of ${house.length}`);
  assert.ok(blocks.every((b) => !b.item));
  assert.ok(dark > 0 && dark < 80, `${dark} boxes of darkness`);
});

test('from outside it looks the same', () => {
  let n = 0, wrong = 0;
  for (let i = 0; i < 400; i++) {
    const a = i * 2.39996, up = -0.1 - 0.75 * ((i * 0.618) % 1), from = [30 * Math.cos(a), 2 + 26 * ((i * 0.618) % 1), 30 * Math.sin(a)], to = [5 * Math.sin(i * 3.1), 0.6 + 6 * ((i * 0.37) % 1), 3.4 * Math.cos(i * 1.7)], l = Math.hypot(...to.map((v, k) => v - from[k])), way = to.map((v, k) => (v - from[k]) / l), was = first(house, from, way), is = first(blocks, from, way);
    if (!was || was.b.item) continue;
    n++;
    if (!is || (was.b.m !== MADE.glass && Math.abs(is.far - was.far) > 0.05) || (was.b.m === MADE.glass) !== (is.b.m === MADE.glass)) wrong++;
  }
  assert.ok(n > 250 && wrong < 0.03 * n, `${wrong} of ${n} looks differ`);
});

test('the boards of a wall are fewer and larger, but cover the same', () => {
  const area = (list) => list.filter((b) => b.lay === 2 && b.skin === SKIN.siding).reduce((s, b) => s + b.s[0] * b.s[1], 0), a = area(house), b = area(blocks), many = (list) => list.filter((x) => x.lay === 2 && x.skin === SKIN.siding).length;
  assert.ok(b > 0.97 * a && b < 1.001 * a, `${b} of ${a} square meters`);
  assert.ok(many(blocks) < 0.6 * many(house), `${many(blocks)} of ${many(house)}`);
});

test('nobody looks through a window into nothing', () => {
  let n = 0;
  for (const g of blocks.filter((b) => b.m === MADE.glass)) {
    const from = [g.p[0] * 1.6, g.p[1], g.p[2] * 1.6], l = Math.hypot(g.p[0] - from[0], g.p[2] - from[2]), way = [(g.p[0] - from[0]) / l, 0, (g.p[2] - from[2]) / l], behind = first(blocks.filter((b) => b.m !== MADE.glass), from, way);
    assert.ok(behind && behind.far < l + 7, `nothing behind the window at ${g.p}`);
    n++;
  }
  assert.ok(n > 5);
});
