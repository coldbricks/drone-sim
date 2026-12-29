// A made-up world: a square of 256 cells, tiles in five levels on it, each four times as fine as the one above. Something wants now these and now those, faster than a change takes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LONG, Swaps } from '../src/swaps.js';

const chance = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const grow = (parent = null, from = 0, to = 256, depth = 0) => { const t = { parent, from, to, depth, name: `${from}-${to}` }; t.children = depth < 4 ? [0, 1, 2, 3].map((i) => grow(t, from + i * (to - from) / 4, from + (i + 1) * (to - from) / 4, depth + 1)) : []; return t; };

class World {
  now = 1000;
  ready = new Set();
  shown = new Map(); // what is drawn -> its grade
  wanted = new Set();
  view = [0, 256];

  constructor() { this.root = grow(); this.swaps = new Swaps({ ready: (t) => this.ready.has(t), seen: (t) => t.to > this.view[0] && t.from < this.view[1], show: (t, on) => { if (on) this.shown.set(t, 1); else this.shown.delete(t); }, grade: (t, v) => { if (this.shown.has(t)) this.shown.set(t, v); } }); this.swaps.soft = true; }

  /** What the library would want for how fine it should be at every cell. In view: the cells from a to b. */
  look(fine, a, b) {
    const next = new Set(), down = (t) => { if (t.to <= a || t.from >= b) return; let most = 0; for (let i = t.from; i < t.to; i++) most = Math.max(most, fine(i)); if (t.depth >= most || !t.children.length) next.add(t); else t.children.forEach(down); };
    down(this.root);
    this.view = [a, b];
    for (const t of this.wanted) if (!next.has(t)) this.swaps.leave(t);
    for (const t of next) if (!this.wanted.has(t)) this.swaps.want(t);
    this.wanted = next;
    this.swaps.settle(this.now);
  }

  load(t) { this.ready.add(t); this.swaps.settle(this.now); }

  pass(ms) { this.now += ms; this.swaps.fade(this.now); }

  /** How much of a cell's dots are drawn, by anything. */
  covered(cell) {
    let low = 0, high = 1; // whole up to here, whole from here on
    for (const [t, v] of this.shown) if (cell >= t.from && cell < t.to) { if (v === 1) return 1; if (v < 1) low = Math.max(low, v); else high = Math.min(high, v - 1); }
    return high <= low + 0.001 ? 1 : low + 1 - high;
  }
}

test('a piece of ground changes softly into its four finer ones, and back', () => {
  const w = new World(), { root } = w;
  w.load(root); w.look(() => 0, 0, 256);
  assert.deepEqual([...w.shown], [[root, 1]]);
  w.look(() => 1, 0, 256);
  assert.deepEqual([...w.shown.keys()], [root], 'it stays while the finer ones are not there');
  root.children.slice(0, 3).forEach((t) => w.load(t));
  assert.equal(w.shown.size, 1, 'three of four are not enough');
  w.load(root.children[3]);
  w.pass(LONG / 2);
  assert.equal(w.shown.size, 5);
  assert.ok(Math.abs(w.shown.get(root) - 1.5) < 0.01 && Math.abs(w.shown.get(root.children[0]) - 0.5) < 0.01);
  w.pass(LONG / 2 + 1);
  assert.deepEqual([...w.shown.entries()].map(([t, v]) => [t.depth, v]), [[1, 1], [1, 1], [1, 1], [1, 1]]);
  w.look(() => 0, 0, 256);
  w.pass(LONG / 2);
  assert.equal(w.shown.size, 5);
  w.pass(LONG);
  assert.deepEqual([...w.shown], [[root, 1]]);
});

test('replaced again before it is done with the first time: never a gap', () => {
  const w = new World(), { root } = w;
  const all = (t) => { w.ready.add(t); t.children.forEach(all); };
  all(root);
  w.look(() => 0, 0, 256);
  for (let k = 1; k < 5; k++) { w.look(() => k, 0, 256); for (let i = 0; i < 4; i++) { w.pass(LONG / 12); for (let c = 0; c < 256; c += 5) assert.equal(w.covered(c), 1, `level ${k}, cell ${c}`); } }
  for (let i = 0; i < 90; i++) { w.pass(16); for (let c = 0; c < 256; c += 5) assert.equal(w.covered(c), 1); }
  assert.ok([...w.shown.entries()].every(([t, v]) => t.depth === 4 && v === 1) && w.shown.size === 256);
});

