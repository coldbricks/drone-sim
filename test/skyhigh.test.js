import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { Skyhigh, targets } from '../src/skyhigh.js';

/** A sky with one plane in it, and somebody who throws things. The frame of the smashing is that of the scene here. */
function stage(more = {}) {
  const log = { lost: [], rammed: [], burst: [], cost: 0, puffs: 0, drawn: 0 }, plane = { hex: 'abc', call: 'TEST1', type: 'B738', speed: 210, down: false, at: { way: 90, climb: 0, bank: 0 }, spot: new Vector3(0, 900, 0), turned: new Quaternion(), far: 1500, long: 39.5, ...more };
  const wreck = { things: { add() {} }, frames: 0, clock: 0, wind: [3, 0], group: { matrixWorld: new Matrix4() }, bill: { plane: (d) => { log.cost += d; } }, fire: { puffs: { add: () => { log.puffs++; } }, on: false }, air: [],
    into: (v) => v.toArray(), lies: (q) => q.toArray(), spot: (p, out = new Vector3()) => out.fromArray(p), along: (v, out = new Vector3()) => out.fromArray(v), floorUnder: () => 0, airborne() { return this.air; }, burst: (id, p) => { log.burst.push([id, p]); wreck.air = wreck.air.filter((a) => a.id !== id); }, flashes() {}, ram: async (at, v, how) => { log.rammed.push({ at: at.toArray(), v: v.toArray(), ...how }); } };
  const skies = { set: { planes: true }, traffic: { planes: new Map([[plane.hex, plane]]) }, extra: [], lose: (hex) => { log.lost.push(hex); skies.traffic.planes.delete(hex); }, planes: { looks: () => ({ model: 'b737', paint: null, coat: { r: 1, g: 1, b: 1 }, back: { r: 0, g: 0, b: 1 } }), broken: (list) => { log.drawn = list.length; } } };
  return { log, plane, wreck, skies, high: new Skyhigh({ wreck, skies, light: { dress() {} } }) };
}

test('a plane is a target as long as one can see it, and the ones that belong to us are not', () => {
  const { plane } = stage(), into = (v) => v.toArray(), lies = (q) => q.toArray(), [t] = targets([plane, { ...plane, hex: '1a' }, { ...plane, hex: 'a5c911' }, { ...plane, hex: 'far', far: 90000 }, { ...plane, hex: 'x', spot: null }], into, lies);
  assert.equal(targets([plane, { ...plane, hex: '1a' }], into, lies).length, 1);
  assert.deepEqual(t.v.map((x) => Math.round(x) + 0), [210, 0, 0]); // to the east
  assert.equal(t.model, 'b737');
});

test('a bomb that meets it brings it down: nobody sees it up there anymore, everybody gets out, and all of it comes to the ground', () => {
  const { log, plane, wreck, high } = stage(), dt = 1 / 60;
  wreck.air = [{ id: 7, r: 0.4, reach: 10, p: [0, 930, 0] }];
  high.tick(dt, { clock: 0, play: true });
  plane.spot.x += 210 * dt;
  wreck.air = [{ id: 7, r: 0.4, reach: 10, p: [2, 899, 0] }];
  high.tick(dt, { clock: dt, play: true });
  assert.deepEqual(log.lost, ['abc']);
  assert.equal(log.burst.length, 1);
  assert.ok(log.cost > 5e7, `${log.cost}`);
  assert.ok(high.busy && log.drawn > 0);
  let t = 2 * dt;
  for (; t < 150 && high.fall.falls; t += dt) high.tick(dt, { clock: t, play: true });
  assert.ok(t > 6 && t < 140, `on the ground after ${t.toFixed(1)} s`);
  assert.ok(log.rammed.length > 0);
  for (const r of log.rammed) assert.ok(r.at.every(Number.isFinite) && Math.abs(r.at[1]) < 12 && r.mass > 0, JSON.stringify(r));
  assert.ok(log.puffs > 100);
  high.clear();
  assert.ok(!high.busy);
});

test('what only flies past does nothing, and in a film nothing goes on up there', () => {
  const { log, wreck, high } = stage();
  for (let k = 0; k < 30; k++) { wreck.air = [{ id: 3, r: 0.4, reach: 10, p: [-60, 1000 - 5 * k, 80] }]; high.tick(1 / 60, { clock: k / 60, play: true }); }
  assert.equal(log.lost.length, 0);
  assert.equal(high.tick(1 / 60, { clock: 1, play: true, hold: true }), null);
});

test('a drone that flies into one takes it along', () => {
  const { log, plane, high } = stage();
  let hit = null;
  for (let k = 0; k < 40 && !hit; k++) { hit = high.tick(1 / 60, { drone: { p: [30 - 0.2 * k, 900, 0], r: 0.4 }, clock: k / 60, play: true }); plane.spot.x += 3.5; }
  assert.equal(hit?.id, 'abc');
  assert.deepEqual(log.lost, ['abc']);
});

test('a blast right beside it is enough, one far away is not', () => {
  const { log, high } = stage();
  high.blown([300, 900, 0], 19, 36);
  assert.equal(log.lost.length, 0);
  high.blown([12, 890, 8], 19, 36);
  assert.deepEqual(log.lost, ['abc']);
});
