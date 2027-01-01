// Sticks and buttons from everything that is plugged in: Xbox controller, DJI RC 2, keyboard, mouse. They add up, and each one rests at zero.
// The controller is laid out like the drone's own (DJI's "Mode 2"), when smashing, too: left stick climbs and turns, right stick moves, the triggers are the dial that
// tilts the camera, the D-pad is the one that zooms, the right shoulder the shutter button. Whoever likes it more like in a game says so in the CONTROLS window: there,
// when smashing, the left stick moves and the right one looks. The keys always do that when smashing, the mouse aims.
import { RC2 } from './rc2.js';

const ZOOM = { Equal: ['zoom', 1], Minus: ['zoom', -1] };
const DRONE = { KeyW: ['throttle', 1], KeyS: ['throttle', -1], KeyA: ['yaw', -1], KeyD: ['yaw', 1], ArrowUp: ['pitch', 1], ArrowDown: ['pitch', -1], ArrowLeft: ['roll', -1], ArrowRight: ['roll', 1], KeyE: ['gimbal', 1], KeyQ: ['gimbal', -1], ...ZOOM };
const GAME = { KeyW: ['pitch', 1], KeyS: ['pitch', -1], KeyA: ['roll', -1], KeyD: ['roll', 1], ArrowUp: ['gimbal', 1], ArrowDown: ['gimbal', -1], ArrowLeft: ['yaw', -1], ArrowRight: ['yaw', 1], KeyE: ['throttle', 1], KeyQ: ['throttle', -1], ...ZOOM };
const ACTIONS = { Digit1: 'C', Digit2: 'N', Digit3: 'S', Digit4: 'high', Digit5: 'fleet', Digit6: 'colors', Digit7: 'winter', Digit8: 'lamp', Digit9: 'eye', Digit0: 'rescue', KeyV: 'view', KeyH: 'home', KeyL: 'land', KeyR: 'reset', KeyG: 'ring', Backspace: 'undo', KeyO: 'rings', KeyX: 'arm', KeyB: 'build', KeyP: 'replay', BracketRight: 'kind', BracketLeft: 'kindBack',
  F3: 'show', F4: 'dares', F6: 'hot', F7: 'mixer', F10: 'over', Space: 'throw', Enter: 'a', KeyT: 'slow', KeyM: 'heavier', KeyZ: 'clear', KeyJ: 'sound', Tab: 'areas', KeyK: 'keys', KeyN: 'light', Comma: 'earlier', Period: 'later', KeyU: 'units', KeyC: 'level', KeyF: 'full', KeyI: 'camera', KeyY: 'slew', Delete: 'engines', Slash: 'sky', Backslash: 'radar', Quote: 'newton', Backquote: 'road', Semicolon: 'approach', F2: 'glass', F8: 'listen', F9: 'mark', Escape: 'back' };
// 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 8 View, 9 Menu, 10 left stick, 11 right stick, 12 to 15 D-pad up, down, left, right.
const FLYING = { 0: 'a', 1: 'b', 2: 'view', 3: 'home', 4: 'slower', 5: 'faster', 8: 'reset', 9: 'areas', 10: 'land', 11: 'level', 14: 'undo', 15: 'light' };
const WRECKING = { 0: 'a', 1: 'b', 2: 'again', 3: 'view', 5: 'throw', 8: 'reset', 9: 'areas', 10: 'sprint', 11: 'level', 14: 'lighter', 15: 'heavier' };
const RESCUING = { 0: 'shutter', 1: 'b', 2: 'eye', 3: 'home', 4: 'sprint', 5: 'shutter', 8: 'reset', 9: 'areas', 10: 'land', 11: 'level', 14: 'colors', 15: 'lamp' }; // the right shoulder is the shutter button, like on the drone's own
const PICKING = { 14: 'kindBack', 15: 'kind' }; // while the see-through one is shown
const GAMING = { 0: 'a', 1: 'b', 2: 'again', 3: 'view', 8: 'reset', 9: 'areas', 10: 'sprint', 11: 'level', 12: 'heavier', 13: 'lighter', 14: 'kindBack', 15: 'kind' };
const WATCHING = { 0: 'play', 1: 'replay', 2: 'rewind', 3: 'angle', 5: 'clip', 12: 'quicker', 13: 'slower', 14: 'takeBack', 15: 'takeNext' }; // while one watches it again: the sticks fly the camera
const MENU = { 0: 'pick', 1: 'b', 9: 'areas', 12: 'prev', 13: 'next' }; // while a window with a list is open
const TUNING = { 1: 'tuned', 12: 'camPrev', 13: 'camNext', 14: 'camLess', 15: 'camMore' }; // while the camera window is open
const SLEWING = { 1: 'slew', 12: 'altUp', 13: 'altDown', 14: 'altLess', 15: 'altMore' };
const HELD = { 0: 'arm', 2: 'replay', 3: 'fleet', 8: 'high', 9: 'rescue', 10: 'slew', 11: 'camera' }, LONG = 0.55, LATE = [0, 2, 3, 9, 10, 11]; // what buttons do when they stay down that many seconds. These wait until it is clear which of the two it is
const CORNER = 0.6, CUT = 0.7; // both sticks in their lower corners for so many seconds: DJI's way to stop the motors, and to start them
const DEAD = 0.08;
const live = (x) => (Math.abs(x) < DEAD ? 0 : (x - Math.sign(x) * DEAD) / (1 - DEAD));
const typing = (e) => { const f = e.target?.closest?.('input,select,textarea'); return f && !(f.id === 'altitude' && !/^(Digit|Numpad|Backspace|Delete|Enter|Tab|Home|End|Comma|Period)/.test(e.code)); }; // where one types the altitude all other keys still fly
const ZERO = () => ({ throttle: 0, yaw: 0, pitch: 0, roll: 0, gimbal: 0, zoom: 0 });

