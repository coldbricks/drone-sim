import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { existsSync, readFileSync } from 'node:fs';
import { Drone } from '../src/drone.js';
import { FRAMES } from '../src/frames.js';
import { SCANS, filesOf } from '../src/scans.js';
import { FLEET, SOUND, kindOf, top } from '../src/fleet.js';

const MPH = 2.23694, still = { throttle: 0, yaw: 0, pitch: 0, roll: 0, gimbal: 0, zoom: 0 }, open = { ground: null, near: [], sweep: () => null };
function fly(id, mode, sticks, seconds, { hz = 120, env = open, from = null } = {}) {
  const d = from ?? new Drone();
  if (!from) { d.kind = kindOf(id); d.mode = mode; d.place(new Vector3(0, 300, 0), 0); }
  for (let i = 0; i < seconds * hz; i++) d.step(1 / hz, { ...still, ...sticks }, typeof env === 'function' ? env(d) : env);
  return d;
}

test('every one is as fast as it says, in every gear, whatever the screen', () => {
  const says = { mini: [27, 27, 36], mavic: [11.2, 33.6, 47], quadjet: [40, 180, 400], thermal: [22, 33, 47], racer: [30, 90, 150], bullet: [50, 120, 220], mach: [200, 700, 1500], tank: [25, 50, 90] };
  for (const [id, speeds] of Object.entries(says)) ['C', 'N', 'S'].forEach((mode, i) => {
    if (kindOf(id).modes[mode].surge) return; // see the next one
    for (const hz of [60, 240]) {
      const v = fly(id, mode, { pitch: 1 }, 16, { hz }).vel.length() * MPH;
      assert.ok(Math.abs(v - speeds[i]) < 0.02 * speeds[i] + 0.5, `${id} ${mode} at ${hz} Hz: ${v.toFixed(0)} instead of ${speeds[i]}`);
    }
  });
});

test('the QUADJET knows no wall: it passes 400 and keeps pulling, a dive makes it faster, a climb and a hard turn cost speed', () => {
  const mph = (d) => Math.hypot(d.vel.x, d.vel.z) * MPH, after = (s, sticks = {}, from = null) => fly('quadjet', 'S', { pitch: 1, ...sticks }, s, { from });
  const a = mph(after(4)), b = mph(after(9)), long = after(25), c = mph(long);
  assert.ok(a > 395 && a < 425 && b > a + 8 && c > b + 5 && c > 430 && c < 455, `${a.toFixed(0)}, ${b.toFixed(0)}, ${c.toFixed(0)}`);
  const seen = new Set(); for (let i = 0; i < 20; i++) seen.add(Math.round(mph(after(0.25, {}, long)))); assert.ok(seen.size > 3 && Math.max(...seen) - Math.min(...seen) < 16, `alive, not jumpy: ${[...seen]}`);
  const dive = mph(after(5, { throttle: -1 }, after(20))), climb = mph(after(5, { throttle: 1 }, after(20))), bend = mph(after(1.5, { yaw: 1 }, after(20)));
  assert.ok(dive > c + 35 && dive < 520, `in a dive ${dive.toFixed(0)}`); assert.ok(climb < c - 25 && climb > 330, `in a climb ${climb.toFixed(0)}`); assert.ok(bend < c - 25 && bend > 200, `in a hard turn ${bend.toFixed(0)}`);
  assert.ok(mph(fly('quadjet', 'S', {}, 6, { from: long })) < 5, 'and it still stops');
  for (const hz of [60, 240]) assert.ok(Math.abs(mph(fly('quadjet', 'S', { pitch: 1 }, 12, { hz })) - mph(after(12))) < 6, 'the same on every screen');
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
  for (const k of FLEET) for (const g of ['C', 'N', 'S']) if (k.modes[g].senses) { const d = fly(k.id, g, { pitch: 1 }, 15 + 200 / k.modes[g].h, { env }); assert.ok(!d.crashed && d.pos.z > -199.5 && d.pos.z < -190, `${k.id} ${g} at ${d.pos.z.toFixed(1)}`); }
});

test('they climb as fast as they say', () => {
  for (const [id, mode, feet] of [['mavic', 'S', 1575], ['quadjet', 'S', 6000], ['quadjet', 'N', 3937]]) { const d = fly(id, mode, { throttle: 1 }, 4); assert.ok(Math.abs(d.vel.y * 196.85 - feet) < 0.02 * feet, `${id} ${mode}: ${(d.vel.y * 196.85).toFixed(0)} feet per minute`); }
});

test('the cameras of the Mavic: from wide to far, and none of the others zooms that far', () => {
  const { lenses, zoom } = kindOf('mavic');
  assert.deepEqual(lenses.map(([x]) => x), [1, 3, 7]);
  assert.equal(fly('mavic', 'N', { zoom: 1 }, 6).zoom, zoom);
  assert.equal(fly('mini', 'N', { zoom: 1 }, 6).zoom, 4);
  assert.equal(fly('mavic', 'N', { gimbal: 1 }, 6).gimbal, 35);
});

test('every drone can be built, and what comes from someone else says so', () => {
  const at = (name) => new URL(`../web/drones/${name}`, import.meta.url), credits = readFileSync(at('CREDITS.txt'), 'utf8');
  for (const { id } of FLEET) assert.ok(FRAMES[id] || SCANS.includes(id), id);
  for (const id of SCANS) for (const file of filesOf(id)) { assert.ok(existsSync(at(file)), file); assert.ok(credits.includes(file), `${file} has no credit`); }
  for (const word of ['johnnokomis', 'https://sketchfab.com/3d-models/dji-mavic-3-pro-e043f4394e6b4428ad9e69988e5f51ad', 'http://creativecommons.org/licenses/by/4.0/']) { assert.ok(credits.includes(word)); assert.ok(readFileSync(at('mavic.glb')).includes(word), `${word} is not in the file itself`); }
});

test('all have a name, a line and a gear to start in', () => {
  assert.equal(new Set(FLEET.map((k) => k.id)).size, FLEET.length);
  for (const k of FLEET) { assert.ok(k.name && k.line && k.modes[k.first]); assert.equal(kindOf(k.id), k); }
  assert.equal(kindOf('nothing').id, 'mini');
});
