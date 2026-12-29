// ANIMAL RESCUE: everything is where it can be found, runs from the drone when it comes too close, and the clock is honest.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BATTERY, CLOSE, Field, HINTS, KINDS, MISSIONS, Rescue, Seen, WRONG } from '../src/rescue.js';

/** A field of 640 m with woods in the west and a few single trees, on a gentle slope. */
const N = 320, HALF = 320, field = (() => { const px = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + 0.5) * 2 - HALF, z = HALF - (j + 0.5) * 2, wood = x < -150 || Math.hypot(x - 60, z + 40) < 7 || Math.hypot(x + 20, z - 90) < 6; px[j * N + i] = 5000 + 0.05 * x + (wood ? 9 + 3 * Math.sin(i * 1.7) * Math.cos(j * 2.1) : 0); } return new Field(px, N, HALF); })();
const far = { x: 1e4, z: 1e4, up: 100 };

test('it knows open ground from trees', () => {
  assert.ok(field.open(20, 0) && field.open(200, -200));
  assert.ok(!field.open(60, -40), 'a single tree');
  assert.ok(!field.open(-190, 50), 'the woods');
  assert.ok(!field.open(400, 0), 'outside');
  assert.ok(Math.abs(field.high(100, 0) - 5005) < 0.2);
});

test('every mission puts the lost animal on open ground, inside of the field and away from the start', () => {
  for (const m of MISSIONS) for (let seed = 1; seed < 40; seed++) {
    const r = new Rescue({ ...m, reach: Math.min(m.reach, 300) }, field, [0, 290], seed), { lost, animals } = r;
    assert.equal(lost.kind, m.kind);
    assert.equal(animals.filter((a) => a.lost).length, 1);
    assert.equal(animals.length, 1 + Object.values(m.others).reduce((a, b) => a + b, 0));
    assert.ok(field.open(lost.x, lost.z), `${m.id} ${seed}`);
    assert.ok(Math.hypot(lost.x, lost.z) <= 300 && Math.hypot(lost.x, lost.z - 290) > 100, `${m.id} ${seed}: ${Math.hypot(lost.x, lost.z - 290)} m from the start`);
    for (const a of animals) assert.ok(KINDS[a.kind]);
  }
});

test('they live there for half an hour without leaving the field or walking into trees', () => {
  for (const m of MISSIONS.slice(0, 3)) {
    const r = new Rescue({ ...m, reach: 280 }, field, [0, 290], 7);
    let walked = 0, bad = 0, n = 0;
    for (let t = 0; t < 1700; t += 0.1) { const was = r.animals.map((a) => [a.x, a.z]); r.tick(0.1, far); r.animals.forEach((a, i) => { walked += Math.hypot(a.x - was[i][0], a.z - was[i][1]); if (t % 1 < 0.1) { n++; if (!field.open(a.x, a.z, 0.5)) bad++; } assert.ok(Math.hypot(a.x, a.z) < 335); }); }
    assert.ok(walked > 100, 'they move');
    assert.ok(bad / n < 0.02, `${m.id}: ${bad} of ${n} in a tree`);
  }
});

test('who comes too close makes them run', () => {
  const r = new Rescue({ ...MISSIONS[0], reach: 280 }, field, [0, 290], 3), a = r.lost, x = a.x, z = a.z;
  r.tick(0.05, { x: a.x + 20, z: a.z, up: 60 });
  assert.notEqual(a.act, 'run');
  for (let t = 0; t < 6; t += 0.05) r.tick(0.05, { x: x + 3, z, up: 6 });
  assert.ok(Math.hypot(a.x - x, a.z - z) > 15, 'it ran');
});

test('the battery lasts thirty minutes of flying, and somebody calls twice', () => {
  const r = new Rescue(MISSIONS[0], field, [0, 290], 5);
  let hints = 0, t = 0;
  for (; r.state === 'search' && t < 3000; t += 0.1) { r.tick(0.1, far, t > 60); if (r.hint) { hints++; assert.match(r.hint, /NORTH|SOUTH|EAST|WEST|MIDDLE/); r.hint = null; } }
  assert.equal(r.state, 'empty');
  assert.ok(Math.abs(t - 60 - BATTERY) < 1, 'before take off it does not count');
  assert.equal(hints, HINTS.length);
  assert.equal(r.mark(() => 0, () => 10), null, 'too late');
});

test('the shutter tells the lost one from the others', () => {
  const r = new Rescue({ ...MISSIONS[0], reach: 280 }, field, [0, 290], 11), deer = r.animals.find((a) => a.kind === 'deer'), at = (one, d) => [(a) => (a === one ? 0.3 : 40), () => d];
  assert.equal(r.mark(() => 50, () => 40).what, 'nothing');
  assert.equal(r.mark(() => null, () => 40).what, 'nothing', 'a tree stands in between');
  assert.equal(r.mark(...at(r.lost, CLOSE + 30)).what, 'far');
  const left = r.left;
  assert.equal(r.mark(...at(deer, 40)).what, 'wrong');
  assert.equal(left - r.left, WRONG);
  assert.equal(r.mark(...at(deer, 40)).what, 'again', 'the same one costs only once');
  r.tick(200, far);
  assert.equal(r.mark(...at(r.lost, 40)).what, 'found');
  assert.equal(r.state, 'found');
  assert.equal(r.medal, 'GOLD');
  assert.ok(Math.abs(r.took - 260) < 1);
});

test('the map remembers what was searched', () => {
  const s = new Seen(200);
  assert.equal(s.part, 0);
  assert.ok(s.look((x) => (x > 0 ? 0.8 : 0)));
  assert.ok(Math.abs(s.part - 0.5) < 0.03);
  assert.ok(!s.look((x) => (x > 0 ? 0.5 : 0)), 'nothing new');
});
