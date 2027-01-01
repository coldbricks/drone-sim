import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry, InstancedBufferGeometry, InstancedMesh, Mesh, MeshBasicMaterial } from 'three';
import { shown, sparing } from '../src/sparing.js';

const count = (object, n = 10, material = object.material) => { const seen = [], r = sparing({ renderBufferDirect: (...a) => seen.push(a) }); for (let k = 0; k < n; k++) r.renderBufferDirect(null, null, object.geometry, material, object, null); return seen.length; };

test('what has something in it is always drawn', () => {
  const m = new MeshBasicMaterial(), many = new InstancedMesh(new BoxGeometry(), m, 4), g = new InstancedBufferGeometry();
  g.instanceCount = 2;
  assert.equal(count(new Mesh(new BoxGeometry(), m)), 10);
  assert.equal(count(many), 10);
  assert.equal(count(new Mesh(g, m)), 10);
});

test('what has nothing in it is drawn three times, for its program, and then no more', () => {
  const m = new MeshBasicMaterial(), many = new InstancedMesh(new BoxGeometry(), m, 4), g = new InstancedBufferGeometry(), short = new Mesh(new BoxGeometry(), m);
  many.count = 0;
  g.instanceCount = 0;
  short.geometry.setDrawRange(0, 0);
  for (const o of [many, new Mesh(g, m), short]) assert.equal(count(o), 3);
});

test('it comes back at once, and every material gets its first three', () => {
  const a = new MeshBasicMaterial(), b = new MeshBasicMaterial(), o = new InstancedMesh(new BoxGeometry(), a, 4), seen = [], r = sparing({ renderBufferDirect: (...x) => seen.push(x[3]) }), go = (m, n) => { for (let k = 0; k < n; k++) r.renderBufferDirect(null, null, o.geometry, m, o, null); };
  o.count = 0;
  go(a, 5);
  go(b, 5);
  assert.deepEqual([seen.filter((x) => x === a).length, seen.filter((x) => x === b).length], [3, 3]);
  o.count = 1;
  go(a, 2);
  assert.equal(seen.length, 8);
});

test('a list of nobody leaves the picture after a moment, and is there again with the first one', () => {
  const l = { n: 0, meshes: [{ visible: true }] }, on = () => { shown(l); return l.meshes[0].visible; };
  assert.deepEqual(Array.from({ length: 8 }, on), [true, true, true, true, true, false, false, false]);
  l.n = 1;
  assert.equal(on(), true);
  l.n = 0;
  assert.equal(on(), false);
});
