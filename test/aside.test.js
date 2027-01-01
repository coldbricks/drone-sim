import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Matrix4, Vector3, Vector4 } from 'three';
import { Aside, onTop, stood, struck } from '../src/aside.js';
import { PAD0, SITES, slot } from '../src/blocks.js';

const close = (a, b, e = 1e-5) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < e, `${a} and not ${b}`));
/** A shelf that draws nothing, and remembers what it was told. */
function shelf() {
  const data = (n) => ({ image: { data: new Float32Array(n * (PAD0 + SITES)) } }), all = (f) => ({ value: Array.from({ length: SITES }, f) });
  return { look: data(16), newer: Object.assign(data(8), { clearUpdateRanges() {}, addUpdateRange() {} }), older: data(8), kins: new Map(), join(first, n, kin) { this.kins.set(first, kin); }, uniforms: { sites: all(() => new Vector4()), births: all(() => new Vector4()), paints: all(() => 0), veiled: all(() => 0), eyeAt: { value: new Vector3() }, clock: { value: 0 } }, runs: [], hides: null,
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

/** A house that fell down: n slabs, five lie on top of each other everywhere, and one of them still stands. */
function heap(n, wide = 6) {
  const look = new Float32Array(16 * n), pose = new Float32Array(8 * n);
  for (let i = 0; i < n; i++) {
    const k = i % 5, m = Math.floor(i / 5), x = (m % (2 * wide)) - wide + 0.5, z = Math.floor(m / (2 * wide)) - wide + 0.5;
    look.set([1.1, 0.3, 1.1, 1, 0, 40, 0, 0, 0, 0, 0, 1], 16 * i);
    pose.set([x, 0.15 + 0.3 * k, z, 0.3, 0, 0, 0, 1], 8 * i);
  }
  return { look, pose, at: [0, 0, 0] };
}

test('of a heap only what one can see is drawn: the top, the slope at its edge, and what still stands', () => {
  const { look, pose, at } = heap(720), all = Array.from({ length: 720 }, (_, i) => i), some = onTop(look, pose, all, { at }), deep = (i) => 4 - (i % 5), edge = (i) => Math.max(Math.abs(pose[8 * i]), Math.abs(pose[8 * i + 2])) > 5;
  assert.ok(some.length < 520 && some.length > 300, `${some.length}`);
  for (const i of all) if (deep(i) < 2 || edge(i)) assert.ok(some.includes(i), `${i} is missing`); else if (deep(i) > 2) assert.ok(!some.includes(i), `${i} is hidden`);
  for (let i = 0; i < 720; i++) look[16 * i + 5] = pose[8 * i + 1], look[16 * i + 4] = pose[8 * i], look[16 * i + 6] = pose[8 * i + 2];
  assert.equal(onTop(look, pose, all, { at }).length, 720, 'nothing of it fell, so one can look into it');
  assert.equal(onTop(look, pose, all.slice(0, 100), { at }).length, 100, 'a few pieces are not worth it');
});

test('something lies on a floor with a ceiling above it: that stays', () => {
  const { look, pose, at } = heap(720);
  for (let i = 0; i < 720; i++) if (i % 5 === 4) pose[8 * i + 1] = 7;
  const some = onTop(look, pose, Array.from({ length: 720 }, (_, i) => i), { at });
  assert.ok(some.filter((i) => i % 5 === 3).length === 144, 'one sees it from the side');
});

test('when there is no room left at all, the farthest ruin keeps its large pieces, and never goes', () => {
  const a = new Aside([shelf()]), put = (x, n) => { const h = heap(n, Math.ceil(Math.sqrt(n / 20))); for (let i = 0; i < n; i++) { h.pose[8 * i] += x; h.look[16 * i] = 0.5 + (i % 7) / 5; } return a.put({ id: x, item: { at: [x, 0, 0], size: 20, tall: 4 }, look: h.look, pose: h.pose, site: [x, 0, 0, 0], down: n }); }, one = put(0, 2000), two = put(500, 2000), n = two.n;
  assert.ok(a.squeeze([0, 0, 0]));
  const left = a.list.find((r) => r.id === 500);
  assert.ok(left.few && left.n <= Math.max(100, 0.2 * 2000) && left.n < n && a.list.includes(one) && left.pose.length === 8 * 2000, 'the physics gets all of it when somebody comes back');
  assert.ok(a.squeeze([0, 0, 0]) && !a.squeeze([0, 0, 0]), 'then the next one, and then there is none left');
  assert.equal(a.size, 2);
});

test('one more shelf is made before the last one is full', async () => {
  const a = new Aside([shelf()]);
  let n = 0;
  a.more = () => { n++; if (a.shelves.length < 3) a.open(shelf()); };
  a.put(wall([0, 0, 0], 10));
  await new Promise((ok) => { setTimeout(ok, 5); });
  assert.deepEqual([n, a.shelves.length], [1, 2]);
  const big = Math.floor(PAD0 * 0.9);
  assert.ok(a.put(wall([0, 0, 50], big)).on !== a.list[0].on || a.list.length === 2);
});

test('it knows when only the number of things is the limit: then it does not help when they get smaller', () => {
  const a = new Aside([shelf(), shelf()]);
  for (let i = 0; i < 2 * SITES; i++) { assert.ok(!a.crowded, `${i} of them`); assert.ok(a.put(wall([20 * i, 0, 0], 5))); }
  assert.ok(a.crowded);
  assert.equal(a.put(wall([-50, 0, 0], 5)), null);
  a.drop(a.list[3]);
  assert.ok(!a.crowded && a.put(wall([-50, 0, 0], 5)));
  const b = new Aside([shelf()]);
  b.put(wall([0, 0, 0], Math.floor(PAD0 * 0.9)));
  assert.ok(!b.crowded && !b.put(wall([0, 0, 50], Math.floor(PAD0 * 0.5))), 'full of pieces, and not of things');
});
