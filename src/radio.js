// The controller on the radio. Whoever has read the lines on voice.html is heard with their own voice, put together from the pieces, over an AM radio, and very quietly the room behind them. Everybody else gets the computer's own voice, with the click of a radio before and after.
import { Bank } from './bank.js';
import { aloud, pieces, plain } from './phrases.js';
import { EDGE, FLOW, splice } from './splice.js';
import { cab, cockpit, hiss, radio, tight, unwav, wav } from './voice.js';
export { spoken } from './phrases.js';
import { spoken } from './phrases.js';

const NEWS_CALL = 'SKY1';
const LOUD = 0.62, ROOM = 0.0032, HISS = 0.004, GAP = [0.012, 0.075, 0.24]; // how loud the voice is, how loud the room behind it (35 dB less than the voice: one feels it more than one hears it) and the hiss, and how long it is quiet after a piece, after a comma, and after a sentence
const USUAL = ['LEFT HEADING 220', 'DOWN TO 4,000', '3,000 UNTIL ESTABLISHED', 'CLEARED VISUAL', 'RUNWAY 19', 'CLEARED TO LAND', 'ALBANY APPROACH', 'INFORMATION CHARLIE', 'RUNWAY HEADING', 'CLIMBING 5,000', 'RIGHT TURN', 'OVER TO GROUND']; // what everybody says all day long
const hash = (text) => [...text].reduce((s, l) => (s * 31 + l.charCodeAt(0)) % 9973, 7);

export class Radio {
  #last = 0;
  #until = 0; // when the voice is done, by the clock of the sound
  #mine = 0; // the same for what is said to the drone
  loading = false; // the real voices are on their way: until then nobody speaks, because the voice of a computer would be there first
  #others = null; // how loud somebody else is right now, while they speak: knobs
  #crew = new Map(); // voices of pilots: name -> { bank, get }
  #seats = new Map(); // which of them flies what
  #hum = null;
  #lines = new Map(); // id: { raw, rate, sound: AudioBuffer }
  #room = null;
  #tape = null; // a real room, if there is a file of one
  #noise = null;
  #said = new Map();
  #bank = null; // whole sentences of one voice, if there are some: { bank, get }
  talks = 'all'; // 'all': the best there is, 'mine': only what somebody has read
  hears = 'all'; // 'all': everybody on the frequency, 'mine': only what is said to the drone, 'off': nobody. The voice in the cockpit is not on the radio
  #knobs = []; // how loud whoever speaks right now is, and what is behind them
  #robot = null; // for whom the voice of the computer speaks right now: 'mine', 'other', or null for the cockpit
  own = false; // was the last thing said with somebody's own voice?
  by = ''; // whose store it is: the initials a controller signs with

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

