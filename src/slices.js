// Long work on the side, cut into slices: all of it together gets a few milliseconds after every picture, so no picture is late because of it.
const SLICE = 2.5, next = globalThis.requestAnimationFrame ?? ((f) => setTimeout(f, 1));
let end = 0, waiting = [];

/** For the middle of long work: const r = rest(); if (r) await r; Gives nothing as long as there is time left, or a promise that is kept after the next picture. */
export function rest() {
  if (performance.now() < end) return null;
  return new Promise((ok) => {
    if (waiting.push(ok) > 1) return;
    next(() => setTimeout(() => { const all = waiting; waiting = []; end = performance.now() + SLICE; for (const go of all) go(); }));
  });
}
