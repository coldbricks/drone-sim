import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Approach, Final, ends } from '../src/approach.js';
import { lamps } from '../src/beacons.js';
import { Drone } from '../src/drone.js';
import { FLEET } from '../src/fleet.js';
import { steer } from '../src/landing.js';
import { needles } from '../src/needles.js';
import { Soup, domes, inside } from '../src/soup.js';

const RAD = Math.PI / 180, field = { id: 'XYZ', name: 'Some Field', at: [-90, 40], high: 100, runways: [{ name: ['04', '22'], ends: [[-90, 40], [-89.98, 40.018]], wide: 45 }] };
const EW = 111320 * Math.cos(40 * RAD), earth = (p) => ({ lat: 40 - p.z / 110950, lon: -90 + p.x / EW, msl: 100 + p.y }), there = (s) => new Vector3((s.lon + 90) * EW, s.msl - 100, -(s.lat - 40) * 110950);
const env = { ground: 0, under: Infinity, near: [], sweep: (a, b, r) => (b.y < r * 0.4 ? { normal: new Vector3(0, 1, 0), safe: new Vector3(b.x, r * 0.4, b.z) } : null) };

for (const [id, mode] of [...FLEET.map((k) => [k.id, 'S']), ...['racer', 'bullet', 'quadjet', 'mach', 'tank'].map((id) => [id, 'N'])]) test(`${id} in ${mode}: lands by itself, with the needles in the middle`, () => {
  const a = new Approach(ends(field)[0]), d = new Drone();
  d.kind = FLEET.find((k) => k.id === id); d.mode = mode;
  const start = a.begin(Math.min(130, d.gear.h * 0.8)), f = new Final(a, { call: 'X', say() {}, start });
  d.place(there(start), start.way * RAD, 0);
  let t = 0, worst = 0;
  for (; t < 900 && !f.over; t += 1 / 60) {
    const s = f.tick(earth(d.pos), { dt: 1 / 60, landed: d.landed, crashed: Boolean(d.crashed), sink: -d.vel.y }), slip = d.vel.x * Math.cos(d.yaw) + d.vel.z * Math.sin(d.yaw), speed = d.vel.x * Math.sin(d.yaw) - d.vel.z * Math.cos(d.yaw);
    if (f.caught && s.out > 300 && s.out < 0.5 * start.miles * 1852) worst = Math.max(worst, Math.abs(s.loc), Math.abs(s.gs));
    d.step(1 / 60, { throttle: 0, yaw: 0, pitch: 0, roll: 0, gimbal: 0, zoom: 0, ...steer(s, { speed, way: d.yaw / RAD, slip, sink: -d.vel.y, most: d.gear.h, down: d.gear.down }, a.course, f.caught) }, env);
  }
  const said = `${id}: ${f.over} after ${Math.round(t)} s, worst ${worst.toFixed(2)} dots, ${JSON.stringify(f.touch)} ${JSON.stringify(f.now)}`;
  assert.equal(f.over, 'landed', said);
  assert.ok(worst < 1, said);
  assert.ok(Math.abs(f.touch.side) < 6 && f.touch.past > 100 && f.touch.past < 900 && f.touch.sink < 2.4, said);
  assert.ok(t < 280, said);
});

test('clouds: clear above, nothing inside, half a mile below', () => {
  const c = { base: 70, top: 300, sees: 800 };
  assert.deepEqual(inside(400, c), { murk: 0, cover: 0, white: 1 });
  assert.ok(inside(200, c).murk > 0.08 && inside(200, c).cover === 1);
  assert.ok(Math.abs(inside(20, c).murk - 3.9 / 800) < 1e-6 && inside(20, c).white === 0);
  let last = 0;
  for (let y = 310; y > 90; y -= 0.5) { const { murk } = inside(y, c); assert.ok(murk >= last - 1e-9, `${y}`); last = murk; }
});

test('the lights of a runway', () => {
  const list = lamps(2600, 45);
  assert.ok(list.length > 150 && list.length < 260, `${list.length}`);
  assert.equal(list.filter((l) => l.kind === 1).length, 5);
  assert.deepEqual(list.filter((l) => l.kind === 2).map((l) => l.more), [3.5, 3.17, 2.83, 2.5]);
  assert.ok(list.every((l) => l.out <= 2400 * 0.3048 + 0.1 && l.out >= -2603));
});

