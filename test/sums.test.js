import test from 'node:test';
import assert from 'node:assert/strict';
import { G } from '../src/newton.js';
import { HIGH, Numbers, WIDE, heavy, large, three } from '../src/numbers.js';
import { Needle, Sums, feels } from '../src/sums.js';

test('numbers as people write them', () => {
  assert.deepEqual([0.249, 5.832, 41.23, 1240.4, 0].map(three), ['0.249', '5.83', '41.2', '1,240', '0']);
  assert.deepEqual([412, 6290000, 3.1e9].map((x) => large(x, 'J')), ['412 J', '6.29 MJ', '3.10 GJ']);
  assert.deepEqual([0.249, 1.5, 10886.2].map((x) => heavy(x)), ['8.78 OZ', '3.31 LB', '12.0 TONS']);
  assert.deepEqual([0.249, 1.5, 10886.2].map((x) => heavy(x, true)), ['249 G', '1.50 KG', '10.9 T']);
});

test('a blow comes over the ground a moment later, rings out, and is felt', () => {
  const n = new Needle();
  n.write(0); n.blow(6.3e6, 66, 0.5);
  n.write(0.55); assert.equal(n.most, 0, 'nothing is that fast');
  n.write(1.4); assert.ok(n.most > 5 && n.most < 25, `${n.most}`);
  n.write(8); assert.ok(Math.abs(n.list[n.end]) < 0.01, 'it is quiet again');
  assert.deepEqual([0.05, 2, 21, 100, 1500].map((v) => feels(v).level), ['I', 'II', 'IV', 'VI', 'X']);
});

test('what a ball does to a wall', () => {
  const s = new Sums(), n = 6, base = new Float32Array(8 * n), look = new Float32Array(16 * n), mass = Float32Array.from([10, 10, 10, 2]);
  for (let i = 0; i < 4; i++) base.set([i, 1, 0], 8 * i);
  look[16 * 3 + 3] = 5; // the last one is glass
  const single = new Map([[7, 5]]);
  let was = base.slice(), now, x = -20, hits = 0;
  was.set([x, 1, 0], 40);
  s.start({ name: '2 TONS', kg: 1814, v: 30, id: 7 }, 0);
  const dt = 1 / 120;
  for (let i = 1; i < 240; i++) {
    now = was.slice();
    const t = i * dt, struck = x > -1;
    x += (struck ? 5 : 30) * dt;
    now[40] = x;
    if (struck) for (let k = 1; k < 4; k++) now[8 * k + 2] -= (k === 3 ? 20 : 4) * dt;
    const first = struck && !hits++;
    s.take({ t, dt, built: [{ first: 0, n: 4, mass, bonds: 12 }], now, was, base, look, single, hits: first ? [0, 1, 0, 8e3, 0, 30, 1] : [], broken: struck ? 9 : 0, home: [0, 0, 60] });
    was = now;
  }
  assert.ok(Math.abs(s.hit.v - 30) < 0.01 && s.hit.struck, `${s.hit.v}`);
  assert.ok(Math.abs(s.hit.g - 25 * 120 / G) < 6, `${s.hit.g} g`);
  assert.equal(s.broken, 9); assert.equal(s.bonds, 12);
  assert.ok(Math.abs(s.now.moving - (2 * 0.5 * 10 * 16 + 0.5 * 2 * 400)) < 2, `${s.now.moving} J`);
  assert.equal(s.now.pieces, 3); assert.equal(s.moved, 22);
  assert.equal(s.fastest.name, 'GLASS'); assert.ok(Math.abs(s.fastest.v - 20) < 0.1);
  assert.equal(s.farthest.name, 'GLASS'); assert.ok(s.farthest.far > 20);
  assert.ok(s.needle.most > 1.5 && s.needle.most < 4 && Math.abs(s.hit.far - 60) < 1, `${s.needle.most} ${s.hit.far}`);
  s.start({ name: '12 TONS', kg: 10886, v: 34, id: 8 }, 3);
  assert.deepEqual([s.broken, s.moved, s.peak, s.fastest], [0, 0, 0, null], 'what the last one broke does not count for this one');
  now = was.slice(); // it lies in the place of the one before, which was far away
  now.set([-100, 40, 0], 40);
  for (let i = 0; i < 5; i++) { s.take({ t: 3 + i * dt, dt, built: [], now, was, base, look, single: new Map([[8, 5]]), hits: [], broken: 9, home: [0, 0, 60] }); was = now; now = now.slice(); now[40] += 34 * dt; }
  assert.ok(!s.hit.struck && s.hit.g === 0 && s.hit.v === 34, `${s.hit.v} ${s.hit.g}`);
  s.clear();
  assert.equal(s.hit, null); assert.equal(s.now.pieces, 0);
});

test('both pages can be drawn, and stay inside of their frame', () => {
  const said = [], c = new Proxy({ measureText: (t) => ({ width: t.length * 6 }), fillText: (t, x, y) => { said.push([t, x, y]); } }, { get: (o, k) => o[k] ?? (() => {}), set: (o, k, v) => { o[k] = v; return true; } });
  const s = new Sums(), look = { field: '#000', text: '#fff', dim: '#aaa', name: '#ffe', bad: '#f00', ok: '#0f0', near: '#fa0', line: '#234' };
  const units = () => ({ speed: [2.23694, 'MPH'], height: [3.28084, 'FT'] }), zero = [0, 0, 0];
  const f = { body: { kg: 0.249, prop: 6, area: 0.011 }, kind: { id: 'mini', modes: { S: { h: 16 } } }, yaw: 0, pitch: 0, roll: 0, power: 1, landed: false, report: null, push: [0, 2.44, 0], drag: zero, weight: 2.44, ratio: 1, g: 1, fast: 3, mach: 0.01, tail: 0, turn: 0, radius: null, air: { rho: 1.2, sound: 340, thin: 300 }, rotors: { power: 12, rpm: 5800, fastest: 46, load: 33, down: 3.7, ring: true }, fall: { t: 5, v: 11, energy: 15 } };
  const page = new Numbers({ look: () => look, flight: () => f, sums: () => s, units, smashing: () => true });
  assert.equal(page.showing, 'flight');
  page.draw(c, WIDE, 0);
  assert.ok(said.some(([t]) => t.startsWith('VORTEX')) && said.some(([t]) => t === '5,800 RPM'));
  s.start({ name: 'METEOR', kg: 260000, v: 155, id: 1 }, 0);
  assert.equal(page.showing, 'hit');
  page.draw(c, WIDE, 1);
  assert.ok(said.some(([t]) => t === '3.12 GJ'));
  s.start({ name: 'EARTHQUAKE', quake: { hard: 16, long: 8 } }, 0);
  assert.equal(s.size, 6.7);
  page.draw(c, WIDE, 2);
  assert.ok(said.some(([t]) => t === '708 TJ') && said.some(([t]) => t === '187,000 TONS'), said.filter(([t]) => /J$|TONS$/.test(t)).map(([t]) => t).join());
  for (const [t, x, y] of said) assert.ok(x >= 0 && x <= WIDE && y > 0 && y < HIGH - 4, `${t} at ${x}, ${y}`);
});
