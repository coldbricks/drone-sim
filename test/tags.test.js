import test from 'node:test';
import assert from 'node:assert/strict';
import { Places, feet, lines } from '../src/tags.js';
import { walls } from '../src/walls.js';
import { nose, painted, wheels } from '../src/planes.js';

const FOOT = 0.3048, KNOT = 0.514444, plane = (more) => ({ hex: 'a1', call: 'SWA1234', type: 'B738', speed: 272 * KNOT, rate: 0, squawk: '4321', baro: null, trouble: false, down: false, at: { h: 5830 * FOOT - 32 }, ...more });

test('next to a plane stands what a controller wants to know', () => {
  assert.deepEqual(lines(plane(), { sea: -32 }).map((l) => l.text), ['SWA1234', '058 27 B738']);
  assert.equal(lines(plane({ rate: -5 }), { sea: -32 })[1].text, '058↓27 B738');
  assert.equal(lines(plane({ baro: 35000 * FOOT, at: { h: 36400 * FOOT }, speed: 455 * KNOT }), { sea: -32 })[1].text, '350 46 B738', 'high up everybody counts by the same pressure');
  assert.equal(lines(plane({ call: null, squawk: '1200', type: null }))[0].text, 'VFR');
  assert.equal(lines(plane({ down: true, at: { h: null }, speed: 0 }))[1].text, 'GND 00 B738');
  const bad = lines(plane({ trouble: true, squawk: '7700' }));
  assert.deepEqual([bad[0].text, bad[0].bad, bad[1].text], ['EMERGENCY', true, 'SWA1234']);
});

test('and in plain words for everybody else', () => {
  assert.deepEqual(lines(plane(), { style: 'plain', sea: -32, far: 7800 }).map((l) => l.text), ['SWA1234', '5,800 FT · 272 KT', 'BOEING 737 · 4.2 NM']);
  assert.equal(lines(plane({ down: true, at: { h: null }, speed: 0 }), { style: 'plain' })[1].text, 'ON THE GROUND');
  assert.equal(Math.round(feet(plane({ at: { h: 1000 } }), 40)), 3150);
});

test('no two of them lie on top of each other, and they stay where they were', () => {
  const at = [[0, 0], [2, 0.5], [-1, 1], [3, -1], [0.5, -2]], places = new Places(), make = () => at.map(([x, y], i) => ({ id: i, x, y, w: 7, h: 2 })), a = places.put(make(), 2);
  for (const p of a) for (const q of a) if (p !== q) assert.ok(Math.min(p.x0 + 7, q.x0 + 7) - Math.max(p.x0, q.x0) <= 1e-9 || Math.min(p.y0 + 2, q.y0 + 2) - Math.max(p.y0, q.y0) <= 1e-9, `${p.id} and ${q.id}`);
  at.forEach((p) => { p[0] += 0.05; });
  assert.deepEqual(places.put(make(), 2).map((p) => p.i), a.map((p) => p.i));
});

test('an airspace becomes walls with a floor and a ceiling', () => {
  const ring = [[-73.9, 42.7], [-73.7, 42.7], [-73.7, 42.8], [-73.9, 42.8], [-73.9, 42.7]], shelf = walls({ shapes: [[ring]], low: 518, high: 1310, ground: false });
  assert.equal(shelf.index.length / 3, 4 * 2 + 2 * 2, 'four walls, a floor and a ceiling');
  assert.deepEqual([Math.min(...shelf.at.filter((_, i) => i % 3 === 2)), Math.max(...shelf.at.filter((_, i) => i % 3 === 2))], [518, 1310]);
  const down = walls({ shapes: [[ring]], low: 0, high: 1310, ground: true });
  assert.equal(down.index.length / 3, 4 * 2 + 2, 'what stands on the ground has no floor');
  assert.equal(walls({ shapes: [[ring]], low: 0, high: null, ground: true }).index.length / 3, 8, 'and what has no end no ceiling');
  const hole = [[-73.82, 42.74], [-73.82, 42.76], [-73.78, 42.76], [-73.78, 42.74], [-73.82, 42.74]], with1 = walls({ shapes: [[ring, hole]], low: 518, high: 1310, ground: false });
  assert.equal(with1.index.length / 3, 8 * 2 + 2 * 8, 'a hole has walls, too, and is open above and below');
});

