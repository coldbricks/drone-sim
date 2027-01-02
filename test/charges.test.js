import assert from 'node:assert/strict';
import test from 'node:test';
import { arrived, cloud, kindle, load, sap, shell, spread, station, tank, cellar } from '../src/charges.js';

const box = (w, h, d, step) => { const P = []; for (let y = 0.5; y < h; y += step) for (let x = -w / 2; x <= w / 2; x += step) for (let z = -d / 2; z <= d / 2; z += step) P.push(x, y, z, 0, 0, 0, 0, 1); return Float32Array.from(P); };

test('what is heavier goes off harder, and nothing goes off harder than the meteor', () => {
  const balls = [250, 1814, 10886, 32659, 90718].map((kg) => shell(kg).reach), cars = [1100, 1600, 2600, 9000, 30000].map((kg) => tank(kg, () => 0.5).reach), trees = [3, 8, 15, 30].map((h) => sap({ h, r: 0.25 * h }, () => 0.5).reach);
  for (const l of [balls, cars, trees]) l.reduce((a, b) => { assert.ok(b >= a); return b; });
  assert.ok(balls.at(-1) < 19 && balls[1] > 5 && balls[1] < 8);
  assert.ok(shell(1814).fuse > 0.05, 'it gets through the wall first');
  assert.ok(tank(1500).gas && !shell(1814).gas && !sap({ h: 12, r: 3 }).gas); // gas burns, and digs no hole in the road
  for (let i = 0; i < 50; i++) { assert.ok(tank(1500).in >= 0.3 && tank(1500).in <= 1.5); const t = sap({ h: 12, r: 3 }); assert.ok(t.in > 0 && t.in < 0.6); }
});

test('the black cloud of real explosives is as large as in the footage', () => {
  assert.ok(Math.abs(2 * cloud(600) - 54) < 2, 'two bombs of 1,100 pounds, a second after they went off');
  assert.ok(cloud(4800) / cloud(600) > 1.99 && cloud(4800) / cloud(600) < 2.01, 'eight times as much makes it twice as wide');
  for (const kg of [250, 1814, 10886, 90718]) assert.ok(Math.abs(cloud(shell(kg).tnt) / shell(kg).reach - 1.6) < 0.12, 'a steel ball breaks as far as it looks');
  for (const how of [tank(1500), sap({ h: 12, r: 3 }), load(8, 7)]) assert.ok(!how.tnt, 'gasoline, sap and kitchen gas burn orange, and for longer');
});

test('a house has one charge, and a tower many', () => {
  assert.equal(load(8, 7).n, 1);
  assert.equal(load(3, 3).n, 1);
  assert.ok(load(8, 45).n >= 3 && load(14, 60).n === 9);
});

test('the charges of a tower are far from each other, and go off from the bottom to the top', () => {
  const P = box(12, 48, 12, 1.5), n = P.length / 8, list = spread(P, 0, n, 6, () => 0.5);
  assert.equal(list.length, 6);
  const at = list.map(({ i }) => [...P.subarray(8 * i, 8 * i + 3)]);
  for (let k = 1; k < 6; k++) { assert.ok(at[k][1] >= at[k - 1][1]); assert.ok(list[k].in > list[k - 1].in); }
  for (let a = 0; a < 6; a++) for (let b = 0; b < a; b++) assert.ok(Math.hypot(...at[a].map((v, k) => v - at[b][k])) > 9);
});

test('the one of a house is in the middle, close to the floor, and in a piece that is still there', () => {
  const P = box(12, 6, 9, 0.75), n = P.length / 8;
  for (let i = 0; i < n; i++) if (Math.hypot(P[8 * i], P[8 * i + 1] - 1.9, P[8 * i + 2]) < 1) P[8 * i + 3] = 1; // these are gone
  const [{ i }] = spread(P, 0, n, 1), p = P.subarray(8 * i, 8 * i + 4);
  assert.ok(p[3] === 0 && Math.hypot(p[0], p[2]) < 3 && p[1] < 4);
  P.fill(1);
  assert.deepEqual(spread(P, 0, n, 1), []);
});

test('an explosion takes the trees around it along, and a wood does not go on forever', () => {
  let s = 3;
  const luck = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, wood = Array.from({ length: 900 }, (_, i) => ({ x: 6 * (i % 30) + 2 * luck(), z: 6 * Math.floor(i / 30) + 2 * luck(), h: 14, r: 3 }));
  assert.ok(kindle([{ x: 1, z: 1, r: 2 }, { x: 60, z: 0, r: 2 }, { x: 2, z: 0, r: 2, down: true }, { x: 0, z: 2, r: 2, lit: true }], 0, 0, 5, 0, luck).join() === '0');
  let now = [{ x: 90, z: 90, away: 0, reach: 6 }], all = 0, most = 0;
  while (now.length) { const next = []; for (const e of now) for (const i of kindle(wood, e.x, e.z, e.reach, e.away, luck)) { wood[i].lit = true; all++; most = Math.max(most, e.away); next.push({ x: wood[i].x, z: wood[i].z, away: e.away + 1, reach: sap(wood[i], luck).reach }); } now = next; }
  assert.ok(all > 7 && all < 80, `${all} trees, ${most} away`);
});

