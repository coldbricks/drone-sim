// The missile: does it get there?
import test from 'node:test';
import assert from 'node:assert/strict';
import { Rocket } from '../src/rocket.js';

const far = (a, b) => Math.hypot(...a.map((x, k) => x - b[k]));
const shoot = (to, more = {}) => new Rocket({ id: 1, p: [0, 100, 0], v: [0, 0, -45], r: 0.09, boom: { reach: 8 }, to, ...more });

test('it gets where it is meant to go, faster than sound', () => {
  for (const to of [[0, 60, -30], [0, 5, -800], [300, 400, -2500], [40, 100, 600], [0, 100, 90]]) {
    const r = shoot(to);
    let top = 0, was = r.at(), jump = 0;
    while (r.left > 0) { r.step(1 / 90); const p = r.at(); jump = Math.max(jump, far(p, was)); was = p; top = Math.max(top, Math.hypot(...r.way())); }
    assert.ok(far(r.at(), to) < 7.5, `${far(r.at(), to).toFixed(1)} m off ${to}`);
    assert.ok(r.due, 'it goes off there');
    assert.ok(jump < 8 && top < 700);
    if (to[2] === -2500) assert.ok(top > 450 && r.hit < 6.6, `${top.toFixed(0)} m/s, ${r.hit.toFixed(1)} s`);
  }
});

test('it hits a plane that flies across, and one that turns', () => {
  for (const turn of [0, 0.05]) {
    const plane = (t) => (turn ? [900 + 240 / turn * Math.sin(turn * t) - 2000, 900, -3000 + 240 / turn * (1 - Math.cos(turn * t))] : [-1500 + 240 * t, 900, -3000]), r = shoot(plane(5));
    let t = 0;
    while (r.left > 0 && t < 25) { r.step(1 / 60); t += 1 / 60; r.aim(plane(t + Math.max(0, r.left))); }
    assert.ok(far(r.at(), plane(t)) < 6, `${far(r.at(), plane(t)).toFixed(1)} m off after ${t.toFixed(1)} s`);
  }
});

test('nothing there: it goes off by itself after a while', () => {
  const r = shoot([0, 100, -1e6]);
  while (r.left > 0) r.step(0.1);
  assert.ok(r.t > 20 && r.t < 23 && r.due);
});
