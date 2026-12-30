// The controller: laid out like the drone's own, when smashing, too, unless one wants it like in a game.
import test from 'node:test';
import assert from 'node:assert/strict';

const kept = new Map(), heard = {};
let pads = [];
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
globalThis.addEventListener = (what, f) => { (heard[what] ??= []).push(f); };
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true });
const { Input } = await import('../src/input.js');

/** A controller in the hand. set({ lx, ly, rx, ry, and the buttons by number }) */
function hold({ smash = false, picking = false, tuning = false, slewing = false, menu = false } = {}) {
  const did = [], input = new Input((what) => did.push(what)), pad = { connected: true, mapping: 'standard', id: 'Xbox 045e', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  Object.assign(input, { smashing: () => smash, picking: () => picking, tuning: () => tuning, slewing: () => slewing, menu: () => menu });
  pads = [pad];
  const set = ({ lx = 0, ly = 0, rx = 0, ry = 0, ...b }) => { pad.axes = [lx, ly, rx, ry]; pad.buttons = pad.buttons.map((_, i) => ({ pressed: Boolean(b[i]), value: Number(b[i] ?? 0) })); }, read = (seconds = 0.02) => { let out; for (let t = 0; t < seconds; t += 0.01) out = input.read(0.01); return out; };
  return { input, did, set, read, press: (i, seconds = 0.05) => { set({ [i]: 1 }); read(seconds); set({}); read(); return did.splice(0); } };
}

test('flying and smashing have the same sticks as the real one, and the triggers tilt the camera', () => {
  for (const smash of [false, true]) {
    const h = hold({ smash });
    h.set({ lx: 1, ly: -1 });
    let s = h.read();
    assert.deepEqual([s.yaw, s.throttle, s.roll, s.pitch], [1, 1, 0, 0], 'left stick: up and to the right');
    h.set({ rx: -1, ry: -1 });
    s = h.read();
    assert.deepEqual([s.yaw, s.throttle, s.roll, s.pitch], [0, 0, -1, 1], 'right stick: forward and to the left');
    h.set({ 7: 1 });
    assert.equal(h.read().gimbal, 1, 'right trigger: up');
    h.set({ 6: 0.5 });
    assert.equal(h.read().gimbal, -0.5, 'left trigger: down, as far as it is pulled');
    h.set({ 12: 1 });
    assert.equal(h.read().zoom, 1, 'D-pad up: closer');
    assert.deepEqual(h.did, []);
  }
});

test('of two controllers the one in the hands counts, not the one on the table', () => {
  const h = hold(), [mine] = pads, table = { ...mine, id: 'some dongle', index: 0, axes: [0, 0, 0, 0], buttons: mine.buttons.map((b) => ({ ...b })) };
  mine.index = 1;
  pads = [table, mine];
  h.read();
  h.set({ ly: -1 });
  assert.equal(h.read().throttle, 1);
  assert.equal(h.input.pad, mine);
  h.set({});
  h.read(0.5);
  assert.equal(h.input.pad, mine, 'and it stays with that one when it rests');
  assert.deepEqual(h.press(5), ['faster']);
  table.buttons[5] = { pressed: true, value: 1 }; // somebody else picks up the other one
  h.read();
  assert.deepEqual([h.input.pad, h.did.splice(0)], [table, ['faster']]);
  pads = [];
  h.read();
  assert.equal(h.input.pad, null);
});

test('on a Mac nothing stays down that was let go together with the command key', () => {
  const h = hold(), key = (what, more) => heard[what].at(-1)({ code: 'KeyW', target: { closest: () => null }, preventDefault() {}, ...more });
  pads = [];
  key('keydown', {});
  assert.ok(h.read(0.5).throttle > 0.9);
  key('keydown', { code: 'MetaLeft', metaKey: true });
  assert.equal(h.read(0.5).throttle, 0);
});

test('smashing: the shutter button throws, the left shoulder slows down, the D-pad picks what to throw', () => {
  const h = hold({ smash: true });
  assert.deepEqual(h.press(5, 0.4), ['throw']); // once, however long it is down
  assert.deepEqual([h.press(14), h.press(15), h.press(0), h.press(2), h.press(3)], [['lighter'], ['heavier'], ['a'], ['again'], ['view']]);
  h.set({ 4: 1 });
  h.read(0.4);
  assert.ok(h.input.squeeze > 0.99);
  h.set({});
  h.read(0.4);
  assert.ok(h.input.squeeze < 0.01);
  const p = hold({ smash: true, picking: true }); // while a building is being placed, it is the building that changes
  assert.deepEqual([p.press(14), p.press(15)], [['kindBack'], ['kind']]);
  assert.deepEqual([hold().press(5), hold().press(4)], [['faster'], ['slower']]);
});

test('like in a game, for those who like it: one stick moves, the other looks, the trigger throws', () => {
  const h = hold({ smash: true });
  h.input.setGame(true);
  h.set({ lx: 1, ly: -1 });
  let s = h.read();
  assert.deepEqual([s.roll, s.pitch, s.yaw, s.throttle], [1, 1, 0, 0]);
  h.set({ rx: 1, ry: -1 });
  s = h.read();
  assert.deepEqual([s.yaw, s.gimbal, s.roll], [1, 1, 0]);
  h.input.flip = true;
  assert.equal(h.read().gimbal, -1);
  assert.deepEqual(h.press(7, 0.3), ['throw']);
  assert.equal(hold({ smash: true }).input.game, true); // remembered
  h.input.setGame(false);
  assert.equal(hold({ smash: true }).input.game, false);
});

test('a stick that is clicked does one thing, held down another one', () => {
  for (const smash of [false, true]) {
    const h = hold({ smash });
    assert.deepEqual([h.press(11), h.press(11, 0.9)], [['level'], ['camera']]);
    assert.deepEqual([h.press(10), h.press(10, 0.9)], [[smash ? 'sprint' : 'land'], ['slew']]);
    assert.deepEqual(h.press(8, 0.9), ['reset', 'high']);
  }
  assert.deepEqual(hold({ menu: true }).press(11, 0.9), []);
});

test('the D-pad belongs to the window that is open', () => {
  const c = hold({ smash: true, tuning: true, slewing: true });
  assert.deepEqual([12, 13, 14, 15, 1].map((i) => c.press(i)[0]), ['camPrev', 'camNext', 'camLess', 'camMore', 'tuned']);
  const s = hold({ slewing: true });
  assert.deepEqual([12, 13, 14, 15, 1].map((i) => s.press(i)[0]), ['altUp', 'altDown', 'altLess', 'altMore', 'slew']);
  s.set({ 12: 1 });
  assert.equal(s.read().zoom, 0);
  s.set({ 7: 1 });
  s.input.flip = true;
  assert.equal(s.read().gimbal, -1);
});

test('where one types the altitude the letters still fly', () => {
  const h = hold({ smash: true }), field = (id) => ({ closest: () => ({ id }) }), down = (code, target) => { let kept = true; heard.keydown.at(-1)({ code, target, preventDefault: () => { kept = false; } }); return kept; };
  pads = [];
  assert.equal(down('Digit3', field('altitude')), true); // goes into the field
  assert.equal(down('KeyW', field('altitude')), false);
  assert.ok(h.read(0.5).pitch > 0.9); // with the keys it is like in a game
  assert.equal(down('KeyV', field('where')), true);
  assert.deepEqual(h.did, []);
  down('KeyI');
  down('KeyY', field('altitude'));
  assert.deepEqual(h.did, ['camera', 'slew']);
});

test('both sticks in their lower corners for a moment: the engines, once', () => {
  for (const [lx, rx] of [[0.9, -0.9], [-0.9, 0.9]]) { // inward or outward, as on the real one
    const h = hold();
    h.set({ lx, ly: 0.9, rx, ry: 0.9 });
    h.read(0.4);
    assert.deepEqual(h.did, [], 'not right away');
    h.read(1.5);
    assert.deepEqual(h.did.splice(0), ['engines'], 'once, however long they stay there');
    h.set({});
    h.read(0.2);
    h.set({ lx, ly: 0.9, rx, ry: 0.9 });
    h.read(1);
    assert.deepEqual(h.did, ['engines'], 'and on again');
  }
  for (const sticks of [{ lx: 0.9, ly: 0.9 }, { ly: 1, ry: 1 }, { lx: 0.9, ly: 0.9, rx: 0.9, ry: 0.9 }, { lx: 0.9, ly: -0.9, rx: -0.9, ry: 0.9 }]) { const h = hold(); h.set(sticks); h.read(2); assert.deepEqual(h.did, [], JSON.stringify(sticks)); }
  const list = hold({ menu: true });
  list.set({ lx: 0.9, ly: 0.9, rx: -0.9, ry: 0.9 });
  list.read(2);
  assert.ok(!list.did.includes('engines'), 'not while a list is open');
});

test('it knows whether somebody is at the sticks, so the screen can stay on', () => {
  const h = hold();
  h.set({}); h.read();
  assert.equal(h.input.hands, false, 'it lies on the table');
  h.set({ lx: 0.05, ry: -0.06 }); h.read();
  assert.equal(h.input.hands, false, 'sticks never rest at exactly zero');
  for (const what of [{ ry: -0.4 }, { 7: 0.5 }, { 12: 1 }, { 2: 1 }]) { h.set(what); h.read(); assert.equal(h.input.hands, true, JSON.stringify(what)); }
  h.set({}); h.read();
  assert.equal(h.input.hands, false);
  pads = []; h.read();
  assert.equal(h.input.hands, false, 'pulled out');
});