test('planes lie in the air as real ones do', () => {
  assert.ok(nose({ climb: -3, speed: 70 }) > 1.5, 'on the way down to a runway its nose still points up');
  assert.ok(nose({ climb: 0, speed: 230 }) < 3);
  assert.equal(nose({ climb: 0, speed: 5, down: true }), 0);
  assert.ok(wheels({ speed: 75 }, 300) && !wheels({ speed: 75 }, 900) && !wheels({ speed: 130 }, 300) && !wheels({ speed: 75 }, null) && wheels({ down: true, speed: 0 }, null));
  assert.deepEqual([painted(plane()).model, painted(plane()).paint], ['b737', 'swa']);
  assert.equal(painted(plane({ call: 'UAL22' })).paint, null, 'nobody else flies around in the colors of Southwest');
});

test('on the radio every digit is a word, and nine is niner', async () => {
  const { spoken } = await import('../src/radio.js');
  assert.equal(spoken("TRAFFIC ALERT, COLDBRICKS 1. 12 O'CLOCK, 2 MILES, NORTHBOUND, 12,900, BOEING 737."), "TRAFFIC ALERT, COLDBRICKS ONE. TWELVE O'CLOCK, TWO MILES, NORTHBOUND, ONE TWO THOUSAND NINER HUNDRED, BOEING SEVEN THREE SEVEN.");
  assert.equal(spoken('ADVISE YOU CONTACT ALBANY APPROACH AT 555-0149.'), 'ADVISE YOU CONTACT ALBANY APPROACH AT FIVE FIVE FIVE, ZERO ONE FOUR NINER.');
  assert.equal(spoken('CLIMB AND MAINTAIN 3,000'), 'CLIMB AND MAINTAIN THREE THOUSAND');
});

test('who flies for somebody wears that color', async () => {
  const { tail } = await import('../src/traffic.js');
  assert.equal(tail('EDV5123'), tail('DAL1'));
  assert.notEqual(tail('SKIER92'), tail('N123AB'));
  assert.equal(tail('RPA4335'), tail(null), 'Republic flies for three of them');
});

test('a long message from the radio takes two lines in the headset', async () => {
  const { inTwo, wrap } = await import('../src/cabin.js');
  assert.deepEqual(inTwo('LANDED. Push up to take off.'), ['LANDED. Push up to take off.']);
  const two = inTwo('COLDBRICKS 1, POSSIBLE PILOT DEVIATION. ADVISE YOU CONTACT ALBANY APPROACH AT 555-0147.');
  assert.equal(two.length, 2);
  assert.ok(Math.abs(two[0].length - two[1].length) < 14 && two.join(' ').endsWith('AT 555-0147.'));
});

test('every button of the menu is on it, next to the others and not on top of them', async () => {
  const { tiles } = await import('../src/cabin.js'), apart = (a, b) => a.x + a.w <= b.x + 0.01 || b.x + b.w <= a.x + 0.01 || a.y + a.h <= b.y + 0.01 || b.y + b.h <= a.y + 0.01;
  for (const [items, across] of [...[1, 4, 20, 21, 24, 28].map((n) => [Array(n).fill({})]), [[{ wide: 10 }, ...Array(40).fill({}), { wide: 2 }, { wide: 4 }, { wide: 2 }, { wide: 2 }], 10]]) {
    const all = tiles(items, across);
    assert.equal(all.length, items.length);
    for (const t of all) assert.ok(t.x >= 18 && t.y >= 120 && t.x + t.w <= 1382.01 && t.y + t.h <= 942.01 && t.h > 95, JSON.stringify(t));
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => assert.ok(apart(a, b))));
  }
  const keys = tiles([{ wide: 10 }, ...Array(40).fill({})], 10);
  assert.ok(Math.abs(keys[0].w - 1364) < 0.01 && keys[1].y > keys[0].y && keys[10].y === keys[1].y && keys[11].y > keys[10].y, 'one line for what was typed, and ten keys in a row');
});

test('who made the world stands in lines short enough to read, and no word is lost', async () => {
  const { wrap } = await import('../src/cabin.js'), text = 'Google Maps · Google; Airbus; Landsat / Copernicus · What breaks is our own work: outlines © OpenStreetMap contributors and USA Structures · Traffic: roads © OpenStreetMap contributors, counts by the FHWA';
  const all = wrap(text, 96);
  assert.ok(all.length > 1 && all.length < 4 && all.every((l) => l.length <= 96 && !/^·|·$/.test(l)));
  for (const w of text.split(/[ ·]+/)) assert.ok(all.join(' ').includes(w), w);
  assert.deepEqual(wrap(''), []);
});
