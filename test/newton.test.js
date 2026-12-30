import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { FLEET } from '../src/fleet.js';
import { BODIES, FOOTPOUND, G, air, blow, bodyOf, curve, fall, flight, inflow, level, rotors, shake, size, wind } from '../src/newton.js';

const near = (a, b, part = 0.01, why = '') => assert.ok(Math.abs(a - b) <= Math.abs(b) * part + 1e-9, `${why} ${a} instead of ${b}`);

test('the air of a standard day, and of a hot one', () => {
  const s = air(null, 0);
  near(s.rho, 1.225, 0.001); near(s.sound, 340.3, 0.001); assert.ok(Math.abs(s.thin) < 2);
  near(air(null, 1500).rho, 1.0581, 0.001); near(air(null, 1500).p, 845.6, 0.001);
  const denver = air({ pressure: 1013.25, temp: 35, dew: null, high: 1655 }, 1655); // the usual example: a hot day in Denver flies like 8,900 feet
  near(denver.thin / 0.3048, 8900, 0.02);
  assert.ok(air({ pressure: 1013.25, temp: 30, dew: 25, high: 0 }, 0).rho < air({ pressure: 1013.25, temp: 30, dew: 0, high: 0 }, 0).rho, 'wet air is lighter');
});

test('wind comes from where the report says, and there is more of it higher up', () => {
  const w = wind({ wind: 5, from: 270 }, 10);
  near(w.x, 5); assert.ok(Math.abs(w.z) < 1e-9);
  assert.ok(wind({ wind: 5, from: 0 }, 10).z > 4.99 && wind({ wind: 5, from: 270 }, 100).x > 6.5);
  assert.deepEqual(wind({ wind: 3, from: null }, 10), { x: 0, z: 0 });
});

test('a rotor blows less when it climbs or flies, and more when it sinks into its own wind', () => {
  assert.equal(inflow(0, 1, 1), 0);
  near(inflow(4, 0, 0), 4, 1e-6);
  near(inflow(4, 4, 0), 4 * (-0.5 + Math.sqrt(1.25)), 1e-6); // the exact answer for a climb
  near(inflow(1, 0, 5), 0.2, 0.01);
  assert.ok(inflow(4, -4, 0) > 7 && inflow(4, -40, 0) < 0.5);
  for (let x = -3; x < 3; x += 0.05) for (const y of [0, 0.5, 1, 3]) { const v = inflow(1, x, y); assert.ok(v > 0 && v < 3, `${x} ${y} ${v}`); assert.ok(Math.abs(v - inflow(1, x + 0.01, y)) < 0.08, `jumps at ${x.toFixed(2)} ${y}`); }
});

test('the Mini hangs in the air on the power of a light bulb', () => {
  const m = rotors(BODIES.mini, BODIES.mini.kg * G, 1.225);
  near(m.disk, 0.073, 0.01);
  assert.ok(m.power > 8 && m.power < 25, `${m.power} W`);
  assert.ok(m.rpm > 4500 && m.rpm < 8000, `${m.rpm} a minute`);
  assert.ok(!m.ring && rotors(BODIES.mini, 2.44, 1.225, -4, 0).ring && !rotors(BODIES.mini, 2.44, 1.225, -4, 6).ring);
});

test('the slowest and the farthest: the curve of every helicopter', () => {
  const c = curve(BODIES.mini, 1.225, 16);
  assert.ok(c.longest > 3 && c.longest < c.farthest && c.farthest < 16, `${c.longest} ${c.farthest}`);
  assert.ok(level(BODIES.mini, 1.225, c.longest) < c.list[0]);
});

test('a fall, with nothing in the way and with air', () => {
  const v = fall(100, 0, 1e5);
  near(v.t, Math.sqrt(200 / G), 0.001); near(v.v, Math.sqrt(200 * G), 0.001);
  const f = fall(500, 0, 12);
  near(f.v, 12, 0.001); near(f.t, 500 / 12 + 12 / G * Math.LN2, 0.001);
  for (const [h, down, most] of [[80, 0, 12], [80, 6, 12], [80, 20, 12], [80, -9, 30], [40, 12, 12]]) { // the same, step by step
    let y = h, u = down, t = 0;
    while (y > 0) { const a = G - G * u * Math.abs(u) / (most * most); u += a * 1e-4; y -= u * 1e-4; t += 1e-4; }
    const e = fall(h, down, most);
    near(e.t, t, 0.005, `${h} ${down} ${most}`); near(e.v, u, 0.005, `${h} ${down} ${most}`);
  }
  assert.deepEqual(fall(0, 0, 12), { t: 0, v: 0 });
});

test('what pushes a drone is what holds it up, plus what the air takes', () => {
  const d = { vel: new Vector3(), acc: new Vector3(), yaw: 0, power: 1, kind: FLEET[0] }, still = flight(d, { over: 50 });
  near(still.ratio, 1); near(still.g, 1); assert.equal(still.lean, 0); near(still.fall.energy / FOOTPOUND, 12.1, 0.02);
  const sport = flight({ ...d, vel: new Vector3(0, 0, -16) }, { over: 50 });
  near(sport.lean, 35, 0.001); // how far DJI says it leans
  assert.ok(sport.push[2] < 0 && sport.drag[2] > 0 && sport.radius === null);
  const turning = flight({ ...d, vel: new Vector3(0, 0, -10), acc: new Vector3(5, 0, 0) }, { over: 50 });
  near(turning.radius, 20); near(turning.turn, 10 / 20 * 180 / Math.PI);
  assert.ok(turning.turn > 0, 'to the right');
  const off = flight({ ...d, power: 0, acc: new Vector3(0, -G, 0) }, { over: 50 });
  assert.equal(off.ratio, 0); assert.equal(off.rotors.power, 0);
  const wing = flight({ ...d, vel: new Vector3(0, 0, -686), kind: FLEET.find((k) => k.id === 'mach') }, { over: 500 });
  near(wing.cone, 30, 0.03); assert.ok(wing.nose > 230 && !wing.rotors);
  near(flight(d, { report: { wind: 5, from: 0, pressure: 1013.25, temp: 15, dew: 5, high: 0 }, over: 10 }).tail, -5, 0.01);
  for (const k of FLEET) assert.ok(bodyOf(k.id) === BODIES[k.id], k.id);
});

test('a hit in pounds of TNT, and as an earthquake', () => {
  const b = blow(10886, 34);
  near(b.energy, 6.29e6, 0.01); near(b.tnt, 1.504, 0.01); near(b.size, -0.67, 0.02);
  near(size(1000 * 10 ** 6.3), 1, 0.001);
  near(shake(4e6, 20), 0.037 * 100 ** 1.7); assert.ok(shake(6.3e6, 60) > 15 && shake(6.3e6, 60) < 30);
});
