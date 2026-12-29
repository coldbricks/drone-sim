// The animals: every one grows into one closed skin of the right size, with bones that move all of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SHAPES, grow } from '../src/animals.js';
import { KINDS, MISSIONS } from '../src/rescue.js';

test('there is a body for everyone who can be out there', () => {
  for (const k of Object.keys(KINDS)) assert.ok(SHAPES[k], k);
  for (const m of MISSIONS) for (const k of [m.kind, ...Object.keys(m.others)]) assert.ok(SHAPES[k], k);
});

for (const kind of Object.keys(SHAPES)) test(`a ${kind} is one smooth skin with bones`, () => {
  const { geometry: g, joints } = grow(kind), { position, normal, skinWeight, skinIndex, blood, color } = g.attributes, n = position.count, h = SHAPES[kind].h;
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  assert.ok(Math.abs(min.y) < 0.03 * h, 'it stands on the ground');
  assert.ok(max.y > 0.98 * h && max.y < 2 * h && max.x - min.x < h, `${max.y / h} ${(max.x - min.x) / h}`);
  assert.equal(joints.length, 12);
  assert.ok(n > 1500 && g.index.count / 3 < 60000, `${n} corners`);
  const edges = new Map();
  for (let i = 0; i < g.index.count; i += 3) for (let k = 0; k < 3; k++) { const a = g.index.getX(i + k), b = g.index.getX(i + (k + 1) % 3), key = a < b ? `${a},${b}` : `${b},${a}`; edges.set(key, (edges.get(key) ?? 0) + 1); }
  const bad = [...edges.values()].filter((v) => v % 2).length;
  assert.equal(bad, 0, 'closed');
  for (let i = 0; i < n; i += 7) {
    assert.ok(Math.abs([0, 1, 2, 3].reduce((s, q) => s + skinWeight.getComponent(i, q), 0) - 1) < 1e-4);
    assert.ok([0, 1, 2, 3].every((q) => skinIndex.getComponent(i, q) < 12));
    assert.ok(blood.getX(i) > 0.05 && blood.getX(i) <= 0.95 && color.getX(i) >= 0);
    assert.ok(Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1) < 1e-3);
  }
});
