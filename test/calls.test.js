// Something blows up, and somebody comes: who, how they get there, that everybody makes way, and that the traffic goes on afterwards.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Calls, PLAN } from '../src/calls.js';
import { BUILT, FLASH } from '../src/cars.js';
import { CARS, Drivers, NUMBERS, RESCUE } from '../src/drivers.js';
import { drape, net } from '../src/roads.js';
import { LOOPS, RATE } from '../src/sirens.js';
import { stop, ways } from '../src/ways.js';
import { HERE, LONDON, highway, map } from './roadmap.js';

/** Nine streets by nine, every other one a large one, with lights where two of those meet. */
function town({ lanes = 2, count = 7000, where = HERE, seed = 3 } = {}) {
  const N = 9, nodes = {}, streets = [], signs = {}, all = [...Array(N).keys()], name = (i, j) => `n${i}_${j}`;
  for (const i of all) for (const j of all) { nodes[name(i, j)] = [(i - 4) * 160, (j - 4) * 160]; if (i % 2 === 0 && j % 2 === 0 && i && j && i < N - 1 && j < N - 1) signs[name(i, j)] = 'traffic_signals'; }
  for (const i of all) { const o = i % 2 ? { kind: 'residential', lanes: 2, count: [900, 10, 0, 0.1, 0.5, 0] } : { lanes, count: [count, count / 40, 20, 0.1, 0.5, 0] }; streets.push({ on: all.map((j) => name(i, j)).join(' '), ...o }, { on: all.map((j) => name(j, i)).join(' '), ...o }); }
  const n = net([map(nodes, streets, signs, where)], ...where, { half: 3000 });
  drape(n, () => 100);
  return new Drivers(n, { hour: 17, seed, most: 3000 });
}
const run = (d, sec, each = () => {}) => { for (let i = 0; i < sec * 10; i++) { d.step(0.1); each(i / 10); } };
/** How far two on the same lane are inside each other when they are not beside each other. */
const inside = (d) => { let worst = 0; for (const t of d.net.tracks) for (let i = 1; i < t.cars.length; i++) { const a = t.cars[i - 1], b = t.cars[i]; if (!a.lat && !b.lat && Math.abs(a.aside - b.aside) < (a.wide + b.wide) / 2 - 0.3) worst = Math.max(worst, b.s - (a.s - a.len)); } return worst; };

test('the way to a road from everywhere around: shorter and shorter, until one is there', () => {
  const d = town(), goal = stop(d.net, 90, 60), all = ways(goal.t.edge);
  assert.ok(all.size > 200, `${all.size} roads`);
  for (const [e, { secs, far, next }] of all) if (next) { assert.ok(e.next.includes(next)); assert.ok(all.get(next).secs < secs && all.get(next).far < far); } else assert.equal(e, goal.t.edge);
});

test('where they stop: beside the road, one behind the other, and never where something lies in the way', () => {
  const d = town(), at = [2, 70], one = stop(d.net, ...at, { long: 9.5 }), two = stop(d.net, ...at, { long: 5.4, taken: [{ ...one, long: 9.5 }] }), away = ({ t, s }) => { const i = Math.round(s / t.step); return Math.hypot(t.x[i] * d.net.flip - at[0], t.z[i] - at[1]); };
  assert.ok(Math.abs(away(one) - 20) < 6, `${away(one)} m away`);
  if (two.t === one.t) assert.ok(two.s < one.s - 9.5 - 3.9 || two.s - 5.4 > one.s + 11.9);
  for (const t of d.net.tracks) if (t.edge && t.edge.link === one.t.edge.link) t.walls = [1];
  assert.notEqual(stop(d.net, ...at, { long: 9.5 }).t.edge.link, one.t.edge.link);
  assert.equal(stop(d.net, 9000, 9000), null, 'no road there');
});

for (const [name, o] of [['a small town', {}], ['wide streets', { lanes: 4, count: 16000, seed: 5 }], ['London', { count: 9000, where: LONDON, seed: 4 }]]) test(`${name}: four are called, four come, nobody is run over, and nobody is stuck`, () => {
  const d = town(o), site = [90, 60], was = d.cars.length, out = new Float32Array(3000 * NUMBERS), came = new Map();
  run(d, 40);
  d.eye = site;
  for (const what of ['police', 'fire', 'ambulance', 'police']) assert.ok(d.call(...site, what, 1) > 200, `no way for ${what}`);
  let worst = 0, gave = 0;
  run(d, 180, (t) => { worst = Math.max(worst, inside(d)); gave = Math.max(gave, d.cars.filter((c) => !c.site && c.aside > 1).length); for (const c of d.rescue) if (c.there && !came.has(c)) came.set(c, t); });
  assert.equal(came.size, 4, `only ${came.size} came`);
  assert.ok(Math.max(...came.values()) < 175, `the last one took ${Math.max(...came.values())} s`);
  assert.ok(gave > 0, 'nobody made way');
  assert.ok(worst < 1.2, `${worst.toFixed(1)} m inside another`);
  d.poses(out);
  for (const c of d.rescue) { const i = c.id * NUMBERS; assert.ok(Math.hypot(out[i] - site[0], out[i + 2] - site[1]) < 110); assert.equal(out[i + 8] >= 8 && out[i + 8] < 16, true, 'its lights are on, but the siren is not'); assert.ok(c.aside > 1.9, 'at the curb'); assert.equal(c.v, 0); }
  assert.equal(d.cars.filter((c) => c.wait > 110 && !c.there).length, 0, 'somebody is stuck'); // red takes longer when a siren gets green
  d.leave(1);
  run(d, 60);
  assert.equal(d.rescue.length, 0);
  assert.equal(d.net.tracks.reduce((n, t) => n + t.parked, 0), 0);
  assert.ok(d.cars.every((c) => Math.abs(c.aside) < 0.05 || c.v < 1), 'somebody still drives beside the lane');
  assert.ok(d.cars.length > 0.5 * was);
});

