// Made-up traffic around the place where somebody flies: which airport, which runway, and what other parts of the simulator get to see.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RADIO, away } from '../src/sky.js';
import { ends } from '../src/approach.js';
import { BUSY, MadeUp, airport, runways } from '../src/made.js';

Object.assign(RADIO, JSON.parse(readFileSync(new URL('../web/towers.json', import.meta.url), 'utf8')));
const ALB = { id: 'ALB', name: 'ALBANY INTL', at: [-73.80198, 42.74911611], high: 86.8, pad: false, private: false, runways: [{ name: ['01', '19'], ends: [[-73.804257, 42.737166], [-73.805265, 42.760476]], wide: 45.7 }, { name: ['10', '28'], ends: [[-73.812091, 42.74915], [-73.785302, 42.749777]], wide: 45.7 }] };
const strip = (id, lon, lat, o = {}) => ({ id, name: id, at: [lon, lat], high: 60, pad: false, private: false, runways: [{ name: ['18', '36'], ends: [[lon, lat + 0.005], [lon, lat - 0.005]], wide: 20 }], ...o });
const plaza = { lat: 42.6505, lon: -73.7595 }, spaces = [{ id: 'ALB', class: 'C' }], dice = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const weather = { from: 200, wind: 5, gust: 0, rules: 'VFR', clouds: [], pressure: 1009 }, around = { weather, east: -13, night: 0, sea: -30, drone: null };

test('the airport one hears about is the one that matters: the large one, not the strip next door', () => {
  const near = strip('NY99', -73.75, 42.66), at = (fields, here = plaza) => airport({ fields, spaces }, here);
  assert.deepEqual([at([near, ALB]).field.id, at([near, ALB]).size], ['ALB', 2]);
  assert.deepEqual([at([near]).field.id, at([near]).size], ['NY99', 0]);
  assert.equal(at([strip('X1', -73.75, 42.66, { private: true }), strip('X2', -73.75, 42.66, { pad: true })]), null);
  assert.equal(at([ALB], { lat: 40, lon: -100 }), null, 'nobody hears it from there');
});

test('into the wind, and on the other runway beside it if there is one', () => {
  assert.equal(runways(ALB, plaza, weather).end.name, '19');
  assert.equal(runways(ALB, plaza, { from: 290, wind: 8 }).end.name, '28');
  assert.equal(runways(ALB, plaza, weather).leave.name, '19');
  const two = { ...ALB, runways: [ALB.runways[0], { name: ['01R', '19L'], ends: ALB.runways[0].ends.map(([x, y]) => [x + 0.006, y]), wide: 45 }] };
  assert.notEqual(runways(two, plaza, weather).leave.name, runways(two, plaza, weather).end.name);
  assert.equal(runways({ ...ALB, runways: [] }, plaza, weather), null);
});

test('half an hour goes by before anybody looks, and then the planes are where all others look for them', async () => {
  const traffic = { planes: new Map([['a1b2c3', { hex: 'a1b2c3', call: 'REAL' }]]) }, said = [], m = new MadeUp({ sky: { fields: [ALB], spaces, version: 1 }, speak: (p) => { said.push(p); return null; }, height: async () => 60, dice: dice(5) });
  assert.ok(!m.on && !m.ready && m.name === '' && !m.gossip('house') && !m.hear([]));
  let now = 100, n = 0;
  while (!m.ready && n++ < 3000) m.tick(1 / 60, plaza, around, traffic, now += 1 / 60);
  assert.ok(n > 1 && n < 3000, `${n} pictures`);
  assert.equal(said.length, 0, 'nobody heard what was said before');
  for (let i = 0; i < 120; i++) m.tick(1, plaza, around, traffic, now += 1);
  await new Promise((ok) => setTimeout(ok, 2));
  const made = [...traffic.planes.values()].filter((p) => p.made);
  assert.ok(made.length > 3 && m.name === 'ALB 19' && m.size === 2);
  for (const p of made) {
    assert.ok(p.call && p.type && p.hex.length === 6 && Number.isFinite(p.at.h) && p.at.way >= 0 && p.at.way < 360, JSON.stringify(p));
    assert.ok(Math.hypot(...away(plaza, p.at)) < 95000 && Math.abs(p.at.h - p.baro + 30) < 1, 'over the ellipsoid here, over the sea on the scope');
  }
  assert.ok(said.length > 2 && m.log.length > 2 && m.log.length <= 24 && !m.log.some((l) => /[{|}]/.test(l.show)));
  said.length = 0;
  assert.ok(m.hear([{ p: { one: { call: 'SKY1' } }, kind: 'news', show: 'SKY ONE, ROGER.', say: 'SKY ONE, ROGER.' }, { p: null, kind: 'news', show: 'SKY ONE, GOOD IDEA.', say: 'SKY ONE, GOOD IDEA.' }]), 'somebody else gets a turn, too');
  for (let i = 0; i < 90; i++) m.tick(1, plaza, around, traffic, now += 1);
  const at = said.findIndex((p) => p.kind === 'news');
  assert.ok(at >= 0 && said[at + 1]?.show === 'SKY ONE, GOOD IDEA.' && said[at].p.one.call === 'SKY1', said.map((p) => p.show).join(' | '));
  assert.equal(m.tracon.final.ground, 90, 'the runway is as high as in the picture: 60 over the ellipsoid, and the sea is 30 under it');
  m.stop(traffic);
  assert.deepEqual([...traffic.planes.keys()], ['a1b2c3'], 'only the real one stays');
  assert.ok(!m.on && !m.log.length);
});

