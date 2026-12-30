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
