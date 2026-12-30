import assert from 'node:assert/strict';
import test from 'node:test';
import { Under, lift } from '../src/under.js';

const SIDE = 256, high = (lat, lon) => 100 + 2000 * (lat - 42.7) - 3000 * (lon + 73.8); // a plane that leans
const square = (row, col) => Float32Array.from({ length: SIDE * SIDE }, (_, k) => high((row + 1) / 50 - (Math.floor(k / SIDE) + 0.5) / SIDE / 50, col / 50 + (k % SIDE + 0.5) / SIDE / 50));

test('it knows the ground at every spot, also where two squares meet', async () => {
  const asked = [], u = new Under(async (r, c) => { asked.push([r, c]); return square(r, c); });
  assert.equal(u.at(42.7051, -73.7951), null);
  u.near(42.7001, -73.8001);
  await new Promise((ok) => { setTimeout(ok, 5); });
  assert.equal(asked.length, 4);
  for (const [lat, lon] of [[42.7001, -73.8001], [42.70003, -73.80002], [42.69999, -73.7999], [42.7003, -73.7999]]) assert.ok(Math.abs(u.at(lat, lon) - high(lat, lon)) < 0.02, `${lat}, ${lon}: ${u.at(lat, lon)} and not ${high(lat, lon)}`);
  u.near(42.7001, -73.8001);
  assert.equal(asked.length, 4, 'it asks once');
});

test('it knows a lake when it sees one', async () => {
  const lake = (lat, lon) => (Math.hypot(lat - 42.71, (lon + 73.79) * 0.73) < 0.004 ? 91.2 : 91.2 + 900 * Math.abs(lat - 42.71)), u = new Under(async (row, col) => Float32Array.from({ length: SIDE * SIDE }, (_, k) => lake((row + 1) / 50 - (Math.floor(k / SIDE) + 0.5) / SIDE / 50, col / 50 + (k % SIDE + 0.5) / SIDE / 50)));
  assert.equal(u.wet(42.71, -73.79), false, 'nothing is known yet');
  u.near(42.71, -73.79);
  await new Promise((ok) => { setTimeout(ok, 5); });
  assert.equal(u.wet(42.71, -73.79), true);
  assert.equal(u.wet(42.7125, -73.788), true);
  assert.equal(u.wet(42.7185, -73.79), false);
});

test('where nobody knows anything it says so', async () => {
  const u = new Under(async (r) => { if (r % 2) throw new Error('no'); return new Float32Array(SIDE * SIDE); });
  u.near(42.7051, -73.7951);
  u.near(42.7251, -73.7951);
  await new Promise((ok) => { setTimeout(ok, 5); });
  assert.equal(u.at(42.7051, -73.7951), null);
  assert.equal(u.at(42.7251, -73.7951), null);
});

test('the ground is always just as far away, trees and roofs are not', () => {
  let n = 5;
  const luck = () => { n = (n * 16807) % 2147483647; return n / 2147483647; }, ground = Array.from({ length: 300 }, () => -31.4 + 0.12 * (luck() - 0.5)), wood = Array.from({ length: 3000 }, () => -31.4 + 6 + 16 * luck());
  assert.ok(Math.abs(lift([...ground, ...wood]) + 31.4) < 0.1);
  assert.ok(Math.abs(lift(ground) + 31.4) < 0.1);
  assert.equal(lift(ground.slice(0, 20)), null);
  assert.equal(lift(Array.from({ length: 2000 }, () => 100 * luck())), null);
});
