// The clock by which one sees things fall: whatever the physics does, it has to run evenly, never backward, and never further than what is known.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STEP, Steady } from '../src/steady.js';

const chance = (seed) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/** A physics that needs `cost(t)` ms for a step and `over` ms for every report, asked as wreck.js does it: once per picture, for at most `bite` steps, and at most `asks` questions are on the way.
 *  Gives the speed in every picture. */
function run({ hz = 120, sec = 4, cost, speed = () => 1, bite = 2, asks = 3, over = 1.2, jitter = 0 }) {
  const s = new Steady(), r = chance(7), dt = 1 / hz, rates = [], way = []; let owed = 0, made = 0, free = 0; // free: when the physics is through with everything it was asked
  for (let now = 0; now < sec; now += dt) {
    const wall = dt * (1 + jitter * (r() - 0.5)), v = speed(now);
    while (way.length && way[0].at <= now) { const { at, time } = way.shift(); s.report(time, now - at); }
    owed = Math.min(3 * STEP, owed + wall * v);
    const n = Math.min(bite, Math.floor(owed / STEP + 1e-6));
    if (n && way.length < asks) { owed -= n * STEP; made += n * STEP; free = Math.max(free, now) + n * cost(now) / 1000; way.push({ at: free + over / 1000, time: made }); s.ask(n); }
    const went = s.tick(wall, v);
    assert.ok(went >= 0 && s.clock <= s.newest + 1e-12, 'never backward, never further than what is known');
    rates.push([now, went / wall]);
  }
  return rates;
}
const from = (rates, t, to = 99) => rates.filter(([at]) => at >= t && at < to).map(([, v]) => v), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, steps = (a) => Math.max(...a.slice(1).map((v, i) => Math.abs(v - a[i]))), spread = (a) => { const m = mean(a); return Math.max(...a.map((v) => Math.abs(v - m))) / m; };

for (const hz of [60, 80, 120, 240]) test(`${hz} pictures a second and time to spare: it runs as fast as real time, and evenly`, () => {
  const v = from(run({ hz, cost: () => 2 }), 0.3), late = v.slice(hz);
  assert.ok(spread(v) < 0.1 && steps(v) < 0.02, `${spread(v)} ${steps(v)}`); // while it lays in its store it runs a little faster, which nobody sees
  assert.ok(Math.abs(mean(late) - 1) < 0.01 && spread(late) < 0.03, `${mean(late)} ${spread(late)}`);
});

for (const [hz, ms] of [[60, 10], [80, 11], [120, 9.5], [60, 14]]) test(`a step takes ${ms} ms, more than there is: slower, but just as evenly`, () => {
  const v = from(run({ hz, cost: () => ms, jitter: 0.2 }), 1.2);
  assert.ok(mean(v) > 0.9 * (8.333 / (ms + 0.6)) && mean(v) < 1, `${mean(v)}`);
  assert.ok(spread(v) < 0.1, `${spread(v)}`);
});

test('a hard hit in the middle: it gets slower within a moment, and at no time does it stand still', () => {
  const rates = run({ hz: 120, sec: 5, cost: (t) => (t > 1.5 && t < 3 ? 11 : 2) }), hit = from(rates, 1.5, 3), after = from(rates, 4);
  assert.ok(Math.min(...hit) > 0.45, `${Math.min(...hit)}`);
  assert.ok(steps(hit) < 0.2, `${steps(hit)}`);
  assert.ok(mean(after) > 0.99 && Math.max(...after) < 1.1, `${mean(after)}`); // what it did not show in time it makes up for a little faster than real, which nobody sees
});

test('steps that take now 3, now 12 ms: the eye sees none of it', () => {
  const r = chance(3), v = from(run({ hz: 120, sec: 6, cost: () => 3 + 9 * r() }), 1);
  assert.ok(spread(v) < 0.16, `${spread(v)}`);
});

test('slow motion, and back', () => {
  const rates = run({ hz: 240, sec: 5, cost: () => 2, speed: (t) => (t > 1.5 && t < 3 ? 0.14 : 1) });
  assert.ok(Math.abs(mean(from(rates, 2.2, 3)) - 0.14) < 0.01);
  assert.ok(spread(from(rates, 2.4, 3)) < 0.12, `${spread(from(rates, 2.4, 3))}`);
  assert.ok(Math.abs(mean(from(rates, 4)) - 1) < 0.02);
});

test('when everything lies still the clock gets to the end, and begins anew the next time', () => {
  const s = new Steady();
  s.report(0.1);
  for (let i = 0; i < 60; i++) s.tick(1 / 120, 1, false);
  assert.equal(s.clock, 0.1);
  s.report(0.1 + STEP);
  assert.equal(s.tick(1 / 120), 0, 'first there has to be something in store');
  s.jump(5);
  assert.deepEqual([s.clock, s.newest], [5, 5]);
});
