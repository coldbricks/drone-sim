import test from 'node:test';
import assert from 'node:assert/strict';
import { joined, tiers } from '../src/tiers.js';
import { areaOf, raise, survey, within } from '../src/real.js';

const box = (a, b, c, d) => [[a, b], [a, d], [c, d], [c, b]], dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
/** What a laser sees of it: a spot every 0.8 m, a little off each. high(x, z): how high the roof is there, or null. */
const scan = ([x0, z0, x1, z1], high, roll = dice(7)) => { const out = []; for (let x = x0 - 1.6; x < x1 + 1.6; x += 0.8) for (let z = z0 - 1.6; z < z1 + 1.6; z += 0.8) { const h = high(x, z); if (h !== null && roll() < 0.93) out.push([x, z, h + 0.25 * (roll() - 0.5)]); } return out; };
const look = (p, seen, more = {}) => tiers(p, seen, { step: 0.8, inside: (x, z) => within(p, x, z), high: 3.9, ...more });
const at = (t, x, z) => Math.max(0, ...t.layers.filter((q) => within(q.poly, x, z)).map((q) => q.y1)) + 0.6;
const off = (t, p, seen) => { const l = seen.filter(([x, z]) => within(p, x, z)).map(([x, z, h]) => Math.abs(at(t, x, z) - h)).sort((a, b) => a - b); return [0.5, 0.9].map((k) => l[Math.floor(k * l.length)]); };

test('a hospital gets its tower and its low wing', () => {
  const p = box(0, 0, 70, 32), high = (x, z) => (x < 0 || z < 0 || x > 70 || z > 32 ? 0.2 : x > 44 && z > 6 ? 24 : 8.4), seen = scan([0, 0, 70, 32], high), t = look(p, seen), [half, most] = off(t, p, seen);
  assert.equal(t.layers.length, 2);
  assert.ok(half < 0.8 && most < 1.2, `${half.toFixed(2)} ${most.toFixed(2)}`);
  const [low, tower] = t.layers, xs = tower.poly.map((q) => q[0]), zs = tower.poly.map((q) => q[1]);
  assert.ok(Math.abs(tower.y0 - low.y1) < 1e-9 && low.y0 === 0, 'it stands on the low one');
  assert.ok(Math.abs(Math.max(...xs) - 70) < 1e-6 && Math.abs(Math.max(...zs) - 32) < 1e-6, 'and its outer walls are the walls of the house');
  assert.ok(Math.abs(Math.min(...xs) - 44) < 1.6 && Math.abs(Math.min(...zs) - 6) < 1.6, `${Math.min(...xs)} ${Math.min(...zs)}`);
  assert.ok(Math.sign(areaOf(tower.poly)) === Math.sign(areaOf(p)), 'and go around the same way');
});

test('what is as high all over has no parts, and neither has a pitched roof, one under trees or one nobody saw', () => {
  const p = box(0, 0, 50, 30), out = (x, z) => x < 0 || z < 0 || x > 50 || z > 30, roll = dice(3);
  assert.equal(look(p, scan([0, 0, 50, 30], (x, z) => (out(x, z) ? 0.1 : 12))), null);
  assert.equal(look(p, scan([0, 0, 50, 30], (x, z) => (out(x, z) ? 0.1 : x > 20 && x < 25 && z > 10 && z < 15 ? 15.5 : 12))), null, 'a box on the roof is no part of the house');
  assert.equal(look(p, scan([0, 0, 50, 30], (x, z) => (out(x, z) ? 0.1 : 8 + 0.45 * Math.min(z, 30 - z)))), null, 'a gable');
  assert.equal(look(p, scan([0, 0, 50, 30], (x, z) => (out(x, z) ? 0.1 : x < 9 ? 6 + 11 * roll() : 7))), null, 'leaves');
  assert.equal(look(p, []), null);
  assert.equal(look(p, scan([0, 0, 50, 30], (x, z) => (x < 15 && !out(x, z) ? 12 : null))), null, 'most of it is missing');
});

test('a wing at an angle gets straight walls, and a high ring around a low hall no hole', () => {
  const a = 0.6, c = Math.cos(a), s = Math.sin(a), turn = ([u, v]) => [u * c - v * s, u * s + v * c], back = (x, z) => [x * c + z * s, z * c - x * s], p = [[0, 0], [0, 16], [30, 16], ...[[36, 12], [70, 12], [70, -6], [36, -6]].map(turn), [30, 0]];
  const wing = (x, z) => { const [u, v] = back(x, z); return u > 38 && u < 70 && v > -6 && v < 12; }, seen = scan([0, -5, 75, 60], (x, z) => (within(p, x, z) ? (wing(x, z) ? 20 : 8) : 0.1)), t = look(p, seen);
  assert.equal(t.layers.length, 2);
  assert.ok(t.layers[1].poly.length < 9, `${t.layers[1].poly.length} corners`);
  const q = box(0, 0, 60, 60), ring = look(q, scan([0, 0, 60, 60], (x, z) => (x < 0 || z < 0 || x > 60 || z > 60 ? 0.1 : x > 18 && x < 42 && z > 18 && z < 42 ? 6 : 16)));
  assert.ok(ring.layers.length === 3 && at(ring, 30, 30) < 8 && at(ring, 30, 5) > 14 && at(ring, 5, 30) > 14 && at(ring, 55, 55) > 14, JSON.stringify(ring.layers.map((l) => l.poly.length)));
});

