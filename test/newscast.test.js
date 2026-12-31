// What SKY ONE puts on the air, and what its camera sees.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CRAWL, DEEP, called, dollars, headline, spent, strip } from '../src/newscast.js';
import { Flown, angles, straight } from '../src/shots.js';

const LOOK = Object.fromEntries(['font', 'alarm', 'onAlarm', 'brand', 'onBrand', 'text', 'bright', 'muted', 'panel', 'recess', 'border'].map((k) => [k, k]));
/** A canvas that only writes down what is written: a letter is six tenths as wide as it is high, like in the font of the page. */
function paper() {
  const all = [], c = { all, font: '', fillStyle: '', textAlign: 'left', clips: 0, measureText: (t) => ({ width: 0.6 * Number(/([\d.]+)px/.exec(c.font)[1]) * t.length }), fillText(text, x, y) { const w = c.measureText(text).width; all.push({ text, a: c.textAlign === 'right' ? x - w : x, b: c.textAlign === 'right' ? x : x + w, y, high: Number(/([\d.]+)px/.exec(c.font)[1]), color: c.fillStyle }); }, fillRect() {}, save() { c.clips++; }, restore() { c.clips--; }, beginPath() {}, rect() {}, clip() {} };
  return c;
}

test('what happened, in the words of a headline', () => {
  assert.equal(headline('BOMB', called({ name: 'Corning Tower' })), 'BOMB HITS CORNING TOWER');
  assert.equal(headline('36 TONS', called({ kind: 'flats' })), '36 TONS OF STEEL HIT APARTMENT BUILDING');
  assert.equal(headline('EARTHQUAKE', called({})), 'EARTHQUAKE ROCKS BUILDING');
  assert.equal(headline('', called({ kind: 'house' })), 'HOUSE COMES APART');
  assert.equal(headline('CRASH', called({ kind: 'house', plan: 'tank' })), 'DRONE CRASHES INTO TANK');
  assert.equal(headline('METEOR', called({ kind: 'WIND TURBINE' })), 'METEOR HITS WIND TURBINE');
  assert.equal(new Set(CRAWL).size, CRAWL.length);
});

test('the sum rolls up to what it had cost by then, and only counts from the beginning of the take', () => {
  const log = [[1, 5000], [4, 9000], [4.22, 40000], [9, 41000]], at = (t) => spent(log, 3, t);
  assert.equal(at(3), 0);
  assert.equal(at(3.6), 0);
  assert.ok(Math.abs(at(4) - 4000) < 1e-6);
  assert.ok(at(4.11) > 4000 && at(4.11) < 35000);
  assert.equal(at(5), 35000);
  assert.equal(at(8.6), 35000);
  assert.equal(at(20), 36000);
  let was = 0;
  for (let t = 3; t < 12; t += 0.01) { assert.ok(at(t) >= was - 1e-9, `falls at ${t}`); was = at(t); }
  assert.equal(spent([], 0, 5), 0);
  assert.equal(dollars(1234567.4), '$1,234,567');
});

test('everything on the strip fits, the longest names and the largest sums, too', () => {
  for (const [w, u] of [[1730, 1], [1100, 0.636], [760, 0.44]]) for (const head of ['BOMB HITS HOUSE', '100 TONS OF STEEL HIT EDWARD S. AND FRANCES GILDA GEORGE EDUCATION CENTER VISITORS']) for (const cost of [0, 389123456, 12345678901]) {
    const c = paper();
    strip(c, 10, 20, w, u, { head, cost, clock: '0:07', s: 3.3, first: 5 }, LOOK);
    const [hot, who, when, label, sum, title, ...crawl] = c.all;
    assert.ok(hot.b < who.a && who.b < when.a, 'the first row');
    assert.ok(title.a >= 10 && title.b < Math.min(label.a, sum.a), `${head} runs into ${dollars(cost)}: ${title.b} ${sum.a}`);
    assert.ok(sum.b <= 10 + w && sum.text === dollars(cost));
    assert.ok(crawl[0].a <= 10 + 22 * u + 1e-6 && crawl.at(-1).b >= 10 + w, 'the crawl goes from one end to the other');
    assert.ok(c.all.every((x) => x.y > 20 && x.y < 20 + DEEP * u));
    assert.equal(c.clips, 0);
  }
});

const scene = (more = {}) => ({ from: 10, lead: 5, hit: 12, calm: 26, spot: [2, 6, 1], mid: [0, 4, 0], size: 12, tall: 9, hero: (t) => [60 - 30 * (t - 10), 30 - 12 * (t - 10), 0], drone: false, meteor: false, boom: 16, eye: [70, 34, 0], floor: () => 0, free: () => true, ...more });

test('the camera of SKY ONE: from far away with a long lens, closer before the hit, wide after it, and never a jump', () => {
  for (const o of [scene(), scene({ tall: 180, size: 30, mid: [0, 76, 0], spot: [10, 120, 0] }), scene({ hit: null, hero: null }), scene({ boom: 0, size: 4, tall: 3 })]) {
    const cams = angles(o), film = straight(o, cams.sky), at = (t) => film.at(t - film.parts[0].times[0]);
    assert.ok(film.parts[0].times[0] <= o.from - 2.9, 'it is there before it happens');
    assert.ok(Math.abs(film.long - (o.calm - film.parts[0].times[0])) < 0.02, 'as fast as it was');
    let was = null;
    for (let s = 0; s < film.long; s += 1 / 60) {
      const c = film.at(s), far = Math.hypot(...c.eye.map((x, i) => x - c.look[i]));
      assert.ok(far > 190 && c.fov > 2 && c.fov < 50, `${s}: ${far} m, ${c.fov} degrees`);
      if (was) { const turned = Math.acos(Math.min(1, dir(c).reduce((a, x, i) => a + x * dir(was)[i], 0))) * 180 / Math.PI; assert.ok(turned < 0.25 * c.fov, `it jumps at ${s}: ${turned} of ${c.fov}`); assert.ok(Math.abs(Math.log(c.fov / was.fov)) < 0.06, 'and the lens does not either'); }
      was = c;
    }
    if (o.hit !== null) { assert.ok(at(o.hit).fov < 0.75 * at(film.parts[0].times[0]).fov); assert.ok(at(o.hit + 2.5).fov > 1.2 * at(o.hit).fov); }
  }
});
const dir = (c) => { const d = c.eye.map((x, i) => c.look[i] - x), l = Math.hypot(...d); return d.map((x) => x / l); };

test('a clip knows which part of it was on the air', () => {
  const f = new Flown([[0, 5, 0, 0, 0, 1, 1, 1, 40, 0.1, 0], [1, 6, 0, 0, 0, 1, 1, 1, 40, 0.1, 0], [1.1, 6.1, 90, 0, 0, 1, 1, 1, 20, 0.1, 1], [2, 7, 90, 0, 0, 1, 1, 1, 20, 0.1, 1]]);
  assert.deepEqual([0.5, 1.6].map((s) => f.at(s).live), [false, true]);
});
