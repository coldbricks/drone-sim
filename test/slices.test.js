// Long work on the side while somebody flies in a headset: it gets what a picture leaves over, and when a house was hit some of every picture.
import assert from 'node:assert/strict';
import test from 'node:test';

let clock = 0;
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock }, configurable: true });
const { byHand, give, rest } = await import('../src/slices.js');

/** Somebody with a lot to do, a millisecond at a time. Returns how much of it is done after so many pictures, each with so many milliseconds left at its end. */
async function done(pictures, left, haste) {
  let n = 0, on = true;
  const work = (async () => { while (on) { const r = rest(); if (r) await r; clock++; n++; } })();
  for (let k = 0; k < pictures; k++) { clock += 10; give(left, haste); await new Promise(setImmediate); }
  const got = n;
  on = false;
  give(9, true);
  await work;
  return got;
}

byHand(true);

test('a picture with nothing left: now and then a little, so nobody waits forever', async () => {
  const n = await done(60, -3, false);
  assert.ok(n >= 18 && n <= 24, `${n}`);
});

test('a house was hit: some of every picture, even when nothing is left of it', async () => {
  const n = await done(60, -3, true);
  assert.ok(n >= 176 && n <= 194, `${n}`);
});

test('a picture with a lot of time left: somebody in a hurry gets most of it, all the others get a bit', async () => {
  const calm = await done(60, 20, false), hasty = await done(60, 20, true);
  assert.ok(calm >= 176 && calm <= 194, `${calm}`);
  assert.ok(hasty >= 530 && hasty <= 556, `${hasty}`);
});