test('the camera is somewhere else all of a sudden: coarse ones stand in, and leave when the fine ones are there', () => {
  const w = new World(), { root } = w, fine = (t) => (t.children.length ? t.children.flatMap(fine) : [t]);
  w.look(() => 4, 0, 256);
  assert.equal(w.shown.size, 0);
  assert.equal(w.swaps.stand(root.children[0]), false, 'what is not on the graphics card cannot stand in');
  for (const t of root.children) { w.ready.add(t); assert.equal(w.swaps.stand(t), true); }
  w.swaps.settle(w.now);
  assert.equal(w.swaps.stand(root.children[0]), false, 'it is there already');
  const all = fine(root), r = chance(7);
  while (all.length) {
    w.load(all.splice(Math.floor(r() * all.length), 1)[0]);
    if (all.length % 4 === 0) w.pass(9);
    for (let c = 0; c < 256; c += 3) assert.equal(w.covered(c), 1, `${all.length} to go, cell ${c}`);
  }
  for (let i = 0; i < 6; i++) { w.pass(LONG / 4); for (let c = 0; c < 256; c += 3) assert.equal(w.covered(c), 1); }
  assert.ok(w.shown.size === 256 && [...w.shown.keys()].every((x) => x.depth === 4), 'only what is wanted is left');
});

test('a thousand wild flights: what was covered stays covered, and in the end everything is as it should be', () => {
  for (let seed = 1; seed <= (Number(process.env.FLIGHTS) || 1000); seed++) {
    const w = new World(), r = chance(seed), queue = [];
    let at = r() * 256, was = new Uint8Array(256), old = [0, 0];
    w.load(w.root); w.look(() => 0, 0, 256);
    for (let step = 0; step < 60; step++) {
      if (r() < 0.5) { // another look around, somewhere else and with other wishes
        at = r() < 0.1 ? r() * 256 : at + (r() - 0.4) * 40;
        const deep = 1 + Math.floor(r() * 4), wide = 20 + 200 * r(), a = Math.max(0, Math.floor(at - 60 * r() - 20)), b = Math.min(256, Math.ceil(at + 150 * r() + 20));
        if (b - a < 4) continue;
        w.look((c) => Math.max(0, Math.round(deep * (1 - Math.abs(c - at) / wide))), a, b);
        for (const t of w.wanted) if (!w.ready.has(t)) queue.push(t);
      }
      for (let n = Math.floor(r() * 6); n > 0 && queue.length; n--) w.load(queue.splice(Math.floor(r() * queue.length), 1)[0]);
      if (r() < 0.3) for (const t of [...w.ready].filter((x) => x.children.length && !w.wanted.has(x) && r() < 0.2)) { // a coarse one stands in, where nothing is in the picture yet
        const inside = (x) => x.from >= t.from && x.to <= t.to, above = (x) => x.from <= t.from && x.to >= t.to;
        if (![...w.swaps.there].some((x) => inside(x) || above(x)) && [...w.wanted].some((x) => inside(x) && x !== t && !w.ready.has(x))) { w.swaps.stand(t); w.swaps.settle(w.now); }
      }
      if (r() < 0.2) for (const t of w.ready) if (!w.wanted.has(t) && !w.swaps.there.has(t) && r() < 0.3) { w.ready.delete(t); w.swaps.drop(t); } // room is needed
      w.pass(r() * 40);
      const now = new Uint8Array(256), [a, b] = w.view;
      for (let c = a; c < b; c++) {
        now[c] = w.covered(c) === 1 ? 1 : 0;
        const own = [...w.wanted].find((t) => c >= t.from && c < t.to);
        assert.ok(now[c] || !(w.ready.has(own) || (was[c] && c >= old[0] && c < old[1])), `flight ${seed}, step ${step}, cell ${c}: a gap`);
      }
      was = now; old = w.view;
    }
    while (queue.length) w.load(queue.pop());
    for (const t of w.wanted) w.load(t);
    for (let i = 0; i < 12; i++) w.pass(LONG / 2);
    assert.deepEqual([...w.shown.entries()].map(([t, v]) => `${t.name} ${v}`).sort(), [...w.wanted].map((t) => `${t.name} 1`).sort(), `flight ${seed}`);
  }
});
