// What falls out of the sky, and how.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILD, Part, WHOLE, ball, comesApart, lies, polar, snaps, spun, trim, weightOf, within } from '../src/downed.js';

const LONG = { a320: 37.6, b737: 39.5, b767: 48, b777: 63.7, a380: 72.7, e170: 31.7, crj9: 36.4, e145: 29.9, cl60: 20.9, c130: 29.8, c17: 53, c172: 8.3, heli: 13, as35: 11 };
const dice = (seed = 7) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const flying = (model, speed = model === 'c172' ? 55 : 130) => { const long = LONG[model]; return { model, long, p: [0, 2000, 0], q: lies(90, 2.5), v: [speed, 0, 0], set: trim(model, long, speed, 2.5) }; };
const falls = (part, secs) => { for (let i = 0; i < 120 * secs; i++) part.step(); return part; };

test('lies the way it flies', () => {
  const near = (a, b) => a.forEach((x, k) => assert.ok(Math.abs(x - b[k]) < 1e-9, `${a} is not ${b}`));
  near(spun(lies(0), [0, 0, -1]), [0, 0, -1]); // to the north
  near(spun(lies(90), [0, 0, -1]), [1, 0, 0]);
  near(spun(lies(180), [1, 0, 0]), [-1, 0, 0]); // its right wing is to the west
  assert.ok(spun(lies(90, 10), [0, 0, -1])[1] > 0.1, 'its nose is up');
  assert.ok(spun(lies(0, 0, 30), [1, 0, 0])[1] < -0.4, 'over to the right, that wing is low');
});

test('weighs what they weigh', () => {
  for (const [model, tons] of [['a320', 64], ['b777', 240], ['a380', 480], ['c172', 1.05], ['c130', 58]]) assert.ok(Math.abs(weightOf(model, LONG[model]) / 1000 / tons - 1) < 0.06, `${model}: ${weightOf(model, LONG[model])}`);
});

test('a whole plane flies on without its engines, and slowly comes down', () => {
  for (const model of Object.keys(BUILD).filter((m) => BUILD[m].wing)) {
    const p = falls(new Part({ ...flying(model), has: WHOLE }), 8);
    assert.ok(spun(p.q, [0, 1, 0])[1] > 0.9 && Math.hypot(...p.w) < 0.3, `${model} does not turn over`);
    assert.ok(p.p[1] > 1900 && p.p[1] < 2080 && Math.abs(p.p[2]) < 5, `${model} goes straight on: ${p.p}`);
  }
});

test('without one wing it rolls over to that side, without its tail it tumbles', () => {
  for (const [side, x] of [['left', -0.2], ['right', 0.2]]) {
    const parts = comesApart(flying('a320'), [x, 0, 0], { luck: () => 0.5 }), rest = parts.find((p) => p.has.hull), wing = parts.find((p) => !p.has.hull);
    assert.equal(parts.length, 2);
    assert.deepEqual([Boolean(wing.has.left), Boolean(wing.has.right)], [side === 'left', side === 'right']);
    let over = 0;
    for (let i = 0; i < 300; i++) { rest.step(); const right = spun(rest.q, [1, 0, 0])[1]; if (Math.abs(right) > 0.5 && !over) over = right; }
    assert.ok(side === 'left' ? over > 0 : over < 0, `the ${side} wing is gone, and that side goes down: ${over}`);
  }
  const [front, tail] = comesApart(flying('b737'), [0, 0, 0.2], { reach: 4, luck: dice() }).sort((a, b) => b.mass - a.mass);
  assert.deepEqual([front.has.hull, tail.has.hull], [[-0.5, 0.2], [0.2, 0.5]]);
  falls(front, 6);
  assert.ok(Math.hypot(...front.w) > 0.4 && front.p[1] < 1960, 'it goes down, and turns');
});

test('nothing gets lost, and nothing is there twice', () => {
  const luck = dice(11);
  for (const model of Object.keys(BUILD)) for (let k = 0; k < 40; k++) {
    const f = flying(model), at = [(luck() - 0.5) * 2 * BUILD[model].half, 0, luck() - 0.5], reach = [0, 5, 10, 19][k % 4], parts = comesApart(f, at, { reach, burns: true, luck });
    assert.ok(parts.length > 1, `${model} comes apart`);
    assert.ok(Math.abs(parts.reduce((s, p) => s + p.mass, 0) / weightOf(model, f.long) - 1) < 0.02, `${model} at ${at}: ${parts.map((p) => Math.round(p.mass))} of ${weightOf(model, f.long)}`);
    for (const x of [-0.49, -0.3, -0.05, 0.12, 0.3, 0.49]) assert.equal(parts.filter((p) => p.has.hull && x >= p.has.hull[0] && x < p.has.hull[1]).length, 1);
    if (BUILD[model].wing) for (const s of ['left', 'right']) for (const x of [0.1, 0.2, 0.3]) assert.equal(parts.filter((p) => p.has[s] && x >= p.has[s][0] && x < p.has[s][1]).length, 1, `${model} ${s} ${x}: ${JSON.stringify(parts.map((p) => p.has))}`);
    for (const p of parts) { falls(p, 3); assert.ok([...p.p, ...p.v, ...p.q, ...p.w].every(Number.isFinite) && Math.hypot(...p.v) < 320, `${model} ${JSON.stringify(p.has)} ${p.v}`); }
  }
});

test('a bomb leaves less of a small one than of a large one', () => {
  const n = (model) => comesApart(flying(model), [0, 0, -0.05], { reach: 10, burns: true, luck: dice() }).length;
  assert.ok(n('c172') >= 4, `${n('c172')} parts`);
  assert.ok(n('a380') <= 3, `${n('a380')} parts`);
});

test('a wing that is alone turns over and over on its way down', () => {
  for (const seed of [3, 7, 19]) {
    const [wing] = comesApart(flying('a320'), [-0.07, 0, 0], { luck: dice(seed) });
    assert.ok(!wing.has.hull);
    let turned = 0, before = 1;
    for (let i = 0; i < 120 * 25; i++) { wing.step(); const up = Math.sign(spun(wing.q, [0, 1, 0])[1]); if (up !== before) { turned++; before = up; } }
    assert.ok(turned > 3 && -wing.v[1] < 125, `${turned} times over, ${-wing.v[1]} m/s`);
  }
});

test('too much for its wings: they come off', () => {
  const f = flying('b737', 240), p = new Part({ ...f, has: WHOLE, w: [0, 0, 0] });
  p.q = lies(90, 20); // pulled up hard at that speed
  p.step();
  const parts = snaps(p);
  assert.equal(parts?.length, 2);
  assert.ok(Math.abs(parts[0].mass + parts[1].mass - p.mass) < 1);
  const calm = new Part({ ...flying('b737'), has: WHOLE });
  calm.step();
  assert.equal(snaps(calm), null);
});

test('knows where it was hit, and how much burns', () => {
  const p = [100, 500, -40], q = lies(90);
  assert.deepEqual(within({ p, q, long: 40 }, [110, 500, -40]).map((x) => Math.round(x * 100) / 100 + 0), [0, 0, -0.25], 'in front of its middle');
  assert.deepEqual(within({ p, q, long: 40 }, [100, 502, -30]).map((x) => Math.round(x * 100) / 100 + 0), [0.25, 0.05, 0], 'its right wing');
  const [wide, long] = ball(10000);
  assert.ok(wide > 110 && wide < 140 && long > 8 && long < 11);
  const [l, d] = polar(0.1);
  assert.ok(l > 0.45 && d < 0.05 && polar(Math.PI / 2)[1] > 1.2);
});
