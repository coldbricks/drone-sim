// Where the one with the headset is: right behind the drone, with a level horizon, and never moved by anything but flying.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Euler, Quaternion, Vector3 } from 'three';
import { BEHIND, GIANT, GROUND, INSIDE, Seat, grip, heading } from '../src/seat.js';

const RAD = Math.PI / 180, open = { far: 1.5, ground: () => 0, free: (_, __, most) => most }, near = (a, b, how = 1e-6) => assert.ok(a.distanceTo(b) < how, `${a.toArray().map((x) => x.toFixed(4))} is not ${b.toArray().map((x) => x.toFixed(4))}`);
const fly = (x) => ({ pos: new Vector3(10, 50, -20), vel: new Vector3(), yaw: 0, home: new Vector3(), crashed: null, ...x });
const turned = (y, x = 0, z = 0) => new Quaternion().setFromEuler(new Euler(x, y, z, 'YXZ'));

test('the grips: whichever is still held counts, whatever the order, and afterward everything is as before', () => {
  const run = (from, steps) => { let mode = from, kept = null; return steps.map(([slow, fast]) => { ({ mode, kept } = grip(slow, fast, mode, kept)); return mode; }).join(''); }, L = [true, false], R = [false, true], both = [true, true], none = [false, false];
  assert.equal(run('N', [L, both, L, none]), 'CCCN');
  assert.equal(run('N', [R, both, R, none]), 'SCSN');
  assert.equal(run('N', [L, both, R, none]), 'CCSN');
  assert.equal(run('N', [both, none]), 'CN');
  assert.equal(run('N', [L, none, R, none]), 'CNSN');
  assert.equal(run('S', [R, none, L, none]), 'SSCS');
  assert.equal(run('C', [none, none]), 'CC');
});

test('which way a head looks, also when it looks up, down or leans', () => {
  for (const a of [0, 40, 130, -170]) for (const x of [0, 50, -60, 88, -89.9]) for (const z of [0, 20]) if (Math.abs(x) < 85 || !z) { const h = heading(turned(a * RAD, x * RAD, z * RAD)); assert.ok(Math.abs(Math.atan2(Math.sin(h - a * RAD), Math.cos(h - a * RAD))) < 0.01, `${a} ${x} ${z}: ${h / RAD}`); }
});

test('straight ahead in the room is where the drone flies, wherever one sits and looks in the room', () => {
  for (const view of [BEHIND, INSIDE, GROUND, GIANT]) for (const yaw of [0, 1, -2.5]) for (const room of [0, 2.2]) {
    const s = new Seat(), d = fly({ yaw }), p = new Vector3(0.4, 1.2, 2), q = turned(room, -0.4);
    s.straighten(p, q);
    s.sit(view);
    s.follow(0.01, d, open);
    near(s.way(new Vector3(0, 0, -1).applyQuaternion(turned(room))), new Vector3(Math.sin(yaw), 0, -Math.cos(yaw)));
    near(s.way(new Vector3(0, 1, 0)), new Vector3(0, 1, 0)); // level
    near(s.place(p), s.at);
  }
});

test('the drone hangs in front of the one behind it, a little below the eyes, and life-size', () => {
  const s = new Seat(), d = fly({ yaw: 0.7 });
  s.straighten(new Vector3(0, 1.6, 0), turned(0));
  s.follow(0.01, d, open);
  const to = d.pos.clone().sub(s.at).applyQuaternion(s.around.clone().invert());
  assert.ok(Math.abs(to.x) < 1e-6 && to.y < -0.15 && to.y > -0.5 && to.z < -0.9 && to.z > -1.4, to.toArray().join());
  near(s.place(new Vector3(0.1, 1.6, 0)).sub(s.at).applyQuaternion(s.around.clone().invert()), new Vector3(0.1, 0, 0)); // leaning ten centimeters is ten centimeters
});

test('it tumbles, and the horizon does not care', () => {
  const s = new Seat(), d = fly({ falling: true, lean: { roll: 2, pitch: 1 }, vel: new Vector3(3, -30, 1) });
  for (const view of [BEHIND, INSIDE]) { s.sit(view); for (let i = 0; i < 50; i++) { d.pos.addScaledVector(d.vel, 0.01); s.follow(0.01, d, open); near(s.way(new Vector3(0, 1, 0)), new Vector3(0, 1, 0)); assert.ok(s.at.distanceTo(d.pos) < 2); } }
});

test('a wall behind it: closer at once, and slowly back', () => {
  const s = new Seat(), d = fly(), wall = { ...open, free: () => 0.7 };
  s.follow(0.01, d, open);
  const all = s.at.distanceTo(d.pos);
  for (let i = 0; i < 60; i++) s.follow(0.01, d, wall);
  assert.ok(s.at.distanceTo(d.pos) < 0.45);
  let was = s.at.distanceTo(d.pos);
  for (let i = 0; i < 200; i++) { s.follow(0.01, d, open); const l = s.at.distanceTo(d.pos); assert.ok(l - was < 0.02); was = l; }
  assert.ok(Math.abs(was - all) < 1e-6);
});

test('on the ground one stands, whatever the drone does, and can go somewhere else', () => {
  const s = new Seat(), d = fly({ pos: new Vector3(10, 5, -20) });
  s.sit(GROUND);
  s.follow(0.01, d, open);
  const at = s.at.clone();
  near(at, new Vector3(10, 1.7, -11)); // right behind it
  near(s.way(new Vector3(0, 0, -1)), new Vector3(0, 0, -1)); // looking to where it is
  d.pos.set(300, 80, 300); d.yaw = 2;
  s.follow(0.01, d, open);
  near(s.at, at);
  s.stand(new Vector3(5, 3, 5));
  near(s.at, new Vector3(5, 4.7, 5));
});

