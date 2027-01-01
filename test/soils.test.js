import assert from 'node:assert/strict';
import test from 'node:test';
import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera } from 'three';
import { net } from '../src/bare.js';
import { Room, Soils, coarse } from '../src/soils.js';
import { Still } from '../src/still.js';

/** A graphics card that only keeps what it is given. */
function card() {
  const bound = {}, gl = { COPY_WRITE_BUFFER: 1, COPY_READ_BUFFER: 2, DYNAMIC_DRAW: 3, FLOAT: 4, UNSIGNED_INT: 5, sent: 0, createBuffer: () => ({ bytes: null }), deleteBuffer(b) { b.bytes = null; }, bindBuffer(to, b) { if (b) { b.first ??= to; assert.ok(to !== 6 || b.first === 6, 'triangles from the first moment on'); } bound[to] = b; },
    ELEMENT_ARRAY_BUFFER: 6, VERTEX_ARRAY_BINDING: 7, vao: 'three', getParameter: () => gl.vao, createVertexArray: () => 'ours', bindVertexArray(v) { gl.vao = v; }, deleteVertexArray() { assert.equal(gl.vao, 'three'); },
    bufferData(to, size) { bound[to].bytes = new Uint8Array(size); }, bufferSubData(to, at, a) { assert.ok(at + a.byteLength <= bound[to].bytes.length, 'past the end'); bound[to].bytes.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), at); gl.sent += a.byteLength; },
    copyBufferSubData(from, to, a, b, size) { bound[to].bytes.set(bound[from].bytes.subarray(a, a + size), b); } };
  return { gl, renderer: { getContext: () => gl, info: { render: { frame: 0 } } } };
}
const soil = () => Object.assign(new MeshBasicMaterial(), { soil: true });
/** A flat square somewhere, two triangles. */
function square(x, z, material, r = 2, whole = true) {
  const g = new BufferGeometry(), at = [x - r, 0, z - r, x + r, 0, z - r, x - r, 0, z + r, x + r, 0, z + r];
  g.setAttribute('position', new BufferAttribute(Float32Array.from(at), 3));
  g.setAttribute('kind', new BufferAttribute(new Float32Array(4).fill(x), 1));
  if (whole) g.setIndex(new BufferAttribute(new Uint32Array([0, 2, 1, 1, 2, 3]), 1));
  return new Mesh(g, material);
}
/** Everything that would be drawn: the corners of every triangle, as the card finds them. */
function drawn(soils, renderer, camera) {
  const out = [];
  renderer.info.render.frame++;
  soils.things.updateMatrixWorld();
  for (const { geometry: g } of soils.patches) if (g.index) assert.ok(g.attributes.cover && g.boundingSphere.radius === Infinity); // all there before three.js connects them
  for (const p of soils.patches) {
    p.onBeforeRender(renderer, null, camera);
    const at = new Float32Array(p.geometry.attributes.position.buffer.bytes.buffer), lines = new Uint32Array(p.geometry.index.buffer.bytes.buffer);
    for (let k = 0; k < p._multiDrawCount; k++) out.push([...lines.subarray(p._multiDrawStarts[k] / 4, p._multiDrawStarts[k] / 4 + p._multiDrawCounts[k])].map((i) => [...at.subarray(3 * i, 3 * i + 3)].join()).join(' '));
  }
  return out;
}
const from = (x, y, z) => { const c = new PerspectiveCamera(90, 1, 0.1, 1000); c.position.set(x, y, z); c.lookAt(x, 0, z - 0.01); c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert(); return c; };

test('free stretches grow together again, whoever goes first', () => {
  const r = new Room(100), at = [30, 20, 50].map((n) => r.take(n));
  assert.deepEqual([at, r.take(1)], [[0, 30, 50], -1]);
  r.give(30, 20);
  assert.equal(r.take(21), -1);
  r.give(0, 30);
  assert.deepEqual(r.free, [[0, 50]]);
  r.give(50, 50);
  assert.deepEqual(r.free, [[0, 100]]);
  r.grow(140);
  assert.deepEqual(r.free, [[0, 140]]);
  assert.deepEqual([r.take(140), r.free], [0, []]);
});

