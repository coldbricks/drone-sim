// What a town does when something breaks: water, sparks, and which of it is still whole.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Gush } from '../src/gush.js';
import { LONG, hard } from '../src/spray.js';

const deaf = () => { const log = [], to = { embers: (...a) => log.push(['embers', ...a]), floor: () => 0, puff: () => log.push(['puff']), mark: (m) => { log.push(['mark', m]); return m; }, marked: () => true, flash: (f) => log.push(['flash', f]), bang: () => log.push(['bang']) }; return { log, gush: new Gush(to), some: (k) => log.filter(([n]) => n === k) }; };

test('a hydrant shoots up hard for a while, and then somebody turns it off', () => {
  assert.equal(hard(-1), 0); assert.ok(hard(0.05) < 0.6 && hard(2) > 0.85 && hard(50) > 0.85 && hard(LONG + 30) < 0.01);
  const { gush, some } = deaf();
  gush.broke({ name: 'hydrant', at: [3, 1, 5], turn: 0 }, 10, 7);
  assert.equal(gush.jets.length, 1); assert.equal(some('embers').length, 0, 'there is no power in it');
  gush.tick(0.02, 12, 9);
  const [j] = gush.spray(12); assert.ok(j.shows && j.v[1] > 10 && j.since === 10 && gush.roar.length === 1);
  const r = j.mark.r; gush.tick(0.02, 40, 37); assert.ok(j.mark.r > r + 2, 'the wet spot grows');
  gush.tick(0.02, 10 + LONG + 40, 7 + LONG + 40); assert.equal(gush.spray(10 + LONG + 40).length, 0);
});

test('in a replay the water begins when the hydrant breaks', () => {
  const { gush } = deaf(); gush.broke({ name: 'hydrant', at: [0, 0, 0], turn: 0 }, 50, 20);
  gush.tick(0.02, 60, 19, true); assert.equal(gush.spray(60).length, 0);
  gush.tick(0.02, 60, 23, true); assert.equal(gush.spray(60)[0].since, 57, 'three seconds ago');
});

test('a lamp goes out with a few sparks, a transformer with a bang', () => {
  const { gush, some } = deaf();
  gush.broke({ name: 'lamp', at: [0, 0, 0], turn: 0 }, 1, 1); assert.equal(some('bang').length, 0); assert.equal(some('embers').length, 1);
  gush.broke({ name: 'pole', at: [0, 0, 0], turn: 0 }, 1, 1); assert.equal(some('bang').length, 1); assert.ok(some('embers')[1][1] > 3 * some('embers')[0][1]);
  gush.broke({ name: 'bench', at: [0, 0, 0], turn: 0 }, 1, 1); assert.equal(some('embers').length, 2); assert.equal(gush.jets.length, 0);
});

test('some craters in a road hit the water main, always the same ones, and never two next to each other', () => {
  const spots = Array.from({ length: 400 }, (_, i) => [(i % 20) * 60, 0, Math.floor(i / 20) * 60]), tried = () => { const { gush } = deaf(); return spots.map((p) => gush.main(p, -2, 0, 0)); }, a = tried();
  assert.deepEqual(a, tried());
  const share = a.filter(Boolean).length / a.length; assert.ok(share > 0.35 && share < 0.75, share);
  const { gush } = deaf(), one = spots[a.indexOf(true)]; assert.ok(gush.main(one, -2, 0, 0)); assert.ok(!gush.main([one[0] + 10, 0, one[2]], -2, 0, 0));
  gush.clear(); assert.equal(gush.jets.length, 0);
});

test('splashes are over after a moment', () => {
  const { gush } = deaf(); gush.splash([0, 0, 0], 8, 3, 1, 1.5, 4); assert.equal(gush.spray(4.1).length, 1); assert.equal(gush.spray(30).length, 0);
  for (let i = 0; i < 60; i++) gush.splash([i, 0, 0], 8, 3, 1, 1.5, 4); assert.ok(gush.spray(4.1).length <= 24);
});

test('it is whole as long as none of its pieces has moved', () => {
  const base = new Float32Array(16), now = new Float32Array(16), item = { first: 0, parts: 2 };
  assert.ok(Gush.whole(item, now, base)); now[8] = 0.1; assert.ok(Gush.whole(item, now, base), 'it shakes'); now[9] = 0.2; assert.ok(!Gush.whole(item, now, base)); now.fill(0); now[11] = 1; assert.ok(!Gush.whole(item, now, base), 'it is gone');
});
