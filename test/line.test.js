// What somebody waits for comes first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LATER, Line } from '../src/line.js';

const breath = () => new Promise((ok) => { setTimeout(ok, 0); });
/** A stage where every building takes a few breaths, and makes room when somebody waits for another one. */
function stage(clock) {
  const line = new Line(clock), done = [], begun = [];
  return { line, done, begun, cook: (kind, n = 4) => line.put(kind, async () => { begun.push(kind); for (let i = 0; i < n; i++) { if (line.yields) throw LATER; await breath(); } done.push(kind); return `${kind}!`; }) };
}

test('one after the other, in the order in which they were asked for', async () => {
  const { cook, done, begun } = stage();
  assert.deepEqual(await Promise.all(['a', 'b', 'c'].map((k) => cook(k))), ['a!', 'b!', 'c!']);
  assert.deepEqual([done, begun], [['a', 'b', 'c'], ['a', 'b', 'c']]);
});

test('the one a bomb is on its way to is next, and what was being done begins again after it', async () => {
  const { line, cook, done, begun } = stage(), all = ['a', 'b', 'c'].map((k) => cook(k));
  await breath();
  line.hurry('c');
  assert.ok(line.soon && line.yields);
  await Promise.all(all);
  assert.deepEqual(done, ['c', 'b', 'a']);
  assert.deepEqual(begun, ['a', 'c', 'b', 'a']);
  assert.ok(!line.soon, 'nobody waits anymore');
});

test('whoever is waited for is not sent away for another one', async () => {
  const { line, cook, done } = stage(), all = ['a', 'b'].map((k) => cook(k));
  line.hurry('a'); line.hurry('b');
  await breath();
  assert.ok(!line.yields);
  await Promise.all(all);
  assert.deepEqual(done, ['a', 'b']);
});

test('when all of it is waited for, nothing makes room, and hurry is over at some time', async () => {
  let t = 0;
  const { line, cook, done } = stage(() => t), all = ['a', 'b'].map((k) => cook(k));
  line.rush(500); line.hurry('b');
  await breath();
  assert.ok(!line.yields && line.soon);
  await Promise.all(all);
  assert.deepEqual(done, ['a', 'b']);
  line.hurry('z');
  assert.ok(line.soon);
  t = 9500;
  assert.ok(!line.soon, 'nobody waits for a house that long');
});

test('one that goes wrong does not hold up the others', async () => {
  const { line, cook, done } = stage(), bad = line.put('bad', async () => { throw new Error('no such house'); }), good = cook('good');
  await assert.rejects(bad, /no such house/);
  assert.equal(await good, 'good!');
  assert.deepEqual(done, ['good']);
});

test('what nobody needs anymore is not made, whether it still waits or has begun already', async () => {
  const { line, cook, done } = stage(), a = cook('a', 9), b = cook('b'), c = cook('c');
  await breath();
  line.drop('b'); line.drop('a');
  assert.deepEqual(await Promise.all([a, b, c]), [null, null, 'c!']);
  assert.deepEqual(done, ['c']);
  assert.equal(await cook('b'), 'b!', 'and is made when somebody asks for it again');
});
