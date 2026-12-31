// Airspace and the one who watches it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { plain } from '../src/phrases.js';
import { FOOT, Sky, Watch, away, bearing, brasher, covers, town } from '../src/sky.js';

const box = (x, y, r) => [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r], [x - r, y - r]], ft = (v) => v * FOOT;
const DATA = {
  airspace: [
    { class: 'C', id: 'XYZ', name: 'SPRINGFIELD COUNTY AIRPORT CLASS C', low: 0, high: ft(4300), ground: true, shapes: [[box(-90, 40, 0.08)]] },
    { class: 'C', id: 'XYZ', name: 'SPRINGFIELD COUNTY AIRPORT CLASS C', low: ft(2000), high: ft(4300), ground: false, shapes: [[box(-90, 40, 0.16), box(-90, 40, 0.08)]] },
    { class: 'D', id: 'ABC', name: 'SHELBYVILLE CLASS D', low: 0, high: ft(2900), ground: true, shapes: [[box(-90.3, 40, 0.05)]] },
    { class: 'P', id: null, name: 'P-56', low: 0, high: ft(18000), ground: true, shapes: [[box(-90.3, 40.3, 0.02)]] },
  ],
  grid: [[-90.004166, 40.004166, 0], [-90.0625, 40.004166, 100]],
  fields: [{ id: 'XYZ', name: 'Springfield', at: [-90, 40], runways: [{}] }, { id: 'P1', name: 'A lawn', at: [-90.19, 40], runways: [{}], private: true }], sea: -31,
};
const sky = () => { const s = new Sky(async () => DATA); s.take(DATA); return s; };

test('inside, outside, and in the hole of a shelf', () => {
  assert.ok(covers([box(0, 0, 1)], 0.5, 0.5) && !covers([box(0, 0, 1)], 1.5, 0) && !covers([box(0, 0, 1), box(0, 0, 0.6)], 0.5, 0.5));
  const s = sky();
  assert.equal(s.at(40, -90, ft(500))[0].class, 'C');
  assert.equal(s.at(40, -90.12, ft(500)).length, 0, 'under the shelf nobody asks');
  assert.equal(s.at(40, -90.12, ft(2100))[0].low, ft(2000), 'in it');
  assert.equal(s.at(40, -90.12, ft(4400)).length, 0, 'over it');
  assert.ok(Math.abs(s.next(40, -90.12, ft(500)).by - ft(1500)) < 1e-6);
  assert.equal(s.next(40, -90.12, ft(2500)), null);
});

test('the grid says how high a drone may go', () => {
  const s = sky();
  assert.equal(s.ceiling(40.003, -90.003), 0);
  assert.equal(s.ceiling(40.001, -90.061), 100);
  assert.equal(s.ceiling(40.1, -90), null);
  assert.deepEqual([...s.cells()].map((c) => c[2]).sort(), [0, 100]);
  assert.equal(s.field(40.02, -90.17).field.id, 'XYZ', 'a private lawn is no airport');
});

const fly = (w, sec, at) => { const out = []; for (let t = 0; t < sec; t += 0.1) { const e = w.step(0.1, { flying: true, ...at }); if (e) out.push(e); } return out; };

test('whoever climbs into a Class C hears about it once, and again only after a while away', () => {
  const w = new Watch(sky()), low = { lat: 40.001, lon: -90.061, msl: ft(380), agl: ft(90) }, high = { ...low, msl: ft(600), agl: ft(300) }, off = { lat: 40, lon: -90.2, msl: ft(600), agl: ft(300) };
  assert.equal(fly(w, 20, low).length, 0, '90 feet where 100 are fine');
  assert.ok(!w.now.over && w.now.may === 100 && w.now.space.class === 'C');
  const [e] = fly(w, 1, high).concat(fly(w, 20, high));
  assert.equal(e.what, 'deviation');
  assert.match(plain(brasher(e, 'COLDBRICKS 1')), /^COLDBRICKS 1, POSSIBLE PILOT DEVIATION\. ADVISE YOU CONTACT SPRINGFIELD APPROACH AT 555-01\d\d\.$/);
  assert.equal(w.deviations, 1);
  assert.equal(fly(w, 10, off).length, 0);
  assert.equal(fly(w, 10, high).length, 0, 'it was only gone for a moment');
  fly(w, 60, off);
  assert.equal(fly(w, 10, high).length, 1);
  assert.equal(w.deviations, 2);
});

test('nobody complains about what is allowed, on the ground, or switched off', () => {
  const w = new Watch(sky());
  assert.equal(fly(w, 30, { lat: 40, lon: -90.2, msl: ft(700), agl: ft(390) }).length, 0);
  assert.equal(fly(w, 30, { lat: 40.003, lon: -90.003, msl: ft(700), agl: ft(300), flying: false }).length, 0);
  fly(w, 5, { lat: 40, lon: -90.2, msl: ft(900), agl: ft(600) });
  assert.ok(w.now.over && !w.now.space, 'higher than 400 feet, but that is between you and your conscience');
  w.on = false;
  assert.equal(fly(w, 30, { lat: 40.003, lon: -90.003, msl: ft(700), agl: ft(300) }).length, 0);
});

test('a tower for a Class D, and nobody calls about P-56', () => {
  const w = new Watch(sky());
  assert.match(brasher(fly(w, 9, { lat: 40, lon: -90.3, msl: ft(700), agl: ft(300) })[0], 'X'), /SHELBYVILLE TOWER/);
  assert.match(brasher(fly(w, 9, { lat: 40.3, lon: -90.3, msl: ft(700), agl: ft(300) })[0], 'X'), /P-56/);
});

test('names, ways, and it asks once per square', async () => {
  assert.equal(town('ALBANY COUNTY AIRPORT CLASS C'), 'ALBANY');
  assert.equal(town('NEW YORK CLASS B'), 'NEW YORK');
  assert.equal(town('Airport'), 'AIRPORT');
  const [e, n] = away({ lat: 40, lon: -90 }, { lat: 40.1, lon: -90 });
  assert.ok(Math.abs(e) < 1e-6 && Math.abs(n - 11095) < 1);
  assert.equal(bearing(1, 0), 90); assert.equal(bearing(0, -1), 180);
  let n0 = 0;
  const s = new Sky(async () => { n0++; return DATA; });
  await s.look({ lat: 40.1, lon: -90.1 }); await s.look({ lat: 40.3, lon: -90.3 });
  assert.equal(n0, 1);
  await s.look({ lat: 40.6, lon: -90.3 });
  assert.equal(n0, 2);
  assert.equal(s.sea, -31);
});

test('a bomb on a runway hits concrete, one beside it hits grass', () => {
  const s = sky(), east = 1 / (111320 * Math.cos(40 * Math.PI / 180)); // one meter to the east, in degrees
  s.fields = [{ id: 'XYZ', at: [-90, 40], runways: [{ ends: [[-90, 40], [-90, 40.02]], wide: 45 }, { ends: [[-90.01, 40.01], [-89.99, 40.01]], wide: 0 }] }, { id: 'P1', at: [-91, 40], runways: [] }];
  assert.ok(s.tarmac(40.01, -90) && s.tarmac(40.005, -90 + 20 * east) && s.tarmac(40.01, -89.995), 'in the middle of it');
  assert.ok(!s.tarmac(40.005, -90 + 40 * east) && !s.tarmac(39.999, -90) && !s.tarmac(40.021, -90), 'beside it, and beyond its ends');
});
