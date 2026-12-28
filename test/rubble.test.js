import test from 'node:test';
import assert from 'node:assert/strict';
import R from '@dimforge/rapier3d-simd-compat';
import { MADE, PLANS } from '../src/plans.js';
import { HEAVY, MOST, Rubble, STEP } from '../src/rubble.js';

await R.init();
/** A field with a slope on one side and a parked car in it. */
function field({ car = false, slope = 0 } = {}) {
  const n = 60, p = [], ix = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = (i - n / 2) * 3, z = (j - n / 2) * 3; p.push(x, Math.max(0, x) * slope + (car && Math.hypot(x, z) < 2 ? 1.5 : 0), z); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; ix.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
  const w = new Rubble(R);
  w.ground('field', new Float32Array(p), new Uint32Array(ix));
  w.world.step();
  return w;
}
const run = (w, seconds, each) => { for (let k = 0; k < seconds / STEP; k++) { w.pass(STEP * 1.0001); w.moved(); each?.(k * STEP); } };
const weigh = (w) => w.items.reduce((m, it) => m + (it && !it.ball ? it.body.mass() : 0), 0);

for (const [kind, plan] of Object.entries(PLANS)) test(`${plan.name} stands by itself and goes to sleep`, () => {
  const w = field(), { count } = w.build(kind, [0, 0, 0], 0.3), from = w.items.map((it) => it.body.translation());
  assert.equal(count, plan.blocks().length);
  run(w, 2);
  const off = Math.max(...w.items.map((it, i) => { const t = it.body.translation(); return Math.hypot(t.x - from[i].x, t.y - from[i].y, t.z - from[i].z); }));
  assert.ok(off < 0.12, `something moved ${off.toFixed(2)} m`);
  assert.deepEqual([w.all, w.down], [count, 0]);
  assert.ok(w.items.every((it) => it.body.isSleeping()), 'all of it sleeps');
  assert.ok(plan.blocks().every((b) => b.p[1] - b.s[1] / 2 > -1e-9 && Math.abs(b.p[0]) <= plan.pad[0] / 2 && Math.abs(b.p[2]) <= plan.pad[1] / 2), 'it fits on its concrete');
});

test('36 tons bring the tower down, 2 tons do not, and nothing gets lost', () => {
  for (const [r, least, most] of [[1, 300, 416], [0.38, 1, 120]]) {
    const w = field();
    w.build('tower', [0, 0, 0], 0);
    const kg = weigh(w);
    run(w, 1.2);
    w.ball([0.2, 5, 30], [0, 4, -34], r);
    let knocks = 0;
    run(w, 5, () => { knocks += w.hits.length / 5; w.hits = []; });
    assert.ok(w.down >= least && w.down <= most, `${w.down} of ${w.all} fell`);
    assert.ok(Math.abs(weigh(w) / kg - 1) < 0.02, 'the pieces weigh what the blocks did'); // they are cut a little smaller, so they do not wedge each other
    assert.ok(knocks > 20 && knocks < 20000, `${knocks} knocks to hear`);
  }
});

test('one push and all the dominoes fall, one after the other', () => {
  const w = field();
  w.build('dominoes', [0, 0, 0], 0);
  run(w, 1);
  const [a, b] = w.items.map((it) => it.body.translation()), l = Math.hypot(b.x - a.x, b.z - a.z);
  w.items[0].body.applyImpulseAtPoint({ x: (b.x - a.x) / l * 900, y: 0, z: (b.z - a.z) / l * 900 }, { x: a.x, y: a.y + 1.1, z: a.z }, true);
  run(w, 10);
  const half = w.down;
  run(w, 28);
  assert.ok(half > 20 && half < 90, `${half} after ten seconds`);
  assert.ok(w.down >= w.all - 2, `${w.down} of ${w.all}`);
});