test('the diamond is where the way is', () => {
  const at = [], c = new Proxy({ closePath() { this.d = this.p; }, moveTo(x, y) { this.p = [x, y]; }, fillText() {}, fill() { if (this.d) at.push(this.d); this.d = null; }, beginPath() { this.d = null; } }, { get: (o, k) => (typeof o[k] === 'function' ? o[k].bind(o) : o[k] ?? (() => {})), set: (o, k, v) => { o[k] = v; return true; } });
  const look = { field: '#000000', name: '#fff', dim: '#aaa', ok: '#0f0', near: '#fa0' }, more = { name: 'XYZ 04', course: '040', ground: 100, look, high: (m) => `${Math.round(m)} M` };
  needles(c, 400, { loc: 1, gs: 1, out: 3000, up: 200, miles: 1.6, long: 2600 }, more);
  assert.ok(at[0][0] + 9 < 200, 'right of the middle: to the left');
  assert.ok(at[1][1] > 200, 'too high: down');
  at.length = 0;
  needles(c, 400, { loc: -4, gs: 0, out: 3000, up: 200, miles: 1.6, long: 2600 }, more);
  assert.equal(at.length, 1, 'one that is off the scale is empty');
});

test('one approach after another, with the clouds and the lights of each', async () => {
  globalThis.localStorage ??= { getItem: () => null, setItem() {} };
  const { Landing } = await import('../src/landing.js'), { Scene } = await import('three'), U = new Proxy({}, { get: (o, k) => (o[k] ??= { value: ['airMurk', 'airClouds', 'heatOn', 'airNight'].includes(k) ? 0 : k === 'skyLight' ? Array.from({ length: 9 }, () => new Vector3(1, 1, 1)) : new Vector3(1, 1, 1) }) });
  const scene = Object.assign(new Scene(), { fog: { color: { setRGB() {} }, density: 0 } }), drone = new Drone(), told = [], went = [], light = [];
  const world = { toEarth: (p) => ({ lat: 40 - p.z / 110950, lon: -90 + p.x / EW, h: 70 + p.y }), toWorld: (lat, lon, h, out = new Vector3()) => out.set((lon + 90) * EW, h - 70, -(lat - 40) * 110950), surface: async () => 73 };
  const landing = new Landing({ world, scene, light: { uniforms: U }, air: { horizon: [0, 0, 0] }, skies: { sky: { fields: [field], sea: -30 }, weather: { from: 220, wind: 5 } }, drone, call: 'X', speak() {}, tell: (t) => told.push(t), free() {}, sport() {}, relight: (gray) => light.push(gray),
    go: async (a) => { went.push(a); drone.place(world.toWorld(a.start.lat, a.start.lon, a.start.h), a.start.heading * RAD); return true; } });
  for (let i = 0; i < 2; i++) {
    await landing.start(i ? landing.choices({ lat: 40, lon: -90 })[1] : undefined);
    await new Promise((ok) => setTimeout(ok, 5));
    assert.ok(landing.on && landing.beacons.visible && landing.soup.now.top > landing.soup.now.base + 30);
    assert.ok([went[i].rings, went[i].models, went[i].layers].every(Array.isArray) && went[i].landing, 'what main.js wants of a place');
    assert.equal(landing.final.approach.ground, 103, 'the real height, once it is known');
    landing.tick(0.01, { eye: drone.pos, now: 1, dot: 0.001, sun: 1 });
    assert.match(landing.key, /^-?\d/);
  }
  assert.deepEqual(went.map((a) => a.name), ['XYZ RUNWAY 22', 'XYZ RUNWAY 04']);
  assert.ok(told.filter((t) => t.includes('CLEARED RNAV RUNWAY')).length === 2, told.join(' | '));
  assert.equal(landing.blind, false, 'one begins above the clouds');
  const low = drone.pos.clone().setY(landing.soup.now.base - 30);
  landing.tick(0.01, { eye: low, now: 2, dot: 0.001, sun: 1 });
  assert.ok(landing.soup.gray && light.at(-1) === true);
  const at = landing.soup.now.base, { x } = landing.beacons.geometry.getAttribute('position').array.reduce((a, v, i) => (i ? a : { x: v }), {}), old = world.toWorld;
  Object.assign(world, { origin: {}, toWorld: (...a) => { const p = old(...a); p.x += 500; p.y -= 20; return p; } }); // the scene moves its middle
  landing.tick(0.01, { eye: low, now: 3, dot: 0.001, sun: 1 });
  assert.ok(Math.abs(landing.soup.now.base - (at - 20)) < 1e-6 && Math.abs(landing.beacons.geometry.getAttribute('position').array[0] - x - 500) < 0.01 && landing.soup.gray);
  landing.again();
  assert.ok(landing.on && !landing.final.over);
  landing.stop();
  assert.ok(!landing.on && !landing.soup.now && !landing.beacons.visible && light.at(-1) === false);

  // another place is picked while an approach is still loading: nobody is cleared for a runway he is not at
  const heard = () => told.filter((t) => t.includes('CLEARED RNAV RUNWAY')).length, before = heard();
  for (const [gets, leaves] of [[true, true], [false, false], [undefined, true]]) {
    let there;
    landing.go = () => new Promise((ok) => { there = ok; });
    const flight = landing.start();
    if (leaves) landing.stop(false); // that is what go() in main.js does first
    there(gets);
    await flight;
    assert.ok(!landing.on && !landing.busy && !landing.soup.now && !landing.beacons.visible && heard() === before, `${gets}, ${leaves}`);
  }
  landing.go = async () => true;
  await landing.start();
  assert.ok(landing.on && heard() === before + 1, 'and the next one works');
});

