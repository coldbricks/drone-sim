// The trees: found in a laser scan, grown, and put together from pieces the physics can snap.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Canopy, KINDS } from '../src/canopy.js';
import { fitting, grow, LESS, packed, TREES } from '../src/grow.js';
import { GOODS, LEAF, PIECES, grove } from '../src/kit.js';
import { sections } from '../src/spans.js';
import { Town } from '../src/town.js';

const dice = (n) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; }, sum = (list) => list.reduce((a, b) => a + b, 0);
/** What a laser sees from above of a round tree: leaves all over its crown, some of the ground through the gaps. */
const shoot = (c, roll, { x, z, h, r, base, pine }, y0) => {
  for (let i = 0; i < 260 * r * r; i++) {
    const a = 2 * Math.PI * roll(), q = r * Math.sqrt(roll()), t = roll(), wide = pine ? 1 - t : Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)), px = x + q * wide * Math.cos(a), pz = z + q * wide * Math.sin(a);
    if (roll() < 0.2) c.add(px, pz, y0(px, pz), true); else c.add(px, pz, y0(px, pz) + base + t * (h - base), false);
  }
};

test('the laser scan of a yard: two trees with their height, width and kind, and the roof is none', () => {
  const roll = dice(7), c = new Canopy(60, 60, 200000), y0 = (x) => 300 + 0.05 * x, house = [[30, 30], [42, 30], [42, 40], [30, 40]];
  for (let i = 0; i < 9000; i++) { const x = 60 * roll(), z = 60 * roll(); if (x > 29 && x < 43 && z > 29 && z < 41) c.add(x, z, y0(x) + 6 + 0.01 * roll(), false); else c.add(x, z, y0(x), true); }
  shoot(c, roll, { x: 12, z: 15, h: 11, r: 5.4, base: 2.5 }, y0);
  shoot(c, roll, { x: 48, z: 14, h: 13, r: 2.9, base: 0.8, pine: true }, y0);
  const found = c.find([house]).sort((a, b) => a.x - b.x);
  assert.equal(found.length, 2, JSON.stringify(found));
  const [oak, spruce] = found;
  assert.ok(Math.hypot(oak.x - 12, oak.z - 15) < 0.8 && Math.abs(oak.h - 11) < 1 && Math.abs(oak.r - 5.4) < 1.2, JSON.stringify(oak));
  assert.ok(Math.abs(oak.y - y0(oak.x)) < 0.2 && oak.base > 0.8 && oak.base < 5);
  assert.ok(Math.hypot(spruce.x - 48, spruce.z - 14) < 0.8 && Math.abs(spruce.h - 13) < 1.6, JSON.stringify(spruce));
  assert.equal(oak.kind, 'round');
  assert.ok(['spruce', 'slim'].includes(spruce.kind), spruce.kind);
  assert.ok(found.every((t) => KINDS.includes(t.kind)));
});

test('a roof no list knows is no tree, whatever its shape is, and however few points hit it', () => {
  for (const high of [(z) => 6.5 - 0.3 * Math.abs(z - 17), (z) => 5 + 0.3 * Math.abs(z - 17), () => 5]) for (const many of [3000, 9000, 20000]) {
    const roll = dice(3), c = new Canopy(40, 40, 60000);
    for (let i = 0; i < many; i++) { const x = 40 * roll(), z = 40 * roll(), on = x > 14 && x < 24 && z > 12 && z < 22; c.add(x, z, 80 + (on ? high(z) : 0), !on); }
    assert.deepEqual(c.find(), [], `${many}`);
  }
});

