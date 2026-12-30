// Questions to the workers, and who waits for the answers. A building that cannot be made costs that building and nothing else; only when the graphics card or a whole worker is gone nothing works anymore, and then nobody
// waits for it any longer, and whoever smashes something gets to know why nothing happens. Knows nothing of buildings.
const ODD = 3; // so many steps in a row that go wrong are no accident

export class Desk {
  failed = null; // why nothing works anymore
  #asked = new Map();
  #n = 0;
  #bad = 0;

  /** gone(why): from now on nothing works anymore. */
  constructor(gone = () => {}) { this.gone = gone; }

  /** Asks a worker. Gives its answer, or throws what went wrong. */
  ask(worker, message) {
    if (this.failed) return Promise.reject(new Error(this.failed));
    return new Promise((ok, no) => { this.#asked.set(++this.#n, { ok, no }); worker.postMessage({ ...message, ask: this.#n }); });
  }

  /** Something came from a worker: { ask: to which question, error: what went wrong, fatal: nothing works there anymore, tick: it was a step of the physics }. Gives whether anything can be done with it. */
  hear(d) {
    const p = this.#asked.get(d.ask);
    this.#asked.delete(d.ask);
    if (d.tick) this.#bad = d.error ? this.#bad + 1 : 0;
    if (!d.error) { p?.ok(d); return true; }
    p?.no(new Error(d.error));
    if (d.fatal || this.#bad >= ODD) this.fail(d.error);
    return false;
  }

  /** It is over: whoever still waits gets to know it, and so does everybody who asks from now on. */
  fail(why) {
    if (this.failed) return;
    this.failed = why || 'it did not load';
    for (const { no } of this.#asked.values()) no(new Error(this.failed));
    this.#asked.clear();
    this.gone(this.failed);
  }
}