test('a giant follows softly, does not turn along, and one step of a giant is a long way', () => {
  const s = new Seat(), d = fly();
  s.sit(GIANT);
  s.follow(0.01, d, open);
  const to = d.pos.clone().sub(s.at).divideScalar(s.big);
  assert.ok(to.length() > 0.9 && to.length() < 1.4, `${to.length()} m in front of the eyes`);
  near(s.place(new Vector3(1, 1.6, 0)).sub(s.at), new Vector3(40, 0, 0));
  d.yaw = 1.5; d.pos.x += 30;
  s.follow(0.01, d, open);
  near(s.way(new Vector3(0, 0, -1)), new Vector3(0, 0, -1));
  let was = s.at.x; for (let i = 0; i < 300; i++) { s.follow(0.01, d, open); assert.ok(s.at.x >= was); was = s.at.x; }
  near(s.at.clone().sub(d.pos), to.clone().multiplyScalar(-40), 0.01);
  d.pos.x += 5000; s.follow(0.01, d, open); // another place: there at once
  assert.ok(s.at.distanceTo(d.pos) < 60);
});

test('it crashed: who sat in it stands a few steps away, level and looking at it, everybody else stays', () => {
  const s = new Seat(), d = fly({ yaw: 1 });
  s.follow(0.01, d, open);
  const at = s.at.clone();
  d.crashed = { back: new Vector3(0, 0.5, 1).normalize(), far: 7 }; d.pos.y = 0.2;
  s.follow(0.01, d, open);
  near(s.at, at);
  d.crashed = null; s.sit(INSIDE); s.follow(0.01, d, open);
  d.crashed = { back: new Vector3(0, 0.5, 1).normalize(), far: 7 };
  s.follow(0.01, d, open);
  const look = s.way(new Vector3(0, 0, -1)), to = d.pos.clone().sub(s.at).setY(0).normalize();
  near(look, to);
  assert.ok(s.at.y > 1.5 && Math.abs(s.at.clone().setY(0).distanceTo(d.pos.clone().setY(0)) - 7) < 1e-6);
  const stays = s.at.clone(); d.pos.x += 3; s.follow(0.01, d, open); near(s.at, stays);
});

test('on the ground means in the street, not on a roof, and where one sees the drone', () => {
  const s = new Seat(), d = fly({ pos: new Vector3(0, 40, 0) }), roof = (p) => (p.z < 12 ? 25 : 0); // a house right behind it, 12 meters deep
  s.sit(GROUND);
  s.follow(0.01, d, { ...open, ground: roof });
  assert.ok(Math.abs(s.at.y - 1.7) < 1e-9 && s.at.z >= 12, s.at.toArray().join());
  const look = s.way(new Vector3(0, 0, -1)), to = d.pos.clone().sub(s.at).setY(0).normalize();
  near(look, to);
  s.sit(GROUND);
  s.follow(0.01, d, { ...open, free: (from, _, most) => (Math.abs(from.x) < 5 ? 3 : most) }); // something stands in the way straight behind it
  assert.ok(Math.abs(s.at.x) >= 4, s.at.toArray().join());
});

test('and not in a pit or under a bridge either, even if that is lower', () => {
  const s = new Seat(), d = fly({ pos: new Vector3(0, 40, 0) }), pit = (p) => p.z > 14 && p.z < 22;
  s.sit(GROUND);
  s.follow(0.01, d, { ...open, ground: (p) => (p.z < 12 ? 25 : pit(p) ? -7 : 0), free: (from, way, most) => (pit(from) && Math.abs(way.y) < 0.5 ? 3 : most) });
  assert.ok(Math.abs(s.at.y - 1.7) < 1e-9, s.at.toArray().join());
});

test('and it is high up: far enough away to see it without looking straight up', () => {
  const s = new Seat(), d = fly({ pos: new Vector3(0, 45, 0) });
  s.sit(GROUND);
  s.follow(0.01, d, open);
  const to = d.pos.clone().sub(s.at), up = Math.atan2(to.y, Math.hypot(to.x, to.z)) / RAD;
  assert.ok(up > 20 && up < 45, `${up} degrees`);
});

test('as a model the world is smaller, and one sits farther away or higher when one likes that', () => {
  const s = new Seat(), d = fly({ yaw: 0.7 }), far = (how) => { s.sit(BEHIND); s.follow(0.01, d, { ...open, ...how }); return s.at.clone().sub(d.pos); };
  s.straighten(new Vector3(0, 1.6, 0), turned(0));
  const usual = far({}), away = far({ far: 3 }), above = far({ high: 4 });
  assert.ok(Math.abs(away.length() / usual.length() - 2) < 1e-6, 'twice as far');
  assert.ok(above.y > 3.9 * usual.y && Math.abs(Math.hypot(above.x, above.z) - Math.hypot(usual.x, usual.z)) < 0.02, 'higher, and not farther away');
  s.small = 5;
  s.sit(BEHIND);
  far({});
  near(s.place(new Vector3(0.1, 1.6, 0)).sub(s.at), s.way(new Vector3(0.5, 0, 0))); // ten centimeters to the side are half a meter out there
  s.sit(GIANT);
  assert.equal(s.big, 40);
});
