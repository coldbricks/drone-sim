// What the propellers do to the air below.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BODIES, G, RHO } from '../src/newton.js';
import { LIFTS, kick, still, stirs, wash } from '../src/wash.js';

const near = (a, b, d) => assert.ok(Math.abs(a - b) < d, `${a}, not ${b}`), one = (id, more = {}) => wash({ kind: { id }, yaw: 0, lean: { pitch: 0, roll: 0 }, power: 1, ...more });

test('a drone that hovers pushes down as much air as it weighs', () => {
  for (const [id, b] of Object.entries(BODIES)) if (!b.wings) {
    const w = one(id);
    near(w.push, b.kg * G, 1e-6);
    assert.deepEqual(w.way.map((x) => Math.round(1e6 * x) + 0), [0, -1e6, 0]);
    near(RHO * Math.PI * (w.wide / 2) ** 2 * w.jet ** 2, w.push, 0.02 * w.push); // what streams through it carries just that much
  }
  near(one('mavic').jet, 9.3, 0.4); // Leishman: twice the 4.6 m/s right at the propellers
  assert.equal(one('mavic', { power: 0 }), null);
});

test('it leans forward and blows backward, a climb blows harder, and a jet with wings blows out behind', () => {
  const w = one('mavic', { yaw: Math.PI / 2, lean: { pitch: 0.4, roll: 0 } }); // to the east
  assert.ok(w.way[0] < -0.3 && w.way[1] < -0.8 && Math.abs(w.way[2]) < 1e-9);
  assert.ok(one('mavic', { lean: { pitch: 0, roll: 0.4 } }).way[0] < -0.3); // north, and it leans to the right
  near(one('mavic', { acc: { x: 0, y: 4, z: 0 } }).push, BODIES.mavic.kg * (G + 4), 1e-9);
  const m = one('mach', { vel: { x: 0, y: 0, z: -300 } }); // to the north
  assert.ok(m.way[2] > 0.99 && m.push > 300);
});

test('fine dust gets up under a Mavic below five meters, and under the TANK from far higher', () => {
  const from = (id) => { const w = one(id); let h = 60; while (h > 0.5 && !stirs(still(w, h))) h -= 0.05; return h; };
  near(from('mavic'), 5.8, 0.8);
  near(from('mini'), 3, 0.7);
  assert.ok(from('tank') > 25 && from('tank') < 50);
  assert.equal(stirs(LIFTS), 0);
  assert.ok(stirs(100) < 0.5);
  assert.equal(still(one('mavic'), 0.3), one('mavic').jet);
});

test('no push gets lost: what the soft ball gains is what the drone gave', () => {
  const r = 1.3, v = kick(9.4, 1 / 60, r), n = 60, d = 8 * r / n;
  let all = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) { const q = [i, j, k].map((c) => (c + 0.5) * d - 4 * r); all += RHO * v * Math.exp(-2 * (q[0] ** 2 + q[1] ** 2 + q[2] ** 2) / r ** 2) * d ** 3; }
  near(all, 9.4 / 60, 0.002);
});
