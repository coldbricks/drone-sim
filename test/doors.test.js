// Doors, garages and steps: where the aerial photo sees the driveway, and as high as the ground is there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DOOR, doors, dug, land, lies, ramped, spot, steps, street } from '../src/doors.js';
import { over } from '../src/roof.js';
import { beside, measured, raise, survey, within } from '../src/real.js';
import { MADE } from '../src/kit.js';

const near = (a, b, e = 0.05) => assert.ok(Math.abs(a - b) < e, `${a} is not about ${b}`), RING = [[0, 8], [14, 8], [14, 0], [0, 0]];
const walls = (p) => p.map((a, i) => { const b = p[(i + 1) % p.length]; return { a, b, l: Math.hypot(b[0] - a[0], b[1] - a[1]) }; });

test('the ground around a house is known in its own measure, however it is turned', () => {
  for (const turn of [0, 0.7, -2]) {
    const s = { poly: [[-6, 4], [6, 4], [6, -4], [-6, -4]], turn, at: [20, 9] }, up = (x, z) => 0.1 * x - 0.05 * z, h = lies(land(s, up)), c = Math.cos(turn), n = Math.sin(turn);
    for (const [u, v] of [[0, 0], [5.5, -3.2], [-7.9, 6.1]]) near(h(u, v), up(20 + u * c + v * n, 9 + v * c - u * n), 1e-3);
  }
});

test('a spot out of a wall lies outside of the house', () => {
  const p = survey({ id: 'w1', kind: 'house', floors: 2 }, RING).poly;
  for (const w of walls(p)) { const q = spot(w, w.l / 2, 1.5); assert.ok(!within(p, ...q)); near(beside(p, ...q), 1.5, 1e-6); near(beside(p, ...spot(w, 1, 0)), 0, 1e-6); }
});

const seen = (all, hard) => all.flatMap((w, i) => { const l = []; for (let t = 0.6; t < w.l - 0.4; t += 0.8) for (let far = 1.7; far < 20; far += 1.1) l.push({ i, t, far, hard: hard(i, t, far) }); return l; });

test('the driveway shows where the garage is, a road only which side is the front', () => {
  const all = walls([[-7, 4], [7, 4], [7, -4], [-7, -4]]), way = street(all, seen(all, (i, t) => (i === 0 && t > 6 && t < 12 ? 0.95 : 0.1)));
  assert.equal(way.drive.wide, 4.9);
  near(way.drive.x, 2, 0.9); near(way.drive.z, 4);
  near(way.front[1], 1); near(way.front[0], 0);
  assert.equal(street(all, seen(all, (i, t) => (i === 2 && t > 3 && t < 6.2 ? 0.95 : 0.1))).drive.wide, 2.6, 'a narrow one');
  const road = street(all, seen(all, (i, t, far) => (i === 1 && far > 9 ? 0.9 : 0.05)));
  assert.equal(road.drive, null);
  near(road.front[0], 1);
  assert.equal(street(all, seen(all, () => 0.1)), null, 'nothing but lawn');
});

test('no door opens into a slope, and a garage only where one can drive in', () => {
  const p = [[-7, 4], [7, 4], [7, -4], [-7, -4]], flat = land({ poly: p, turn: 0, at: [0, 0] }, () => 0), hill = land({ poly: p, turn: 0, at: [0, 0] }, (x, z) => (z > 0 ? 1.8 : 0)), W = [walls(p), walls(p)], way = { front: [0, 1], drive: { x: 2, z: 4, out: [0, 1], wide: 4.9 } };
  const a = doors({ H: 2.75, land: flat, way, kind: 'house' }, W);
  assert.ok(a.garage && a.garage.f === 0 && Math.abs(a.garage.x - 2) < 0.1);
  assert.ok(a.entry && a.entry.f === 0 && a.entry.out[1] > 0.9, 'the front door looks to the street');
  assert.ok(a.entry.at + DOOR < a.garage.at || a.entry.at > a.garage.at + a.garage.wide, 'beside the garage');
  const b = doors({ H: 2.75, land: hill, way, kind: 'house' }, W), h = lies(hill);
  assert.equal(b.garage, null, 'more than a meter over the driveway');
  assert.ok(b.entry.high - h(b.entry.x + b.entry.out[0], b.entry.z + b.entry.out[1]) > -0.13);
  assert.deepEqual(doors({ H: 2.5, land: flat, way, kind: 'shed' }, W), { entry: null, garage: null });
  near(dug(h, W[0][0], 3, 1, 0.25), 1.55);
});

