import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LAST, ROOM, SIZE, cover, frame, ground, latOf, lonOf, packed, reach, tileOf, town } from '../src/plot.js';
import { ROOF, Sheet, TRUNK, humps, shell, tree } from '../src/shells.js';

const style = { long: 32, gap: 3, at: (row, m, v) => [m / 32, v] }, how = { put: (u, v) => [u, v], y: 0, low: 1, style, roof: (x, z) => [0.5 + x / 200, 0.5 + z / 200], plain: [0, 0] };
/** Every triangle of a sheet: its middle, which way it faces, and what its corners say about that. */
const faces = ({ p, n, ix }) => { const out = []; for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => p.slice(3 * ix[i + k], 3 * ix[i + k] + 3)), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]), m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...m); out.push({ at: a.map((v, k) => (v + b[k] + c[k]) / 3), way: m.map((v) => v / l), area: l / 2, says: n.slice(4 * ix[i], 4 * ix[i] + 3).map((v) => v / 127) }); } return out; };
const wings = (list) => ({ kind: 'house', base: 0.3, H: 2.7, floors: 2, stacks: [], wings: list });

test('everything on a house looks outward, and the roof upward', () => {
  for (const kind of ['gable', 'hip', 'lean', 'flat']) for (const way of kind === 'lean' ? [0, 1, 2, 3] : [0, 1]) for (const few of [false, true]) {
    const walls = new Sheet(), roofs = new Sheet();
    shell({ walls, roofs }, wings([{ box: [-6, -4, 6, 4], floors: 2, kind, way, rise: kind === 'flat' ? 0 : 2 }]), { ...how, few });
    for (const f of faces(walls)) assert.ok(f.at[0] * f.way[0] + f.at[2] * f.way[2] > 0.1 && Math.abs(f.way[1]) < 1e-6, `a wall of a ${kind} roof ${way} looks inward`);
    for (const f of faces(roofs)) assert.ok(f.way[1] > 0.3, `a ${kind} roof ${way} looks down`);
    for (const f of [...faces(walls), ...faces(roofs)]) assert.ok(f.way.every((v, k) => Math.abs(v - f.says[k]) < 0.02));
    const area = faces(walls).reduce((s, f) => s + f.area, 0), gables = { gable: way ? 2 * 4 * 0.5 * 2 * 2 : 2 * 4 * 0.5 * 2 * 1, hip: 0, flat: 0, lean: 0 }[kind];
    if (kind !== 'lean') assert.ok(Math.abs(area - (2 * 12 + 2 * 8) * (1 + 0.3 + 5.4) - (kind === 'gable' ? (way ? 12 : 8) * 2 : 0)) < 0.5, `${kind} ${way}: ${area}, ${gables}`);
    assert.ok(Math.max(...roofs.p.filter((_, i) => i % 3 === 1)) > (kind === 'flat' ? 5.7 : 7.6));
  }
});

test('a tall one with a crooked outline is closed all around, and its roof covers all of it', () => {
  const poly = [[-20, -10], [-20, 10], [5, 10], [5, 25], [20, 25], [20, -10]], walls = new Sheet(), roofs = new Sheet();
  for (const p of [poly, poly.toReversed()]) {
    walls.p.length = walls.ix.length = walls.n.length = walls.t.length = roofs.p.length = roofs.ix.length = roofs.n.length = roofs.t.length = 0;
    shell({ walls, roofs }, { kind: 'office', poly: p, base: 0.25, H: 3.9, floors: 8, rise: 0 }, how);
    const f = faces(walls), sum = f.reduce((s, q) => s.map((v, k) => v + q.way[k] * q.area), [0, 0, 0]);
    assert.ok(sum.every((v) => Math.abs(v) < 1e-3), 'it is not closed');
    assert.ok(Math.abs(f.reduce((s, q) => s + (q.at[0] * q.way[0] + q.at[2] * q.way[2]) * q.area, 0) / 2 / (1 + 0.25 + 31.2 + 0.5) - 1025) < 1, 'its walls look inward');
    const top = faces(roofs);
    assert.ok(top.every((q) => q.way[1] > 0.99));
    assert.ok(Math.abs(top.reduce((s, q) => s + q.area, 0) - 1025) < 0.01);
  }
  assert.ok(walls.t.every((v) => v >= 0 && v <= 1.0001), 'a wall reaches out of its picture');
});

