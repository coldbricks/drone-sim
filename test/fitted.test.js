import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitted, laser, nudged } from '../src/fitted.js';
import { areaOf, hanging, narrowing, survey, within } from '../src/real.js';

const size = (p) => Math.abs(areaOf(p)), box = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], on = ([x0, z0, x1, z1], x, z) => x > x0 && x < x1 && z > z0 && z < z1;
/** A scan as the server sends it: cells of 1.5 meters, high(x, z) in meters, or null where the laser saw nothing. */
function scanned([x0, z0, x1, z1], high, s = 1.5, u = 1) {
  const nx = Math.ceil((x1 - x0) / s), nz = Math.ceil((z1 - z0) / s);
  let h = '';
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const v = high(x0 + (i + 0.5) * s, z0 + (j + 0.5) * s); h += String.fromCharCode(v === null ? 255 : Math.round(v / u)); }
  return { x: x0, z: z0, s, nx, nz, u, h: btoa(h) };
}

test('the terrace somebody drew around a tower is no part of it', () => {
  const drawn = box(0, 0, 40, 30), tower = [0, 8, 32, 30], eye = laser(scanned([0, 0, 40, 30], (x, z) => (on(tower, x, z) ? 60 : 0))), p = fitted(drawn, eye.at, eye.floor, eye);
  assert.ok(size(p) < 1.12 * 32 * 22 && size(p) > 0.97 * 32 * 22, `${size(p)}`);
  assert.ok(within(p, 30.5, 9.5) && !within(p, 36, 15) && !within(p, 15, 4));
});

test('an outline that fits stays the one it was', () => {
  const drawn = box(0, 0, 40, 30), eye = laser(scanned([-3, -3, 43, 33], (x, z) => (on([0, 0, 40, 30], x, z) ? 20 : 0)));
  assert.equal(fitted(drawn, eye.at, eye.floor, eye), drawn);
  const wing = laser(scanned([0, 0, 40, 30], (x, z) => (x < 16 ? 6 : 25))); // a low wing is a part of the house
  assert.equal(fitted(drawn, wing.at, wing.floor, wing), drawn);
});

test('a deck under a tower is no part of it, and neither is the shadow of its roof', () => {
  const at = (x, z) => (on([0, 8, 32, 30], x, z) ? 100 : z < 4 ? 16 : z < 8 ? null : 16), eye = laser(scanned([0, 0, 40, 30], at), 16), p = fitted(box(0, 0, 40, 30), eye.at, eye.floor, eye);
  assert.ok(size(p) < 1.12 * 32 * 22, `${size(p)}`);
  const rough = laser(scanned([0, 0, 40, 30], (x, z) => (Math.floor(x / 1.5) % 4 === 1 && Math.floor(z / 1.5) % 3 === 1 ? null : 100))); // a roof with holes: here it only looked too seldom, and that says nothing
  assert.ok(Number.isNaN(rough.at(2, 2)) && rough.at(4, 4) === 100 && eye.at(10, 6) === 0);
});

test('of two descriptions of a building the one counts that is closer to what the laser saw', () => {
  const ring = box(0, 0, 60, 30), tall = [0, 0, 24, 30], b = { id: 'w1', ring: [], kind: 'office', h: 62, floors: 15, scan: scanned([-3, -3, 63, 33], (x, z) => (on(tall, x, z) ? 60 : on([0, 0, 60, 30], x, z) ? 12 : 0)) };
  const plan = survey(b, ring, [{ ring: box(0, 0, 60, 30), from: 0, to: 20 }, { ring: box(36, 0, 60, 30), from: 0, to: 62 }]), top = plan.layers.find((q) => q.to === plan.floors); // whoever drew the tower had it on the wrong end
  assert.ok(Math.abs(plan.floors * plan.H - 60) < 3, `${plan.floors} x ${plan.H}`);
  const X = top.poly.map((q) => plan.at[0] + q[0] * Math.cos(plan.turn) + q[1] * Math.sin(plan.turn));
  assert.ok(Math.max(...X) < 28, `${X}`);
  const right = survey(b, ring, [{ ring: box(0, 0, 60, 30), from: 0, to: 12 }, { ring: box(0, 0, 24, 30), from: 0, to: 60 }]);
  assert.ok(right.layers.some((q) => q.to === right.floors && Math.abs(size(q.poly) - 24 * 30) < 60));
});

/** Looks at boxes as a picture would show them: { box, y0, y1 }. */
const picture = (boxes) => (u, v, du, dv, y) => { let best = null; for (const { box: q, y0, y1 } of boxes) if (y > y0 && y < y1) for (let t = 0; t < 14; t += 0.02) if (on(q, u + du * t, v + dv * t)) { if (best === null || t < best) best = t; break; } return best; };

test('the walls of a large building go to where the picture has them', async () => {
  const poly = box(-20, -10, 20, 10).reverse(), plan = { poly, layers: null, floors: 10, H: 4, parts: [[-20, -10, 0, 10], [0, -10, 20, 10]] }, real = [-18.5, -10.6, 20, 11.2], got = await nudged(plan, picture([{ box: real, y0: 0, y1: 41 }]));
  for (const [k, at] of real.entries()) assert.ok(Math.abs((k < 2 ? Math.min : Math.max)(...got.poly.map((q) => q[k % 2])) - at) < 0.1, `${k}: ${JSON.stringify(got.poly)}`);
  assert.ok(Math.abs(got.parts[0][0] + 18.5) < 0.1 && got.parts[0][2] === 0 && Math.abs(got.parts[1][3] - 11.2) < 0.1, JSON.stringify(got.parts));
  assert.equal(await nudged(plan, picture([{ box: [-20, -10, 20, 10], y0: 0, y1: 41 }])), null); // it fits already
});

