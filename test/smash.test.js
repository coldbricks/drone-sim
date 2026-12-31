// What the physics does on the processor: directions, and what becomes of things nobody looks at anymore. The physics itself is tested on a real graphics card, see smash_in_chrome.py.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Smash, laid, sides } from '../src/smash.js';
import { WGSL } from '../src/smash.wgsl.js';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], near = (a, b, e = 1e-6) => a.every((v, i) => Math.abs(v - b[i]) < e), about = ([x, y, z], a) => { const l = Math.hypot(x, y, z), s = Math.sin(a / 2) / l; return [x * s, y * s, z * s, Math.cos(a / 2)]; };

test('two directions along a surface: square to it and to each other, and they do not jump when a wall or a floor trembles', () => {
  for (let i = 0; i < 500; i++) { const a = 2.4 * i, y = 1 - i / 249.5, r = Math.sqrt(Math.max(0, 1 - y * y)), n = [r * Math.cos(a), y, r * Math.sin(a)], [s, t] = sides(n); assert.ok(Math.abs(dot(s, s) - 1) + Math.abs(dot(t, t) - 1) + Math.abs(dot(s, n)) + Math.abs(dot(t, n)) + Math.abs(dot(s, t)) < 1e-9, String(n)); }
  const e = 1e-4, unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  for (const n of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0], [0.6, 0, 0.8], [0.45, 0.89, 0], [0, 0.89, -0.45], [0.7, 0.71, 0], [0.5, 0.707, 0.5]]) { // walls facing every way, floors, ceilings, roofs
    const base = sides(unit(n));
    for (const d of [[e, 0, 0], [-e, 0, 0], [0, e, 0], [0, -e, 0], [0, 0, e], [0, 0, -e]]) { const [s, t] = sides(unit(n.map((v, i) => v + d[i]))); assert.ok(dot(s, base[0]) > 0.9999 && dot(t, base[1]) > 0.9999, `${n} jumps`); }
  }
  assert.match(WGSL, /select\(vec3f\(0\., n\.z, -n\.y\), vec3f\(n\.z, 0\., -n\.x\), abs\(n\.y\) < \.25\)/, 'the graphics card does the same');
});

/** Blocks and what holds them together, as lift() sees them. b: { s, p, q, v }, joints: pairs, -1 is the ground */
function set(blocks, joints) {
  const p = Smash.pack(blocks.map((b) => ({ mass: 2, made: 2, grip: 0.5, ...b })), joints.map(([a, b]) => ({ a, b, n: [1, 0, 0], la: [[0, 0, 0]], lb: [[0, 0, 0]], pull: 10, shear: 10 }))), hold = new Uint32Array(p.hold.slice(0));
  return { n: p.n, m: p.m, thing: new Float32Array(p.thing), pose: p.pose.slice(), motion: p.motion.slice(), gone: new Uint32Array(p.n), hold };
}
const flat = () => 0, at = (x, i) => [...x.pose.subarray(8 * i, 8 * i + 3)];

test('a car that rolls away and is put aside stays a car: nothing sinks into the road, and nothing comes off', () => {
  for (const v of [1.19, 1.2, 1.21, 14]) for (const q of [[0, 0, 0, 1], about([1, 0, 0], Math.PI / 2)]) {
    const half = q[3] === 1 ? 1 : 0.1, x = set([{ s: [0.2, 2, 0.2], p: [0, half, 0], q, v: [v, 0, 0] }, { s: [0.2, 2, 0.2], p: [0.2, half, 0], q, v: [v, 0, 0] }], [[0, 1]]), was = x.pose.slice(), fell = laid(x, flat);
    assert.ok(!fell.some(Boolean), `${v} m/s: it came apart`);
    assert.ok(near([...x.pose], [...was], 0.021), `${v} m/s: it sank to ${at(x, 0)}`);
  }
});

test('what is in the air comes down: a piece of a house as it is, a single board flat, and what is torn off lies beside what still stands', () => {
  const roof = set([{ s: [2, 0.2, 2], p: [0, 9, 0], v: [0, -5, 0] }, { s: [0.2, 1.4, 2], p: [0.9, 8.2, 0], v: [0, -5, 0] }, { s: [2, 0.2, 2], p: [8, 0.1, 0] }], [[0, 1]]);
  assert.ok(!laid(roof, flat).some(Boolean));
  assert.ok(Math.abs(at(roof, 1)[1] - 0.72) < 1e-5 && Math.abs(at(roof, 0)[1] - 1.52) < 1e-5 && near(at(roof, 2), [8, 0.1, 0]), `${at(roof, 0)} | ${at(roof, 1)}`);
  for (const q of [[0, 0, 0, 1], about([0, 0, 1], 1.1), about([1, 2, 3], 2.5), about([1, 0, 0], Math.PI / 2)]) {
    const board = set([{ s: [0.1, 2.4, 0.3], p: [1, 6, 2], q, v: [1, -7, 0] }], []);
    assert.deepEqual([...laid(board, () => 3)], [1]);
    const [x, y, z, w] = board.pose.subarray(4, 8);
    assert.ok(Math.abs(board.pose[1] - 3.07) < 1e-5 && Math.abs(Math.abs(2 * (x * y + z * w)) - 1) < 1e-5 && Math.abs(Math.hypot(x, y, z, w) - 1) < 1e-5, 'its thin side points up');
  }
  const wall = set([{ s: [1, 2, 0.2], p: [0, 1, 0] }, { s: [1, 2, 0.2], p: [0, 3, 0] }, { s: [0.5, 0.5, 0.5], p: [0, 4.3, 0], v: [3, 0, 0] }], [[0, -1], [1, 0], [2, 1]]);
  assert.deepEqual([...laid(wall, flat)], [0, 0, 1]);
  assert.ok(near(at(wall, 1), [0, 3, 0]) && Math.abs(at(wall, 2)[1] - 0.27) < 1e-5);
  const heap = set([{ s: [1, 0.2, 1], p: [0, 2, 0] }, { s: [1, 0.2, 1], p: [0, 2.2, 0] }, { s: [0.2, 0.2, 0.2], p: [0, 2.4, 0], v: [2, 0, 0] }], [[0, 1], [1, 2]]);
  assert.ok(!laid(heap, flat).some(Boolean) && near(at(heap, 0), [0, 2, 0]), 'it lies on something, and only one end of it rattles');
  const ball = set([{ s: [1, 1, 1], ball: 0.7, p: [0, 20, 0], v: [0, -20, 0] }], []);
  laid(ball, flat);
  assert.ok(Math.abs(at(ball, 0)[1] - 0.72) < 1e-5);
});
