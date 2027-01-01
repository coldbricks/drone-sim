// What happened, so one can watch it again: every step of the physics as it came, with only what moved in it, and beside it what was thrown, what stood there, and where the drone and the camera were.
// No picture in here. wreck.js runs a tape through the same code as the real thing, so dust, fire and noise come by themselves.
import { SIZES } from './smash.wgsl.js';

const N = SIZES.things, HIDDEN = -5000; // things there can be: a strong card has twice as many. And how low those lie that are not there
const GRAIN = 1 / 64; // finer steps go together, in seconds
const LEAD = 2.2; // so many seconds before it begins are kept, too: the way there
const PLACE = 4e-4, TURN = 4e-4; // what moved less stays where it was: meters, and parts of a turn
const SAMPLE = 24; // numbers per spot of the way: see way()
const size = (f) => 24 * f.which.length + 4 * f.hits.length + 200; // about how many bytes a frame takes
const near = (list, t, key) => { let a = 0, b = list.length; while (a < b) { const m = (a + b) >> 1; if (key(list[m]) <= t) a = m + 1; else b = m; } return a - 1; }; // the last one that is not later than t, or -1

export class Tape {
  frames = []; // { time, n, down, awake, hits, single, bangs, which, place, rest }
  gone = 0; // frames that had to go to make room: so the first one of `frames` has this number
  bytes = 0;
  takes = []; // { from, to, lead, name }: what was thrown when. to: when it was quiet again, or Infinity
  notes = []; // { t, what, with }: what has to happen besides what the physics says
  cast = []; // { item, first, n, slot, looks, base, from, to, enter }: buildings, from which frame on to which
  balls = new Map(); // number -> { r, arm }
  parts = new Map(); // number -> mesh
  way = []; // where drone and camera were: [t, ...], see SAMPLE
  costs = []; // what all of it had cost by then: [t, dollars], see bill.js
  start = new Float32Array(8 * N); // where everything was before the first frame
  #last = new Float32Array(8 * N); // and where it is by the last one
  #early = []; // the way while nothing moved, by the clock on the wall
  #late = null; // steps that were too fine to be kept on their own
  #calm = true;
  #list = new Uint16Array(N);
  marks = []; // burnt and dusty ground there was before
  holes = null; // and the holes in Google's picture, see gap.js

  /** most: how many bytes it may take. What is older goes. */
  constructor(most = 4e8) { this.most = most; }

  get length() { return this.frames.length; }
  /** From when to when there is something to see, in seconds of the physics. */
  get from() { return this.frames[0]?.time ?? 0; }
  get to() { return this.frames.at(-1)?.time ?? 0; }

  /** From the beginning. pose: where everything is now. */
  clear(pose = null, marks = []) {
    this.marks = marks.map((m) => ({ ...m }));
    this.holes = null;
    this.frames = [];
    this.takes = [];
    this.notes = [];
    this.flights = [];
    this.cast = [];
    this.way = [];
    this.costs = [];
    this.gone = this.bytes = 0;
    this.balls.clear();
    this.parts.clear();
    this.#early = [];
    this.#late = null;
    this.#calm = true;
    if (pose) this.start.set(pose); else for (let i = 0; i < 8 * N; i += 8) { this.start.fill(0, i, i + 8); this.start[i + 1] = HIDDEN; this.start[i + 3] = this.start[i + 7] = 1; }
    this.#last.set(this.start);
  }

