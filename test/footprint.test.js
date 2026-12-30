// Buildings in a laser scan: a made-up street with houses, trees, a truck and a pool, and a list that has them on their shadows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Canopy } from '../src/canopy.js';
import { alike, match } from '../src/footprint.js';
import { areaOf, within } from '../src/real.js';

const dice = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const box = (x, z, w, d, a = 0) => { const c = Math.cos(a), s = Math.sin(a); return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([u, v]) => [x + u * c - v * s, z + u * s + v * c]); };
const gable = (x, z, w, d, a, wall, rise) => ({ ring: box(x, z, w, d, a), high: (p, q) => { const v = -(p - x) * Math.sin(a) + (q - z) * Math.cos(a); return wall + rise * (1 - Math.abs(v) / (d / 2)); } });
const flat = (ring, high) => ({ ring, high: () => high });
/** A laser that flies over it: so many flashes for every square meter, from a slope that rises to the east. */
function fly(things, trees, rate = 5, W = 120, seed = 5) {
  const roll = dice(seed), c = new Canopy(W, W, 400000), soil = (x) => 100 + 0.06 * x;
  for (let i = 0; i < rate * W * W; i++) {
    const x = roll() * W, z = roll() * W, t = things.find((o) => within(o.ring, x, z)), tree = trees.find(([a, b, r]) => Math.hypot(a - x, b - z) < r);
    if (tree && roll() < 0.8) { c.add(x, z, soil(x) + tree[3] * (0.35 + 0.65 * roll()), false, roll() < 0.5); if (roll() < 0.5) continue; } // leaves at all heights, and half of the flashes go on
    if (t) c.add(x, z, soil(t.ring[0][0]) + t.high(x, z) + 0.05 * (roll() - 0.5), false, true); else c.add(x, z, soil(x) + 0.04 * (roll() - 0.5), true, true);
  }
  return c;
}
const house = gable(30, 30, 14, 9, 0.35, 3, 2.6), next = gable(48, 32, 12, 8, 0.35, 5.6, 2.2), L = flat([[70, 60], [100, 60], [100, 72], [82, 72], [82, 90], [70, 90]], 6.5), truck = flat(box(60, 100, 13, 2.6), 3.9), shed = gable(20, 60, 6, 5, 0, 2.4, 1), low = flat(box(90, 20, 10, 5), 0.8);
const street = [house, next, L, truck, shed, low], trees = [[38, 24, 3.5, 11], [66, 58, 4, 14], [15, 90, 5, 16], [19, 97, 5, 15], [27, 93, 4.5, 13], [100, 100, 3, 8]];
const best = (list, p) => list.map((r) => alike(r, p)).sort((a, b) => b - a)[0] ?? 0;

for (const rate of [6, 3]) test(`the laser finds what has a roof, and only that, with ${rate} flashes for every square meter`, () => {
  const { found, seen } = fly(street, trees, rate).roofs(), rings = found.map((f) => f.ring);
  for (const [name, o, least] of [['house', house, 0.82], ['the one next to it', next, 0.82], ['L', L, 0.88], ['shed', shed, 0.6]]) assert.ok(best(rings, o.ring) > least, `${name}: ${best(rings, o.ring).toFixed(2)}`);
  for (const [x, z] of [[15, 90], [19, 97], [27, 93], [100, 100], [90, 20]]) assert.ok(!rings.some((r) => within(r, x, z)), `nothing stands at ${x}, ${z}`);
  for (const f of found) for (let i = 0; i < f.ring.length; i++) { const [a, b, c] = [f.ring[i], f.ring[(i + 1) % f.ring.length], f.ring[(i + 2) % f.ring.length]], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]]; assert.ok(Math.abs(u[0] * v[0] + u[1] * v[1]) < 0.01 * Math.hypot(...u) * Math.hypot(...v) + 1e-6, 'every corner is a right angle'); }
  const k = found.findIndex((f) => within(f.ring, 30, 30));
  assert.ok(seen(30, 30, k) === 1 && seen(30, 30, k + 1) === -1 && seen(110, 45) < -0.9);
  assert.ok(Math.abs(found[k].high - 5.4) < 0.7, `${found[k].high} m high`);
});

test('what is on the shadow moves to its house, two in one become two, and a pool stays where it is', () => {
  const scan = fly(street, trees, 5).roofs(), off = (p, x, z) => p.map((c) => [c[0] + x, c[1] + z]);
  const both = [[16, 14], [56, 14], [56, 36], [16, 36]]; // two houses, and what is dark behind them
  const { rings, fresh } = match([{ id: 'f1', poly: both }, { id: 'f2', poly: off(L.ring, -9, -6) }, { id: 'f3', poly: box(110, 45, 8, 5) }, { id: 'w9', poly: off(shed.ring, 1, -1) }], scan);
  assert.ok(alike(rings.get('f1'), house.ring) > 0.8 && alike(rings.get('f1-1'), next.ring) > 0.8, 'two houses');
  assert.ok(alike(rings.get('f2'), L.ring) > 0.85, 'the large one is where it stands');
  assert.ok(!rings.has('f3') && !rings.has('w9'), 'what people drew stays, and what nobody sees too');
  assert.ok(!fresh.some((r) => within(r, 20, 60) || within(r, 30, 30) || within(r, 75, 65)), 'everything else is known');
});

