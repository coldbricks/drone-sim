import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COUNT, EACH, END, KINDS, comet, lifts, newYear, out, pairs, programme, reach, season, shell, spread, sunk } from '../src/fireworks.js';

const dice = (seed = 7) => { let s = seed; return () => { s = s * 16807 % 2147483647; return s / 2147483647; }; };
const stars = (list) => Array.from({ length: list.length / EACH }, (_, i) => list.slice(EACH * i, EACH * (i + 1)));

test('a star flies as the air lets it: the short formula and the long way there agree', () => {
  let v = 105, x = 0, w = 0, y = 0;
  const c = 0.03, still = 13, dt = 1e-4;
  for (let t = 0; t < 2 - 1e-9; t += dt) { const a = -c * v * v; x += (v + 0.5 * a * dt) * dt; v += a * dt; const b = 9.81 * (1 - (w / still) ** 2); y += (w + 0.5 * b * dt) * dt; w += b * dt; }
  assert.ok(Math.abs(out(105, c, 2) - x) < 0.05, `${out(105, c, 2)} ${x}`);
  assert.ok(Math.abs(sunk(still, 2) - y) < 0.02, `${sunk(still, 2)} ${y}`);
  assert.ok(Number.isFinite(sunk(8, 500)));
});

test('shells are as large as real ones: about 45 feet across for every inch, a bit less for the big ones', () => {
  const across = (inch) => 2 * reach('peony', inch) / 0.3048;
  assert.ok(across(6) > 380 && across(6) < 480, `${across(6)}`);
  assert.ok(across(12) > 650 && across(12) < 1000, `${across(12)}`);
  assert.ok(across(3) > 180 && across(3) < 300, `${across(3)}`);
  assert.ok(lifts(180) > 3.5 && lifts(180) < 5.5); // six hundred feet up
});

test('every kind gives stars that can be drawn', () => {
  for (const kind of Object.keys(KINDS)) for (const inch of [4, 6, 12]) {
    const list = shell({ kind, inch, at: [10, 200, -300], when: 3, hues: ['red', 'white'], luck: dice() });
    assert.equal(list.length % EACH, 0, kind);
    assert.ok(list.every(Number.isFinite), kind);
    for (const s of stars(list)) { assert.ok(s[3] >= 3 && s[11] > 0.2 && s[7] > 0 && s[19] > 0, `${kind} ${s}`); assert.ok(Math.hypot(s[4], s[5], s[6]) < 220, kind); }
  }
  const heart = stars(shell({ kind: 'heart', inch: 6, at: [0, 0, 0], when: 0, hues: ['pink'], luck: dice() }));
  assert.ok(heart.every((s) => s[6] === 0)); // flat, or nobody would know what it is
  assert.ok(stars(shell({ kind: 'mine', inch: 6, at: [0, 0, 0], when: 0, hues: ['gold'], luck: dice() })).every((s) => s[5] > 0)); // out of the ground, and up
  const cross = stars(shell({ kind: 'cross', inch: 5, at: [0, 0, 0], when: 0, hues: ['red', 'lemon'], luck: dice() })), later = cross.filter((s) => s[3] > 0);
  assert.equal(later.length, 4 * (cross.length - later.length)); // each of them bursts into four
});

test('on its way up it leaves the mortar and is there when it goes off', () => {
  const [x, y, z, from, a, b, c, , , , , long, , , , , , , , back] = comet({ from: [1, 2, 3], at: [1, 182, 3], when: 10, lift: 4 });
  assert.deepEqual([x, y, z, from], [1, 2, 3, 6]);
  assert.deepEqual([a, b, c, long, back], [0, 180, 0, 4, -4]);
});

test('the show: in order, the same every time, over in time, and never more stars at once than there is room for', () => {
  const list = programme();
  assert.deepEqual(list, programme());
  assert.notDeepEqual(list, programme(5));
  assert.equal(list[0].at, 0);
  assert.ok(list.every((q, i) => !i || q.at >= list[i - 1].at));
  assert.ok(list.every((q) => KINDS[q.kind] && q.at + KINDS[q.kind].long * 1.9 < END + 3), 'the last ones are out at the end');
  const luck = dice(), all = list.map((q) => ({ from: q.at - 5.2, to: q.at + 11, n: shell({ ...q, at: [0, 0, 0], when: q.at, luck }).length / EACH + 1 }));
  let most = 0;
  for (let t = -6; t < END; t += 0.5) most = Math.max(most, all.reduce((s, q) => s + (q.from <= t && t < q.to ? q.n : 0), 0));
  assert.ok(most > 4000 && most < 30000, `${most}`);
  const hits = list.filter((q) => q.kind === 'salute').map((q) => q.at);
  assert.ok(hits.every((t, i) => !i || t - hits[i - 1] > 0.15), 'the hardest flashes never come in a flurry');
});

test('the swarm fills what is lit, and nobody is left over or counted twice', () => {
  const disc = (x, y) => Math.hypot(x - 100, y - 60) < 50, spots = spread(disc, 200, 120, COUNT);
  assert.ok(spots.length <= COUNT && spots.length > 0.9 * COUNT, `${spots.length}`);
  assert.ok(spots.every(([x, y]) => Math.hypot(x, y) < 51));
  let close = Infinity;
  for (let i = 0; i < spots.length; i++) for (let k = 0; k < i; k++) close = Math.min(close, Math.hypot(spots[i][0] - spots[k][0], spots[i][1] - spots[k][1]));
  assert.ok(close > 2.6, `${close}`); // they keep their distance
  const from = Array.from({ length: 40 }, (_, i) => [i * 3 - 60, (i * 7) % 11, 0]), to = Array.from({ length: 40 }, (_, i) => [((i * 17) % 40) * 3 - 60, (i * 5) % 13, 0]), whose = pairs(from, to);
  assert.equal(new Set(whose).size, 40);
  assert.ok(whose.every((k, i) => Math.abs(to[k][0] - from[i][0]) < 12)); // who is on the left stays on the left
});

test('which year it is', () => {
  assert.equal(newYear(new Date(2026, 11, 31, 23, 50)), 2027);
  assert.equal(newYear(new Date(2027, 0, 1, 0, 5)), 2027);
  assert.ok(season(new Date(2026, 11, 31, 12)) && season(new Date(2027, 0, 2)));
  assert.ok(!season(new Date(2026, 11, 24)) && !season(new Date(2027, 6, 4)));
});