test('every tree grows to its measure, all of it hangs on the ground, and it can carry itself', () => {
  for (const spec of TREES) {
    const t = grow(spec), n = t.part.length, name = `${spec.kind} ${spec.h}`;
    assert.ok([...t.at, ...t.to, ...t.uv, ...t.shade].every(Number.isFinite), name);
    assert.ok(Math.max(...t.index) < n && t.index.length % 3 === 0 && t.boxes.length <= PIECES && Math.max(...t.part) < t.boxes.length, name);
    let high = 0, low = 9; for (let i = 0; i < n; i++) { high = Math.max(high, t.at[3 * i + 1]); low = Math.min(low, t.at[3 * i + 1]); }
    assert.ok(Math.abs(high - spec.h) < 0.16 * spec.h + 0.4, `${name}: ${high}`);
    assert.ok(low < 0.05, `${name} stands ${low} m over the ground`);
    const on = new Map(t.joints.map((j) => [j.a, j.b])), down = (i) => { for (let k = 0; k < 40; k++) { if (i === -1) return true; i = on.get(i); } return false; };
    assert.ok(t.boxes.every((b, i) => down(i) && b.mass > 0 && b.s.every((s) => s > 0)), `${name}: a piece hangs in the air`);
    assert.equal(t.joints.filter((j) => j.b === -1).length, 1, name);
    for (const j of t.joints) assert.ok(4 * j.hold > 9.81 * t.boxes[j.a].mass, `${name}: piece ${j.a} is too heavy for its branch`);
  }
});

test('the same tree always grows the same way, and fits into small numbers', () => {
  const a = grow(TREES[1]), b = grow(TREES[1]), p = packed(a);
  assert.deepEqual(a.at, b.at);
  for (let k = 0; k < a.part.length; k += 97) { const { p: at, s } = a.boxes[a.part[k]]; for (let q = 0; q < 3; q++) assert.ok(Math.abs(at[q] + p.position[3 * k + q] * s[q] - a.at[3 * k + q]) < 1e-3); }
});

test('from far away the same tree has far fewer triangles, but as many leaves and the same pieces', () => {
  const area = ({ at, uv, index }) => { let sum = 0; for (let i = 0; i < index.length; i += 3) { const [a, b, c] = [index[i], index[i + 1], index[i + 2]]; if (uv[2 * a] < 0.2188) continue; const u = [0, 1, 2].map((k) => at[3 * b + k] - at[3 * a + k]), v = [0, 1, 2].map((k) => at[3 * c + k] - at[3 * a + k]); sum += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; } return sum; };
  const wide = ({ at }) => { let r = 0, top = 0; for (let i = 0; i < at.length; i += 3) { r = Math.max(r, Math.hypot(at[i], at[i + 2])); top = Math.max(top, at[i + 1]); } return [r, top]; };
  for (const spec of TREES) {
    const near = grow(spec), leaves = area(near), [r, top] = wide(near);
    for (const [less, most] of ['spruce', 'slim'].includes(spec.kind) ? [[LESS[1], 0.32], [LESS[2], 0.25]] : [[LESS[1], 0.16], [LESS[2], 0.065]]) {
      const t = grow(spec, less), name = `${spec.kind} ${spec.h} with ${less} times fewer twigs`, [r2, top2] = wide(t);
      assert.deepEqual(t.boxes, near.boxes, `${name}: the physics must not notice`);
      assert.deepEqual(t.joints, near.joints);
      assert.ok(t.index.length < most * near.index.length, `${name}: ${t.index.length / 3} of ${near.index.length / 3} triangles`);
      assert.ok(Math.abs(area(t) / leaves - 1) < 0.35, `${name}: ${Math.round(100 * area(t) / leaves)} % of the leaves`);
      assert.ok(r2 < r + 0.75 && r2 > 0.8 * r && top2 < top + 0.75 && top2 > 0.88 * top, `${name}: ${r2.toFixed(1)} instead of ${r.toFixed(1)} m wide, ${top2.toFixed(1)} instead of ${top.toFixed(1)} m high`);
    }
  }
});

