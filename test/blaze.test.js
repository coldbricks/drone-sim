// How a fire walks through a building.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Blaze } from '../src/blaze.js';
import { GOODS, MADE, PIECES } from '../src/kit.js';
import { raise, survey } from '../src/real.js';

/** Pieces as the picture and the physics know them. */
function pieces(blocks) {
  const n = blocks.length, look = new Float32Array(16 * n), now = new Float32Array(8 * n);
  blocks.forEach((b, i) => { look.set([...b.s, b.m], 16 * i); look[16 * i + 13] = (b.style ?? 0) * 1024; now.set([...b.p, 0, 0, 0, 0, 1], 8 * i); });
  return { look, now, built: [{ first: 0, n, at: [0, 0, 0], size: 12 }], n };
}
/** So many seconds of it, with everything that is gone taken out. */
function burn(f, w, long, from = 0, more = {}) {
  const gone = [], burst = [];
  for (let t = from; t < from + long; t += 1 / 30) { const d = f.tick(t, { ...w, ...more }); if (!d) break; for (const i of [...d.ash, ...d.burst]) w.now[8 * i + 1] = -5000; gone.push(...d.ash); burst.push(...d.burst); }
  return { gone, burst };
}
const board = (x, y, m = MADE.wood, z = 0) => ({ s: [1.3, 1.3, 0.12], m, p: [x, y, z] });

test('wood burns, brick, steel and glass do not', () => {
  const w = pieces([board(0, 0), board(0, 0, MADE.brick), board(0, 0, MADE.steel), board(0, 0, MADE.glass)]), f = new Blaze();
  assert.deepEqual([0, 1, 2, 3].map((i) => f.light(i, w.look, 0)), [true, false, false, false]);
  assert.equal(f.light(0, w.look, 0), false, 'not twice');
});

test('it climbs faster than it goes sideways, and down it hardly goes at all', () => {
  const at = (dx, dy) => { const w = pieces([board(0, 5), board(dx, 5 + dy)]), f = new Blaze(); f.light(0, w.look, 0); for (let t = 0; t < 90; t += 1 / 30) { f.tick(t, w); if (f.burning.has(1)) return t; } return Infinity; };
  const up = at(0, 1.2), aside = at(1.2, 0), down = at(0, -1.2);
  assert.ok(up < aside && aside < down, `${up} up, ${aside} aside, ${down} down`);
  assert.ok(up < 25, `${up}`);
});

test('the wind drives it on', () => {
  const at = (wind) => { const w = pieces([board(0, 0), board(1.2, 0), board(-1.2, 0)]), f = new Blaze(); f.light(0, w.look, 0); const got = {}; for (let t = 0; t < 90; t += 1 / 30) { f.tick(t, { ...w, wind }); for (const i of [1, 2]) if (f.burning.has(i)) got[i] ??= t; } return got; };
  const windy = at([9, 0]);
  assert.ok(windy[1] < (windy[2] ?? 99), JSON.stringify(windy));
});

test('what has burned is gone, once, and a wall of brick holds the fire back', () => {
  const w = pieces([board(0, 0), board(1.1, 0), board(2.2, 0, MADE.brick), board(5, 0)]), f = new Blaze();
  f.light(0, w.look, 0);
  const { gone } = burn(f, w, 260);
  assert.deepEqual(gone.sort(), [0, 1]);
  assert.equal(f.burning.size, 0);
  assert.equal(f.tick(300, w), null);
});

test('what falls into the water does not burn on, and is no ash', () => {
  const w = pieces([board(0, 5), board(9, 0.4)]), f = new Blaze();
  for (const i of [0, 1]) f.light(i, w.look, 0);
  const { gone } = burn(f, w, 4, 0, { sea: 0.4 });
  assert.deepEqual([[...f.burning.keys()], gone], [[0], []]);
});

test('a house that burns: first the room, then the roof, all of it within minutes, and never too many flames at once', () => {
  const blocks = raise(survey({ id: 'w42', kind: 'house', floors: 2 }, [[0, 0], [12, 0], [12, 8.5], [0, 8.5]])), w = pieces(blocks), sofa = blocks.findIndex((b) => b.style === PIECES * (GOODS.indexOf('sofa') + 1)), f = new Blaze();
  assert.ok(f.light(sofa, w.look, 0));
  const early = burn(f, w, 12), some = f.burning.size;
  assert.ok(some > 5 && some < 140 && early.gone.length < 40, `${some} after 12 s`);
  burn(f, w, 48, 12);
  assert.ok(f.burning.size > 150 && f.burning.size <= 460, `${f.burning.size} after a minute`);
  burn(f, w, 200, 60);
  const can = blocks.filter((b) => b.m === MADE.wood || b.m === MADE.plastic).length;
  assert.ok(f.black.size > 0.85 * can && f.burning.size < 30, `${f.black.size} of ${can}, ${f.burning.size} still burn`);
});
