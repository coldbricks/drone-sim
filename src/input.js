// Sticks and buttons from everything that is plugged in: Xbox controller, DJI RC 2, keyboard, mouse. They add up, and each one rests at zero.
// Flying is laid out like the real drone (DJI's "Mode 2": left stick climbs and turns, right stick moves). When smashing it is laid out like a game:
// left stick moves, right stick looks. Whoever wants the drone's sticks there, too, says so in the CONTROLS window.
import { RC2 } from './rc2.js';

const ZOOM = { Equal: ['zoom', 1], Minus: ['zoom', -1] };
const DRONE = { KeyW: ['throttle', 1], KeyS: ['throttle', -1], KeyA: ['yaw', -1], KeyD: ['yaw', 1], ArrowUp: ['pitch', 1], ArrowDown: ['pitch', -1], ArrowLeft: ['roll', -1], ArrowRight: ['roll', 1], KeyE: ['gimbal', 1], KeyQ: ['gimbal', -1], ...ZOOM };
const GAME = { KeyW: ['pitch', 1], KeyS: ['pitch', -1], KeyA: ['roll', -1], KeyD: ['roll', 1], ArrowUp: ['gimbal', 1], ArrowDown: ['gimbal', -1], ArrowLeft: ['yaw', -1], ArrowRight: ['yaw', 1], KeyE: ['throttle', 1], KeyQ: ['throttle', -1], ...ZOOM };
const ACTIONS = { Digit1: 'C', Digit2: 'N', Digit3: 'S', Digit4: 'high', KeyV: 'view', KeyH: 'home', KeyL: 'land', KeyR: 'reset', KeyG: 'ring', Backspace: 'undo', KeyO: 'rings', KeyX: 'wreck', KeyB: 'build', KeyP: 'kind', BracketRight: 'kind', BracketLeft: 'kindBack',
  Space: 'throw', Enter: 'a', KeyT: 'slow', KeyM: 'heavier', KeyZ: 'clear', KeyJ: 'sound', Tab: 'areas', KeyK: 'keys', KeyN: 'light', Comma: 'earlier', Period: 'later', KeyU: 'units', KeyC: 'level', KeyF: 'full', Escape: 'back' };
// 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 8 View, 9 Menu, 10 left stick, 11 right stick, 12 to 15 D-pad up, down, left, right. View held on is one more: high up.
const FLYING = { 0: 'a', 1: 'b', 2: 'view', 3: 'home', 4: 'slower', 5: 'faster', 8: 'reset', 9: 'areas', 10: 'land', 11: 'level', 14: 'undo', 15: 'light' };
const SMASHING = { 0: 'a', 1: 'b', 2: 'again', 3: 'view', 8: 'reset', 9: 'areas', 10: 'sprint', 11: 'level', 12: 'heavier', 13: 'lighter', 14: 'kindBack', 15: 'kind' };
const MENU = { 0: 'pick', 1: 'b', 9: 'areas', 12: 'prev', 13: 'next' }; // while the areas window is open
const DEAD = 0.08;
const live = (x) => (Math.abs(x) < DEAD ? 0 : (x - Math.sign(x) * DEAD) / (1 - DEAD));
const typing = (t) => t?.closest?.('input,select,textarea');
const ZERO = () => ({ throttle: 0, yaw: 0, pitch: 0, roll: 0, gimbal: 0, zoom: 0 });

export class Input {
  rc2 = new RC2();
  pad = null;
  source = 'KEYBOARD';
  menu = () => false; // is the areas window open?
  smashing = () => false;
  game = localStorage.getItem('drone_sticks') !== 'drone'; // the sticks when smashing: like a game, or like the drone
  squeeze = 0; // left trigger, 0 to 1
  pointer = null; // where the mouse points, -1 to 1 across the picture; null when aiming with sticks
  drag = { x: 0, y: 0 }; // how far the mouse turned the camera since the last picture, in pixels
  #down = new Set();
  #soft = ZERO();
  #was = [];
  #wheel = 0;
  #held = 0; // seconds the View button is down
  #ready = true; // the right trigger was let go since the last throw

