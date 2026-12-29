// What a laser saw of a house, and what is made of it: does it find the roof that is really there?
import test from 'node:test';
import assert from 'node:assert/strict';
import { within } from '../src/real.js';
import { joined, over, paints, roofOf, roofs, spots, strips } from '../src/roof.js';

const dice = (s) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
/** Spots over a box as a laser would see them: every 60 cm, a hand's breadth up or down. extra(x, z) may put something on top. */
const seen = (box, roof, { roll = dice(5), extra = () => 0, lost = 0 } = {}) => { const out = []; for (let z = box[1] + 0.3; z < box[3]; z += 0.6) for (let x = box[0] + 0.3; x < box[2]; x += 0.6) if (roll() >= lost) out.push([x, z, over(roof, box, x, z) + (roll() - 0.5) * 0.2 + extra(x, z)]); return out; };
const BOX = [-6, -4, 6, 4];

for (const [kind, way] of [['flat', 0], ['gable', 0], ['gable', 1], ['hip', 0], ['lean', 0], ['lean', 1], ['lean', 2], ['lean', 3]]) test(`finds a ${kind} roof${way ? ` turned ${way}` : ''}`, () => {
  const roof = { kind, way, eave: 5.4, rise: kind === 'flat' ? 0 : 2.3 };
  for (const more of [{}, { lost: 0.6 }, { extra: (x, z) => (x > 3.6 && z > 1.6 ? 5 : 0) }]) { // all of it, a dark roof with few spots, and a tree over one corner
    const r = roofOf(seen(BOX, roof, more), BOX);
    assert.equal(`${r.kind} ${r.way}`, `${kind} ${way}`);
    assert.ok(Math.abs(r.eave - 5.4) < 0.25 && Math.abs(r.rise - roof.rise) < 0.4, `${r.eave} and ${r.rise}`);
  }
});

test('a wall is no roof: nothing gets steeper than people build', () => {
  const r = roofOf(seen([0, 0, 2, 8], { kind: 'lean', way: 0, eave: 0, rise: 9 }), [0, 0, 2, 8]);
  assert.ok(r.rise <= 0.8 * 2 + 1e-6, `${r.rise}`);
});

test('too little to see is nothing at all', () => { assert.equal(roofOf([[0, 0, 5], [1, 0, 5]], BOX), null); });

test('cuts a house where a lower part begins, and leaves a plain one whole', () => {
  const high = { kind: 'gable', way: 0, eave: 5.5, rise: 2.4 }, low = { kind: 'flat', way: 0, eave: 3, rise: 0 };
  const corners = [[-6, -4], [6, -4], [6, 4], [-6, 4]], in6 = (x, z) => Math.abs(x) < 6 && Math.abs(z) < 4;
  assert.deepEqual(roofs(seen(BOX, high), corners, in6).map((w) => w.box), [BOX]);
  const two = roofs([...seen([-6, -4, 2, 4], high), ...seen([2, -4, 6, 4], low, { roll: dice(9) })], corners, in6).sort((a, b) => a.box[0] - b.box[0]);
  assert.equal(two.length, 2);
  assert.ok(Math.abs(two[0].box[2] - 2) < 0.5 && two[0].box[2] === two[1].box[0], `cut at ${two[0].box[2]}`);
  assert.deepEqual(two.map((w) => w.roof.kind), ['gable', 'flat']);
  assert.ok(Math.abs(two[1].roof.eave - 3) < 0.2);
});

test('finds the narrow part along one side that lies a storey lower', () => {
  const high = { kind: 'gable', way: 0, eave: 5.6, rise: 2.2 }, all = [{ box: BOX, roof: high }], parts = (low) => strips(seen(BOX, high, { extra: low }), all);
  assert.deepEqual(parts(() => 0).map((w) => w.box), [BOX]); // a plain house stays in one piece
  const [main, end] = parts((x) => (x < -4 ? -2.4 : 0)); // the same roof goes on lower at the end of the house
  assert.ok(Math.abs(main.box[0] + 4) < 0.4 && main.box[0] === end.box[2] && end.box[0] === -6, `${main.box} and ${end.box}`);
  assert.deepEqual([end.roof.kind, end.roof.way], ['gable', 0]);
  assert.ok(Math.abs(end.roof.eave - 3.2) < 0.3, `${end.roof.eave}`);
  const front = seen(BOX, high).map(([x, z, h]) => (z > 2.4 ? [x, z, 3.1 - 0.35 * (z - 2.4)] : [x, z, h])), [, porch] = strips(front, all); // one that leans on the wall
  assert.deepEqual([porch.roof.kind, porch.roof.way], ['lean', 3]);
  assert.ok(Math.abs(porch.roof.eave + porch.roof.rise - 3.1) < 0.35, `up to ${porch.roof.eave + porch.roof.rise}`);
  assert.equal(strips(seen(BOX, high).map(([x, z, h]) => (x < -5 ? [x, z, 0.2] : [x, z, h])), all).length, 1); // that is only the lawn next to it
  assert.equal(joined(front, strips(front, all)).length, 2); // and nobody glues it back on
});

test('heights and colors come out of their text again', () => {
  const g = { x: -1, z: 2, s: 0.5, nx: 3, nz: 2, u: 0.1, h: btoa(String.fromCharCode(10, 20, 255, 40, 50, 60)), p: btoa(String.fromCharCode(200, 100, 50, 0, 0, 0, 90, 90, 90, 200, 100, 50, 20, 40, 60, 90, 90, 90)) };
  const s = spots(g);
  assert.equal(s.length, 5); // one was never seen
  assert.deepEqual(s[0].map((v) => +v.toFixed(3)), [-0.75, 2.25, 1]);
  assert.deepEqual(s[4].map((v) => +v.toFixed(3)), [0.25, 2.75, 6]);
  const at = paints(g);
  assert.deepEqual(at(-0.75, 2.25).map(Math.round), [200, 100, 50]);
  assert.deepEqual(at(0.25, 2.75).map(Math.round), [90, 90, 90]);
  assert.equal(at(9, 9), null);
  assert.deepEqual(at(-0.4, 2.25).map(Math.round), [200, 100, 50], 'a spot nobody saw does not count');
});

test('one roof over an outline with corners in it, and two over an L', () => {
  const jagged = [[-6, -4], [6, -4], [6, 3], [3, 3], [3, 4], [-6, 4]], one = { kind: 'gable', way: 0, eave: 5.5, rise: 2.4 };
  assert.equal(roofs(seen(BOX, one).filter(([x, z]) => within(jagged, x, z)), jagged, (x, z) => within(jagged, x, z)).length, 1);
  const L = [[0, 0], [14, 0], [14, 8], [6, 8], [6, 14], [0, 14]], a = [0, 0, 14, 8], b = [0, 8, 6, 14], other = { kind: 'gable', way: 1, eave: 3, rise: 1.6 };
  const r = roofs([...seen(a, one), ...seen(b, other, { roll: dice(3) })], L, (x, z) => within(L, x, z)).sort((x, y) => y.roof.eave - x.roof.eave);
  assert.deepEqual(r.map((w) => w.box.map(Math.round)), [a, b]);
  assert.deepEqual(r.map((w) => `${w.roof.kind} ${w.roof.way}`), ['gable 0', 'gable 1']);
});
