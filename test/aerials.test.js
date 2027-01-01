// Where the towers of the FAA's list are, what flies into them or their wires, and what of a picture belongs to one of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Object3D, Vector3 } from 'three';
import { Aerials, between, ends, feet, meets, rebuilt, shape, touches, tower } from '../src/aerials.js';

const LINE = ['17-000055', 'TOWER', 41.234167, -89.660833, 113.4, 97.5, 'R', 'P', 3, 15], POLE = ['17-021354', 'TOWER', 41.241533, -89.620344, 32.3, 80, 'N', 'N', 1, 6];

test('a line of the list becomes a tower', () => {
  const t = tower(LINE), p = tower(POLE), chimney = tower(['1', 'STACK', 42.5, -73.7, 75.6, 10, 'D', 'N', 5, 76]), mill = tower(['2', 'WINDMILL', 41.5, -89.6, 152, 258, 'R', 'W', 1, 76]);
  assert.equal(t.name, 'mast.guyed.114.b');
  assert.deepEqual([t.guys.length, t.vague, t.off, feet(t)], [9, 15, undefined, '370 FEET']);
  assert.equal(p.name, 'mast.pole.33.g');
  assert.equal(chimney.name, 'mast.stack.75.g');
  assert.equal(mill.name, null, 'a wind turbine is in the picture anyway');
  assert.ok(mill.lamps.length > 0, 'but not its lights');
  assert.deepEqual(tower(LINE), t, 'the same line gives the same tower');
});

test('how close two pieces of a line come', () => {
  assert.equal(between([0, 0, 0], [10, 0, 0], [5, -5, 3], [5, 5, 3]), 3);
  assert.equal(between([0, 0, 0], [0, 0, 0], [3, 4, 0], [3, 4, 9]), 5);
  assert.ok(Math.abs(between([0, 0, 0], [10, 0, 0], [12, 0, 0], [20, 0, 0]) - 2) < 1e-9);
  assert.ok(Math.abs(between([0, 0, 0], [1, 1, 1], [0, 0, 1], [1, 1, 2]) - Math.hypot(1, 1, 2) / 3) < 1e-9);
});

test('a drone hits the mast, or one of its wires, or nothing', () => {
  const t = tower(LINE), [a, b] = ends(t, 6), mid = a.map((v, i) => (v + b[i]) / 2);
  assert.deepEqual(touches(t, [0, 50, 0], 0.2), { wire: null });
  assert.deepEqual(touches(t, mid, 0.2), { wire: 6 });
  assert.equal(touches(t, [mid[0], mid[1] + 1.5, mid[2]], 0.2), null);
  assert.equal(touches(t, [0, 125, 0], 0.2), null);
  t.feet = t.guys.map(() => 10); // on a slope
  assert.equal(touches(t, mid, 0.2), null);
  assert.deepEqual(touches(t, [mid[0], mid[1] + 5, mid[2]], 0.2), { wire: 6 });
});

test('what flies at it is seen coming, half a second before', () => {
  const t = tower(LINE), at = (z, more = {}) => meets(t, { p: [0, 60, z], v: [0, 0, -40], r: 0.7, ...more });
  assert.equal(at(60), null, 'not yet');
  assert.ok(at(20) > 0.35 && at(20) < 0.6);
  assert.equal(at(20, { v: [0, 0, 40] }), null, 'it flies away');
  const [a, b] = ends(t, 6), mid = a.map((v, i) => (v + b[i]) / 2), side = [b[2] / Math.hypot(b[0], b[2]), 0, -b[0] / Math.hypot(b[0], b[2])], from = mid.map((v, i) => v - 12 * side[i]);
  assert.ok(meets(t, { p: from, v: side.map((v) => 40 * v), r: 0.7 }) !== null, 'a ball through a wire');
  assert.equal(meets(t, { p: from, v: side.map((v) => 40 * v), r: 0.2 }), null, 'a brick flies past it');
});

