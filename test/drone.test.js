import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Drone, MODES } from '../src/drone.js';

const REST = { throttle: 0, yaw: 0, pitch: 0, roll: 0, gimbal: 0, zoom: 0 };
const open = { ground: 0, near: [], sweep: () => null };
const mph = (v) => v * 2.23694;
function fly(d, seconds, st, env = open, hz = 240) {
  const e = typeof env === 'function' ? env : () => env;
  for (let i = 0; i < seconds * hz; i++) d.step(1 / hz, { ...REST, ...st }, e(d));
  return d;
}
const start = (mode = 'N', y = 50) => { const d = new Drone(); d.mode = mode; d.place(new Vector3(0, y, 0), 0); return d; };
// a wall across the north at z = -L, seen by the sensors within 18 m and by the look-ahead within 45 m
const wall = (L) => (d) => ({ ground: 0, near: d.pos.z + L < (d.vel.z < -0.5 ? 45 : 18) ? [{ dir: new Vector3(0, 0, -1), dist: d.pos.z + L }] : [],
  sweep: (a, b, r) => (b.z - r < -L ? { normal: new Vector3(0, 0, 1), safe: new Vector3(b.x, b.y, -L + r) } : null) });

test("top speeds are DJI's: 16 m/s sport, 12 m/s normal and cine, up and down 5, 5 and 3", () => {
  for (const [mode, h, v] of [['S', 16, 5], ['N', 12, 5], ['C', 12, 3]]) {
    assert.ok(Math.abs(fly(start(mode), 15, { pitch: 1 }).vel.length() - h) < 0.1, mode);
    assert.ok(Math.abs(fly(start(mode), 6, { throttle: 1 }).vel.y - v) < 0.1, mode + ' up');
    assert.ok(Math.abs(fly(start(mode, 500), 6, { throttle: -1 }).vel.y + v) < 0.1, mode + ' down');
    assert.ok(fly(start(mode), 15, { pitch: 1, roll: 1 }).vel.length() < h + 0.1, mode + ' is not faster on the diagonal');
  }
});

test('forward is where it points: heading 90 flies east, right stick right from there flies south', () => {
  const d = start();
  d.yaw = Math.PI / 2;
  fly(d, 5, { pitch: 1 });
  assert.ok(d.pos.x > 30 && Math.abs(d.pos.z) < 1);
  const e = start();
  e.yaw = Math.PI / 2;
  fly(e, 5, { roll: 1 });
  assert.ok(e.pos.z > 30 && Math.abs(e.pos.x) < 1);
});

test('hands off: it stops and stays put', () => {
  const d = fly(start('S'), 8, { pitch: 1 });
  fly(d, 6, {});
  const p = d.pos.clone();
  fly(d, 5, {});
  assert.ok(d.vel.length() < 0.01 && d.pos.distanceTo(p) < 0.02);
});

test('the same flight at 60 and at 240 pictures a second ends in the same place', () => {
  const run = (hz) => fly(fly(start('S'), 6, { pitch: 1, yaw: 0.4 }, open, hz), 3, {}, open, hz).pos;
  assert.ok(run(60).distanceTo(run(240)) < 1.5, String(run(60).distanceTo(run(240))));
});

test('normal and cine stop in front of a wall, sport hits it', () => {
  for (const mode of ['N', 'C']) {
    const d = fly(start(mode), 20, { pitch: 1 }, wall(120));
    assert.equal(d.crashed, null, mode);
    assert.ok(120 + d.pos.z > 1.6 && 120 + d.pos.z < 3, `${mode} stands ${120 + d.pos.z} m from the wall`);
  }
  const s = fly(start('S'), 20, { pitch: 1 }, wall(60));
  assert.ok(s.crashed && mph(s.crashed.speed) > 25, 'sport');
});

test('it can fly away from a wall and along it', () => {
  const d = fly(start('N'), 20, { pitch: 1 }, wall(60));
  fly(d, 4, { roll: 1 }, wall(60));
  assert.ok(d.pos.x > 20);
  fly(d, 4, { pitch: -1 }, wall(60));
  assert.ok(60 + d.pos.z > 20);
});

test('it lands softly, stays down, and takes off again', () => {
  const d = start('N', 30);
  let hardest = 0;
  for (let i = 0; i < 240 * 40 && !d.landed; i++) { const v = -d.vel.y, h = d.pos.y; d.step(1 / 240, { ...REST, throttle: -1 }, open); if (h < 0.2) hardest = Math.max(hardest, v); }
  assert.ok(d.landed && hardest < 0.7, `touched down at ${hardest} m/s`);
  fly(d, 2, {});
  assert.ok(d.landed);
  fly(d, 3, { throttle: 1 });
  assert.ok(!d.landed && d.pos.y > 5);
});

test('return to home comes back, climbs over a building on the way, and lands on the spot', () => {
  const d = start('N', 1);
  fly(d, 25, { pitch: 1 });
  // a 90 m tower between here and home
  const env = (q) => { const gap = -q.pos.z - 60; return { ground: 0, near: q.pos.y < 90 && gap > 0 && gap < 18 ? [{ dir: new Vector3(0, 0, 1), dist: gap }] : [], sweep: () => null }; };
  d.auto = 'home';
  let highest = 0;
  for (let i = 0; i < 240 * 200 && !d.landed; i++) { d.step(1 / 240, REST, env(d)); highest = Math.max(highest, d.pos.y); }
  assert.ok(d.landed && Math.hypot(d.pos.x, d.pos.z) < 1.5, `landed ${d.landed} at ${d.pos.toArray()}`);
  assert.ok(highest > 88);
});

test('the pilot always wins over return to home', () => {
  const d = fly(start(), 10, { pitch: 1 });
  d.auto = 'home';
  fly(d, 0.1, { roll: 1 });
  assert.equal(d.auto, null);
});

test('the camera tilts from straight down to 60 up and no further', () => {
  assert.equal(fly(start(), 5, { gimbal: -1 }).gimbal, -90);
  assert.equal(fly(start(), 5, { gimbal: 1 }).gimbal, 60);
});
