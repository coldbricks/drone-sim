// How one likes to see things in the headset. Every tile in the menu goes to the next of a few steps, and the browser remembers them.
const KEEP = 'drone_vr_view';

/** What there is to choose from: a name, and the steps. The first number behind the steps is the usual one. */
export const WISHES = {
  far: { name: 'THE DRONE IS', steps: [['CLOSE', 0.9], ['NOT FAR AHEAD', 1.35], ['FARTHER AHEAD', 2], ['FAR AHEAD', 3], ['VERY FAR AHEAD', 5]], usual: 1 }, // times as far as on the screen
  high: { name: 'YOU SIT', steps: [['BEHIND IT', 0.25], ['A LITTLE HIGHER', 1], ['HIGHER', 2.2], ['WELL ABOVE IT', 4]], usual: 1 },
  size: { name: 'THE WORLD IS', steps: [['REAL SIZE', 1], ['HALF AS LARGE', 2], ['A FIFTH', 5], ['A MODEL', 12]], usual: 0 }, // so many meters out there are one in the room
  depth: { name: '3D IS', steps: [['ALMOST FLAT', 0.35], ['SOFTER', 0.65], ['REAL', 1], ['STRONGER', 1.6], ['VERY STRONG', 3], ['LIKE A GIANT', 8]], usual: 2 }, // how far apart the eyes are
  screen: { name: 'SCREEN IN HAND', steps: [['OFF', 0], ['LOOK DOWN', 1]], usual: 1 },
  labels: { name: 'BUTTON LABELS', steps: [['OFF', 0], ['ON', 1]], usual: 1 },
};

export class Wishes {
  #at = {};

  constructor(keep = globalThis.localStorage) {
    this.keep = keep;
    let had = {};
    try { had = JSON.parse(keep?.getItem(KEEP) ?? '{}') ?? {}; } catch { /* then as usual */ }
    for (const [k, { steps, usual }] of Object.entries(WISHES)) this.#at[k] = Number.isInteger(had[k]) && had[k] >= 0 && had[k] < steps.length ? had[k] : usual;
  }

  /** The number that goes with it. */
  get(k) { return WISHES[k].steps[this.#at[k]][1]; }
  /** What it is called. */
  said(k) { return WISHES[k].steps[this.#at[k]][0]; }
  get usual() { return Object.entries(WISHES).every(([k, { usual }]) => this.#at[k] === usual); }

  next(k) { this.#at[k] = (this.#at[k] + 1) % WISHES[k].steps.length; this.#save(); }
  reset() { for (const [k, { usual }] of Object.entries(WISHES)) this.#at[k] = usual; this.#save(); }
  #save() { try { this.keep?.setItem(KEEP, JSON.stringify(this.#at)); } catch { /* not there the next time, then */ } }
}