test('pieces side by side become one outline, and what is in the middle of a ring of them a hole', () => {
  const two = joined([box(0, 0, 4, 4), box(4, 1, 8, 3)]);
  assert.equal(two.length, 1);
  assert.equal(two[0].length, 8);
  assert.ok(Math.abs(Math.abs(areaOf(two[0])) - 24) < 1e-6);
  const ring = joined([box(0, 0, 9, 3), box(0, 6, 9, 9), box(0, 3, 3, 6), box(6, 3, 9, 6)]).map(areaOf);
  assert.deepEqual(ring.map((v) => Math.round(Math.abs(v))).sort((x, y) => x - y), [9, 81]);
  assert.ok(ring[0] * ring[1] < 0, 'the hole goes around the other way');
});

test('the builder puts them on top of each other, with or without a courtyard, and every floor is there once', () => {
  const ring = box(0, 0, 60, 48), grid = (high) => { const s = 0.8, nx = 79, nz = 64, h = new Uint8Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = Math.round(high(-1.6 + (i + 0.5) * s, -1.6 + (j + 0.5) * s) / 0.2); return { x: -1.6, z: -1.6, s, nx, nz, u: 0.2, h: btoa(String.fromCharCode(...h)) }; };
  const out = (x, z) => x < 0 || z < 0 || x > 60 || z > 48, yard = (x, z) => x > 22 && x < 38 && z > 16 && z < 32, wings = [box(0, 0, 60, 16), box(0, 32, 60, 48), box(0, 16, 22, 32), box(38, 16, 60, 32)].map((r) => ({ ring: r, from: 0, to: null }));
  for (const open of [false, true]) {
    const r = survey({ id: 'w1', kind: 'school', scan: grid((x, z) => (out(x, z) || (open && yard(x, z)) ? 0.2 : x > 40 && z < 15 ? 13 : 4.8)) }, ring, open ? wings : []), high = Math.max(...r.layers.map((q) => q.to)), blocks = r.parts.flatMap((_, k) => raise(r, k));
    assert.ok(r.layers.length === (open ? 5 : 2) && r.floors === high && high >= 3, JSON.stringify(r.layers.map((q) => [q.from, q.to])));
    assert.equal(Math.min(...r.layers.filter((q) => q.to === high).map((q) => q.from)), Math.max(...r.layers.filter((q) => q.to < high).map((q) => q.to)), 'the gym stands on what is under it');
    assert.ok(blocks.length > 300 * r.parts.length && blocks.length < 9100 * r.parts.length);
    const c = Math.cos(-r.turn), s = Math.sin(-r.turn), own = (x, z) => { const u = x - r.at[0], v = z - r.at[1]; return [u * c + v * s, v * c - u * s]; }, top = (x, z) => { const [u, v] = own(x, z); return Math.max(0, ...blocks.filter((b) => Math.abs(b.p[0] - u) < b.s[0] / 2 && Math.abs(b.p[2] - v) < b.s[2] / 2 && !b.q).map((b) => b.p[1] + b.s[1] / 2)); };
    assert.ok(Math.abs(top(50, 7) - 13) < 1.5 && Math.abs(top(10, 40) - 4.8) < 1.2, `${top(50, 7)} ${top(10, 40)}`);
    assert.ok(open ? top(27.3, 20.7) < 0.5 : Math.abs(top(27.3, 20.7) - 4.8) < 1.2, `${open}: ${top(27.3, 20.7)}`);
  }
});

test('with too many steps the ones that matter least go, not the narrow tower', () => {
  const p = box(0, 0, 60, 40), high = (x, z) => (x < 0 || z < 0 || x > 60 || z > 40 ? 0.2 : x < 13 && z < 13 ? 45 : 4.5 + 3.9 * Math.floor(x / 12)), t = look(p, scan([0, 0, 60, 40], high)), top = t.layers.filter((q) => q.y1 > 40);
  assert.equal(top.length, 1);
  assert.ok(Math.abs(Math.abs(areaOf(top[0].poly)) - 169) < 40, `${areaOf(top[0].poly)}`);
  assert.ok(new Set(t.layers.map((q) => q.y1)).size <= 5);
});
