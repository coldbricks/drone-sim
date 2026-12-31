// From a map to lanes one can drive on, and how they lie on the ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drape, flow, lanesOf, local, net, onLeft, painted, trucks } from '../src/roads.js';
import { HERE, LONDON, crossing, highway, map, ring } from './roadmap.js';

const near = (a, b, e, what = '') => assert.ok(Math.abs(a - b) < e, `${what} ${a} is not about ${b}`), make = (m, where = HERE, half = 2000) => net([m], ...where, { half });

test('a crossing has every way through it, but nobody turns around', () => {
  const n = make(crossing());
  assert.equal(n.edges.length, 8);
  const j = n.joints.find((x) => x.ins.length === 4);
  assert.ok(j && !j.free);
  const turns = (e) => j.ways.filter((w) => w.from.edge === e).map((w) => w.turn).sort().join();
  for (const e of j.ins) assert.equal(turns(e), '-1,0,1');
  const straight = j.ways.filter((w) => w.turn === 0), [a, b] = [straight[0], straight.find((w) => Math.abs(Math.sin(w.from.edge.wayOut - straight[0].from.edge.wayOut)) > 0.9)];
  assert.ok(a.conflicts.some((c) => c.with === b) && b.conflicts.some((c) => c.with === a), 'who crosses knows of the other');
  const across = straight.find((w) => w !== a && Math.abs(Math.sin(w.from.edge.wayOut - a.from.edge.wayOut)) < 0.1);
  assert.ok(!a.conflicts.some((c) => c.with === across), 'and the one who comes toward it is not in its way');
});

test('lanes follow the middle line of the road at their distance, on the right side', () => {
  const n = make(crossing()), north = n.edges.find((e) => Math.abs(e.wayIn) < 0.1), t = north.lanes[0];
  for (let i = 0; i < t.n; i++) assert.ok(t.x[i] > 1 && t.x[i] < 3, `x ${t.x[i]}`);
  assert.ok(t.z[0] > t.z.at(-1), 'north is -z');
});

test('in London they keep to the left', () => {
  assert.ok(onLeft(...LONDON) && !onLeft(...HERE) && onLeft(35.7, 139.7) && !onLeft(48.85, 2.35));
  const n = make(crossing(undefined, {}, {}, LONDON), LONDON), north = n.edges.find((e) => Math.abs(e.wayIn) < 0.1);
  assert.equal(n.flip, -1);
  for (const x of north.lanes[0].x) assert.ok(x * n.flip < -1, 'west of the middle');
});

test('what is painted on the lanes decides where they lead', () => {
  assert.deepEqual(painted('left|through|through;right', 3).map((s) => [...s].join()), ['-1', '0', '0,1']);
  assert.equal(painted('left|through', 3), null);
  const n = make(crossing(undefined, { lanes: 4, turns: null }));
  assert.deepEqual(lanesOf({ lanes: 5 }), { fore: 2, back: 2, both: 1 });
  assert.deepEqual(lanesOf({ lanes: 3, one: 1 }), { fore: 3, back: 0, both: 0 });
  for (const e of n.edges.filter((x) => x.n === 2 && x.to.ins.length === 4)) { const [l, r] = e.lanes.map((t) => t.next.map((w) => w.turn)); assert.ok(l.includes(-1) && !l.includes(1) && r.includes(1) && !r.includes(-1), `${l} | ${r}`); }
});

test('a road against its drawing runs the other way', () => {
  const n = make(map({ a: [0, 0], b: [500, 0] }, [{ on: 'a b', one: -1, lanes: 1 }]));
  assert.equal(n.edges.length, 1);
  assert.ok(n.edges[0].lanes[0].x[0] > n.edges[0].lanes[0].x.at(-1), 'to the west');
});

test('nobody ever gives way on a highway, and two ramps that cross are one junction', () => {
  const n = make(highway([60000, 3000, 4000, 0.1, 0.5, 1], { ramp: [9000, 300, 300, 0.1, 0.5, 1] }), HERE, 4000), j = n.joints.find((x) => x.ins.length === 2);
  assert.ok(j.free, 'the ramp joins like a zipper');
  const x = make(map({ a: [-200, -60], b: [-6, -2], c: [6, 2], d: [200, 60], e: [-200, 60], f: [200, -60], p: [-400, 0], q: [400, 200] }, [{ on: 'a b c d', kind: 'motorway', link: 1, one: 1, lanes: 1 }, { on: 'e b', kind: 'motorway', link: 1, one: 1, lanes: 1 }, { on: 'c f', kind: 'motorway', link: 1, one: 1, lanes: 1 }]));
  assert.ok(x.edges.every((e) => e.len > 8), `no room for a car: ${x.edges.map((e) => e.len.toFixed(1))}`);
});

