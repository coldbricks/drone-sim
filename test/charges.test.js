import assert from 'node:assert/strict';
import test from 'node:test';
import { kindle, load, sap, shell, spread, tank } from '../src/charges.js';

const box = (w, h, d, step) => { const P = []; for (let y = 0.5; y < h; y += step) for (let x = -w / 2; x <= w / 2; x += step) for (let z = -d / 2; z <= d / 2; z += step) P.push(x, y, z, 0, 0, 0, 0, 1); return Float32Array.from(P); };

test('what is heavier goes off harder, and nothing goes off harder than the meteor', () => {
  const balls = [250, 1814, 10886, 32659, 90718].map((kg) => shell(kg).reach), cars = [1100, 1600, 2600, 9000, 30000].map((kg) => tank(kg, () => 0.5).reach), trees = [3, 8, 15, 30].map((h) => sap({ h, r: 0.25 * h }, () => 0.5).reach);
  for (const l of [balls, cars, trees]) l.reduce((a, b) => { assert.ok(b >= a); return b; });
  assert.ok(balls.at(-1) < 19 && balls[1] > 5 && balls[1] < 8);
  assert.ok(shell(1814).fuse > 0.05, 'it gets through the wall first');
  assert.ok(tank(1500).gas && !shell(1814).gas && !sap({ h: 12, r: 3 }).gas); // gas burns, and digs no hole in the road
  for (let i = 0; i < 50; i++) { assert.ok(tank(1500).in >= 0.3 && tank(1500).in <= 1.5); const t = sap({ h: 12, r: 3 }); assert.ok(t.in > 0 && t.in < 0.6); }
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
