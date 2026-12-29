import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FURNITURE } from '../src/house.js';
import { GOODS, Kit, PIECES } from '../src/kit.js';
import { star } from '../src/stars.js';
import { Tape } from '../src/tape.js';

const N = 32768;
/** A room with these things in it, and some of their pieces that fly: { thing, piece, v }. */
function room(things, flying) {
  const k = new Kit();
  for (const [i, what] of things.entries()) FURNITURE(k, what, [4 * i, 0, 0], 0, () => 0.5);
  const all = k.list, n = all.length, looks = new Float32Array(16 * n), base = new Float32Array(8 * n), pose = new Float32Array(8 * N), tape = new Tape();
  for (let i = 0; i < N; i++) pose.set([0, -5000, 0, 1, 0, 0, 0, 1], 8 * i);
  all.forEach((b, i) => { looks[16 * i + 13] = 1024 * (b.style ?? 0); base.set([...b.p, 0, 0, 0, 0, 1], 8 * i); pose.set([...b.p, 0, 0, 0, 0, 1], 8 * (200 + i)); });
  tape.clear();
  tape.put({ kind: 'room' }, 200, n, looks, base, { slot: 0 });
  tape.take('BOMB', 0);
  const list = flying.map(({ thing, piece, v }) => ({ v, i: 200 + all.findIndex((b) => b.style === PIECES * (GOODS.indexOf(thing) + 1) + piece) }));
  for (let s = 1; s <= 150; s++) {
    const t = s / 60;
    for (const { v, i } of list) { const b = all[i - 200].p; pose.set([b[0] + v[0] * Math.min(t, 1.8), Math.max(0.1, b[1] + v[1] * t - 4.905 * t * t), b[2] + v[2] * Math.min(t, 1.8)], 8 * i); }
    tape.add({ time: t, pose, n: 200 + n, down: 0, awake: s < 150, hits: [], single: [], bang: null });
  }
  return tape;
}

test('the toilet bowl beats a chair leg that flew farther', () => {
  const tape = room(['toilet', 'chair', 'sofa'], [{ thing: 'toilet', piece: 1, v: [7, 8, 0] }, { thing: 'chair', piece: 3, v: [12, 6, 0] }]), s = star(tape, tape.takes[0]);
  assert.equal(s.name, 'THE TOILET BOWL');
  assert.ok(Math.abs(s.far - 12.6) < 0.3, `${s.far}`);
  assert.ok(s.fast > 9 && s.fast < 16, `${s.fast}`);
  assert.ok(s.from > 0.1 && s.from < 0.5 && s.to > 1.5 && s.to < 2);
  assert.ok(Math.abs(s.at(1)[0] - tape.cast[0].base[8 * 1] - 7) < 0.2);
});

test('one that never leaves the house has little chance against one that does', () => {
  const tape = room(['toilet', 'chair'], [{ thing: 'toilet', piece: 1, v: [5, 1, 0] }, { thing: 'chair', piece: 0, v: [0, 5, 9] }]);
  Object.assign(tape.cast[0].item, { at: [2, 0, 0], size: 12, tall: 9 });
  const s = star(tape, tape.takes[0]);
  assert.equal(s.name, 'A CHAIR');
  assert.ok(s.out);
});

test('nothing flew, nobody is a star', () => {
  const tape = room(['fridge', 'bed'], [{ thing: 'fridge', piece: 1, v: [1, 1, 0] }]);
  assert.equal(star(tape, tape.takes[0]), null);
});

test('every piece of all furniture has a name', () => {
  for (const what of ['sofa', 'bed', 'chair', 'shelf', 'fridge', 'bath', 'toilet', 'tv', 'dresser', 'desk', 'kitchen', 'table']) {
    const k = new Kit();
    FURNITURE(k, what, [0, 0, 0], 0, () => 0.5);
    for (const [i, b] of k.list.entries()) if (b.style) { const kind = GOODS[Math.floor(b.style / PIECES) - 1], tape = room([what], [{ thing: kind, piece: b.style % PIECES, v: [9, 6, 3] }]), s = star(tape, tape.takes[0]); assert.ok(s?.name?.length > 3, `${what} ${i}`); }
  }
});