/** Something that was thrown, step by step: brake(v, t) takes speed from it on top of gravity. Gives after how many seconds it has arrived, or null. */
const flies = ({ v, y = 100, r = 0.42, through = false, brake = () => [0, 0, 0], low = -1e4, secs = 6 }) => {
  const b = { r, through, whole: Math.hypot(...v) }, dt = 1 / 120, q = [0, y, 0];
  let was = [...v];
  for (let t = dt; t < secs; t += dt) {
    const a = brake(was, t), u = was.map((x, k) => x + (a[k] - (k === 1 ? 9.81 : 0)) * dt);
    u.forEach((x, k) => { q[k] += x * dt; });
    if (arrived(b, { q, u, jolt: Math.hypot(...u.map((x, k) => x - was[k])), dt, low })) return t;
    was = u;
  }
  return null;
};

test('nothing that was thrown stays there as a dud', () => {
  assert.equal(flies({ v: [34, 20, 0], y: 3000 }), null, 'in the air it has not arrived, also where it turns around');
  assert.equal(flies({ v: [0, 9, 0], y: 3000 }), null, 'straight up and down');
  assert.equal(flies({ v: [120, -100, 0], y: 3000, brake: (v) => v.map((x) => -0.02 * x) }), null, 'the air alone does not stop it');
  const sand = (v, t) => (t > 1 ? v.map((x, k) => -8 * x + (k === 1 ? 9.81 : 0)) : [0, 0, 0]); // it runs into something soft: no moment of that is a jolt of 7 m/s
  assert.ok(flies({ v: [40, 0, 0], brake: sand }) < 1.1);
  assert.ok(flies({ v: [140, -90, 0], brake: sand, through: true }) < 1.3, 'the meteor, too, although it goes through houses');
  const lies = (v) => [-4 * v[0], 9.81 - 4 * v[1], -4 * v[2]];
  assert.ok(flies({ v: [0.8, 0, 0], brake: lies }) < 0.5, 'put down softly');
});

test('a meteor on the ground does not wait, one in a house may go on', () => {
  const hit = (v, t) => (t > 1 && t < 1.05 ? v.map((x) => -9 * x) : [0, 0, 0]);
  assert.ok(flies({ v: [0, -100, 0], through: true, r: 2.5, brake: hit, low: -6, secs: 3 }) < 1.1);
  assert.equal(flies({ v: [0, -100, 0], through: true, r: 2.5, brake: hit, low: -1e4, secs: 3 }), null);
});

test('a cellar is where the street is, no matter if the house was opened before', () => {
  const street = [-34, -34.5, -33.8, null, -34.2, undefined, -35, -34];
  assert.ok(Math.abs(cellar(72, 106, street) + 35) < 1e-9, 'from the roof of a tower nobody has touched yet');
  assert.equal(cellar(-34, 106, street), -34, 'from the ground of one that is open already: not a whole tower deeper');
  assert.equal(cellar(12, 8, [11, 9.5, 10, 12.5, 13, 14, 12, 11]), 12, 'on a slope, in an open house');
  assert.ok(cellar(20, 8, [20, 20, 12, 11.5, 20, 20, 12, 20]) >= 11 && cellar(20, 8, [20, 20, 12, 11.5, 20, 20, 12, 20]) <= 12, 'a row house with neighbors on both sides');
  assert.equal(cellar(30, 8, [22, 15, 14, 22, 23, 22, 22, 22]), 21, 'never much deeper than the house is high');
  assert.equal(cellar(5, 8, []), 5);
});

test('at a gas station the pumps go first and the tanks after them, and none of it digs like a bomb', () => {
  for (const luck of [0, 0.5, 1]) {
    const all = station(() => luck);
    assert.ok(all.length >= 3 && all.every((c) => c.gas && !c.tnt), 'gasoline, all of it');
    all.reduce((a, b) => { assert.ok(b.in > a.in + 0.5, 'one after the other, never as one bang'); assert.ok(b.reach < a.reach); return b; });
    assert.ok(all[0].in >= 1 && all.at(-1).in < 5, 'time to see it coming, and no more than that');
  }
});
