// The camera settings: they do what they say, stay in their limits, and are still there next time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Look, VIEWS } from '../src/look.js';

const shelf = (had) => { const m = new Map(had ? [['drone_camera', had]] : []); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; }, feet = (m) => `${Math.round(m * 3.28084)} FT`;
const row = (l, d, name) => l.rows(d, feet, true).find((r) => r.name === name);

test('every line does what it says, one step at a time, and stops at its ends', () => {
  const l = new Look(shelf()), d = { zoom: 1 };
  row(l, d, 'TURNING SPEED').step(-1);
  assert.equal(row(l, d, 'TURNING SPEED').value, '70%');
  for (let i = 0; i < 20; i++) row(l, d, 'TURNING SPEED').step(1);
  assert.equal(l.speed, 2.8);
  row(l, d, 'STICK UP LOOKS').step(1);
  assert.equal(l.flip, true);
  row(l, d, 'ZOOM').step(1);
  assert.equal(d.zoom, 1.5);
  row(l, d, 'VIEW').step(1);
  assert.equal(VIEWS[l.view], 'BEHIND');
  assert.equal(row(l, d, 'ZOOM'), undefined); // behind the drone it is the distance that counts
  assert.equal(row(l, d, 'DISTANCE').value, '8 FT');
  for (let i = 0; i < 20; i++) row(l, d, 'DISTANCE').step(-1);
  assert.equal(l.far, 0.7);
  row(l, d, 'ALL OF IT').step(1);
  assert.deepEqual([l.speed, l.flip, l.far, d.zoom, VIEWS[l.view]], [1, false, 1.5, 1, 'BEHIND']); // it stays where one looks from
  row(l, d, 'VIEW').step(1);
  assert.equal(row(l, d, 'ZOOM').off, true);
  row(l, d, 'VIEW').step(1);
  assert.equal(l.view, 0);
});

test('it is still like that next time, and nonsense in the store does no harm', () => {
  const s = shelf(), l = new Look(s);
  l.speed = 0.5; l.flip = true; l.far = 5;
  l.save();
  const { speed, flip, far, view } = new Look(s);
  assert.deepEqual([speed, flip, far, view], [0.5, true, 5, 0]);
  for (const bad of ['', 'x', 'null', '7', '{"speed":99,"far":-3,"flip":"yes"}', '{"speed":"fast"}']) { const n = new Look(shelf(bad)); assert.deepEqual([n.speed, n.flip, n.far], [1, false, 1.5], bad); }
  assert.doesNotThrow(() => { const n = new Look({ getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } }); n.save(); });
});

test('zoomed in it turns slower, and the zoom keys move it when it hangs behind the drone', () => {
  const l = new Look(shelf());
  assert.equal(l.pace(1), 1);
  assert.ok(l.pace(4) < 0.35 && l.pace(4) > 0.25);
  assert.equal(l.pull(1, 0.1), false);
  l.view = 1;
  assert.equal(l.pace(4), 1); // that zoom does not count back there
  assert.equal(l.pull(1, 0.1), true);
  assert.ok(l.far < 1.5);
  for (let i = 0; i < 200; i++) l.pull(-1, 0.1);
  assert.equal(l.far, 11);
});

test('the heat camera has two lines of its own', () => {
  const s = shelf(), l = new Look(s), d = { zoom: 1 }, heat = { palette: 0, next(by) { this.palette += by; } }, all = l.rows(d, feet, true, heat), line = (name) => l.rows(d, feet, true, heat).find((r) => r.name === name);
  assert.equal(all.length, l.rows(d, feet, true).length + 2);
  assert.equal(line('HEAT COLORS').value, 'WHITE HOT');
  line('HEAT COLORS').step(1);
  assert.equal(line('HEAT COLORS').value, 'BLACK HOT');
  line('HOT SPOT MARKER').step(1);
  assert.equal(line('HOT SPOT MARKER').value, 'OFF');
  l.save();
  assert.equal(new Look(s).marker, false);
});

test('more lines can be in the window, and BACK TO NORMAL counts for them, too', () => {
  const l = new Look(shelf()), d = { zoom: 1 }, haze = { name: 'HAZE', value: 'NONE', by: 0, step(n) { this.by += n; }, back() { this.by = 0; } }, all = l.rows(d, feet, true, null, null, null, [haze]);
  assert.ok(all.indexOf(haze) > 0 && all.indexOf(haze) < all.length - 1);
  haze.step(-1);
  all.at(-1).step(1);
  assert.equal(haze.by, 0);
});
