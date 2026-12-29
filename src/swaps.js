// Which of Google's tiles are in the picture, and how one takes the place of others: softly, all pieces of a swap at the same time, grain by grain (light.js, and finish.js evens it out). The library says what should be there (want, leave).
// What is there may only go when everything that takes its place is ready, and nothing begins to change while it is still changing. At a thousand miles an hour the same piece of ground is
// replaced again and again within a blink, and there must never be a gap through which one sees the sky. test/swaps.test.js flies through made-up worlds and looks for one.

export const LONG = 300; // how long a change takes, in milliseconds

export class Swaps {
  soft = false; // whether tiles change softly. Not while everything is loaded behind the curtain
  there = new Set(); // what is in the picture
  #wanted = new Set();
  #lacking = new Set(); // it should be there, but is not, or is just going
  #stale = new Set(); // it is there, and should not be anymore
  #fades = new Map(); // tile -> { from: since when, out: it is the one that goes, swap }
  #covered = new Set(); // lacking, but something else still stands in its place

  /** ready(tile): is it on the graphics card? seen(tile): could one see it, if it was there? show(tile, on): in the picture or not. grade(tile, v): 1 it is all there, below 1 how much of it already is, from 1 to 2 how much of it is gone. */
  constructor({ ready, seen, show, grade }) { Object.assign(this, { ready, seen, show, grade }); }

