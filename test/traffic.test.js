// Real planes between two reports: smooth, on time, and never a jump.
import test from 'node:test';
import assert from 'node:assert/strict';
import { plain } from '../src/phrases.js';
import { away } from '../src/sky.js';
import { KEEP, Traffic, advisory, alert, called, conflict, onward, shape, tail } from '../src/traffic.js';

const plane = (more = {}) => ({ hex: 'abc', call: 'SWA672', type: 'B38M', size: 'A3', lat: 40, lon: -90, high: 3000, baro: 2950, down: false, speed: 200, way: 90, rate: 5, squawk: '1234', trouble: false, army: false, old: 0, ...more });
const near = (a, b, e) => assert.ok(Math.abs(a - b) < e, `${a} is not about ${b}`);

test('it flies on as it was, on a circle in a turn', () => {
  const [e, n, way] = onward({ speed: 100, way: 90 }, 10);
  near(e, 1000, 1e-6); near(n, 0, 1e-6); assert.equal(way, 90);
  const [a, b, c] = onward({ speed: 100, way: 0, turn: 3 }, 30); // a quarter of a standard turn to the right
  near(a, b, 1e-6); near(a, 100 / (3 * Math.PI / 180), 1e-6); near(c, 90, 1e-9);
  const [x, y] = onward({ speed: 100, way: 0, turn: 3 }, 120);
  near(Math.hypot(x, y), 0, 1e-6);
});

test('between the reports it moves with every picture, and a new one is never a jump', () => {
  const t = new Traffic(), path = [];
  let now = 100;
  const real = (s) => { const [e, n, way] = onward({ speed: 200, way: 90, turn: 1.5 }, s); return { lat: 40 + n / 110950, lon: -90 + e / (111320 * Math.cos(40 * Math.PI / 180)), way }; };
  for (let s = 0; s < 60; s += 1 / 60, now += 1 / 60) {
    if (Math.abs(s / 3 - Math.round(s / 3)) < 1 / 400) { const age = 0.7, q = real(Math.max(0, s - age)); t.take({ ago: 0.2, planes: [plane({ ...q, old: age - 0.2, high: 3000 + 5 * s })] }, now); }
    t.step(1 / 60, now);
    path.push({ ...t.planes.get('abc').at, s });
  }
  for (let i = 1; i < path.length; i++) { const step = Math.hypot(...away(path[i - 1], path[i])); assert.ok(step < 200 / 60 * 2.4, `${step.toFixed(1)} m in one picture at ${path[i].s.toFixed(2)} s`); }
  const late = path.slice(-600).map((p) => Math.hypot(...away(p, real(p.s))));
  assert.ok(Math.max(...late) < 60, `off by up to ${Math.max(...late).toFixed(0)} m in a turn`);
  assert.ok(path.at(-1).bank > 20, `it leans into the turn: ${path.at(-1).bank.toFixed(0)} degrees`);
  assert.equal(t.planes.get('abc').trail.length, 6);
});

test('the same report again changes nothing, and who is not heard anymore goes', () => {
  const t = new Traffic();
  t.take({ planes: [plane({ old: 1 })] }, 50); t.step(0.02, 50);
  const p = t.planes.get('abc');
  t.take({ planes: [plane({ old: 3, squawk: '7700', trouble: true })] }, 52);
  assert.equal(t.planes.get('abc'), p);
  assert.ok(p.trouble);
  t.step(0.02, 50 + KEEP + 1);
  assert.equal(t.planes.size, 0);
});

test('who only knows its height by air pressure gets what the others are off by', () => {
  const t = new Traffic();
  t.take({ planes: [plane(), plane({ hex: 'b', high: null, baro: 1000 }), plane({ hex: 'c', high: null, baro: null, down: true, speed: 0 })] }, 10);
  t.step(0.02, 10);
  near(t.planes.get('b').at.h, 1050, 0.2);
  assert.equal(t.planes.get('c').at.h, null);
  const u = new Traffic();
  u.take({ planes: [plane({ high: null, baro: 1000 })] }, 10, { sea: -31, pressure: 1023.25 }); u.step(0.02, 10);
  near(u.planes.get('abc').at.h, 1000 + 84 - 31, 0.2);
});

