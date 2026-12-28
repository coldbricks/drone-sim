// What smashing sounds like. Made from noise and tones on the spot, no files. It takes its time over the distance, like real sound.
// Browsers stay silent until the first key or click on a page.
import { MADE } from './plans.js';

const VOICES = 26, SOUND = 343; // at once, and meters per second
// noise: band in Hz, how narrow, how long it rings in seconds, how loud. tone: from, to in Hz, how long, how loud.
const KIND = {
  [MADE.brick]: { noise: [950, 0.7, 0.16, 0.9], tone: [120, 60, 0.12, 0.5] },
  [MADE.concrete]: { noise: [420, 0.6, 0.32, 1], tone: [82, 36, 0.4, 0.9] },
  [MADE.wood]: { noise: [620, 2.2, 0.09, 1], tone: [235, 170, 0.1, 0.8] },
  [MADE.steel]: { noise: [700, 0.5, 0.22, 0.8], tone: [64, 30, 0.5, 1], ring: [317, 523, 911] },
  [MADE.plastic]: { noise: [2700, 1.1, 0.045, 0.8], tone: [980, 700, 0.03, 0.25] },
};

export class Ears {
  on = localStorage.getItem('drone_sound') !== 'off';
  #ends = []; // when each voice is done
  #last = 0;

  constructor() { for (const kind of ['pointerdown', 'keydown']) addEventListener(kind, () => this.wake(), true); }

  /** Called by a key or a click: from then on it can be heard. */
  wake() {
    if (!this.on) return;
    this.ctx ??= this.#make();
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  toggle() {
    this.on = !this.on;
    localStorage.setItem('drone_sound', this.on ? 'on' : 'off');
    if (this.on) this.wake(); else this.ctx?.suspend();
    return this.on;
  }

  #make() {
    const c = new AudioContext(), out = this.out = c.createDynamicsCompressor(), all = this.all = c.createGain(), noise = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    out.threshold.value = -16;
    out.ratio.value = 7;
    all.gain.value = 0.55;
    all.connect(out).connect(c.destination);
    return c;
  }

  /** hard: 0 to 1. far: meters. slow: 1, or less in slow motion: everything deeper and longer. */
  hit(hard, made, far, slow = 1) {
    const c = this.ctx, loud = Math.min(1, hard * hard * 1.6) * Math.min(1, 14 / (far + 6));
    if (!this.on || c?.state !== 'running' || loud < 0.004) return;
    const now = c.currentTime, t = now + far / SOUND + Math.random() * 0.006;
    this.#ends = this.#ends.filter((e) => e > now);
    if (this.#ends.length >= VOICES || (now - this.#last < 0.004 && loud < 0.1)) return;
    this.#last = now;
    const { noise, tone, ring } = KIND[made], deep = (1.25 - 0.5 * hard) * (0.4 + 0.6 * slow) * (0.9 + Math.random() * 0.2), long = (0.7 + 0.9 * hard) / (0.35 + 0.65 * slow), dull = Math.min(1, 60 / (far + 20) + 0.25); // big things sound deep, far ones dull
    const env = (volume, length) => { const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(volume, t + 0.002); g.gain.exponentialRampToValueAtTime(1e-4, t + length); g.connect(this.all); return g; };
    const n = c.createBufferSource(), band = c.createBiquadFilter(), l = noise[2] * long * 2.2;
    n.buffer = this.noise;
    n.loop = true;
    band.type = 'bandpass';
    band.frequency.value = noise[0] * deep * dull;
    band.Q.value = noise[1];
    n.connect(band).connect(env(loud * noise[3], l));
    n.start(t, Math.random() * 1.9);
    n.stop(t + l);
    const sing = (from, to, volume, length) => { const o = c.createOscillator(); o.frequency.setValueAtTime(from * deep, t); o.frequency.exponentialRampToValueAtTime(to * deep, t + length); o.connect(env(volume, length)); o.start(t); o.stop(t + length); };
    sing(tone[0], tone[1], loud * tone[3], tone[2] * long * 1.8);
    for (const f of ring ?? []) sing(f, f * 0.998, loud * 0.07, 0.8 * long);
    this.#ends.push(t + Math.max(l, tone[2] * long * 1.8));
  }
}