test('what nobody has on a list is new when it is large enough, and a thin scan keeps the shape from the list', () => {
  const { fresh } = match([], fly(street, trees, 5).roofs());
  assert.ok(best(fresh, house.ring) > 0.8 && best(fresh, L.ring) > 0.85);
  assert.ok(!fresh.some((r) => within(r, 60, 100) || within(r, 90, 20)), 'neither the truck nor what is low');
  const thin = fly(street, trees, 1.4).roofs(), list = [{ id: 'f7', poly: house.ring.map(([x, z]) => [x - 6, z - 5]) }], { rings } = match(list, thin);
  if (rings.has('f7')) assert.ok(alike(rings.get('f7'), house.ring) > 0.7, `${alike(rings.get('f7'), house.ring).toFixed(2)}`);
});

test('a roof under a tree is a roof, and the crown over it is none', () => {
  const wide = gable(60, 30, 13, 9, 0.2, 3.2, 2.4), over = [[56, 26, 5, 15], [66, 35, 4.5, 14], [30, 90, 6, 16], [38, 96, 6, 17], [24, 99, 5, 15]], roll = dice(9), c = new Canopy(120, 120, 400000);
  for (let i = 0; i < 4 * 120 * 120; i++) { // every flash counts as the last one here, as in some old scans
    const x = roll() * 120, z = roll() * 120, tree = over.find(([a, b, r]) => Math.hypot(a - x, b - z) < r);
    if (tree && roll() < 0.55) c.add(x, z, 50 + tree[3] * (0.45 + 0.55 * roll()), false, true);
    else if (within(wide.ring, x, z)) c.add(x, z, 50 + wide.high(x, z) + 0.05 * (roll() - 0.5), false, true); else c.add(x, z, 50 + 0.03 * roll(), true, true);
  }
  const { found } = c.roofs(), k = found.findIndex((f) => within(f.ring, 60, 30));
  assert.ok(k >= 0 && alike(found[k].ring, wide.ring) > 0.78, `${k < 0 ? 'nothing there' : alike(found[k].ring, wide.ring).toFixed(2)}`);
  assert.ok(Math.abs(found[k].high - 5.4) < 0.8, 'as high as the roof, not as the tree');
  assert.ok(!found.some((f) => within(f.ring, 30, 90) || within(f.ring, 38, 96) || within(f.ring, 24, 99)), 'three trees next to each other');
});

test('the outline of a shadow gives its number to the house it belongs to, or goes', () => {
  const scan = fly([house, next, L], [], 5).roofs(), behind = box(24.4, 38.4, 10, 7, 0.35), { rings, fresh } = match([{ id: 'f5', poly: behind }, { id: 'f6', poly: next.ring }, { id: 'w3', poly: L.ring }, { id: 'f8', poly: [[63, 84], [73, 84], [73, 92], [63, 92]] }], scan);
  assert.ok(alike(rings.get('f5'), house.ring) > 0.8, 'the house has nobody else');
  assert.deepEqual(rings.get('f8'), [], 'that one has been drawn by people');
  assert.ok(alike(rings.get('f6'), next.ring) > 0.8 && !fresh.length);
});

test('what people forgot is new, also where they have drawn nearly everything', () => {
  const shop = flat(box(30, 60, 11, 8), 4), hall = flat(box(95, 100, 24, 14), 7), more = [0, 1, 2, 3, 4, 5, 6].map((k) => flat(box(12 + 15 * k, 12, 10, 9), 5)), { fresh } = match(more.map((o, k) => ({ id: `w${k}`, poly: o.ring })), fly([...more, shop, hall], [], 5).roofs());
  assert.ok(fresh.length === 2 && best(fresh, hall.ring) > 0.85 && best(fresh, shop.ring) > 0.8);
});

test('walls run the way the list says when that fits almost as well', () => {
  const small = flat(box(40, 40, 7, 6.4, 0.6), 4), { found } = fly([small], [], 2.2).roofs(), way = (r) => { const [a, b] = r; return ((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI) % 90 + 90) % 90; };
  assert.equal(found.length, 1);
  assert.ok(Math.abs(way(found[0].turned(0.6)) - 34.4) < 5, `${way(found[0].turned(0.6)).toFixed(0)} degrees`);
});

test('in a thin scan a house is as large as in a dense one', () => {
  for (const rate of [2, 2.6, 4, 8]) {
    let sum = 0;
    for (let seed = 1; seed < 7; seed++) sum += fly([flat(box(50, 50, 15, 11, 0.12 * seed), 5)], [], rate, 100, 31 * seed).roofs().found[0].area / 165 / 6;
    assert.ok(sum > 0.93 && sum < 1.11, `${rate} for every square meter: ${sum.toFixed(3)}`);
  }
});

test('two outlines: how much they have in common', () => {
  const a = box(0, 0, 10, 10);
  assert.ok(alike(a, a) === 1 && Math.abs(alike(a, box(5, 0, 10, 10)) - 1 / 3) < 0.04 && alike(a, box(30, 0, 4, 4)) === 0 && Math.abs(areaOf(a)) === 100);
});
