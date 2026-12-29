// The screen has to stay on while somebody flies with a controller, and may go off again when nobody does.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AGAIN, Awake, REST } from '../src/awake.js';

const calm = () => new Promise((r) => setImmediate(r));
/** What the browser hands out. drop(): it takes it back by itself, as it does when the page is hidden. */
class Lock extends EventTarget { free = false; release() { this.free = true; this.dispatchEvent(new Event('release')); } drop() { this.release(); } }
function setup(answer = () => new Lock()) { const given = []; return { given, a: new Awake(async () => { const l = answer(); given.push(l); return l; }) }; }

test('nobody at the sticks: the screen is left alone', async () => {
  const { a, given } = setup();
  for (let t = 0; t < 30; t += 0.1) a.tick(t, false);
  await calm();
  assert.equal(given.length, 0);
  assert.equal(a.on, false);
});

test('half an hour of looking for an animal, only with the controller: on all the time, and asked for once', async () => {
  const { a, given } = setup();
  a.tick(0, true); await calm();
  for (let t = 0; t < 1800; t += 0.5) { a.tick(t, t % 240 < 1); assert.ok(a.on, `dark after ${t} s`); }
  assert.equal(given.length, 1);
});

test('the controller was put down: the screen may go off after a while, and is held again at the next touch', async () => {
  const { a, given } = setup();
  a.tick(0, true); await calm();
  a.tick(REST - 1, false); assert.ok(a.on);
  a.tick(REST, false); assert.equal(a.on, false); assert.ok(given[0].free);
  a.tick(REST + 60, false); await calm(); assert.equal(given.length, 1);
  a.tick(REST + 61, true); await calm(); assert.ok(a.on); assert.equal(given.length, 2);
});

test('the browser took it back because the page was hidden: it asks again', async () => {
  const { a, given } = setup();
  a.tick(0, true); await calm();
  given[0].drop(); assert.equal(a.on, false);
  a.tick(AGAIN + 1, false); await calm(); assert.ok(a.on); assert.equal(given.length, 2);
});

test('it is refused, or does not exist: one flies on without it, and it does not ask in every picture', async () => {
  for (const answer of [() => { throw new Error('NotAllowedError'); }, () => undefined]) {
    let asked = 0; const a = new Awake(async () => { asked++; return answer(); });
    for (let t = 0; t < 30; t += 0.1) { a.tick(t, true); if (t % 1 < 0.1) await calm(); }
    assert.equal(a.on, false);
    assert.ok(asked >= 2 && asked <= 4, `${asked}`);
  }
});

test('the headset was taken off: it lets go right away, even if the answer comes later', async () => {
  const { a, given } = setup();
  a.tick(0, true); await calm();
  a.rest(); assert.equal(a.on, false); assert.ok(given[0].free);
  a.tick(AGAIN + 1, true); a.rest(); await calm();
  assert.equal(given.length, 2); assert.equal(a.on, false); assert.ok(given[1].free);
  a.tick(AGAIN + 1.1, true); await calm(); assert.ok(a.on, 'on again: right away');
});