test('what the scan found gets the tree that is closest to it, hardly stretched', () => {
  for (const [kind, h, r] of [['round', 5, 2.2], ['round', 15, 6], ['tall', 12, 3], ['spruce', 11, 2.5], ['slim', 6, 0.9]]) for (const pick of [0, 0.5, 0.99]) {
    const { n, wide, high } = fitting({ kind, h, r }, pick);
    assert.ok(TREES[n], `${kind}`);
    assert.ok(high >= 0.5 && high <= 1.7 && wide / high > 0.54 && wide / high < 1.61);
  }
  assert.equal(TREES[fitting({ kind: 'spruce', h: 11, r: 2.5 }).n].kind, 'spruce');
});

test('many trees for the physics: each on its own ground, only pieces that belong together hang together', () => {
  const trees = [{ n: 1, x: 0, z: 0, turn: 0.4, y: 2, wide: 1.1, high: 1.2, dye: 1 }, { n: 7, x: 20, z: 5, turn: 0, y: -1, wide: 1, high: 1, dye: 1 }], list = grove(trees);
  assert.deepEqual(list.from, [0, grow(TREES[1]).boxes.length]);
  const of = (i) => (i < list.from[1] ? 0 : 1);
  assert.ok(list.every((b, i) => b.tree && b.wild && b.up === trees[of(i)].y && b.s.every((s) => s <= 5.5)));
  assert.ok(list.every((b) => Math.floor(b.style / PIECES) > GOODS.length && (b.m === LEAF) === !!b.leafy));
  for (const j of list.joints) assert.ok(j.b === -1 || of(j.a) === of(j.b));
  assert.ok(sum(list.slice(list.from[1]).map((b) => b.mass)) > 100);
});

test('the town knows which trees stand near a spot', async () => {
  const t = new Town(async () => ({ buildings: [], trees: [[-73.8, 42.66, 9, 3, 1.5, 0], [-73.79, 42.66, 9, 3, 1.5, 2]] }));
  await t.look({ lat: 42.66, lon: -73.8 });
  t.settle((lat, lon) => [(lon + 73.8) * 81800, (42.66 - lat) * 110950]);
  const [one, ...more] = t.wood(5, 0, 30);
  assert.equal(more.length, 0);
  assert.ok(Math.hypot(one.x, one.z) < 0.01);
  assert.deepEqual([one.h, one.r, one.base, one.kind], [9, 3, 1.5, 0]);
});

test('no tree stands in a house', async () => {
  const at = (x, z) => [-73.8 + x / 81800, 42.66 - z / 110950], tree = (x, z) => [...at(x, z), 9, 3, 1.5, 0], b = { id: 'f1', ring: [at(-20, -15), at(20, -15), at(20, 15), at(-20, 15)], kind: 'school', h: 8, floors: 2 };
  const t = new Town(async () => ({ buildings: [b], trees: [tree(0, 0), tree(-16, 11), tree(24, 0), tree(0, -18)] }));
  await t.look({ lat: 42.66, lon: -73.8 });
  t.settle((lat, lon) => [(lon + 73.8) * 81800, (42.66 - lat) * 110950]);
  assert.deepEqual(t.wood(0, 0, 60).map((w) => [Math.round(w.x), Math.round(w.z)]), [[24, 0], [0, -18]], 'what is on its roof is no treetop');
});

test('the lamps and signs of a bridge are no trees', async () => {
  const way = { id: 7, kind: 'primary', pts: [[-73.802, 42.66], [-73.798, 42.66]], nodes: [1, 2], lanes: 4, one: true, bridge: true, layer: 1, name: 'X' }, tree = (lat) => [-73.8, lat, 9, 3, 1.5, 0];
  const t = new Town(async () => ({ buildings: [], trees: [tree(42.66003), tree(42.6602)] }), { over: async () => sections([way]) });
  await t.look({ lat: 42.66, lon: -73.8 });
  t.settle((lat, lon) => [(lon + 73.8) * 81800, (42.66 - lat) * 110950]);
  assert.deepEqual(t.wood(0, 0, 60).map((w) => Math.round(w.z)), [-22], 'three meters from the middle it is a lamp, twenty meters away it is a tree');
});
