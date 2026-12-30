// The camera the way the one who flies likes it: how fast it turns, which way up is, how far behind the drone it hangs. The browser keeps it.
import { PALETTES } from './heat.js';

const STORE = 'drone_camera', SPEEDS = [0.25, 0.35, 0.5, 0.7, 1, 1.4, 2, 2.8], FAR = [0.7, 1, 1.5, 2.2, 3.3, 5, 7.5, 11], ZOOMS = [1, 1.5, 2, 3, 4];
export const VIEWS = ['DRONE CAMERA', 'BEHIND', 'PILOT'], NEAR = 1.55; // meters from the drone when it hangs right behind it
const next = (list, now, by) => { const at = list.reduce((r, v, i) => (Math.abs(Math.log(v / now)) < Math.abs(Math.log(list[r] / now)) ? i : r), 0); return list[Math.max(0, Math.min(list.length - 1, at + by))]; };

export class Look {
  view = 0; // the ones above. What follows is kept
  speed = 1;
  flip = false; // stick up looks down
  far = 1.5;
  marker = true; // does the heat camera point at the hottest spot?
  row = 0; // which line of the window is picked
  #keep;

  constructor(keep = globalThis.localStorage) {
    this.#keep = keep;
    try {
      const { speed, flip, far, marker } = JSON.parse(keep?.getItem(STORE) ?? '{}') ?? {};
      if (speed >= SPEEDS[0] && speed <= SPEEDS.at(-1)) this.speed = speed;
      if (far >= FAR[0] && far <= FAR.at(-1)) this.far = far;
      this.flip = flip === true;
      this.marker = marker !== false;
    } catch { /* then as usual */ }
  }

  save() { try { this.#keep?.setItem(STORE, JSON.stringify({ speed: this.speed, flip: this.flip, far: Math.round(this.far * 100) / 100, marker: this.marker })); } catch { /* it still works, only not next time */ } }

  /** The lines of the window. drone: whose zoom it is, feet(meters): how a length is written, stick: does a stick look up and down, or a trigger? heat: the heat camera, when it looks through that. lamp: { on, step() }. picture: more lines, { name, value, step(by), back() } */
  rows(drone, feet, stick = false, heat = null, lamp = null, glass = null, picture = []) {
    return [
      { name: 'VIEW', value: VIEWS[this.view], step: (by) => { this.view = (this.view + by + VIEWS.length) % VIEWS.length; } },
      this.view === 1 ? { name: 'DISTANCE', value: feet(NEAR * this.far), step: (by) => { this.far = next(FAR, this.far, by); } } : { name: 'ZOOM', value: this.view ? 'BY ITSELF' : `${drone.zoom.toFixed(1)}x`, off: this.view === 2, step: (by) => { drone.zoom = next(ZOOMS, drone.zoom, by); } },
      ...(heat ? [{ name: 'HEAT COLORS', value: PALETTES[heat.palette], step: (by) => { heat.next(by); } }, { name: 'HOT SPOT MARKER', value: this.marker ? 'ON' : 'OFF', step: () => { this.marker = !this.marker; } }] : []),
      ...(glass ? [{ name: 'HEAD-UP DISPLAY', value: glass.name, step: () => glass.step() }] : []),
      ...(lamp ? [{ name: 'LAMP', value: lamp.on ? 'ON' : 'OFF', step: () => lamp.step() }] : []),
      ...picture,
      { name: 'TURNING SPEED', value: `${Math.round(this.speed * 100)}%`, step: (by) => { this.speed = next(SPEEDS, this.speed, by); } },
      { name: stick ? 'STICK UP LOOKS' : 'RIGHT TRIGGER LOOKS', value: this.flip ? 'DOWN' : 'UP', step: () => { this.flip = !this.flip; } },
      { name: 'ALL OF IT', value: 'BACK TO NORMAL', one: true, step: () => { Object.assign(this, { speed: 1, flip: false, far: 1.5, marker: true }); drone.zoom = 1; for (const p of picture) p.back(); } },
    ];
  }

  /** How fast it turns right now: zoomed in, the same stick moves the picture just as much. */
  pace(zoom) { return this.speed / Math.max(1, this.view === 0 ? zoom : 1) ** 0.85; }

  /** The zoom keys move the camera itself when it hangs behind the drone. zoom: -1 to 1. */
  pull(zoom, dt) { if (this.view !== 1 || !zoom) return false; this.far = Math.max(FAR[0], Math.min(FAR.at(-1), this.far * Math.exp(-zoom * 1.4 * dt))); return true; }
}
