// How joints give way, and which piece of steel goes on in which other one.
import assert from 'node:assert/strict';
import test from 'node:test';
import { glueUp } from '../src/glue.js';
import { kin, moved } from '../src/kin.js';
import { Kit, MADE, hold } from '../src/kit.js';
import { PROPS } from '../src/props.js';
import { BARS, GIVES, gives, long } from '../src/tough.js';

const { brick, concrete, glass, steel, wood } = MADE;
const box = (made, p, s, more = {}) => ({ made, m: made, p, s, ...more });
/** The look of these pieces, as the cook writes it down: only what kin() reads. */
const looked = (list) => { const L = new Float32Array(16 * list.length); list.forEach((b, i) => L.set([...b.s, b.m, ...b.p, 0, ...(b.q ?? [0, 0, 0, 1])], 16 * i)); return L; };

test('a joint gives as much as what it is made of', () => {
  const up = { n: [0, 1, 0] }, on = (m, s) => [box(m, [0, 1.5, 0], s), box(m, [0, 0.5, 0], s)];
  assert.equal(gives(...on(brick, [1, 1, 1]), up), GIVES[brick]);
  assert.equal(gives(...on(glass, [0.1, 1, 0.1]), up), GIVES[glass]);
  assert.equal(gives(box(brick, [0, 1.5, 0], [1, 1, 1]), box(glass, [0, 0.5, 0], [1, 1, 1]), up), GIVES[glass], 'the weaker one counts');
  assert.equal(gives(...on(concrete, [1, 1, 1]), up), -BARS.give, 'concrete cracks and hangs on its bars');
  assert.equal(gives(box(concrete, [0, 0.5, 0], [1, 1, 1]), null, up), GIVES[concrete], 'on the ground it only stands');
  assert.equal(gives(box(steel, [0, 1.5, 0], [0.2, 1, 0.2]), box(concrete, [0, 0.5, 0], [1, 1, 1]), up), GIVES[concrete], 'and a post of steel does not pull concrete out');
});

test('a thin post of steel folds over, a beam buckles, and bolts tear', () => {
  const up = { n: [0, 1, 0] }, thin = gives(box(steel, [0, 3, 0], [0.1, 2, 0.1]), box(steel, [0, 1, 0], [0.1, 2, 0.1]), up), thick = gives(box(steel, [0, 3, 0], [0.5, 2, 0.5]), box(steel, [0, 1, 0], [0.5, 2, 0.5]), up);
  assert.ok(thin > 0.1 * Math.PI / 2 && thin < 0.1 * Math.PI, `it can lie down: ${thin}`);
  assert.ok(thick > 0.5 * 0.8 && thick < 0.5 * Math.PI / 2, `it cannot: ${thick}`);
  assert.equal(gives(box(steel, [0, 1, 0], [0.06, 2, 0.04]), null, up), 0.06 * 2.2, 'a sign lies down at its foot');
  const across = gives(box(steel, [1, 2, 0], [2, 0.1, 0.1]), box(steel, [0, 1, 0], [0.1, 2, 0.1]), { n: [1, 0, 0] });
  assert.equal(across, 0.06);
  assert.equal(gives(box(steel, [0, 3, 0], [0.1, 2, 0.1]), box(steel, [0, 1, 0], [0.1, 2, 0.1]), { ...up, stiff: true }), GIVES[steel], 'what only keeps something from swaying is gone at once');
});

test('how something lies does not matter for that', () => {
  const s = Math.SQRT1_2, a = box(steel, [2, 0, 0], [0.1, 2, 0.1], { q: [0, 0, s, s] }), b = box(steel, [0, 0, 0], [2, 0.1, 0.1]);
  assert.deepEqual(long(a).way.map((v) => Math.round(Math.abs(v))), [1, 0, 0]);
  assert.ok(gives(a, b, { n: [0, -1, 0] }) > 0.2);
});

test('the pieces of a post know each other', () => {
  const k = new Kit();
  PROPS.cobra.build(k);
  const list = k.list, K = kin(looked(list)), next = (i) => [K[4 * i], K[4 * i + 1]];
  assert.deepEqual([next(0), next(1), next(2), next(3)], [[0, 0], [3, 0], [4, 2], [0, 3]], 'the foot is on its own, and above it one goes on in the other');
  assert.deepEqual([next(4), next(5)], [[0, 0], [0, 0]], 'the arm meets it across');
  for (const i of [1, 2, 3]) assert.ok(K[4 * i + 2] === 1 && K[4 * i + 3] > 0.1 && K[4 * i + 3] < list[i].s[1] / 2, 'it bends near its ends');
  assert.equal(kin(looked([box(wood, [0, 1, 0], [0.1, 2, 0.1]), box(wood, [0, 3, 0], [0.1, 2, 0.1])])), null, 'wood splinters');
  assert.equal(kin(looked([box(steel, [0, 1, 0], [0.1, 2, 0.1]), box(steel, [1, 2, 0], [2, 0.1, 0.1])])), null, 'around a corner nothing bends over');
});

test('they still know each other after some of them are gone', () => {
  const k = new Kit().fill([0, 0, 0], [0.2, 8, 0.2], [0.2, 2, 0.2], { m: steel }), K = kin(looked(k.list)), M = moved(K, [0, -1, 1, 2], 4);
  assert.deepEqual([K[0], K[5], K[4]], [2, 1, 3]);
  assert.deepEqual([M[0], M[1]], [0, 0], 'the one above it is gone');
  assert.deepEqual([M[4], M[5], M[8], M[9]], [3, 0, 0, 2]);
  assert.ok(!M.subarray(12).some(Boolean));
});

test('what only keeps something from swaying is marked as that', () => {
  const k = new Kit();
  PROPS.signal2.build(k);
  const bonds = glueUp(k.list, hold, k.links);
  assert.equal(bonds.filter((b) => b.stiff).length, k.links.length);
});
