import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Flown, LONGEST, Program, angles, direct, pace, stand, straight } from '../src/shots.js';

const G = 9.81, far = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
/** A ball that is thrown from 60 m away at the wall of a house. */
const throwIt = (more = {}) => {
  const eye = [60, 22, 5], spot = [6, 3, 1], fly = 1.7, v = [0, 1, 2].map((k) => (spot[k] - eye[k]) / fly + (k === 1 ? G * fly / 2 : 0));
  return { from: 10, lead: 2, hit: 10 + fly, calm: 18, spot, mid: [0, 3, 0], size: 9, tall: 7, eye, floor: () => 0, free: () => true, hero: (t) => { const s = Math.max(0, Math.min(fly, t - 10)); return [eye[0] + v[0] * s, eye[1] + v[1] * s - G * s * s / 2, eye[2] + v[2] * s]; }, ...more };
};

test('time goes slowly around the hit and never stands still or runs backward', () => {
  for (let t = 0; t < 10; t += 0.01) { const p = pace(t, 5); assert.ok(p > 0.1 && p <= 1.0001); }
  assert.equal(pace(1, 5), 1);
  assert.ok(pace(5.2, 5) < 0.2);
  assert.ok(pace(8, 5) > 0.99);
  assert.equal(pace(3, null), 1);
});

test('the film of a throw: along with it, slowly from the side, from above, and short enough for Google', () => {
  const o = throwIt(), p = direct(o);
  assert.equal(p.parts.length, 3);
  assert.ok(p.long > 8 && p.long < LONGEST, `${p.long}`);
  assert.ok(p.at(0).t < 10 && p.at(p.long).t > 17);
  const s = p.parts[1].begin; // the hit comes twice
  assert.ok(p.at(s + 0.01).t < o.hit && p.at(s - 0.01).t > o.hit);
});

test('within a shot the camera moves softly and looks where something happens', () => {
  const o = throwIt(), p = direct(o);
  let was = null;
  for (let s = 0; s < p.long; s += 1 / 60) {
    const c = p.at(s);
    for (const v of [...c.eye, ...c.look, c.fov, c.t]) assert.ok(Number.isFinite(v));
    if (was?.part === c.part) { assert.ok(far(c.eye, was.eye) < 1.2, `the eye jumps ${far(c.eye, was.eye)} m at ${s}`); assert.ok(far(c.look, was.look) < 1.6, `it looks somewhere else at ${s}`); assert.ok(c.t >= was.t); }
    assert.ok(c.eye[1] > 1, `under the ground at ${s}`);
    was = c;
  }
});

test('the one that flies along stays behind the ball and out of the house', () => {
  const o = throwIt(), { along } = angles(o);
  for (let t = o.from; t < o.hit + 1; t += 0.01) assert.ok(far(along(t, 0).eye, o.spot) > 9, `${t}: ${far(along(t, 0).eye, o.spot)}`);
  assert.ok(far(along(o.hit - 0.5, 0).eye, o.hero(o.hit - 0.5)) < 14);
});

test('a camera does not stand behind something, and not in a hill', () => {
  const wall = (eye) => !(eye[0] > 3 && Math.abs(eye[2]) < 25), s = stand({ look: [0, 2, 0], far: 20, high: 1.7, want: 0, floor: () => 0, free: wall });
  assert.ok(wall(s.eye));
  const hill = stand({ look: [0, 2, 0], far: 20, high: 1.7, want: 0, floor: (x) => (x > 0 ? 12 : 0), free: () => true });
  assert.ok(hill.eye[1] >= (hill.eye[0] > 0 ? 12 : 0) + 1.6);
  const none = stand({ look: [0, 2, 0], far: 20, high: 1.7, want: 0, floor: () => null, free: () => false });
  assert.ok(none.eye[1] > 10); // then from high up
});

test('what it is all about is on the side of the house the camera stands on', () => {
  const house = (eye, p) => !(eye[2] > 0 && p[2] < 0), at = (o) => stand({ look: [0, 2, 0], far: 30, high: 1.7, want: Math.PI / 2, floor: () => 0, free: () => true, sweep: 24, ...o });
  assert.ok(at({}).eye[2] > 25, 'where one wanted it');
  const s = at({ hit: [0, 2, -6], sees: house });
  assert.ok(s.eye[2] < 0, `${s.eye}`);
  const a = angles(throwIt({ spot: [0, 3, -6], sees: house })), [e1, e2] = [a.street(12, 0).eye, a.above(14, 0).eye];
  assert.ok(e1[2] <= 0 && e2[2] <= 0, `${e1} ${e2}`);
});

test('a meteor is seen from the street, a bomb from far enough away', () => {
  const m = angles(throwIt({ meteor: true, boom: 26, hero: (t) => { const s = Math.max(0, 11.7 - t); return [6 + 60 * s, 3 + 140 * s, 1]; } }));
  const c = m.along(10.5, 0);
  assert.ok(c.eye[1] < 5 && c.look[1] > 100);
  assert.ok(far(m.street(12, 0).eye, [6, 3, 1]) > 50);
});