  /** A store of whole sentences (bank.js), as tools/voice_store.mjs makes it. get(a, b): the samples from a to b, 16 bits each. */
  store(index, get) { this.#bank = index ? { bank: new Bank(index), get } : null; this.by = index?.by ?? ''; }
  get stored() { return this.#bank?.bank.size ?? 0; }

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

  /** Gets pieces of a store, puts them together as one call (splice.js) and sends it. Nobody else gets a word in until they are there. how: see #send(). */
  async #cut(cuts, { bank: { rate }, get } = this.#bank, how = {}) {
    const c = this.ears.ctx;
    this.#until = this.#now + 1.5;
    if (!how.other) this.#mine = this.#until;
    try {
      const n = Math.round(EDGE * rate), parts = await Promise.all(cuts.map(async ({ a, b, stop, lo = a, hi = b }) => {
        const from = Math.max(lo, a - n), x = new Int16Array(await get(from, Math.min(hi, b + n))), d = new Float32Array(x.length);
        for (let i = 0; i < x.length; i++) d[i] = x[i] / 32768;
        return { x: d, from: a - from, to: b - from, stop };
      })), { x, said } = splice(parts, rate);
      let sound = c.decodeAudioData ? await c.decodeAudioData(wav(x, rate).buffer).catch(() => null) : null; // this way it gets the rate of the sound card with a good filter. Played as it is, Chrome draws straight lines from one sample to the next, and that hisses
      if (!sound) { sound = c.createBuffer(1, x.length, rate); sound.getChannelData(0).set?.(x); }
      const all = [{ b: sound, stop: 2, said }];
      if (this.#wanted(how.other)) this.#send(all, FLOW, how); else this.#until = this.#mine = 0; // somebody switched it off in the meantime
    } catch (err) { this.#until = this.#mine = 0; console.warn('a voice on the radio', err); }
  }

  /** Plays sounds one after the other as one transmission. list: [{ id, or b: the sound itself, stop }], gap: how long it is quiet after each. other: it is not for the drone, so it is a bit quieter, pilot: it comes out of a cockpit. */
  #send(list, gap = GAP, { other = false, pilot = false, call = '' } = {}) {
    const { ears } = this, c = ears.ctx, out = c.createGain(), low = c.createGain(), t0 = this.#now + 0.06, luck = hash(call);
    out.gain.value = low.gain.value = LOUD * (other ? 0.72 : 1);
    if (pilot && call) { // every cockpit and every microphone sounds a bit different, and in each of them it always sounds the same
      const tone = c.createBiquadFilter();
      Object.assign(tone, { type: 'peaking' }).frequency.value = 600 + 220 * (luck % 8);
      tone.gain.value = (luck % 5) * 2 - 4;
      if (tone.Q) tone.Q.value = 0.7;
      out.connect(tone).connect(ears.bus?.pilots ?? ears.all);
    } else out.connect((pilot ? ears.bus?.pilots : ears.bus?.tower) ?? ears.all);
    low.connect(ears.bus?.room ?? ears.all); // what is behind the voice has a knob of its own
    this.#knobs = [out.gain, low.gain];
    this.#others = other ? this.#knobs : null;
    this.#noise ??= hiss(4, 24000);
    const noise = c.createBuffer(1, this.#noise.length, 24000), h = c.createBufferSource(), hg = c.createGain();
    noise.copyToChannel(this.#noise, 0);
    let t = t0 + 0.07;
    const said = [];
    for (const { id, b, stop, said: when } of list) { const s = c.createBufferSource(); s.buffer = b ?? this.#sound(id); s.connect(out); s.start(t); for (const [u, v] of when ?? [[0, s.buffer.duration]]) said.push([t + u, t + v]); t += s.buffer.duration + gap[stop]; }
    const end = said.at(-1)[1] + 0.09, off = end + 0.05;
    // a little hiss for as long as the key is held, coming and going softly: nobody who sits in front of a scope hears the squelch
    h.buffer = noise;
    h.loop = true;
    hg.gain.setValueAtTime(0, t0 - 0.001);
    hg.gain.linearRampToValueAtTime(HISS, t0 + 0.05);
    hg.gain.setValueAtTime(HISS, end);
    hg.gain.linearRampToValueAtTime(0, off);
    h.connect(hg).connect(low);
    h.start(t0 - 0.002, Math.random() * 3);
    h.stop(off + 0.01);
    this.#behind(c).then(({ loops }) => {
      const now = this.#now, one = pilot ? this.#engine(c) : loops[this.which === 'tower' ? 0 : loops.length - 1], s = c.createBufferSource(), g = c.createGain(), a = c.createBiquadFilter(), b = c.createBiquadFilter();
      if (now > end) return;
      s.buffer = one.b;
      s.loop = true;
      Object.assign(a, { type: 'highpass' }).frequency.value = 300;
      Object.assign(b, { type: 'lowpass' }).frequency.value = 3000;
      const quiet = ROOM * one.gain * (pilot ? 0.7 + 0.2 * (luck % 5) : 1), from = Math.max(now, t0);
      g.gain.setValueAtTime(0, from);
      g.gain.linearRampToValueAtTime(quiet, from + 0.08); // the receiver turns itself up when nobody speaks into the microphone, and down again
      for (let i = 0; i + 1 < said.length; i++) if (said[i + 1][0] - said[i][1] > 0.05 && said[i][1] > from) { g.gain.setTargetAtTime(quiet * 1.5, said[i][1], 0.05); g.gain.setTargetAtTime(quiet, said[i + 1][0], 0.015); }
      s.connect(a).connect(b).connect(g).connect(low);
      s.start(from, Math.random() * Math.max(0, one.b.duration - (off - from) - 0.5));
      g.gain.setTargetAtTime(0, end - 0.02, 0.02);
      s.stop(off);
    }).catch((err) => console.warn('the room', err));
    this.#until = off;
    if (!other) this.#mine = off;
    return off - t0;
  }

  get talking() { return this.#now < this.#until; }

  // ------------------------------------------------- everybody else on the frequency

  /** What is heard behind a pilot: air that goes by, and an engine. */
  #engine(c) {
    if (this.#hum?.ctx !== c) { const x = cockpit(6, 24000), b = c.createBuffer(1, x.length, 24000); b.copyToChannel(x, 0); this.#hum = { ctx: c, b, gain: 1.5 }; }
    return this.#hum;
  }

  /** One more pilot's voice: a store of sentences, with the callsigns it can say. */
  join(name, index, get) {
    const bank = new Bank(index), one = { name, bank, get, eases: USUAL.reduce((s, t) => s + (bank.find(t, () => 0)?.cost ?? 9), 0) / USUAL.length }; // eases: how hard the usual things are for it
    one.age = Number(/\d+$/.exec(name)?.[0] ?? 0); // the higher the number, the later it was made, and the more it sounds like somebody
    if (name === 'sky') this.#sky = one; else this.#crew.set(name, one); // the helicopter of the news has somebody of its own, who flies nothing else
    this.#seats.clear();
  }
  #sky = null;
  get crew() { return this.#crew.size; }
  /** The name of the voice that says this callsign, or null. */
  seat(one) { return this.#seat(one)?.name ?? null; }
  /** Who says this callsign: always the same one, and it is one who can say it in one breath. Of several the latest. */
  #seat({ call, say, short }) {
    if (call === NEWS_CALL) return this.#sky;
    if (!this.#seats.has(call)) {
      const hard = (c) => [say, short].reduce((n, t) => n + (c.bank.find(`${t}.`, () => 0)?.cost ?? 100), 0), all = [...this.#crew.values()].map((c) => [c, hard(c)]).filter(([, h]) => h < 100), best = Math.min(...all.map(([, h]) => h)), good = all.filter(([, h]) => h < best + 1.2).map(([c]) => c);
      this.#seats.set(call, good.sort((a, b) => b.age - a.age || a.eases - b.eases)[0] ?? null);
    }
    return this.#seats.get(call);
  }

  /** Is the frequency taken? Whoever wants to say something else waits until it is not. */
  get taken() { return this.#now < Math.max(this.#until, this.#mine) || Boolean(this.ears.on && this.synth?.speaking); }

  /** Which of several ways to say something is the easiest for whoever flies this one: its number, or undefined when nobody hears it anyway. luck: 0 to 1, so it is not always the same. */
  prefers(one, list, luck = 0) {
    const who = this.ears.on && list.length > 1 ? this.#seat(one) : null;
    if (!who) return undefined;
    const all = list.map((t, i) => [who.bank.find(t, () => 0)?.cost ?? Infinity, i]).sort((a, b) => a[0] - b[0]), good = all.filter(([cost]) => cost < all[0][0] + 0.9 && cost < Infinity);
    return good.length ? good[Math.floor(luck * good.length)][1] : undefined;
  }
  /** What they really say of {this|that}. */
  words(one, text) { return text.includes('{') ? this.#seat(one)?.bank.words(text) ?? text : text; }

  /** Can somebody say this? one: see roster.js, or null for the controller. */
  can(text, one = null) { const who = one ? this.#seat(one) : this.#bank; return who ? Boolean(who.bank.find(text, () => 0)) : !(one ? this.#crew.size : this.#bank); }

  /** Something that is not for the drone. one: who speaks, see roster.js, or null for the controller, from: as in say(). Gives how long it takes, in seconds, or null if nobody hears it. */
  chat(text, one = null, from = '') {
    if (!this.ears.on || this.loading || this.talking || !this.#wanted(true)) return null;
    const who = one ? this.#seat(one) : this.talks === 'all' ? this.#bank : null;
    if (one?.call === NEWS_CALL && !who) return null;
    if (who && this.#ready) {
      const cuts = who.bank.find(text);
      if (!cuts) { console.warn('nobody can say', text); return null; }
      this.which = from;
      this.#cut(cuts, who, { other: true, pilot: Boolean(one), call: one?.call });
      return cuts.reduce((s, { a, b, stop }) => s + (b - a) / who.bank.rate + FLOW[stop], 0.3);
    }
    if ((one ? this.#crew.size : this.#bank) || !this.synth) return null; // the voice of a computer among real ones would be worse than nobody
    const u = new SpeechSynthesisUtterance(aloud(plain(text)).toLowerCase()), all = this.synth.getVoices().filter((v) => /^en[-_]/i.test(v.lang) && v.localService !== false), n = one ? hash(one.call) : 0;
    Object.assign(u, one ? { voice: all[n % all.length] ?? null, rate: 1.2 + 0.05 * (n % 5), pitch: 0.75 + 0.07 * (n % 9) } : { voice: this.#man(all), rate: 1.3, pitch: 0.92 }, { volume: Math.min(1, 0.5 * this.#volume(one ? 'pilots' : 'tower')), onend: () => this.ears.click(), onerror: () => {} });
    this.#robot = 'other';
    this.synth.speak(u);
    return null;
  }
  /** How loud a voice is that does not come through our own sound. */
  #volume(knob) { return this.ears.loud?.(knob) ?? 1; }
  #man(all) { return all.find((v) => /guy|davis|andrew|mark|david/i.test(v.name)) ?? all[0] ?? null; }

  /** Whatever somebody else is saying: not now. */
  #hush() { this.#fade(this.#others ?? []); this.#others = null; this.#until = this.#now + 0.12; }
  #fade(knobs) { for (const k of knobs) { k.cancelScheduledValues(this.#now); k.setTargetAtTime(0, this.#now, 0.025); } }

  /** Does anybody listen to that? other: it is not for the drone. */
  #wanted(other = false) { return this.hears === 'all' || (this.hears === 'mine' && !other); }

  /** Whose voices one hears from now on. Whoever is speaking and not wanted anymore stops right there. */
  tune(who) {
    this.hears = who;
    if (this.#robot && this.synth?.speaking && !this.#wanted(this.#robot === 'other')) this.synth.cancel();
    if (!this.talking || this.#wanted(Boolean(this.#others))) return;
    this.#fade(this.#knobs);
    this.#others = null;
    this.#until = this.#mine = this.#now + 0.12;
  }

  /** Only one piece, to hear it. */
  piece(id) { if (this.has(id) && this.ears.ctx && !this.talking) this.#send([{ id, stop: 2 }]); }

  untrue = null; // says of a remark whether it would be a lie right now
  #told = new Set();
  #last2 = '';
  #joked = -1e9;
  /** What there is something to say about, and what was said last. */
  get stories() { return this.#bank ? [...this.#bank.bank.moments.keys()] : []; }
  get story() { return this.#last2; }
  /** Something happened, and there is something to say about it. Not every time, or it gets old, and nothing twice before everything else was said once. */
  moment(what, rest = 25, like = null) {
    const { untrue } = this;
    const its = new RegExp(`^any-${what}(-\\d+)?$`), all = [...[...this.#lines.keys()].filter((id) => its.test(id)).map((id) => ({ id, name: id })), ...(this.talks === 'all' && this.#bank?.bank.moments.get(what) || []).map((m) => ({ ...m, name: m.text }))].filter((m) => !untrue?.(m.name) && (!like || like.test(m.name))), now = performance.now();
    let mine = all.filter((m) => !this.#told.has(m.name));
    if (!mine.length && all.length) { for (const m of all) if (all.length < 3 || m.name !== this.#last2) this.#told.delete(m.name); mine = all.filter((m) => !this.#told.has(m.name)); }
    if (!this.#wanted() || !mine.length || !this.#ready || this.taken || now - (this.#said.get(what) ?? -1e9) < rest * 1000 || (rest && now - this.#joked < 7000)) return false;
    const one = mine[Math.floor(Math.random() * mine.length)];
    this.#said.set(what, now);
    this.#joked = now;
    this.#told.add(this.#last2 = one.name);
    this.which = 'tower';
    if (one.id) this.#send([{ id: one.id, stop: 2 }]); else this.#cut([{ ...one, stop: 2 }]);
    return true;
  }

  get #ready() { return this.ears.on && (this.ears.at != null || this.ears.ctx?.state === 'running'); }
  get #now() { return this.ears.at ?? this.ears.ctx?.currentTime ?? 0; } // while a clip is made it has its own clock

  /** Says it, unless somebody is still talking. plane: the calm voice in the cockpit, which waits until the radio is quiet. from: 'tower', or a room full of scopes. */
  say(text, plane = false, from = '') {
    const { synth, ears } = this, now = performance.now();
    this.own = false;
    if (!plane && (this.loading || !this.#wanted())) return false;
    if (!plane && this.#ready) {
      const cuts = this.talks === 'all' ? this.#bank?.bank.find(text) : null, list = cuts ?? (this.known ? pieces(text, (id) => this.has(id)) : null);
      if (list) {
        if (this.#now < this.#mine && now - this.#last < 15000) return false;
        const go = () => { this.which = from; if (cuts) this.#cut(cuts); else this.#send(list); }, rest = this.#until - this.#now;
        this.#last = now;
        this.own = true;
        if (!this.#others || rest <= 0) go();
        else if (/^TRAFFIC ALERT|GO AROUND/.test(text)) { this.#hush(); go(); } // that cannot wait
        else { this.#mine = this.#until + 1.5; setTimeout(() => { if (this.#wanted()) go(); }, 1000 * rest + 260); } // as soon as the others are done
        return true;
      }
    }
    if (!ears.on || !synth || (!plane && ((synth.speaking && now - this.#last < 15000) || this.talking))) return false;
    if (!plane) { this.#last = now; synth.cancel(); }
    const u = new SpeechSynthesisUtterance(spoken(plain(text)).toLowerCase()), all = synth.getVoices().filter((v) => /^en[-_]US/i.test(v.lang));
    Object.assign(u, { voice: this.#man(all), rate: 1.22, pitch: 0.92, volume: Math.min(1, 0.9 * this.#volume('tower')), onend: () => ears.click(), onerror: () => {} });
    if (plane) { // it waits until the controller is done
      Object.assign(u, { voice: all.find((v) => /zira|aria|jenny|michelle|samantha/i.test(v.name)) ?? u.voice, rate: 1.05, pitch: 1, volume: Math.min(1, 0.9 * this.#volume('bells')), onend: null });
      const wait = this.talking ? (this.#until - this.#now) * 1000 + 60 : 0;
      setTimeout(() => { this.#robot = null; synth.speak(u); }, wait);
      return true;
    }
    ears.click();
    setTimeout(() => { if (!this.#wanted()) return; this.#robot = 'mine'; synth.speak(u); }, 90);
    return true;
  }
}
