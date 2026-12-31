import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Drone, MODES } from '../src/drone.js';
import { FLEET, kindOf } from '../src/fleet.js';

const REST = { throttle: 0, yaw: 0, pitch: 0, roll: 0, gimbal: 0, zoom: 0 };
const open = { ground: 0, near: [], sweep: () => null };
const mph = (v) => v * 2.23694;
function fly(d, seconds, st, env = open, hz = 240) {
  const e = typeof env === 'function' ? env : () => env;
  for (let i = 0; i < seconds * hz; i++) d.step(1 / hz, { ...REST, ...st }, e(d));
  return d;
}
const start = (mode = 'N', y = 50) => { const d = new Drone(); d.mode = mode; d.place(new Vector3(0, y, 0), 0); return d; };
// a wall across the north at z = -L, seen by the sensors within 18 m and by the look-ahead within 45 m
const wall = (L) => (d) => ({ ground: 0, near: d.pos.z + L < (d.vel.z < -0.5 ? 45 : 18) ? [{ dir: new Vector3(0, 0, -1), dist: d.pos.z + L }] : [],
  sweep: (a, b, r) => (b.z - r < -L ? { normal: new Vector3(0, 0, 1), safe: new Vector3(b.x, b.y, -L + r) } : null) });

test("top speeds are DJI's: 16 m/s sport, 12 m/s normal and cine, up and down 5, 5 and 3", () => {
  for (const [mode, h, v] of [['S', 16, 5], ['N', 12, 5], ['C', 12, 3]]) {
    assert.ok(Math.abs(fly(start(mode), 15, { pitch: 1 }).vel.length() - h) < 0.1, mode);
    assert.ok(Math.abs(fly(start(mode), 6, { throttle: 1 }).vel.y - v) < 0.1, mode + ' up');
    assert.ok(Math.abs(fly(start(mode, 500), 6, { throttle: -1 }).vel.y + v) < 0.1, mode + ' down');
    assert.ok(fly(start(mode), 15, { pitch: 1, roll: 1 }).vel.length() < h + 0.1, mode + ' is not faster on the diagonal');
  }
});

test('forward is where it points: heading 90 flies east, right stick right from there flies south', () => {
  const d = start();
  d.yaw = Math.PI / 2;
  fly(d, 5, { pitch: 1 });
  assert.ok(d.pos.x > 30 && Math.abs(d.pos.z) < 1);
  const e = start();
  e.yaw = Math.PI / 2;
  fly(e, 5, { roll: 1 });
  assert.ok(e.pos.z > 30 && Math.abs(e.pos.x) < 1);
});

test('hands off: it stops and stays put', () => {
  const d = fly(start('S'), 8, { pitch: 1 });
  fly(d, 6, {});
  const p = d.pos.clone();
  fly(d, 5, {});
  assert.ok(d.vel.length() < 0.01 && d.pos.distanceTo(p) < 0.02);
});

test('the same flight at 60 and at 240 pictures a second ends in the same place', () => {
  const run = (hz) => fly(fly(start('S'), 6, { pitch: 1, yaw: 0.4 }, open, hz), 3, {}, open, hz).pos;
  assert.ok(run(60).distanceTo(run(240)) < 1.5, String(run(60).distanceTo(run(240))));
});

test('normal and cine stop in front of a wall, sport hits it', () => {
  for (const mode of ['N', 'C']) {
    const d = fly(start(mode), 20, { pitch: 1 }, wall(120));
    assert.equal(d.crashed, null, mode);
    assert.ok(120 + d.pos.z > 1.6 && 120 + d.pos.z < 3, `${mode} stands ${120 + d.pos.z} m from the wall`);
  }
  const s = fly(start('S'), 20, { pitch: 1 }, wall(60));
  assert.ok(s.crashed && mph(s.crashed.speed) > 25, 'sport');
});

test('it can fly away from a wall and along it', () => {
  const d = fly(start('N'), 20, { pitch: 1 }, wall(60));
  fly(d, 4, { roll: 1 }, wall(60));
  assert.ok(d.pos.x > 20);
  fly(d, 4, { pitch: -1 }, wall(60));
  assert.ok(60 + d.pos.z > 20);
});

test('it lands softly, stays down, and takes off again', () => {
  const d = start('N', 30);
  let hardest = 0;
  for (let i = 0; i < 240 * 40 && !d.landed; i++) { const v = -d.vel.y, h = d.pos.y; d.step(1 / 240, { ...REST, throttle: -1 }, open); if (h < 0.2) hardest = Math.max(hardest, v); }
  assert.ok(d.landed && hardest < 0.7, `touched down at ${hardest} m/s`);
  fly(d, 2, {});
  assert.ok(d.landed);
  fly(d, 3, { throttle: 1 });
  assert.ok(!d.landed && d.pos.y > 5);
});

