import assert from 'node:assert/strict';
import test from 'node:test';
import { lane } from '../src/lane.js';

/** Like the browser's: one at a time has the lock of a name, the others wait. */
function locks() {
  const held = new Map();
  return { request: async (name, how, fn) => {
    if (typeof how === 'function') [how, fn] = [{}, how];
    if (how.ifAvailable && held.has(name)) return fn(null);
    while (held.has(name)) await held.get(name);
    let done;
    held.set(name, new Promise((o) => { done = o; }));
    try { return await fn({ name }); } finally { held.delete(name); done(); }
  } };
}
const nap = (ms) => new Promise((o) => { setTimeout(o, ms); });

test('no more than two wait for the map services at the same time, and all get their answer', async () => {
  const l = locks();
  let now = 0, most = 0;
  const all = await Promise.all(Array.from({ length: 11 }, (_, i) => lane('maps', async () => { most = Math.max(most, ++now); await nap(5); now--; return i; }, null, null, l)));
  assert.deepEqual(all, Array.from({ length: 11 }, (_, i) => i));
  assert.equal(most, 2);
});

test('one that fails says so and frees its lane', async () => {
  const l = locks();
  for (let i = 0; i < 5; i++) await assert.rejects(lane('maps', async () => { throw new Error('down'); }, null, null, l), /down/);
  for (let i = 0; i < 5; i++) await assert.rejects(lane('maps', () => { throw new Error('at once'); }, 'x', null, l), /at once/);
  assert.equal(await lane('maps', async () => 7, null, null, l), 7);
  assert.equal(await lane('photos', async () => 8, null, null, null), 8, 'and without locks it just asks');
});

test('who came last goes first: that is where the drone is now', async () => {
  const l = locks(), order = [], go = (i) => lane('photos', async () => { order.push(i); await nap(4); }, `${i}`, null, l);
  await Promise.all(Array.from({ length: 8 }, (_, i) => go(i)));
  assert.deepEqual(order.slice(0, 2).sort(), [0, 7], 'the first one was on its way already');
  assert.deepEqual(order.slice(2), [6, 5, 4, 3, 2, 1]);
});

test('what somebody else is getting does not take up a second lane, and comes once they have it', async () => {
  const l = locks(), log = [];
  let now = 0, most = 0;
  // another thread of the browser is in the middle of getting the square that we want most
  let done; const other = l.request('photos here', () => new Promise((o) => { done = o; }));
  const all = ['there', 'over there', 'here'].map((name) => lane('photos', async () => { most = Math.max(most, ++now); log.push(name); await nap(3); now--; return name; }, name, null, l));
  await nap(20);
  assert.deepEqual(log.sort(), ['over there', 'there'], 'in the meantime the others are done');
  done(); await other;
  assert.deepEqual(await Promise.all(all), ['there', 'over there', 'here']);
  assert.ok(most <= 2);
});

test('what is asked for at the very moment the last one is done is not forgotten', async () => {
  const l = locks(), got = [];
  // every answer asks for the next thing right away, and some of them a few ticks later
  const chain = async (k, n) => { for (let i = 0; i < n; i++) { got.push(await lane('points', async () => `${k}${i}`, null, null, l)); for (let t = 0; t < i % 6; t++) await null; } };
  await Promise.race([Promise.all([chain('a', 60), chain('b', 61), chain('c', 62)]), nap(3000).then(() => { throw new Error(`stuck after ${got.length}`); })]);
  assert.equal(got.length, 183);
});

test('the closest goes first, and that is looked at again every time: the drone flies on', async () => {
  const l = locks(), order = []; let drone = 0;
  const all = [0, 10, 20, 30, 40].map((x) => lane('photos', async () => { order.push(x); await nap(4); if (order.length === 2) drone = 40; }, `at ${x}`, () => Math.abs(x - drone), l));
  await Promise.all(all);
  assert.deepEqual(order.slice(0, 2).sort((a, b) => a - b), [0, 10]);
  assert.deepEqual(order.slice(2), [40, 30, 20]);
});
