// What stands around the drone: asked for once, put where it belongs, better as soon as the laser scan was read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { beside, fringe, measured, within } from '../src/real.js';
import { sections } from '../src/spans.js';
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

test('remembers what stands at several places: whoever looks somewhere else still hits what the bomb falls on', async () => {
  const street = Array.from({ length: 30 }, (_, i) => house(`h${i}`, 60 * i, 0)), wood = Array.from({ length: 30 }, (_, i) => [LON + (60 * i + 30) / east, LAT, 9, 3, 1, 0]);
  const near = (lon, lat, x) => Math.abs((x - lon) * east) < 180, t = new Town(async (lat, lon) => ({ buildings: street.filter((h) => near(lon, lat, h.ring[0][0])), trees: wood.filter(([x]) => near(lon, lat, x)) })), at = (x) => ({ lat: LAT, lon: LON + x / east });
  settled(t);
  await t.look(at(0));
  const first = t.homes.get('h0'), known = t.known(0, 0, 128);
  assert.deepEqual([t.near(1206, 4, 3).length, t.wood(1230, 0, 5).length], [0, 0]);
  await Promise.all([600, 1200, 1700].map((x) => t.look(at(x)))); // all at the same time
  assert.deepEqual([6, 606, 1206, 1686].map((x) => t.near(x, 4, 3).map((o) => o.home.id)), [['h0'], ['h10'], ['h20'], ['h28']]);
  assert.deepEqual([30, 630, 1230, 1650].map((x) => t.wood(x, 0, 5).length), [1, 1, 1, 1]);
  assert.equal(t.homes.get('h0'), first, 'it is the same house');
  assert.equal(t.known(0, 0, 128), known, 'nothing new is known there');
  assert.equal(new Set(t.trees.map(String)).size, t.trees.length, 'every tree once');
  let more = 0;
  t.ask = async () => { more++; return { buildings: [] }; };
  assert.equal(await t.look(at(40)), null);
  assert.equal(more, 0);
  assert.ok(t.look(at(40), 30) instanceof Promise, 'unless somebody has to know it better');
});