test('each of them is drawn just as it is, all that wear the same soil in one call', () => {
  const { renderer } = card(), things = new Still(), soils = things.gather = new Soils(renderer, things, [8, 12]), [a, b] = [soil(), soil()], list = [square(0, 0, a), square(10, 0, a, 2, false), square(-10, 0, b), square(0, 20, a)], other = new Mesh(new BufferGeometry(), new MeshBasicMaterial());
  things.add(...list, other);
  assert.deepEqual([soils.size, soils.patches.length, things.children.includes(list[0]), other.layers.mask], [4, 2, true, 1]);
  assert.ok(list.every((m) => m.layers.mask === 0), 'or it would be there twice');
  const eye = from(0, 100, 0), all = drawn(soils, renderer, eye);
  assert.equal(all.length, 4);
  assert.ok(all.includes('-2,0,-2 -2,0,2 2,0,-2 2,0,-2 -2,0,2 2,0,2') && all.includes('8,0,-2 12,0,-2 8,0,2 12,0,2'), all.join('\n'));
  things.remove(list[2]);
  assert.deepEqual([soils.patches.length, things.children.filter((m) => m.isBatchedMesh).length, list[2].layers.mask], [1, 1, 1]);
  assert.equal(drawn(soils, renderer, eye).length, 3);
});

test('what nobody sees is not drawn, and what is hidden has not even gone to the card', () => {
  const { gl, renderer } = card(), things = new Still(), soils = things.gather = new Soils(renderer, things, [100, 200]), m = soil(), [near, far] = [square(0, 0, m), square(500, 0, m)], eye = from(0, 50, 0);
  near.visible = false;
  things.add(near, far);
  assert.equal(drawn(soils, renderer, eye).length, 0);
  const one = gl.sent;
  near.visible = true;
  near.geometry.attributes.position.array[1] = -7; // until it is seen for the first time nobody has to say that something changed
  assert.match(drawn(soils, renderer, eye)[0], /^-2,-7,-2 /);
  assert.ok(gl.sent > one);
  const two = gl.sent;
  drawn(soils, renderer, eye);
  assert.equal(gl.sent, two, 'nothing changed');
  near.geometry.attributes.position.array[1] = -9;
  near.geometry.attributes.position.needsUpdate = true;
  assert.match(drawn(soils, renderer, eye)[0], /^-2,-9,-2 /);
  assert.equal(gl.sent - two, 4 * 12, 'and only that');
  near.geometry.computeVertexNormals(); // it has none until then
  drawn(soils, renderer, eye);
  assert.equal(gl.sent - two, 2 * 4 * 12);
  near.geometry.setAttribute('normal', new BufferAttribute(new Float32Array(12), 3));
  drawn(soils, renderer, eye);
  assert.equal(gl.sent - two, 3 * 4 * 12, 'others, also when nobody ever changed them');
  assert.match(drawn(soils, renderer, from(500, 50, 0))[0], /^498,0,-2 /);
});

test('when there is no room everything moves, and the place of one that goes is used again', () => {
  const { renderer } = card(), things = new Still(), soils = things.gather = new Soils(renderer, things, [8, 12]), m = soil(), eye = from(0, 200, 0), list = Array.from({ length: 30 }, (_, i) => square(5 * i - 75, 0, m));
  for (const s of list) { things.add(s); drawn(soils, renderer, eye); }
  const all = drawn(soils, renderer, eye);
  assert.equal(new Set(all).size, 30);
  const [{ geometry }] = soils.patches, size = geometry.attributes.position.count;
  assert.equal(geometry.index.buffer.first, 6);
  for (let k = 0; k < 40; k++) { const s = list.shift(); things.remove(s); s.geometry.dispose(); list.push(square(5 * k - 75, 30, m)); things.add(list.at(-1)); assert.equal(drawn(soils, renderer, eye).length, 30); }
  assert.equal(geometry.attributes.position.count, size);
});

