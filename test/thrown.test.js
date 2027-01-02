import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AIR, at, drops, toward, way } from '../src/fall.js';
import { GAP, Thrown } from '../src/thrown.js';
import { WGSL } from '../src/smash.wgsl.js';
import { fly } from './fly.js';

const far = (a, b) => Math.hypot(...a.map((x, k) => x - b[k]));

test('what is thrown gets where it was thrown, also in the physics, and also from very high up', () => {
  for (const [from, to, t] of [[[0, 30, 0], [40, 0, -20], 1.2], [[0, 1200, 0], [60, 0, 10], 15], [[0, 140, 0], [900, -5, -1430], 12.8], [[0, 3000, 0], [5, 0, 5], 27]]) {
    const v = toward(from, to, t);
    assert.ok(far(at(from, v, t), to) < 1e-6);
    assert.ok(far(fly(from, v, t), to) < 0.05 * t + 0.1, `${fly(from, v, t).map(Math.round)} instead of ${to}`);
  }
  assert.ok(WGSL.includes(`t.drag + ${AIR}`), 'the physics has the same air');
});

test('how long something falls', () => {
  for (const [h, up] of [[1200, 0], [1200, -34], [30, 12], [3000, 20], [0.5, 0]]) {
    const t = drops(h, up);
    assert.ok(Math.abs(at([0, h, 0], [0, up, 0], t)[1]) < 1e-6 * h + 1e-6, `${h} ${up}: ${at([0, h, 0], [0, up, 0], t)}`);
    assert.ok(way([0, up, 0], t)[1] < 0);
  }
  assert.equal(drops(0, 0), 0);
  assert.equal(drops(0, -40), 0);
  assert.equal(drops(-5, 1), 0, 'it never gets up there');
});

test('it leaves at once, and stands still right before it hits as long as something is not ready', () => {
  const to = [30, 0, 0], shot = new Thrown({ p: [0, 20, 0], v: toward([0, 20, 0], to, 1), hit: 1, r: 0.5 });
  let last = Infinity;
  for (let k = 0; k < 600; k++) { shot.step(1 / 120); const d = far(shot.at(), to); assert.ok(d <= last + 1e-9); last = d; }
  assert.ok(shot.waits);
  assert.ok(last > GAP * 0.8 && last < GAP + 1.2, `it stands ${last} m away`);
  shot.ready = true;
  for (let k = 0; k < 120 && shot.left > 0; k++) shot.step(1 / 120);
  assert.ok(shot.left <= 0 && far(shot.at(), to) < 0.7);
});

test('out of the sky it stands just as close, and not hundreds of meters up', () => {
  const to = [0, 0, 0], t = drops(1200, 0), shot = new Thrown({ p: [0, 1200, 0], v: [0, 0, 0], hit: t, r: 0.5 });
  for (let k = 0; k < 120 * 30; k++) shot.step(1 / 120);
  assert.ok(shot.waits && far(shot.at(), to) < GAP + 6, `${shot.at()}`);
});

test('on its way it can go for another spot, and is there when it would have been anyway', () => {
  const shot = new Thrown({ p: [0, 400, 0], v: [5, 0, 0], hit: drops(400), r: 0.5 });
  for (let k = 0; k < 300; k++) shot.step(1 / 120);
  const left = shot.left, here = shot.at();
  shot.aim([80, 3, 12]);
  assert.ok(far(shot.at(), here) < 1e-9 && Math.abs(shot.left - left) < 1e-9);
  assert.ok(far(shot.at(shot.hit), [80, 3, 12]) < 1e-6);
});

test('thrown away with nothing to hit it just goes on', () => {
  const shot = new Thrown({ p: [0, 50, 0], v: [30, 0, 0] });
  for (let k = 0; k < 240; k++) shot.step(1 / 120);
  assert.ok(!shot.waits && Math.abs(shot.t - 2) < 1e-9);
});

test('what blows up never waits for anybody', () => {
  const to = [30, 0, 0], shot = new Thrown({ p: [0, 20, 0], v: toward([0, 20, 0], to, 1), hit: 1, r: 0.42, boom: { reach: 10 } });
  let t = 0, last = shot.at();
  while (!shot.due && t < 5) { assert.ok(!shot.waits); shot.step(1 / 120); t += 1 / 120; const now = shot.at(); assert.ok(shot.due || far(now, last) > 0.1, 'it never slows down'); last = now; }
  assert.ok(Math.abs(t - 1) < 0.02 && far(last, to) < 1e-6, `there after ${t} s, at ${last}`);
  shot.step(1);
  assert.ok(far(shot.at(), to) < 1e-6, 'and not in the ground');
  shot.off = { p: to };
  assert.ok(!shot.due, 'once is enough');
  const ready = new Thrown({ p: [0, 20, 0], v: [30, 0, 0], hit: 0.1, boom: { reach: 10 } });
  ready.ready = true;
  ready.step(0.2);
  assert.ok(!ready.due, 'the physics has it');
});

test('what waits somewhere until it goes off is still there when it does', () => { // a bunker buster lies in the cellar for as long as its way down through the building takes, and everything that is thrown falls
  const lies = [12, -40.1, 7];
  for (const long of [0.12, 0.55, 1.6]) {
    const shot = new Thrown({ id: 1, since: 0, p: lies, v: toward(lies, lies, long), hit: long, r: 0.15, arm: {}, small: true });
    shot.at(shot.hit).forEach((v, k) => assert.ok(Math.abs(v - lies[k]) < 0.02, `${long} s: ${v}`));
    for (let t = 0; t <= long; t += 0.05) assert.ok(shot.at(t)[1] >= lies[1] - 0.02, 'never under the floor');
  }
});