test('the map changes on the way: they still get there. A freeway without an exit: nobody can come', () => {
  const d = town();
  run(d, 10);
  d.call(90, 60, 'police', 3);
  run(d, 8);
  const again = new Drivers(town().net, { hour: 17, seed: 9, most: 3000, keep: d, covered: () => true });
  assert.equal(again.rescue.length, 1);
  run(again, 110);
  assert.ok(again.rescue[0].there, 'it is there');
  const road = net([highway([40000, 800, 800, 0.1, 0.5, 1], { long: 900 })], ...HERE, { half: 5000 });
  drape(road, () => 100);
  assert.equal(new Drivers(road, { hour: 3, seed: 2, most: 500 }).call(30, 40, 'fire'), null);
});

test('somebody flies away and comes back: whoever was there is there again', () => {
  const d = town(), site = [90, 60];
  run(d, 10);
  for (const what of ['police', 'fire']) d.call(...site, what, 4);
  const far = net([highway([40000, 800, 800, 0.1, 0.5, 1], { long: 900 })], ...HERE, { half: 5000 });
  drape(far, () => 100);
  const away = new Drivers(far, { hour: 17, seed: 9, most: 3000, keep: d, covered: () => true });
  assert.deepEqual(away.lost, [['police', 4], ['fire', 4]]);
  const sent = [], c = new Calls({ send: (s, what, n, there) => sent.push([what, n, there]), home: () => {} });
  for (let i = 0; i < 4; i++) c.bang({ x: 0, z: 0 }, 10, 4);
  for (let t = 10; t < 40; t += 0.5) c.tick(t);
  sent.length = 0;
  c.lost([['police', 1], ['fire', 1], ['fire', 77]]);
  for (let t = 40; t < 60; t += 0.5) c.tick(t);
  assert.deepEqual(sent, [['police', 1, true], ['fire', 1, true]]);
  const back = new Drivers(town().net, { hour: 17, seed: 11, most: 3000, keep: away, covered: () => false });
  for (let i = 0; i < 200 && back.rescue.length < 2; i++) { back.step(0.1); if (i % 40 === 0) for (const what of ['police', 'fire']) if (!back.rescue.some((o) => CARS[o.kind].name === (what === 'fire' ? 'firetruck' : what))) back.call(...site, what, 4, true); }
  assert.equal(back.rescue.length, 2);
  assert.ok(back.rescue.every((o) => o.there && o.v === 0 && o.aside > 2));
  run(back, 60);
  assert.ok(inside(back) < 1.2);
});

test('who is called: the worse, the more, and after a while they go home', () => {
  const sent = [], home = [], c = new Calls({ send: (s, what, n) => sent.push([what, n]), home: (n) => home.push(n) });
  c.bang({ x: 0, z: 0 }, 100, 4);
  for (let t = 100; t < 200; t += 0.5) c.tick(t);
  assert.deepEqual(sent, [['police', 1]], 'one small bang');
  for (let i = 0; i < 12; i++) c.bang({ x: 5 * i, z: 0 }, 200, 10);
  c.bang({ x: 900, z: 0 }, 200, 10);
  for (let t = 200; t < 300; t += 0.5) c.tick(t);
  assert.equal(sent.filter(([, n]) => n === 1).length, PLAN.length);
  assert.deepEqual(sent.filter(([, n]) => n === 2).map(([w]) => w), ['police', 'fire']);
  for (let t = 300; t < 450; t += 0.5) c.tick(t);
  assert.deepEqual(home, [1, 2]);
  c.clear();
  assert.equal(home.at(-1), null);
});

test('everybody who can be called has lights, and every vehicle its lamps', () => {
  for (const { kind } of Object.values(RESCUE)) assert.equal(FLASH[CARS[kind].name].length, 6);
  for (const { name, len, wide } of CARS) { const { front, back, low, high } = BUILT[name]; if (name !== 'trailer' && name !== 'tractor') assert.ok(front[2] > 0.4 * len && front[2] < 0.53 * len && back[2] < -0.4 * len && Math.max(low[0], high[0]) < wide / 2 + 0.1, name); }
});

test('the sirens: loud, without a click where they start over, and as high as real ones', () => {
  for (const [name, make] of Object.entries(LOOPS)) {
    const d = make();
    let most = 0, step = 0, turns = 0;
    for (let i = 1; i < d.length; i++) { most = Math.max(most, Math.abs(d[i])); step = Math.max(step, Math.abs(d[i] - d[i - 1])); if (d[i] >= 0 !== d[i - 1] >= 0) turns++; }
    assert.ok(most > 0.98 && most <= 1.0001, name);
    assert.ok(Math.abs(d[0] - d.at(-1)) <= step, `${name}: a click of ${Math.abs(d[0] - d.at(-1)).toFixed(2)}`);
    assert.ok(d.length / RATE > 7 && d.length / RATE < 16, `${name}: ${(d.length / RATE).toFixed(1)} s`);
    assert.ok(turns / 2 / (d.length / RATE) > 250, `${name}: ${(turns / 2 / (d.length / RATE)).toFixed(0)} Hz`);
  }
});
