// What controllers and pilots say, and how callsigns are said.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ATC, GOSSIP, NEWS, PILOT } from '../src/clearances.js';
import { ALL, group, letter, next, pupils } from '../src/roster.js';
import { aloud, plain } from '../src/phrases.js';
import { KNOWN, behind, type } from '../src/wings.js';

const a = { name: 'ALBANY', tower: 'ALBANY', center: 'BOSTON', runway: '19', leave: '28', ils: true, letter: 'BRAVO', altimeter: '2992', freq: { tower: '119.5', ground: '121.7', center: '132.65' } }, first = (l) => l[0], say = (f, x = {}) => plain(f('SOUTHWEST 38', a, x, first));

test('clearances have the order of the book', () => {
  assert.equal(say(ATC.clear, { miles: 6, by: 'L', heading: '220', high: 2500 }), 'SOUTHWEST 38, 6 MILES FROM THE AIRPORT, TURN LEFT HEADING 220, MAINTAIN 2,500 UNTIL ESTABLISHED ON THE LOCALIZER, CLEARED ILS RUNWAY 19 APPROACH.'); // 5-9-4: position, turn, altitude, clearance
  assert.equal(plain(ATC.clear('X', { ...a, ils: false }, { miles: 6, by: 'R', heading: '160', high: 2500 })), 'X, 6 MILES FROM THE AIRPORT, TURN RIGHT HEADING 160, MAINTAIN 2,500 UNTIL ESTABLISHED ON THE FINAL APPROACH COURSE, CLEARED RNAV RUNWAY 19 APPROACH.');
  assert.equal(say(ATC.land, { wind: { from: '210', at: 8 } }), 'SOUTHWEST 38, ALBANY TOWER, RUNWAY 19, WIND 210 AT 8, CLEARED TO LAND.'); // 3-10-5: the runway first
  assert.equal(say(ATC.go, { wind: { calm: true } }), 'SOUTHWEST 38, FLY RUNWAY HEADING, WIND CALM, RUNWAY 28, CLEARED FOR TAKEOFF.'); // 3-9-10
  assert.equal(say(ATC.wait, { traffic: 4 }), 'SOUTHWEST 38, RUNWAY 28, LINE UP AND WAIT. TRAFFIC, 4 MILE FINAL.'); // 3-9-4
  assert.equal(say(ATC.follow, { type: 'BOEING 757', miles: 5, wake: true }), 'SOUTHWEST 38, FOLLOW THE BOEING 757, 5 MILES AHEAD, CLEARED VISUAL APPROACH RUNWAY 19. CAUTION WAKE TURBULENCE.');
  assert.equal(say(ATC.around, { high: 3000, drone: 'FINAL' }), 'SOUTHWEST 38, GO AROUND, DRONE ON THE FINAL. FLY RUNWAY HEADING, CLIMB AND MAINTAIN 3,000.');
  assert.equal(say(ATC.uas, { clock: 12, miles: 0, high: 700 }), "SOUTHWEST 38, UAS ACTIVITY, 12 O'CLOCK, LESS THAN A MILE, QUAD COPTER, 700."); // 2-1-22
  assert.equal(say(ATC.exit, { by: 'L' }), 'SOUTHWEST 38, TURN LEFT NEXT TAXIWAY, CONTACT GROUND, POINT 7.');
});

test('the news and the controller talk to each other: whoever calls says who it is, and the answer goes to somebody', () => {
  assert.deepEqual(['hello', 'over', 'another', 'close', 'bye', 'hit', 'down'].filter((k) => !NEWS[k]?.length), [], 'everything the helicopter tells has words');
  for (const [asks, says] of Object.values(NEWS).flat()) {
    assert.match(asks, /^(APPROACH, )?SKY ONE, .+[.?]$/);
    assert.match(says, /^(SKY|COLDBRICKS) ONE, .+\.$/);
    assert.ok(asks === asks.toUpperCase() && says === says.toUpperCase());
  }
  for (const kind of ['bridge', 'church', 'cars', 'oil']) assert.ok(GOSSIP[kind]?.length, kind);
});

test('where the list has no name, nobody says an empty one', () => {
  const b = { ...a, name: '', center: '', tower: '' };
  assert.equal(plain(ATC.center('X', { ...b, freq: {} })), 'X, CONTACT CENTER.');
  assert.equal(plain(ATC.tower('X', b)), 'X, CONTACT TOWER, 119.5.');
  assert.equal(plain(PILOT.metHello('X', b, { now: 1900, to: 5000 }, (l) => l[0])), 'DEPARTURE, X, 1,900 CLIMBING 5,000.');
});