  /** One more step. All of it is copied. */
  add({ time, pose, n, down, awake, hits, single, bangs = [], hung = 0 }) {
    const late = this.#late, last = this.frames.at(-1);
    if (last && time <= last.time) return;
    if (this.#calm) { // it begins
      const from = last?.time ?? 0, open = this.takes.at(-1);
      this.#calm = false;
      if (!open || open.to < Infinity) this.take('', from);
      this.takes.at(-1).lead = this.#join(this.takes.at(-1).from);
    }
    if (awake && !bangs.length && last && time - last.time < GRAIN * (n > 36000 ? 3 : n > 16000 ? 2 : 1)) { // only what cannot be told later. When half the town comes down fewer steps do: nobody sees that among so many pieces
      this.#late = { hits: late ? [...late.hits, ...hits] : [...hits] };
      return;
    }
    const L = this.#last, list = this.#list;
    let m = 0;
    for (let i = 2, o = 16; i < n; i++, o += 8) {
      if (Math.abs(pose[o] - L[o]) > PLACE || Math.abs(pose[o + 1] - L[o + 1]) > PLACE || Math.abs(pose[o + 2] - L[o + 2]) > PLACE || pose[o + 3] !== L[o + 3]
        || Math.abs(pose[o + 4] - L[o + 4]) > TURN || Math.abs(pose[o + 5] - L[o + 5]) > TURN || Math.abs(pose[o + 6] - L[o + 6]) > TURN || Math.abs(pose[o + 7] - L[o + 7]) > TURN) list[m++] = i;
    }
    const buffer = new ArrayBuffer(m * 24), place = new Float32Array(buffer, 0, 3 * m), rest = new Int16Array(buffer, 12 * m, 5 * m), which = new Uint16Array(buffer, 22 * m, m);
    for (let k = 0; k < m; k++) {
      const o = 8 * list[k];
      which[k] = list[k];
      for (let c = 0; c < 3; c++) place[3 * k + c] = L[o + c] = pose[o + c];
      L[o + 3] = pose[o + 3];
      rest[5 * k] = Math.round(32767 * Math.max(0, Math.min(1, pose[o + 3])));
      for (let c = 0; c < 4; c++) { L[o + 4 + c] = pose[o + 4 + c]; rest[5 * k + 1 + c] = Math.round(32767 * Math.max(-1, Math.min(1, pose[o + 4 + c]))); }
    }
    this.frames.push({ time, n, down, awake, hung, bangs, single: single.map((x) => [...x]), hits: Float32Array.from(late ? [...late.hits, ...hits] : hits), which, place, rest });
    this.#late = null;
    this.bytes += size(this.frames.at(-1));
    if (!awake) { this.#calm = true; const t = this.takes.at(-1); if (t) t.to = time; }
    while (this.bytes > this.most && this.frames.length > 2) this.#drop();
  }

  /** The oldest frame goes. */
  #drop() {
    const f = this.frames.shift();
    this.#put(this.start, f);
    this.gone++;
    this.bytes -= size(f);
    const from = f.time;
    this.takes = this.takes.filter((t) => t.to > from && t.from >= from - 1e-6);
    if (!this.takes.length) this.takes.push({ from, to: Infinity, lead: 0, name: '' });
    while (this.notes.length && this.notes[0].t < from) this.notes.shift();
    this.cast = this.cast.filter((c) => c.to > this.gone);
    while (this.costs.length > 1 && this.costs[1][0] <= from) this.costs.shift(); // the last one before stays: that much it was already
    if (this.way.length > 400 && this.way[200][0] < from) this.way.splice(0, 200);
  }