test('what stands on a flat roof becomes a few boxes', () => {
  const poly = [[-20, -10], [-20, 10], [20, 10], [20, -10]], seen = [];
  for (let x = -19.5; x < 20; x++) for (let z = -9.5; z < 10; z++) seen.push([x, z, x > 0 && x < 8 && z > -4 && z < 4 ? 16 : 12]);
  const list = humps(poly, seen, 1, 12);
  assert.equal(list.length, 1);
  const [x0, z0, x1, z1, h] = list[0];
  assert.ok(Math.abs(x0) < 1.6 && Math.abs(x1 - 8) < 1.6 && Math.abs(z0 + 4) < 1.6 && Math.abs(z1 - 4) < 1.6 && Math.abs(h - 16) < 0.01);
});

test('a tree is round, stands on its spot and looks outward', () => {
  let n = 0;
  const s = new Sheet();
  tree(s, 10, 5, -3, { h: 12, r: 3, low: 3, roll: () => (n = (n * 0.7 + 0.311) % 1), leaf: (u, v) => [u, v], bark: [0, 0] });
  const f = faces(s);
  const crown = f.filter((q) => q.at[1] > 9.5);
  assert.ok(crown.length > 60 && crown.filter((q) => (q.at[0] - 10) * q.way[0] + (q.at[1] - 11.5) * q.way[1] + (q.at[2] + 3) * q.way[2] > 0).length > 0.8 * crown.length);
  assert.ok(Math.max(...s.p.filter((_, i) => i % 3 === 1)) < 18.5 && s.t.every((v) => v >= 0 && v <= 1));
});

test('a trunk is wide at its foot, and a roof says that it is one', () => {
  let n = 0.37;
  const s = new Sheet();
  tree(s, 10, 5, -3, { h: 12, r: 3, low: 3, roll: () => (n = (n * 0.7 + 0.311) % 1), leaf: (u, v) => [u, v], bark: [0, 0] });
  const wood = [], all = s.p.length / 3;
  for (let i = 0; i < all; i++) if (s.n[4 * i + 3] === Math.round(TRUNK * 127)) wood.push({ y: s.p[3 * i + 1] - 5, r: Math.hypot(s.p[3 * i] - 10, s.p[3 * i + 2] + 3) });
  const at = [...new Set(wood.map((q) => q.y.toFixed(2)))].map(Number).sort((a, b) => a - b), wide = at.map((y) => wood.find((q) => Math.abs(q.y - y) < 0.01).r);
  assert.ok(at[0] < 0 && at.at(-1) > 3, 'from under the ground up into the crown');
  assert.ok(wide.every((r, k) => !k || r < wide[k - 1]) && wide[0] > 2 * wide.at(-1), wide.join());
  for (const f of faces({ ...s, ix: s.ix.slice(-3 * 20) })) assert.ok((f.at[0] - 10) * f.way[0] + (f.at[2] + 3) * f.way[2] > 0, 'its bark is outside');
  const walls = new Sheet(), roofs = new Sheet();
  shell({ walls, roofs }, wings([{ box: [-6, -4, 6, 4], floors: 2, kind: 'gable', way: 0, rise: 2 }]), how);
  assert.ok(roofs.n.filter((_, i) => i % 4 === 3).every((v) => v === Math.round(ROOF * 127)) && !walls.n.filter((_, i) => i % 4 === 3).includes(Math.round(ROOF * 127)));
});

