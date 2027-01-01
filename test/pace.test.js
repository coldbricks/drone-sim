import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Pace, Timer } from '../src/pace.js';

/** A screen that refreshes that often, and a computer that needs that long for a picture: gives the times pictures came out. */
function run(pace, { refresh, need, seconds, from = 0, busy = () => false }) {
  const out = [];
  let free = from; // when the last picture is done
  for (let t = from; t < from + seconds * 1000; t += refresh) {
    if (free > t + 0.01) continue; // the browser does not ask while it is still at the last one
    if (!pace.due(t)) continue;
    out.push(t);
    const n = need(t);
    free = t + n;
    pace.spent(n * 0.95, t, busy(t));
  }
  return out;
}
const gaps = (list) => list.slice(1).map((t, i) => t - list[i]);

test('fast enough: every refresh gets a picture', () => {
  const p = new Pace(), g = gaps(run(p, { refresh: 1000 / 240, need: () => 2.5, seconds: 4 }));
  assert.equal(p.every, 1);
  assert.ok(Math.max(...g) < 4.2);
});

test('not fast enough for 240: it settles on a steady 120 instead of stumbling', () => {
  const p = new Pace(), out = run(p, { refresh: 1000 / 240, need: (t) => (Math.round(t / 4.1667) % 3 ? 3.2 : 5.6), seconds: 8 }), g = gaps(out.filter((t) => t > 3000));
  assert.equal(p.every, 2);
  assert.ok(Math.max(...g) - Math.min(...g) < 0.1, 'all the same');
});

test('when there is room again it goes back, and when that was too early it waits longer', () => {
  const p = new Pace(), refresh = 1000 / 240, slow = run(p, { refresh, need: () => 6, seconds: 3 });
  assert.ok(gaps(slow).every((g) => Math.abs(g - 2 * refresh) < 0.1), 'a steady 120');
  assert.ok(gaps(run(p, { refresh, need: () => 1.5, seconds: 9, from: 3000 })).at(-1) < 4.2, 'and 240 again');
});

test('physics that does not keep up gets more of the card, but never less than 55 pictures a second', () => {
  const p = new Pace(), refresh = 1000 / 240;
  run(p, { refresh, need: () => 2, seconds: 12, busy: () => true });
  assert.equal(p.every, 4);
  assert.ok(p.hz >= 55);
  const q = new Pace();
  run(q, { refresh: 1000 / 60, need: () => 30, seconds: 6 });
  assert.equal(q.every, 1, 'a screen with 60 has nothing to skip');
});

test('another screen: it notices how often that one refreshes', () => {
  const p = new Pace();
  run(p, { refresh: 1000 / 60, need: () => 3, seconds: 3 });
  assert.ok(Math.abs(p.refresh - 16.67) < 0.1);
  run(p, { refresh: 1000 / 240, need: () => 3, seconds: 3, from: 3000 });
  assert.ok(Math.abs(p.refresh - 4.167) < 0.05);
});

test('something was thrown: the pace gets slower at once, before anything falls, and faster again when all lies still', () => {
  const p = new Pace(), hz = 1000 / 240; let t = 0;
  const run = (sec, card, load) => { for (const end = t + 1000 * sec; t < end; t += hz) if (p.due(t)) p.spent(card, t, false, load); };
  run(2, 3.5, 0);
  assert.equal(p.every, 1);
  run(0.1, 3.5, 0.4);
  assert.ok(p.every >= 2, `${p.every}`);
  run(1.5, 8, 0.48);
  assert.equal(p.every, 4, 'never fewer than 55 a second');
  run(12, 3.5, 0);
  assert.equal(p.every, 1);
});

test('a picture that breaks off does not stop the stopwatch for good', () => {
  let open = null, errors = 0;
  const gl = { getExtension: () => ({ TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 }), createQuery: () => ({ used: false }), beginQuery: (_, q) => { if (open) errors++; else { open = q; q.used = true; } }, endQuery: () => { if (!open) errors++; open = null; }, getQueryParameter: (q, k) => { if (!q.used) { errors++; return null; } return k === 'ready' ? true : 4e6; }, QUERY_RESULT_AVAILABLE: 'ready', QUERY_RESULT: 'ms', getParameter: () => false };
  const t = new Timer(gl);
  t.begin(); t.end();
  assert.equal(t.last, 4);
  t.begin(); // something goes wrong in here, and the end never comes
  for (let k = 0; k < 5; k++) { t.begin(); t.end(); assert.equal(t.last, 4); }
  assert.equal(errors, 0);
});
