// Trees of our own in place of Google's waxy ones: which ones are planted, where the wax goes, and what the ground under them is.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dice } from '../src/house.js';
import { RIM, bed, between2, deck, footprints, hedge, holes, lined, plant, rim } from '../src/grove.js';

const HOUSE = [[-6, 5], [6, 5], [6, -5], [-6, -5]], lump = (x, z, n) => 0.45 * Math.sin(2.3 * x + n) * Math.cos(1.9 * z - n);
/** Google's picture of a lawn on a slope with a house, an extension of it nobody has on a list, and waxy trees that lie half a meter beside the ones of the scan. */
const ground = (x) => 0.05 * x;
async function world(trees, roof = (x, z) => (Math.abs(x) < 6 && Math.abs(z) < 5 ? 7 - 0.5 * Math.abs(z) : x >= 6 && x < 9.5 && z > -4 && z < 0 ? 4.5 + 0.25 * z + 0.5 : 0), listed = trees) {
  const n = 512, half = 64, cell = 2 * half / n, raw = new Float32Array(n * n), bare = new Float32Array(n * n), land = { raw, bare, x: 0, z: 0, half };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * cell - half, z = (j + 0.5) * cell - half, o = (n - 1 - j) * n + i;
    let h = Math.max(ground(x), roof(x, z) || -Infinity);
    for (const [k, t] of trees.entries()) { const d = Math.hypot(x - t.x - 0.7, z - t.z) / (1.1 * t.r); if (d < 1) h = Math.max(h, ground(x) + t.h * (0.45 + 0.55 * Math.sqrt(1 - d * d)) + lump(x, z, k)); }
    raw[o] = h + 5000;
    bare[o] = Math.abs(x) < 6.8 && Math.abs(z) < 5.8 ? 0 : ground(x) + 5000;
  }
  const pick = (px) => (x, z) => { const i = Math.floor((x + half) / cell), j = Math.floor((z + half) / cell), h = i < 0 || j < 0 || i >= n || j >= n ? 0 : px[(n - 1 - j) * n + i]; return h > 0 ? h - 5000 : null; };
  const here = { raw: pick(raw), bare: pick(bare) };
  return { ...here, house: await footprints(land, [HOUSE], listed === trees ? await lined(trees, 0, 0, here) : listed) };
}
const tree = (x, z, h, r, kind = 0) => ({ x, z, h, r, base: 0.2 * h, kind });

test('it plants the trees that are in the picture, where they are there and as high', async () => {
  const seen = [tree(14, 6, 9, 3.4), tree(-13, -8, 12, 2.6, 2), tree(-4, 13, 5, 2)], gone = tree(-20, 14, 10, 3), far = tree(80, 0, 9, 3), w = await world(seen), near = await lined([...seen, gone, far], 0, 0, w), list = await plant(near, w);
  assert.ok(near.every((t, i) => !i || t.far >= near[i - 1].far) && Math.abs(near.find((t) => t.r === 3.4).x - 14.7) < 0.01, 'all of them by the same step, the closest first');
  assert.equal(list.length, 3);
  for (const t of seen) { const p = list.find((q) => Math.hypot(q.x - t.x - 0.7, q.z - t.z) < (t.r < 2.6 ? 1.2 : 0.5)); assert.ok(p, `${t.x} ${t.z}: ${list.map((q) => [q.x.toFixed(1), q.z.toFixed(1)])}`); assert.ok(Math.abs(p.h - t.h) < 1.2, `${p.h} for ${t.h}`); assert.ok(Math.abs(p.y - ground(p.x)) < 0.02); assert.ok(p.wide > 0.3 && p.wide < 2 && p.high > 0.4 && p.high < 1.8); }
  assert.deepEqual(list.map((t) => Math.round(Math.hypot(t.x, t.z))), [14, 15, 16].slice(0, 3).map((v, i) => Math.round(Math.hypot(list[i].x, list[i].z))), 'the closest first');
});

test('the edge of a roof is no tree, a slim one right beside the wall is', async () => {
  const eave = await world([], (x, z) => (Math.abs(x) < 7.4 && Math.abs(z) < 5 ? 5 : 0)), slim = [tree(7.4, 3, 9, 1)], w = await world(slim);
  assert.equal((await plant([{ ...tree(6.8, 3, 4.6, 1), far: 7 }], eave)).length, 0);
  assert.equal((await plant(await lined(slim, 0, 0, w), w)).length, 1);
});