test('the ground lies where it is on Earth, and the piece next to it begins where it ends', () => {
  const z = LAST, [x, y] = tileOf(42.7352, -73.7489, z), high = (lat, lon) => 60 + 3000 * (lat - 42.7352) + 2000 * (lon + 73.7489), a = ground({ z, x, y, high }), b = ground({ z, x: x + 1, y, high });
  const world = (g, k) => { const m = g.at.matrix, [u, v, w] = g.sheet.p.slice(3 * k, 3 * k + 3); return [0, 1, 2].map((r) => m[r] * u + m[4 + r] * v + m[8 + r] * w + m[12 + r]); };
  for (let j = 0; j <= 32; j += 8) assert.ok(Math.hypot(...world(a, j * 33 + 32).map((v, k) => v - world(b, j * 33)[k])) < 0.001);
  assert.ok(faces(a.sheet).slice(0, 2048).every((f) => f.way[1] > 0.9));
  const e = frame(latOf(y + 0.5, z), lonOf(x + 0.5, z), 0);
  assert.ok(Math.abs(Math.hypot(...e.matrix.slice(12, 15)) - 6368500) < 3000);
  assert.ok(Math.abs(a.floor(0, 0)) < 0.05);
  const p = packed(a.sheet);
  assert.ok(p.position.length === a.sheet.p.length && p.packed.count === p.index.length && p.ball[3] < 120);
});

test('a house stands on the piece its middle is in, once', () => {
  const z = LAST, [x, y] = tileOf(42.7352, -73.7489, z), lat = latOf(y + 0.5, z), lon = lonOf(x + 0.98, z), home = { id: 'w1', ring: [[lon, lat], [lon + 0.0002, lat], [lon + 0.0002, lat - 0.0001], [lon, lat - 0.0001]] }, r = { turn: 0, at: [8.2, 5.5], poly: [[-8, -5], [-8, 5], [8, 5], [8, -5]], kind: 'office', H: 3, floors: 2, base: 0.25, rise: 0, tall: 7 };
  const many = [x, x + 1].map((i) => { const land = ground({ z, x: i, y, high: () => 50 }), walls = new Sheet(); town({ z, x: i, y }, land, [home], { plan: () => r, style: () => style, walls, plain: [0, 0] }); return walls.ix.length; });
  assert.deepEqual(many.map((n) => n > 0), [false, true]);
});

test('of a school every piece it reaches over shows its own share, under its own photo, and together they are all of it', () => {
  const z = LAST, [x, y] = tileOf(42.7352, -73.7489, z), lat0 = latOf(y + 0.7, z), lon0 = lonOf(x + 0.6, z), E = 111320 * Math.cos(lat0 * Math.PI / 180), N = 110950, W = 260, D = 90, high = (lat, lon) => 50 + 2000 * (lat - lat0) + 800 * (lon - lon0);
  const home = { id: 'w2', ring: [[0, 0], [W, 0], [W, D], [0, D]].map(([u, v]) => [lon0 + u / E, lat0 - v / N]) }, r = { turn: 0, at: [W / 2, D / 2], size: W * D, poly: [[-W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2], [W / 2, -D / 2]], kind: 'school', H: 4, floors: 2, base: 0.25, rise: 0, tall: 9 };
  const [x0, y0, x1, y1] = reach(home, z);
  assert.ok(x1 - x0 >= 2 && y1 > y0);
  assert.equal(reach({ ring: home.ring.map(([a, b]) => [lon0 + (a - lon0) / 12, lat0 + (b - lat0) / 6]) }, z), null, 'a house is too small for that');
  let all = 0;
  const tops = [], share = new Set();
  for (let j = y0 - 1; j <= y1 + 1; j++) for (let i = x0 - 1; i <= x1 + 1; i++) {
    const land = ground({ z, x: i, y: j, high }), before = land.sheet.ix.length, first = land.sheet.p.length / 3, walls = new Sheet();
    town({ z, x: i, y: j }, land, [home], { plan: () => r, style: () => style, walls, plain: [0, 0] });
    const here = i >= x0 && i <= x1 && j >= y0 && j <= y1, roof = { ...land.sheet, ix: land.sheet.ix.slice(before) };
    assert.equal(roof.ix.length > 0, here, `${i - x0} ${j - y0}`);
    if (!here) continue;
    share.add(`${i} ${j}`);
    all += faces(roof).reduce((sum, f) => sum + f.area, 0);
    for (let k = first; k < land.sheet.p.length / 3; k++) { const [px, py, pz] = land.sheet.p.slice(3 * k, 3 * k + 3), [u, v] = land.share(px, pz), t = land.sheet.t.slice(2 * k, 2 * k + 2), want = land.pic(px, pz); assert.ok(u > -1e-6 && u < 1 + 1e-6 && v > -1e-6 && v < 1 + 1e-6, `${u} ${v}`); assert.ok(Math.hypot(t[0] - want[0], t[1] - want[1]) < 1e-6, 'right over its photo'); tops.push(py + high(land.lat0, land.lon0)); }
    for (let k = 0; k < walls.p.length; k += 3) { const [u, v] = land.share(walls.p[k], walls.p[k + 2]); assert.ok(u > -1e-6 && u < 1 + 1e-6 && v > -1e-6 && v < 1 + 1e-6); }
    for (const f of faces(walls)) assert.ok(f.way.every((v, k) => Math.abs(v - f.says[k]) < 0.02), 'what was cut still looks the same way');
  }
  assert.ok(Math.abs(all / (W * D) - 1) < 0.003, `${all.toFixed(0)} of ${W * D} square meters`);
  assert.ok(Math.max(...tops) - Math.min(...tops) < 0.05, 'and it has one roof, not one per piece');
  assert.equal(share.size, (x1 - x0 + 1) * (y1 - y0 + 1));
});

