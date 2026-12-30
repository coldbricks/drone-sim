import test from 'node:test';
import assert from 'node:assert/strict';
import { KNOBS, MOST, Mixer, gain } from '../src/mixer.js';

const store = (had) => { const m = new Map(had ? [['drone_mixer', had]] : []); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; };

test('every knob begins at 100 percent, and that is as loud as it always was', () => {
  const x = new Mixer(store());
  assert.ok(x.usual);
  for (const k of Object.keys(KNOBS)) { assert.equal(x.get(k), 1); assert.equal(x.gain(k), 1); assert.equal(x.said(k), '100%'); }
});

test('off is off, half sounds like half, and nothing gets louder than it may', () => {
  assert.equal(gain(0), 0);
  assert.ok(gain(0.5) > 0.25 && gain(0.5) < 0.4);
  const x = new Mixer(store());
  x.set('motor', 9);
  assert.equal(x.get('motor'), MOST);
  x.set('motor', -3);
  assert.equal(x.gain('motor'), 0);
  assert.equal(x.said('motor'), 'OFF');
});

test('it is still turned down the next time', () => {
  const keep = store(), x = new Mixer(keep), told = [];
  x.turned = (k) => told.push(k);
  x.step('tower', -3);
  x.mute('pilots');
  x.set('pilots', 0); // nothing new
  assert.deepEqual(told, ['tower', 'pilots']);
  const next = new Mixer(keep);
  assert.equal(next.get('tower'), 0.7);
  assert.equal(next.get('pilots'), 0);
  next.mute('pilots');
  assert.equal(next.get('pilots'), 1);
  next.reset();
  assert.ok(new Mixer(keep).usual);
});

test('what the browser kept may be nonsense, or not there at all', () => {
  assert.ok(new Mixer(store('{"motor":"loud","world":null}')).usual);
  assert.ok(new Mixer(store('no json')).usual);
  assert.ok(new Mixer(store('null')).usual);
  assert.equal(new Mixer(store('{"world":7,"gone":3}')).get('world'), MOST);
  const x = new Mixer({ getItem() { throw new Error('closed'); }, setItem() { throw new Error('closed'); } });
  x.set('world', 0.4);
  assert.equal(x.get('world'), 0.4);
});