test('an earthquake has no hit: all of it from above', () => {
  const p = direct(throwIt({ hit: null, hero: null }));
  assert.equal(p.parts.length, 1);
  assert.ok(p.long > 5);
  assert.ok(p.at(1).eye[1] > 10);
});

test('all in one go from one camera, and the second a moment is shown in', () => {
  const o = throwIt(), { street } = angles(o), p = straight(o, street);
  assert.equal(p.parts.length, 1);
  assert.ok(Math.abs(p.at(p.when(o.hit)).t - o.hit) < 0.02);
  assert.ok(p.long > 9);
});

test('what was flown by hand runs evenly again and stops after half a minute', () => {
  const list = [];
  let s = 0;
  for (let i = 0; i < 4000; i++) { s += i % 7 ? 0.004 : 0.03; list.push([100 + s, 5 + 0.2 * s, s, 2, 0, 0, 0, 0, 50]); }
  const f = new Flown(list);
  assert.equal(f.long, LONGEST);
  for (const x of [0, 0.5, 7.123, 20]) { assert.ok(Math.abs(f.at(x).t - (5 + 0.2 * (x + list[0][0] - 100))) < 1e-6); assert.ok(Math.abs(f.at(x).eye[0] - (x + list[0][0] - 100)) < 1e-6); }
});

test('a program never gets longer than it may', () => {
  const p = new Program([{ from: 0, to: 100, pace: () => 0.1, cam: () => ({}) }, { from: 0, to: 5, pace: () => 1, cam: () => ({}) }], 10);
  assert.ok(Math.abs(p.long - 10) < 0.02);
  assert.equal(p.parts.length, 1);
});

test('the one that follows a star stays beside it, softly, and out of walls', () => {
  const fly = 1.6, at = (t) => { const s = Math.max(0, Math.min(fly, t - 12)); return [3 + 8 * s, 1 + 9 * s - G * s * s / 2 + (s >= fly ? 0.05 * Math.sin(t * 40) : 0), 2 * s]; }, star = { name: 'THE FRIDGE DOOR', far: 13, high: 4, fast: 12, out: true, from: 12.2, to: 13.7, at };
  const wall = (eye) => eye[2] < 3, o = throwIt({ star, free: (a) => wall(a) }), { star: cam } = angles(o), p = direct(o, angles(o));
  assert.deepEqual(p.parts.map((x) => x.what), ['along', 'street', 'star', 'above']);
  assert.ok(p.long <= LONGEST + 0.01);
  let was = null;
  for (let t = 12; t < 14.4; t += 1 / 120) { const c = cam(t); assert.ok(wall(c.eye), `behind the wall at ${t}`); assert.ok(far(c.eye, at(t)) > 3 && far(c.eye, at(t)) < 9); if (was) assert.ok(far(c.eye, was) < 0.2, `${far(c.eye, was)}`); was = c.eye; }
});

test('a camera would rather not have a roof in the foreground', () => {
  const look = [0, 3, 0], also = [[5, 1, 0], [-5, 1, 0]], hidden = (eye, p) => !(p[1] === 1 && eye[0] > 0), s = stand({ look, far: 30, high: 10, want: 0, floor: () => 0, free: hidden, also });
  assert.ok(s.eye[0] <= 0.1, `${s.eye}`);
});

test('a camera on the street stays there: not on the roof next door, free all the way it goes, and softly over what is in the way', () => {
  const look = [0, 3, 0], roof = (x, z) => x > 8 && z > -14 && z < 14, floor = (x, z) => (roof(x, z) ? 5 : 0), free = (eye, p) => { for (let k = 0.02; k < 1; k += 0.02) { const q = eye.map((v, i) => v + (p[i] - v) * k); if (roof(q[0], q[2]) && q[1] < 4.9) return false; } return true; };
  const s = stand({ look, far: 24, high: 1.7, want: 0, floor, free, foot: 0, sweep: 24 });
  for (const k of [0, 0.5, 1]) { const a = s.angle + s.way * 24 * k * Math.PI / 180, x = s.far * Math.cos(a), z = s.far * Math.sin(a); assert.ok(!roof(x, z), `on the roof at ${k}`); assert.ok(free([x, 1.7, z], look), `cannot see it at ${k}`); }
  const wall = (x, z) => (Math.abs(Math.atan2(z, x)) < 0.05 ? 4 : 0), o = throwIt({ floor: wall }), { above, street } = angles(o);
  for (const cam of [street, above]) { let was = null, fast = 0; for (let t = 0; t < 30; t += 1 / 60) { const { eye } = cam(12, t); if (was) fast = Math.max(fast, Math.abs(eye[1] - was) * 60); was = eye[1]; } assert.ok(fast < 9, `jumps with ${fast} m/s`); }
});