  #put(pose, { which, place, rest }) {
    for (let k = 0; k < which.length; k++) {
      const o = 8 * which[k];
      pose[o] = place[3 * k]; pose[o + 1] = place[3 * k + 1]; pose[o + 2] = place[3 * k + 2]; pose[o + 3] = rest[5 * k] / 32767;
      pose[o + 4] = rest[5 * k + 1] / 32767; pose[o + 5] = rest[5 * k + 2] / 32767; pose[o + 6] = rest[5 * k + 3] / 32767; pose[o + 7] = rest[5 * k + 4] / 32767;
    }
    return pose;
  }

  /** Puts what moved in the kth frame into such a picture of everything. k: counted from the first one there is now. */
  apply(pose, k) { return this.#put(pose, this.frames[k]); }

  /** The last frame that is not later than t, or -1 if that is before the first one. */
  at(t) { return near(this.frames, t, (f) => f.time); }

  /** What all of it has cost by now. */
  cost(t, all) { if ((this.costs.at(-1)?.[1] ?? 0) !== all) this.costs.push([t, all]); }

  /** Something is thrown, or begins some other way. */
  take(name, t) {
    const old = this.takes.at(-1);
    if (old && t - old.from < 0.05 && !old.name) { old.name = name; return old; }
    const x = { from: t, to: Infinity, lead: 0, name };
    this.takes.push(x);
    if (this.takes.length > 60) this.takes.shift();
    return x;
  }

  flights = []; // what flew by itself, without the physics: { from, to, p, v, r, arm, torch }, see thrown.js
  /** One of them is there. t: when, shot: what flew. */
  flew(t, { t: long, p, v, r, arm, torch, id }) { if (long > 0.03) { this.flights.push({ from: t - long, to: t, p: [...p], v: [...v], r, arm, torch: torch ?? id }); if (this.flights.length > 400) this.flights.shift(); } }
  /** Something to do again at that time. */
  note(t, what, ...rest) { this.notes.push({ t, what, with: rest }); }

  // ------------------------------------------------ what stands there

  /** A building was put up. looks: its numbers for the picture, base: where its pieces stand. More in `o`: slot, and what the picture wants to know of the site. */
  put(item, first, n, looks, base, o) { this.cast.push({ ...o, item, first, n, looks, base, from: this.gone + this.frames.length, to: Infinity, enter: null }); }
  /** It is cleared away. */
  drop(item) { const c = this.cast.findLast((x) => x.item === item); if (c && c.to === Infinity) { c.to = this.gone + this.frames.length; for (let i = c.first; i < c.first + c.n; i++) { const o = 8 * i; this.#last.fill(0, o, o + 8); this.#last[o + 1] = HIDDEN; this.#last[o + 3] = this.#last[o + 7] = 1; } } }

  /** Where Google's picture of it opens because the drone goes in there. */
  enter(item, at) { const c = this.cast.findLast((x) => x.item === item); if (c) c.enter = { at, from: this.gone + this.frames.length }; }

  /** What stands there in the kth frame. What came later stands there from the beginning, if the room was free: nobody sees it before it is hit, and a tape in which a house pops up looks wrong. */
  stage(k) {
    const s = this.gone + k, now = this.cast.filter((c) => c.to > s && c.from <= s), clash = (a, b) => a.slot === b.slot || (a.first < b.first + b.n && b.first < a.first + a.n);
    for (const c of this.cast) if (c.from > s && !now.some((x) => clash(x, c)) && !this.cast.some((x) => x !== c && x.from < c.from && x.to > s && clash(x, c))) now.push(c);
    return now;
  }

  // ------------------------------------------------ the way of the drone and of the camera

  /** Where they are at this moment. t: the clock of the physics, wall: the one on the wall, both in seconds. x: SAMPLE - 1 numbers. moving: does the clock run? */
  track(t, wall, x, moving) {
    if (!moving) { // the way there: it is only wanted if something begins soon
      const e = this.#early;
      if (e.length && wall - e.at(-1)[0] < 0.012) return;
      e.push([wall, ...x]);
      while (wall - e[0][0] > LEAD) e.shift();
      this.now = wall;
      return;
    }
    const w = this.way;
    if (w.length && t - w.at(-1)[0] < 0.004) return;
    w.push([t, ...x]);
    if (w.length > 24000) w.splice(0, 4000);
  }

  /** It begins at t: what was before that counts backward from there. How many seconds that is. */
  #join(t) {
    const e = this.#early, now = this.now ?? 0;
    this.#early = [];
    if (e.length < 2) return 0;
    const lead = now - e[0][0], take = this.takes.at(-1);
    take.way = e.map(([w, ...x]) => [t - (now - w), ...x]);
    return lead;
  }

  /** Where they were at time t of a take, or null. */
  where(t, take = null, out = new Array(SAMPLE)) {
    const w = take?.way?.length && t < take.from ? take.way : this.way, i = near(w, t, (x) => x[0]);
    if (!w.length) return null;
    const a = w[Math.max(0, i)], b = w[Math.min(w.length - 1, i + 1)], k = b[0] > a[0] ? Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))) : 0;
    for (let c = 0; c < a.length; c++) out[c] = a[c] + (b[c] - a[c]) * k;
    out.length = a.length;
    out.apart = b[0] - a[0] > 0.5 && k > 0; // nobody was watching in between
    return out;
  }

  /** What a take is about: when it hits (the first time much breaks), where, and when most is over. */
  about(take) {
    const list = this.frames, i0 = Math.max(0, this.at(take.from)), out = { hit: null, at: null, calm: Math.min(take.to, this.to) };
    let most = 0, down0 = list[i0]?.down ?? 0, early = null, hard = 0, there = null;
    for (let i = i0; i < list.length && list[i].time <= take.to; i++) {
      const f = list[i];
      let e = 0, x = 0, y = 0, z = 0;
      for (let h = 0; h < f.hits.length; h += 7) { const w = Math.min(f.hits[h + 3], 4e5); e += w; x += w * f.hits[h]; y += w * f.hits[h + 1]; z += w * f.hits[h + 2]; }
      if (f.bangs.length) { out.hit ??= f.time; out.at ??= [...f.bangs[0].p]; }
      if (out.hit === null && e > 2.5e4 && f.down > down0) { out.hit = f.time; out.at = [x / e, y / e, z / e]; }
      if (early === null && f.down > down0 + 3) early = f.time;
      if (e > hard && (early === null || f.time < early + 0.3)) { hard = e; there = [x / e, y / e, z / e]; }
      if (e > 2e4 || f.down > most) { most = Math.max(most, f.down); out.calm = Math.min(f.time + 1.6, this.to); }
    }
    if (out.hit === null && early !== null) { out.hit = early; out.at = there; } // a soft one, into a front door or a tree
    return out;
  }

  /** When one single thing is at rest again in a take, or null if it never moved: the top of a mast falls for a long time before it hits anything. i: which of the things. */
  stops(take, i, fast = 1.5) {
    const list = this.frames;
    let last = null, y = null, t = null;
    for (let k = Math.max(0, this.at(take.from)); k < list.length && list[k].time <= take.to; k++) {
      const { which, place, time } = list[k];
      let a = 0, b = which.length;
      while (a < b) { const m = (a + b) >> 1; if (which[m] < i) a = m + 1; else b = m; }
      if (which[a] !== i) continue;
      const p = place.subarray(3 * a, 3 * a + 3);
      if (y && time > t && Math.hypot(p[0] - y[0], p[1] - y[1], p[2] - y[2]) / (time - t) > fast && time - t < 0.5) last = time;
      y = [...p]; t = time;
    }
    return last;
  }
}
export { LEAD, SAMPLE };
