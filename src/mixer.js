// How loud everything is, each thing with a knob of its own: the engines, the controller, the other pilots, the place around, what breaks. The browser keeps where they are. Knows nothing of the sounds themselves.
const KEEP = 'drone_mixer', MOST = 1.5;

/** What there is, in the order one reads it: its name, and what is behind it. */
export const KNOBS = {
  all: ['EVERYTHING', 'All of it together'],
  motor: ['ENGINES', 'The drone: its motors, and the air that rushes by'],
  tower: ['CONTROLLER', 'The tower and the radar room'],
  pilots: ['PILOTS', 'Everybody else on the frequency'],
  room: ['RADIO NOISE', 'What is behind the voices on the radio'],
  world: ['SURROUNDINGS', 'Wind, birds, crickets, the city'],
  crash: ['CRASHES', 'What breaks, burns and explodes'],
  sirens: ['SIRENS', 'Police, fire engines and ambulances'],
  bells: ['ALERTS', 'The calm tones, and the voice in the cockpit'],
};
/** How much louder a knob makes it: 1 at 100 %, nothing at 0, and in between the way an ear hears it. */
export const gain = (v) => (v <= 0.005 ? 0 : v ** 1.7);

export class Mixer {
  #at = Object.fromEntries(Object.keys(KNOBS).map((k) => [k, 1]));
  turned = null; // (which): somebody turned that one

  constructor(keep = globalThis.localStorage) {
    this.keep = keep;
    let had = {};
    try { had = JSON.parse(keep?.getItem(KEEP) ?? '{}') ?? {}; } catch { /* then as usual */ }
    for (const k of Object.keys(KNOBS)) if (Number.isFinite(had[k])) this.#at[k] = Math.max(0, Math.min(MOST, had[k]));
  }

  /** Where it stands: 0 to 1.5. */
  get(k) { return this.#at[k]; }
  /** How much of the sound comes through there. */
  gain(k) { return gain(this.#at[k]); }
  said(k) { const v = Math.round(this.#at[k] * 100); return v ? `${v}%` : 'OFF'; }
  get usual() { return Object.values(this.#at).every((v) => v === 1); }

  set(k, v) {
    const next = Math.round(Math.max(0, Math.min(MOST, v)) * 100) / 100, was = this.#at[k];
    if (next === was) return;
    this.#at[k] = next;
    this.turned?.(k);
    try { this.keep?.setItem(KEEP, JSON.stringify(this.#at)); } catch { /* not there the next time, then */ }
  }
  /** Up or down by a tenth. */
  step(k, by) { this.set(k, Math.round(this.#at[k] * 10 + by) / 10); }
  /** Off, or back to the usual. */
  mute(k) { this.set(k, this.#at[k] ? 0 : 1); }
  reset() { for (const k of Object.keys(KNOBS)) this.set(k, 1); }
}
export { MOST };
