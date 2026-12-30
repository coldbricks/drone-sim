// Parking lots: a car of ours has to stand where a lump is in the picture, and nowhere else.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEEP, LANE, WIDE, along, flat, layouts, lines, paint, parked, tarmac } from '../src/lots.js';
import { within } from '../src/real.js';

const A = 0.3, turned = ([x, z]) => [x * Math.cos(A) - z * Math.sin(A), x * Math.sin(A) + z * Math.cos(A)], back = ([x, z]) => [x * Math.cos(A) + z * Math.sin(A), z * Math.cos(A) - x * Math.sin(A)];
const chance = (k) => { const v = Math.sin(k * 127.1 + 3.3) * 43758.5453; return v - Math.floor(v); };
/** A lot as it is out there: rows of stalls on both sides of lanes, on a slope, two of three taken. off: how far the map lies beside it, black: one of how many cars is black, which comes out low and full of holes. */
function place({ w = 70, lanes = [-18, 0, 18], full = 0.66, off = [0.9, -0.8], slope = [0.03, 0.012], black = 0 } = {}) {
  const d = lanes.length * 18, cars = [];
  lanes.forEach((z, j) => { for (const side of [-1, 1]) for (let i = 0; i < Math.floor((w - 2) / WIDE); i++) if (chance(i + 100 * j + 1000 * side) < full) cars.push([-w / 2 + 1 + (i + 0.5) * WIDE + 0.15 * (chance(i) - 0.5), z + side * (LANE + DEEP) / 2]); });
  const ground = (x, z) => 80 + slope[0] * x + slope[1] * z, raw = (x, z) => { // melted: round at the edges, and lower than they are
    const [u, v] = back([x, z]);
    let h = 0;
    for (const [k, [a, b]] of cars.entries()) { if (black && k % black === 1) { if (Math.abs(u - a) < 0.95 && Math.abs(v - b) < 1.9) h = Math.max(h, 0.5 - 0.35 * (Math.sin(u * 3 + k) > 0.8)); continue; } const p = Math.max(0, Math.abs(u - a) - 0.55) / 0.55, q = Math.max(0, Math.abs(v - b) - 1.7) / 0.7; h = Math.max(h, 1.35 * Math.max(0, 1 - p * p - q * q)); }
    return Math.abs(u) > w / 2 + 6 || Math.abs(v) > d / 2 + 6 ? null : ground(x, z) + h + 0.04 * (chance(Math.round(x * 4) + 977 * Math.round(z * 4)) - 0.5);
  };
  const moved = ([x, z]) => { const [a, b] = turned([x, z]); return [a + off[0], b + off[1]]; }, ring = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(moved);
  return { ring, aisles: lanes.map((z) => [[-w / 2 + 1, z], [w / 2 - 1, z]].map(moved)), raw, ground, cars: cars.map(turned) };
}
const close = (list, [x, z]) => Math.min(...list.map(([a, b]) => Math.hypot(a - x, b - z)));

for (const [name, lanes, some] of [['the lanes from the map', true, {}], ['nothing but its outline', false, {}], ['one single row', false, { lanes: [0], w: 46 }]]) test(`a lot with ${name}: a car for every lump, and none where there is none`, async () => {
  const it = place(some), { cars, ground } = await parked({ ring: it.ring, aisles: lanes ? it.aisles : [] }, it.raw), own = cars.map((c) => c.at);
  const found = it.cars.filter((c) => close(own, c) < 0.8).length / it.cars.length, right = own.filter((c) => close(it.cars, c) < 0.8).length / own.length;
  const beside = cars.map((c) => close(it.cars, [c.x, c.z])).sort((a, b) => a - b);
  assert.ok(beside[Math.floor(0.9 * beside.length)] < 0.25, `nine of ten stand within ${beside[Math.floor(0.9 * beside.length)].toFixed(2)} m of where they are`);
  assert.ok(found > 0.93, `${Math.round(100 * found)} % of the lumps`);
  assert.ok(right > 0.95, `${Math.round(100 * right)} % of the cars`);
  for (const c of cars) {
    assert.ok(Math.abs(c.y - it.ground(c.x, c.z)) < 0.12 && Math.abs(ground(c.x, c.z) - c.y) < 1e-6, `stands ${(c.y - it.ground(c.x, c.z)).toFixed(2)} m over the ground`);
    const way = [Math.sin(c.h), -Math.cos(c.h)], across = turned([0, 1]);
    assert.ok(Math.abs(way[0] * across[0] + way[1] * across[1]) > 0.99, 'along its stall');
    assert.ok(Math.abs(c.up) < 0.08 && Math.abs(c.lean) < 0.08);
  }
  for (const [i, a] of cars.entries()) for (const b of cars.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 2, 'two in one stall');
});

test('a black car comes out low and full of holes: between others it is a car all the same', async () => {
  const it = place({ full: 0.9, black: 6 }), found = await parked({ ring: it.ring, aisles: it.aisles }, it.raw), own = found.cars.map((c) => c.at), low = it.cars.filter((c, k) => k % 6 === 1);
  const got = low.filter((c) => close(own, c) < 0.8).length / low.length, all = it.cars.filter((c) => close(own, c) < 0.8).length / it.cars.length;
  assert.ok(low.length > 15 && got > 0.85, `${Math.round(100 * got)} % of ${low.length}`);
  assert.ok(all > 0.93, `${Math.round(100 * all)} % of all`);
  assert.ok(Math.abs(found.over(...it.cars[1]) - 0.5) < 0.45 && Array.isArray(found.rest));
  const alone = place({ full: 1, black: 1 }); // nothing but low lumps: that is a lot full of something else
  alone.cars.length = 0;
  assert.equal(await parked({ ring: alone.ring, aisles: alone.aisles }, (x, z) => { const h = alone.ground(x, z), [u, v] = back([x, z]); return h + (Math.sin(u) > 0.2 && Math.sin(v * 0.7) > 0.3 ? 0.4 : 0); }), null);
});

