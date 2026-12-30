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

test('everything on the hands goes away with one press, and comes back with the next', () => {
  const m = memory(), w = new Wishes(m);
  assert.ok(w.tags);
  w.untag();
  assert.deepEqual([w.tags, w.get('labels'), w.get('screen')], [false, 0, 0]);
  assert.ok(!new Wishes(m).tags, 'the next time, too');
  w.untag();
  assert.deepEqual([w.tags, w.get('labels'), w.get('screen')], [true, 1, 1]);
  w.next('screen'); // only one of the two is there: still something to switch off
  assert.ok(w.tags);
  w.untag();
  assert.ok(!w.tags);
});

test('the picture: as it is unless somebody wants it otherwise, step by step to the ends, and back without touching the rest', () => {
  const w = new Wishes(memory());
  assert.deepEqual(['haze', 'bright', 'color', 'sharp'].map((k) => w.get(k)), [1, 1, 1, -1]);
  for (let i = 0; i < 9; i++) w.step('haze', -1);
  assert.equal(w.get('haze'), 0);
  for (let i = 0; i < 9; i++) w.step('haze', 1);
  assert.equal(w.said('haze'), 'A LOT');
  w.next('far');
  const far = w.get('far');
  w.reset(['haze']);
  assert.deepEqual([w.get('haze'), w.get('far')], [1, far]);
});
