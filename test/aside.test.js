import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Matrix4, Vector3, Vector4 } from 'three';
import { Aside, stood, struck } from '../src/aside.js';
import { PAD0, SITES, slot } from '../src/blocks.js';

const close = (a, b, e = 1e-5) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < e, `${a} and not ${b}`));
/** A shelf that draws nothing, and remembers what it was told. */
function shelf() {
  const data = (n) => ({ image: { data: new Float32Array(n * (PAD0 + SITES)) } }), all = (f) => ({ value: Array.from({ length: SITES }, f) });
  return { look: data(16), newer: data(8), older: data(8), kins: new Map(), join(first, n, kin) { this.kins.set(first, kin); }, uniforms: { sites: all(() => new Vector4()), births: all(() => new Vector4()), paints: all(() => 0), veiled: all(() => 0), eyeAt: { value: new Vector3() }, clock: { value: 0 } }, runs: [], hides: null,
    add(first, n) { this.runs.push([first, n]); }, drop(first) { this.runs = this.runs.filter((r) => r[0] !== first); }, clear() { this.runs = []; }, sorted(hide = null) { this.hides = hide && Uint8Array.from(hide); }, goods: { look() {} } };
}
/** A wall of n boxes, a meter each, in a row. gone: which of them are not there anymore. */
function wall(at, n, gone = []) {
  const look = new Float32Array(16 * n), pose = new Float32Array(8 * n);
  for (let i = 0; i < n; i++) { look.set([1, 1, 1, 0, i, 0.5, 0, 0, 0, 0, 0, 1], 16 * i); pose.set([at[0] + i, at[1] + 0.5, at[2], gone.includes(i) ? 1 : 0, 0, 0, 0, 1], 8 * i); }
  return { id: at[0], item: { at, size: n, tall: 1 }, look, pose, site: [...at, 0] };
}

test('a line stops at the closest box, also at one that lies askew, and not at one that is gone', () => {
  const L = new Float32Array(48), P = new Float32Array(24), q = Math.SQRT1_2;
  for (let i = 0; i < 3; i++) L.set([4, 1, 2], 16 * i);
  P.set([10, 0, 0, 1, 0, 0, 0, 1], 0); // gone
  P.set([20, 0, 0, 0, 0, q, 0, q], 8); // a quarter turn around the upright axis
  P.set([40, 0, 0, 0, 0, 0, 0, 1], 16);
  assert.ok(Math.abs(struck(P, L, 0, 3, [0, 0, 0], [1, 0, 0], 100) - 19) < 1e-4); // two meters thick from there
  assert.ok(Math.abs(struck(P, L, 2, 3, [0, 0, 0], [1, 0, 0], 100) - 38) < 1e-4);
  assert.equal(struck(P, L, 0, 3, [0, 0.6, 0], [1, 0, 0], 100), 100);
  assert.equal(struck(P, L, 0, 3, [0, 0, 1.8], [1, 0, 0], 15), 15);
  assert.ok(struck(P, L, 0, 3, [0, 0, 1.8], [1, 0, 0], 100) < 20, 'turned it is four meters wide');
});

test('as long as it is whole every piece stands where the plan says, whichever way the building is turned', () => {
  const look = new Float32Array(16);
  look.set([1, 2, 3, 0, 5, 1, 0, 0, 0, 0, 0, 1]);
  close([...stood(look, [100, 50, 200], 0)], [105, 51, 200, 0, 0, 0, 0, 1]);
  const B = stood(look, [100, 50, 200], Math.PI / 2);
  close([...B.subarray(0, 4)], [100, 51, 195, 0], 1e-4);
  close([...B.subarray(4)], [0, Math.SQRT1_2, 0, Math.SQRT1_2]);
});

