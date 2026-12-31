// Buildings with a plan of their own: do they stand where the laser saw them, does everything in them hold on to something, and does nothing stick out of Google's picture?
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { glueUp } from '../src/glue.js';
import { hold, weight } from '../src/kit.js';
import { LANDMARKS, like, over } from '../src/landmarks.js';
import { areaOf, openings, raise, survey, within } from '../src/real.js';

const ID = 'w1299443978', mark = LANDMARKS[ID], outline = Array.from({ length: 24 }, (_, i) => [100 + 36 * Math.cos(i * Math.PI / 12), 50 + 40 * Math.sin(i * Math.PI / 12)]); // some outline around [100, 50]
const r = survey({ id: ID, name: 'The Egg', kind: 'office', h: 40 }, outline), blocks = raise(r), seats = blocks.filter((b) => b.item), rest = blocks.filter((b) => !b.item);

test('the Egg stands where the laser saw it, not where the outline is, and points along the plaza', () => {
  assert.equal(r.kind, 'egg');
  assert.ok(Math.hypot(r.at[0] - 100 - mark.off[0], r.at[1] - 50 - mark.off[1]) < 1e-6);
  const c = Math.cos(r.turn), n = Math.sin(r.turn), x = [c, -n]; // its own x axis in the frame, as town.js turns it: east and south
  assert.ok(Math.abs(x[0] - mark.way[0]) < 1e-3 && Math.abs(x[1] - mark.way[1]) < 1e-3, `${x}`);
  assert.ok(areaOf(r.poly) < 0 && Math.abs(Math.abs(areaOf(r.poly)) / (Math.PI * mark.half[0] * mark.half[1]) - 1) < 0.04);
});

test('it has as many seats as the real one, and not too many pieces', () => {
  assert.equal(new Set(seats.map((b) => b.item)).size, mark.seats[0] + mark.seats[1]);
  assert.ok(blocks.length > 5000 && blocks.length < 9000, `${blocks.length}`);
  assert.ok(blocks.every((b) => [...b.p, ...b.s, ...(b.q ?? [])].every(Number.isFinite) && Math.min(...b.s) > 0.01 && Math.max(...b.s) < 5.5));
  const tons = blocks.reduce((s, b) => s + weight(b), 0) / 1000;
  assert.ok(tons > 8000 && tons < 20000, `${tons} t`);
});

test('nothing of it sticks out of the picture, and nothing is in the ground', () => {
  for (const b of rest) {
    const [x, y, z] = b.p;
    assert.ok(within(r.poly, x, z), `${b.p}`);
    assert.ok(y + 0.4 * Math.min(...b.s) < over(mark.roof, x, z) - 0.2, `${b.p}: ${over(mark.roof, x, z)}`);
    assert.ok(y > 0.2, `${b.p}`);
  }
  const top = Math.max(...rest.filter((b) => Math.hypot(b.p[0], b.p[2]) < 4).map((b) => b.p[1]));
  assert.ok(Math.abs(top - over(mark.roof, 0, 0)) < 1.1, `${top}`);
});

test('everything in it hangs together, and it stands on its stem', () => {
  const bonds = glueUp(blocks, hold, blocks.links, true), root = blocks.map((_, i) => i), at = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  assert.ok(bonds.filter((g) => g.b < 0).length > 60, 'the stem holds on to the ground');
  for (const g of bonds) if (g.b >= 0) root[at(g.a)] = at(g.b);
  const main = at(bonds.find((g) => g.b < 0).a);
  assert.deepEqual(blocks.flatMap((b, i) => (!b.item && at(i) !== main ? [b.p] : [])), []);
  assert.ok(blocks.joints.every((j) => j.a !== j.b && j.hold > 0 && j.n.every(Number.isFinite)));
});

test('where a piece of the shell is gone, the picture opens to the side it looked to', () => {
  const o = openings(r, blocks);
  let shell = 0;
  blocks.forEach((b, i) => {
    assert.equal(o[7 * i + 6], b.face ? 1 : 0);
    if (!b.face) return;
    shell++;
    const [x, y, z] = [0, 1, 2].map((k) => o[7 * i + k] - b.p[k]);
    assert.ok(x * b.face[0] + y * b.face[1] + z * b.face[2] > 0.4, `${b.p}`);
    if (Math.hypot(b.p[0], b.p[2]) > 15 && b.p[1] < 25 && !b.slab) assert.ok(b.face[0] * b.p[0] / mark.half[0] ** 2 + b.face[2] * b.p[2] / mark.half[1] ** 2 > 0, 'outward');
  });
  assert.ok(shell > 1500, `${shell}`);
});

test('it follows the picture: where that has it, as large, and as high', async () => {
  const swell = (a) => mark.rim.reduce((s, v, k) => s + v * Math.cos(k * a), 1), [A, B] = mark.half.map((v) => v + 0.8), by = [2.6, -3.1], floor = -94.3;
  const high = (x, z) => { // trees around it, a tower next to it, and the street below the deck on one side
    const u = x - by[0], v = z - by[1], a = Math.atan2(v / B, u / A), e = Math.hypot(u / A, v / B) / swell(a);
    if (e < 1) return floor + over(mark.roof, u, v) + 5 * (1 - e * e) + 0.2 * Math.sin(3 * u) * Math.cos(2 * v);
    if (Math.hypot(x - 80, z - 20) < 30) return floor + 160;
    return v < -B * 0.9 ? floor - 14 : floor + (Math.hypot((x % 9) - 4, (z % 9) - 4) < 2 ? 7 : 0);
  };
  const l = await like(r, high);
  assert.ok(Math.hypot(l.by[0] - by[0], l.by[1] - by[1]) < 0.4, `${l.by}`);
  assert.ok(Math.abs(l.plan.own.half[0] - A) < 0.4 && Math.abs(l.plan.own.half[1] - B) < 0.4, `${l.plan.own.half}`);
  assert.equal(l.floor, floor);
  for (const [x, z] of [[0, 0], [20, 5], [-25, -8], [5, 20], [33, 0]]) assert.ok(Math.abs(over(l.plan.own.roof, x, z) - (high(x + by[0], z + by[1]) - floor)) < 0.9, `${x} ${z}: ${over(l.plan.own.roof, x, z)}`);
  assert.deepEqual(r.own, mark, 'the plan itself is only changed by who asked');
  const fitted = { ...r, ...l.plan }, again = raise(fitted);
  assert.ok(again.filter((b) => !b.item).every((b) => b.p[1] < over(fitted.own.roof, b.p[0], b.p[2]) - 0.2));
});

test('something else in its place, or nothing at all, leaves the plan as it is', async () => {
  assert.equal(await like(r, () => null), null);
  assert.equal(await like(r, () => 12), null);
  assert.equal(await like(r, (x) => (Math.abs(x) < 12 ? 40 : 0)), null, 'a slab');
  assert.equal(await like(r, (x, z) => 90 * Math.abs(Math.sin(12.9898 * x + 78.233 * z) * 43758.5453 % 1)), null, 'a wood of towers');
});