test('the corner of a flat roof stays a roof, also where the laser took it for a tree, and a wall is high on one side only', async () => {
  const roof = (x, z) => (Math.abs(x) < 6 && Math.abs(z) < 5 ? 9 : x >= 6 && x < 12 && Math.abs(z) < 5 ? 8 : 0), w = await world([tree(0, 14, 9, 3)], roof);
  assert.ok(!w.house.is(0.7, 14), 'a crown is none');
  const wrong = tree(9, 0, 8, 3), again = await world([], roof, [wrong]);
  assert.ok(again.house.is(9, 0));
  assert.equal((await plant([{ ...wrong, far: 9 }], again)).length, 0);
  assert.equal((await plant([{ ...tree(12.1, 0, 8, 1.6), far: 12 }], again)).length, 0);
  const gable = (x, z) => (Math.abs(x) < 6 && Math.abs(z) < 5 ? 9 : x >= 6 && x < 9 && Math.abs(z) < 5 ? 8 - 0.6 * Math.abs(z) : 0), porch = tree(7.6, 2.4, 7, 2.2), front = await world([], gable, [porch]);
  assert.equal((await plant([{ ...porch, far: 8 }], front)).length, 0, 'the gable over a porch is no crown');
});

test('a tree next to a high wall nobody has on a list stays beside it, and its hole leaves the wall alone', async () => {
  const wall = (x, z) => (x > 20 && x < 34 && Math.abs(z) < 12 ? 38 : 0), t = tree(17, 0, 7.3, 2.3), none = await world([], wall), w = await world([t], wall);
  assert.equal((await plant([{ ...t, x: 19, far: 19 }], none)).length, 0, 'the wall is not its crown');
  const list = await plant(await lined([t], 0, 0, w), w);
  assert.equal(list.length, 1);
  assert.ok(list[0].x < 19.2 && list[0].h < 10, `${list[0].x} ${list[0].h}`);
  const cells = []; for (let i = 10; i < 26; i++) for (let k = -6; k < 6; k++) cells.push({ i, k, x: i + 0.5, z: k + 0.5, far: Math.max(0, Math.hypot(i + 0.5 - list[0].x, k + 0.5 - list[0].z) - list[0].r) });
  const cut = await holes(cells, { ...w, most: () => list[0].y + list[0].h + 4 });
  assert.ok(cut.length > 20);
  for (let q = 0; q < cut.length; q += 4) assert.ok(cut[q] < 20, `cut at ${cut[q]}`);
});

test('the ground under them does not climb a wall', async () => {
  const cells = []; for (let x = 0; x < 9; x++) for (let z = 0; z < 6; z++) cells.push([x, z]);
  const { position, spots } = await bed(cells, { raw: () => 12, bare: (x) => (x > 6 ? 9 : 0.1 * x) }), at = (x) => position[3 * spots.findIndex(([u, v]) => u === x && v === 3) + 1];
  assert.ok(Math.abs(at(3) - 0.25) < 0.06, `${at(3)}`);
  for (let x = 1; x < 10; x++) assert.ok(at(x) - at(x - 1) < 1.25, `${x}: ${at(x - 1)} ${at(x)}`);
});

test('the real outline of a house comes from the picture: shifted, with an extension, and without the trees that touch it', async () => {
  const t = [tree(0, 9, 11, 3.6)], w = await world(t, (x, z) => (x > -4.5 && x < 7.5 && Math.abs(z) < 5 ? 7 - 0.5 * Math.abs(z) : x >= 7.5 && x < 10 && z > -4 && z < 0 ? 6 + 0.25 * z : 0)); // 1.5 m beside the list
  for (const [x, z] of [[-4, 0], [7, 4], [7, -4.5], [9.5, -2]]) assert.ok(w.house.is(x, z), `roof at ${x} ${z}`);
  for (const [x, z] of [[-5.2, 0], [8.5, 3], [10.8, -2], [0, 9], [2, 8], [-1.5, 7]]) assert.ok(!w.house.is(x, z), `no roof at ${x} ${z}`);
});

