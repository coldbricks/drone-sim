// What smashing sounds like. Made from noise and tones on the spot, no files. It takes its time over the distance, like real sound.
// Browsers stay silent until the first key or click on a page.
import { MADE } from './kit.js';

const VOICES = 26, SOUND = 343; // at once, and meters per second
// noise: band in Hz, how narrow, how long it rings in seconds, how loud. tone: from, to in Hz, how long, how loud.
const KIND = {
  [MADE.brick]: { noise: [950, 0.7, 0.16, 0.9], tone: [120, 60, 0.12, 0.5] },
  [MADE.concrete]: { noise: [420, 0.6, 0.32, 1], tone: [82, 36, 0.4, 0.9] },
  [MADE.wood]: { noise: [620, 2.2, 0.09, 1], tone: [235, 170, 0.1, 0.8] },
  [MADE.steel]: { noise: [700, 0.5, 0.22, 0.8], tone: [64, 30, 0.5, 1], ring: [317, 523, 911] },
  [MADE.plastic]: { noise: [2700, 1.1, 0.045, 0.8], tone: [980, 700, 0.03, 0.25] },
  [MADE.glass]: { noise: [5200, 0.7, 0.13, 1], tone: [2600, 1900, 0.03, 0.3], ring: [2917, 4133, 5279, 6841], chips: 7 },
  [MADE.stone]: { noise: [560, 0.6, 0.26, 1], tone: [96, 44, 0.32, 0.9] },
  [MADE.sheet]: { noise: [1500, 0.6, 0.2, 1], tone: [150, 90, 0.16, 0.6], ring: [431, 687, 1240] },
  [MADE.plaster]: { noise: [520, 0.5, 0.12, 0.8], tone: [130, 80, 0.09, 0.5] },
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
    // the rumble of everything that comes down at once
    const n = c.createBufferSource(), low = c.createBiquadFilter(), mid = c.createBiquadFilter(), lg = c.createGain(), mg = c.createGain(), roar = this.roaring = c.createGain();
    n.buffer = noise;
    n.loop = true;
    low.type = 'lowpass';
    low.frequency.value = 95;
    mid.type = 'bandpass';
    mid.frequency.value = 520;
    mid.Q.value = 0.4;
    lg.gain.value = 2.6;
    mg.gain.value = 0.3;
    roar.gain.value = 0;
    n.connect(low).connect(lg).connect(roar);
    n.connect(mid).connect(mg).connect(roar);
    roar.connect(all);
    n.start();
    return c;
  }

  /** How loud the rumble is, 0 to 1. slow: 1, or less in slow motion. */
  roar(level, far, slow = 1) {
    if (this.ctx?.state !== 'running') return;
    const v = this.on ? Math.min(1, level) * Math.min(1, 40 / (far + 15)) : 0;
    if (Math.abs(v - (this.was ?? 0)) < 0.004 && v) return;
    this.was = v;
    this.roaring.gain.setTargetAtTime(v < 0.004 ? 0 : v, this.ctx.currentTime + Math.min(0.5, far / SOUND), 0.05 + 0.1 / (0.3 + slow));
  }

  /** The motors. hum: what they sound like (fleet.js), on: do they run, full: how fast it flies for what it can, push: how hard they work, both 0 to 1. far: meters. */
  motor(hum, on, full, push, far, slow = 1) {
    const c = this.ctx;
    if (c?.state !== 'running') return;
    if (!this.motors) { // two tones that are not quite the same, one above them, and the rush of air
      const tone = c.createGain(), dull = c.createBiquadFilter(), air = c.createGain(), band = c.createBiquadFilter(), n = c.createBufferSource(), all = [['sawtooth', 1, 0.4], ['sawtooth', 1.013, 0.34], ['triangle', 2.02, 0.5], ['square', 0.5, 0.12]].map(([type, times, loud]) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; g.gain.value = loud; o.connect(g).connect(dull); o.start(); return { o, times }; });
      dull.type = 'lowpass';
      band.type = 'bandpass';
      band.Q.value = 0.5;
      n.buffer = this.noise;
      n.loop = true;
      tone.gain.value = air.gain.value = 0;
      dull.connect(tone).connect(this.all);
      n.connect(band).connect(air).connect(this.all);
      n.start();
      this.motors = { tone, dull, air, band, all, t: 0 };
    }
    const m = this.motors, now = c.currentTime;
    if (now - m.t < 0.03) return;
    m.t = now;
    const work = on && this.on ? Math.min(1, 0.25 + 0.55 * full + 0.45 * push) : 0, hz = (hum.from + (hum.to - hum.from) * work) * (0.35 + 0.65 * slow), near = Math.min(1, 6 / (far + 5)), to = (p, v, s = 0.06) => p.setTargetAtTime(v, now, s);
    for (const { o, times } of m.all) to(o.frequency, hz * times);
    to(m.dull.frequency, hz * (hum.jet ? 3 : 5 + 4 * work) * (0.4 + 0.6 * near));
    to(m.tone.gain, work ? hum.tone * (0.5 + 0.5 * work) * near : 0, 0.09);
    to(m.band.frequency, (hum.jet ? 170 + 900 * work : 700 + 1500 * full) * (0.4 + 0.6 * slow));
    to(m.air.gain, work ? hum.air * (hum.jet ? work * work : full * full) * 2 * near : 0, 0.09);
  }

  /** The shutter button: it opens and closes. */
  shutter() {
    const c = this.ctx;
    if (!this.on || c?.state !== 'running') return;
    for (const [at, high, loud] of [[0, 3600, 0.34], [0.075, 2400, 0.24]]) {
      const n = c.createBufferSource(), band = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at;
      n.buffer = this.noise;
      band.type = 'bandpass';
      band.frequency.value = high;
      band.Q.value = 1.4;
      g.gain.setValueAtTime(loud, t);
      g.gain.exponentialRampToValueAtTime(1e-4, t + 0.035);
      n.connect(band).connect(g).connect(this.all);
      n.start(t, Math.random());
      n.stop(t + 0.04);
    }
  }

  /** An explosion. */
  boom(far, slow = 1) {
    const c = this.ctx;
    if (!this.on || c?.state !== 'running') return;
    const t = c.currentTime + far / SOUND, loud = Math.min(1, 60 / (far + 25)), long = 2.4 / (0.4 + 0.6 * slow);
    const n = c.createBufferSource(), low = c.createBiquadFilter(), g = c.createGain(), o = c.createOscillator(), og = c.createGain();
    n.buffer = this.noise;
    n.loop = true;
    low.type = 'lowpass';
    low.frequency.setValueAtTime(2600 * Math.min(1, 80 / (far + 30)) + 200, t);
    low.frequency.exponentialRampToValueAtTime(70, t + long);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1.7 * loud, t + 0.004);
    g.gain.exponentialRampToValueAtTime(1e-4, t + long);
    o.frequency.setValueAtTime(74 * (0.5 + 0.5 * slow), t);
    o.frequency.exponentialRampToValueAtTime(24, t + 0.7);
    og.gain.setValueAtTime(0, t);
    og.gain.linearRampToValueAtTime(1.5 * loud, t + 0.006);
    og.gain.exponentialRampToValueAtTime(1e-4, t + 1.1);
    n.connect(low).connect(g).connect(this.all);
    o.connect(og).connect(this.all);
    n.start(t, Math.random());
    n.stop(t + long);
    o.start(t);
    o.stop(t + 1.2);
  }

  /** hard: 0 to 1. far: meters. slow: 1, or less in slow motion: everything deeper and longer. */
  hit(hard, made, far, slow = 1) {
    const c = this.ctx, loud = Math.min(1, hard * hard * 1.6) * Math.min(1, 14 / (far + 6));
    if (!this.on || c?.state !== 'running' || loud < 0.004) return;
    const now = c.currentTime, t = now + far / SOUND + Math.random() * 0.006;
    this.#ends = this.#ends.filter((e) => e > now);
    if (this.#ends.length >= VOICES || (now - this.#last < 0.004 && loud < 0.1)) return;
    this.#last = now;
    const { noise, tone, ring, chips = 0 } = KIND[made] ?? KIND[MADE.concrete], deep = (1.25 - 0.5 * hard) * (0.4 + 0.6 * slow) * (0.9 + Math.random() * 0.2), long = (0.7 + 0.9 * hard) / (0.35 + 0.65 * slow), dull = Math.min(1, 60 / (far + 20) + 0.25); // big things sound deep, far ones dull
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
    for (let i = 0; i < chips; i++) { // shards that land one after the other
      const o = c.createOscillator(), g = c.createGain(), at = t + (0.05 + 0.75 * Math.random()) * long, f = 2400 + 5200 * Math.random();
      o.frequency.value = f * (0.4 + 0.6 * slow);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(loud * 0.05 * Math.random(), at + 0.001);
      g.gain.exponentialRampToValueAtTime(1e-5, at + 0.05 + 0.1 * Math.random());
      o.connect(g).connect(this.all);
      o.start(at);
      o.stop(at + 0.16);
    }
    this.#ends.push(t + Math.max(l, tone[2] * long * 1.8));
  }
}
