// The people on the road: they keep their distance, give way, stop at red, jam up and get moving again, and stop for what lies there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CARS, Count, Drivers, NUMBERS, corridor, grade } from '../src/drivers.js';
import { drape, net } from '../src/roads.js';
import { HERE, LONDON, crossing, highway, map, ring } from './roadmap.js';

const make = (m, o = {}, where = HERE, half = 5000) => { const n = net([m], ...where, { half }); drape(n, () => 100); return new Drivers(n, { hour: 'rush', seed: 3, most: 2000, ...o }); };
const run = (d, sec, each = () => {}) => { for (let i = 0; i < sec * 10; i++) { d.step(0.1); each(i / 10); } };
/** How far two on the same lane are inside each other, the worst. */
const inside = (d) => { let worst = 0; for (const t of d.net.tracks) for (let i = 1; i < t.cars.length; i++) worst = Math.max(worst, t.cars[i].s - (t.cars[i - 1].s - t.cars[i - 1].len)); return worst; };
const FULL = [40000, 900, 900, 0.1, 0.5, 0];

test('four streets full of cars: everybody gets through, nobody drives into anybody', () => {
  for (const [signs, m, least = 90] of [['no signs', crossing([9000, 200, 20, 0.1, 0.5, 0])], ['a light', crossing([18000, 300, 20, 0.1, 0.5, 0], { lanes: 4 }, { m: 'traffic_signals' })], ['a ring', ring()], ['a tiny ring', ring([6000, 100, 0, 0.1, 0.5, 0], 11), 55]]) {
    const d = make(m);
    let worst = 0;
    run(d, 420, () => { worst = Math.max(worst, inside(d)); });
    assert.ok(worst < 0.6, `${signs}: ${worst.toFixed(1)} m inside another`);
    assert.ok(d.counts.out > least, `${signs}: only ${d.counts.out} got out`);
    assert.ok(d.cars.every((c) => c.stood < 170), `${signs}: somebody stands for ${Math.max(...d.cars.map((c) => c.stood)).toFixed(0)} s`);
    assert.equal(d.crashed.length, 0);
  }
});

test('at a light one street goes, the other waits', () => {
  const d = make(crossing(FULL, { lanes: 4 }, { m: 'traffic_signals' })), [l] = d.net.lights, went = [0, 0];
  assert.equal(d.net.lights.length, 1);
  let both = 0, red = 0;
  run(d, 300, () => {
    const now = l.phases.map((p) => p.some((e) => Drivers.shows(l, e.phase, 0) === 2));
    if (now[0] && now[1]) both++;
    now.forEach((on, i) => { if (on) went[i]++; });
    for (const e of l.phases.flat()) if (Drivers.shows(l, e.phase, 0) === 0 && !now[e.phase]) for (const t of e.lanes) for (const w of t.next) if (w.turn === 0) for (const c of w.cars) if (c.s < 1.5 && c.v > 6 && c.go.length === 0 && c.held.some(([x, u]) => x === w && c.odo - u.from < 1)) red++;
  });
  assert.equal(both, 0, 'never both');
  assert.ok(went.every((n) => n > 500), `green for ${went.map((n) => n / 10)} s`);
  assert.ok(red < 12, `${red} moments of somebody starting into the red`);
});

test('three lanes of a highway carry what they really do, and no more', () => {
  const d = make(highway([330000, 8000, 9000, 0.1, 0.5, 1], { long: 5000 })), [e] = d.net.edges, line = corridor(e, 6000), count = new Count(line, 2500, 4500);
  run(d, 240);
  run(d, 420, () => count.add(0.1));
  const { flow, speed, density, lanes } = count.take();
  assert.equal(lanes, 3);
  assert.ok(flow / 3 > 1650 && flow / 3 < 2500, `${Math.round(flow / 3)} per lane and hour`);
  assert.ok(Math.abs(flow - density * lanes * speed * 3600 / 1609.344) < 0.02 * flow, 'flow is density times speed');
  assert.ok(inside(d) < 0.5);
});

test('something falls onto the highway: they stop in front of it, the end of the jam rolls backward, and later they go on', () => {
  const d = make(highway([75000, 2000, 2000, 0.1, 0.5, 1], { long: 4000 })), on = d.net.edges.find((e) => e.lanes[0].x[0] < 100);
  run(d, 200);
  const box = [3000, -30, 3010, 30];
  d.walls((x, z) => x > box[0] && x < box[2] && z > box[1] && z < box[3], [box]);
  const ends = [];
  run(d, 170, (t) => { if (t > 60 && Math.abs(t % 10) < 0.05) { const still = d.cars.filter((c) => c.v < 0.5).map((c) => c.t.x[0] + c.s); if (still.length) ends.push([t, Math.min(...still)]); } });
  const front = Math.max(...d.cars.filter((c) => (c.t.x[0] + c.s) < 3006).map((c) => c.t.x[0] + c.s));
  assert.ok(front < 3000 && front > 2985, `the first one stands at ${front.toFixed(1)}`);
  const roll = (ends.at(-1)[1] - ends[0][1]) / (ends.at(-1)[0] - ends[0][0]);
  assert.ok(roll < -1.5 && roll > -9, `the end of the jam moves at ${roll.toFixed(1)} m/s`);
  assert.ok(on && inside(d) < 0.6);
  const held = d.cars.filter((c) => c.v < 1).length;
  d.walls(() => false, [box]);
  const start = d.cars.filter((c) => c.v < 0.5).map((c) => [c, c.t.x[0] + c.s]).sort((a, b) => b[1] - a[1]), at = new Map();
  run(d, 90, (t) => { for (const [c] of start) if (!at.has(c) && c.v > 1) at.set(c, t); });
  const [a, b] = [start[5], start[Math.min(start.length - 1, 75)]], wave = (b[1] - a[1]) / (at.get(b[0]) - at.get(a[0]));
  assert.ok(wave < -3 && wave > -9, `they get going one after the other, that rolls back at ${wave.toFixed(1)} m/s`);
  assert.ok(held > 60);
});