test('it finds level ground by itself: around a car, off a slope, in front of what is there', () => {
  const far = (s, x, z) => Math.hypot(s.at[0] - x, s.at[2] - z);
  let w = field({ car: true }), s = w.find('tower', [0, 0, 0], [0, 20, 60]);
  assert.ok(far(s, 0, 0) > 4 && far(s, 0, 0) < 14 && s.off < 0.8, `next to the car, not on it: ${s.at}`);
  w = field({ slope: 0.9 });
  s = w.find('tower', [12, 11, 0], [-60, 30, 0]);
  assert.ok(s.at[0] < 3.1 && s.off < 1.5, `at the foot of the hill: ${s.at}, ${s.off}`);
  assert.equal(w.find('tower', [60, 54, 0], [80, 80, 0]), null, 'nothing level there');
  w = field();
  s = w.find('house', [0, 0, 0], [0, 20, 60]);
  w.build('house', s.at, s.turn);
  const t = w.find('tower', s.at, [0, 20, 60]);
  assert.ok(far(t, s.at[0], s.at[2]) > 10, 'a second one keeps its distance');
  assert.ok(far(w.find('tower', [0, 0, 2], [0, 5, 0]), 0, 0) > 11, 'and never on top of the one who builds it');
});

test('a lamp post under a building does not knock it over', () => {
  const w = field(), post = () => w.ground('post', new Float32Array([0.41, 0, 0.43, 0.5, 0, 0.43, 0.45, 5, 0.47, 0.45, 0, 0.5]), new Uint32Array([0, 1, 2, 1, 3, 2, 3, 0, 2]));
  post();
  w.world.step();
  for (const kind of ['dominoes', 'house', 'wall']) {
    w.build(kind, [0, 0, 0], 0.2);
    run(w, 3);
    assert.equal(w.down, 0, kind);
    post(); // Google sends the same place again in another detail
    run(w, 1);
    assert.equal(w.down, 0, `${kind}, after a new tile`);
    w.clear();
    assert.ok(!w.grounds.get('post').cut, 'it stands again when the building is gone');
  }
});

test('what a drone is made of lands on the ground and stays there', () => {
  const w = field(), parts = [[[0.066, 0.042, 0.142], 0.36], [[0.15, 0.012, 0.002], 0.8], [[0.011, 0.038, 0.014], 0.44], [[0.046, 0.003, 0.08], 0.5]];
  parts.forEach(([s, drag], i) => w.add({ p: [i, 150, 0], s, m: MADE.plastic, drag, tag: i + 1, w: [9, 4, 7] }));
  run(w, 22);
  for (const it of w.items) { const y = it.body.translation().y; assert.ok(y > -0.01 && y < 0.08, `lies at ${y}`); }
  w.whole();
  assert.equal(w.count, 0);
});

test('a drone that flies into a wall says how fast, and makes a hole', () => {
  const w = field();
  w.build('wall', [0, 0, 0], 0);
  run(w, 1);
  let z = 12, hit = 0;
  for (let k = 0; k < 200 && !hit; k++, z -= 16 * STEP) { w.fly([0.2, 2.2, z], [0, 0, -16]); w.pass(STEP * 1.0001); w.moved(); hit = w.crash; }
  assert.ok(Math.abs(hit - 16) < 0.5 && z > 0.3, `${hit} m/s at ${z}`);
  w.fly(null);
  run(w, 4);
  assert.ok(w.down > 8, `${w.down} blocks out of the wall`);
});

test('a ball on a cable hangs, and cut loose it falls', () => {
  const w = field();
  w.fly([0, 30, 0], [0, 0, 0]);
  const i = w.hang(1);
  run(w, 4);
  const y = () => w.items[i].body.translation().y;
  assert.ok(Math.abs(y() - (30 - 0.1 - 7 - 1)) < 0.3, `it hangs at ${y()}`);
  w.hang(0);
  run(w, 4);
  assert.ok(y() < 1.6);
});

test('it never holds more than it can, and is empty after sweeping up', () => {
  const w = field();
  let n = 0;
  while (!w.build('tower', [((n % 6) - 3) * 9, 0, (Math.floor(n / 6) - 2) * 9], 0).no) n++;
  assert.ok(n >= 6 && w.count <= MOST, `${n} towers, ${w.count} blocks`);
  w.clear();
  assert.deepEqual([w.count, w.all, w.down, w.log.length, w.pads.length, w.sites.length], [0, 0, 0, 0, 0, 0]);
  assert.equal(w.build('tower', [0, 0, 0], 0).count, 416);
  assert.ok(Math.abs(w.items[0].body.mass() - HEAVY[MADE.brick] * w.items[0].size.reduce((a, b) => a * b)) < 1);
});
