// Somebody's own voice on the radio: the pieces of every sentence, the cutting of a recording, and how it sounds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LINES, SECTIONS, pieces, plain, spoken } from '../src/phrases.js';
import { RATE, alike, cab, dice, even, hiss, match, parts, plainly, radio, run, high, low, snip, unwav, wav, wet } from '../src/voice.js';

const all = () => true, ids = (text, has = all) => pieces(text, has)?.map((p) => p.id), near = (a, b, e, what = '') => assert.ok(Math.abs(a - b) < e, `${what} ${a} is not about ${b}`), loud = (x) => 20 * Math.log10(Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length) + 1e-9);
const ALERT = "TRAFFIC ALERT, COLDBRICKS 1. 2 O'CLOCK, LESS THAN A MILE, NORTHBOUND, 2,500, {BOEING 737|TYPE UNKNOWN}. DESCEND IMMEDIATELY.";

test('every line has a name of its own, one that is a good name for a file', () => {
  assert.equal(new Set(LINES.map((l) => l.id)).size, LINES.length);
  for (const l of LINES) { assert.match(l.id, /^[a-z0-9]+(-[a-z0-9]+)*$/); assert.ok(l.read.length > 1); }
  assert.ok(SECTIONS.every((s) => s.name && s.lines.length));
});

test('a direction and a speed are said digit by digit, an altitude is not', () => {
  for (const [text, said] of [['REDUCE SPEED TO 200.', 'REDUCE SPEED TO TWO ZERO ZERO.'], ['SLOWING TO 200', 'SLOWING TO TWO ZERO ZERO'], ['REDUCE SPEED TO 190.', 'REDUCE SPEED TO ONE NINER ZERO.'], ['FLY HEADING 300', 'FLY HEADING THREE ZERO ZERO'], ['WIND 200 AT 10', 'WIND TWO ZERO ZERO AT ONE ZERO'], ['MAINTAIN 5,800', 'MAINTAIN FIVE THOUSAND EIGHT HUNDRED'], ['MAINTAIN 900', 'MAINTAIN NINER HUNDRED']]) assert.equal(spoken(text), said);
});

test('sentences are put together from the pieces, digit by digit, the last digit going down', () => {
  assert.deepEqual(ids(ALERT), ['traffic-alert', 'coldbricks-one', 'two-oclock', 'less-than-a-mile', 'northbound', 'two-thousand', 'five-hundred', 'boeing-seven-three-seven', 'descend-immediately']);
  assert.deepEqual(ids('COLDBRICKS 1, WIND 010 AT 12, RUNWAY 28 LEFT, CLEARED TO LAND.'), ['coldbricks-one', 'wind', 'zero', 'one', 'zero', 'at', 'one', 'two-end', 'runway', 'two', 'eight', 'left', 'cleared-to-land']);
  assert.deepEqual(pieces('COLDBRICKS 1, GO AROUND.', all).map((p) => p.stop), [1, 2]);
  assert.deepEqual(ids('MAINTAIN 12,900'), ['maintain', 'one', 'two-thousand', 'niner-hundred'], 'one two thousand, as the book wants it');
});

test('what nobody has read is said in simpler words, or not with this voice at all', () => {
  const without = (...gone) => (id) => !gone.includes(id);
  assert.ok(ids(ALERT, without('boeing-seven-three-seven')).includes('type-unknown'));
  assert.equal(ids(ALERT, without('traffic-alert')), undefined);
  assert.equal(pieces('COLDBRICKS 1, {SCHENECTADY TOWER|TOWER}, WIND CALM.', all).map((p) => p.id).join(' '), 'coldbricks-one tower wind-calm');
  assert.ok(ids('FLY HEADING 350', without('zero-end')).includes('zero'), 'without a last one the usual one does');
  assert.equal(plain('X, {SCHENECTADY TOWER|TOWER}, WIND CALM.'), 'X, SCHENECTADY TOWER, WIND CALM.');
  assert.equal(spoken('RUNWAY 19'), 'RUNWAY ONE NINER');
});

/** Somebody who only hums: syllables of 0.17 seconds. */
function hum(lines, { gap = 0.7, seed = 3, noise = 0.002 } = {}) {
  const r = dice(seed), out = [], truth = []; let n = RATE;
  for (const long of lines) { const m = Math.round(long * RATE), f = 110 + 40 * r(); out.push([n, Float32Array.from({ length: m }, (_, i) => 0.3 * Math.sin(2 * Math.PI * f * i / RATE) * (0.55 + 0.45 * Math.cos(2 * Math.PI * i / RATE / 0.17)) * Math.min(1, i / 300, (m - i) / 300) + 0.1 * Math.sin(2 * Math.PI * 7.1 * f * i / RATE))]); truth.push([n, n + m]); n += m + Math.round((gap + 0.4 * r()) * RATE); }
  const x = new Float32Array(n + RATE).map(() => (r() - 0.5) * noise);
  for (const [at, s] of out) s.forEach((v, i) => { x[at + i] += v; });
  return { x, truth };
}

test('it finds where somebody speaks, and nothing in silence', () => {
  const { x, truth } = hum([0.6, 0.9, 0.4, 1.5, 0.3]), found = parts(x, RATE);
  assert.equal(found.length, 5);
  found.forEach(([a, b], i) => { assert.ok(a <= truth[i][0] + 400 && b >= truth[i][1] - 400); near(a / RATE, truth[i][0] / RATE, 0.09); near(b / RATE, truth[i][1] / RATE, 0.12); });
  const hiss = dice(11);
  assert.deepEqual(parts(new Float32Array(RATE * 3).map(() => (hiss() - 0.5) * 0.002), RATE), []);
  const s = snip(x, RATE, found[0]);
  assert.ok(Math.abs(s[0]) < 1e-6 && Math.abs(s.at(-1)) < 1e-3, 'no click at the ends');
});