test('a hundred places later the oldest are forgotten, but not what is broken', async () => {
  const t = new Town(async (lat, lon) => ({ buildings: [house(`h${Math.round((lon - LON) * east / 500)}`, Math.round((lon - LON) * east), 0)] }));
  settled(t);
  for (let i = 0; i < 100; i++) { await t.look({ lat: LAT, lon: LON + 500 * i / east }, undefined, true); if (i === 3) t.homes.get('h3').busy = true; }
  assert.ok(t.homes.size < 46 && t.homes.has('h3') && t.homes.has('h99') && !t.homes.has('h4'), `${t.homes.size}`);
  assert.equal(t.near(1506, 4, 3).length, 1);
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

test('a scan that says nothing does not keep the next square waiting', async () => {
  const read = [], t = new Town(async () => ({ buildings: [house('a', 0, 0)], new: [[1, 1], [2, 2], [3, 3]].filter(([r]) => r !== 2 || !read.includes('2,2')) }), { read: async (...at) => { read.push(`${at}`); if (at[0] === 1) return false; if (at[0] === 3) throw new Error('no such scan'); return true; } });
  for (let i = 0; i < 12; i++) { await t.look({ lat: LAT, lon: LON }); await rest(); }
  assert.deepEqual(read, ['1,1', '2,2', '3,3'], 'each of them once, one after the other');
  assert.equal(t.blind, 'no such scan');
});

test('moves a house to where its walls stand in the picture', async () => {
  const t = new Town(async () => ({ buildings: [house('a', 0, 0), house('b', 30, 0), house('c', 0, 25)] }));
  await t.look({ lat: LAT, lon: LON });
  settled(t);
  const real = [[0, 0], [30, 0], [0, 25]], high = (x, z) => (real.some(([a, b]) => x > a + 1.9 && x < a + 13.1 && z > b - 0.6 && z < b + 7.6) ? 6 : 0), a = t.homes.get('a'), before = t.put(a).x; // everything lies 1.5 m further east, and 1 m further north
  await t.align(a, high, 1);
  assert.ok(Math.abs(a.x - before - 1.5) <= 0.5 && Math.abs(a.dz + 1) <= 0.5, `moved by ${a.dx} and ${a.dz}`);
});

test('houses the laser drew move together with their street, not with what the government or people drew', async () => {
  const moved = (id, x, z, more) => house(id, x, z, { moved: true, ...more }), t = new Town(async () => ({ buildings: [moved('f1', 0, 0), moved('f2', 25, 0), moved('f3', 50, 0), moved('l4', 75, 0), house('w5', 0, 22), house('w6', 25, 22), house('f7', 50, 22)] }));
  await t.look({ lat: LAT, lon: LON });
  settled(t);
  const real = [[0.5, 0], [25.5, 0], [50.5, 0], [75.5, 0]], wrong = [[2.6, 22], [27.6, 22]], roof = (list, x, z) => list.some(([a, b]) => x > a - 0.1 && x < a + 12.1 && z > b - 0.1 && z < b + 9.1), high = (x, z) => (roof(real, x, z) || roof(wrong, x, z) || (x > -4 && x < 3 && z > -2 && z < 11) ? 6 : 0); // a tall tree next to the first one
  for (const id of ['f1', 'f3', 'w5']) await t.align(t.homes.get(id), high, 1);
  const [a, c, w] = ['f1', 'f3', 'w5'].map((id) => t.homes.get(id));
  assert.ok(Math.abs((a.dx ?? 0) - 0.5) <= 0.5 && Math.abs((c.dx ?? 0) - 0.5) <= 0.5, `${a.dx} ${c.dx}`);
  assert.ok(Math.abs(w.dx - 2.5) <= 0.5, `${w.dx}`);
});

test('a better outline takes the place of the old one, and what is only a shadow goes', async () => {
  let list = [house('f1', 0, 0), house('f2', 40, 0), house('f3', 80, 0)];
  const changed = [], t = new Town(async () => ({ buildings: list }), { changed: (ids) => changed.push(...ids) });
  await t.look({ lat: LAT, lon: LON });
  settled(t);
  t.homes.get('f3').busy = true; // that one stands open
  list = [{ ...house('f1', 6, 5), moved: true }, { ...house('f1-1', -20, 5), moved: true }, { ...house('f3', 86, 5), moved: true }];
  await t.look({ lat: LAT + 0.0015, lon: LON });
  settled(t);
  assert.deepEqual([...t.homes.keys()].sort(), ['f1', 'f1-1', 'f3']);
  assert.deepEqual(changed, ['f1']);
  assert.ok(Math.abs(t.put(t.homes.get('f1')).corner[0] - 6) < 0.1 && Math.abs(t.put(t.homes.get('f3')).corner[0] - 80) < 0.1);
});

test('a ramp and what is parked on a lot are no houses, and where nothing stands none is near', async () => {
  const at = ([x, z]) => [LON + x / east, LAT - z / 110950], over = async () => sections([{ id: 1, kind: 'motorway', one: 1, lanes: 3, bridge: 1, layer: 1, pts: [[-60, 40], [0, 40], [80, 40]].map(at) }]);
  const lot = { ring: [[0, 60], [90, 60], [90, 110], [0, 110]].map(at), aisles: [] }, long = { ...house('l5', 0, 0), ring: ring(-20, 34, 40, 11) }, big = { ...house('l7', 0, 0), ring: ring(50, 70, 30, 20) };
  const t = new Town(async () => ({ buildings: [house('l1', 0, 0), long, house('w5', 10, 34), { ...house('l6', 0, 0), ring: ring(10, 70, 9, 7) }, big], lots: [lot] }), { over });
  await t.look({ lat: LAT, lon: LON });
  settled(t);
  assert.deepEqual(['l1', 'l5', 'w5', 'l6', 'l7'].map((id) => t.mistaken(t.homes.get(id))), [false, true, false, true, false]);
  assert.deepEqual(t.near(6, 4, 1).map((o) => o.home.id), ['l1']);
  t.homes.get('l1').none = true;
  assert.deepEqual([t.near(6, 4, 1).length, t.near(6, 4, 1, true).length], [0, 1]);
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
  assert.ok(t.parks(30, 10) && t.parks(175, 65) && t.parks(920, 15) && !t.parks(80, 10) && !t.parks(-300, 0)); // is there asphalt under this spot?
});

test('the strip along the walls of a house: the same squares as one by one, however crooked it is', () => {
  const ring = [[3, 4], [31, 2], [33, 19], [22, 20.5], [21, 12], [12, 13], [13, 27], [2, 26]], rim = 3.2, cell = 0.25, grid = [cell / 2, cell / 2, cell, cell], box = [-20, -20, 160, 140], some = new Map();
  fringe(ring, rim, grid, box, (i, j, x, z, far) => { some.set(`${i},${j}`, far); assert.ok(Math.abs(x - (i + 0.5) * cell) < 1e-9 && Math.abs(z - (j + 0.5) * cell) < 1e-9); });
  let n = 0;
  for (let i = box[0]; i <= box[2]; i++) for (let j = box[1]; j <= box[3]; j++) {
    const x = (i + 0.5) * cell, z = (j + 0.5) * cell, far = beside(ring, x, z), is = !within(ring, x, z) && far < rim - 1e-4, had = some.get(`${i},${j}`);
    if (is) { n++; assert.ok(Math.abs(had - far) < 2e-3, `${i}, ${j}: ${had} instead of ${far}`); } else if (far > rim + 1e-4 || within(ring, x, z)) assert.equal(had, undefined);
  }
  assert.ok(n > 5000);
});

test('questions that hang do not keep anybody from asking where something is about to hit', async () => {
  const t = new Town((lat, lon) => (lon > LON + 2000 / east ? new Promise(() => {}) : Promise.resolve({ buildings: [house('downtown', 0, 0)] })));
  settled(t);
  for (let i = 0; i < 9; i++) t.look({ lat: LAT, lon: LON + (3000 + 500 * i) / east }); // the morning of January 1: new ground, and the public map service takes minutes
  assert.equal(t.look({ lat: LAT, lon: LON }), null, 'whoever only flies by waits for a free line');
  assert.equal(t.knows(6, 4), false);
  await t.look({ lat: LAT, lon: LON }, undefined, true);
  assert.deepEqual(t.near(6, 4, 3).map((n) => n.home.id), ['downtown']);
  assert.ok(t.knows(6, 4) && t.knows(100, -100, 60) && !t.knows(170, 0, 12));
});

test('where nobody answers it is quiet for a while, everywhere else it goes on', async () => {
  const asked = [];
  let works = false;
  const t = new Town(async (lat, lon) => { const x = Math.round((lon - LON) * east); asked.push(x); if (x === 0 && !works) throw new Error('503'); return { buildings: [house(`h${x}`, x, 0)] }; });
  settled(t);
  await t.look({ lat: LAT, lon: LON });
  assert.equal(t.lost, '503');
  assert.equal(t.look({ lat: LAT, lon: LON }), null);
  await t.look({ lat: LAT, lon: LON + 400 / east });
  assert.deepEqual([asked, t.lost, t.near(406, 4, 3).length], [[0, 400], null, 1]);
  const now = performance.now.bind(performance);
  performance.now = () => now() + 2100;
  works = true;
  try { assert.equal(t.look({ lat: LAT, lon: LON }), null); await t.look({ lat: LAT, lon: LON }, undefined, true); } finally { performance.now = now; }
  assert.equal(t.near(6, 4, 3).length, 1, 'two seconds later something is about to hit there');
});

test('a part of it that nobody knows yet: what is known counts, and that the rest is not', async () => {
  const t = new Town(async () => ({ buildings: [house('a', 0, 0)], later: true, missing: [[4266, -7379]] }));
  settled(t);
  await t.look({ lat: LAT, lon: LON });
  assert.equal(t.near(6, 4, 3).length, 1);
  assert.equal(t.knows(6, 4), false);
});

test('a house that is not in the lists anymore is not lined up, and nothing breaks over that', async () => {
  const all = ['f1', 'f2', 'f3'].map((id, i) => house(id, 30 * i, 0)), t = new Town(async () => ({ buildings: all }));
  await t.look({ lat: LAT, lon: LON });
  settled(t);
  const high = (x, z) => (Math.abs(x - 15) < 60 && z > 0 && z < 9 ? 6 : 0), old = { ...t.homes.get('f1'), id: 'f0' }; // the lists know another one by now
  await t.align(old, high, 1);
  assert.equal(old.fit, undefined);
  await t.align(t.homes.get('f1'), high, 1);
  assert.ok(t.homes.get('f1').fit);
});
