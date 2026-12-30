// New sentences out of old ones: the longest pieces, cut where somebody takes a breath, with the right melody at the end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Bank } from '../src/bank.js';
import { aloud, tokens } from '../src/phrases.js';
import { NAMES, called } from '../src/traffic.js';

/** A store in which every word is a hundred samples long. loud: words that are loud at their edges. */
function store(list, { bad = [], loud = [] } = {}) {
  let at = 0;
  return new Bank({ rate: 12000, said: list.map((x) => { const [t, w] = Array.isArray(x) ? x : [x], c = tokens(t).flatMap((k) => { const a = at; at += 100; return [a, at, bad.includes(k.w) ? -0.1 : loud.includes(k.w) ? 1 : 0, loud.includes(k.w) ? 1 : 0]; }); at += 50; return { t, c, ...(w && { w }) }; }) });
}
const cut = (b, t) => b.find(t, () => 0)?.map((x) => x.words + ['', ',', '.'][x.stop]);

test('how a controller says it: types in group form, frequencies with a point, the rest digit by digit', () => {
  assert.equal(aloud("2 O'CLOCK, 1 MILE, BOEING 737, 2,500."), "TWO O'CLOCK, ONE MILE, BOEING SEVEN THIRTY-SEVEN, TWO THOUSAND FIVE HUNDRED.");
  assert.equal(aloud('CONTACT KENNEDY TOWER, 119.1.'), 'CONTACT KENNEDY TOWER, ONE ONE NINER POINT ONE.');
  assert.equal(aloud('WIND 290 AT 9, RUNWAY 19 LEFT'), 'WIND TWO NINER ZERO AT NINER, RUNWAY ONE NINER LEFT');
  assert.equal(aloud('FLY HEADING 300, MAINTAIN 300. WIND 100 AT 12.'), 'FLY HEADING THREE ZERO ZERO, MAINTAIN THREE HUNDRED. WIND ONE ZERO ZERO AT ONE TWO.');
  assert.equal(aloud('BOEING 777, AIRBUS A321, EMBRAER 175, KC-135, F-16, A-10, MD-11, CESSNA 152, BEECH 1900'), 'BOEING TRIPLE SEVEN, AIRBUS THREE TWENTY-ONE, EMBRAER ONE SEVENTY-FIVE, K C ONE THIRTY-FIVE, F SIXTEEN, A TEN, M D ELEVEN, CESSNA ONE FIFTY-TWO, BEECH NINETEEN HUNDRED');
  for (const [is, name] of NAMES) assert.doesNotMatch(aloud(name.replace(/\$1/g, '3')), /\d/, `${is} has a number nobody says`);
  assert.equal(called({ type: 'A333' }), 'AIRBUS A330'); assert.equal(called({ type: 'C56X' }), 'CITATION'); assert.equal(called({ type: 'F16' }), 'F-16'); assert.equal(called({ type: 'C172' }), 'SKYHAWK');
});

test('what was said in one go stays in one piece', () => {
  const b = store(['COLDBRICKS ONE, ALBANY TOWER, WIND CALM, RUNWAY ONE, CLEARED TO LAND.', 'COLDBRICKS ONE, GO AROUND.']);
  assert.deepEqual(cut(b, 'COLDBRICKS 1, {ALBANY TOWER|TOWER}, WIND CALM, RUNWAY 1, CLEARED TO LAND.'), ['COLDBRICKS ONE ALBANY TOWER WIND CALM RUNWAY ONE CLEARED TO LAND.']);
  assert.deepEqual(cut(b, 'COLDBRICKS 1, GO AROUND.'), ['COLDBRICKS ONE GO AROUND.']);
});

test('the rest is put together where somebody takes a breath, and the end of a sentence is the end of a sentence', () => {
  const b = store(['TWO THOUSAND, CLIMB IMMEDIATELY.', 'TRAFFIC, TWO THOUSAND.', 'WIND ZERO ONE ZERO AT FIVE, RUNWAY TWO.', 'WIND TWO TWO ZERO AT ONE TWO.']);
  assert.deepEqual(cut(b, 'CLIMB IMMEDIATELY, 2,000.'), ['CLIMB IMMEDIATELY,', 'TWO THOUSAND.']);
  const [, last] = b.find('CLIMB IMMEDIATELY, 2,000.', () => 0), [first] = b.find('2,000, CLIMB IMMEDIATELY.', () => 0);
  assert.ok(last.a > first.b, 'the one that goes down at the end comes from the end of the other sentence');
  assert.deepEqual(cut(b, 'WIND 010 AT 12.'), ['WIND ZERO ONE ZERO', 'AT ONE TWO.']);
});

test('a word nobody has said, or not well enough, is not made up', () => {
  const b = store(['KENNEDY TOWER, GO AROUND.', 'NEWARK TOWER, GO AROUND.'], { bad: ['NEWARK'] });
  assert.equal(b.find('COLDBRICKS 1, GO AROUND.'), null);
  assert.equal(b.find('NEWARK TOWER, GO AROUND.'), null);
  assert.deepEqual(cut(b, '{NEWARK TOWER|TOWER}, GO AROUND.'), ['TOWER GO AROUND.']); // somebody else in the braces can be said
});

test('it does not always sound the same, and stories stay whole', () => {
  const b = store(['GO AROUND.', 'GO AROUND.', 'GO AROUND.', ['COLDBRICKS ONE, SAY NUMBER OF PIECES.', 'crash'], ['COLDBRICKS ONE, IDENT.', 'crash']]), seen = new Set();
  for (let i = 0; i < 60; i++) seen.add(b.find('GO AROUND.')[0].a);
  assert.equal(seen.size, 3);
  assert.equal(b.moments.get('crash').length, 2);
  assert.equal(b.size, 5);
  assert.equal(b.find('SAY NUMBER OF PIECES.'), null, 'a joke is no place to take words from');
  const [m] = b.moments.get('crash');
  assert.equal(m.b - m.a, 600);
});

test('every tower of the FAA list can be written and said', () => {
  const all = JSON.parse(readFileSync(new URL('../web/towers.json', import.meta.url)));
  assert.ok(Object.keys(all).length > 500);
  assert.deepEqual(all.JFK.slice(0, 4), ['KENNEDY', 'NEW YORK', '119.1', '125.7']);
  assert.deepEqual([all.ALB[6], all.ISP[6], all.SWF[6]], ['BOSTON', 'NEW YORK', 'NEW YORK'], 'the Center that is responsible, and that is not always the one with the nearest antenna');
  assert.deepEqual(all.DCA.slice(0, 3), ['WASHINGTON', 'POTOMAC', '119.1']);
  for (const [id, [tower, room, a, b]] of Object.entries(all)) {
    assert.match(id, /^[A-Z0-9]{3,4}$/);
    assert.match(tower, /^[A-Z' -]+$/, id);
    assert.match(room, /^[A-Z' -]*$/, id);
    for (const f of [a, b]) assert.match(f, /^(1[1-3]\d\.\d{1,3})?$/, id);
  }
});
