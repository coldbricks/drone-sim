// The clock by which one sees things fall: whatever the physics does, it has to run evenly, never backward, and never further than what is known.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Pace, STEP, Steady } from '../src/steady.js';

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

/** So many seconds of pictures, each as long as dt says. busy: how many questions are on the way. Gives how many steps went out with each of them. */
function paced(sec, dt, { hand = false, busy = () => 1, speed = 1 } = {}) {
  const p = new Pace(), out = [];
  for (let t = 0, i = 0; t < sec - 1e-9; i++) { const wall = dt(i), n = p.want({ dt: wall * speed, wall, busy: busy(i), hand }); p.took(n); out.push(n); t += wall; }
  return out;
}
const sum = (a) => a.reduce((x, y) => x + y, 0);

test('ten seconds are ten seconds, whatever the screen or the headset shows per second', () => {
  for (const hz of [60, 72, 75, 80, 90, 120]) { const n = sum(paced(10, () => 1 / hz, { hand: true })); assert.ok(Math.abs(n - 1200) < 4, `${hz} Hz in a headset: ${n} of 1200 steps`); }
  for (const hz of [40, 45, 50, 60, 72, 75, 90, 120, 144, 165, 240]) { const n = sum(paced(10, () => 1 / hz)); assert.ok(Math.abs(n - 1200) < 4, `${hz} Hz on a screen: ${n} of 1200 steps`); }
  const r = chance(5), uneven = (hz, by) => () => (1 + by * (r() - 0.5)) / hz;
  for (const hz of [72, 90]) { const n = sum(paced(10, uneven(hz, 0.4), { hand: true })); assert.ok(Math.abs(n - 1200) < 12, `about ${hz} Hz: ${n}`); }
  const n = sum(paced(10, () => 1 / 72, { hand: true, speed: 0.14 }));
  assert.ok(Math.abs(n - 168) < 3, `slow motion: ${n}`);
});

test('in a headset one late picture does not make the next ones late', () => {
  for (const hz of [80, 90, 120]) {
    const n = paced(3, (i) => (i % 40 === 20 ? 5 : 1) / hz, { hand: true });
    assert.ok(Math.max(...n) < 3 && !n.some((x, i) => x > 1 && n[i + 1] > 1), `${hz} Hz: ${n.slice(18, 34)}`);
  }
  const n = paced(3, () => 1 / 72, { hand: true, busy: () => 2 }); // the graphics card does not keep up
  assert.ok(!n.some((x, i) => x > 1 && n[i + 1] > 1) && Math.max(...n) === 2);
});

test('a headset with slow pictures: more steps when the card waits for the page, and not one more when the page waits for the card', () => {
  const run = (idle) => { const p = new Pace(), out = []; for (let i = 0; i < 300; i++) { const n = p.want({ dt: 1 / 26, wall: 1 / 26, hand: true, busy: 1, idle: idle(i) }); p.took(n); out.push(n); } return out; };
  const page = run(() => 0.2), card = run(() => 7), turns = run((i) => (i < 150 ? 0.2 : 9));
  assert.ok(sum(page.slice(100)) === 800 && Math.max(...page) === 4, `the page is late: ${page.slice(0, 60)}`);
  assert.ok(Math.max(...card) === 2, `the card is late: ${card.slice(0, 40)}`);
  assert.ok(Math.max(...turns.slice(200)) === 2, `and back again: ${turns.slice(150, 210)}`);
});

test('when everything takes far too long time runs slower, and nothing piles up', () => {
  assert.equal(sum(paced(10, () => 1 / 45, { hand: true })), 900);
  const p = new Pace();
  for (let i = 0; i < 20; i++) p.want({ dt: 0.1, busy: 3 }); // nobody answers
  const after = Array.from({ length: 6 }, () => { const n = p.want({ dt: 1 / 240 }); p.took(n); return n; });
  assert.ok(sum(after) <= 6, `${after}`);
});