test('the tops of the clouds are hills, the fog follows them, and they stay where they are when the scene moves', () => {
  const d = domes(64);
  assert.ok(Math.min(...d) >= 0 && Math.max(...d) <= 1 && Math.max(...d) > 0.8);
  for (let i = 0; i < 64; i++) assert.ok(Math.abs(d[i * 64] - d[i * 64 + 63]) < 0.35, 'it fits together at its edges');
  const U = new Proxy({}, { get: (o, k) => (o[k] ??= { value: ['airMurk', 'airClouds', 'heatOn', 'airNight'].includes(k) ? 0 : k === 'skyLight' ? Array.from({ length: 9 }, () => new Vector3(1, 1, 1)) : new Vector3(1, 1, 1) }) }), lights = [];
  const soup = new Soup({ scene: { add() {}, fog: { color: { setRGB() {} }, density: 0 } }, light: { uniforms: U }, air: { horizon: [0, 0, 0] }, relight: (gray) => lights.push(gray) });
  soup.set({ base: 66, top: 300, sees: 800 });
  const tops = Array.from({ length: 900 }, (_, i) => soup.topAt(i * 31, i * 17));
  assert.ok(Math.max(...tops) <= 300 && Math.max(...tops) > 285 && Math.min(...tops) >= 130 && Math.min(...tops) < 175, `${Math.min(...tops)} to ${Math.max(...tops)}`);
  assert.equal(soup.cover, null, 'nobody has looked yet');
  soup.tick(0, new Vector3(0, 340, 0), 0.001);
  assert.ok(soup.cover(500, 500, 60) <= soup.topAt(500, 500) - 35 && soup.cover(500, 500, 60) > 80, 'what is well below their tops cannot be seen');
  soup.tick(0, new Vector3(0, 30, 0), 0.001);
  assert.equal(soup.cover, null, 'from below nothing is covered');
  lights.length = 0;
  const before = soup.topAt(1234, -777);
  soup.shift(5000, -3000);
  assert.ok(Math.abs(soup.topAt(6234, -3777) - before) < 1e-6);
  // Down through them at a slant: the light is changed once, and only where nothing can be seen.
  let last = null, was = lights.length;
  for (let i = 0; i <= 2000; i++) {
    const eye = new Vector3(i * 4, 320 - i * 0.14, 0);
    soup.tick(0, eye, 0.001);
    if (lights.length !== was && i) { assert.ok(U.airMurk.value > 0.08, `at ${eye.y}: ${U.airMurk.value}`); }
    was = lights.length;
    const c = U.airCloud.value.x;
    if (last !== null && U.airMurk.value > 0.05) assert.ok(Math.abs(c - last) < 0.03, `the gray jumps at ${eye.y}`);
    last = c;
  }
  assert.deepEqual(lights.slice(-1), [true]);
  assert.equal(lights.filter((g, i) => i && g !== lights[i - 1]).length <= 3, true, `${lights}`);
});