test('what was heard decides which line is which: said twice, left out, a cough', () => {
  const lines = ['traffic-alert', 'coldbricks-one', 'one-mile', 'two-miles', 'three-miles', 'four-miles', 'one-oclock', 'two-oclock', 'three-oclock'].map((id) => LINES.find((l) => l.id === id)), say = [[0.7, 'Traffic alert.'], [0.9, 'Cold bricks 1.'], [0.3, ''], [0.6, '1 mile'], [0.6, 'two miles'], [0.62, '2 miles.'], [0.6, 'for miles'], [0.7, "One o'clock"], [0.7, "2 o'clock."], [0.7, "3 o'clock."]];
  const { x, truth } = hum(say.map(([s]) => s)), found = parts(x, RATE), m = match(found, lines, RATE, say.map(([, t]) => t));
  assert.equal(found.length, say.length);
  const which = m.map((q) => (q ? truth.findIndex(([a]) => Math.abs(a - q.from) < RATE * 0.1) : null));
  assert.deepEqual(which, [0, 1, 3, 5, null, 6, 7, 8, 9], 'the second "two miles", and no "three miles"');
  assert.ok(m[0].sure > 0.95 && m[5].sure > 0.95);
});

test('without a listener the length of the lines has to do', () => {
  const lines = LINES.filter((l) => l.key).slice(0, 40), { x, truth } = hum(lines.map((l) => 0.17 * Math.max(1, (l.read.match(/[AEIOUY]+/g) ?? []).length) + 0.1)), m = match(parts(x, RATE), lines, RATE);
  assert.ok(m.filter((q, i) => q && Math.abs(q.from - truth[i][0]) < RATE * 0.12).length >= 37);
});

test('the same words, however they are written', () => {
  for (const [a, b] of [['5,000', 'FIVE THOUSAND'], ['Boeing 737', 'BOEING SEVEN THIRTY-SEVEN'], ['cleared RNAV runway', 'CLEARED R-NAV RUNWAY'], ['Niner.', 'NINER'], ['900', 'NINER HUNDRED'], ["12 o'clock", "TWELVE O'CLOCK"], ['Airbus 321', 'AIRBUS THREE TWENTY-ONE']]) assert.equal(plainly(a), plainly(b), `${plainly(a)} ${plainly(b)}`);
  assert.ok(alike('northbound', 'northeastbound') < 0.8 && alike('northbound', 'northbound') === 1);
});

test('like an AM radio: nothing deep, nothing sharp, quiet and loud nearly the same', () => {
  const r = dice(4), x = Float32Array.from({ length: RATE * 2 }, (_, i) => (i < RATE ? 0.5 : 0.05) * (0.6 * Math.sin(2 * Math.PI * 120 * i / RATE) + 0.3 * Math.sin(2 * Math.PI * 700 * i / RATE) + 0.2 * Math.sin(2 * Math.PI * 2100 * i / RATE) + 0.2 * (r() - 0.5))), y = radio(x, RATE);
  assert.ok(Math.max(...y.map(Math.abs)) <= 0.62);
  const band = (s, ...f) => loud(run(Float32Array.from(s), ...f));
  assert.ok(band(y, ...low(180, RATE)) < loud(y) - 22, 'deep'); assert.ok(band(y, ...high(5200, RATE)) < loud(y) - 22, 'sharp');
  assert.ok(loud(y.slice(0, RATE)) - loud(y.slice(RATE + 4800)) < 16 && loud(x.slice(0, RATE)) - loud(x.slice(RATE)) > 19, 'it was 20 dB');
  assert.ok(!wet(x, RATE) && wet(radio(x, RATE), RATE), 'and it notices when somebody else did that already');
});

test('the room behind it: always the same loudness, no words, and it goes around without a click', () => {
  const { x } = hum([0.6, 0.8, 0.5]), room = cab([x], 6, RATE);
  assert.ok(Math.abs(room[0] - room.at(-1)) < 1.5);
  assert.ok(room.every(Number.isFinite) && loud(room) > -12 && loud(room) < 6);
  near(loud(hiss(1, RATE)), 0, 0.1);
  assert.ok(cab([], 4, RATE).every(Number.isFinite));
});

test('files and loudness', () => {
  const { x } = hum([0.5]), { x: y, rate } = unwav(wav(x, RATE));
  assert.equal(rate, RATE);
  assert.ok(x.every((v, i) => Math.abs(v - y[i]) < 1e-4));
  assert.throws(() => unwav(new Uint8Array(100)));
  const a = even(x, RATE), b = even(x.map((v) => v * 0.1), RATE);
  near(loud(a), loud(b), 0.1);
  assert.ok(Math.max(...a.map(Math.abs)) <= 0.9);
});

test('a recording says whether it went through a radio already', () => {
  const x = Float32Array.from({ length: 2400 }, (_, i) => 0.4 * Math.sin(i / 9)), raw = unwav(wav(x, RATE)), done = unwav(wav(x, RATE, true));
  assert.equal(raw.through, false);
  assert.equal(done.through, true);
  assert.equal(done.x.length, x.length);
  assert.ok(done.x.every((v, i) => Math.abs(v - x[i]) < 1e-3));
});