test('the roof it stands on is blown away: it catches itself with its motors on, falls without them, and stays where something still holds it', () => {
  for (const hz of [60, 90, 240]) {
    const sit = () => { const d = start('N', 21), roof = { ...open, ground: 15 }; fly(d, 8, { throttle: -1 }, roof, hz); assert.ok(d.landed && Math.abs(d.pos.y - 15.08) < 0.001); return d; };
    let d = fly(sit(), 10, {}, { ...open, ground: 0 }, hz);
    assert.ok(!d.landed && !d.crashed && d.power === 1 && d.pos.y < 14.7 && d.pos.y > 8 && Math.abs(d.vel.y) < 0.05, `${hz} Hz: it hangs in the air at ${d.pos.y}`);
    d = sit();
    d.cut(false);
    fly(d, 1, {}, { ...open, ground: 0 }, hz);
    assert.ok(!d.landed && d.pos.y < 12.5, `without motors it is at ${d.pos.y} after a second`);
    d = fly(sit(), 10, {}, { ...open, ground: 0, held: () => true }, hz);
    assert.ok(d.landed && Math.abs(d.pos.y - 15.08) < 0.001, 'a piece of the building is still under it');
    let t = 0;
    d = fly(sit(), 2, {}, () => ({ ...open, ground: (t += 1 / hz) < 0.05 ? 0 : 15 }), hz);
    assert.ok(d.landed && Math.abs(d.pos.y - 15.08) < 0.001, 'one moment without a picture of the ground does nothing');
    d = fly(sit(), 2, {}, { ...open, ground: 15.3 }, hz);
    assert.ok(d.landed && Math.abs(d.pos.y - 15.38) < 0.002, 'a sharper picture of the roof moves it along');
  }
  const d = start('N', 30), bush = (x) => ({ ground: 0, under: x.pos.y - 4, near: [], sweep: (a, b) => (b.y < 4 ? { normal: new Vector3(0, 1, 0), safe: new Vector3(b.x, 4, b.z) } : null) }); // it sits in a bush, high over the ground
  fly(d, 12, { throttle: -1 }, bush);
  assert.ok(d.landed && d.pos.y > 3.9);
  assert.ok(fly(d, 3, {}, bush).landed, 'and stays there');
});

test('return to home comes back, climbs over a building on the way, and lands on the spot', () => {
  const d = start('N', 1);
  fly(d, 25, { pitch: 1 });
  // a 90 m tower between here and home
  const env = (q) => { const gap = -q.pos.z - 60; return { ground: 0, near: q.pos.y < 90 && gap > 0 && gap < 18 ? [{ dir: new Vector3(0, 0, 1), dist: gap }] : [], sweep: () => null }; };
  d.auto = 'home';
  let highest = 0;
  for (let i = 0; i < 240 * 200 && !d.landed; i++) { d.step(1 / 240, REST, env(d)); highest = Math.max(highest, d.pos.y); }
  assert.ok(d.landed && Math.hypot(d.pos.x, d.pos.z) < 1.5, `landed ${d.landed} at ${d.pos.toArray()}`);
  assert.ok(highest > 88);
});

test('the pilot always wins over return to home', () => {
  const d = fly(start(), 10, { pitch: 1 });
  d.auto = 'home';
  fly(d, 0.1, { roll: 1 });
  assert.equal(d.auto, null);
});

test('the camera tilts from straight down to 60 up and no further', () => {
  assert.equal(fly(start(), 5, { gimbal: -1 }).gimbal, -90);
  assert.equal(fly(start(), 5, { gimbal: 1 }).gimbal, 60);
});

test('slewing: it goes where the sticks say, faster the higher it is, through anything, and stands still at once', () => {
  const slew = (d, seconds, st, floor = 0, pace = 1) => { for (let i = 0; i < seconds * 240; i++) d.slew(1 / 240, { ...REST, ...st }, floor, pace); return d; };
  const low = slew(start('N', 20), 1, { pitch: 1 }), high = slew(start('N', 1000), 1, { pitch: 1 });
  assert.ok(low.vel.length() > 20 && high.vel.length() > 20 * low.vel.length() / 2);
  assert.ok(low.pos.z < -20 && Math.abs(low.pos.y - 20) < 1e-6);
  slew(low, 1.2, {});
  assert.equal(low.vel.length(), 0);
  assert.equal(slew(start('N', 20), 3, { throttle: -1 }).pos.y, 1.5); // not into the ground
  assert.equal(slew(start('N', 20), 0.1, {}, 60).pos.y, 61.5); // and not into a hill
  assert.ok(slew(start('N', 20), 1, { yaw: 1 }).yaw > 1);
  assert.ok(slew(start('N', 20), 1, { gimbal: -1 }).gimbal < -30);
});

