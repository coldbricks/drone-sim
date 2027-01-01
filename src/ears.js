// What smashing sounds like: noise and tones made on the spot, and for the big moments longer pieces from web/noises. It takes its time over the distance, like real sound.
// Browsers stay silent until the first key or click on a page.
import { LEAF, MADE } from './kit.js';
import { KNOBS, Mixer } from './mixer.js';
import { LOOPS, RATE } from './sirens.js';

const VOICES = 26, SOUND = 343, ALL = 0.55; // at once, meters per second, and how loud all of it is
const LARGE = Array.from({ length: 11 }, (_, k) => `blast-${k + 1}`), SMALL = Array.from({ length: 11 }, (_, k) => `blast-${k + 12}`); // real explosions from old film sound: long ones that roll on, and short dry ones, see tools/film_booms.py
export const OURS = ['blast', 'debris', 'collapse', 'beam', 'window', 'fire', 'meteor', 'splash', 'flyby', ...LARGE, ...SMALL]; // web/noises, the first nine worked out by tools/noises.py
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
  [LEAF]: { noise: [3400, 0.45, 0.34, 0.55], tone: [150, 95, 0.05, 0.12] },
};

// Calm tones for what a pilot should know, as in a cockpit: small soft bells, and all their notes belong to one chord, G minor with a seventh. [Hz, when, how loud]
const [G3, B3, F4, G4, B4, C5, D5, F5, G5] = [196, 233.08, 349.23, 392, 466.16, 523.25, 587.33, 698.46, 783.99];
const BELL = [[1, 1, 1.25], [2, 0.2, 0.55], [3.01, 0.06, 0.22]]; // its tones: how many times as high, how loud, how long it rings (s)
export const CHIMES = {
  on: [[G4, 0, 0.8], [D5, 0.15, 0.9]], // the engines run
  off: [[D5, 0, 0.8], [G4, 0.17, 0.8]],
  now: [[F5, 0, 1], [B4, 0.14, 0.9], [F5, 0.28, 1]], // it has to be done now
  careful: [[B4, 0, 0.9], [F4, 0.22, 0.9]],
  there: [[C5, 0, 0.6], [G5, 0.13, 0.55]], // where it was sent to
  ring: [[G5, 0, 0.45]],
  good: [[G4, 0, 0.7], [B4, 0.12, 0.7], [D5, 0.24, 0.8], [G5, 0.4, 0.9]], // found, finished
  no: [[B3, 0, 0.9], [G3, 0.19, 0.9]],
  near: [[G4, 0, 0.5]], // an obstacle, more often the closer it is
};

/** Which one comes next: none of those that were just heard, so forty explosions in a row never sound like one that is played forty times. all: their names, heard: what was played, the newest last. */
export function another(all, heard, luck = Math.random) {
  const not = heard.slice(Math.max(0, heard.length - Math.floor(0.6 * all.length))), free = all.filter((k) => !not.includes(k));
  return free[Math.min(free.length - 1, Math.floor(luck() * free.length))];
}

export class Ears {
  on = localStorage.getItem('drone_sound') !== 'off';
  #ends = []; // when each voice is done
  #tapes = {}; // real sounds, see files()
  #names = [];
  #rung = {}; // when each of them was last played
  #blasts = []; // the last explosions: { name, at }
  #last = 0;
  #kept = null; // what plays for the ears while the sound of a clip is made
  at = null; // the second of the clip that is made right now
  mixer = new Mixer(); // how loud each kind of sound is
  bus = {}; // where each kind goes: motor, tower, pilots, room, world, crash, bells
  #meters = new Map();