test('the wax goes, all of it and down into the ground, and the house stays, also the part no list knows', async () => {
  const t = [tree(14, 6, 9, 3.4), tree(11, -2, 7, 2.4)], w = await world(t), cells = [];
  for (let k = 0; k < 40; k++) for (let i = 0; i < 40; i++) { const x = i - 10.5, z = k - 19.5, d = t.map((q) => Math.hypot(x - q.x - 0.7, z - q.z)), far = Math.min(...t.map((q, n) => Math.max(0, d[n] - q.r))); if (far < RIM) cells.push({ i, k, x, z, far }); }
  const list = await holes(cells, w), open = new Set(Array.from({ length: list.length / 4 }, (_, q) => `${list[4 * q]},${list[4 * q + 1]}`)), is = (x, z) => open.has(`${Math.floor(x + 11)},${Math.floor(z + 20)}`);
  for (const q of t) for (let a = 0; a < 6.28; a += 0.3) for (const r of [0, 0.5, 0.95]) { const x = q.x + 0.7 + r * q.r * Math.cos(a), z = q.z + r * q.r * Math.sin(a); if (x > 11.2) assert.ok(is(x, z), `wax at ${x.toFixed(1)} ${z.toFixed(1)}`); }
  for (let x = -5.5; x < 6; x += 1) for (let z = -4.5; z < 5; z += 1) assert.ok(!is(x, z), 'inside the house');
  for (let x = 6.5; x < 9.5; x += 1) for (let z = -3.5; z < 0; z += 1) assert.ok(!is(x, z), `the extension at ${x} ${z}`);
  for (let q = 0; q < list.length; q += 4) assert.ok(list[q + 3] < ground(list[q] - 10.5) - 0.5 || list[q + 3] > 5, `${list[q + 3]}`); // down into the ground, or only what hangs over the roof
});

test('a bush that has grown together with the wall stays, also when a tree stands next to it', async () => {
  const t = [tree(3, 12, 5, 1.6)], bush = (x, z) => Math.abs(x - 1) < 2.4 && z >= 5 && z < 8.2, w = await world(t, (x, z) => (Math.abs(x) < 7 && Math.abs(z) < 5 ? 6 : bush(x, z) ? 3.2 + 2 * lump(x, z, 5) : Math.abs(x - 2) < 1.2 && z >= 8.2 && z < 10.6 ? 0.8 : 0)), cells = []; // low wax from one to the other
  for (let k = 0; k < 40; k++) for (let i = 0; i < 40; i++) { const x = i - 19.5, z = k - 9.5, far = Math.max(0, Math.hypot(x - t[0].x - 0.7, z - t[0].z) - t[0].r); if (far < RIM) cells.push({ i, k, x, z, far }); }
  const list = await holes(cells, w), open = Array.from({ length: list.length / 4 }, (_, q) => [list[4 * q] - 19.5, list[4 * q + 1] - 9.5]);
  assert.ok(open.some(([x, z]) => Math.hypot(x - 3.7, z - 12) < 0.8), 'the tree goes');
  assert.ok(!open.some(([, z]) => z < 8), `${open.filter(([, z]) => z < 8).join(' ')}`);
});

test('the ground under them closes every gap, and lies right under what Google has around it', async () => {
  const w = await world([]), cells = []; for (let x = 10; x < 15; x++) for (let z = -3; z < 3; z++) cells.push([x, z]);
  const { position, index, spots } = await bed(cells, w);
  assert.equal(index.length, 7 * 8 * 6); // one more cell on every side
  assert.equal(spots.length, 8 * 9);
  for (let i = 0; i < position.length; i += 3) assert.ok(Math.abs(position[i + 1] - ground(position[i]) + 0.05) < 0.06, `${position[i + 1]}`);
  const wall = await bed([[5, 0], [6, 1]], { ...w, bare: (x) => (x < 6 ? null : ground(x)) }); // nobody knows the ground inside a house
  assert.ok([...wall.position].every(Number.isFinite) && Math.max(...wall.position.filter((_, i) => i % 3 === 1)) < 1);
});

test('the ground goes on under the hollow crowns next to a hole, but not into a house and not over a lawn', async () => {
  const bare = () => 10, crown = (x, z) => x >= 2 && x < 30 && z > -20 && z < 20, raw = (x, z) => (crown(x, z) || (x < -4 && z > 0) ? 24 : 10), house = { is: (x) => x < -4 }, cells = [[0, 0], [1, 0], [0, 1], [1, 1]];
  const { spots, position } = await bed(cells, { raw, bare, house }, 14), xs = spots.map((s) => s[0]);
  assert.ok(Math.max(...xs) >= 15 && Math.max(...xs) <= 18, `${Math.max(...xs)}`);
  assert.ok(Math.min(...xs) >= -1, 'nothing under the house');
  assert.ok(position.every((v, i) => i % 3 !== 1 || Math.abs(v - 9.95) < 1e-4));
  assert.equal((await bed(cells, { raw, bare, house })).spots.length, 25, 'one cell more around, as before');
});

