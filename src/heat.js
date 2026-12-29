// The heat camera. It does not see light but how warm things are: what the sun soaked, what the night sky cooled, walls of heated houses, whatever is alive.
// No public map knows temperatures, so they are worked out from what is known: the sun and the shadows, how dark a surface is, whether it is a leaf, a wall
// or a street, the time of day, and the weather. The numbers are degrees Celsius in here; the screen shows them in the units one flies with.
import { Vector2, Vector4 } from 'three';

export const PALETTES = ['WHITE HOT', 'BLACK HOT', 'IRONBOW', 'RAINBOW', 'ARCTIC', 'HOT SPOTS'];
const FIELDS = [64, 36], AGAIN = 90; // how fine the measuring grid is (finish.js), and how many milliseconds between two measurements

/** v: 0 to 1, from cold to warm. over: how many degrees above what counts as a hot spot. */
export const PALETTE = /* glsl */`
  const vec3 IRON[8] = vec3[8](vec3(0., 0., .02), vec3(.13, .01, .35), vec3(.42, .01, .54), vec3(.71, .10, .43), vec3(.91, .32, .13), vec3(.99, .62, .03), vec3(1., .89, .36), vec3(1., 1., .94));
  const vec3 BOW[8] = vec3[8](vec3(.02, .0, .20), vec3(.05, .16, .78), vec3(.0, .62, .86), vec3(.05, .74, .36), vec3(.62, .86, .10), vec3(1., .82, .05), vec3(.96, .33, .05), vec3(1., .93, .90));
  const vec3 POLE[8] = vec3[8](vec3(.01, .02, .12), vec3(.03, .12, .45), vec3(.08, .36, .72), vec3(.34, .56, .68), vec3(.60, .58, .54), vec3(.82, .56, .24), vec3(.97, .72, .24), vec3(1., .95, .74));
  vec3 paint(float v, float over) {
    float x = v * 7.; int i = int(min(floor(x), 6.)); float f = x - float(i);
    if (palette < .5) return vec3(v);
    if (palette < 1.5) return vec3(1. - v);
    if (palette < 2.5) return mix(IRON[i], IRON[i + 1], f);
    if (palette < 3.5) return mix(BOW[i], BOW[i + 1], f);
    if (palette < 4.5) return mix(POLE[i], POLE[i + 1], f);
    return mix(vec3(v * .72), mix(vec3(.95, .25, .02), vec3(1., .93, .35), smoothstep(0., 14., over)), smoothstep(-.6, .6, over));
  }`;

/** For the shaders of everything: how warm a spot is. */
export const WARM = /* glsl */`
  uniform float heatOn; uniform vec4 warmth, outside; // warmth: the air, how much the sun adds on black, how much the open sky takes, how much warmer the walls of heated houses are. outside: how much warmer it is indoors, how fast the air hides what is far away (1/m), what the ground still has from the day, snow
  float hidden(float t, float far) { return mix(warmth.x - .3, t, exp(-far * outside.y)); } // through air
  /** sun: how much of it arrives, 0 to 1. dark: how much of it is swallowed. leaf: 0 to 1. up: which way it looks, -1 to 1. free: how much of the sky it sees. */
  float warm(float sun, float dark, float leaf, float up, float free) {
    float flat0 = smoothstep(.93, .985, up), wall = (1. - smoothstep(.25, .6, abs(up))) * (1. - leaf);
    return warmth.x + warmth.y * sun * mix(.25 + .75 * dark, .20, leaf) - warmth.z * max(up, 0.) * free * mix(1., .22, leaf) + outside.z * flat0 * (1. - leaf) * (.4 + .6 * dark) + warmth.w * wall * (.45 + .9 * smoothstep(.62, .95, dark)) + (dark - .5) * .8 * (1. - leaf);
  }`;

/** How warm the air is, in degrees Celsius: coldest at sunrise, warmest in the middle of the afternoon. minutes: after midnight, day: of the year. */
export function airAt(minutes, day = 213, lat = 42.7) {
  const mean = 27 - Math.abs(lat) * 0.4 - (lat >= 0 ? 1 : -1) * 13 * Math.cos((day - 22) / 365.25 * 2 * Math.PI), h = minutes / 60, swing = h > 5 && h < 15 ? -Math.cos((h - 5) / 10 * Math.PI) : Math.cos(((h < 6 ? h + 24 : h) - 15) / 14 * Math.PI);
  return mean + 5.5 * swing;
}