test('a model for every type, as long as the real one', () => {
  assert.deepEqual(shape({ type: 'B38M' }), { model: 'b737', long: 39.5 });
  assert.equal(shape({ type: 'E75L' }).model, 'e170'); assert.equal(shape({ type: 'CRJ9' }).long, 36.4); assert.equal(shape({ type: 'C30J' }).model, 'c130'); assert.equal(shape({ type: 'H60' }).model, 'heli'); assert.equal(shape({ type: 'AS50' }).model, 'as35');
  assert.deepEqual([['B763', 'b767'], ['MD11', 'b767'], ['B77L', 'b777'], ['A333', 'b777'], ['B748', 'a380'], ['A388', 'a380'], ['C56X', 'cl60'], ['GLF5', 'cl60'], ['CRJ2', 'crj9'], ['A321', 'a320']].filter(([t, m]) => shape({ type: t }).model !== m), []);
  assert.equal(shape({ type: 'SR22' }).long, 7.9); assert.equal(shape({ type: 'WHAT', size: 'A5' }).long, 63); assert.equal(shape({}).model, 'c172');
  assert.equal(shape({ size: 'C2' }), null, 'a fuel truck');
  assert.notEqual(tail('DAL12'), tail('JBU12'));
  assert.equal(called({ type: 'B38M' }), 'BOEING 737'); assert.equal(called({ type: 'B738' }), 'BOEING 737'); assert.equal(called({ type: 'B77W' }), 'BOEING 777'); assert.equal(called({ type: 'A21N' }), 'AIRBUS A321'); assert.equal(called({ type: 'BCS3' }), 'AIRBUS A220'); assert.equal(called({ type: 'C30J' }), 'HERCULES'); assert.equal(called({ type: 'EC30' }), 'HELICOPTER');
});

test('a traffic alert in time, in the words of the book, and none for who passes high over it', () => {
  const t = new Traffic(), own = { lat: 40, lon: -90, h: 1000, way: 0, vel: [0, 20, 0] };
  t.take({ planes: [plane({ lat: 40, lon: -90 + 4000 / 85277, high: 1060, way: 270, speed: 120, rate: 0 }), plane({ hex: 'up', lat: 40.01, high: 9000, rate: 0 })] }, 5); t.step(0.02, 5);
  const c = conflict(t.planes.values(), own);
  assert.equal(c.plane.hex, 'abc'); assert.equal(c.clock, 3); near(c.miles, 2.16, 0.05); near(c.in, 32, 3);
  assert.equal(plain(alert(c, 'COLDBRICKS 1', -31)), 'TRAFFIC ALERT, COLDBRICKS 1, 3 O\'CLOCK, 2 MILES, WESTBOUND, BOEING 737, 3,600, ADVISE YOU DESCEND IMMEDIATELY.');
  assert.equal(plain(advisory(c, 'COLDBRICKS 1', -31)), 'COLDBRICKS 1, TRAFFIC, 3 O\'CLOCK, 2 MILES, WESTBOUND, BOEING 737, 3,600.');
  assert.equal(conflict(t.planes.values(), { ...own, h: 3000 }), null);
});

test('with half a minute between two answers they fly on, turn no longer than a turn takes, and nobody vanishes', () => {
  const t = new Traffic(), go = (from, to) => { let last = null, most = 0; for (let now = from; now < to; now += 0.1) { t.step(0.1, now); const p = t.planes.get('abc'); if (last) { const [e, n] = away(last, p.at); most = Math.max(most, Math.hypot(e, n)); } last = p.at; } return most; };
  t.take({ planes: [plane({ old: 0, way: 0, speed: 100 })], every: 24 }, 100);
  assert.ok(go(100, 124) < 11, 'ten meters in a tenth of a second, all the time');
  const { at } = t.planes.get('abc'), start = plane({ old: 0 }), [, n] = away(start, at);
  assert.ok(Math.abs(n - 2390) < 40, `straight on: ${n}`);
  t.take({ planes: [plane({ old: 0, way: 60, speed: 100, lat: at.lat + 0.002, lon: at.lon + 0.003 })], every: 24 }, 124);
  assert.ok(go(124, 148) < 30, 'and no jump to where it really is');
  assert.ok(Math.abs(((t.planes.get('abc').at.way - 60 + 540) % 360) - 180) < 40, 'it does not go around in circles');
  go(148, 160);
  assert.equal(t.planes.size, 1);
});
