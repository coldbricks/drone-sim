// Where the screen sits that one holds in the headset.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { Between } from '../src/between.js';

const hand = (x, there = true) => ({ there, p: new Vector3(x, 1, -0.4) }), side = new Vector3(1, 0, 0), DT = 1 / 90;

test('in the middle between both hands, on the only one there is, and it follows them at once', () => {
  const b = new Between();
  assert.ok(b.tick(hand(-0.2), hand(0.2), side, DT));
  assert.ok(Math.abs(b.at.x) < 1e-9);
  b.tick(hand(-0.1), hand(0.3), side, DT);
  assert.ok(Math.abs(b.at.x - 0.1) < 1e-9, 'no lag');
  assert.ok(!b.tick(hand(0, false), hand(0, false), side, DT));
  b.tick(hand(0, false), hand(0.4), side, DT);
  assert.ok(Math.abs(b.at.x - 0.4) < 1e-9, 'nobody saw it before, so there is nothing to glide from');
});

test('it never jumps: not when the hands move apart, and not when one is out of sight for a moment', () => {
  const b = new Between();
  let x = null, most = 0;
  const see = (l, r) => { b.tick(l, r, side, DT); if (x !== null) most = Math.max(most, Math.abs(b.at.x - x)); x = b.at.x; };
  for (let i = 0; i < 40; i++) see(hand(-0.28), hand(0.28));
  for (const wide of [0.59, 0.61, 0.59, 0.67, 0.66, 0.65, 0.59, 0.57]) for (let i = 0; i < 8; i++) see(hand(-wide / 2), hand(wide / 2));
  for (let i = 0; i < 60; i++) see(hand(-0.25, i % 20 !== 10), hand(0.25));
  assert.ok(most < 0.05, `${most} m from one picture to the next`);
  for (let i = 0; i < 60; i++) see(hand(-0.25), hand(0.25));
  assert.ok(Math.abs(x) < 1e-3, 'and in the end it is where it belongs');
});
