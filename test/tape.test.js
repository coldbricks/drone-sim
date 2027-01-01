import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Tape } from '../src/tape.js';

const N = 32768, blank = () => { const p = new Float32Array(8 * N); for (let i = 0; i < N; i++) p.set([0, -5000, 0, 1, 0, 0, 0, 1], 8 * i); return p; };
const thing = (p, i, x, y, z, w = 0, q = [0, 0, 0, 1]) => p.set([x, y, z, w, ...q], 8 * i);
const step = (pose, time, more = {}) => ({ time, pose, n: 400, down: 0, awake: true, hits: new Float32Array(0), single: [], bangs: [], ...more });
/** Some things that fall, k steps of 1/60 s. */
function falls(tape, k, { from = 0, things = 100, last = true } = {}) {
  const pose = blank(), all = [];
  for (let i = 200; i < 200 + things; i++) thing(pose, i, i, 50, 0);
  tape.clear(pose);
  for (let s = 1; s <= k; s++) {
    for (let i = 200; i < 200 + things; i += 2) thing(pose, i, i, 50 - 0.5 * 9.81 * (s / 60) ** 2, 0.1 * s, 0, [0, Math.sin(s / 90), 0, Math.cos(s / 90)]);
    tape.add(step(pose, from + s / 60, { awake: !last || s < k }));
    all.push(pose.slice());
  }
  return all;
}
const same = (a, b, eps = 1e-3) => { for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > eps) return false; return true; };

test('a tape gives back every step, and only keeps what moved', () => {
  const tape = new Tape(), all = falls(tape, 40), pose = tape.start.slice();
  assert.equal(tape.length, 40);
  assert.equal(tape.frames[10].which.length, 50); // every other one stands still
  for (let k = 0; k < 40; k++) { tape.apply(pose, k); assert.ok(same(pose, all[k]), `step ${k}`); }
  assert.ok(tape.bytes < 40 * (50 * 24 + 400));
});

test('what turns or breaks counts as moved, too', () => {
  const tape = new Tape(), pose = blank();
  thing(pose, 300, 1, 2, 3);
  tape.clear(pose);
  thing(pose, 300, 1, 2, 3, 0.25);
  tape.add(step(pose, 0.1));
  thing(pose, 300, 1, 2, 3, 0.25, [0.1, 0, 0, 0.995]);
  tape.add(step(pose, 0.2));
  tape.add(step(pose, 0.3));
  assert.deepEqual(tape.frames.map((f) => f.which.length), [1, 1, 0]);
  const p = tape.start.slice();
  tape.apply(p, 0);
  assert.ok(Math.abs(p[8 * 300 + 3] - 0.25) < 1e-4);
});

test('steps that are too fine go together, and no hit gets lost', () => {
  const tape = new Tape(), pose = blank();
  tape.clear(pose);
  for (let s = 1; s <= 20; s++) { thing(pose, 200, s, 0, 0); tape.add(step(pose, s / 120, { hits: Float32Array.of(s, 0, 0, 1e3, 1, 5, 200) })); }
  assert.ok(tape.length >= 9 && tape.length <= 11, `${tape.length} frames`);
  const seen = tape.frames.flatMap((f) => [...f.hits].filter((_, i) => i % 7 === 0));
  assert.deepEqual(seen, seen.map((_, i) => i + 1));
  assert.ok(seen.length >= 19);
});

test('when it is full the oldest goes, and the rest is still right', () => {
  const tape = new Tape(60 * (50 * 24 + 200)), all = falls(tape, 200), pose = tape.start.slice();
  assert.ok(tape.length < 80 && tape.length > 40, `${tape.length}`);
  assert.equal(tape.gone + tape.length, 200);
  assert.ok(same(pose, all[tape.gone - 1]));
  for (let k = 0; k < tape.length; k++) tape.apply(pose, k);
  assert.ok(same(pose, all[199]));
  assert.ok(tape.bytes <= 60 * (50 * 24 + 200));
  assert.equal(tape.takes.length, 1);
  assert.ok(tape.takes[0].from >= tape.from - 0.1);
});

test('what is thrown is a take of its own, until it is quiet', () => {
  const tape = new Tape(), pose = blank();
  tape.clear(pose);
  tape.take('36 TONS', 0);
  for (let s = 1; s <= 60; s++) { thing(pose, 200, s, 0, 0); tape.add(step(pose, s / 60, { awake: s < 60 })); }
  tape.take('METEOR', 1);
  for (let s = 61; s <= 90; s++) { thing(pose, 200, s, 0, 0); tape.add(step(pose, s / 60)); }
  assert.deepEqual(tape.takes.map((t) => [t.name, t.from, t.to]), [['36 TONS', 0, 1], ['METEOR', 1, Infinity]]);
  assert.equal(tape.at(0.5), 29);
  assert.equal(tape.at(-1), -1);
  assert.equal(tape.at(99), 89);
});