test('steps go down to the lawn, one like the other', () => {
  const list = steps({ x: 0, z: 4, out: [0, 1], high: 1.27 }, 0.05);
  assert.ok(list.length === 7 && list[0].deep > 1, `${list.length} steps`);
  near(list[0].high, 1.25);
  for (let i = 1; i < list.length; i++) { near(list[i - 1].high - list[i].high, 1.2 / 7, 1e-6); assert.ok(list[i].z > list[i - 1].z); }
  assert.deepEqual(steps({ x: 0, z: 4, out: [0, 1], high: 0.3 }, 0.25), []);
});

test('the driveway goes up to the garage and is the lawn again some meters on', () => {
  const r = [{ x: 0, z: 0, out: [1, 0], half: 2.5, high: 1, flat: 0.5, long: 4.6, soft: 0.9 }];
  near(ramped(r, 0.2, 1, 0), 1, 1e-6); near(ramped(r, 4.59, 0, 0), 0, 0.01); near(ramped(r, 2.5, 0, 0), 0.5, 0.05); near(ramped(r, 0.2, 3.5, 0), 0, 1e-6); near(ramped(r, 0.2, 0, 2), 1, 1e-6);
  assert.equal(ramped(r, -2, 0, 0.3), 0.3, 'not inside the house');
  for (let far = 0, was = 1; far < 4.6; far += 0.1) { const h = ramped(r, far, 0, 0); assert.ok(h <= was + 1e-9); was = h; }
});

/** The grid a house gets from the laser. */
function grid(ring, high) {
  const X = ring.map((p) => p[0]), Z = ring.map((p) => p[1]), s = 0.6, x = Math.min(...X) - 0.5, z = Math.min(...Z) - 0.5, nx = Math.ceil((Math.max(...X) + 0.5 - x) / s), nz = Math.ceil((Math.max(...Z) + 0.5 - z) / s);
  let h = '';
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const u = x + (i + 0.5) * s, v = z + (j + 0.5) * s; h += String.fromCharCode(within(ring, u, v) ? Math.round(high(u, v) / 0.1) : 255); }
  return { x, z, s, nx, nz, u: 0.1, h: btoa(h) };
}

test('on a slope the garage is as high as the driveway, the roof stays where the laser saw it, and a cellar lies half in the ground', () => {
  const roof = { kind: 'gable', way: 0, eave: 7.4, rise: 2.4 }, s = survey({ id: 'w9', kind: 'house', scan: grid(RING, (x, z) => over(roof, [0, 0, 14, 8], x, z)) }, RING), up = (x, z) => 1.75 * Math.max(0, Math.min(1, z / 8)); // the lowest ground is behind the house, the street 1.75 m higher
  s.land = land(s, up);
  const top = (r) => r.base + r.floors * r.H - (r.sink ?? 0), plain = measured(s);
  assert.equal(plain.sink ?? 0, 0);
  const c = Math.cos(s.turn), n = Math.sin(s.turn), own = (x, z) => { const u = x - s.at[0], v = z - s.at[1]; return [u * c - v * n, u * n + v * c]; }, o = [own(4, 8), own(4, 9)], out = [o[1][0] - o[0][0], o[1][1] - o[0][1]];
  const line = Math.max(...s.poly.map((p) => p[0] * out[0] + p[1] * out[1])), m = own(4, 0), k = line - (m[0] * out[0] + m[1] * out[1]);
  s.way = { front: out, drive: { x: m[0] + k * out[0], z: m[1] + k * out[1], out, wide: 4.9 } };
  const r = measured(s);
  assert.ok(r.sink > 0.5 && r.sink < 2.6, `${r.sink} m deeper`);
  near(top(r), top(plain), 0.35);
  assert.ok(r.doors.garage, 'it has a garage');
  assert.equal(r.doors.garage.f, 1);
  near(r.doors.garage.high - r.sink, 1.75 + 0.1, 0.3);
  assert.ok(r.doors.entry, 'and a front door');
  const blocks = raise(r), gate = blocks.filter((b) => b.s[0] > 4.5 && b.s[1] > 0.4 && b.s[1] < 0.6 && b.s[2] < 0.06), h = lies(r.land);
  assert.equal(gate.length, 4, 'four rows of boards that roll up');
  for (const b of blocks) if (b.m === MADE.glass && b.p[1] < r.base + r.H) for (const [x, z] of [[b.p[0], b.p[2]]]) { const w = walls(r.poly).find((q) => Math.abs((x - q.a[0]) * (q.b[1] - q.a[1]) - (z - q.a[1]) * (q.b[0] - q.a[0])) / q.l < 0.3); if (w) assert.ok(b.p[1] + b.s[1] / 2 > h(x, z) - 0.05, `a window in the ground: ${b.p}`); }
});
