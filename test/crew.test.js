// The radio with more than one on it: who says what, who waits for whom, and what cannot wait.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Radio } from '../src/radio.js';
import { tokens } from '../src/phrases.js';

const at = (o = {}) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : () => at()) });
/** A radio whose sound nobody hears, with a clock somebody else turns. */
function radio() {
  const starts = [], param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime(v) { this.goes = v; }, cancelScheduledValues() {} });
  const node = (o = {}) => { const n = { gain: param(), frequency: param(), connect: (x) => x, start(t) { starts.push([t, n.buffer?.duration]); }, stop() {}, ...o }; return n; };
  const ctx = { state: 'running', currentTime: 100, createGain: () => { const g = node(); ctx.gains.push(g); return g; }, createBufferSource: () => node(), createBiquadFilter: () => node(), createBuffer: (c, n, r) => ({ duration: n / r, getChannelData: () => new Float32Array(Math.min(n, 48000)), copyToChannel() {} }), gains: [] };
  const ears = { on: true, ctx, all: {}, click() {} }, r = new Radio(ears);
  return { r, ears, ctx, starts };
}
/** A store in which every word is a third of a second long. */
const store = (list) => { let n = 0; return { rate: 12000, said: list.map((t) => { const c = tokens(t).flatMap(() => { const a = n; n += 4000; return [a, n, 0, 0]; }); return { t, c }; }) }; };
const get = async (a, b) => new Int16Array(b - a).buffer, SWA = { call: 'SWA38', say: 'SOUTHWEST THIRTY-EIGHT', short: 'SOUTHWEST THIRTY-EIGHT' }, DAL = { call: 'DAL618', say: 'DELTA SIX EIGHTEEN', short: 'DELTA SIX EIGHTEEN' };
const settle = () => new Promise((ok) => setTimeout(ok, 5));

test('a pilot has a voice, always the same, and it is one that can say the callsign', async () => {
  const { r, ctx } = radio();
  r.store(store(['SOUTHWEST THIRTY-EIGHT, TURN LEFT HEADING ONE ZERO ZERO.', 'COLDBRICKS ONE, GO AROUND.', 'TRAFFIC ALERT, COLDBRICKS ONE.']), get);
  r.join('pilot-1', store(['LEFT HEADING ONE ZERO ZERO, DELTA SIX EIGHTEEN.']), get);
  r.join('pilot-2', store(['LEFT HEADING ONE ZERO ZERO, SOUTHWEST THIRTY-EIGHT.']), get);
  assert.equal(r.crew, 2);
  assert.ok(r.can('LEFT HEADING 100, SOUTHWEST THIRTY-EIGHT.', SWA) && r.can('LEFT HEADING 100, DELTA SIX EIGHTEEN.', DAL));
  assert.ok(!r.can('RIGHT HEADING 100, SOUTHWEST THIRTY-EIGHT.', SWA) && !r.can('GOING AROUND, DELTA SIX EIGHTEEN.', DAL));
  assert.ok(r.can('SOUTHWEST THIRTY-EIGHT, TURN LEFT HEADING 100.') && !r.can('SOUTHWEST THIRTY-EIGHT, CLIMB.'));
  const long = r.chat('SOUTHWEST THIRTY-EIGHT, TURN LEFT HEADING 100.');
  assert.ok(long > 2.5 && long < 4, `${long}`);
  await settle();
  assert.ok(r.taken && r.talking);
  assert.equal(r.chat('LEFT HEADING 100, SOUTHWEST THIRTY-EIGHT.', SWA), null, 'not two at once');
  ctx.currentTime += long + 0.5;
  assert.ok(!r.taken && r.chat('LEFT HEADING 100, SOUTHWEST THIRTY-EIGHT.', SWA) > 2);
});

test('the one who can say it best has the seat, of several the newest, and the helicopter of the news has somebody of its own', () => {
  const { r } = radio(), SKY = { call: 'SKY1', say: 'SKY ONE', short: 'SKY ONE' };
  r.store(store(['SKY ONE, ROGER.']), get);
  r.join('pilot-3', store(['SOUTHWEST THIRTY-EIGHT, ROGER.', 'SKY ONE, ROGER.', 'DELTA, SIX, EIGHTEEN.']), get);
  r.join('pilot-12', store(['SOUTHWEST THIRTY-EIGHT, ROGER.', 'DELTA SIX EIGHTEEN, ROGER.']), get);
  r.join('pilot-7', store(['SOUTHWEST THIRTY-EIGHT, ROGER.']), get);
  assert.equal(r.seat(SWA), 'pilot-12', 'three can say it, and that one was made last');
  assert.equal(r.seat(DAL), 'pilot-12');
  assert.equal(r.seat({ call: 'UAL52', say: 'UNITED FIFTY-TWO', short: 'UNITED FIFTY-TWO' }), null);
  assert.equal(r.seat(SKY), null, 'nobody else speaks for it');
  assert.equal(r.chat('SKY ONE, ROGER.', SKY), null);
  r.join('sky', store(['SKY ONE, ROGER.', 'SOUTHWEST THIRTY-EIGHT, ROGER.']), get);
  assert.equal(r.seat(SKY), 'sky');
  assert.equal(r.seat(SWA), 'pilot-12', 'and it flies nothing else');
  assert.ok(r.chat('SKY ONE, ROGER.', SKY) > 0.5);
});

