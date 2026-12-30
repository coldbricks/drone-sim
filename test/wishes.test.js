// What one likes in the headset stays that way, and nonsense in the browser's memory does no harm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { WISHES, Wishes } from '../src/wishes.js';

const memory = (had = {}) => ({ had, getItem: (k) => had[k] ?? null, setItem(k, v) { had[k] = v; } });

test('every tile goes around once, and it is still so the next time', () => {
  const m = memory(), w = new Wishes(m);
  assert.ok(w.usual);
  for (const k of Object.keys(WISHES)) {
    const was = w.said(k), seen = new Set();
    for (let i = 0; i < WISHES[k].steps.length; i++) { seen.add(w.said(k)); w.next(k); }
    assert.equal(seen.size, WISHES[k].steps.length); assert.equal(w.said(k), was);
  }
  w.next('far'); w.next('depth');
  assert.ok(!w.usual);
  const again = new Wishes(m);
  assert.equal(again.get('far'), w.get('far')); assert.equal(again.said('depth'), w.said('depth'));
  again.reset();
  assert.ok(new Wishes(m).usual);
});

test('nonsense in the memory, or no memory at all, is as usual', () => {
  for (const x of ['{', 'null', '{"far":99,"size":-1,"depth":"x","screen":1.5}']) assert.ok(new Wishes(memory({ drone_vr_view: x })).usual, x);
  assert.ok(new Wishes(null).usual);
  assert.ok(new Wishes({ getItem() { throw new Error('forbidden'); }, setItem() { throw new Error('forbidden'); } }).usual);
});
