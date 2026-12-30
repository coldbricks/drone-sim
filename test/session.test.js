// Google's session is renewed by the clock on the wall, and asked for again when it did not come.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Session } from '../src/session.js';

const MIN = 60000;
function made({ may = () => true, down = () => false } = {}) {
  const s = { t: 0, asked: 0, got: 0, errors: 0 };
  s.session = new Session({ now: () => s.t, renew: async () => { s.asked++; return may(); }, refresh: async () => { if (down()) throw new Error('no network'); s.got++; }, failed: () => { s.errors++; } });
  s.at = async (m) => { s.t = m * MIN; return s.session.check(); };
  return s;
}

test('not before it is time, and then once', async () => {
  const s = made();
  for (const m of [1, 60, 169]) assert.equal(await s.at(m), false);
  assert.equal(s.asked, 0);
  assert.equal(await s.at(171), true);
  assert.equal(await s.at(172), false);
  assert.deepEqual([s.asked, s.got], [1, 1]);
  assert.equal(await s.at(345), true);
});

test('the computer slept for ten hours: the first look asks for a new one, everybody else waits for the same', async () => {
  const s = made();
  s.t = 600 * MIN;
  assert.deepEqual(await Promise.all([s.session.check(), s.session.check(), s.session.check()]), [true, true, true]);
  assert.equal(s.asked, 1);
});

test('no answer: again after a while, more and more patiently', async () => {
  let down = true;
  const s = made({ down: () => down });
  for (let m = 171; m < 181; m++) await s.at(m);
  assert.deepEqual([s.asked, s.errors], [3, 3], 'at 171, 173 and 177');
  down = false;
  for (let m = 181; m < 200; m++) await s.at(m);
  assert.deepEqual([s.asked, s.got], [4, 1]);
});

test('no more map loads this month: it does not keep asking', async () => {
  const s = made({ may: () => false });
  for (let m = 171; m < 191; m++) await s.at(m);
  assert.deepEqual([s.asked, s.got], [2, 0]);
});
