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

test('no more than two wait for the map services at the same time, and all get their answer', async () => {
  const l = locks();
  let now = 0, most = 0;
  const all = await Promise.all(Array.from({ length: 11 }, (_, i) => lane('maps', async () => { most = Math.max(most, ++now); await new Promise((o) => { setTimeout(o, 5); }); now--; return i; }, l)));
  assert.deepEqual(all, Array.from({ length: 11 }, (_, i) => i));
  assert.equal(most, 2);
});

test('one that fails says so and frees its lane', async () => {
  const l = locks();
  for (let i = 0; i < 5; i++) await assert.rejects(lane('maps', async () => { throw new Error('down'); }, l), /down/);
  assert.equal(await lane('maps', async () => 7, l), 7);
  assert.equal(await lane('photos', async () => 8, null), 8, 'and without locks it just asks');
});