test('a crown that hangs over a roof goes, and the roof stays; a shed on no list stays, too, and so does a car next to a tree', async () => {
  const t = [tree(4.3, 7, 13, 3.6), tree(-14, 9, 8, 3)], shed = (x, z) => x > -20 && x < -16 && z > 2 && z < 6, car = (x, z) => x > -10.4 && x < -8.6 && z > 12.6 && z < 17;
  const w = await world(t, (x, z) => (Math.abs(x) < 6 && Math.abs(z) < 5 ? 7 - 0.5 * Math.abs(z) : shed(x, z) ? 2.6 + 0.2 * (x + 18) : car(x, z) ? 1.3 : 0)), cells = [];
  for (let k = 0; k < 50; k++) for (let i = 0; i < 50; i++) { const x = i - 24.5, z = k - 14.5, far = Math.min(...t.map((q) => Math.max(0, Math.hypot(x - q.x - 0.7, z - q.z) - q.r))); if (far < RIM) cells.push({ i, k, x, z, far }); }
  const list = await holes(cells, w), from = new Map(Array.from({ length: list.length / 4 }, (_, q) => [`${list[4 * q] - 24.5},${list[4 * q + 1] - 14.5}`, list[4 * q + 3]]));
  assert.ok(from.get('4.5,8.5') < 0 && from.get('5.5,3.5') > 5 && from.get('5.5,3.5') < 7.5, `${from.get('4.5,8.5')} ${from.get('5.5,3.5')}`);
  for (const [x, z] of [[-17.5, 3.5], [-18.5, 4.5], [-16.5, 5.5]]) assert.ok(!from.has(`${x},${z}`), `the shed at ${x} ${z}`);
  for (const z of [13.5, 14.5, 15.5, 16.5]) assert.ok(!from.has(`-9.5,${z}`), `the car at ${z}`);
});

test('where a hole ends and the crowns go on there is a wall, and none toward the lawn, a house or the hole itself', () => {
  const cells = []; for (let x = 0; x < 10; x++) for (let z = 0; z < 6; z++) cells.push([x, z]);
  const here = { raw: (x) => (x > 5 ? 14 : 2.1), bare: () => 2 }, all = rim(cells, here, (x, z) => z > 6 && x < 8);
  assert.ok(all.length > 0 && all.every((e) => e.x > 4.5 && e.low === 2 && e.high === 14 && !(e.x > 0 && e.x < 10 && e.z > 0 && e.z < 6)));
  assert.ok(!all.some((e) => e.z > 6 && e.x < 8), 'not in front of a house');
  assert.equal(all.filter((e) => e.x > 10).length, 6);
  for (const e of all) assert.ok(Math.abs((e.at[0] + e.at[2]) / 2 + 0.5 * e.out[0] - e.x) < 1e-9 && Math.abs((e.at[1] + e.at[3]) / 2 + 0.5 * e.out[1] - e.z) < 1e-9);
});

test('the wall of leaves has no gap from one meter to the next, stands behind the hole, and faces it', () => {
  const cells = []; for (let x = -6; x < 6; x++) for (let z = -6; z < 6; z++) if (Math.hypot(x + 0.5, z + 0.5) < 5.5) cells.push([x, z]);
  const edges = rim(cells, { raw: (x, z) => 12 + 0.3 * x + 0.2 * z, bare: () => 1 }).map((e, i) => ({ ...e, dye: [-1 - i, -2 - i] })), { position, leaf, index } = hedge(edges), n = position.length / 3, seen = new Map();
  assert.equal(index.length % 3, 0);
  for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((a) => position[3 * i + a].toFixed(4)).join(); seen.set(k, (seen.get(k) ?? 0) + 1); assert.ok(leaf[2 * i + 1] >= 0 && leaf[2 * i + 1] <= 1.05); }
  assert.ok([...seen.values()].every((c) => c >= 2), 'every corner belongs to two meters of it');
  let inward = 0;
  for (let i = 0; i < index.length; i += 3) { const [a, b, c] = [0, 1, 2].map((q) => [0, 1, 2].map((k) => position[3 * index[i + q] + k])), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]), m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; if (m[0] * a[0] + m[2] * a[2] < 0) inward++; }
  assert.ok(inward > 0.85 * index.length / 3, `${inward} of ${index.length / 3} look into the hole`);
  const far = Array.from({ length: n }, (_, i) => Math.hypot(position[3 * i], position[3 * i + 2]));
  assert.ok(Math.min(...far) > 4 && Math.max(...far) < 8.2);
});

