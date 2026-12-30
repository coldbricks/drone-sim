// What stands around the drone: asked for once, put where it belongs, better as soon as the laser scan was read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { measured } from '../src/real.js';
import { Town } from '../src/town.js';

const LAT = 42.66, LON = -73.8, east = 111320 * Math.cos(LAT * Math.PI / 180), ring = (x, z, w = 12, d = 9) => [[x, z], [x + w, z], [x + w, z + d], [x, z + d]].map(([a, b]) => [LON + a / east, LAT - b / 110950]);
const house = (id, x, z, more = {}) => ({ id, ring: ring(x, z), kind: 'house', h: null, floors: 2, from: 0, ...more }), rest = () => new Promise((ok) => { setTimeout(ok, 5); });
const settled = (t) => t.settle((lat, lon) => [(lon - LON) * east, (LAT - lat) * 110950]);

test('asks once for a place, and again when the drone is far from there', async () => {
  let asked = 0;
  const t = new Town(async () => { asked++; return { buildings: [house('a', 0, 0), house('b', 40, 0)] }; });
  await t.look({ lat: LAT, lon: LON });
  await t.look({ lat: LAT + 0.0002, lon: LON });
  assert.equal(asked, 1);
  await t.look({ lat: LAT + 0.0015, lon: LON });
  assert.equal(asked, 2);
  settled(t);
  assert.deepEqual(t.near(6, 4, 3).map((n) => [n.home.id, n.far]), [['a', 0]]);
  assert.deepEqual(t.near(24, 4, 30).map((n) => n.home.id), ['a', 'b']);
});

test('reads the scan of a square nobody has read, then knows the houses better, but not one that stands open', async () => {
  const read = [], changed = [], g = { x: -0.5, z: -0.5, s: 0.6, nx: 22, nz: 17, u: 0.1, h: btoa(String.fromCharCode(...new Array(22 * 17).fill(58))) };
  let known = false;
  const t = new Town(async () => ({ buildings: ['a', 'b'].map((id, i) => house(id, 40 * i, 0, known ? { scan: g } : {})), new: known ? [] : [[4266, -7380]] }), { read: async (...at) => { read.push(at); known = true; return true; }, changed: (ids) => changed.push(...ids) });
  await t.look({ lat: LAT, lon: LON });
  settled(t);
  const old = measured(t.plan(t.homes.get('a')));
  assert.equal(old.wings, undefined);
  t.homes.get('b').busy = true;
  await rest();
  await t.look({ lat: LAT, lon: LON });
  assert.deepEqual(read, [[4266, -7380]]);
  assert.deepEqual(changed, ['a']);
  assert.ok(measured(t.plan(t.homes.get('a'))).wings, 'it has the roof the laser saw');
  assert.equal(measured(t.plan(t.homes.get('b'))).wings, undefined);
  t.rest(); // all is whole again
  await t.look({ lat: LAT, lon: LON });
  assert.ok(measured(t.plan(t.homes.get('b'))).wings);
});

test('moves a house to where its walls stand in the picture', async () => {
  const t = new Town(async () => ({ buildings: [house('a', 0, 0), house('b', 30, 0), house('c', 0, 25)] }));
  await t.look({ lat: LAT, lon: LON });
  settled(t);
  const real = [[0, 0], [30, 0], [0, 25]], high = (x, z) => (real.some(([a, b]) => x > a + 1.9 && x < a + 13.1 && z > b - 0.6 && z < b + 7.6) ? 6 : 0), a = t.homes.get('a'), before = t.put(a).x; // everything lies 1.5 m further east, and 1 m further north
  await t.align(a, high, 1);
  assert.ok(Math.abs(a.x - before - 1.5) <= 0.5 && Math.abs(a.dz + 1) <= 0.5, `moved by ${a.dx} and ${a.dz}`);
});

test('a list that does not answer is asked again later, not all the time', async () => {
  let asked = 0;
  const t = new Town(async () => { asked++; throw new Error('no net'); });
  await t.look({ lat: LAT, lon: LON });
  await t.look({ lat: LAT, lon: LON });
  assert.equal(asked, 1);
  assert.equal(t.lost, 'no net');
});

test('parking lots come in pieces that cover all of them, once each and the closest first', async () => {
  const small = { ring: ring(20, 0, 40, 30) }, large = { ring: ring(100, 0, 150, 130), aisles: [[[LON + 110 / east, LAT - 20 / 110950], [LON + 240 / east, LAT - 20 / 110950]]] }, far = { ring: ring(900, 0, 40, 30) };
  const t = new Town(async () => ({ buildings: [], lots: [small, large, small, far] }));
  await t.look({ lat: LAT, lon: LON });
  settled(t);
  const near = t.yards(30, 10, 20);
  assert.equal(near.length, 1); // it was in the lists of two squares
  assert.ok(near[0].ring.every(([x, z], i) => Math.hypot(x - [20, 60, 60, 20][i], z - [0, 0, 30, 30][i]) < 0.01) && near[0].far === 0 && near[0].aisles.length === 0);
  const all = t.yards(175, 65, 200).filter((l) => l.aisles.length), id = new Set(all.map((l) => l.id));
  assert.ok(all.length >= 4 && all.length <= 9 && id.size === all.length, `${all.length} pieces`);
  for (let z = 0.5; z < 130; z += 7.3) for (let x = 100.5; x < 250; x += 7.3) assert.equal(all.filter((l) => l.mine(x, z)).length, 1, `${x}, ${z}`);
  for (const l of all) assert.ok(l.box[2] - l.box[0] < 90 && l.box[3] - l.box[1] < 90 && l.mine(...l.mid));
  const few = t.yards(100, 0, 10);
  assert.ok(few.length >= 1 && few.length < all.length && few.every((l, i) => !i || l.far >= few[i - 1].far));
  assert.equal(t.yards(-300, 0, 20).length, 0);
});
