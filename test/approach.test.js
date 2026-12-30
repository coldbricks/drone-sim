import test from 'node:test';
import assert from 'node:assert/strict';
import { plain } from '../src/phrases.js';
import { Approach, Final, MINIMUMS, OFF, best, ends, runway, three } from '../src/approach.js';
import { declination } from '../src/magnet.js';
import { RADIO, away } from '../src/sky.js';

test('a compass points where NOAA says it does', () => {
  for (const [year, km, lat, lon, want] of [[2025, 28, 89, -121, -99.77], [2025, 18, 0, 21, 1.29], [2025.5, 44, 33, -118, 11.10], [2026, 82, -64, 87, -81.74], [2026.5, 12, -79, 115, -137.58], [2027, 44, -43, -111, 24.31], [2027.5, 60, 27, 65, 1.85], [2028, 86, -85, -79, 41.09], [2028.5, 39, -65, -88, 29.45], [2029, 95, -70, 42, -55.06], [2029.5, 31, 13, -132, 9.04], [2029.5, 77, -18, 138, 4.45]]) {
    const d = declination(lat, lon, km * 1000, year);
    assert.ok(Math.abs(d - want) < 0.0051, `${lat} ${lon} ${year}: ${d.toFixed(3)} instead of ${want}`);
  }
});

const FOOT = 0.3048, field = { id: 'XYZ', name: 'Some Field', at: [-90, 40], high: 100, pad: false, private: false, runways: [{ name: ['01', '19'], ends: [[-90, 40], [-90, 40.0234]], wide: 45 }, { name: ['10', '28'], ends: [[-90.004, 40.01], [-89.982, 40.01]], wide: 45 }] };
const small = { ...field, id: 'ABC', at: [-90, 40.01], private: true };

test('both ends of a runway, and the one that is into the wind', () => {
  const list = ends(field);
  assert.deepEqual(list.map((r) => r.name), ['01', '19', '10', '28']);
  assert.ok(Math.abs(list[0].course) < 0.01 && Math.abs(list[1].course - 180) < 0.01 && Math.abs(list[0].long - 2596) < 5);
  const here = { lat: 40.02, lon: -90.01 };
  assert.equal(best([small, field], here, { from: 190, wind: 8 }).name, '19');
  assert.equal(best([field], here, { from: 280, wind: 9 }).name, '28');
  assert.equal(best([field], here, { from: 280, wind: 9 }).field.id, 'XYZ');
  assert.equal(best([field], here).long, list[0].long);
  assert.equal(best([small], here), null);
  assert.deepEqual([runway('01'), runway('19L'), runway('28R'), three(0), three(4.4), three(359.8)], ['1', '19 LEFT', '28 RIGHT', '360', '004', '360']);
});

test('where the first part of a runway is not for landing, one lands behind it', () => {
  RADIO[field.id] = ['SOME', '', '', '', '', '', '', '', '', '', '01:300'];
  try {
    const [one, other] = ends(field), whole = 2596;
    assert.ok(Math.abs(away({ lon: one.pavement[0], lat: one.pavement[1] }, { lon: one.from[0], lat: one.from[1] })[1] - 300) < 3 && Math.abs(one.long - whole + 300) < 5, JSON.stringify(one));
    assert.deepEqual([other.from, other.pavement], [field.runways[0].ends[1], field.runways[0].ends[1]]);
    assert.ok(new Approach(one).begin(40).miles > 1, 'and one can still begin there');
  } finally { delete RADIO[field.id]; }
});

test('the needles say what they have to', () => {
  const a = new Approach(ends(field)[0]), on = (out, side, up) => a.at({ ...a.spot(out, side), msl: 100 + up });
  const mile = on(1852, 0, a.high(1852) - 100);
  assert.ok(Math.abs(mile.loc) < 0.01 && Math.abs(mile.gs) < 0.01 && Math.abs(mile.miles - 1) < 0.002, JSON.stringify(mile));
  assert.ok(Math.abs((a.high(1852) - 100) / FOOT - 368) < 1, 'about 318 feet a mile, and 50 at the threshold');
  const edge = on(0, 350 * FOOT, 50 * FOOT);
  assert.ok(Math.abs(edge.loc - 2) < 0.02, `the beam is 700 feet wide at the threshold: ${edge.loc}`);
  assert.ok(on(3000, -80, 200).loc < 0 && on(3000, 80, 200).loc > 0 && on(3000, 0, 400).gs > 2 && on(3000, 0, 60).gs < -2);
  assert.ok(on(-500, 10, 0).over && !on(-500, 90, 0).over && !on(500, 0, 0).over);
});

test('where one begins lies beside the beam, under the path, and on a way that meets it', () => {
  for (const speed of [16, 67, 179]) {
    const a = new Approach(ends(field)[0]), s = a.begin(speed), p = a.at(s);
    assert.ok(p.miles >= 1.45 && p.miles <= 6.05 && p.loc < -1.5 && p.gs < -0.5 && s.way === 25, `${speed}: ${JSON.stringify(p)}`);
    const t = Math.abs(p.side) / Math.sin(25 * Math.PI / 180), then = p.out - t * Math.cos(25 * Math.PI / 180);
    assert.ok(then > 0.45 * p.out, `it gets there early enough: ${then} of ${p.out}`);
  }
});