test('what is for the drone waits until the others are done, except when it cannot wait', async () => {
  const { r, ctx } = radio();
  r.store(store(['SOUTHWEST THIRTY-EIGHT, TURN LEFT HEADING ONE ZERO ZERO.', 'COLDBRICKS ONE, GO AROUND.', 'COLDBRICKS ONE, CONTACT TOWER.', 'TRAFFIC ALERT, COLDBRICKS ONE.']), get);
  r.chat('SOUTHWEST THIRTY-EIGHT, TURN LEFT HEADING 100.');
  await settle();
  const other = ctx.gains.find((g) => Math.abs(g.gain.value - 0.62 * 0.72) < 1e-6), before = ctx.gains.length;
  assert.ok(other, 'the others are a bit quieter');
  assert.equal(r.say('COLDBRICKS 1, CONTACT TOWER.'), true);
  await settle();
  assert.equal(ctx.gains.length, before, 'it is not said yet');
  const { r: r2, ctx: c2 } = radio();
  r2.store(store(['SOUTHWEST THIRTY-EIGHT, TURN LEFT HEADING ONE ZERO ZERO.', 'COLDBRICKS ONE, GO AROUND.']), get);
  r2.chat('SOUTHWEST THIRTY-EIGHT, TURN LEFT HEADING 100.');
  await settle();
  const o2 = c2.gains.find((g) => Math.abs(g.gain.value - 0.62 * 0.72) < 1e-6), n2 = c2.gains.length;
  assert.equal(r2.say('COLDBRICKS 1, GO AROUND.'), true);
  await settle();
  assert.equal(o2.gain.goes, 0, 'the other one is cut off');
  assert.ok(c2.gains.length > n2 && c2.gains[n2].gain.value === 0.62, 'and the drone hears it right away');
});

test('without the sound on, or without a voice, nobody hears anything and the traffic goes on', () => {
  const { r, ears } = radio();
  assert.equal(r.chat('SOUTHWEST THIRTY-EIGHT, TURN LEFT HEADING 100.'), null);
  r.store(store(['COLDBRICKS ONE, GO AROUND.']), get);
  const warn = console.warn; console.warn = () => {};
  try { assert.equal(r.chat('SOUTHWEST THIRTY-EIGHT, TURN LEFT HEADING 100.'), null); } finally { console.warn = warn; }
  assert.equal(r.can('GOOD DAY.', SWA), true, 'the computer reads it when there are no pilots at all');
  ears.on = false;
  assert.equal(r.chat('COLDBRICKS ONE, GO AROUND.'), null);
});

test('one switch: everybody, only what is for the drone, or nobody at all, and whoever speaks right then stops', async () => {
  const lines = ['SOUTHWEST THIRTY-EIGHT, TURN LEFT HEADING ONE ZERO ZERO.', 'COLDBRICKS ONE, CONTACT TOWER.'], OTHER = 'SOUTHWEST THIRTY-EIGHT, TURN LEFT HEADING 100.', OWN = 'COLDBRICKS 1, CONTACT TOWER.', loud = (g) => Math.abs(g.gain.value - 0.62 * 0.72) < 1e-6 || g.gain.value === 0.62;
  for (const [who, others, own] of [['all', true, true], ['mine', false, true], ['off', false, false]]) {
    const a = radio(), b = radio();
    a.r.store(store(lines), get); b.r.store(store(lines), get);
    a.r.tune(who); b.r.tune(who);
    assert.equal(a.r.chat(OTHER) !== null, others, who);
    assert.equal(b.r.say(OWN), own, who);
    await settle();
    assert.deepEqual([a.ctx.gains.some(loud), b.ctx.gains.some(loud)], [others, own], who);
  }
  const { r, ctx } = radio(); // in the middle of a sentence
  r.store(store(lines), get);
  r.chat(OTHER);
  await settle();
  const g = ctx.gains.find(loud);
  r.tune('mine');
  assert.equal(g.gain.goes, 0, 'the others stop');
  ctx.currentTime += 0.2;
  assert.ok(!r.taken && r.say(OWN), 'and it is quiet');
  await settle();
  const h = ctx.gains.filter(loud).at(-1);
  r.tune('mine');
  assert.equal(h.gain.goes, undefined, 'what is for the drone goes on');
  r.tune('off');
  assert.equal(h.gain.goes, 0);
  const late = radio(); // its sound was still on its way
  late.r.store(store(lines), get);
  assert.ok(late.r.chat(OTHER) !== null);
  late.r.tune('off');
  await settle();
  assert.ok(!late.ctx.gains.some(loud) && !late.r.taken, 'nobody says anything after that');
});