test('what comes down right in front of somebody is hit', () => {
  const d = make(highway([60000, 100, 0, 0.1, 0.5, 1], { long: 2000 }));
  run(d, 60);
  const c = d.cars.find((x) => x.v > 15 && x.t.x[0] + x.s > 600 && x.t.x[0] + x.s < 1500), x = c.t.x[0] + c.s, z = c.t.z[0];
  d.walls((p, q) => p > x + 2 && p < x + 6 && Math.abs(q - z) < 1.5, [[x - 5, z - 5, x + 12, z + 5]]);
  run(d, 1);
  assert.ok(d.crashed.includes(c), 'whoever smashes things takes it over');
  assert.ok(!d.cars.includes(c) || c.v < 1);
});

test('a trailer hangs on its truck', () => {
  const d = make(highway([30000, 0, 26000, 0.1, 0.5, 1], { long: 3000 })), out = new Float32Array(2000 * NUMBERS);
  run(d, 100, () => {});
  d.poses(out);
  const semis = d.cars.filter((c) => c.tow >= 0), at = (id, ahead) => { const o = id * NUMBERS, h = out[o + 4], p = out[o + 5]; return [out[o] + Math.sin(h) * Math.cos(p) * ahead, out[o + 1] + Math.sin(p) * ahead, out[o + 2] - Math.cos(h) * Math.cos(p) * ahead]; };
  assert.ok(semis.length > 10);
  const T = CARS.findIndex((c) => c.name === 'tractor'), R = CARS.findIndex((c) => c.name === 'trailer');
  for (const c of semis) {
    assert.deepEqual([out[c.id * NUMBERS + 11], out[c.tow * NUMBERS + 11]], [T + 1, R + 1]);
    const king = at(c.id, CARS[T].mid - CARS[T].king), front = at(c.tow, CARS[T].tail - CARS[T].king);
    assert.ok(Math.hypot(...king.map((v, i) => v - front[i])) < 0.05, 'the king pin sits in its plate');
  }
});

test('where the map changes everybody stays where they are, and only new roads are filled', () => {
  const m = crossing([12000, 300, 40, 0.1, 0.5, 0], {}, { m: 'traffic_signals' }), a = make(m), out = new Float32Array(2000 * NUMBERS), snap = (d) => { d.poses(out); return new Map(d.cars.map((c) => [c.born, [...out.subarray(c.id * NUMBERS, c.id * NUMBERS + 5), c.id]])); };
  run(a, 60);
  const was = snap(a), n = net([m, map({ p: [900, -400], q: [900, 400] }, [{ on: 'p q', count: [20000, 0, 0, 0.1, 0.5, 0] }], {}, HERE, 500)], ...HERE, { half: 5000 });
  drape(n, () => 100);
  const b = new Drivers(n, { hour: 'rush', most: 2000, keep: a, covered: (x) => x < 600 }), now = snap(b);
  for (const [k, p] of was) { const q = now.get(k); assert.ok(q, 'nobody is lost'); assert.ok(Math.hypot(p[0] - q[0], p[2] - q[2]) < 0.05 && Math.abs(Math.sin((p[4] - q[4]) / 2)) < 0.02, `moved from ${p} to ${q}`); assert.equal(p[5], q[5]); }
  const fresh = [...now].filter(([k]) => !was.has(k));
  assert.ok(fresh.length > 5 && fresh.every(([, p]) => p[0] > 800), 'new ones only on the new road');
  assert.deepEqual([b.net.lights[0].on, b.net.lights[0].state], [a.net.lights[0].on, a.net.lights[0].state], 'the light goes on, too');
  run(b, 120);
  assert.ok(inside(b) < 0.6 && b.cars.every((c) => c.stood < 120));
});

test('in London they drive on the left', () => {
  const d = make(crossing([9000, 100, 0, 0.1, 0.5, 0], {}, {}, LONDON), {}, LONDON), out = new Float32Array(2000 * NUMBERS);
  run(d, 60);
  d.poses(out);
  let n = 0;
  for (const c of d.cars) { const o = c.id * NUMBERS, h = out[o + 4], away = Math.hypot(out[o], out[o + 2]); if (away < 60) continue; const right = out[o] * Math.cos(h) + out[o + 2] * Math.sin(h); assert.ok(right < -0.8, `a car is ${right.toFixed(1)} m right of the middle`); n++; }
  assert.ok(n > 10);
});

test('how good the road is, from A to F', () => {
  assert.equal([8, 15, 22, 30, 40, 60].map((d) => grade(true, d, 1)).join(''), 'ABCDEF');
  assert.equal([0.95, 0.7, 0.55, 0.45, 0.35, 0.2].map((v) => grade(false, 0, v)).join(''), 'ABCDEF');
});