function fly(steer, start = 40) { // an autopilot that follows the needles, or not
  const a = new Approach(ends(field)[0]), s = a.begin(start), said = [], f = new Final(a, { call: 'COLDBRICKS 1', say: (text, who) => said.push([who, text]), turn: -13, report: { from: 280, wind: 4.1 }, start: s });
  let { lat, lon, msl } = s, t = 0, sink = 0;
  f.clear();
  const dt = 0.1;
  while (!f.over && t < 600) {
    const p = f.tick({ lat, lon, msl }, { dt, sink, landed: msl <= 100.05 }), c = steer(p, f), way = c.way * Math.PI / 180;
    sink = c.sink;
    lat += Math.cos(way) * c.speed * dt / 110950; lon += Math.sin(way) * c.speed * dt / (111320 * Math.cos(lat * Math.PI / 180)); msl = Math.max(100, msl - sink * dt); t += dt;
  }
  return { f, said, t };
}

test('approach control hands over to the tower, under the name it has on the radio, on its frequency', () => {
  RADIO[field.id] = ['KENNEDY', 'NEW YORK', '119.1', '125.7'];
  try {
    const { said } = fly((p, f) => ({ way: f.caught ? -p.loc * 9 : 25, speed: p.up < 12 ? 8 : 40, sink: p.gs < -0.4 && !f.down ? 0 : (f.down = true, p.up < 6 ? 0.8 : 40 * Math.tan(3 * Math.PI / 180) * (1 + p.gs * 0.6)) })), words = said.map(([who, t]) => `${who}: ${plain(t)}`), hand = words.indexOf('approach: COLDBRICKS 1, CONTACT KENNEDY TOWER, 119.1.'), land = words.findIndex((w) => w === 'tower: COLDBRICKS 1, KENNEDY TOWER, RUNWAY 1, WIND 290 AT 8, CLEARED TO LAND.');
    assert.ok(hand > 0 && land > hand, words.join(' | '));
  } finally { delete RADIO[field.id]; }
});

test('an ILS where the list has one', () => {
  const one = (ils) => { RADIO[field.id] = ['SOME', 'SOME', '', '', '', '', '', '', ils, '', '']; const said = [], a = new Approach(ends(field)[0]); new Final(a, { call: 'X', say: (t) => said.push(t), start: a.begin(40) }).clear(); delete RADIO[field.id]; return said[0]; };
  assert.match(one('01 19'), /UNTIL ESTABLISHED ON THE LOCALIZER, CLEARED ILS RUNWAY 1 APPROACH\.$/);
  assert.match(one('19'), /UNTIL ESTABLISHED ON THE FINAL APPROACH COURSE, CLEARED RNAV RUNWAY 1 APPROACH\.$/);
});

test('flown well: cleared, established, minimums, landed', () => {
  const { f, said } = fly((p, f) => ({ way: f.caught ? -p.loc * 9 : 25, speed: p.up < 12 ? 8 : 40, sink: p.gs < -0.4 && !f.down ? 0 : (f.down = true, p.up < 6 ? 0.8 : 40 * Math.tan(3 * Math.PI / 180) * (1 + p.gs * 0.6)) }));
  assert.equal(f.over, 'landed', said.map((s) => s[1]).join(' | '));
  const words = said.map(([, t]) => plain(t));
  assert.match(words[0], /^COLDBRICKS 1, 3 MILES FROM THE AIRPORT, FLY HEADING 040, MAINTAIN 1?,?\d00 UNTIL ESTABLISHED ON THE FINAL APPROACH COURSE, CLEARED RNAV RUNWAY 1 APPROACH\.$/);
  assert.ok(words.includes('COLDBRICKS 1, SOME TOWER, RUNWAY 1, WIND 290 AT 8, CLEARED TO LAND.'), words.join(' | '));
  assert.ok(!words.some((t) => t.includes('CONTACT')), 'nobody knows its frequency');
  assert.deepEqual(words.filter((w) => /MINIMUMS|HUNDRED|THOUSAND$/.test(w)), ['FIVE HUNDRED', 'APPROACHING MINIMUMS', 'MINIMUMS']);
  assert.ok(Math.abs(f.touch.side) < 8 && f.touch.past > 0 && f.touch.past < 700, JSON.stringify(f.touch));
  assert.match(f.verdict()[0], /^LANDED, \d+ FT past the threshold/);
  assert.match(f.verdict()[1], /That is how it is done|Good enough/);
});

test('not alone on the final: it hears who is before it', () => {
  const said = [], a = new Approach(ends(field)[0]), s = a.begin(40), f = new Final(a, { call: 'COLDBRICKS 1', say: (t) => said.push(plain(t)), start: s, before: () => ({ type: 'AIRBUS A321', miles: 1, number: 2 }) });
  for (let out = s.miles * 1852; out > 1200; out -= 100) f.tick({ ...a.spot(out), msl: a.high(out) }, { dt: 2 });
  assert.ok(said.includes('COLDBRICKS 1, SOME TOWER, NUMBER 2, FOLLOW THE AIRBUS A321 ON A 1 MILE FINAL, RUNWAY 1, WIND CALM, CLEARED TO LAND.'), said.join(' | '));
});

test('flown badly: sent around, and what is above minimums again went around by itself', () => {
  const wild = fly((p) => ({ way: 12, speed: 40, sink: p.out < 1500 ? 3.5 : 0 }));
  assert.equal(wild.f.over, 'around');
  assert.ok(wild.said.at(-1)[1].endsWith('GO AROUND.'));
  let low = false;
  const around = fly((p, f) => ({ way: f.caught ? -p.loc * 9 : 25, speed: 40, sink: (low ||= p.up < MINIMUMS - 5) ? -4 : p.gs < -0.4 && !f.down ? 0 : (f.down = true, 2.1 * (1 + p.gs * 0.6)) }));
  assert.equal(around.f.over, 'around');
  assert.equal(around.f.verdict()[0], 'GOING AROUND.');
  assert.ok(OFF > 2);
});