export class Input {
  rc2 = new RC2();
  pad = null;
  headset = null; // the two controllers of a headset, as one pad: its sticks. What their buttons do is said in main.js
  hands = false; // is somebody at the sticks right now?
  source = 'KEYBOARD';
  menu = () => false; // is a window open that has a list to pick from?
  smashing = () => false;
  rescuing = () => false; // looking for an animal?
  picking = () => false; // is the see-through building shown?
  tuning = () => false; // is the camera window open?
  slewing = () => false;
  watching = () => false; // is the replay on?
  game = localStorage.getItem('drone_layout') === 'game'; // the sticks when smashing: like a game, or like the drone
  flip = false; // up and down of the camera the other way around
  squeeze = 0; // how much slow motion is asked for, 0 to 1
  pointer = null; // where the mouse points, -1 to 1 across the picture; null when aiming with sticks
  drag = { x: 0, y: 0 }; // how far the mouse turned the camera since the last picture, in pixels
  #down = new Set();
  #soft = ZERO();
  #was = [];
  #wheel = 0;
  #long = {}; // how many seconds the buttons are down that do something else then
  #cut = 0; // for how long the sticks are in the corners
  #ready = true; // the right trigger was let go since the last throw

  constructor(act) {
    this.act = act;
    addEventListener('keydown', (e) => {
      if (e.metaKey) this.#down.clear(); // a Mac never says when the others are let go while that one is down
      if (e.ctrlKey || e.altKey || e.metaKey || (typing(e) && e.code !== 'Escape')) return;
      if (DRONE[e.code]) { this.#down.add(e.code); e.preventDefault(); } else if (ACTIONS[e.code]) { const what = e.shiftKey && e.code === 'KeyM' ? 'arms' : ACTIONS[e.code]; e.preventDefault(); if (!e.repeat || what === 'earlier' || what === 'later') act(what); }
    });
    addEventListener('keyup', (e) => this.#down.delete(e.code));
    addEventListener('blur', () => this.#down.clear());
    addEventListener('wheel', (e) => { if (e.target.closest('.window')) return; if (this.watching()) act(e.deltaY > 0 ? 'slower' : 'quicker'); else if (this.smashing()) act(e.deltaY > 0 ? 'kind' : 'kindBack'); else this.#wheel -= Math.sign(e.deltaY) * 0.22; }, { passive: true });
    this.rc2.resume();
  }

  /** The picture itself: point and click when smashing, drag to look around. */
  mouse(canvas) {
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => { document.activeElement?.blur(); this.#point(e); if (this.smashing() && !this.watching() && e.button === 0) this.act('click'); else canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => { if (e.movementX || e.movementY) this.#point(e); if (e.buttons & (this.smashing() && !this.watching() ? 6 : 7)) { this.drag.x += e.movementX; this.drag.y += e.movementY; } });
    canvas.addEventListener('pointerleave', () => { this.pointer = null; });
  }

  #point(e) { this.pointer = { x: e.clientX / innerWidth * 2 - 1, y: 1 - e.clientY / innerHeight * 2 }; }

  #index = -1;
  /** The gamepad in somebody's hands: whichever was used last. One that only lies on the table does not count. */
  #held() {
    const all = [...navigator.getGamepads()].filter((g) => g?.connected && g.mapping === 'standard'), busy = (g) => g.buttons.some((b) => b.pressed || b.value > 0.3) || g.axes.some((v) => Math.abs(v) > 0.3), old = all.find((g) => g.index === this.#index), one = old && busy(old) ? old : all.find(busy) ?? old ?? all[0] ?? null;
    if (one && one !== old) { this.#index = one.index; this.#was = []; this.#long = {}; this.#ready = false; }
    return one;
  }

  read(dt) {
    const out = ZERO(), watch = this.watching(), smash = this.smashing() || watch, game = smash && this.game && !this.headset, keys = smash ? GAME : DRONE, more = ZERO(), way = this.flip ? -1 : 1;
    const pad = this.pad = this.headset ?? this.#held();
    if (!pad) this.squeeze = 0;
    const rc = this.rc2.read(), corners = (yaw, throttle, roll, pitch) => throttle < -CORNER && pitch < -CORNER && Math.min(Math.abs(yaw), Math.abs(roll)) > CORNER && yaw * roll < 0; // both inward, or both outward
    let cut = Boolean(rc) && corners(rc.yaw, rc.throttle, rc.roll, rc.pitch);
    if (pad) {
      const [lx, ly, rx, ry] = pad.axes.map(live), b = pad.buttons, menu = this.menu(), tuning = this.tuning(), slewing = this.slewing();
      if (lx || ly || rx || ry) this.pointer = null;
      cut ||= !menu && corners(lx, -ly, rx, -ry);
      if (game) { out.roll += lx; out.pitch -= ly; out.yaw += rx; out.gimbal -= ry * way; } else { out.yaw += lx; out.throttle -= ly; out.roll += rx; out.pitch -= ry; }
      if (game) {
        more.throttle = (b[5].pressed ? 1 : 0) - (b[4].pressed ? 1 : 0); // the shoulders do what the sticks leave over
        this.squeeze = Math.max(0, (b[6].value - 0.1) / 0.9);
        if (b[7].value < 0.25) this.#ready = true; else if (b[7].value > 0.45 && this.#ready && !menu) { this.#ready = false; this.act(watch ? 'clip' : 'throw'); }
      } else {
        out.gimbal += (b[7].value - b[6].value) * way;
        if (!menu && !tuning && !slewing && !watch) out.zoom += (b[12].pressed ? 1 : 0) - (b[13].pressed ? 1 : 0);
        this.squeeze += ((smash && b[4].pressed ? 1 : 0) - this.squeeze) * (1 - Math.exp(-dt / 0.06));
        this.#ready = false;
      }
      const what = menu ? MENU : watch ? WATCHING : { ...(this.rescuing() ? RESCUING : !smash ? FLYING : game ? GAMING : WRECKING), ...(smash && this.picking() ? PICKING : {}), ...(slewing ? SLEWING : {}), ...(tuning ? TUNING : {}) };
      b.forEach((x, i) => {
        const was = this.#was[i], safe = i === 0 && (this.rescuing() || slewing || tuning), late = LATE.includes(i) && !menu && !watch && !safe; // the first button arms the weapons, and that takes a long press
        this.#was[i] = x.pressed;
        if (x.pressed && !was && what[i] && !late) this.act(what[i]);
        if (!HELD[i] || safe) return;
        const long = this.#long[i] ?? 0;
        this.#long[i] = x.pressed ? long + dt : 0;
        if (menu || watch) return;
        if (x.pressed && long < LONG && long + dt >= LONG) this.act(HELD[i]);
        if (!x.pressed && was && late && long < LONG && what[i]) this.act(what[i]);
      });
    } else { this.#was = []; this.#long = {}; this.#ready = false; }

    // keys are on or off, so they are rolled in and out like a thumb would
    for (const k in this.#soft) {
      let want = more[k];
      for (const code of this.#down) if (keys[code][0] === k) want += keys[code][1];
      const go = Math.max(-1, Math.min(1, want)) - this.#soft[k], rate = (want === 0 ? 7 : 3.2) * dt;
      this.#soft[k] += Math.abs(go) < rate ? go : Math.sign(go) * rate;
      out[k] += this.#soft[k];
    }
    this.#wheel *= Math.exp(-dt / 0.12);
    out.gimbal += Math.max(-1, Math.min(1, this.#wheel * 4));

    const long = this.#cut;
    this.#cut = cut ? long + dt : 0;
    if (cut && long < CUT && long + dt >= CUT) this.act('engines');
    if (rc) {
      for (const k of ['throttle', 'yaw', 'pitch', 'roll']) out[k] += rc[k];
      out.gimbal += rc.dialL;
      out.zoom += rc.dialR;
    }
    this.hands = Object.values(out).some(Boolean) || Boolean(pad?.buttons.some((b) => b.pressed));
    for (const k in out) out[k] = Math.max(-1, Math.min(1, out[k]));
    this.source = this.headset ? 'HEADSET' : rc ? 'DJI RC 2' : pad ? (/045e|xbox|xinput/i.test(pad.id) ? 'XBOX' : 'GAMEPAD') : 'KEYBOARD';
    return out;
  }

  /** The sticks when smashing: like a game, or like the drone. */
  setGame(on) { this.game = on; localStorage.setItem('drone_layout', on ? 'game' : 'drone'); }

  /** A nudge in the hands. strong: the big motor, weak: the fine one, both 0 to 1. trigger: in the triggers, Xbox only. */
  rumble(ms, strong, weak = strong, trigger = 0) {
    if (this.headset) return this.headset.rumble?.(ms, Math.max(strong, 0.6 * weak, trigger));
    const v = this.pad?.vibrationActuator;
    if (!v) return;
    const kind = trigger && v.effects?.includes('trigger-rumble') ? 'trigger-rumble' : 'dual-rumble';
    v.playEffect(kind, { duration: ms, strongMagnitude: strong, weakMagnitude: weak, leftTrigger: trigger, rightTrigger: trigger }).catch(() => {});
  }
}
