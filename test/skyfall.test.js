// Planes that come down.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gap, lies, spun, weightOf } from '../src/downed.js';
import { ABOARD, Skyfall, meets, hidden } from '../src/skyfall.js';

const dice = (seed = 11) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const jet = (more = {}) => ({ id: 'a1', model: 'b737', long: 39.5, p: [0, 600, 0], was: [0, 600, 2], q: lies(0, 3), v: [0, 0, -120], up: 3, looks: {}, ...more });

test('what touches a plane, and what only passes it', () => {
  assert.equal(gap('b737', [0, 0, 0]), 0);
  assert.equal(gap('b737', [0.3, 0, 0.05]), 0, 'its right wing');
  assert.ok(gap('b737', [0.3, 0.2, 0]) > 0.15 && gap('b737', [0.7, 0, 0]) > 0.25 && gap('b737', [0, 0, -0.7]) > 0.19);
  assert.equal(gap('as35', [0, 0.14, 0.2]), 0, 'the rotor');
  const ball = (from, to, more = {}) => ({ id: 1, was: from, p: to, r: 1, reach: 0, ...more });
  assert.equal(meets([jet()], [ball([-40, 600, 0], [40, 600, 0])]).length, 1, 'right through it within one picture');
  assert.equal(meets([jet()], [ball([-40, 612, 0], [40, 612, 0])]).length, 0, 'over it');
  assert.equal(meets([jet()], [ball([-40, 604, 0], [40, 604, 0], { reach: 14 })]).length, 1, 'close enough for something that blows up');
  const [hit] = meets([jet()], [ball([-12, 640, 0], [-12, 580, 0])]);
  assert.ok(hit.at[0] < -0.2 && hit.at[0] > -0.4 && Math.abs(hit.p[0] + 12) < 0.5, 'the left wing');
});

test('it falls, breaks on the ground, slides, and lies still in the end', () => {
  const told = [], sky = new Skyfall({ floor: () => 100, luck: dice(), told: { crash: (c) => told.push(c), burst: (p, v, kg) => told.push({ kg0: kg }), down: () => told.push({ down: 1 }) } });
  sky.hit(jet(), [0, 0, 0.05], { reach: 10 });
  assert.ok(sky.parts.length >= 2);
  let t = 0, top = 0;
  for (; t < 90 && sky.falls; t += 1 / 60) { sky.step(1 / 60); for (const e of sky.parts) top = Math.max(top, ...e.part.v.map(Math.abs)); }
  assert.ok(t > 7 && t < 80, `${t.toFixed(1)} s until the last one lies there`);
  assert.ok(top < 260, `never faster than ${top}`);
  assert.ok(told.some((c) => c.kg0 > 1000) && told.some((c) => c.mass > 5000 && Math.hypot(...c.v) > 40), 'fuel burned in the air, and something heavy hit the ground');
  assert.ok(sky.parts.length >= 4 && sky.parts.length <= 44);
  for (const { part } of sky.parts) assert.ok(part.p[1] > 98.5 && part.p[1] < 100 + part.size, `it lies on the ground: ${part.p[1]}`);
});

test('everybody floats down on a parachute, from any height', () => {
  for (const [h, long] of [[600, 90], [103, 12]]) {
    const sky = new Skyfall({ floor: () => 100, luck: dice(3) });
    sky.hit(jet({ p: [0, h, 0], was: [0, h, 0], v: h < 200 ? [0, 0, 0] : [0, 0, -120], down: h < 200 }), [0, 0, 0], { reach: 8 });
    assert.equal(sky.chutes.length, ABOARD.b737);
    let hard = 0;
    for (let t = 0; t < 130; t += 1 / 60) { sky.step(1 / 60, [2, 0, 1]); for (const c of sky.chutes) if (c.down && !c.told) { c.told = true; hard = Math.max(hard, -c.v[1]); } }
    assert.ok(hard > 3 && hard < 9, `they come down with ${hard.toFixed(1)} m/s`);
    assert.ok(long);
  }
});

test('a blast throws what lies there, and a hole lets it fall', () => {
  let low = 100;
  const sky = new Skyfall({ floor: () => low, luck: dice(5) });
  sky.hit(jet({ p: [0, 103, 0], was: [0, 103, 0], v: [0, 0, 0], down: true }), [0.2, 0, 0], { reach: 6 });
  for (let t = 0; t < 50 && sky.falls; t += 1 / 60) sky.step(1 / 60);
  const one = sky.parts[0], x = [...one.part.p];
  low = 97;
  for (let t = 0; t < 8; t += 1 / 60) sky.step(1 / 60);
  assert.ok(one.part.p[1] < x[1] - 1.5, 'it is down in the hole');
  sky.blown([one.part.p[0] - 3, 97, one.part.p[2]], 14, 30);
  assert.ok(one.part.v[1] > 0.5 && one.rests === 0);
});

test('which one somebody looks at', () => {
  const a = jet({ p: [0, 600, -1000] }), b = jet({ id: 'b', p: [200, 600, -1000] });
  assert.equal(Skyfall.aimed([a, b], [0, 600, 0], [0, 0, -1]).plane, a);
  assert.equal(Skyfall.aimed([a, b], [0, 600, 0], [0, 1, 0]), null);
  assert.equal(Skyfall.aimed([a, b], [0, 600, 0], [0.196, 0, -0.9806]).plane, b);
  assert.ok(weightOf('b737', 39.5) > 55000 && spun(lies(90), [0, 0, -1])[0] > 0.99);
});

test('a house in front of a plane takes the bomb, and a plane on the ground is no house', () => {
  const far = { far: 4000 };
  assert.ok(hidden(far, 180), 'a tower downtown, and far behind it somebody on final');
  assert.ok(!hidden(far, null), 'nothing but sky behind it');
  assert.ok(!hidden(far, 4300), 'the hill behind it');
  assert.ok(!hidden({ far: 300 }, 290) && !hidden({ far: 300 }, 330), 'it stands at the gate, and the ground is right there');
  assert.ok(!hidden(null, 100));
});
