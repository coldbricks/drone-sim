// Made-up planes: do they fly like planes?
import test from 'node:test';
import assert from 'node:assert/strict';
import { FT, GLIDE, KNOWN, KT, Line, NM, Wing, aloft, behind, crab, round, thin, trail, turn, type } from '../src/wings.js';

const near = (a, b, e, what = '') => assert.ok(Math.abs(a - b) <= e, `${what} ${a} is not about ${b}`), calm = () => [0, 0];
const plane = (t, o) => new Wing({ type: t, e: 0, n: 0, h: 1500, ias: 210 * KT, heading: 0, ...o });
const fly = (p, sec, wind = calm, each = null) => { for (let i = 0; i < sec * 2 && each?.(p, i / 2) !== false; i++) p.step(0.5, wind); return p; };

test('it turns the way it is told, with no more than 25 degrees of bank, and climbs and slows down like its type', () => {
  let most = 0;
  const p = plane('B738');
  p.vector(270, 'R'); // the long way around, because somebody said so
  fly(p, 60, calm, (q) => { most = Math.max(most, Math.abs(q.bank)); assert.ok(q.bank > -1, 'to the right'); });
  assert.ok(p.heading > 90 && p.heading < 200, `a minute later: ${p.heading}`);
  fly(p, 80);
  near(turn(p.heading, 270), 0, 1.5);
  assert.ok(most > 20 && most <= 25.01, `${most}`);
  Object.assign(p, { high: 3000, fast: 250 * KT });
  fly(p, 240);
  near(p.h, 3000, 5); near(p.ias / KT, 250, 1); near(p.gs, 250 * KT * thin(3000), 1, 'faster over the ground than on the needle');
  assert.ok(type('C172').climb < type('B738').climb / 3 && KNOWN.length > 25);
});

test('the wind is stronger up there, and a heading makes up for it', () => {
  const wind = { from: 270, speed: 10 }, [e, n] = aloft(wind, 0), [e2] = aloft(wind, 1500);
  near(e, 10, 0.01); near(n, 0, 0.01);
  assert.ok(e2 > 15);
  const h = crab(360, 70, [10, 0]), a = h * Math.PI / 180;
  assert.ok(h > 345 && h < 356);
  near(70 * Math.sin(a) + 10, 0, 0.01, 'it goes straight north');
  assert.deepEqual(aloft(null, 500), [0, 0]);
});

test('every type finds the final, comes down on the path and touches down on the runway, with wind from any side', () => {
  for (const t of ['B738', 'A321', 'E145', 'B772', 'B350', 'C172', 'SR22']) for (const from of [10, 100, 190, 280]) for (const side of [-1, 1]) {
    const small = type(t).small, final = Object.assign(new Line(0, 0, 10), { ground: 90 }), [e, n] = final.spot((small ? 2.2 : 11) * NM, side * (small ? 0.7 : 2.6) * NM), wind = (h) => aloft({ from, speed: small ? 5 : 8 }, h, 90);
    const p = plane(t, { e, n, h: small ? 320 : 850, ias: (small ? 80 : 180) * KT, heading: round(10 - 30 * side), join: final, glide: final });
    p.to = p.heading;
    let last = 0;
    fly(p, 900, wind, (q) => { const o = final.at(q.e, q.n).out; if (o < 4 * NM) q.fast = q.can.ref + 4 * KT; if (!q.down) last = q.up; return !q.down; });
    const s = final.at(p.e, p.n), what = `${t}, wind from ${from}, side ${side}:`;
    assert.ok(p.down, `${what} it never lands`);
    assert.ok(Math.abs(s.side) < 9 && s.out < -120 && s.out > -1000, `${what} ${s.side.toFixed(1)} m beside, ${-s.out.toFixed(0)} m past the threshold`);
    assert.ok(last < 0 && last > -1.6, `${what} it hits the ground with ${last.toFixed(2)} m/s`);
  }
});

test('a thought about it does not move it', () => {
  const p = plane('E75L', { to: 90 }), g = p.ghost();
  fly(g, 30);
  assert.ok(p.e === 0 && p.n === 0 && p.heading === 0 && g.n > 1500);
});

test('it rolls to the runway around round corners, takes off along the middle, and flies when it is fast enough', () => {
  const run = Object.assign(new Line(0, 0, 90), { ground: 20 }), p = plane('B738', { e: 0, n: 90, h: 20, ias: 0, heading: 180, down: true });
  p.follow([[0, 0], [60, 0]], 8);
  let quick = 0;
  fly(p, 60, calm, (q) => { quick = Math.max(quick, q.ias); });
  near(p.e, 60, 0.5); near(p.n, 0, 0.5); near(p.ias, 0, 0.01);
  assert.ok(quick <= 8.01 && quick > 5);
  p.heading = 90; p.takeoff = run; p.hurry = 200;
  fly(p, 80, calm, (q) => q.down);
  assert.ok(!p.down && Math.abs(run.at(p.e, p.n).side) < 1 && p.e > 1300 && p.e < 2300, `after ${p.e.toFixed(0)} m`);
  near(p.ias, 1.06 * p.can.ref, 1);
  const way = trail([[0, 0], [100, 0], [100, 100]]);
  assert.ok(way.length > 6 && way.at(-1)[3] === 0 && way.every(([e, n], i) => !i || Math.hypot(e - way[i - 1][0], n - way[i - 1][1]) < 80));
});

test('behind a heavy one there is more room: TBL 5-5-2', () => {
  assert.deepEqual([behind('B738', 'B738'), behind('B772', 'B738'), behind('B772', 'B772'), behind('B752', 'C172'), behind('C172', 'B738')], [3, 5, 3, 4, 3]);
  near(GLIDE * NM / FT, 318, 1, 'feet a mile');
});
