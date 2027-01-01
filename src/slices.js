// Long work on the side, cut into slices: all of it together gets a few milliseconds after every picture, so no picture is late because of it.
const SLICE = 2.5, next = globalThis.requestAnimationFrame ?? ((f) => setTimeout(f, 1));
let end = 0, waiting = [], hand = false;

const go = (ms) => { const all = waiting; waiting = []; end = performance.now() + ms; for (const f of all) f(); }, soon = () => next(() => setTimeout(() => { if (!hand) go(SLICE); }));

/** For the middle of long work: const r = rest(); if (r) await r; Gives nothing as long as there is time left, or a promise that is kept after the next picture. */
export function rest() {
  if (performance.now() < end) return null;
  return new Promise((ok) => { if (waiting.push(ok) === 1 && !hand) soon(); });
}

/** A headset asks for its pictures by a clock of its own, and the screen may ask 240 times a second at the same time. on: from now on there is only time for work on the side when give() says so. */
export function byHand(on) { if (hand === on) return; hand = on; if (!on && waiting.length) soon(); }

/** There are so many milliseconds left right now. Is there less than half of one, it waits, but not for longer than three pictures: whoever pulled the trigger waits for it. haste: a house was hit, and the physics does not have it yet. Then some of every picture goes there: one that comes late is hardly seen in a headset, a bomb without damage is. */
let hungry = 0;
export function give(ms, haste = false) {
  if (!waiting.length) { hungry = 0; return; }
  if (ms < 0.5 && !haste && ++hungry < 3) return;
  hungry = 0;
  go(haste ? Math.max(3, Math.min(9, ms)) : Math.max(0.8, Math.min(3, ms)));
}