test('slewing to a height that was typed in: there soon, without going too far, and a stick takes over', () => {
  const d = start('N', 30);
  d.want = 1066.8;
  let most = 0;
  for (let i = 0; i < 4 * 240; i++) { d.slew(1 / 240, REST, 0); most = Math.max(most, d.pos.y); }
  assert.equal(d.pos.y, 1066.8);
  assert.ok(most < 1066.81 && d.vel.y === 0);
  d.want = -50;
  for (let i = 0; i < 4 * 240; i++) d.slew(1 / 240, REST, 10);
  assert.equal(d.pos.y, 11.5);
  d.want = 500;
  d.slew(1 / 240, { ...REST, throttle: 1 }, 10);
  assert.equal(d.want, null);
});

// ------------------------------------------------ engines off

const floor = { ground: 0, near: [], sweep: (a, b, r) => (b.y - r < 0 ? { normal: new Vector3(0, 1, 0), safe: new Vector3(b.x, r, b.z) } : null) };
const of = (kind, y = 3000, mode = kind.first) => { const d = start(mode, y); d.kind = kind; return d; };

test('engines off: each one falls the way its shape would', () => {
  const fall = (id, seconds, st = {}) => { const d = of(kindOf(id)); d.cut(); return fly(d, seconds, st); };
  assert.ok(Math.abs(mph(-fall('mini', 12).vel.y) - 26) < 2, `${mph(-fall('mini', 12).vel.y)} mph`);
  assert.ok(-fall('bullet', 25).vel.y > 80, 'a dart');
  assert.ok(-fall('racer', 12).vel.y > 24);
  assert.ok(fall('mini', 3, { throttle: 1, pitch: 1 }).pos.y < 2980, 'the sticks do nothing');
  const d = of(kindOf('mini'));
  d.cut();
  let turned = 0, was = 0;
  for (let i = 0; i < 6 * 240; i++) { was = d.lean.pitch; d.step(1 / 240, REST, open); turned += Math.abs(Math.atan2(Math.sin(d.lean.pitch - was), Math.cos(d.lean.pitch - was))); }
  assert.ok(turned > Math.PI, `it tumbles: ${turned}`);
});

test('a jet with wings glides on until it is too slow', () => {
  const k = kindOf('mach'), d = fly(of(k), 6, { pitch: 1 }), y = d.pos.y;
  d.cut();
  fly(d, 4, {});
  const sank = y - d.pos.y;
  assert.ok(sank < 40, `it sank ${sank} m in four seconds, a stone falls 78`);
  assert.ok(fly(d, 60, {}).vel.y < -20, 'and in the end it comes down');
});

test('engines on again on the way down: it rights itself and catches itself within the height it says it needs', () => {
  for (const kind of FLEET) {
    const d = of(kind);
    d.cut();
    fly(d, 7, {});
    const need = d.last, y = d.pos.y;
    d.cut();
    let low = y;
    for (let i = 0; i < 12 * 240; i++) { d.step(1 / 240, REST, open); low = Math.min(low, d.pos.y); }
    assert.ok(Math.abs(d.vel.y) < 0.3, `${kind.id} stands still again: ${d.vel.y}`);
    assert.ok(Math.abs(d.lean.pitch) + Math.abs(d.lean.roll) < 0.1, `${kind.id} is upright`);
    assert.ok(y - low < need * 1.02 && y - low > need * 0.5, `${kind.id} fell ${(y - low).toFixed(0)} m more, it said ${need.toFixed(0)}`);
  }
});

test('engines off close to the ground: from three feet it lands on its legs, from thirty it breaks, and the TANK does not', () => {
  const drop = (id, y) => { const d = of(kindOf(id), y); d.cut(); return fly(d, 8, {}, floor); };
  assert.ok(drop('mini', 0.9).landed);
  assert.ok(drop('mini', 9).crashed);
  assert.ok(!drop('tank', 60).crashed);
  const d = drop('mini', 0.9);
  fly(d, 1, { throttle: 1 }, floor);
  assert.ok(d.engines && !d.landed && d.pos.y > 1, 'the left stick up starts them again');
});

