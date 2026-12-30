// One Google session lasts three hours, by the clock on the wall: also while the computer sleeps or the window lies in a corner and its timers stand still. So the clock is asked, not a timer.
const LONG = 170 * 60000, PATIENT = 2 * 60000;

export class Session {
  #due;
  #tries = 0;
  #busy = null;

  /** renew(): may there be another one? It counts as a map load. refresh(): gets it from Google. failed(error): it did not come. */
  constructor({ renew, refresh, failed = () => {}, now = Date.now }) { Object.assign(this, { renew, refresh, failed, now }); this.#due = now() + LONG; }

  /** Gets a new one if the old one is about to end. Called once a minute, whenever somebody looks at the page again, and before a new place is loaded. */
  check() {
    if (this.#busy || this.now() < this.#due) return this.#busy ?? Promise.resolve(false);
    return this.#busy = this.#new().finally(() => { this.#busy = null; });
  }

  async #new() {
    try {
      if (!(await this.renew())) { this.#due = this.now() + 5 * PATIENT; return false; }
      await this.refresh();
      this.#tries = 0;
      this.#due = this.now() + LONG;
      return true;
    } catch (err) {
      this.failed(err);
      this.#due = this.now() + PATIENT * 2 ** Math.min(4, this.#tries++); // every try counts as a load, so not too often
      return false;
    }
  }
}
