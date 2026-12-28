// The drone and the collision code together, over ground like Google's: bumpy, with bushes, slopes and buildings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Matrix4, Mesh, PlaneGeometry, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { Drone, LEGS } from '../src/drone.js';
import { Touch } from '../src/touch.js';

const REST = { throttle: 0, yaw: 0, pitch: 0, roll: 0, gimbal: 0, zoom: 0 };
const solid = (geometry, at = new Matrix4()) => {
  const mesh = new Mesh(geometry);
  mesh.matrixWorld.copy(at);
  return { mesh, sees: true, tree: new MeshBVH(geometry, { indirect: true }) };
};
/** Ground of a given height everywhere, as triangles of a meter. */
const land = (height, size = 100) => {
  const g = new PlaneGeometry(size, size, size, size).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
  return solid(g);
};
const world = (...solids) => { const t = new Touch(); t.near = solids; solids.forEach((s) => t.settle(s)); return t; };
const bumps = (x, z) => 0.18 * Math.sin(x * 1.7) * Math.cos(z * 1.3) + 0.1 * Math.sin(x * 4.1 + z * 3.3);
const bush = (x, z) => bumps(x, z) + 1.6 * Math.max(0, Math.sin(x * 0.9) * Math.sin(z * 0.8)) ** 2;
const at = (x, y, z, mode = 'N') => { const d = new Drone(); d.mode = mode; d.place(new Vector3(x, y, z), 0); return d; };
const fly = (d, t, seconds, st, stop = () => false, hz = 120) => { let i = 0; for (; i < seconds * hz && !stop(); i++) d.step(1 / hz, { ...REST, ...st }, t.sense(d)); return i / hz; };

test('it lands: on bumps, between bushes and on a slope, by itself and by hand', () => {
  for (const [name, height] of [['flat', () => 0], ['bumps', bumps], ['bushes', bush], ['slope of 25 degrees', (x, z) => x * 0.47 + bumps(x, z) * 0.3]]) {
    const t = world(land(height));
    for (let i = 0; i < 8; i++) {
      const x = Math.sin(i * 2.4) * i, z = Math.cos(i * 2.4) * i, auto = i % 2 === 0, d = at(x, height(x, z) + 6, z);
      if (auto) d.auto = 'land';
      const s = fly(d, t, 25, auto ? {} : { throttle: -1 }, () => d.landed, 60), g = t.sense(d).ground;
      assert.ok(d.landed && !d.crashed, `${name}, spot ${i}: still ${(d.pos.y - g).toFixed(2)} m up after ${s.toFixed(0)} s`);
      assert.ok(d.pos.y - g < 0.6, `${name}, spot ${i}: sits ${(d.pos.y - g).toFixed(2)} m over the ground`);
      if (name === 'flat') assert.ok(Math.abs(d.pos.y - g - LEGS) < 0.01, 'on its legs');
      fly(d, t, 2, { throttle: 1 });
      assert.ok(!d.landed && d.pos.y - g > 1, `${name}, spot ${i}: takes off again`);
    }
  }
});

test('flying low is not braked by the ground', () => {
  for (const h of [1.2, 2, 4]) { const d = at(0, h, 40), t = world(land(bumps)); fly(d, t, 4, { pitch: 1 }); assert.ok(!d.crashed && d.vel.length() > 11, `${h} m up it does ${d.vel.length().toFixed(1)} m/s`); assert.ok(Math.abs(d.pos.y - h) < 0.5, `${h} m up it drifts to ${d.pos.y.toFixed(1)} m`); }
});

test('it stops in front of a house, and passes over a roof a meter below', () => {
  const house = () => solid(new BoxGeometry(20, 8, 10), new Matrix4().makeTranslation(0, 4, -20)), t = world(land(bumps), house());
  const low = at(0, 3, 30);
  fly(low, t, 12, { pitch: 1 });
  assert.ok(!low.crashed && low.pos.z + 15 > 1.5 && low.pos.z + 15 < 3.2, `stands ${(low.pos.z + 15).toFixed(1)} m from the wall`);
  const over = at(0, 9, 30);
  fly(over, t, 6, { pitch: 1 });
  assert.ok(!over.crashed && over.pos.z < -20, `got to ${over.pos.z.toFixed(0)}`);
});

test('it slides along a wall it meets at an angle, and can always fly away', () => {
  const t = world(land(bumps), solid(new BoxGeometry(80, 20, 2), new Matrix4().makeRotationY(0.6).setPosition(0, 10, -20))), d = at(0, 5, 20);
  fly(d, t, 9, { pitch: 1 });
  assert.ok(!d.crashed);
  const from = d.pos.clone();
  fly(d, t, 3, { pitch: -1 });
  assert.ok(d.pos.distanceTo(from) > 10, `only ${d.pos.distanceTo(from).toFixed(1)} m away`);
});

test('a hill in the way lifts it over instead of hitting it', () => {
  const t = world(land((x, z) => Math.max(0, -z) * 0.4 + bumps(x, z) * 0.3)), d = at(0, 4, 30);
  fly(d, t, 7, { pitch: 1 }, () => d.pos.z < -38);
  assert.ok(!d.crashed && d.pos.z < -15, `got to ${d.pos.z.toFixed(0)}, ${(d.pos.y - t.sense(d).ground).toFixed(1)} m up`);
});

test('wedged in a gap high over the ground it sits there, but a drifting stick never lands it in the air', () => {
  const block = (x) => solid(new BoxGeometry(3, 1, 6), new Matrix4().makeTranslation(x, 8, 0)), t = world(land(bumps), block(-1.65), block(1.65)), d = at(0.03, 12, 0);
  d.auto = 'land';
  fly(d, t, 20, {}, () => d.landed, 60);
  assert.ok(d.landed && !d.crashed && d.pos.y > 8, `landed ${d.landed} at ${d.pos.y.toFixed(2)} m`);
  const low = at(8, 0.6 + bumps(8, 0), 0);
  fly(low, t, 6, { throttle: -0.003 });
  assert.ok(!low.landed, 'hovers on');
});

test('between two walls with room on both sides it keeps its speed, and still does not hit what is in the way', () => {
  // walls of small triangles, like Google's: a big one is only ever nearest right beside the drone
  const side = (x) => solid(new BoxGeometry(2, 20, 120, 1, 20, 120), new Matrix4().makeTranslation(x, 10, -40)), post = (x) => solid(new BoxGeometry(1, 20, 1), new Matrix4().makeTranslation(x, 10, -60));
  const free = at(0, 6, 40), t = world(land(bumps), side(-5), side(5));
  fly(free, t, 5, { pitch: 1 });
  assert.ok(!free.crashed && free.vel.length() > 11, `${free.vel.length().toFixed(1)} m/s between walls 4 m to the left and right`);
  for (const x of [0, 0.6, 1.2]) { // a post in the middle, and two that would only be brushed
    const d = at(0, 6, 40);
    fly(d, world(land(bumps), side(-5), side(5), post(x)), 14, { pitch: 1 });
    assert.ok(!d.crashed, `post ${x} m beside the middle: crashed`);
  }
});