test('what is closer to a tree that stays Google\'s stays with it', async () => {
  const ours = [{ x: 0, z: 0, r: 3 }], others = [{ x: 8, z: 0, r: 3 }], foreign = between2(ours, others), cells = [];
  assert.ok(!foreign(3.5, 0) && foreign(4.5, 0) && !foreign(-6, 0));
  for (let i = 0; i < 24; i++) for (let k = 0; k < 24; k++) { const x = i - 12 + 0.5, z = k - 12 + 0.5, far = Math.max(0, Math.hypot(x, z) - 3); if (far < 3.4) cells.push({ i, k, x, z, far, in: Math.hypot(x, z) / 3 }); }
  const here = { raw: () => 10, bare: () => 1, house: { top: () => null } }, all = await holes(cells, here), cut = await holes(cells, { ...here, foreign }), xs = (l) => Array.from({ length: l.length / 4 }, (_, k) => l[4 * k] - 11.5);
  assert.ok(Math.max(...xs(all)) > 5 && Math.max(...xs(cut)) < 5 && Math.min(...xs(cut)) === Math.min(...xs(all)));
});

test('a tree that the lists have a step beside its crown goes there, and one that is gone does not grow next to the others', async () => {
  const seen = [tree(12, 10, 9, 3.2), tree(-14, -10, 8, 3), tree(20, -6, 9, 3), tree(-20, 8, 8, 3.1), tree(-8, 18, 9, 3)], w = await world(seen), list = seen.map((t, i) => (i ? t : { ...t, x: t.x - 2, z: t.z + 2 })), gone = tree(16.6, 13.4, 9, 3); // the first one is off by itself, and next to it one was cut down
  const near = [...list, gone].map((t) => ({ ...t, x: t.x + 0.7, far: Math.hypot(t.x, t.z) })), out = await plant(near, w), one = out.filter((t) => Math.hypot(t.x - 12.7, t.z - 10) < 3.5);
  assert.equal(out.length, 5);
  assert.equal(one.length, 1);
  assert.ok(Math.hypot(one[0].x - 12.7, one[0].z - 10) < 1.6, `${one[0].x} ${one[0].z}`);
});

test('a tree on a deck stands on the deck, and one in a wood on the ground', () => {
  const n = 256, cell = 0.25, at = (x, z) => { const i = Math.floor(x / cell) + n / 2, j = Math.floor(z / cell) + n / 2; return i < 4 || j < 4 || i > n - 5 || j > n - 5 ? -1 : (n - 1 - j) * n + i; }, luck = dice(5);
  const map = (high) => { const px = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) px[(n - 1 - j) * n + i] = 5000 + high((i + 0.5 - n / 2) * cell, (j + 0.5 - n / 2) * cell); return px; };
  const crowns = (list, top, ground) => (x, z) => { const t = list.find(([a, b, r]) => Math.hypot(x - a, z - b) < r); return t ? ground(x, z) + top + 1.5 * luck() - 0.4 * Math.hypot(x - t[0], z - t[1]) : ground(x, z) + 0.06 * luck(); };
  const plaza = map(crowns([[0, 0, 3], [8, 0, 3], [-8, 0, 3], [16, 0, 3]], 6, (x, z) => (z < 14 ? 20 : 0))); // a row of them on a deck that ends at z = 14
  assert.ok(Math.abs(deck(plaza, n, at, { x: 0, z: 0, r: 3 }, 5000) - 5020) < 0.3);
  assert.ok(Math.abs(deck(plaza, n, at, { x: 8, z: 0, r: 3 }, 5000) - 5020) < 0.3, 'also between two others');
  assert.equal(deck(plaza, n, at, { x: 0, z: 0, r: 3 }, 5019.8), null, 'the maps know that deck: then it is the ground');
  assert.equal(deck(map(crowns([[0, 0, 3], [8, 0, 3]], 6, () => 0)), n, at, { x: 0, z: 0, r: 3 }, 5000), null, 'a street with trees');
  const wood = map((x, z) => 11 + 3 * Math.sin(x * 1.3) * Math.cos(z * 1.1) + 1.4 * luck());
  assert.equal(deck(wood, n, at, { x: 0, z: 0, r: 3 }, 5000), null, 'nobody sees the ground in a wood, but it is not flat up there');
  const yard = map((x, z) => (z > 4.5 ? 9 : Math.hypot(x, z) < 3 ? 7 + luck() : 0.05 * luck()));
  assert.equal(deck(yard, n, at, { x: 0, z: 0, r: 3 }, 5000), null, 'a tree next to a flat roof');
});