test('of a picture only what hangs together with its top belongs to it', () => {
  const blob = (x, z, r, high) => { const list = []; for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) if (Math.hypot(i - x, j - z) < r) list.push([i, high - 2 * Math.hypot(i - x, j - z), j]); return list; };
  const s = shape([...blob(4, -3, 2.5, 58), ...blob(-6, 5, 3, 41)], 60);
  assert.ok(Math.hypot(s.x - 4, s.z + 3) < 0.3 && s.r > 1.5 && s.r < 3, JSON.stringify(s));
  assert.equal(shape([], 60), null);
  assert.equal(shape(blob(0, 0, 3, 22), 60), null, 'only trees');
  assert.equal(shape(blob(0, 0, 14, 60).map(([x, , z]) => [x, 55, z]), 60), null, 'a building');
  assert.ok(shape([[1, 31, 2]], 32), 'a slim pole is met only once');
});

test('one that turns out to be wide gets legs', () => {
  const t = tower(POLE), lamps = t.lamps.length;
  rebuilt(t, 'lattice');
  assert.equal(t.name, 'mast.lattice.30.g');
  assert.deepEqual([t.spec.kind, t.high, t.lamps.length], ['lattice', 30, lamps]);
});

/** A flat world with one lump in it, as Google shows a tower, and a smashing that only writes down what it is told. */
function place(line, { lump = null, open = null } = {}) {
  const geo = new Group(), told = [], light = { uniforms: {}, dress(m) { m.onBeforeCompile = () => {}; } }, k = Math.cos(42.7 * Math.PI / 180) * 111_320, spot = (lat, lon) => [(lon - line[3]) * k, -(lat - line[2]) * 111_000];
  const world = { geo, open, toEarth: (p) => ({ lat: line[2] - p.z / 111_000, lon: line[3] + p.x / k }), toWorld: (lat, lon, h, out) => { const [x, z] = spot(lat, lon); return out.set(x, h, z); }, frame: (lat, lon, h, turn, m) => { const [x, z] = spot(lat, lon); m.makeTranslation(x, 0, z); }, hit: (from, dir, far) => { const high = lump && Math.hypot(from.x - lump.x, from.z - lump.z) < lump.r ? lump.high : 0, y = line[5] + high; return from.y >= y && from.y - far <= y ? new Vector3(from.x, y, from.z) : null; } };
  const wreck = { on: true, failed: false, clock: 5, known: [{ x: 0, z: 0, half: 128 }], group: new Group(), balls: [], under: null, groundAt: () => null, garaged: () => true, garage: async () => {}, threats: () => ({ balls: [...wreck.balls], bits: [] }), lands: () => null, into: (v) => v.toArray(), toward: (v) => v.toArray(), joint: () => null, unveil: (...a) => { told.push(['unveil', ...a]); return true; }, veil: (key) => told.push(['veil', key]), snip: (item, list) => told.push(['snip', list]), ride: async (o, seen) => { told.push(['ride', o]); seen(null, { cut: new Map(), guys: [], peak: 0, first: 9 }); return true; } };
  const a = new Aerials({ world, light, wreck, ask: async (row, col) => ({ list: row === Math.floor(2 * line[2]) && col === Math.floor(2 * line[3]) ? [line] : [] }) }), camera = new Object3D(), pos = new Vector3(40, line[5] + 30, 150);
  camera.position.copy(pos); camera.updateMatrixWorld();
  let now = 1000;
  const run = async (sec) => { for (let i = 0; i < sec * 20; i++) { now += 50; a.tick(now, 0.05, { pos, camera, pixel: 0.001, wide: -1, dark: 0, sea: 0 }); a.meet(now, { kind: { tough: false }, crashed: null, pos, vel: new Vector3() }); if (i % 10 === 0) await null; } };
  return { a, run, told, wreck, t: () => a.towers[0], foot: () => { const t = a.towers[0]; return new Vector3(t.x, t.y, t.z).applyMatrix4(a.group.matrixWorld); } }; // foot: in the scene
}

