import test from 'node:test';
import assert from 'node:assert/strict';
import { EDGE, FLOW, fit, hush, splice } from '../src/splice.js';

const RATE = 12000, n = (s) => Math.round(s * RATE);
/** A voice that just hums: from and to are where the piece is in it, and around it the hum goes on, as in a sentence. */
const hum = (long, { hz = 120, loud = 0.3, off = 0 } = {}) => { const x = Float32Array.from({ length: n(long + 2 * EDGE) }, (_, i) => loud * (Math.sin(2 * Math.PI * hz * (i + off) / RATE) + 0.4 * Math.sin(4 * Math.PI * hz * (i + off) / RATE))); return { x, from: n(EDGE), to: n(EDGE + long) }; };
const power = (x, a, b) => Math.sqrt(x.subarray(n(a), n(b)).reduce((s, v) => s + v * v, 0) / (n(b) - n(a)));

test('two pieces in the middle of a phrase go over into each other without a hole and without a step', () => {
  for (const off of [0, 17, 41, 77]) {
    const { x, said } = splice([{ ...hum(0.4), stop: 0 }, { ...hum(0.5, { off }), stop: 2 }], RATE), whole = power(x, 0.1, 0.35);
    assert.equal(said.length, 1, 'one breath');
    for (let t = 0.3; t < 0.5; t += 0.005) assert.ok(power(x, t, t + 0.012) > 0.5 * whole, `quiet at ${t.toFixed(3)} s with ${off}`);
    let most = 0, usual = 0;
    for (let i = n(0.05); i < n(0.8); i++) { const d = Math.abs(x[i] - x[i - 1]); most = Math.max(most, d); if (i < n(0.3)) usual = Math.max(usual, d); }
    assert.ok(most < 1.5 * usual, `it jumps by ${most.toFixed(3)}, a voice by ${usual.toFixed(3)}`);
  }
});

test('the second one is moved to where its wave goes on', () => {
  const a = hum(0.4), b = hum(0.4, { off: 30 }), [d, how] = fit(a.x, a.to, b.x, b.from, n(0.008), n(0.007));
  assert.ok(how > 0.95, `${how}`);
  const phase = (i) => ((i * 120 / RATE) % 1 + 1) % 1, gap = Math.abs(phase(a.to) - phase(b.from + d + 30));
  assert.ok(Math.min(gap, 1 - gap) < 0.03);
});

test('a comma and the end of a sentence are heard', () => {
  const { x, said } = splice([{ ...hum(0.3), stop: 1 }, { ...hum(0.3), stop: 2 }, { ...hum(0.3), stop: 2 }], RATE);
  assert.equal(said.length, 3);
  const gaps = said.slice(1).map(([from], k) => from - said[k][1]);
  assert.ok(Math.abs(gaps[0] - FLOW[1]) < 0.03 && Math.abs(gaps[1] - FLOW[2]) < 0.03, `${gaps}`);
  assert.ok(power(x, said[1][1] + 0.08, said[2][0] - 0.05) < 1e-3, 'in between it is quiet');
});

test('nobody shouts one word and whispers the next, and it begins and ends softly', () => {
  const { x, said } = splice([{ ...hum(0.4, { loud: 0.12 }), stop: 0 }, { ...hum(0.4, { loud: 0.3 }), stop: 0 }, { ...hum(0.4, { loud: 0.3 }), stop: 2 }], RATE);
  const [a, b] = [power(x, 0.1, 0.3), power(x, 0.95, 1.1)];
  assert.ok(b / a < 1.9, `${(b / a).toFixed(2)} times as loud`);
  assert.ok(Math.abs(x[0]) < 0.01 && Math.abs(x.at(-1)) < 0.01);
  assert.ok(said[0][0] < 0.04);
});

test('a P right after the key goes down does not bang', () => {
  const x = Float32Array.from({ length: n(1) }, (_, i) => 0.2 * Math.sin(2 * Math.PI * 130 * i / RATE)); // the voice
  for (let i = n(0.01); i < n(0.02); i++) x[i] = 0.95 * (i % 2 ? 1 : -1);
  hush(x, RATE);
  assert.ok(power(x, 0.01, 0.02) < 0.35, `${power(x, 0.01, 0.02)}`);
  assert.ok(Math.abs(power(x, 0.3, 0.8) - 0.2 / Math.SQRT2) < 0.005, 'the voice stays as it is');
});

test('one word alone, and nothing at all', () => {
  assert.ok(splice([{ ...hum(0.2), stop: 2 }], RATE).x.length > n(0.2));
  assert.equal(splice([], RATE).said.length, 0);
});
