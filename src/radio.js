// The controller on the radio. Whoever has read the lines on voice.html is heard with their own voice, put together from the pieces, over an AM radio, and very quietly the room behind them. Everybody else gets the computer's own voice, with the click of a radio before and after.
import { pieces, plain } from './phrases.js';
import { cab, hiss, radio, tight, unwav } from './voice.js';
export { spoken } from './phrases.js';
import { spoken } from './phrases.js';

const LOUD = 0.62, ROOM = 0.0032, HISS = 0.004, GAP = [0.012, 0.075, 0.24]; // how loud the voice is, how loud the room behind it (35 dB less than the voice: one feels it more than one hears it) and the hiss, and how long it is quiet after a piece, after a comma, and after a sentence

export class Radio {
  #last = 0;
  #until = 0; // when the voice is done, by the clock of the sound
  #lines = new Map(); // id: { raw, rate, sound: AudioBuffer }
  #room = null;
  #tape = null; // a real room, if there is a file of one
  #noise = null;
  #said = new Map();
  own = false; // was the last thing said with somebody's own voice?

  /** ears: { on, ctx, all: where it goes, click() }. */
  constructor(ears) { this.ears = ears; this.synth = globalThis.speechSynthesis; }

  // ------------------------------------------------- the pieces somebody has read