  constructor() { this.mixer.turned = (k) => this.#turn(k); for (const kind of ['pointerdown', 'keydown']) addEventListener(kind, () => this.wake(), true); }

  /** Called by a key or a click: from then on it can be heard. */
  wake() {
    if (!this.on) return;
    if (!this.ctx) { this.ctx = this.#make(); this.#load(); }
    if (this.at === null && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  toggle() {
    this.on = !this.on;
    localStorage.setItem('drone_sound', this.on ? 'on' : 'off');
    if (this.on) this.wake(); else this.ctx?.suspend();
    return this.on;
  }

  /** Quiet while nobody wears the headset. What the user has chosen stays as it is. */
  hush(quiet) { if (quiet) this.ctx?.suspend(); else if (this.on) this.ctx?.resume().catch(() => {}); }

  #turn(k) { const c = this.ctx, to = k === 'all' ? this.all : this.bus[k]; if (c && to) to.gain.setTargetAtTime(this.mixer.gain(k) * (k === 'all' ? ALL : 1), c.currentTime, 0.03); }
  /** How loud a voice of the computer has to be, which does not come through here. */
  loud(k) { return this.mixer.gain(k) * this.mixer.gain('all'); }
  /** How loud it is on that knob right now, 0 to 1, for a needle: 60 dB in all. */
  level(k) {
    const c = this.ctx, from = k === 'all' ? this.all : this.bus[k];
    if (!this.on || !from || c.state !== 'running') return 0;
    let m = this.#meters.get(from);
    if (!m) { m = { a: c.createAnalyser() }; m.a.fftSize = 1024; m.x = new Float32Array(1024); from.connect(m.a); this.#meters.set(from, m); }
    m.a.getFloatTimeDomainData(m.x);
    let s = 0;
    for (const v of m.x) s += v * v;
    return Math.max(0, Math.min(1, 1 + Math.log10(s / 1024 + 1e-12) / 6));
  }

  /** What plays now, by the clock of the clip or by the one of the sound card. */
  get #plays() { return this.at !== null || this.ctx?.state === 'running'; }
  get #now() { return this.at ?? this.ctx.currentTime; }

  /** From here on nothing is heard, it goes into the sound of a clip. Say `at` for every picture. seconds: how long it can get at most. */
  record(seconds, rate) {
    const { ctx, out, all, bus, noise, bells, roaring, motors, rush, blades, burning, around, was, burnt, on } = this;
    this.#kept = { ctx, out, all, bus, noise, bells, roaring, motors, rush, blades, burning, around, was, burnt, on };
    this.motors = this.rush = this.blades = this.burning = this.around = this.was = this.burnt = undefined;
    this.#ends = [];
    this.#rung = {};
    this.#last = 0;
    this.#heard = this.#horns;
    this.#horns = new Map();
    this.on = true;
    this.at = 0;
    this.ctx = this.#make(new OfflineAudioContext(2, Math.ceil(seconds * rate), rate));
    this.all.gain.value = 0.6;
  }

  /** Back to the ears. Gives all that would have been heard, as an AudioBuffer, or nothing if nobody wants it. */
  recorded(wanted = true) {
    const c = this.ctx, { on, ...rest } = this.#kept;
    Object.assign(this, rest, { on, at: null });
    this.#kept = null;
    this.#horns = this.#heard;
    this.#ends = [];
    this.#rung = {};
    this.#last = 0;
    return wanted ? c.startRendering() : null;
  }

  #make(c = new AudioContext()) {
    const out = this.out = c.createDynamicsCompressor(), all = this.all = c.createGain(), noise = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    out.threshold.value = -16;
    out.ratio.value = 7;
    all.gain.value = ALL * this.mixer.gain('all');
    all.connect(out).connect(c.destination);
    this.bus = Object.fromEntries(Object.keys(KNOBS).filter((k) => k !== 'all').map((k) => { const g = c.createGain(); g.gain.value = this.mixer.gain(k); g.connect(all); return [k, g]; }));
    // the bells ring in a small room
    const bells = this.bells = c.createGain(), dull = c.createBiquadFilter(), late = c.createDelay(0.3), again = c.createGain(), far = c.createGain();
    bells.gain.value = 0.2;
    dull.type = 'lowpass';
    dull.frequency.value = 2400;
    late.delayTime.value = 0.093;
    again.gain.value = 0.36;
    far.gain.value = 0.3;
    bells.connect(dull).connect(this.bus.bells);
    dull.connect(late).connect(again).connect(late);
    late.connect(far).connect(this.bus.bells);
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
    roar.connect(this.bus.crash);
    n.start();
    return c;
  }

  /** Recordings that lie in web/sounds, if somebody put some there. names: without .mp3. For what is missing there is one of ours. They come on top of what is made here, or take its place. */
  files(names) { this.#names = [...names.map((n) => `sounds/${n}`), ...OURS.filter((n) => !names.includes(n)).map((n) => `noises/${n}`)]; if (this.ctx) this.#load(); }
  async #load() { for (const name of this.#names.splice(0)) try { this.#tapes[name.split('/')[1]] = await this.ctx.decodeAudioData(await (await fetch(`${name}.mp3`)).arrayBuffer()); } catch (err) { console.warn(`${name}.mp3 cannot be played`, err); } }

  /** Plays one of them if it is there, and says whether it does. rest: so many seconds it is not played again. after: later than now, from: where it begins, long: when it fades out, swell: in how many seconds it grows, all in seconds. */
  #tape(name, { loud = 1, far = 0, slow = 1, rest = 0, after = 0, from = 0, long = 0, swell = 0, pitch = 1, to = 'crash' } = {}) {
    const c = this.ctx, b = this.#tapes[name];
    if (!b || !this.on || !this.#plays) return false;
    if (this.#now < (this.#rung[name] ?? -Infinity) + rest) return true; // never played yet: a clip begins at zero
    this.#rung[name] = this.#now;
    const s = c.createBufferSource(), low = c.createBiquadFilter(), g = c.createGain(), t = this.#now + after + far / SOUND, v = loud * Math.min(1, 45 / (far + 20));
    s.buffer = b;
    s.playbackRate.value = pitch * (0.45 + 0.55 * slow) * (0.95 + 0.1 * Math.random());
    low.type = 'lowpass';
    low.frequency.value = 400 + 15000 * Math.min(1, 50 / (far + 25)) * slow; // air swallows the high tones first
    g.gain.setValueAtTime(swell ? 0.02 * v : v, t);
    if (swell) g.gain.exponentialRampToValueAtTime(v, t + swell);
    s.connect(low).connect(g).connect(this.bus[to]);
    s.start(t, from);
    if (long) { g.gain.setTargetAtTime(0, t + long, 0.07); s.stop(t + long + 0.5); }
    return true;
  }

  /** An animal that is glad to be found. */
  voice(name, far) { this.#tape(name, { loud: 0.9, far: 0.5 * far, after: 0.9, to: 'world' }); }

  /** The meteor on its way: so many seconds until it hits. */
  falls(seconds) { this.#tape('meteor', { loud: 1.1, swell: seconds, long: seconds, from: 1 }); }

  /** A big plane with four propellers comes over low: so many seconds until it is right overhead. close: how far away it is then, in meters, speed: in meters per second. It grows, it drops in pitch as it passes, and it leaves. */
  flyby(over, close = 120, speed = 75) {
    const c = this.ctx;
    if (!this.on || !this.#plays) return;
    const t = this.#now + 0.02, long = over + 9, n = 64, step = Array.from({ length: n }, (_, i) => { const x = speed * (i / (n - 1) * long - over), far = Math.hypot(x, close); return { pitch: SOUND / (SOUND + speed * x / far), loud: ((close + 50) / (far + 50)) ** 1.7, clear: 160 + 3800 * (close / far) ** 1.5 }; });
    const curve = (k, by = 1) => Float32Array.from(step, (s) => s[k] * by), all = c.createGain(), low = c.createBiquadFilter(), tape = this.#tape('flyby', { loud: 2, from: Math.max(0, 5.7 - over), after: Math.max(0, over - 5.7) }); // there it is overhead after 5.7 seconds
    low.type = 'lowpass';
    low.frequency.setValueCurveAtTime(curve('clear'), t, long);
    all.gain.setValueCurveAtTime(curve('loud', tape ? 0.35 : 0.9), t, long);
    all.gain.setTargetAtTime(0, t + long + 0.01, 0.4);
    low.connect(all).connect(this.bus.crash);
    for (const [hz, v, type] of [[67.3, 0.34, 'sawtooth'], [68.1, 0.34, 'sawtooth'], [136.4, 0.13, 'sawtooth'], [34, 0.3, 'sine']]) { // four of them, never quite as fast as each other: that is where the throb comes from
      const o = c.createOscillator(), g = c.createGain();
      o.type = type;
      g.gain.value = v;
      o.frequency.setValueCurveAtTime(curve('pitch', hz), t, long);
      o.connect(g).connect(low);
      o.start(t);
      o.stop(t + long + 2);
    }
    const air = c.createBufferSource(), g = c.createGain();
    air.buffer = this.noise;
    air.loop = true;
    g.gain.value = 0.5;
    air.connect(g).connect(low);
    air.start(t);
    air.stop(t + long + 2);
  }

  /** Bombs on their way down. after: in how many seconds the first one goes, long: how long it falls, many: how many, one every `gap` seconds. */
  whistle(after, long, many, gap) {
    const c = this.ctx;
    if (!this.on || !this.#plays) return;
    for (let k = 0; k < many; k += 2) { // every second one is enough
      const t = this.#now + after + k * gap, o = c.createOscillator(), g = c.createGain(), high = 1500 + 260 * Math.random();
      o.type = 'sine';
      o.frequency.setValueAtTime(high, t);
      o.frequency.exponentialRampToValueAtTime(high * 0.42, t + long);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.045, t + 0.7 * long);
      g.gain.linearRampToValueAtTime(0.02, t + long);
      g.gain.setTargetAtTime(0, t + long, 0.01);
      o.connect(g).connect(this.bus.crash);
      o.start(t);
      o.stop(t + long + 0.1);
    }
  }

  /** What burns, n pieces of it. */
  fire(n, far) {
    const c = this.ctx, v = this.on && n ? 0.7 * Math.min(1, 0.25 + n / 16) * Math.min(1, 16 / (far + 8)) : 0;
    if (!this.#plays || (!this.burning && (!v || !this.#tapes.fire))) return;
    if (!this.burning) { const s = c.createBufferSource(); this.burning = c.createGain(); this.burning.gain.value = 0; s.buffer = this.#tapes.fire; s.loop = true; s.connect(this.burning).connect(this.bus.crash); s.start(); }
    if (Math.abs(v - (this.burnt ?? 0)) > 0.01 || (!v && this.burnt)) { this.burnt = v; this.burning.gain.setTargetAtTime(v, this.#now, 0.3); }
  }

  /** Water that shoots out of the ground: a deep rush, and up close a hiss. loud: 0 to 1, far: meters to the closest. */
  water(loud, far) {
    const c = this.ctx, v = this.on ? 0.5 * loud : 0;
    if (!this.#plays || (!this.jet && !v)) return;
    if (!this.jet) {
      const all = c.createGain(), air = c.createBiquadFilter();
      all.gain.value = 0;
      air.type = 'lowpass';
      for (const [rate, type, hz, much] of [[1, 'bandpass', 430, 0.9], [0.83, 'bandpass', 900, 0.5], [0.71, 'highpass', 1900, 0.32]]) { // each at its own pace, or one would hear the noise repeat itself
        const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        Object.assign(n, { buffer: this.noise, loop: true }).playbackRate.value = rate;
        f.type = type;
        f.frequency.value = hz;
        f.Q.value = 0.5;
        g.gain.value = much;
        n.connect(f).connect(g).connect(air);
        n.start();
      }
      air.connect(all).connect(this.bus.crash);
      this.jet = { all, air, v: 0, far: 0 };
    }
    const j = this.jet;
    if (Math.abs(v - j.v) < 0.01 && Math.abs(far - j.far) < 0.05 * j.far + 1 && (v || !j.v)) return;
    Object.assign(j, { v, far });
    j.all.gain.setTargetAtTime(v, this.#now, 0.2);
    j.air.frequency.setTargetAtTime(11000 / (1 + far / 30), this.#now, 0.2); // the air swallows the hiss first
  }

  /** One of the calm tones. */
  chime(name) {
    const c = this.ctx;
    if (!this.on || !this.#plays) return;
    const t0 = this.#now + 0.01;
    for (const [hz, at, loud] of CHIMES[name]) for (const [times, part, long] of BELL) {
      const o = c.createOscillator(), g = c.createGain(), t = t0 + at, ring = name === 'near' ? 0.3 * long : long;
      o.frequency.value = hz * times;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(loud * part, t + 0.012);
      g.gain.exponentialRampToValueAtTime(1e-4, t + ring);
      o.connect(g).connect(this.bells);
      o.start(t);
      o.stop(t + ring + 0.02);
    }
  }

  /** Somebody presses the button of a radio, or lets it go. */
  click() {
    const c = this.ctx;
    if (!this.on || !this.#plays) return;
    const n = Math.round(c.sampleRate * 0.055), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    for (let i = 0; i < n; i++) d[i] = (2 * Math.random() - 1) * Math.exp(-i / n * 4);
    Object.assign(f, { type: 'bandpass' }).frequency.value = 1900;
    f.Q.value = 0.9;
    g.gain.value = 0.22;
    s.buffer = b;
    s.connect(f).connect(g).connect(this.bells);
    s.start();
  }

  /** How loud the rumble is, 0 to 1. slow: 1, or less in slow motion. */
  roar(level, far, slow = 1) {
    if (!this.#plays) return;
    if (level > 0.42) this.#tape('collapse', { loud: 1.1, far, slow, rest: 6 }); else if (level > 0.05 && level < 0.25) this.#tape('beam', { loud: 0.5, far, slow, rest: 8, from: 1.5 * Math.random(), long: 2.4 }); // wood groans before it gives way
    const v = this.on ? Math.min(1, level) * Math.min(1, 40 / (far + 15)) : 0;
    if (Math.abs(v - (this.was ?? 0)) < 0.004 && v) return;
    this.was = v;
    this.roaring.gain.setTargetAtTime(v < 0.004 ? 0 : v, this.#now + Math.min(0.5, far / SOUND), 0.05 + 0.1 / (0.3 + slow));
  }

  /** The motors. hum: what they sound like (fleet.js), on: do they run, full: how fast it flies for what it can, push: how hard they work, both 0 to 1. far: meters. */
  motor(hum, on, full, push, far, slow = 1) {
    const c = this.ctx;
    if (!this.#plays) return;
    if (!this.motors) { // two tones that are not quite the same, one above them, and the rush of air
      const tone = c.createGain(), dull = c.createBiquadFilter(), air = c.createGain(), band = c.createBiquadFilter(), n = c.createBufferSource(), all = [['sawtooth', 1, 0.4], ['sawtooth', 1.013, 0.34], ['triangle', 2.02, 0.5], ['square', 0.5, 0.12]].map(([type, times, loud]) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; g.gain.value = loud; o.connect(g).connect(dull); o.start(); return { o, times }; });
      dull.type = 'lowpass';
      band.type = 'bandpass';
      band.Q.value = 0.5;
      n.buffer = this.noise;
      n.loop = true;
      tone.gain.value = air.gain.value = 0;
      dull.connect(tone).connect(this.bus.motor);
      n.connect(band).connect(air).connect(this.bus.motor);
      n.start();
      this.motors = { tone, dull, air, band, all, t: 0 };
    }
    const m = this.motors, now = this.#now;
    if (now - m.t < 0.03) return;
    m.t = now;
    const work = on && this.on ? Math.min(1 + 0.6 * Math.max(0, full - 1), 0.25 + 0.55 * full + 0.45 * push) : 0, hz = (hum.from + (hum.to - hum.from) * work) * (0.35 + 0.65 * slow), near = Math.min(1, 6 / (far + 5)), to = (p, v, s = 0.06) => p.setTargetAtTime(v, now, s);
    for (const { o, times } of m.all) to(o.frequency, hz * times);
    to(m.dull.frequency, hz * (hum.jet ? 3 : 5 + 4 * work) * (0.4 + 0.6 * near));
    to(m.tone.gain, work ? hum.tone * (0.5 + 0.5 * work) * near : 0, 0.09);
    to(m.band.frequency, (hum.jet ? 170 + 900 * work : 700 + 1500 * full) * (0.4 + 0.6 * slow));
    to(m.air.gain, work ? hum.air * (hum.jet ? work * work : full * full) * 2 * near : 0, 0.09);
  }

  /** A helicopter close by: four blades slap the air twenty-three times a second, and it whistles a bit. far: meters, or null when there is none, toward: how fast it comes closer, in m/s. */
  rotor(far, toward = 0) {
    const c = this.ctx;
    if (!this.#plays || (far === null && !this.blades)) return;
    if (!this.blades) {
      const BEAT = 23.3, many = 24, n = Math.round(c.sampleRate * many / BEAT), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), s = c.createBufferSource(), low = c.createBiquadFilter(), g = c.createGain();
      for (let i = 0, soft = 0, dull = 0; i < n; i++) {
        const u = (i * many / n) % 1, t = u / BEAT, w = Math.random() * 2 - 1, k = Math.floor(i * many / n) % 4, hard = [1, 0.9, 0.97, 0.86][k]; // no two blades are quite alike
        soft += (w - soft) * 0.22; dull += (w - dull) * 0.05;
        d[i] = hard * (1.15 * Math.exp(-t * 95) * Math.sin(2 * Math.PI * 68 * t + 0.5) + 0.75 * Math.exp(-(((u - 0.1) / 0.11) ** 2)) * soft) + 0.55 * dull * (0.35 + 0.65 * Math.exp(-u * 3.2)) + 0.012 * Math.sin(2 * Math.PI * Math.round(1010 * n / c.sampleRate) * i / n);
      }
      Object.assign(s, { buffer: b, loop: true });
      low.type = 'lowpass';
      g.gain.value = 0;
      s.connect(low).connect(g).connect(this.bus.world);
      s.start();
      this.blades = { s, low, g };
    }
    const m = this.blades, now = this.#now, near = far === null ? 0 : Math.min(1, 60 / (far + 35));
    m.g.gain.setTargetAtTime(this.on && far !== null ? 0.85 * near : 0, now, 0.15);
    m.low.frequency.setTargetAtTime(220 + 5200 * near * near, now, 0.15); // far away only the slap is left
    m.s.playbackRate.setTargetAtTime(SOUND / (SOUND - Math.max(-90, Math.min(90, toward))), now, 0.2);
  }

  #horns = new Map(); // number of who has it -> { s, low, g }
  #heard = null; // and those one hears, while a clip gets its own
  #loops = {};
  #asked = {};
  /** Which siren somebody has to work out next, or nothing. That takes a tenth of a second, so it is done beside the picture (commute.js), before anybody needs it. */
  get wants() { const now = performance.now(), what = this.ctx && Object.keys(LOOPS).find((k) => !this.#loops[k] && !(now - this.#asked[k] < 5000)); if (what) this.#asked[what] = now; return what; }
  /** Here it is. */
  horn(what, d) { if (!this.ctx) return; const b = this.#loops[what] = this.ctx.createBuffer(1, d.length, RATE); b.copyToChannel(d, 0); }
  /** Who drives around with a siren on: { id, what: see LOOPS, far: meters, toward: how fast it comes closer, in m/s } each. Only the closest three, or one hears nothing else anymore. */
  sirens(list, slow = 1) {
    const c = this.ctx, all = this.#horns;
    if (!this.#plays || (!list.length && !all.size)) return;
    const near = this.on ? list.toSorted((a, b) => a.far - b.far).slice(0, 3) : [], now = this.#now;
    for (const [id, m] of all) if (!near.some((o) => o.id === id)) { m.g.gain.setTargetAtTime(0, now, 0.25); m.s.stop(now + 1.5); all.delete(id); }
    for (const { id, what, far, toward } of near) {
      const b = this.#loops[what];
      if (!b) continue;
      let m = all.get(id);
      if (!m) {
        m = { s: c.createBufferSource(), low: c.createBiquadFilter(), g: c.createGain() };
        Object.assign(m.s, { buffer: b, loop: true });
        m.low.type = 'lowpass';
        m.g.gain.value = 0;
        m.s.connect(m.low).connect(m.g).connect(this.bus.sirens);
        m.s.start(now, (id * 1.37) % b.duration); // no two of them howl together
        all.set(id, m);
      }
      const close = Math.min(1, 42 / (far + 28));
      m.g.gain.setTargetAtTime(0.3 * close, now, 0.12);
      m.low.frequency.setTargetAtTime(420 + 6500 * close ** 1.2, now, 0.12);
      m.s.playbackRate.setTargetAtTime(slow * (0.985 + 0.03 * ((id * 0.618) % 1)) * SOUND / (SOUND - Math.max(-90, Math.min(90, toward))), now, 0.15);
    }
  }

  /** The rush of air around a drone that falls, 0 to 1. */
  wind(full) {
    const c = this.ctx;
    if (!this.#plays || (!full && !this.rush)) return;
    if (!this.rush) {
      const n = c.createBufferSource(), band = c.createBiquadFilter(), g = c.createGain();
      n.buffer = this.noise;
      n.loop = true;
      band.type = 'bandpass';
      band.Q.value = 0.8;
      g.gain.value = 0;
      n.connect(band).connect(g).connect(this.bus.motor);
      n.start();
      this.rush = { band, g };
    }
    if (full === this.rush.was) return;
    this.rush.was = full;
    this.rush.band.frequency.setTargetAtTime(260 + 1500 * full, this.#now, 0.1);
    this.rush.g.gain.setTargetAtTime(this.on ? 0.34 * full * full : 0, this.#now, 0.12);
  }

  /** Rain on everything around, 0 to 1. */
  rain(full) {
    const c = this.ctx;
    if (!this.#plays || (!full && !this.drops)) return;
    if (!this.drops) {
      const n = c.createBufferSource(), high = c.createBiquadFilter(), g = c.createGain();
      Object.assign(n, { buffer: this.noise, loop: true });
      high.type = 'highpass';
      g.gain.value = 0;
      n.connect(high).connect(g).connect(this.bus.crash);
      n.start();
      this.drops = { high, g };
    }
    if (full === this.drops.was && this.on === this.drops.on) return;
    Object.assign(this.drops, { was: full, on: this.on });
    this.drops.high.frequency.setTargetAtTime(3400 - 1700 * full, this.#now, 0.5);
    this.drops.g.gain.setTargetAtTime(this.on ? 0.05 + 0.1 * full - (full ? 0 : 0.05) : 0, this.#now, 0.8);
  }

  /** The shutter button: it opens and closes. */
  shutter() {
    const c = this.ctx;
    if (!this.on || !this.#plays) return;
    for (const [at, high, loud] of [[0, 3600, 0.34], [0.075, 2400, 0.24]]) {
      const n = c.createBufferSource(), band = c.createBiquadFilter(), g = c.createGain(), t = this.#now + at;
      n.buffer = this.noise;
      band.type = 'bandpass';
      band.frequency.value = high;
      band.Q.value = 1.4;
      g.gain.setValueAtTime(loud, t);
      g.gain.exponentialRampToValueAtTime(1e-4, t + 0.035);
      n.connect(band).connect(g).connect(this.bus.bells);
      n.start(t, Math.random());
      n.stop(t + 0.04);
    }
  }

  /** Something heavy falls into a lake, or goes off in it. r: how wide the hole in the water is, in meters. */
  splash(far, slow = 1, r = 5) { this.#tape('splash', { loud: Math.min(1.5, 1.2 * (r / 5) ** 0.7), far, slow, rest: 0.25, pitch: Math.max(0.8, Math.min(1.5, (5 / r) ** 0.25)) }); }

  /** One of the recorded explosions that was not heard for a while: a long one for something large, a short dry one for a car. When a lot goes up at the same moment, each is a bit quieter. */
  #blast(reach, o) {
    const now = this.#now, some = (reach > 7.5 ? ['blast', ...LARGE] : SMALL).filter((n) => this.#tapes[n]), had = this.#blasts = this.#blasts.filter((b) => b.at <= now).slice(-40), close = had.filter((b) => b.at > now - 0.9).length;
    if (close > 5 || (had.length && now - had.at(-1).at < 0.05)) return true; // nobody could tell them apart anymore
    const name = some.length ? another(some, had.map((b) => b.name)) : 'blast', is = this.#tape(name, { ...o, loud: o.loud / Math.sqrt(1 + 0.6 * close) });
    if (is) had.push({ name, at: now });
    return is;
  }

  /** An explosion. wet: in water, which keeps most of it to itself. */
  boom(far, slow = 1, real = true, reach = 10, wet = false) {
    const c = this.ctx;
    if (!this.on || !this.#plays) return;
    const t = this.#now + far / SOUND, size = Math.max(0.3, Math.min(1.25, (reach / 10) ** 0.8)), loud = size * Math.min(1, 60 / (far + 25)), long = 2.4 * Math.sqrt(size) / (0.4 + 0.6 * slow), tape = real && this.#blast(reach, { loud: (wet ? 0.7 : 1.6) * size, far, slow, rest: 0.4, pitch: Math.max(0.85, Math.min(1.35, (10 / reach) ** 0.25)) }); // a small one is quieter and higher
    if (tape && !wet) this.#tape('debris', { loud: 0.6, far, slow, rest: 6, after: 1.1 / (0.3 + 0.7 * slow) }); // what flew up comes down again
    const n = c.createBufferSource(), low = c.createBiquadFilter(), g = c.createGain(), o = c.createOscillator(), og = c.createGain();
    n.buffer = this.noise;
    n.loop = true;
    low.type = 'lowpass';
    low.frequency.setValueAtTime(2600 * Math.min(1, 80 / (far + 30)) + 200, t);
    low.frequency.exponentialRampToValueAtTime(70, t + long);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime((tape ? 0.8 : 1.7) * loud, t + 0.004);
    g.gain.exponentialRampToValueAtTime(1e-4, t + long);
    o.frequency.setValueAtTime(74 * (0.5 + 0.5 * slow), t);
    o.frequency.exponentialRampToValueAtTime(24, t + 0.7);
    og.gain.setValueAtTime(0, t);
    og.gain.linearRampToValueAtTime(1.5 * loud, t + 0.006);
    og.gain.exponentialRampToValueAtTime(1e-4, t + 1.1);
    n.connect(low).connect(g).connect(this.bus.crash);
    o.connect(og).connect(this.bus.crash);
    n.start(t, Math.random());
    n.stop(t + long);
    o.start(t);
    o.stop(t + 1.2);
  }

  /** Noise or a tone from one side, with its own course. side: -1 is left, 1 is right. */
  #from(side, t, long, louds) {
    const c = this.ctx, g = c.createGain(), p = c.createStereoPanner();
    p.pan.value = Math.max(-0.8, Math.min(0.8, side));
    g.gain.setValueAtTime(1e-4, t);
    for (const [at, loud] of louds) g.gain.exponentialRampToValueAtTime(Math.max(1e-4, loud), t + at);
    g.gain.exponentialRampToValueAtTime(1e-4, t + long);
    g.connect(p).connect(this.bus.crash);
    return g;
  }

  /** A missile leaves: a thump, and then a roar that gets thinner while it runs away. */
  rocket(far, slow = 1, side = 0) {
    if (!this.on || !this.#plays) return;
    const c = this.ctx, t = this.#now + far / SOUND, long = 3.4 / (0.4 + 0.6 * slow), loud = 0.85 * Math.min(1, 40 / (far + 12)), n = c.createBufferSource(), f = c.createBiquadFilter();
    Object.assign(n, { buffer: this.noise, loop: true }); n.playbackRate.value = 0.9 * slow; f.type = 'lowpass';
    f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(320, t + long);
    n.connect(f).connect(this.#from(side, t, long, [[0.05, loud], [0.7, 0.35 * loud], [1.6, 0.12 * loud]]));
    n.start(t, Math.random() * 1.5); n.stop(t + long + 0.05);
  }

  #roars = null;
  /** A tornado sounds like a freight train that does not pass. wind: how fast it blows right here, in m/s, far: how far away it is, in meters. Tell it once per picture, 0 and it is over. */
  storm(wind, far) {
    if (!this.on || !this.#plays) return;
    const c = this.ctx, t = c.currentTime, loud = far < 900 ? 1.5 * Math.min(1, 90 / (far + 50)) : 0;
    if (!this.#roars) {
      if (!loud) return;
      const g = c.createGain(), low = c.createBiquadFilter(), high = c.createBiquadFilter(), gh = c.createGain(), n = c.createBufferSource(), m = c.createBufferSource(), o = c.createOscillator(), og = c.createGain();
      g.gain.value = 1e-4; gh.gain.value = 0;
      for (const s of [n, m]) Object.assign(s, { buffer: this.noise, loop: true });
      n.playbackRate.value = 0.5; low.type = 'lowpass'; low.frequency.value = 180; low.Q.value = 1.2; high.type = 'bandpass'; high.Q.value = 2.2; high.frequency.value = 700;
      o.type = 'sine'; o.frequency.value = 7.5; og.gain.value = 60; o.connect(og).connect(low.frequency);
      n.connect(low).connect(g); m.connect(high).connect(gh).connect(g); g.connect(this.bus.crash);
      n.start(); m.start(0, 1); o.start();
      this.#roars = { g, low, high, gh, all: [n, m, o] };
    }
    const r = this.#roars;
    r.g.gain.setTargetAtTime(Math.max(1e-4, loud), t, 0.35);
    r.low.frequency.setTargetAtTime(130 + 900 * Math.min(1, 40 / (far + 10)), t, 0.3);
    r.gh.gain.setTargetAtTime(Math.min(0.8, wind / 75), t, 0.15);
    r.high.frequency.setTargetAtTime(320 + 12 * wind, t, 0.15);
    if (!loud) { r.off ??= t + 2; if (t > r.off) { for (const s of r.all) s.stop(); r.g.disconnect(); this.#roars = null; } } else r.off = undefined;
  }

  /** The beam that cuts: a hum that bites, with a crackle on top. long: seconds. */
  beam(long, slow = 1) {
    if (!this.on || !this.#plays) return;
    const c = this.ctx, t = this.#now, g = this.#from(0, t, long + 0.2, [[0.05, 0.5], [long - 0.1, 0.45], [long + 0.1, 0]]), shape = c.createWaveShaper(), low = c.createBiquadFilter();
    shape.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 5));
    low.type = 'lowpass'; low.frequency.value = 2600; low.Q.value = 2;
    shape.connect(low).connect(g);
    for (const [f, loud, type] of [[58, 0.5, 'sawtooth'], [87.3, 0.35, 'sawtooth'], [174.9, 0.16, 'square'], [2210, 0.02, 'sine']]) { const o = c.createOscillator(), og = c.createGain(); o.type = type; o.frequency.setValueAtTime(f * 1.9 * slow, t); o.frequency.exponentialRampToValueAtTime(f * slow, t + 0.09); og.gain.value = loud; o.connect(og).connect(shape); o.start(t); o.stop(t + long + 0.2); }
    const n = c.createBufferSource(), band = c.createBiquadFilter(), ng = c.createGain(); Object.assign(n, { buffer: this.noise, loop: true }); n.playbackRate.value = slow; band.type = 'bandpass'; band.frequency.value = 3900; band.Q.value = 0.8; ng.gain.value = 0.22;
    n.connect(band).connect(ng).connect(g); n.start(t, Math.random()); n.stop(t + long + 0.2);
  }

  /** A black hole: everything hums lower and lower, the air rushes in, and then it is silent for a breath. far: meters, long: seconds. */
  hole(far, long, slow = 1) {
    if (!this.on || !this.#plays) return;
    const c = this.ctx, all = long / (0.3 + 0.7 * slow), t = this.#now + far / SOUND, loud = Math.min(1, 90 / (far + 40)), g = this.#from(0, t, all + 0.1, [[0.4, 0.35 * loud], [0.75 * all, loud], [all - 0.25, 1.1 * loud], [all - 0.06, 0]]);
    for (const [f, to, much] of [[62, 27, 0.9], [93.5, 31, 0.5], [41, 20, 0.8]]) { const o = c.createOscillator(), og = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + all); og.gain.value = much; o.connect(og).connect(g); o.start(t); o.stop(t + all + 0.1); }
    const n = c.createBufferSource(), band = c.createBiquadFilter(), ng = c.createGain(); Object.assign(n, { buffer: this.noise, loop: true }); band.type = 'bandpass'; band.Q.value = 1.1; band.frequency.setValueAtTime(260, t); band.frequency.exponentialRampToValueAtTime(1500, t + all); ng.gain.setValueAtTime(0.1, t); ng.gain.linearRampToValueAtTime(0.9, t + all);
    n.connect(band).connect(ng).connect(g); n.start(t, Math.random()); n.stop(t + all + 0.1);
  }

  /** A mortar throws a shell of fireworks up: a short dull thump. far: meters, inch: how wide it is. */
  lift(far, inch, side = 0) {
    if (!this.on || !this.#plays) return;
    const c = this.ctx, t = this.#now + far / SOUND, loud = 0.5 * (inch / 6) * Math.min(1, 110 / (far + 40)), o = c.createOscillator();
    o.frequency.setValueAtTime(118, t); o.frequency.exponentialRampToValueAtTime(41, t + 0.16);
    o.connect(this.#from(side, t, 0.24, [[0.006, loud], [0.09, 0.5 * loud]]));
    o.start(t); o.stop(t + 0.3);
  }

  /** And up there it goes off: a crack, a thump one feels, and what comes back from the houses. crackles: with hundreds of small ones after it. */
  shell(far, inch, side = 0, crackles = false, slow = 1) {
    if (!this.on || !this.#plays) return;
    const c = this.ctx, t = this.#now + far / SOUND, now = this.#now, big = inch / 6, near = Math.min(1, 190 / (far + 60)), pace = 0.4 + 0.6 * slow;
    this.#shells = this.#shells.filter((at) => at > now - 0.5);
    if (this.#shells.length > 14) return; // nobody could tell them apart anymore
    this.#shells.push(now);
    const loud = 0.95 * big ** 0.8 * near / Math.sqrt(1 + 0.16 * this.#shells.length), hiss = (long, louds, high, low, late = 0) => {
      const n = c.createBufferSource(), f = c.createBiquadFilter();
      Object.assign(n, { buffer: this.noise, loop: true }); f.type = 'lowpass';
      f.frequency.setValueAtTime(high, t + late); f.frequency.exponentialRampToValueAtTime(low, t + late + long);
      n.connect(f).connect(this.#from(side * (late ? -0.5 : 1), t + late, long, louds));
      n.start(t + late, Math.random() * 1.5); n.stop(t + late + long + 0.05);
    };
    hiss(0.32 / pace, [[0.002, 1.5 * loud], [0.05, 0.5 * loud]], (900 + 5200 * near) * pace, 160); // the crack
    hiss(2.3 * big ** 0.4 / pace, [[0.03, 0.42 * loud], [0.5, 0.17 * loud]], 420 * pace, 70, 0.16 + 0.1 * Math.random()); // it rolls away
    const o = c.createOscillator();
    o.frequency.setValueAtTime(72 * pace / big ** 0.3, t); o.frequency.exponentialRampToValueAtTime(27 * pace, t + 0.42);
    o.connect(this.#from(0.4 * side, t, 0.6 / pace, [[0.004, 1.35 * loud], [0.16, 0.6 * loud]])); // the thump
    o.start(t); o.stop(t + 0.7 / pace);
    if (!crackles) return;
    const n = c.createBufferSource(), g = c.createGain();
    n.buffer = this.#crackles(); n.playbackRate.value = pace * (0.85 + 0.3 * Math.random()); g.gain.value = 0.85 * near * big;
    const p = c.createStereoPanner(); p.pan.value = Math.max(-0.7, Math.min(0.7, side)); n.connect(g).connect(p).connect(this.bus.crash);
    n.start(t + 1.15 / pace);
  }
  #shells = [];
  #dry = null;
  /** Two seconds of small dry pops, made once. */
  #crackles() {
    if (this.#dry) return this.#dry;
    const c = this.ctx, r = c.sampleRate, b = c.createBuffer(2, 2 * r, r);
    for (let k = 0; k < 230; k++) {
      const at = Math.floor(r * 1.7 * Math.random() ** 0.8), long = r * (0.004 + 0.012 * Math.random()), loud = 0.12 + 0.5 * Math.random() ** 3, side = Math.random();
      for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch), much = loud * (ch ? side : 1 - side); for (let i = 0; i < 6 * long && at + i < d.length; i++) d[at + i] += much * (Math.random() * 2 - 1) * Math.exp(-i / long); }
    }
    return this.#dry = b;
  }

  /** hard: 0 to 1. far: meters. slow: 1, or less in slow motion: everything deeper and longer. */
  hit(hard, made, far, slow = 1) {
    const c = this.ctx, loud = Math.min(1, hard * hard * 1.6) * Math.min(1, 14 / (far + 6));
    if (!this.on || !this.#plays || loud < 0.004) return;
    if (made === MADE.glass && hard > 0.4) this.#tape('window', { loud: 0.8 * hard, far, slow, rest: 0.35 });
    const now = this.#now, t = now + far / SOUND + Math.random() * 0.006;
    this.#ends = this.#ends.filter((e) => e > now);
    if (this.#ends.length >= VOICES || (now - this.#last < 0.004 && loud < 0.1)) return;
    this.#last = now;
    const { noise, tone, ring, chips = 0 } = KIND[made] ?? KIND[MADE.concrete], deep = (1.25 - 0.5 * hard) * (0.4 + 0.6 * slow) * (0.9 + Math.random() * 0.2), long = (0.7 + 0.9 * hard) / (0.35 + 0.65 * slow), dull = Math.min(1, 60 / (far + 20) + 0.25); // big things sound deep, far ones dull
    const env = (volume, length) => { const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(volume, t + 0.002); g.gain.exponentialRampToValueAtTime(1e-4, t + length); g.connect(this.bus.crash); return g; };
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
      o.connect(g).connect(this.bus.crash);
      o.start(at);
      o.stop(at + 0.16);
    }
    this.#ends.push(t + Math.max(l, tone[2] * long * 1.8));
  }
}