test('what lies there is kept, what is gone is not, and nobody takes the place of another', () => {
  const s = shelf(), a = new Aside([s]), one = a.put(wall([0, 0, 0], 10, [3, 4])), two = a.put(wall([50, 0, 0], 7)), three = a.put(wall([90, 0, 0], 5));
  assert.deepEqual([one.n, two.n, three.n, a.size, a.pieces], [8, 7, 5, 3, 20]);
  for (const [r, o] of [[one, two], [two, three]]) assert.ok(r.first + r.n <= o.first && r.slot !== o.slot);
  assert.ok(one.first >= 2);
  assert.equal(s.look.image.data[16 * two.first + 12], slot(two.slot));
  close([...s.newer.image.data.subarray(8 * two.first, 8 * two.first + 3)], [50, 0.5, 0]);
  const v = a.version;
  a.drop(two);
  assert.ok(a.version > v && a.size === 2 && s.runs.length === 2);
  assert.equal(a.put(wall([200, 0, 0], 6)).first, two.first, 'the hole is used again');
  a.clear();
  assert.deepEqual([a.size, s.runs.length], [0, 0]);
});

test('when one shelf is full it goes onto the next, and when all are full it says so', () => {
  const a = new Aside([shelf(), shelf()]), big = Math.floor(PAD0 * 0.7), first = a.put(wall([0, 0, 0], big)), second = a.put(wall([0, 0, 50], big));
  assert.ok(first.on !== second.on);
  assert.equal(a.put(wall([0, 0, 90], big)), null);
  assert.ok(a.put(wall([0, 0, 90], 100)));
});

test('it knows what one aims at and what is close', () => {
  const a = new Aside([shelf()]), near = a.put(wall([10, 0, -2], 3)), far = a.put(wall([40, 0, 0], 3));
  assert.equal(a.hit([0, 0.5, 0], [1, 0, 0], 500).r, far);
  assert.ok(Math.abs(a.hit([0, 0.5, 0], [1, 0, 0], 500).far - 39.5) < 1e-4);
  assert.equal(a.hit([0, 0.5, -2], [1, 0, 0], 500).r, near);
  assert.equal(a.hit([0, 0.5, 0], [1, 0, 0], 30), null);
  assert.equal(a.hit([0, 0.5, 0], [-1, 0, 0], 500), null);
  assert.deepEqual(a.near(12, 0, 5), [near]);
  assert.deepEqual(a.near(25, 0, 100), [near, far].sort((p, q) => Math.hypot(p.item.at[0] - 25, p.item.at[2]) - Math.hypot(q.item.at[0] - 25, q.item.at[2])));
});

test('what is behind one is not drawn, and is again as soon as one turns around', () => {
  const s = shelf(), a = new Aside([s]), front = a.put(wall([0, 0, -60], 4)), back = a.put(wall([0, 0, 60], 4)), camera = new PerspectiveCamera(50, 16 / 9, 0.1, 900), view = { camera, frame: new Matrix4() };
  a.tick(new Vector3(0, 2, 0), 1, 0.001, view);
  assert.deepEqual([front.shown, back.shown, s.hides[front.first], s.hides[back.first]], [true, false, 0, 1]);
  camera.rotation.y = Math.PI;
  a.tick(new Vector3(0, 2, 0), 1, 0.001, view);
  assert.deepEqual([front.shown, back.shown], [false, true]);
  a.tick(new Vector3(0, 2, 0), 1, 0.001, null);
  assert.deepEqual([front.shown, back.shown], [true, true]);
});

test('posts that are bent stay bent when they lie aside', () => {
  const b = shelf(), a = new Aside([b]), w = wall([0, 0, 0], 4, [1]), kin = new Float32Array(16);
  kin.set([0, 0, 1, 0.3, /* 1 */ 3, 1, 1, 0.3, /* 2 */ 4, 2, 1, 0.3, /* 3 */ 0, 3, 1, 0.3]);
  const r = a.put({ ...w, kin });
  assert.equal(r.n, 3, 'the one that is gone is not kept');
  assert.deepEqual([...b.kins.get(r.first)].map((v) => +v.toFixed(1)), [0, 0, 1, 0.3, 3, 0, 1, 0.3, 0, 2, 1, 0.3], 'number two lost the one below, and the others know each other by their new numbers');
  assert.equal(r.kin, kin, 'the whole list goes back into the physics with it');
  a.put(wall([40, 0, 0], 2));
  assert.equal(b.kins.get(5), null);
});