  constructor(act) {
    this.act = act;
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || (typing(e.target) && e.code !== 'Escape')) return;
      if (DRONE[e.code]) { this.#down.add(e.code); e.preventDefault(); } else if (ACTIONS[e.code]) { e.preventDefault(); if (!e.repeat || ACTIONS[e.code] === 'earlier' || ACTIONS[e.code] === 'later') act(ACTIONS[e.code]); }
    });
    addEventListener('keyup', (e) => this.#down.delete(e.code));
    addEventListener('blur', () => this.#down.clear());
    addEventListener('wheel', (e) => { if (e.target.closest('.window')) return; if (this.smashing()) act(e.deltaY > 0 ? 'kind' : 'kindBack'); else this.#wheel -= Math.sign(e.deltaY) * 0.22; }, { passive: true });
    this.rc2.resume();
  }

  /** The picture itself: point and click when smashing, drag to look around. */
  mouse(canvas) {
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => { document.activeElement?.blur(); this.#point(e); if (this.smashing() && e.button === 0) this.act('click'); else canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => { if (e.movementX || e.movementY) this.#point(e); if (e.buttons & (this.smashing() ? 6 : 7)) { this.drag.x += e.movementX; this.drag.y += e.movementY; } });
    canvas.addEventListener('pointerleave', () => { this.pointer = null; });
  }

  #point(e) { this.pointer = { x: e.clientX / innerWidth * 2 - 1, y: 1 - e.clientY / innerHeight * 2 }; }

  read(dt) {
    const out = ZERO(), smash = this.smashing(), game = smash && this.game, keys = game ? GAME : DRONE, more = ZERO();
    const pad = this.pad = [...navigator.getGamepads()].find((g) => g?.connected && g.mapping === 'standard') ?? null;
    this.squeeze = 0;
    if (pad) {
      const [lx, ly, rx, ry] = pad.axes.map(live), b = pad.buttons, menu = this.menu();
      if (lx || ly || rx || ry) this.pointer = null;
      if (game) { out.roll += lx; out.pitch -= ly; out.yaw += rx; out.gimbal -= ry; } else { out.yaw += lx; out.throttle -= ly; out.roll += rx; out.pitch -= ry; }
      if (smash) {
        more[game ? 'throttle' : 'gimbal'] = (b[5].pressed ? 1 : 0) - (b[4].pressed ? 1 : 0); // the shoulders do what the sticks leave over
        this.squeeze = Math.max(0, (b[6].value - 0.1) / 0.9);
        if (b[7].value < 0.25) this.#ready = true; else if (b[7].value > 0.45 && this.#ready && !menu) { this.#ready = false; this.act('throw'); }
      } else {
        out.gimbal += b[7].value - b[6].value;
        if (!menu) out.zoom += (b[12].pressed ? 1 : 0) - (b[13].pressed ? 1 : 0);
        this.#ready = false;
      }
      const what = menu ? MENU : smash ? SMASHING : FLYING;
      b.forEach((x, i) => { if (x.pressed && !this.#was[i] && what[i]) this.act(what[i]); this.#was[i] = x.pressed; });
      if (!b[8].pressed) this.#held = 0; else if (this.#held < 0.6 && (this.#held += dt) >= 0.6) this.act('high');
    } else this.#was = [];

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

    const rc = this.rc2.read();
    if (rc) {
      for (const k of ['throttle', 'yaw', 'pitch', 'roll']) out[k] += rc[k];
      out.gimbal += rc.dialL;
      out.zoom += rc.dialR;
    }
    for (const k in out) out[k] = Math.max(-1, Math.min(1, out[k]));
    this.source = rc ? 'DJI RC 2' : pad ? (/045e|xbox|xinput/i.test(pad.id) ? 'XBOX' : 'GAMEPAD') : 'KEYBOARD';
    return out;
  }

  /** The sticks when smashing: like a game, or like the drone. */
  setGame(on) { this.game = on; localStorage.setItem('drone_sticks', on ? 'game' : 'drone'); }

  /** A nudge in the hands. strong: the big motor, weak: the fine one, both 0 to 1. trigger: in the triggers, Xbox only. */
  rumble(ms, strong, weak = strong, trigger = 0) {
    const v = this.pad?.vibrationActuator;
    if (!v) return;
    const kind = trigger && v.effects?.includes('trigger-rumble') ? 'trigger-rumble' : 'dual-rumble';
    v.playEffect(kind, { duration: ms, strongMagnitude: strong, weakMagnitude: weak, leftTrigger: trigger, rightTrigger: trigger }).catch(() => {});
  }
}