test('far from every airport some pass high up, nobody talks, and somewhere else it begins again', () => {
  const sky = { fields: [ALB], spaces, version: 1 }, traffic = { planes: new Map() }, said = [], m = new MadeUp({ sky, speak: (p) => { said.push(p); return null; }, dice: dice(3) }), far = { lat: 44.9, lon: -76.5 };
  let now = 10;
  for (let i = 0; i < 3000 && !m.ready; i++) m.tick(1, far, around, traffic, now += 1);
  for (let i = 0; i < 400; i++) m.tick(1, far, around, traffic, now += 1);
  assert.ok(m.ready && m.name === '' && m.size === 0 && said.length === 0 && !m.gossip('house'));
  assert.ok([...traffic.planes.values()].every((p) => p.baro > 8000));
  const w = m.tracon;
  for (let i = 0; i < 20; i++) m.tick(1, plaza, around, traffic, now += 1);
  assert.ok(m.tracon !== w && m.tracon.field.id === 'ALB');
});

test('on to the next airport: everybody there has a name of its own, and no trail from before', () => {
  const west = 0.65, SYR = { ...ALB, id: 'SYR', at: [ALB.at[0] - west, ALB.at[1]], runways: ALB.runways.map((r) => ({ ...r, ends: r.ends.map(([lon, lat]) => [lon - west, lat]) })) }, both = (r, c) => { const all = [...spaces]; for (const s of spaces) all.push({ ...s, ring: s.ring?.map?.(([lon, lat]) => [lon - west, lat]) }); return all; };
  for (const seed of [11, 12, 13]) {
    const traffic = { planes: new Map() }, m = new MadeUp({ sky: { fields: [ALB, SYR], spaces: both(), version: 1 }, dice: dice(seed) });
    let now = 100;
    for (let i = 0; i < 3000 && !m.ready; i++) m.tick(1, plaza, around, traffic, now += 1);
    for (let i = 0; i < 60; i++) m.tick(1, plaza, around, traffic, now += 1);
    for (const q of traffic.planes.values()) q.trail.push('from before');
    const first = m.tracon, there = { ...plaza, lon: plaza.lon - west };
    for (let i = 0; i < 3000 && (m.tracon === first || !m.ready); i++) { m.tick(1, there, around, traffic, now += 1); if (m.tracon !== first && !m.ready) assert.ok(![...traffic.planes.values()].some((q) => q.trail.length), 'an old one is still on the scope'); }
    m.tick(1, there, around, traffic, now += 1);
    assert.equal(m.tracon.field.id, 'SYR');
    assert.ok(traffic.planes.size > 1);
    for (const p of m.tracon.planes) { const q = traffic.planes.get(p.id); assert.deepEqual([q.call, q.type, q.trail.includes('from before')], [p.one.call, p.type, false]); }
  }
});

test('whoever flies an approach has everybody land there, and is one of them', () => {
  const traffic = { planes: new Map() }, m = new MadeUp({ sky: { fields: [ALB], spaces, version: 1 }, dice: dice(11) }), [end] = ends(ALB).filter((e) => e.name === '28'), here = { lat: 42.748, lon: -73.70 };
  let now = 10;
  const go = (n, o = {}) => { for (let i = 0; i < n; i++) m.tick(1, here, { ...around, drone: { ...here, msl: 420, vel: [-40, 0, -2], down: false, landed: false, ...o } }, traffic, now += 1); };
  go(1200);
  assert.ok(m.ready && m.name === 'ALB 19' && m.before === null);
  m.land(end, 110);
  for (let i = 0; i < 1500 && !m.tracon?.guest; i++) go(1);
  assert.equal(m.name, 'ALB 28', 'the airport turns around for it');
  go(2);
  const { guest } = m.tracon;
  assert.ok(guest.job === 'final' && guest.eta > m.tracon.t, JSON.stringify(guest.job));
  assert.ok([...traffic.planes.values()].every((p) => p.type !== 'QUAD'), 'nobody draws it twice');
  assert.ok(m.before === null || (m.before.number >= 2 && m.before.miles >= 1));
  m.land();
  assert.equal(m.tracon.guest, null);
  go(20);
  assert.ok(!m.tracon.guest && m.name === 'ALB 28', 'and they go on there');
});

test('more of them if somebody wants more', () => {
  const rate = (busy) => { const m = new MadeUp({ sky: { fields: [ALB], spaces, version: 1 }, dice: dice(2) }); m.busy = busy; m.tick(1, plaza, around, { planes: new Map() }, 10); return m.tracon.rate; };
  assert.ok(rate('quiet') < rate('normal') && rate('normal') < rate('push') && rate('push') <= 15);
  assert.deepEqual(Object.keys(BUSY), ['quiet', 'normal', 'push']);
});