test('a truck in the next stall stays whole', async () => {
  const it = place({ lanes: [0], w: 46, full: 1 }), [a, b] = back(it.cars[4]), raw = (x, z) => { const [u, v] = back([x, z]), h = it.raw(x, z); return h !== null && Math.abs(u - a) < 1.2 && Math.abs(v - b) < 2.6 ? it.ground(x, z) + 3.4 : h; };
  const { cars, tall } = await parked({ ring: it.ring, aisles: it.aisles }, raw), mid = it.cars[4], next = it.cars[5];
  assert.ok(close(cars.map((c) => c.at), mid) > 2, 'that is no car');
  assert.ok(tall(...mid) && !tall(...next) && close(cars.map((c) => c.at), next) < 0.8);
});

test('the paint of a car: white, gray and black stay that under a blue haze, and red stays red', () => {
  const gray = [0.09, 0.106, 0.156], hazy = (c) => { const l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; return c.map((v, k) => v + Math.min(1, l / 0.108) * (gray[k] - 0.108)); }, seen = (c, seed) => { const n = paint([hazy(c), null, hazy(c)], gray, seed); return [n >> 16, (n >> 8) & 255, n & 255]; };
  for (const [name, c, from, to] of [['white', [0.5, 0.5, 0.5], 200, 255], ['silver', [0.25, 0.25, 0.25], 125, 185], ['gray', [0.1, 0.1, 0.1], 75, 105], ['black', [0.015, 0.015, 0.015], 16, 45]]) {
    const s = seen(c);
    assert.ok(Math.max(...s) - Math.min(...s) < 14, `${name} is not gray: ${s}`);
    assert.ok(s[1] >= from && s[1] <= to, `${name}: ${s}`);
  }
  const red = seen([0.25, 0.03, 0.03]), blue = seen([0.03, 0.06, 0.22]);
  assert.ok(red[0] > 1.8 * red[1] && red[0] > 1.8 * red[2], `red: ${red}`);
  assert.ok(blue[2] > 1.5 * blue[0], `blue: ${blue}`);
  assert.ok(paint([null, null, null], gray, 0.3) > 0, 'nobody knows: one of the usual ones');
});

test('the color of the asphalt, without lines, oil and cars', async () => {
  const tar = (x) => [0.09 + 0.0004 * x, 0.1 + 0.0004 * x, 0.14], color = (x, z) => (Math.abs(x % 2.7) < 0.12 ? [0.6, 0.6, 0.55] : Math.hypot((x % 5) - 2, (z % 5) - 2) < 0.7 ? [0.02, 0.02, 0.03] : tar(x)), clear = (x, z) => !(x > 10 && x < 22 && z > 6 && z < 20), g = await tarmac([0, 0, 40, 30], color, clear);
  for (const [x, z] of [[3, 3], [16, 13], [38, 28], [-5, -5]]) g(x, z).forEach((v, k) => assert.ok(Math.abs(v / tar(Math.max(0, x))[k] - 1) < 0.08, `${x}, ${z}: ${g(x, z)}`));
  assert.equal(await tarmac([0, 0, 10, 10], () => null, () => true), null);
});

test('an empty lot stays empty, and trees and houses are no cars', async () => {
  const it = place({ full: 0 });
  assert.equal(await parked({ ring: it.ring, aisles: it.aisles }, it.raw), null);
  const trees = (x, z) => { const h = it.raw(x, z), [u, v] = back([x, z]); return h === null ? null : h + (Math.hypot(u - 10, v - 12) < 4 ? 7 : Math.hypot(u + 20, v + 6) < 3 ? 0.4 : 0); };
  assert.equal(await parked({ ring: it.ring, aisles: it.aisles }, trees), null);
});

test('stalls lie inside of the lot, beside the lanes and never in one', () => {
  const it = place(), l = along(it.ring, it.aisles);
  assert.ok(l.length > 120 && l.length <= 6 * 26, `${l.length}`);
  for (const s of l) { assert.ok(within(it.ring, s.x, s.z)); const [, v] = back([s.x - 0.9, s.z + 0.8]); assert.ok([-18, 0, 18].every((z) => Math.abs(v - z) > LANE / 2 + 1.5)); }
  assert.ok(layouts({ ring: it.ring }).length > 2, 'without lanes the ground has to choose');
  assert.deepEqual(layouts({ ring: [[0, 0], [5, 0], [5, 5], [0, 5]] }), [], 'a driveway is no lot');
});

test('the ground of a lot runs under its cars', async () => {
  const it = place({ full: 1 }), g = await flat(it.ring, it.raw);
  for (const [x, z] of it.cars) assert.ok(Math.abs(g(x, z) - it.ground(x, z)) < 0.12, `${(g(x, z) - it.ground(x, z)).toFixed(2)}`);
});

test('lines beside a car, and only where the ground is ours', async () => {
  const it = place({ lanes: [0], w: 46 }), { cars } = await parked({ ring: it.ring, aisles: it.aisles }, it.raw), all = lines(cars, () => true), some = lines(cars, (x, z) => back([x, z])[0] < 0);
  assert.ok(all.length > cars.length && all.length <= 2 * cars.length);
  assert.ok(some.length && some.every((l) => l.every((p) => back(p)[0] < 0.6)));
  for (const l of all) assert.equal(l.length, 4);
});
