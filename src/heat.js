// The heat camera. It does not see light but how warm things are: what the sun soaked, what the night sky cooled, walls of heated houses, whatever is alive.
// No public map knows temperatures, so they are worked out from what is known: the sun and the shadows, how dark a surface is, whether it is a leaf, a wall
// or a street, the time of day, and the weather. The numbers are degrees Celsius in here; the screen shows them in the units one flies with.
import { Vector2, Vector4 } from 'three';

export const PALETTES = ['WHITE HOT', 'BLACK HOT', 'IRONBOW', 'RAINBOW', 'ARCTIC', 'HOT SPOTS'];
/** From cold to hot, eight steps each. */
const RAMPS = {
  IRON: [[0, 0, 0.02], [0.13, 0.01, 0.35], [0.42, 0.01, 0.54], [0.71, 0.1, 0.43], [0.91, 0.32, 0.13], [0.99, 0.62, 0.03], [1, 0.89, 0.36], [1, 1, 0.94]],
  BOW: [[0.02, 0, 0.2], [0.05, 0.16, 0.78], [0, 0.62, 0.86], [0.05, 0.74, 0.36], [0.62, 0.86, 0.1], [1, 0.82, 0.05], [0.96, 0.33, 0.05], [1, 0.93, 0.9]],
  POLE: [[0.01, 0.02, 0.12], [0.03, 0.12, 0.45], [0.08, 0.36, 0.72], [0.34, 0.56, 0.68], [0.6, 0.58, 0.54], [0.82, 0.56, 0.24], [0.97, 0.72, 0.24], [1, 0.95, 0.74]],
}, dot = (v) => (Number.isInteger(v) ? `${v}.` : String(v));

/** The color of a temperature, as on the screen: v from 0 to 1, over: degrees above what counts as a hot spot. The same as paint() below. */
export function paint(palette, v, over = -99) {
  const ramp = Object.values(RAMPS)[palette - 2], x = v * 7, i = Math.min(6, Math.floor(x));
  if (palette < 2) return Array(3).fill(palette ? 1 - v : v);
  if (ramp) return ramp[i].map((c, k) => c + (ramp[i + 1][k] - c) * (x - i));
  return over > 0 ? [0.95, 0.25, 0.02].map((c, k) => c + ([1, 0.93, 0.35][k] - c) * Math.min(1, over / 14)) : Array(3).fill(v * 0.72);
}

const FIELDS = [64, 36], AGAIN = 90; // how fine the measuring grid is (finish.js), and how many milliseconds between two measurements

/** v: 0 to 1, from cold to warm. over: how many degrees above what counts as a hot spot. */
export const PALETTE = /* glsl */`
${Object.entries(RAMPS).map(([k, r]) => `const vec3 ${k}[8] = vec3[8](${r.map((c) => `vec3(${c.map(dot).join()})`).join()});`).join('\n  ')}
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
    float lawn = leaf * flat0, ground = flat0 * (1. - leaf); // a lawn gets colder than the air at night, asphalt keeps the day for hours, leaves hang in the air and are as warm as it is
    return warmth.x + warmth.y * sun * mix(.25 + .75 * dark, .20, leaf) - warmth.z * max(up, 0.) * free * mix(mix(1., .16, leaf - lawn), .5, ground * (1. - outside.w)) + outside.z * ground * (.35 + .65 * dark) + warmth.w * wall * (.45 + .9 * smoothstep(.62, .95, dark)) + (dark - .5) * .8 * (1. - leaf);
  }`;

/** How warm the air is, in degrees Celsius: coldest at sunrise, warmest in the middle of the afternoon. minutes: after midnight, day: of the year. */
export function airAt(minutes, day = 213, lat = 42.7) {
  const mean = 27 - Math.abs(lat) * 0.4 - (lat >= 0 ? 1 : -1) * 13 * Math.cos((day - 22) / 365.25 * 2 * Math.PI), h = minutes / 60, swing = h > 5 && h < 15 ? -Math.cos((h - 5) / 10 * Math.PI) : Math.cos(((h < 6 ? h + 24 : h) - 15) / 14 * Math.PI);
  return mean + 5.5 * swing;
}

