// How one likes to see things, in the headset and on the screen. Every tile in the menu goes to the next of a few steps, and the browser remembers them.
const KEEP = 'drone_vr_view';

/** What there is to choose from: a name, and the steps. The first number behind the steps is the usual one. */
export const WISHES = {
  far: { name: 'THE DRONE IS', steps: [['CLOSE', 0.9], ['NOT FAR AHEAD', 1.35], ['FARTHER AHEAD', 2], ['FAR AHEAD', 3], ['VERY FAR AHEAD', 5]], usual: 1 }, // times as far as on the screen
  high: { name: 'YOU SIT', steps: [['BEHIND IT', 0.25], ['A LITTLE HIGHER', 1], ['HIGHER', 2.2], ['WELL ABOVE IT', 4]], usual: 1 },
  size: { name: 'THE WORLD IS', steps: [['REAL SIZE', 1], ['HALF AS LARGE', 2], ['A FIFTH', 5], ['A MODEL', 12]], usual: 0 }, // so many meters out there are one in the room
  depth: { name: '3D IS', steps: [['ALMOST FLAT', 0.35], ['SOFTER', 0.65], ['REAL', 1], ['STRONGER', 1.6], ['VERY STRONG', 3], ['LIKE A GIANT', 8]], usual: 2 }, // how far apart the eyes are
  haze: { name: 'HAZE', steps: [['NONE', 0], ['A LITTLE', 0.4], ['AS IT IS', 1], ['MORE', 2.2], ['A LOT', 5]], usual: 2 }, // times as much as on a clear day
  bright: { name: 'BRIGHTNESS', steps: [['DARKER', 0.75], ['AS IT IS', 1], ['BRIGHTER', 1.25], ['VERY BRIGHT', 1.6]], usual: 1 },
  color: { name: 'COLORS', steps: [['BLACK AND WHITE', 0], ['SOFTER', 0.7], ['AS THEY ARE', 1], ['STRONGER', 1.22], ['VERY STRONG', 1.5]], usual: 2 },
  street: { name: 'LAMPS, SIGNS, HYDRANTS', steps: [['NONE', 0], ['ONLY CLOSE ONES', 0.45], ['ALL OF THEM', 1]], usual: 2 }, // what stands along the streets: from how far away one sees it
  sharp: { name: 'SHARPNESS', steps: [['BY ITSELF', -1], ['ALWAYS THE FINEST', 6], ['IN BETWEEN', 4], ['SMOOTHNESS FIRST', 2]], usual: 0 }, // which step of vr.js. By itself: as fine as it can be without a stumble
  screen: { name: 'SCREEN IN HAND', steps: [['OFF', 0], ['WHEN YOU LOOK AT IT', 1]], usual: 1 },
  labels: { name: 'BUTTON LABELS', steps: [['OFF', 0], ['WHEN YOU LOOK AT THEM', 1], ['ALWAYS', 2]], usual: 1 },
};

/** The ones that count on the screen, too. */
export const PICTURE = ['haze', 'bright', 'color', 'street'];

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
  /** Up or down, and no farther than there is. */
  step(k, by) { this.#at[k] = Math.max(0, Math.min(WISHES[k].steps.length - 1, this.#at[k] + by)); this.#save(); }
  /** Everything that hangs on the hands, all at once: is any of it there, and off with it, or back. */
  get tags() { return Boolean(this.#at.labels || this.#at.screen); }
  untag() { const on = this.tags ? 0 : 1; Object.assign(this.#at, { labels: on, screen: on }); this.#save(); }
  reset(some = Object.keys(WISHES)) { for (const k of some) this.#at[k] = WISHES[k].usual; this.#save(); }
  #save() { try { this.keep?.setItem(KEEP, JSON.stringify(this.#at)); } catch { /* not there the next time, then */ } }
}