test('what two parts of a building have in common moves as one', async () => {
  const poly = box(-20, -10, 20, 10).reverse(), layers = [{ poly, from: 0, to: 4, y0: 0, y1: 16 }, { poly: box(-20, -10, 0, 10).reverse(), from: 4, to: 12, y0: 16, y1: 48 }];
  const got = await nudged({ poly, layers, floors: 12, H: 4, parts: [null] }, picture([{ box: [-19, -10, 20, 10], y0: 0, y1: 16 }, { box: [-19.1, -10, 1.2, 10], y0: 16, y1: 48 }]));
  const low = (p) => Math.min(...p.map((q) => q[0])), high = (p) => Math.max(...p.map((q) => q[0]));
  assert.equal(low(got.layers[0].poly), low(got.layers[1].poly));
  assert.ok(Math.abs(low(got.poly) + 19.05) < 0.12 && Math.abs(high(got.layers[1].poly) - 1.2) < 0.1 && Math.abs(high(got.layers[0].poly) - 20) < 1e-9, JSON.stringify(got.layers));
});

test('trees in front of a wall do not move it, and nobody waits for a picture that is not there', async () => {
  const poly = box(-20, -10, 20, 10).reverse(), plan = { poly, layers: null, floors: 3, H: 4, parts: [null] }, house = picture([{ box: [-20, -10, 20, 10], y0: 0, y1: 13 }]);
  let n = 0;
  assert.equal(await nudged(plan, (...a) => { const d = house(...a); return a[3] > 0.5 && d !== null ? d - [0.3, 2.4, 1.2, 0, 3, 1.9, 0.6, 2.8][n++ % 8] : d; }), null);
  assert.equal(await nudged(plan, () => undefined), undefined);
  assert.equal(await nudged(plan, () => null), null);
});

test('a bell tower stays when the laser saw something that high there, and only then', () => {
  const ring = box(0, 0, 60, 40), bell = [4, 4, 13, 13], at = (tower) => (x, z) => (on(bell, x, z) && tower ? 58 - 2.2 * Math.hypot(x - 8.5, z - 8.5) : on([30, 0, 60, 40], x, z) ? 12 : on([0, 0, 60, 40], x, z) ? 24 : 0);
  const made = (tower) => survey({ id: 'w3', ring: [], kind: 'office', h: 60, floors: 15, scan: scanned([-3, -3, 63, 43], at(tower)) }, ring, [{ ring, from: 0, to: 50 }, { ring: box(...bell), from: 0, to: 60 }]), top = (p) => Math.max(...p.layers.map((q) => q.to)) * p.H;
  const with1 = made(true), high = with1.layers.find((q) => q.to === with1.floors);
  assert.ok(top(with1) > 52 && top(with1) < 64 && size(high.poly) < 100 && with1.tall > 52, `${top(with1)} ${size(high.poly)}`);
  assert.ok(high.from * with1.H > 15, 'it begins on the roof');
  assert.ok(top(made(false)) < 30, 'nobody saw one');
});

test('it gets narrower where the laser saw that, each step inside the one below, and a straight one stays straight', () => {
  const foot = box(0, 0, 9, 9).reverse(), seen = (high) => { const all = []; for (let x = 0.5; x < 9; x++) for (let z = 0.5; z < 9; z++) all.push([x, z, high(x, z)]); return all; };
  const steps = narrowing(foot, seen((x, z) => { const r = Math.max(Math.abs(x - 4.5), Math.abs(z - 4.5)); return r < 1.6 ? 68 : r < 2.6 ? 61 : 54; }), 81, 41);
  assert.deepEqual(steps.map((q) => Math.round(q.y1)), [54, 61, 69]);
  steps.forEach((q, i) => { if (i) assert.ok(areaOf(q.poly) < 0 && size(q.poly) < 0.6 * size(steps[i - 1].poly) && q.poly.every((e) => within(steps[i - 1].poly, ...e)) && q.y0 === steps[i - 1].y1 && q.spire, `step ${i}`); });
  assert.equal(narrowing(foot, seen((x, z) => 60 + (x + z > 17 ? 1.5 : 0)), 64, 41).length, 1);
  assert.equal(narrowing(foot, seen((x, z) => (Math.hypot(x - 4.5, z - 4.5) < 0.9 ? 75 : 60)), 80, 41).length, 1, 'a flagpole is no step');
});

test('the walls of an upper step stand on something, or it is counted', () => {
  const box = (x0, z0, x1, z1) => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], low = { poly: box(0, 0, 40, 30), from: 0, to: 4 };
  assert.equal(hanging([low, { poly: box(0, 0, 20, 30), from: 4, to: 9 }]), 0);
  assert.equal(hanging([{ ...low, to: 9 }]), 0);
  const over = hanging([low, { poly: box(30, 0, 50, 30), from: 4, to: 6 }]); // ten meters of it over the yard: two walls of ten, and the one at the end
  assert.ok(over > 90 && over < 110, `${over}`);
});
