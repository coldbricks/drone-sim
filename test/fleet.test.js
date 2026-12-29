import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { Drone } from '../src/drone.js';
import { FLEET, SOUND, kindOf, top } from '../src/fleet.js';

const MPH = 2.23694, still = { throttle: 0, yaw: 0, pitch: 0, roll: 0, gimbal: 0, zoom: 0 }, open = { ground: null, near: [], sweep: () => null };
function fly(id, mode, sticks, seconds, { hz = 120, env = open, from = null } = {}) {
  const d = from ?? new Drone();
  if (!from) { d.kind = kindOf(id); d.mode = mode; d.place(new Vector3(0, 300, 0), 0); }
  for (let i = 0; i < seconds * hz; i++) d.step(1 / hz, { ...still, ...sticks }, typeof env === 'function' ? env(d) : env);
  return d;
}

test('every one is as fast as it says, in every gear, whatever the screen', () => {
  const says = { mini: [27, 27, 36], thermal: [22, 33, 47], racer: [30, 90, 150], bullet: [50, 120, 220], mach: [200, 700, 1500], tank: [25, 50, 90] };
  for (const [id, speeds] of Object.entries(says)) ['C', 'N', 'S'].forEach((mode, i) => {
    for (const hz of [60, 240]) {
      const v = fly(id, mode, { pitch: 1 }, 16, { hz }).vel.length() * MPH;
      assert.ok(Math.abs(v - speeds[i]) < 0.02 * speeds[i] + 0.5, `${id} ${mode} at ${hz} Hz: ${v.toFixed(0)} instead of ${speeds[i]}`);
    }
  });
});

test('the fast ones get there fast, and stop when one lets go', () => {
  for (const [id, seconds] of [['racer', 2.6], ['bullet', 3.4], ['mach', 5.5], ['tank', 4]]) {
    const d = fly(id, 'S', { pitch: 1 }, seconds);
    assert.ok(d.vel.length() > 0.93 * top(d.kind), `${id} after ${seconds} s: ${(d.vel.length() * MPH).toFixed(0)}`);
    fly(id, 'S', {}, seconds * 1.6, { from: d });
    assert.ok(d.vel.length() < 0.06 * top(d.kind), `${id} still goes ${(d.vel.length() * MPH).toFixed(0)}`);
  }
});

test('only MACH 2 is faster than sound, and only in its last gear', () => {
  for (const k of FLEET) for (const g of ['C', 'N', 'S']) assert.equal(top(k, g) > SOUND, k.id === 'mach' && g === 'S', `${k.id} ${g}`);
});

test('they lean: the Mini a little, the racer a lot, the bullet flies lying down', () => {
  const lean = (id) => fly(id, 'S', { pitch: 1 }, 12).lean.pitch * 180 / Math.PI;
  assert.ok(Math.abs(lean('mini') - 35) < 1);
  assert.ok(Math.abs(lean('racer') - 70) < 1.5);
  assert.ok(lean('bullet') > 80);
  const d = fly('racer', 'S', { pitch: 1 }, 4);
  fly('racer', 'S', { pitch: 1, yaw: 0.8 }, 0.5, { from: d });
  assert.ok(d.lean.roll > 0.6, 'into the turn');
});

test('a wall ends every flight but that of the tank', () => {
  const wall = (d) => ({ ground: null, near: [], sweep: (from, to, r) => (to.z < -200 + r ? { normal: new Vector3(0, 0, 1), safe: new Vector3(to.x, to.y, -200 + r + 0.01) } : null) });
  for (const k of FLEET) {
    const d = fly(k.id, 'S', { pitch: 1 }, 14, { env: wall });
    assert.equal(Boolean(d.crashed), !k.tough, k.id);
    if (d.crashed) assert.ok(d.crashed.vel.z < -0.9 * d.crashed.speed, 'it knows how it hit');
    else assert.ok(d.pos.z > -200.5 && d.bump > 0);
  }
});

test('in the slow gears those with sensors stop for a wall', () => {
  const env = (d) => ({ ground: null, near: d.pos.z + 200 < 48 ? [{ side: 'ahead', dist: d.pos.z + 200, dir: new Vector3(0, 0, -1), normal: new Vector3(0, 0, 1) }] : [], sweep: (from, to, r) => (to.z < -200 + r ? { normal: new Vector3(0, 0, 1), safe: from.clone() } : null) });
  for (const k of FLEET) for (const g of ['C', 'N', 'S']) if (k.modes[g].senses) { const d = fly(k.id, g, { pitch: 1 }, 30, { env }); assert.ok(!d.crashed && d.pos.z > -199.5 && d.pos.z < -190, `${k.id} ${g} at ${d.pos.z.toFixed(1)}`); }
});

test('all have a name, a line and a gear to start in', () => {
  assert.equal(new Set(FLEET.map((k) => k.id)).size, FLEET.length);
  for (const k of FLEET) { assert.ok(k.name && k.line && k.modes[k.first]); assert.equal(kindOf(k.id), k); }
  assert.equal(kindOf('nothing').id, 'mini');
});
