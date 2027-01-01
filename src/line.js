// What is done one after the other, and what somebody waits for comes first. The worker that gets buildings ready (cook-worker.js) has only one stage for that. Knows nothing of buildings.
/** Whoever is at it throws this when somebody waits for something else (yields): it begins again afterwards. */
export const LATER = new Error('later');

export class Line {
  #waits = []; // { kind, work, ok, no }
  #job = null;
  #hurry = new Map(); // what somebody waits for, and until when that counts
  #rush = 0; // until when somebody waits for all of it

  constructor(clock = () => performance.now(), long = 9000) { Object.assign(this, { clock, long }); }

  /** Gives what work() gives, once it was its turn. */
  put(kind, work) { return new Promise((ok, no) => { this.#waits.push({ kind, work, ok, no }); this.#next(); }); }

  /** Somebody waits for this one. */
  hurry(kind) { this.#hurry.set(kind, this.clock() + this.long); }
  /** Nobody needs that one anymore: whoever waits for it gets null. */
  drop(kind) {
    this.#hurry.delete(kind);
    if (this.#job?.kind === kind) this.#job.gone = true;
    this.#waits = this.#waits.filter((w) => { if (w.kind === kind) w.ok(null); return w.kind !== kind; });
  }
  /** Somebody waits for all of it, for so many milliseconds. */
  rush(ms) { this.#rush = this.clock() + ms; }

  /** Does anybody wait for anything right now? */
  get soon() { const t = this.clock(); return t < this.#rush || [...this.#hurry.values()].some((until) => t < until); }
  /** Does somebody wait for another one than the one that is being done, or nobody for this one? */
  get yields() { return Boolean(this.#job?.gone) || (this.clock() > this.#rush && !this.#hurry.has(this.#job?.kind) && this.#first() >= 0); }

  #first() { return this.#waits.findIndex((w) => this.#hurry.has(w.kind)); }

  #next() {
    if (this.#job || !this.#waits.length) return;
    const [now] = this.#waits.splice(Math.max(0, this.#first()), 1);
    this.#job = now;
    now.work().then(now.ok, (err) => { if (err !== LATER) now.no(err); else if (now.gone) now.ok(null); else this.#waits.push(now); }).finally(() => { this.#job = null; if (!this.#waits.includes(now)) this.#hurry.delete(now.kind); this.#next(); });
  }
}