test('the button for more: every drone goes faster than its fastest gear while it is held, and is itself again afterward', () => {
  for (const kind of FLEET) {
    const top = (hurry) => { const d = start('S', 4000); d.kind = kind; for (let i = 0; i < 240 * 40; i++) { d.hurry = hurry; d.step(1 / 240, { ...REST, pitch: 1 }, { ...open, ground: null }); } return d; }, a = top(false).vel.length(), d = top(true), b = d.vel.length();
    assert.ok(b > 1.4 * a && b < 1.75 * a, `${kind.id}: ${mph(a).toFixed(0)} and ${mph(b).toFixed(0)} mph`);
    d.hurry = false;
    fly(d, 25, { pitch: 1 }, { ...open, ground: null });
    assert.ok(Math.abs(d.vel.length() / a - 1) < 0.06 && d.rush === 0, `${kind.id}: ${mph(d.vel.length()).toFixed(0)} mph`);
  }
  const d = start('S'); d.hurry = true; fly(d, 1, { pitch: 1 }); d.place(new Vector3(), 0);
  assert.ok(!d.hurry && d.rush === 0, 'a new one starts without it');
});

// ------------------------------------------------ air that moves

const as = (id, y = 60) => { const d = start('N', y); d.kind = kindOf(id); d.place(new Vector3(0, y, 0), 0); return d; }, windy = (air) => ({ ...open, air: { up: 0, x: 0, z: 0, rough: 0, hot: 0, ...air } });

test('over a fire it is lifted, notices, and holds its height again', () => {
  const d = as('mini'), from = d.pos.y;
  let most = 0;
  fly(d, 4, {}, () => { most = Math.max(most, d.vel.y); return windy({ up: 6 }); });
  assert.ok(most > 1 && most < 5, `it goes up with ${most} m/s`);
  assert.ok(Math.abs(d.vel.y) < 0.15, `and still has ${d.vel.y}`);
  assert.ok(d.pos.y - from > 0.8 && d.pos.y - from < 5, `${d.pos.y - from} m higher`);
  const top = d.pos.y;
  fly(d, 0.6, {});
  assert.ok(d.pos.y < top - 0.3, 'where the fountain ends it drops');
  fly(d, 4, {});
  assert.ok(Math.abs(d.vel.y) < 0.02);
});

test('over a burning tank farm even full stick down does not help, and the heavy one hardly notices a house', () => {
  const d = as('mini');
  fly(d, 3, { throttle: -1 }, windy({ up: 22 }));
  assert.ok(d.vel.y > 1, `${d.vel.y}`);
  const t = as('tank'), y = t.pos.y;
  fly(t, 3, {}, windy({ up: 6 }));
  assert.ok(Math.abs(t.pos.y - y) < 1.6 && Math.abs(t.pos.y - y) < 0.5 * Math.abs(fly(as('mini'), 3, {}, windy({ up: 6 })).pos.y - 60), `${t.pos.y - y}`);
});

test('a blast shoves it, tips it over, and then it has caught itself', () => {
  for (const id of ['mini', 'mavic', 'racer', 'tank']) {
    const d = as(id);
    fly(d, 1, {});
    d.kick(new Vector3(6, 1, 0));
    let tips = 0;
    fly(d, 0.5, {}, () => { tips = Math.max(tips, Math.abs(d.sway.roll)); return open; });
    assert.ok(tips > 0.2 && tips < 1.01, `${id}: ${tips}`);
    assert.ok(d.pos.x > 0.8, `${id}: ${d.pos.x}`);
    fly(d, 5, {});
    assert.ok(d.vel.length() < 0.05 && Math.abs(d.lean.roll) < 0.01 && Math.abs(d.sway.roll) < 0.01, `${id}: ${d.vel.length()}, ${d.lean.roll}`);
  }
  const still = start();
  still.landed = true;
  still.kick(new Vector3(6, 0, 0));
  assert.equal(still.vel.length(), 0);
});

test('it gets hot in the flames, and cools down again', () => {
  const d = as('mavic');
  let t = 0;
  while (d.warm < d.feels.melts && t < 60) { fly(d, 0.1, {}, windy({ up: 3, hot: 420 })); t += 0.1; }
  assert.ok(t > 3 && t < 8, `soft after ${t} s`);
  fly(d, 60, {});
  assert.ok(d.warm < 3);
  assert.ok(fly(as('mavic'), 120, {}, windy({ up: 2, hot: 100 })).warm < d.feels.melts, 'high enough over it nothing happens');
});
