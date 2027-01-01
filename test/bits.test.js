// Splinters and crumbs: how many there are, and how little the graphics card gets to do for them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bits } from '../src/dust.js';

const make = () => new Bits({ dress() {}, uniforms: {} }, { uniforms: {} });
const some = (bits, n, big) => bits.send(Array.from({ length: n }, (_, i) => ({ p: [i, 5, 0], v: [0, 0, 0], big, flat: 1, made: 1, floor: 0 })), 1);

test('a lump has 26 corners, and all its 48 triangles', () => {
  const g = make().lumps.mesh.geometry;
  assert.equal(g.attributes.position.count, 26);
  assert.equal(g.index.count, 48 * 3);
  const p = g.attributes.position, c = new Set(Array.from({ length: 26 }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i)].join()));
  assert.equal(c.size, 26);
  const mid = (k) => [0, 1, 2].map((a) => [0, 1, 2].reduce((s, v) => s + p.getComponent(g.index.getX(3 * k + v), a), 0) / 3);
  for (let k = 0; k < 48; k++) assert.ok(Math.max(...mid(k).map(Math.abs)) === 1, 'every triangle lies in a side of the box');
});

test('with a headset on there are half as many, and without it all of them again', () => {
  const b = make();
  some(b, 20000, 0.3);
  assert.equal(b.lumps.count, 12000);
  b.few = true;
  assert.equal(b.lumps.count, 6000);
  some(b, 9000, 0.3);
  assert.equal(b.lumps.count, 6000);
  assert.ok(b.lumps.next < 6000);
  b.few = false;
  some(b, 9000, 0.3);
  assert.ok(b.lumps.count > 6000);
  b.clear();
  assert.equal(b.count, 0);
});