test('something begins without a throw: the way there is kept', () => {
  const tape = new Tape(), pose = blank();
  tape.clear(pose);
  for (let w = 0; w < 300; w++) tape.track(5, 100 + w / 60, [w, 0, 0], false); // five seconds of flying while nothing falls
  for (let s = 1; s <= 30; s++) { thing(pose, 200, s, 0, 0); tape.track(5 + s / 60, 105 + s / 60, [299 + s, 0, 0], true); tape.add(step(pose, 5 + s / 60)); }
  const [take] = tape.takes;
  assert.ok(take.lead > 2 && take.lead < 2.3, `${take.lead}`);
  const at = (t) => tape.where(t, take)[1];
  assert.ok(Math.abs(at(take.from - 1) - 239) < 1.5, `${at(take.from - 1)}`);
  assert.ok(Math.abs(at(5.25) - 314) < 1.5, `${at(5.25)}`);
});

test('buildings: what comes later stands there from the beginning, unless its room was taken', () => {
  const tape = new Tape(), a = { kind: 'a' }, b = { kind: 'b' }, c = { kind: 'c' }, pose = blank(), go = (n) => { for (let i = 0; i < n; i++) tape.add(step(pose, tape.to + 1 / 60 + 1e-6)); };
  tape.clear(pose);
  tape.put(a, 200, 50, null, null, { slot: 1 });
  go(10);
  tape.put(b, 250, 50, null, null, { slot: 2 });
  go(10);
  tape.drop(a);
  tape.put(c, 200, 40, null, null, { slot: 1 });
  go(10);
  const who = (k) => tape.stage(k).map((x) => x.item.kind).sort().join('');
  assert.equal(who(0), 'ab');
  assert.equal(who(15), 'ab');
  assert.equal(who(20), 'bc');
  assert.equal(who(29), 'bc');
});

test('it finds the moment of the hit', () => {
  const tape = new Tape(), pose = blank(), hit = (x, e) => Float32Array.of(x, 2, 3, e, 1, 5, 200);
  tape.clear(pose);
  tape.take('BALL', 0);
  for (let s = 1; s <= 240; s++) { thing(pose, 200, s, 0, 0); tape.add(step(pose, s / 60, { hits: s === 20 ? hit(1, 200) : s >= 90 && s < 120 ? hit(7, 3e5) : new Float32Array(0), down: s >= 91 ? Math.min(30, s - 90) : 0, awake: s < 240 })); }
  const about = tape.about(tape.takes[0]);
  assert.ok(Math.abs(about.hit - 1.5) < 0.05, `${about.hit}`);
  assert.deepEqual(about.at.map(Math.round), [7, 2, 3]);
  assert.ok(about.calm > 2 && about.calm < 4, `${about.calm}`);
});

test('a soft hit is one, too: something fell, and it was where it knocked most', () => {
  const tape = new Tape(), pose = blank(), hit = (x, e) => Float32Array.of(x, 2, 3, e, 1, 5, 200);
  tape.clear(pose);
  tape.take('BALL', 0);
  for (let s = 1; s <= 240; s++) { thing(pose, 200, s, 0, 0); tape.add(step(pose, s / 60, { hits: s >= 90 && s < 120 ? hit(s < 95 ? 7 : 9, s < 95 ? 9e3 : 4e3) : new Float32Array(0), down: s >= 91 ? Math.min(30, s - 90) : 0, awake: s < 240 })); }
  const about = tape.about(tape.takes[0]);
  assert.ok(Math.abs(about.hit - 1.57) < 0.05, `${about.hit}`);
  assert.deepEqual(about.at.map(Math.round), [7, 2, 3]);
});

test('what flew by itself is on the tape with its whole way, so a replay can fly it once more', () => {
  const t = new Tape(8), arm = { name: 'BOMB' };
  t.flew(10, { id: 4, t: 2.5, p: [0, 100, 0], v: [3, -1, 0], r: 0.4, arm });
  t.flew(11, { id: 9, torch: 4, t: 1, p: [1, 50, 1], v: [0, -9, 0], r: 2.5, arm });
  t.flew(12, { id: 5, t: 0.01, p: [0, 0, 0], v: [0, 0, 0], r: 0.1, arm }); // that one never really flew
  assert.deepEqual(t.flights.map(({ from, to, torch }) => [from, to, torch]), [[7.5, 10, 4], [10, 11, 4]]); // torch: whose fire it is, also after the physics gave it back under another number
  const p = [5, 5, 5];
  t.flew(20, { id: 6, t: 1, p, v: [0, 0, 0], r: 1, arm });
  p[0] = 99;
  assert.equal(t.flights.at(-1).p[0], 5);
  for (let k = 0; k < 900; k++) t.flew(30 + k, { id: k, t: 1, p: [0, 0, 0], v: [0, 0, 0], r: 1, arm });
  assert.ok(t.flights.length <= 400 && t.flights.at(-1).to === 929);
  t.clear();
  assert.equal(t.flights.length, 0, 'a new tape begins without them');
});
