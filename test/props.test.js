// What stands along the streets: the pieces of each thing, and what happens when one of them is hit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECES, kit, weight } from '../src/kit.js';
import { PROPS, heads2, pictureOf } from '../src/props.js';
import { SHAPES, beside, meets, push, struck } from '../src/curb.js';
import { NAMES, shades } from '../src/stands.js';

const near = (a, b, e, what = '') => assert.ok(Math.abs(a - b) < e, `${what} ${a} is not about ${b}`);

test('every one stands on the ground, is as high as it says, and no wider at the foot', () => {
  for (const [name, p] of Object.entries(PROPS)) {
    const all = kit((k) => p.build(k, true))(), low = Math.min(...all.map((b) => b.p[1] - b.s[1] / 2)), high = Math.max(...all.map((b) => b.p[1] + b.s[1] / 2)), foot = all.filter((b) => b.p[1] - b.s[1] / 2 < 0.5);
    near(low, 0, 0.02, name); near(high, p.tall, 0.12, name);
    assert.ok(foot.every((b) => Math.min(Math.abs(b.p[0]) - b.s[0] / 2, Math.abs(b.p[2]) - b.s[2] / 2) <= p.wide), `${name} reaches farther out than ${p.wide} m`);
    assert.ok(all.length <= PIECES && all.every((b) => b.s.every((v) => v > 0.005)), name);
    assert.ok(p.price > 0 && p.far > 100 && all.reduce((n, b) => n + weight(b), 0) > 5, name);
  }
});

test('what falls out of it is only there when somebody breaks it', () => {
  for (const name of ['mailbox', 'bin', 'cart', 'dumpster', 'letterbox']) assert.ok(kit((k) => PROPS[name].build(k))().length > kit((k) => PROPS[name].build(k, true))().length, name);
});

test('the wires of all power poles fit together, and only the lamps have a light', () => {
  const poles = Object.entries(PROPS).filter(([, p]) => p.wires);
  assert.deepEqual(poles.map(([n]) => n), ['pole', 'pole2', 'pole3']);
  for (const [name, p] of poles) { assert.equal(p.wires, PROPS.pole.wires); assert.ok(p.sparks, name); for (const [, y] of p.wires) assert.ok(y > 5.5 && y < p.tall + 0.2, 'trucks have to fit below'); }
  for (const [name, p] of Object.entries(PROPS)) if (p.lamp) { const [x, y, z, r] = p.lamp; assert.ok(y > 2.5 && y < p.tall && Math.hypot(x, z) < 3 && r > 3, name); }
});

test('the lights on the arm of a signal hang over the road, left of the pole', () => {
  for (const [name, n] of [['signal', 2], ['signal2', 3]]) { const x = heads2(PROPS[name].arm, n); assert.equal(x.length, n); assert.ok(x.every((v) => v < -1 && v > -PROPS[name].arm - 0.1), name); }
  assert.equal(pictureOf('stop'), 'street'); assert.equal(pictureOf('hydrant'), 'hydrant');
});

test('how far a spot is from one of them, also when it is turned', () => {
  const t = { name: 'pole2', x: 10, y: 2, z: -4, turn: Math.PI / 2 }, [u, v] = PROPS.pole2.lamp; // turned to the left: what was to its left is now behind it
  assert.equal(beside(t, 10, 5, -4), 0);
  near(beside(t, 10 + 1.17, 4, -4), 1, 0.01);
  assert.equal(beside(t, 10, 2 + v + 0.08, -4 - u), 0, 'there is its lamp');
  assert.ok(beside(t, 10, 2 + v, -4 + u) > 1.5, 'and nothing on the other side');
});

test('somebody who is about to hit it is seen in time, whoever passes by is not', () => {
  const t = { name: 'hydrant', x: 0, y: 0, z: 0, turn: 0 }, ball = (p, v, r = 0.4) => ({ p, v, r });
  assert.ok(meets(ball([-6, 0.6, 0], [20, 1, 0]), t) < 0.35);
  assert.equal(meets(ball([-6, 0.6, 4], [20, 1, 0]), t), null);
  assert.equal(meets(ball([-6, 0.6, 0], [-20, 1, 0]), t), null, 'it flies away from it');
  assert.equal(meets(ball([-60, 0.6, 0], [20, 1, 0]), t), null, 'not yet');
  assert.ok(meets(ball([0, 1.2, 0], [0, 0, 0]), t) === 0, 'it lies on it');
  assert.ok(meets(ball([0, 5, 0], [0, -10, 0]), t) > 0.1, 'from above');
  assert.equal(meets(ball([-6, 30, 0], [20, 0, 0]), t), null, 'high above it');
});

test('a blast throws light things farther than heavy ones, and away from it', () => {
  const blast = { p: [0, 0.5, 0], reach: 10, out: 25 }, at = (name, x) => push({ name, x, y: 0, z: 0, turn: 0 }, blast);
  const sign = at('stop', 8), hydrant = at('hydrant', 8), board = at('billboard', 8);
  assert.ok(sign.v[0] > 15 && sign.v[0] > 4 * hydrant.v[0] && hydrant.v[0] > board.v[0]);
  assert.ok(sign.w[2] < 0, 'it topples away from there');
  assert.ok(at('stop', 15) && !at('billboard', 15) && !at('stop', 30));
});

test('a few boxes that throw nearly the same shadow', () => {
  for (const name of NAMES) {
    const few = shades(name), all = SHAPES[name].boxes, top = (l) => Math.max(...l.map(([h, m]) => (h[1] ? h[1] + m[1] : 0)));
    assert.equal(few.length, 5);
    assert.ok(few.flat(2).every(Number.isFinite), name);
    near(top(few), top(all), 0.3, name);
  }
});

test('whoever points at a post means the post', () => {
  const t = { name: 'cobra', x: 10, y: 5, z: -20, turn: 0.7 }, eye = [10, 9, 30], to = (x, y, z) => { const d = [x - eye[0], y - eye[1], z - eye[2]], l = Math.hypot(...d); return d.map((v) => v / l); };
  near(struck(t, eye, to(10, 9, -20)), 50, 0.6, 'the pole, straight ahead');
  near(struck(t, eye, to(10.2, 9, -20)), 50, 0.6, 'and a hand beside it, for it is thin from here');
  assert.equal(struck(t, eye, to(12, 9, -20)), Infinity, 'two meters beside it is the house behind');
  assert.equal(struck(t, eye, to(10, 9, -20), 30), Infinity, 'something else is closer');
  assert.equal(struck(t, eye, to(10, 9, 80)), Infinity, 'it is behind whoever looks');
  const car = { name: 'shelter', x: 0, y: 0, z: 0, turn: 0 }, wide = SHAPES.shelter.boxes.length; assert.ok(wide > 1 && struck(car, [0, 30, 0], [0, -1, 0]) < 28, 'from above it is the roof');
});
