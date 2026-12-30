// The window with the knobs of mixer.js: a slider for everything one hears, and under each a bar that moves with the sound. With a controller the D-pad picks one and turns it.
import { KNOBS, MOST } from './mixer.js';

export class Mixboard {
  #rows = [];
  #row = 0;
  #next = 0;

  /** list: where the rows go, ears: whose knobs these are, off(): is somebody at the keys rather than at a controller? then no row is picked. */
  constructor(list, ears) { this.list = list; this.ears = ears; }

  get open() { return this.#rows.length > 0 && this.list.offsetParent !== null; }

  draw() {
    const { mixer } = this.ears, make = (what, more = {}) => Object.assign(document.createElement(what), more);
    if (!this.#rows.length) this.#rows = Object.entries(KNOBS).map(([k, [name, what]], i) => {
      const li = make('li', { title: what }), head = make('label'), said = make('b'), knob = make('input', { type: 'range', min: 0, max: 100 * MOST, step: 5 }), bar = make('i', { className: 'level' }), full = make('i');
      knob.setAttribute('aria-label', name);
      knob.oninput = () => { this.#row = i; mixer.set(k, knob.value / 100); this.draw(); };
      knob.onchange = () => knob.blur(); // the arrow keys fly the drone
      said.ondblclick = () => { mixer.set(k, 1); this.draw(); };
      head.append(make('span', { textContent: name }), said);
      bar.append(full);
      li.append(head, knob, bar);
      this.list.append(li);
      return { k, li, said, knob, full, at: -1 };
    });
    this.#rows.forEach(({ k, li, said, knob }, i) => { li.className = this.picks && i === this.#row ? 'on' : ''; said.textContent = mixer.said(k); knob.value = Math.round(100 * mixer.get(k)); knob.disabled = !this.ears.on; });
  }

  /** The D-pad: up and down picks a knob, left and right turns it. */
  tune(move, by = 0) {
    this.picks = true;
    this.#row = (this.#row + move + this.#rows.length) % this.#rows.length;
    if (by) this.ears.mixer.step(this.#rows[this.#row].k, by);
    this.draw();
  }

  /** The bars, fifteen times a second and only where something changed. now: milliseconds. */
  tick(now) {
    if (now < this.#next || !this.open) return;
    this.#next = now + 66;
    for (const r of this.#rows) { const v = Math.round(100 * this.ears.level(r.k)) / 100, at = Math.max(v, r.at - 0.06); if (Math.abs(at - r.at) < 0.008) continue; r.at = at; r.full.style.transform = `scaleX(${at.toFixed(2)})`; }
  }
}