test('ours goes where the picture shows a stout one, and the picture is opened there', async () => {
  const line = ['1', 'TOWER', 42.7, -73.8, 60, 100, 'R', 'N', 1, 6], p = place(line, { lump: { x: 5, z: -3, r: 2.6, high: 58 } });
  await p.run(12);
  const foot = p.foot(), [what, key, at, r, tall] = p.told[0];
  assert.ok(Math.hypot(foot.x - 5, foot.z + 3) < 0.4, `${foot.x}, ${foot.z}`);
  assert.deepEqual([what, key, tall], ['unveil', '1', 60]);
  assert.ok(Math.hypot(at.x - 5, at.z + 3) < 0.4 && r > 4 && r < 9);
  assert.equal(p.a.stands, 1);
  p.wreck.on = false;
  await p.run(0.2);
  assert.equal(p.a.stands, 0, 'without the smashing there is no hole, and the one in the picture is enough');
});

test('where the picture shows none ours stands where the list says', async () => {
  const p = place(['1', 'TOWER', 42.7, -73.8, 60, 100, 'R', 'N', 1, 6]);
  await p.run(0.3);
  assert.equal(p.a.stands, 0, 'not before somebody has looked');
  await p.run(12);
  assert.equal(p.a.stands, 1);
  assert.deepEqual([p.t().twin, p.told.length], [false, 0]);
  assert.ok(Math.hypot(p.foot().x, p.foot().z) < 0.01);
  const slim = place(['2', 'TOWER', 42.7, -73.8, 150, 100, 'R', 'P', 1, 76]);
  await slim.run(1.2);
  assert.equal(slim.a.stands, 1, 'a slim one is there at once');
});

test('where the list is not sure, ours goes to the one in the picture, or nowhere', async () => {
  const line = ['1', 'STACK', 41.7, -89.8, 75, 100, 'D', 'N', 1, 76], there = place(line, { lump: { x: 47, z: -31, r: 3.4, high: 74 } });
  await there.run(70);
  assert.ok(Math.hypot(there.foot().x - 47, there.foot().z + 31) < 2, `${there.foot().toArray()}`);
  assert.equal(there.a.stands, 1);
  const gone = place(line);
  await gone.run(70);
  assert.equal(gone.t().twin, false);
  assert.equal(gone.a.stands, 0);
});

test('three in a row: every one of ours stands where another one stands', () => {
  const row = [-12, 0, 12].flatMap((x) => [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].map(([a, b]) => [x + a, 74 + (x === 0 ? 1 : 0), b]));
  const first = shape(row, 75, 4), rest = row.filter(([x]) => Math.abs(x - first.x) > first.r + 2.5), second = shape(rest, 75, 4);
  assert.ok(Math.abs(first.x) < 0.1 && Math.abs(Math.abs(second.x) - 12) < 0.1, `${first.x} ${second.x}`);
});

test('a bomb at an anchor: the physics gets the mast, and then the wires of that side are cut', async () => {
  const p = place(['2', 'TOWER', 42.7, -73.8, 90, 100, 'R', 'P', 1, 6]);
  await p.run(3);
  const [, b] = ends(p.t(), 0), foot = p.foot();
  p.a.boom(new Vector3(foot.x + b[0] + 1, foot.y + b[1], foot.z + b[2]), 10);
  await p.run(0.3);
  const ride = p.told.find(([w]) => w === 'ride')[1];
  assert.equal(ride.kind, 'mast.guyed.90.b');
  assert.equal(ride.feet.length, 9);
  assert.deepEqual(p.told.filter(([w]) => w === 'snip').map(([, l]) => l), [[0, 3, 6]]);
  assert.equal(p.a.hit(new Vector3(foot.x, foot.y + 40, foot.z), 0.2), null, 'from now on the physics says what is in the way');
  p.a.clear();
  assert.ok(p.a.hit(new Vector3(foot.x, foot.y + 40, foot.z), 0.2), 'it stands again');
});

test('a ball on its way to the mast brings it into the physics just in time', async () => {
  const p = place(['2', 'TOWER', 42.7, -73.8, 90, 100, 'R', 'P', 1, 6]);
  await p.run(3);
  p.wreck.balls = [{ id: 1, p: [0, 150, 60], v: [0, 0, -34], r: 0.7, boom: 0 }];
  await p.run(0.2);
  assert.equal(p.told.filter(([w]) => w === 'ride').length, 0);
  p.wreck.balls[0].p = [0, 150, 15];
  await p.run(0.2);
  assert.equal(p.told.filter(([w]) => w === 'ride').length, 1);
});
