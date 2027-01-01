// Long work on the side, cut into slices: all of it together gets a few milliseconds after every picture, so no picture is late because of it. Whoever somebody waits for goes first: a house that was hit before the grass
// around another one, and both before trees nobody has looked at yet.
const SLICE = 2.5, LATE = 6, next = globalThis.requestAnimationFrame ?? ((f) => setTimeout(f, 1)); // LATE: every so many slices it is the other way around, or whoever can wait would do so forever
const lines = [[], [], []]; // who waits, by rank
let end = 0, hand = false, due = false, busy = false, count = 0;

const any = () => lines.some((l) => l.length), soon = () => { if (due) return; due = true; next(() => setTimeout(() => { due = false; if (!hand) go(SLICE); })); };

/** One after the other gets its turn, and goes on until it waits again. All at once every one of them would do a bit more than there is time for. */
async function go(ms) {
  end = performance.now() + ms;
  if (busy) return; // somebody is at it, and sees that there is more time
  busy = true;
  const order = ++count % LATE ? lines : [...lines].reverse();
  for (let l; performance.now() < end && (l = order.find((q) => q.length));) {
    l.shift()();
    for (let i = 0; i < 6; i++) await null; // the one that was let go does its work in between
  }
  busy = false;
  if (!hand && any()) soon();
}

/** For the middle of long work: const r = rest(); if (r) await r; Gives nothing as long as there is time left, or a promise that is kept after the next picture. rank: 0 somebody waits for it, 1 one sees that it is missing, 2 it can wait.
 *  Whatever holds up everybody else, like something in the line of wreck.js, is always 0. */
export function rest(rank = 0) {
  if (performance.now() < end && !lines.some((l, i) => i < rank && l.length)) return null;
  return new Promise((ok) => { lines[rank].push(ok); if (!hand) soon(); });
}

/** A headset asks for its pictures by a clock of its own, and the screen may ask 240 times a second at the same time. on: from now on there is only time for work on the side when give() says so. */
export function byHand(on) { if (hand === on) return; hand = on; if (!on && any()) soon(); }

/** There are so many milliseconds left right now. Is there less than half of one, it waits, but not for longer than three pictures: whoever pulled the trigger waits for it. haste: a house was hit, and the physics does not have it yet. Then some of every picture goes there: one that comes late is hardly seen in a headset, a bomb without damage is. */
let hungry = 0;
export function give(ms, haste = false) {
  if (!any()) { hungry = 0; return; }
  if (ms < 0.5 && !haste && ++hungry < 3) return;
  hungry = 0;
  go(haste ? Math.max(3, Math.min(9, ms)) : Math.max(0.8, Math.min(3, ms)));
}

/** The card still draws for so many milliseconds, and the page has nothing to do but wait for it: all of that for whoever somebody waits for. Gives a promise that is kept before the page does anything else, so the picture is still handed over after it. null: nobody waits. */
export const meanwhile = (ms) => (ms > 0.8 && lines[0].length && !busy ? go(Math.min(12, ms)) : null);
