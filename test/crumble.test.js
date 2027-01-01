// A house that has to fall without the physics.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stood } from '../src/aside.js';
import { crumble, falling } from '../src/crumble.js';
import { MADE } from '../src/kit.js';

/** A box: four walls and floors. */
function box(w, d, floors, [wall, slab] = [MADE.brick, MADE.wood]) {
  const list = [], put = (p, s, m) => list.push([...s, m, ...p, 0, 0, 0, 0, 1, 0, 0, 0, 0]);
  for (let f = 0; f < floors; f++) {
    const y = 3 * f;
    for (let x = 0.5; x < w; x++) for (let z = 0.5; z < d; z++) put([x - w / 2, y + 0.1, z - d / 2], [1, 0.2, 1], slab);
    for (let k = 0; k < 4; k++) for (let x = 0.5; x < w; x++) for (const z of [-d / 2, d / 2]) put([x - w / 2, y + 0.55 + 0.7 * k, z], [1, 0.7, 0.3], k === 2 && x % 3 < 1 ? MADE.glass : wall);
    for (let k = 0; k < 4; k++) for (let z = 0.5; z < d; z++) for (const x of [-w / 2, w / 2]) put([x, y + 0.55 + 0.7 * k, z - d / 2], [0.3, 0.7, 1], wall);
  }
  return Float32Array.from(list.flat());
}
const falls = (look, blows, floor = () => 10) => { const base = stood(look, [100, 10, -50], 0.6); return { base, ...crumble({ look, base, blows, floor, seed: 7 }) }; };
const concrete = [MADE.concrete, MADE.concrete];

test('a bomb in it brings a row house down', () => {
  const look = box(8, 12, 3), n = look.length / 16, { base, pose, down } = falls(look, [{ p: [100, 14, -50], reach: 10 }]);
  assert.ok(down > 0.8 * n, `${down} of ${n}`);
  let top = -Infinity, sum = 0, still = 0;
  for (let i = 0; i < n; i++) { const o = 8 * i; assert.ok([...pose.subarray(o, o + 8)].every(Number.isFinite)); if (pose[o + 1] < -4000) continue; assert.ok(pose[o + 1] > 9.9, 'nothing lies under the ground'); assert.ok(Math.abs(Math.hypot(...pose.subarray(o + 4, o + 8)) - 1) < 1e-3); top = Math.max(top, pose[o + 1]); sum += pose[o + 1] - 10; still++; }
  assert.ok(top < 17 && sum / still < 2.2, `a heap: ${top - 10} m high, ${sum / still} in the middle`);
  assert.notDeepEqual(pose, base);
});

test('one bomb only leaves a hole in a tower, and what is far from it stands', () => {
  const look = box(24, 24, 24, concrete), n = look.length / 16, { base, pose, down } = falls(look, [{ p: [112, 40, -50], reach: 10 }]);
  assert.ok(down > 60 && down < 0.3 * n, `${down} of ${n}`);
  for (let i = 0; i < n; i++) { const o = 8 * i; if (Math.hypot(base[o] - 112, base[o + 1] - 40, base[o + 2] + 50) > 24) assert.equal(pose[o + 1], base[o + 1]); }
});

test('several of them on one floor bring all of it down', () => {
  const look = box(24, 24, 24, concrete), n = look.length / 16, { pose, down, wait, how } = falls(look, [[-8, -8], [8, -8], [-8, 8], [8, 8], [0, 0]].map(([x, z]) => ({ p: [100 + x, 28, -50 + z], reach: 17 })));
  assert.ok(down > 0.97 * n, `${down} of ${n}`);
  let top = -Infinity;
  for (let o = 0; o < pose.length; o += 8) top = Math.max(top, pose[o + 1]);
  assert.ok(top < 10 + 26, `72 m of it are a heap of ${(top - 10).toFixed(1)}`);
  assert.ok(Math.max(...wait) < 4 && how.every(Boolean) === (down === n));
});

test('something far away does nothing to it', () => {
  const { base, pose, down } = falls(box(8, 12, 3), [{ p: [140, 12, -50], reach: 9 }]);
  assert.equal(down, 0);
  assert.deepEqual(pose, base);
});

test('the heap lies on the slope that is there', () => {
  const look = box(8, 12, 2), slope = (x) => 10 + 0.2 * (x - 100), { pose, down } = falls(look, [{ p: [100, 12, -50], reach: 12 }], slope);
  assert.ok(down > 100);
  for (let o = 0; o < pose.length; o += 8) if (pose[o + 1] > -4000) assert.ok(pose[o + 1] > slope(pose[o]) - 0.45, `${pose[o + 1]} at ${pose[o]}`);
});

test('the next blow finds everything where it lies', () => {
  const look = box(24, 24, 12, concrete), a = { p: [110, 20, -50], reach: 9 }, one = falls(look, [a]), two = falls(look, [a, { p: [90, 34, -50], reach: 9 }]);
  assert.ok(two.down > one.down + 40);
  let same = 0, all = 0;
  one.how.forEach((h, i) => { if (h) { all++; assert.ok(two.how[i], 'nothing goes back up'); if (Math.hypot(...[0, 2].map((k) => one.pose[8 * i + k] - two.pose[8 * i + k])) < 0.01) same++; } });
  assert.ok(same > 0.8 * all, `${same} of ${all} lie where they lay`);
});

test('it takes as long as a fall takes, and ends where it lies', () => {
  const look = box(24, 24, 24, concrete), { base, pose, how, wait, tip } = falls(look, [[-8, -8], [8, -8], [-8, 8], [8, 8], [0, 0]].map(([x, z]) => ({ p: [100 + x, 28, -50 + z], reach: 17 }))), now = new Float32Array(pose.length), one = { from: base, to: pose, how, wait, tip };
  assert.ok(falling(one, 0, now));
  for (let o = 0; o < now.length; o++) assert.ok(Math.abs(now[o] - base[o]) < 1e-4, 'at first it stands');
  let t = 0, top = [], was = Infinity;
  while (falling(one, t, now)) { t += 0.05; let y = -Infinity; for (let o = 0; o < now.length; o += 8) { assert.ok(Number.isFinite(now[o + 1])); y = Math.max(y, now[o + 1]); } if (t > 0.6) { assert.ok(y < was + 2); was = y; } top.push(y); }
  assert.ok(t > 3.5 && t < 7, `${t.toFixed(1)} s for 72 m`);
  assert.deepEqual(now, pose);
});
