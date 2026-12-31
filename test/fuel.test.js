// The roof over the pumps: it fits together, it has its feet on the ground, and nothing of it is in anything else.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { looks } from '../src/facade.js';
import { BANDS, bandOf, boxes, CEILING, layout } from '../src/fuel.js';
import { MADE } from '../src/kit.js';
import { measured, raise, survey } from '../src/real.js';
import { Sheet, shell } from '../src/shells.js';
import { Town } from '../src/town.js';

const SIZES = [[34, 9], [27, 4.1], [41, 12], [7, 6], [14, 9], [26, 12], [22, 16], [9, 34]];
const ring = (w, d, a = 0, x = 3, z = -5) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([u, v]) => [u * Math.cos(a) - v * Math.sin(a) + x, u * Math.sin(a) + v * Math.cos(a) + z]);
const plan = (w, d, a, more = {}) => measured(survey({ id: `x${w}`, kind: 'canopy', fuel: 'AIRPORT MOBIL', h: 5.1, ...more }, ring(w, d, a)));
const deep = (p, q) => Math.min(...[0, 1, 2].map((k) => (p.s[k] + q.s[k]) / 2 - Math.abs(p.p[k] - q.p[k])));

test('it stands where the list has it, however it is turned', () => {
  for (const [w, d] of SIZES) for (const a of [0, 0.4, 1.3, 2.9]) {
    const r = plan(w, d, a), [X, Z] = r.half, c = Math.cos(r.turn), s = Math.sin(r.turn), out = r.poly.map(([u, v]) => [r.at[0] + u * c + v * s, r.at[1] + v * c - u * s]);
    assert.equal(r.kind, 'canopy');
    assert.ok(Math.abs(4 * X * Z - w * d) < 0.15 * w * d, `${w}x${d}: ${4 * X * Z}`);
    for (const p of ring(w, d, a)) assert.ok(Math.min(...out.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1]))) < 0.4, `${w}x${d} turned by ${a}`);
    const area = r.poly.reduce((t, p, i) => { const q = r.poly[(i + 1) % 4]; return t + p[0] * q[1] - q[0] * p[1]; }, 0);
    assert.ok(area < 0, 'its inside is to the right of the way, like everywhere else: or the ground would be looked for on its roof');
  }
});

test('no piece is in another one, none is too long, and all of it is under the roof', () => {
  for (const [w, d] of SIZES) {
    const r = plan(w, d, 0), all = raise(r), own = all.filter((b) => !b.ride && !b.q);
    assert.ok(all.length > 60 && all.length < 900, `${w}x${d}: ${all.length} pieces`);
    for (const b of all) assert.ok(Math.max(...b.s) < 5.4 && Math.min(...b.s) > 0.015, `${w}x${d}: ${b.s}`);
    for (let i = 0; i < own.length; i++) for (let k = i + 1; k < own.length; k++) assert.ok(deep(own[i], own[k]) < 0.012, `${w}x${d}: ${own[i].p} ${own[i].s} in ${own[k].p} ${own[k].s}`);
    assert.ok(Math.max(...own.map((b) => b.p[1] + b.s[1] / 2)) < r.H + 0.01);
    assert.ok(all.filter((b) => b.boom).length === layout(r).pumps.length, 'every pump goes boom, and nothing else');
    assert.ok(all.some((b) => b.m === MADE.glass && b.innerTint === 0xffffff), 'and there is light');
  }
});

test('every column stands on the ground and carries the ceiling', () => {
  for (const [w, d] of SIZES) {
    const r = plan(w, d, 0), all = raise(r).filter((b) => !b.ride), { low, columns } = layout(r), poles = all.filter((b) => Math.abs(b.s[0] - 0.32) < 0.01 && Math.abs(b.s[2] - 0.32) < 0.01);
    const feet = new Map(); for (const b of poles) { const k = `${b.p[0].toFixed(2)},${b.p[2].toFixed(2)}`; feet.set(k, [Math.min(feet.get(k)?.[0] ?? 9, b.p[1] - b.s[1] / 2), Math.max(feet.get(k)?.[1] ?? 0, b.p[1] + b.s[1] / 2)]); }
    assert.equal(feet.size, columns.length);
    for (const [a, b] of feet.values()) { assert.ok(a < 0.2 && Math.abs(b - low) < 0.01); }
  }
});

test('the colors go by the name, and who is unknown always gets the same ones', () => {
  assert.deepEqual(BANDS[bandOf('NEW SCOTLAND SUNOCO', 1)][1][0], 0x0f3f82);
  assert.equal(bandOf("STEWARTS SHOP #234", 5), bandOf("STEWART'S SHOP #414", 99));
  assert.equal(bandOf('PLAZA 23', 640), bandOf('PLAZA 23', 640));
  assert.equal(BANDS[bandOf('PLAZA 23', 640)][0], null);
});

test('from the air one sees through under it, and its ceiling shines', () => {
  const r = plan(34, 9, 0), walls = new Sheet(), roofs = new Sheet(), style = { long: 24, gap: 12, at: (row, m, v) => [0.5, v] };
  shell({ walls, roofs }, r, { put: (u, v) => [u, v], y: 100, style, roof: () => [0, 0], plain: [0.1, 0.1] });
  const y = walls.p.filter((_, i) => i % 3 === 1), low = 100 + r.H - 0.95 - 0.06;
  assert.ok(Math.max(...y) <= 100 + r.H + 0.01);
  const ceiling = Array.from({ length: walls.p.length / 3 }, (_, i) => i).filter((i) => walls.n[4 * i + 1] < -100 && Math.abs(walls.t[2 * i + 1] - (CEILING + 0.45) / (CEILING + 1)) < 0.01);
  assert.equal(ceiling.length, 4);
  for (const i of ceiling) { assert.ok(Math.abs(walls.p[3 * i + 1] - low) < 0.01); assert.equal(walls.n[4 * i + 3], 5, 'the shader has to know that it can shine'); }
  assert.ok(boxes(r).length > 20);
  assert.deepEqual(looks(r), { kind: 'canopy', color: r.band, gap: 12 });
});

test('a building that turns out to be a gas station later is made anew, once', async () => {
  const ring = [[0, 0], [0.0003, 0], [0.0003, 0.0001], [0, 0.0001], [0, 0]], said = [], house = { id: 'f1', ring, h: 5, kind: 'shop' }, roof = { ...house, kind: 'canopy', fuel: 'PLAZA 23' }, town = new Town(async () => ({ buildings: [list] }), { read: async () => true, changed: (ids) => said.push(...ids), over: async () => [] });
  let list = house;
  const look = async () => { town.rest(); await town.look({ lat: 0, lon: 0 }); };
  await look();
  assert.deepEqual(said, []);
  list = roof;
  await look(); await look();
  assert.deepEqual(said, ['f1']);
  assert.equal(town.homes.get('f1').b.kind, 'canopy');
});