test('a roof that reaches over the edge of its photo is covered with what there is of it', () => {
  const z = LAST, [x, y] = tileOf(42.7352, -73.7489, z), land = ground({ z, x, y, high: () => 50 }), on = ([u, v]) => u * SIZE >= ROOM.edge - 0.01 && v * SIZE >= ROOM.edge - 0.01 && u * SIZE <= ROOM.edge + ROOM.ground + 0.01 && v * SIZE <= ROOM.edge + ROOM.ground + 0.01, near = (a, b) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9, `${a} ${b}`);
  const inside = [[-10, -10], [10, -10], [10, 10], [-10, 10]], over = [[30, -10], [90, -10], [90, 10], [30, 10]];
  assert.equal(cover(land, inside), land.pic);
  assert.ok(!on(land.pic(90, 0)), 'there it ends');
  const roof = cover(land, over);
  assert.ok(over.every((c) => on(roof(...c))));
  near(roof(30, 5), land.pic(30, 5)); // on the inner side it is right where it was
  assert.ok(Math.abs(roof(90, 0)[0] * SIZE - (ROOM.edge + ROOM.ground)) < 0.01, 'and the far end of the house has the last of it');
});

test('both halves of a wall take their number from the same corner, whichever one the card asks', () => {
  const made = (first) => { Sheet.first = first; try { const s = new Sheet(); s.face([[0, 0, 0], [4, 0, 0], [4, 3, 0], [0, 3, 0]], [[0, 0], [1, 0], [1, 1], [0, 1]]); s.face([[9, 0, 0], [9, 3, 0], [9, 0, 3]], [[0, 0], [1, 0], [1, 1]]); return s; } finally { Sheet.first = false; } };
  const [last, first] = [false, true].map((f) => made(f).ix), halves = (ix) => [ix.slice(0, 3), ix.slice(3, 6), ix.slice(6)], around = ([a, b, c]) => { const k = Math.min(a, b, c); return (k === a ? [a, b, c] : k === b ? [b, c, a] : [c, a, b]).join(); };
  assert.equal(last[2], last[5]);
  assert.equal(first[0], first[3]);
  assert.deepEqual(halves(first).map(around), halves(last).map(around), 'the same triangles, seen from the same side');
});