test('nobody drives into a trap: roads that only lead into each other, because the map ends there', () => {
  const n = make(map({ a: [-600, 0], b: [0, 0], c: [600, 0], p: [40, 80], q: [240, 80], r: [240, 180], s: [40, 180] }, [{ on: 'a b' }, { on: 'b c' }, { on: 'b p', one: 1, lanes: 1 }, { on: 'c q', one: 1, lanes: 1 }, { on: 'p q', one: 1, lanes: 1 }, { on: 'q r s p', one: 1, lanes: 1 }])), traps = n.edges.filter((e) => e.trap);
  assert.equal(traps.length, 4);
  assert.ok(traps.every((e) => e.one));
  for (const e of n.edges) if (!e.trap) assert.ok(e.next.every((f) => !f.trap));
  assert.ok(make(ring([9000, 0, 0, 0.1, 0.5, 0])).edges.every((e) => !e.trap));
});

test('traffic by the hour: the rush is the most, trucks drive at night', () => {
  const b = { cars: 50000, peak: 0.1, main: 0.57, first: true };
  near(flow(b, 'rush'), 5700, 1);
  assert.ok(flow(b, 8) > 4 * flow(b, 3) && flow({ ...b, first: false }, 17) > flow(b, 17), 'in the morning they come, in the evening they go');
  assert.ok(trucks(3) > 3 && trucks('rush') < 0.7);
  let all = 0; for (let h = 0; h < 24; h++) all += trucks(h) * [0.12, 0.08, 0.06, 0.07, 0.13, 0.32, 0.66, 0.93, 0.89, 0.68, 0.62, 0.65, 0.71, 0.72, 0.79, 0.92, 1, 1, 0.78, 0.58, 0.46, 0.37, 0.27, 0.18][h] / 12.99;
  near(all, 1, 0.03, 'over the day it comes out even:');
});

test('where one sees a smooth rise that the maps know nothing of, the road follows it. A row of parked cars is no rise', () => {
  const lie = (top) => { const n = net([map({ a: [-200, 0], b: [200, 0] }, [{ on: 'a b', count: [500, 0, 0, 0.1, 0.5, 0] }])], ...HERE); drape(n, () => 100, top); return n.edges[0].lanes[0]; }, hump = (x) => 100 + 1.9 * Math.exp(-((x / 60) ** 4));
  const t = lie((x) => hump(x)), u = lie((x) => 100 + (((x % 6.1) + 6.1) % 6.1 < 4.6 ? 1.5 : 0)), v = lie((x) => 100 + (Math.abs(x) < 60 ? 6 + 2 * Math.sin(x) : 0));
  for (let i = 0; i < t.n; i++) { assert.ok(Math.abs(t.y[i] - hump(t.x[i])) < 0.45, `${t.y[i]} at ${t.x[i]}`); assert.ok(Math.abs(u.y[i] - 100) < 0.25, `on the cars: ${u.y[i]}`); assert.ok(Math.abs(v.y[i] - 100) < 0.25, `in the trees: ${v.y[i]}`); }
});

test('the road lies on the ground, goes straight over a bridge, and follows what one sees unless that is a tree', () => {
  const at = (m, ground, top, off) => { const n = make(m); drape(n, ground, top, off); return n; };
  const valley = (x) => (Math.abs(x) < 60 ? 80 : 100), way = map({ a: [-400, 0], b: [-70, 0], c: [70, 0], d: [400, 0] }, [{ on: 'a b' }, { on: 'b c', bridge: 1 }, { on: 'c d' }]);
  const n = at(way, valley);
  assert.equal(n.edges.length, 2, 'one road, bridge and all');
  for (const e of n.edges) for (const t of e.lanes) for (let i = 0; i < t.n; i++) near(t.y[i], 100, 0.5, `at ${t.x[i].toFixed(0)}:`);
  const seen = at(map({ a: [-400, 0], d: [400, 0] }, [{ on: 'a d' }]), () => 100, (x) => (x > 100 && x < 130 ? 141 : x > 0 ? 130.4 : 130), 30);
  for (const t of seen.edges[0].lanes) for (let i = 0; i < t.n; i++) if (Math.abs(t.x[i]) > 25) near(t.y[i], t.x[i] > 0 ? 130.4 : 130, 0.12, `at ${t.x[i].toFixed(0)}:`);
  const blind = at(map({ a: [-400, 0], d: [400, 0] }, [{ on: 'a d' }]), () => null, (x) => (x > 100 && x < 130 ? 112 : 100));
  for (const t of blind.edges[0].lanes) for (let i = 0; i < t.n; i++) assert.ok(t.y[i] < 102, `it climbs a tree: ${t.y[i]}`);
});

test('no steps between lanes and the ways through a junction, and none of them is steep', () => {
  const n = make(ring());
  drape(n, (x, z) => 100 + 0.04 * x + 2 * Math.sin(z / 90));
  for (const t of n.tracks) { for (const o of t.next) assert.ok(Math.abs(o.y[0] - t.y[t.n - 1]) < 0.01); for (let i = 1; i < t.n; i++) { const d = Math.hypot(t.x[i] - t.x[i - 1], t.z[i] - t.z[i - 1]); if (d > 0.5) assert.ok(Math.abs(t.y[i] - t.y[i - 1]) / d < 0.14); } }
});

test('meters east, up and north of a spot, on the round earth', () => {
  const at = local(...HERE), [e, u, n] = at(HERE[0] + 0.01, HERE[1] + 0.01, 0);
  near(e, 819.8, 1.5); near(n, 1110.8, 1.5); near(u, -(e * e + n * n) / 2 / 6371000, 0.02);
});