export class Heat {
  on = false;
  palette = 0;
  span = new Vector2(0, 30); // what is black and what is white right now
  hotFrom = 20; // from there on it counts as a hot spot
  middle = null; // how warm it is at the cross
  hottest = null; // { x, y, t }: where on the screen, 0 to 1 from the top left
  #want = new Vector2(0, 30);
  #due = 0;
  #busy = false;
  #fresh = true;

  constructor(light) {
    const u = light.uniforms;
    this.u = { on: u.heatOn, warmth: u.warmth, outside: u.outside };
    const kept = PALETTES.indexOf(globalThis.localStorage?.getItem('drone_palette') ?? '');
    this.palette = Math.max(0, kept);
  }

  next(by = 1) { this.palette = (this.palette + by + PALETTES.length) % PALETTES.length; globalThis.localStorage?.setItem('drone_palette', PALETTES[this.palette]); return PALETTES[this.palette]; }

  switch(on) { this.on = on; this.u.on.value = on ? 1 : 0; this.#fresh = true; this.middle = this.hottest = null; }

  /** air: degrees. sun: how strong it is, 0 to 1 (1: a clear summer noon). clear: 1 a clear sky, 0 all clouds. snow: 0 to 1, how much of it lies there. thick: how much falls. */
  weather({ air, sun = 0, clear = 1, snow = 0, thick = 0 }) {
    this.air = air;
    this.u.warmth.value.set(air, 27 * sun, (1.2 + 5 * (1 - Math.min(1, sun * 2))) * (0.25 + 0.75 * clear), air < 12 ? Math.min(3.2, (20 - air) * 0.11) : 0.4);
    this.u.outside.value.set(21 - air, 1 / 4200 + thick / 900, snow > 0.5 ? 0 : 3.4 * (1 - Math.min(1, sun * 1.4)), snow);
  }

  /** Is it time to measure again? */
  ask(now = performance.now()) { if (this.#busy || now < this.#due) return false; this.#due = now + AGAIN; return true; }

  /** Takes the fields from the graphics card when they are there, without anything waiting for it. */
  async hear(renderer, target, chip) {
    this.#busy = true;
    const [w, h] = FIELDS, px = new Float32Array(4 * w * h);
    try { await renderer.readRenderTargetPixelsAsync(target, 0, 0, w, h, px); this.read(px, chip); } catch { /* next time */ } finally { this.#busy = false; }
  }

  /** px: four numbers per field from the bottom left: mean, hottest, coldest, which pixel of the field was the hottest. */
  read(px, chip) {
    const [w, h] = FIELDS, nx = Math.ceil(chip.x / w), ny = Math.ceil(chip.y / h), used = [Math.ceil(chip.x / nx), Math.ceil(chip.y / ny)], all = [];
    let best = -1e9, at = null;
    for (let j = 0; j < used[1]; j++) for (let i = 0; i < used[0]; i++) {
      const o = 4 * (j * w + i);
      all.push(px[o]);
      if (px[o + 1] > best) { best = px[o + 1]; at = { x: (i * nx + px[o + 3] % nx + 0.5) / chip.x, y: 1 - (j * ny + Math.floor(px[o + 3] / nx) + 0.5) / chip.y, t: best }; }
    }
    all.sort((a, b) => a - b);
    const part = (k) => all[Math.max(0, Math.min(all.length - 1, Math.round(k * (all.length - 1))))], lo = part(0.02), hi = part(0.985), mid = 4 * (Math.floor(used[1] / 2) * w + Math.floor(used[0] / 2));
    // something small and hot stands out against what is around it, but does not turn everything else black
    const room = Math.max(4, hi - lo, Math.min(16, (best - lo) * 0.42));
    this.#want.set(lo - 0.04 * room, lo + 1.02 * room);
    this.middle = px[mid];
    this.hottest = at;
    if (this.#fresh) { this.span.copy(this.#want); this.#fresh = false; }
  }

  /** It gets used to a new picture like an eye. */
  tick(dt) { this.span.lerp(this.#want, 1 - Math.exp(-dt / 0.45)); this.hotFrom = Math.max(this.span.x + 0.72 * (this.span.y - this.span.x), (this.air ?? 10) + 5); }
}

/** What the uniforms are to begin with. */
export const heatUniforms = () => ({ heatOn: { value: 0 }, warmth: { value: new Vector4(24, 0, 0, 0) }, outside: { value: new Vector4(0, 0, 0, 0) } });
export const degrees = (c, us = true) => (us ? `${Math.round(c * 9 / 5 + 32)}°F` : `${Math.round(c)}°C`);