/** Where the horizon runs in the picture of a camera: what has a x + b y + c > 0 lies above it, x and y from -1 to 1. */
export const horizon = ({ projectionMatrix: { elements: p }, matrixWorld: { elements: m } }) => [m[1] / p[0], m[5] / p[5], m[1] * p[8] / p[0] + m[5] * p[9] / p[5] - m[9]];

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
    this.u = { on: u.heatOn, warmth: u.warmth, outside: u.outside, vault: u.vault };
    const kept = PALETTES.indexOf(globalThis.localStorage?.getItem('drone_palette') ?? '');
    this.palette = Math.max(0, kept);
  }

  next(by = 1) { this.palette = (this.palette + by + PALETTES.length) % PALETTES.length; globalThis.localStorage?.setItem('drone_palette', PALETTES[this.palette]); return PALETTES[this.palette]; }

  switch(on) { this.on = on; this.u.on.value = on ? 1 : 0; this.#fresh = true; this.middle = this.hottest = null; }

  /** air: degrees. sun: how strong it is, 0 to 1 (1: a clear summer noon). clear: 1 a clear sky, 0 all clouds. snow: 0 to 1, how much of it lies there. thick: how much falls. */
  weather({ air, sun = 0, clear = 1, snow = 0, thick = 0 }) {
    this.air = air;
    this.u.warmth.value.set(air, 27 * sun, (1.2 + 3.2 * (1 - Math.min(1, sun * 2))) * (0.25 + 0.75 * clear), air < 12 ? Math.min(3.2, (20 - air) * 0.11) : 0.4);
    this.u.vault.value = 5 + 42 * clear; // a clear sky is very cold, clouds are nearly as warm as the air
    this.u.outside.value.set(21 - air, 1 / 4200 + thick / 900, snow > 0.5 ? 0 : 7 * (1 - Math.min(1, sun * 1.4)), snow);
  }

  /** Is it time to measure again? */
  ask(now = performance.now()) { if (this.#busy || now < this.#due) return false; this.#due = now + AGAIN; return true; }

  /** Takes the fields from the graphics card when they are there, without anything waiting for it. */
  async hear(renderer, target, chip, camera) {
    this.#busy = true;
    const [w, h] = FIELDS, px = new Float32Array(4 * w * h), line = horizon(camera);
    try { await renderer.readRenderTargetPixelsAsync(target, 0, 0, w, h, px); this.read(px, chip, line); } catch { /* next time */ } finally { this.#busy = false; }
  }

  /** px: four numbers per field from the bottom left: mean, hottest, coldest, which pixel of the field was the hottest. The sky is so cold that it would leave nothing for the rest, so only what lies below the horizon counts. */
  read(px, chip, [a, b, c] = [0, 0, -1]) {
    const [w, h] = FIELDS, nx = Math.ceil(chip.x / w), ny = Math.ceil(chip.y / h), used = [Math.ceil(chip.x / nx), Math.ceil(chip.y / ny)], dx = nx / chip.x, dy = ny / chip.y, top = c + Math.abs(a) * dx + Math.abs(b) * dy,
      all = [], ground = [];
    let best = -1e9, at = null;
    for (let j = 0; j < used[1]; j++) for (let i = 0; i < used[0]; i++) {
      const o = 4 * (j * w + i);
      (a * ((2 * i + 1) * dx - 1) + b * ((2 * j + 1) * dy - 1) + top < 0 ? ground : all).push(px[o]);
      const y = 1 - (j + 0.5) / used[1];
      if (px[o + 1] > best && y > 0.1 && y < 0.86) { // not under the instruments
        best = px[o + 1]; at = { x: (i * nx + px[o + 3] % nx + 0.5) / chip.x, y: 1 - (j * ny + Math.floor(px[o + 3] / nx) + 0.5) / chip.y, t: best }; }
    }
    this.middle = px[4 * (Math.floor(used[1] / 2) * w + Math.floor(used[0] / 2))];
    this.hottest = at;
    const seen = ground.length > 60 ? ground : all;
    if (seen === all && !this.#fresh) return; // nothing but sky: it stays as it was
    seen.sort((a, b) => a - b);
    const part = (k) => seen[Math.max(0, Math.min(seen.length - 1, Math.round(k * (seen.length - 1))))], lo = Math.max(part(0.02), (this.air ?? 10) - 11), hi = Math.max(lo + 8, part(0.985)), // and where all is as cold, it stays dark
      // something small and hot stands out against what is around it, but does not turn everything else black
      room = Math.max(4, hi - lo, Math.min(16, (best - lo) * 0.42));
    this.#want.set(lo - 0.04 * room, lo + 1.02 * room);
    if (this.#fresh) { this.span.copy(this.#want); this.#fresh = false; }
  }

  /** It gets used to a new picture like an eye. */
  tick(dt) { this.span.lerp(this.#want, 1 - Math.exp(-dt / (this.span.distanceTo(this.#want) > 6 ? 0.12 : 0.45))); this.hotFrom = Math.max(this.span.x + 0.72 * (this.span.y - this.span.x), (this.air ?? 10) + 5); }
}

/** What the uniforms are to begin with. */
export const heatUniforms = () => ({ heatOn: { value: 0 }, warmth: { value: new Vector4(24, 0, 0, 0) }, outside: { value: new Vector4(0, 0, 0, 0) }, vault: { value: 45 } });
export const degrees = (c, us = true) => (us ? `${Math.round(c * 9 / 5 + 32)}°F` : `${Math.round(c)}°C`);
