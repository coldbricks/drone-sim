import assert from 'node:assert/strict';
import { test } from 'node:test';
import { News, OVER, RING } from '../src/news.js';

const HERE = { lat: 42.63, lon: -73.7557, h: -20 }, NORTH = 110950, EAST = 111320 * Math.cos(HERE.lat * Math.PI / 180);
const far = (p) => Math.hypot((p.lat - HERE.lat) * NORTH, (p.lon - HERE.lon) * EAST);
/** Lets it fly for so many seconds. each(p, t): called for every tenth of one. */
const fly = (news, from, seconds, more = {}, each = () => {}) => { let p = null; for (let t = from; t < from + seconds; t += 0.1) { p = news.tick(0.1, t, { floor: () => -20, ...more }); each(p, t); } return p; };
const boom = (news, n, t = 0) => { for (let k = 0; k < n; k++) news.bang(HERE, t + k, 10); };

test('a single bang is no news, but enough of them bring the helicopter, and it circles over the fire', () => {
  const said = [], news = new News({ told: (w) => said.push(w), dice: () => 0.5 });
  boom(news, 2);
  assert.equal(fly(news, 2, 120), null);
  boom(news, 4, 130);
  let seen = null;
  fly(news, 134, 40, {}, (p, t) => { if (p && seen === null) seen = t; });
  assert.ok(seen > 140 && seen < 172, `it came after ${seen}`);
  let near = Infinity, wide = 0, low = Infinity, bank = 0, turned = 0, was = null;
  fly(news, 174, 70);
  const p = fly(news, 244, 90, {}, (q) => { const d = far(q.at); near = Math.min(near, d); wide = Math.max(wide, d); low = Math.min(low, q.at.h - HERE.h); bank = Math.max(bank, Math.abs(q.at.bank)); if (was !== null) turned += ((q.at.way - was + 540) % 360) - 180; was = q.at.way; });
  assert.ok(near > 0.75 * RING && wide < 1.3 * RING, `between ${near} and ${wide} m`);
  assert.ok(low > OVER - 15 && bank > 5 && bank < 25, `${low} m over it, bank ${bank}`);
  assert.ok(turned < -300, 'once around, to the left, with the fire where the camera is');
  assert.equal(p.call, 'SKY1');
  assert.deepEqual(said, ['hello', 'over']);
});

test('no jumps: from one picture to the next it goes only as far as it flies', () => {
  const news = new News({ dice: () => 0.2 });
  boom(news, 5);
  let was = null, jump = 0, tilt = 0;
  fly(news, 5, 300, {}, (p) => { if (p && was) { jump = Math.max(jump, Math.hypot((p.at.lat - was.lat) * NORTH, (p.at.lon - was.lon) * EAST, p.at.h - was.h)); tilt = Math.max(tilt, Math.abs(p.at.bank - was.bank)); } was = p && p.at; });
  assert.ok(jump < 6.5 && tilt < 2.5, `${jump} m, ${tilt} degrees`);
});

test('it stays over the roofs, and goes home when nothing happens anymore', () => {
  const said = [], news = new News({ told: (w) => said.push(w), dice: () => 0.7 }), tower = (lat, lon) => (lon > HERE.lon ? 180 : -20); // a tower of 200 meters in one half of its circle
  boom(news, 5);
  let gone = null, close = Infinity;
  fly(news, 5, 520, { floor: tower }, (p, t) => { if (p && t > 90 && gone === null && p.at.lon > HERE.lon + 0.0004 && news.job === 'ring') close = Math.min(close, p.at.h - 180); if (!p && t > 90 && gone === null) gone = t; });
  assert.ok(close > 20, `${close} m over the tower`);
  assert.ok(gone > 215 && gone < 420, `gone after ${gone}`);
  assert.deepEqual(said, ['hello', 'over', 'bye']);
});

test('a hit brings it down on the ground, where it stays until everything is whole again', () => {
  const said = [], news = new News({ told: (w) => said.push(w), dice: () => 0.4 });
  boom(news, 5);
  const p = fly(news, 5, 130);
  assert.equal(news.job, 'ring');
  news.bang({ lat: p.at.lat, lon: p.at.lon, h: p.at.h - 8 }, 136, 10);
  assert.equal(news.job, 'fall');
  assert.equal(news.hit(), false, 'only once');
  let fast = 0;
  const q = fly(news, 136, 60, {}, (x) => { fast = Math.min(fast, x.rate); });
  assert.equal(news.job, 'down');
  assert.ok(q.down && Math.abs(q.at.h + 20) < 0.1 && q.speed === 0 && fast < -8 && fast > -13, `${q.at.h}, ${fast} m/s`);
  assert.deepEqual(said, ['hello', 'over', 'hit', 'down']);
  news.clear();
  assert.equal(fly(news, 200, 30), null);
});

test('another fire far away: it flies over there', () => {
  const news = new News({ dice: () => 0.1 }), there = { ...HERE, lat: HERE.lat + 1500 / NORTH };
  boom(news, 5);
  fly(news, 5, 120);
  for (let k = 0; k < 3; k++) news.bang(there, 126 + k, 10);
  const p = fly(news, 130, 90);
  assert.ok(Math.abs(Math.hypot((p.at.lat - there.lat) * NORTH, (p.at.lon - there.lon) * EAST) - RING) < 60);
});