  want(tile) {
    this.#wanted.add(tile);
    this.#stale.delete(tile);
    if (!this.there.has(tile) || this.#fades.get(tile)?.out) this.#lacking.add(tile);
    if (!this.soft) this.settle();
  }

  leave(tile) {
    this.#wanted.delete(tile);
    this.#lacking.delete(tile);
    if (this.there.has(tile)) this.#stale.add(tile);
    if (!this.soft) this.settle();
  }

  /** Puts one into the picture that nobody asked for: a coarse one stands in until the finer ones that belong there are ready. */
  stand(tile) {
    if (this.there.has(tile) || !this.ready(tile)) return false;
    this.grade(tile, 1);
    this.#see(tile, true);
    if (!this.#wanted.has(tile)) this.#stale.add(tile);
    return true;
  }

  /** It is gone, from memory or from the graphics card, or it is drawn some other way from now on. What was just taking its place is there at once. */
  drop(tile) {
    const f = this.#fades.get(tile);
    for (const s of [this.#wanted, this.#lacking, this.#stale, this.#covered]) s.delete(tile);
    if (this.there.has(tile)) this.#see(tile, false);
    this.#fades.delete(tile);
    if (f) this.grade(tile, 1);
    if (f?.out) for (const t of f.swap.into) if (this.#fades.get(t)?.swap === f.swap) this.#end(t);
  }

  /** Is anything changing right now? */
  get changing() { return this.#fades.size > 0; }

  /** Is something else still standing where this one belongs? Then it can wait. */
  covered(tile) { return this.#covered.has(tile); }

  #see(tile, on) { if (on) this.there.add(tile); else this.there.delete(tile); this.show(tile, on); }

  /** Looks what can change now. After every look around, and whenever something got ready. */
  settle(now = performance.now()) {
    this.#covered.clear();
    const up = (t, is) => { for (let p = t.parent; p; p = p.parent) if (is(p)) return p; return null; };
    // does something show in all the dots that one which has been coming since then does not have yet? In its place, or in all of the finer ones one could see
    const holds = (p, since) => { const f = this.#fades.get(p); return this.there.has(p) && (!f || (f.out && f.from >= since)); }, parts = (t, since) => t.children.length > 0 && t.children.every((c) => !this.seen(c) || holds(c, since) || parts(c, since));
    for (const [t, f] of this.#fades) if (!f.out && !up(t, (p) => holds(p, f.from)) && !parts(t, f.from)) this.#end(t); // one sees more of it now than what it takes the place of
    if (!this.#lacking.size && !this.#stale.size) return;
    const swaps = new Map(), one = new Map(), kept = new Set(), stays = (t) => this.#stale.has(t) && !this.#fades.get(t)?.out;
    const join = (key, into, from) => { let s = swaps.get(key); if (!s) swaps.set(key, s = { into: new Set(), from: new Set() }); s.into.add(into); s.from.add(from); one.set(into, key); kept.add(into).add(from); };
    const full = (t) => !this.seen(t) || (this.there.has(t) && !this.#fades.get(t)?.out) || (t.children.length > 0 && t.children.every(full));
    if (this.soft) {
      for (const t of this.#lacking) {
        let old = up(t, stays);
        if (!old && !this.there.has(t) && !this.ready(t) && (old = up(t, (p) => this.there.has(p)))) { this.#fades.delete(old); this.grade(old, 1); } // it was just going, but there is nothing else yet
        const since = this.#fades.get(old)?.from;
        if (since && this.ready(t) && !up(old, (p) => holds(p, since)) && !holds(t, since) && !parts(t, since)) old = null; // that one is only just coming, and here nothing else is behind it
        if (old) join(old, t, old);
      }
      for (const t of this.#stale) if (stays(t)) { const next = up(t, (p) => this.#lacking.has(p)); if (next) join(one.get(next) ?? next, next, t); }
    }
    for (const [key, s] of swaps) {
      if (s.into.has(key) && this.ready(key) && !full(key)) { for (const t of s.into) kept.delete(t); for (const t of s.from) kept.delete(t); continue; } // the finer ones have holes, so there is nothing to wait for
      if ([...s.into].every((t) => this.ready(t) && !this.#fades.has(t)) && ![...s.from].some((t) => this.#fades.has(t))) {
        for (const t of s.into) { this.#lacking.delete(t); this.#see(t, true); this.#fades.set(t, { from: now, out: false, swap: s }); this.grade(t, 0); }
        for (const t of s.from) this.#fades.set(t, { from: now, out: true, swap: s });
      } else for (const t of s.into) this.#covered.add(t);
    }
    // what only came into view is there at once, or a quick turn would show holes, and what only left it goes
    for (const t of this.#lacking) if (!kept.has(t)) { if (this.#fades.has(t)) this.#end(t); else if (this.ready(t)) { this.#see(t, true); this.#lacking.delete(t); } }
    for (const t of this.#stale) if (!kept.has(t) && !this.#fades.get(t)?.out) {
      let last = null; // what is just coming in the same place needs it as long as it is not all there
      for (const [n, f] of this.#fades) if (!f.out && n !== t && (this.#wanted.has(n) || kept.has(n)) && (up(n, (p) => p === t) || up(t, (p) => p === n)) && !(last?.from > f.from)) last = f;
      if (last) { this.#fades.set(t, { from: last.from, out: true, swap: last.swap }); continue; }
      if (this.#fades.has(t)) this.#end(t);
      this.#see(t, false);
      this.#stale.delete(t);
    }
  }

  #end(tile) {
    const { out } = this.#fades.get(tile), again = this.#wanted.has(tile);
    this.#fades.delete(tile);
    this.grade(tile, 1);
    if (!out) return;
    if (again && !this.#covered.has(tile)) { this.#lacking.delete(tile); return; } // it is needed again, and nothing else is there
    this.#see(tile, false);
    this.#stale.delete(tile);
  }

  /** Before every picture: how far each of them is. True when something changed. */
  fade(now = performance.now()) {
    if (!this.#fades.size) return false;
    let done = false;
    for (const [tile, { from, out }] of [...this.#fades]) {
      const k = (now - from) / LONG;
      if (k >= 1) { this.#end(tile); done = true; } else this.grade(tile, out ? 1.0001 + 0.9998 * k : 0.9999 * k);
    }
    if (done) this.settle(now);
    return true;
  }
}