  get known() { return this.#lines.size; }
  has(id) { return this.#lines.has(id); }
  forget(id) { this.#lines.delete(id); this.#room = null; }
  /** Gets one. get(id): the file, as bytes. */
  async learn(id, get) {
    if (this.#lines.has(id)) return;
    const { x: all, rate, through } = unwav(await get(id)), x = id.startsWith('any-') ? all : tight(all, rate);
    this.#lines.set(id, { rate, made: through ? x : radio(x, rate) });
  }
  /** All of them, one after the other, so that nobody notices. */
  async learnAll(ids, get) { for (const id of ids) { try { await this.learn(id, get); } catch (err) { console.warn(`${id}: ${err.message}`); } await new Promise((ok) => setTimeout(ok, 24)); } }
  /** Real recordings of a control room, if there are some: names of files, get(name) gives one. */
  async rooms(names, get) { for (const name of names) { const file = await get(name).catch(() => null); if (file) (this.#tape ??= []).push(file); } }

  #sound(id) {
    const l = this.#lines.get(id), c = this.ears.ctx;
    if (l.sound?.ctx !== c) { const b = c.createBuffer(1, l.made.length, l.rate); b.copyToChannel(l.made, 0); l.sound = { ctx: c, b }; }
    return l.sound.b;
  }

  async #behind(c) { // the room, made once: from the file, or from the voice itself
    if (this.#room?.ctx === c) return this.#room;
    const room = this.#room = { ctx: c, loops: [] }, rate = 24000, loud = (b) => { const x = b.getChannelData(0); let s = 0; for (let i = 0; i < x.length; i += 7) s += x[i] ** 2; return 1 / Math.sqrt(s / (x.length / 7) || 1); };
    if (this.#tape) for (const file of this.#tape) { const b = await c.decodeAudioData(file.slice(0)); room.loops.push({ b, gain: loud(b) }); }
    else { const some = [...this.#lines.values()].slice(0, 60).map((l) => l.made), x = cab(some, 13, rate), b = c.createBuffer(1, x.length, rate); b.copyToChannel(x, 0); room.loops.push({ b, gain: loud(b) }); }
    return room;
  }

  /** Plays sounds one after the other as one transmission. list: [{ id, stop }]. */
  #send(list) {
    const { ears } = this, c = ears.ctx, out = c.createGain(), t0 = this.#now + 0.06;
    out.gain.value = LOUD;
    out.connect(ears.all);
    this.#noise ??= hiss(4, 24000);
    const noise = c.createBuffer(1, this.#noise.length, 24000), h = c.createBufferSource(), hg = c.createGain();
    noise.copyToChannel(this.#noise, 0);
    let t = t0 + 0.07;
    const said = [];
    for (const { id, stop } of list) { const s = c.createBufferSource(); s.buffer = this.#sound(id); s.connect(out); s.start(t); said.push([t, t + s.buffer.duration]); t += s.buffer.duration + GAP[stop]; }
    const end = said.at(-1)[1] + 0.09, off = end + 0.05;
    // a little hiss for as long as the key is held, coming and going softly: nobody who sits in front of a scope hears the squelch
    h.buffer = noise;
    h.loop = true;
    hg.gain.setValueAtTime(0, t0 - 0.001);
    hg.gain.linearRampToValueAtTime(HISS, t0 + 0.05);
    hg.gain.setValueAtTime(HISS, end);
    hg.gain.linearRampToValueAtTime(0, off);
    h.connect(hg).connect(out);
    h.start(t0 - 0.002, Math.random() * 3);
    h.stop(off + 0.01);
    this.#behind(c).then(({ loops }) => {
      const now = this.#now, one = loops[this.which === 'tower' ? 0 : loops.length - 1], s = c.createBufferSource(), g = c.createGain(), a = c.createBiquadFilter(), b = c.createBiquadFilter();
      if (now > end) return;
      s.buffer = one.b;
      s.loop = true;
      Object.assign(a, { type: 'highpass' }).frequency.value = 300;
      Object.assign(b, { type: 'lowpass' }).frequency.value = 3000;
      const quiet = ROOM * one.gain, from = Math.max(now, t0);
      g.gain.setValueAtTime(0, from);
      g.gain.linearRampToValueAtTime(quiet, from + 0.08); // the receiver turns itself up when nobody speaks into the microphone, and down again
      for (let i = 0; i + 1 < said.length; i++) if (said[i + 1][0] - said[i][1] > 0.05 && said[i][1] > from) { g.gain.setTargetAtTime(quiet * 1.5, said[i][1], 0.05); g.gain.setTargetAtTime(quiet, said[i + 1][0], 0.015); }
      s.connect(a).connect(b).connect(g).connect(out);
      s.start(from, Math.random() * Math.max(0, one.b.duration - (off - from) - 0.5));
      g.gain.setTargetAtTime(0, end - 0.02, 0.02);
      s.stop(off);
    }).catch((err) => console.warn('the room', err));
    this.#until = off;
    return off - t0;
  }

  get talking() { return this.#now < this.#until; }

  /** Only one piece, to hear it. */
  piece(id) { if (this.has(id) && this.ears.ctx && !this.talking) this.#send([{ id, stop: 2 }]); }

  #told = '';
  /** Something happened, and somebody has read something for it. Not every time, or it gets old. */
  moment(what, rest = 25) {
    const its = new RegExp(`^any-${what}(-\\d+)?$`), all = [...this.#lines.keys()].filter((id) => its.test(id)), mine = all.length > 1 ? all.filter((id) => id !== this.#told) : all, now = performance.now(); // not the same one twice in a row
    if (!mine.length || !this.#ready || this.talking || now - (this.#said.get(what) ?? -1e9) < rest * 1000) return false;
    this.#said.set(what, now);
    this.#told = mine[Math.floor(Math.random() * mine.length)];
    this.#send([{ id: this.#told, stop: 2 }]);
    return true;
  }

  get #ready() { return this.ears.on && (this.ears.at != null || this.ears.ctx?.state === 'running'); }
  get #now() { return this.ears.at ?? this.ears.ctx?.currentTime ?? 0; } // while a clip is made it has its own clock

  /** Says it, unless somebody is still talking. plane: the calm voice in the cockpit, which waits until the radio is quiet. from: 'tower', or a room full of scopes. */
  say(text, plane = false, from = '') {
    const { synth, ears } = this, now = performance.now();
    this.own = false;
    if (!plane && this.known && this.#ready) {
      const list = pieces(text, (id) => this.has(id));
      if (list) {
        if (this.talking && now - this.#last < 15000) return false;
        this.#last = now;
        this.which = from;
        this.#send(list);
        this.own = true;
        return true;
      }
    }
    if (!ears.on || !synth || (!plane && ((synth.speaking && now - this.#last < 15000) || this.talking))) return false;
    if (!plane) { this.#last = now; synth.cancel(); }
    const u = new SpeechSynthesisUtterance(spoken(plain(text)).toLowerCase()), all = synth.getVoices().filter((v) => /^en[-_]US/i.test(v.lang));
    Object.assign(u, { voice: all.find((v) => /guy|davis|andrew|mark|david/i.test(v.name)) ?? all[0] ?? null, rate: 1.22, pitch: 0.92, volume: 0.9, onend: () => ears.click(), onerror: () => {} });
    if (plane) { // it waits until the controller is done
      Object.assign(u, { voice: all.find((v) => /zira|aria|jenny|michelle|samantha/i.test(v.name)) ?? u.voice, rate: 1.05, pitch: 1, onend: null });
      const wait = this.talking ? (this.#until - this.#now) * 1000 + 60 : 0;
      setTimeout(() => synth.speak(u), wait);
      return true;
    }
    ears.click();
    setTimeout(() => synth.speak(u), 90);
    return true;
  }
}
