// The page of whoever watches the road: what the sign says, how fast a jam rolls backward.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LETTERS, LINES, dots, message, queue, wave } from '../src/operator.js';

test('the letters of the sign', () => {
  const t = dots(['T']), row = (j) => t.filter(([, y]) => y === j).map(([x]) => x - Math.min(...t.map(([a]) => a))).sort((a, b) => a - b);
  assert.deepEqual(row(1), [0, 1, 2, 3, 4], 'a bar on top');
  for (let j = 2; j < 8; j++) assert.deepEqual(row(j), [2], 'and one down the middle');
  const all = dots(['HOUSE ON ROADWAY', 'EXPECT DELAYS', 'WWWWWWWWWWWWWWWWWWWWWWWW']);
  assert.ok(all.every(([x, y]) => x >= 0 && x < LETTERS * 6 - 1 && y >= 0 && y < LINES * 9), 'nothing hangs over');
  const mid = (j) => { const x = dots(['HOUSE ON ROADWAY', 'EXPECT DELAYS']).filter(([, y]) => Math.floor(y / 9) === j).map(([v]) => v); return (Math.min(...x) + Math.max(...x)) / 2; };
  assert.ok(Math.abs(mid(0) - (LETTERS * 6 - 2) / 2) < 2 && Math.abs(mid(1) - (LETTERS * 6 - 2) / 2) < 2, 'every line in the middle');
});

test('what the sign says', () => {
  const free = new Float32Array(120).fill(28), jam = free.map((v, i) => (i > 70 && i < 110 ? 4 : v));
  assert.deepEqual(message({ blocked: 'HOUSE', speed: free, limit: 29 }), ['HOUSE ON ROADWAY', 'EXPECT DELAYS']);
  assert.deepEqual(message({ blocked: 'CRATER', speed: 0, limit: 29 }), ['CRATER IN ROADWAY', 'EXPECT DELAYS']);
  assert.deepEqual(message({ blocked: 'FERRIS WHEEL' }), ['FERRIS WHEEL', 'ON ROADWAY', 'EXPECT DELAYS']);
  assert.deepEqual(message({ speed: free, limit: 29, at: 0 }), ['TRAVEL TIME', '2 MILES AHEAD', '2 MIN']);
  assert.deepEqual(message({ speed: jam, limit: 29, at: 20 }), ['SLOW TRAFFIC', 'NEXT 1/2 MILE', 'EXPECT DELAYS']);
  assert.deepEqual(message({ speed: jam, limit: 29, at: 112 }).at(-1), 'EYES ON THE ROAD', 'the jam is behind');
  assert.equal(message({ crash: 3 })[1], 'ROAD CLOSED');
  for (const m of [message({}), message({ blocked: 'A VERY LONG THING INDEED' }), message({ speed: jam, limit: 29 })]) assert.ok(m.length <= LINES && m.every((l) => l.length <= LETTERS), String(m));
});

test('how fast a jam rolls backward', () => {
  const rows = (speed, n = 300) => Array.from({ length: n }, (_, t) => Float32Array.from({ length: 120 }, (_, i) => 18 + 9 * Math.sin((i * 25 - speed * t) / 95) + 1.5 * Math.sin(i * 7.1 + t * 3.3)));
  for (const v of [-6, -4, -2.5]) assert.ok(Math.abs(wave(rows(v), 29) - v) < 0.7, `${v}: ${wave(rows(v), 29)}`);
  assert.equal(wave(Array.from({ length: 300 }, () => new Float32Array(120).fill(28)), 29), null, 'nothing to see');
  assert.equal(wave(Array.from({ length: 300 }, () => Float32Array.from({ length: 120 }, (_, i) => (i < 60 ? 5 : 28))), 29), null, 'a jam that stays where it is');
  assert.equal(wave(rows(-5, 100), 29), null, 'too early to say');
  const holes = rows(-5).map((r) => r.map((v, i) => (i % 3 ? v : -1)));
  assert.ok(Math.abs(wave(holes, 29) + 5) < 1, 'where nobody drives the one behind counts');
});

test('a line of cars that stands is a queue, with a few gaps in it, too', () => {
  const free = 29, row = Float32Array.from({ length: 80 }, (_, i) => (i > 20 && i < 41 ? (i % 7 ? 0.5 : -1) : i > 40 ? -1 : 27));
  assert.equal(queue(row, free), 19 * 25); // from 22 to 40
  assert.equal(queue(Float32Array.from({ length: 80 }, () => 24), free), 0);
  assert.equal(queue(undefined, free), 0);
});