test('the closest is drawn first', () => {
  const { renderer } = card(), things = new Still(), soils = things.gather = new Soils(renderer, things, [100, 200]), m = soil();
  things.add(square(0, -60, m), square(0, -5, m), square(0, -30, m));
  const c = new PerspectiveCamera(90, 1, 0.1, 1000);
  c.position.set(0, 2, 0);
  c.updateMatrixWorld();
  c.matrixWorldInverse.copy(c.matrixWorld).invert();
  assert.deepEqual(drawn(soils, renderer, c).map((t) => Number(t.split(',')[2].split(' ')[0])), [-7, -32, -62]);
});

/** A yard: a net of corners half a meter apart. high(x, z): how high the ground is. */
function yard(n, high = () => 0, step = 0.5) {
  const at = new Float32Array(3 * n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) at.set([i * step, high(i * step, j * step), j * step], 3 * (j * n + i));
  return { at, index: net(n, n) };
}
const area = (at, index) => { let sum = 0, turned = 0; for (let o = 0; o < index.length; o += 3) { const [a, b, c] = [0, 1, 2].map((k) => 3 * index[o + k]), y = (at[b + 2] - at[a + 2]) * (at[c] - at[a]) - (at[b] - at[a]) * (at[c + 2] - at[a + 2]); sum += y / 2; if (y < 0) turned++; } return { sum, turned }; };

test('from far away a yard has a few triangles instead of thousands, without a hole in it', () => {
  const { at, index } = yard(129), all = area(at, index);
  for (const [cell, less] of [[1, 3.8], [2, 15], [4, 58]]) {
    const few = coarse(at, null, index, cell), now = area(at, few);
    assert.ok(few.length < index.length / less, `${cell} m: ${few.length / 3} triangles of ${index.length / 3}`);
    assert.equal(now.turned, 0);
    assert.ok(now.sum > all.sum * (1 - 2.2 * cell / 64) && now.sum <= all.sum * 1.001, `${now.sum} of ${all.sum} square meters`); // only its edge moves in a little
  }
});

test('a crater in it is still a crater, and when it gets deeper the coarse one does, too', () => {
  const bowl = (x, z) => -3 * Math.max(0, 1 - Math.hypot(x - 20, z - 20) / 7), { at, index } = yard(81, bowl), few = coarse(at, null, index, 2), used = new Set(few);
  assert.ok(Math.min(...[...used].map((i) => at[3 * i + 1])) < -2);
  assert.equal(area(at, few).turned, 0);
  assert.ok([...used].every((i) => i < at.length / 3));
});

test('the farther away the fewer triangles, and up close all of them again', () => {
  const { renderer } = card(), things = new Still(), soils = things.gather = new Soils(renderer, things, [100000, 400000]), { at, index } = yard(101), g = new BufferGeometry(), m = soil(), now = performance.now.bind(performance);
  g.setAttribute('position', new BufferAttribute(at, 3));
  g.setAttribute('kind', new BufferAttribute(new Float32Array(at.length / 3), 1));
  g.setIndex(new BufferAttribute(index, 1));
  things.add(new Mesh(g, m), square(20, 20, m));
  let time = 1000;
  performance.now = () => time;
  try {
    const count = (high) => { time += 1000; drawn(soils, renderer, from(25, high, 25)); drawn(soils, renderer, from(25, high, 25)); const [p] = soils.patches; return [...p._multiDrawCounts.slice(0, p._multiDrawCount)].sort((a, b) => b - a); };
    const [near, mid, far, back] = [60, 300, 700, 60].map(count);
    assert.deepEqual([near[0], near.at(-1), back[0]], [index.length, 6, index.length]);
    assert.ok(mid[0] < index.length / 3.5 && far[0] < mid[0] / 3, `${near} ${mid} ${far}`);
    assert.equal(far.at(-1), 6, 'a small one stays as it is');
  } finally { performance.now = now; }
});
