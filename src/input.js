// Sticks from everything that is plugged in: Xbox controller, DJI RC 2, keyboard. They add up, and each one rests at zero.
// Layout is DJI's "Mode 2": left stick climbs and turns, right stick moves.
import { RC2 } from './rc2.js';

const KEYS = { KeyW: ['throttle', 1], KeyS: ['throttle', -1], KeyA: ['yaw', -1], KeyD: ['yaw', 1], ArrowUp: ['pitch', 1], ArrowDown: ['pitch', -1], ArrowLeft: ['roll', -1],
  ArrowRight: ['roll', 1], KeyE: ['gimbal', 1], KeyQ: ['gimbal', -1], Equal: ['zoom', 1], Minus: ['zoom', -1] };
const ACTIONS = { Digit1: 'C', Digit2: 'N', Digit3: 'S', Digit4: 'high', KeyV: 'view', KeyH: 'home', KeyL: 'land', KeyR: 'reset', KeyG: 'ring', Backspace: 'undo', KeyO: 'rings', KeyX: 'wreck', KeyB: 'build', KeyP: 'kind',
  Space: 'throw', KeyT: 'slow', KeyM: 'heavier', KeyZ: 'clear', KeyJ: 'sound', Tab: 'areas', KeyK: 'keys',
  KeyN: 'light', Comma: 'earlier', Period: 'later', KeyU: 'units', KeyC: 'level', KeyF: 'full', Escape: 'back' };
// Xbox: A ring or throw, B back or the next kind of play, X view, Y home, LB/RB slower/faster, View reset and, held on, high up, Menu areas, left stick click land, right stick click level camera.
// D-pad left/right undo ring/next light, up/down zoom; when smashing left what to build, up build, down all back up, right slow motion
const PAD = { 0: 'a', 1: 'b', 2: 'view', 3: 'home', 4: 'slower', 5: 'faster', 8: 'reset', 9: 'areas', 10: 'land', 11: 'level', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
const MENU = { 0: 'pick', 12: 'prev', 13: 'next', 14: '', 15: '' }; // while the areas window is open: the D-pad walks through the list, A opens the area
const DEAD = 0.08;
const live = (x) => (Math.abs(x) < DEAD ? 0 : (x - Math.sign(x) * DEAD) / (1 - DEAD));
const typing = (t) => t?.closest?.('input,select,textarea');
const ZERO = () => ({ throttle: 0, yaw: 0, pitch: 0, roll: 0, gimbal: 0, zoom: 0 });

export class Input {
  rc2 = new RC2();
  pad = null;
  source = 'KEYBOARD';
  menu = () => false; // is the areas window open?
  zooms = () => true; // is the D-pad free for the zoom?
  #down = new Set();
  #soft = ZERO();
  #was = [];
  #wheel = 0;
  #held = 0; // seconds the View button is down

  constructor(act) {
    this.act = act;
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || (typing(e.target) && e.code !== 'Escape')) return;
      if (KEYS[e.code]) { this.#down.add(e.code); e.preventDefault(); } else if (ACTIONS[e.code]) { e.preventDefault(); if (!e.repeat || ACTIONS[e.code] === 'earlier' || ACTIONS[e.code] === 'later') act(ACTIONS[e.code]); }
    });
    addEventListener('keyup', (e) => this.#down.delete(e.code));
    addEventListener('blur', () => this.#down.clear());
    addEventListener('wheel', (e) => { if (!e.target.closest('.window')) this.#wheel -= Math.sign(e.deltaY) * 0.22; }, { passive: true });
    this.rc2.resume();
  }

  read(dt) {
    const out = ZERO();
    // keys are on or off, so they are rolled in and out like a thumb would
    for (const k in this.#soft) {
      let want = 0;
      for (const code of this.#down) if (KEYS[code][0] === k) want += KEYS[code][1];
      const go = Math.max(-1, Math.min(1, want)) - this.#soft[k], rate = (want === 0 ? 7 : 3.2) * dt;
      this.#soft[k] += Math.abs(go) < rate ? go : Math.sign(go) * rate;
      out[k] += this.#soft[k];
    }
    this.#wheel *= Math.exp(-dt / 0.12);
    out.gimbal += Math.max(-1, Math.min(1, this.#wheel * 4));

    const pad = this.pad = [...navigator.getGamepads()].find((g) => g?.connected && g.mapping === 'standard') ?? null;
    if (pad) {
      const [lx, ly, rx, ry] = pad.axes.map(live), b = pad.buttons;
      out.yaw += lx;
      out.throttle -= ly;
      out.roll += rx;
      out.pitch -= ry;
      out.gimbal += b[7].value - b[6].value;
      const menu = this.menu();
      if (!menu && this.zooms()) out.zoom += (b[12].pressed ? 1 : 0) - (b[13].pressed ? 1 : 0);
      b.forEach((x, i) => { const what = menu && i in MENU ? MENU[i] : PAD[i]; if (x.pressed && !this.#was[i] && what) this.act(what); this.#was[i] = x.pressed; });
      if (!b[8].pressed) this.#held = 0; else if (this.#held < 0.6 && (this.#held += dt) >= 0.6) this.act('high');
    } else this.#was = [];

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

  /** A nudge in the hands. strong: the big motor, weak: the fine one, both 0 to 1. trigger: in the triggers, Xbox only. */
  rumble(ms, strong, weak = strong, trigger = 0) {
    const v = this.pad?.vibrationActuator;
    if (!v) return;
    const kind = trigger && v.effects?.includes('trigger-rumble') ? 'trigger-rumble' : 'dual-rumble';
    v.playEffect(kind, { duration: ms, strongMagnitude: strong, weakMagnitude: weak, leftTrigger: trigger, rightTrigger: trigger }).catch(() => {});
  }
}
