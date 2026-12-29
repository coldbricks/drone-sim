// Keeps the screen on while somebody flies. To Windows a controller is not a hand on the computer: after a few minutes without mouse or keyboard the screen goes dark in mid-flight, and a laptop falls
// asleep with it and leaves its graphics card a third of the power. Whoever puts the controller down gets all that back a little later, so a page that was left open does not burn all night.
export const REST = 300, AGAIN = 10; // seconds: from the last touch until the screen may go off again, and between two tries

export class Awake {
  #ask;
  #lock = null;
  #asking = false;
  #touched = -Infinity;
  #tried = -Infinity;

  constructor(ask = () => navigator.wakeLock?.request('screen')) { this.#ask = ask; } // only there on this computer or over https

  get on() { return this.#lock !== null; }

  /** Once per picture. now: in seconds. hands: is somebody at the sticks right now? */
  tick(now, hands) {
    if (hands) this.#touched = now;
    if (now - this.#touched >= REST) return this.rest();
    if (this.#lock || this.#asking || now - this.#tried < AGAIN) return;
    this.#tried = now;
    this.#hold();
  }

  /** Lets go right away: the headset was taken off, and then no more pictures come that could count the time. With the next touch it asks again at once. */
  rest() { this.#touched = this.#tried = -Infinity; this.#lock?.release(); this.#lock = null; }

  async #hold() {
    this.#asking = true;
    try {
      const lock = await this.#ask();
      lock?.addEventListener('release', () => { if (this.#lock === lock) this.#lock = null; }); // the browser takes it back when the page is hidden. Then tick() asks again
      if (this.#touched === -Infinity) lock?.release(); else this.#lock = lock ?? null; // too late, nobody needs it any more
    } catch { /* the battery is low, or the page is hidden: then without */ }
    this.#asking = false;
  }
}