test('whatever has to be read back is read back: runways, headings, heights, and who it is', () => {
  const x = { by: 'L', heading: '220', high: 2500, now: 4000, speed: 170, miles: 6, wind: { calm: true }, type: 'BOEING 737', to: 5000 };
  for (const [kind, parts] of Object.entries({ clear: ['220', '2,500', 'RUNWAY 19'], turn: ['LEFT', '220', '2,500'], lower: ['2,500'], higher: ['2,500'], slow: ['170'], land: ['RUNWAY 19'], visual: ['RUNWAY 19'], follow: ['RUNWAY 19'], go: ['RUNWAY 28'], wait: ['RUNWAY 28'], hold: ['RUNWAY 28', 'HOLD SHORT'], closed: ['RUNWAY 28'], option: ['RUNWAY 19'] })) {
    const back = say(PILOT[kind], x);
    for (const p of [...parts, 'SOUTHWEST 38']) assert.ok(back.includes(p), `${kind}: ${back} lacks ${p}`);
  }
  for (const kind of Object.keys(ATC)) assert.ok(!/undefined|NaN|null/.test(say(ATC[kind], { ...x, clock: 3, number: 2, after: 'SKYHAWK' })), kind);
  for (const kind of Object.keys(PILOT)) assert.ok(!/undefined|NaN|null/.test(say(PILOT[kind], { ...x, from: 'NORTH' })), kind);
});

test('callsigns in group form for airlines, digit by digit for everybody else', () => {
  assert.deepEqual([group('38'), group('1234'), group('602'), group('405'), group('1200')], ['THIRTY-EIGHT', 'TWELVE THIRTY-FOUR', 'SIX ZERO TWO', 'FOUR ZERO FIVE', 'TWELVE HUNDRED']);
  const one = ALL.find((x) => x.call === 'N345EX');
  assert.deepEqual([one.show, one.say, one.brief, one.short], ['SKYHAWK 345EX', 'SKYHAWK THREE FOUR FIVE ECHO X-RAY', 'SKYHAWK 5EX', 'SKYHAWK FIVE ECHO X-RAY']);
  assert.equal(new Set(ALL.map((x) => x.call)).size, ALL.length);
  assert.equal(new Set(ALL.map((x) => x.short)).size, ALL.length, 'nobody can be mixed up with somebody else');
  for (const x of ALL) { assert.doesNotMatch(x.say, /\d/, x.call); if (x.type) assert.ok(KNOWN.includes(x.type), x.type); }
  assert.deepEqual([letter('A'), letter('X')], ['ALFA', 'X-RAY']);
  assert.equal(aloud('UAS ACTIVITY, CLEARED ILS RUNWAY 19 APPROACH.'), 'U-A-S ACTIVITY, CLEARED I-L-S RUNWAY ONE NINER APPROACH.');
});

test('everybody who can come is known, and heavy ones are what the FAA calls them: JO 7360.1', () => {
  const dice = ((s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; })(1), types = new Set(), HEAVY = { B77L: 'B', B772: 'B', B744: 'B', B748: 'B', B789: 'B', A333: 'B', B763: 'C', A306: 'C', MD11: 'C' }; // written down here once more, on purpose
  for (const id of ['MEM', 'SDF', 'ATL', 'JFK', 'SFO', 'DFW', 'DTW', 'ANC', 'CVG', 'ALB']) for (const night of [false, true]) for (const size of [1, 2, 3]) for (let i = 0; i < 500; i++) { const x = next({ field: { id }, here: { lat: 35, lon: -90 }, size, night }, new Set(), dice); if (x) types.add(x.type); }
  assert.ok(types.has('B77L') && types.has('B744') && types.size > 25, [...types].join(' '));
  for (const t of types) { assert.ok(KNOWN.includes(t), `${t} would fly like a 737`); assert.equal(HEAVY[t] ?? null, 'ABC'.includes(type(t).wake) ? type(t).wake : null, t); }
  for (const t of ['B77L', 'B772', 'B744']) assert.deepEqual(['B738', 'E170', 'CRJ9'].map((next) => behind(t, next)), [5, 5, 5], `behind a ${t}`);
});

test('who flies where: those who belong there, at night mostly boxes, and nobody twice', () => {
  const dice = ((s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; })(7), many = (o, n = 400) => { const c = {}; for (let i = 0; i < n; i++) { const x = next({ field: { id: 'ALB' }, here: { lat: 42.7, lon: -73.8 }, size: 2, ...o }, new Set(['SWA1234']), dice); assert.ok(x && KNOWN.includes(x.type) && x.call !== 'SWA1234' && !x.army, JSON.stringify(x)); c[x.wing] = (c[x.wing] ?? 0) + 1; } return c; };
  const day = many({}), night = many({ night: true });
  assert.ok(day.SWA > 20 && (day.ASA ?? 0) < 12, JSON.stringify(day));
  assert.ok((night.FDX ?? 0) + (night.UPS ?? 0) > 3 * ((day.FDX ?? 0) + (day.UPS ?? 0)), JSON.stringify(night));
  assert.equal(Object.keys(many({ size: 1 }, 60)).join(), '', 'where there is only a tower, everybody has a number of their own');
  assert.ok(pupils.length > 4);
  for (const pairs of Object.values(GOSSIP)) for (const [p, c] of pairs) assert.ok(p.length < 70 && c.length < 50);
});
