// The look around in slices has to come to the same result as the library's own, for any tree of tiles, any view, and whatever has loaded by then.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TilesRendererBase } from '3d-tiles-renderer/core';
import { FAILED, LOADED, QUEUED, UNLOADED } from '../node_modules/3d-tiles-renderer/src/core/renderer/constants.js';
import { Around } from '../src/around.js';

const chance = (seed) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/** Tiles along a line: every one covers a stretch of it, its children parts of that. */
function tree(r, a = 0, b = 100, depth = 0, parent = null, all = []) {
  const inner = depth > 0 && r() < 0.12, t = { id: all.length, a, b, parent, refine: r() < 0.06 ? 'ADD' : 'REPLACE', geometricError: inner ? parent.geometricError : 200 / 2 ** depth * (0.8 + 0.4 * r()), children: [], traversal: { lastFrameVisited: -1, used: false, inFrustum: false, active: false, visible: false, usedLastFrame: false, unconditionallyRefine: false },
    internal: { hasContent: true, hasRenderableContent: !inner, hasUnrenderableContent: inner, loadingState: UNLOADED, virtualChildCount: 0, depth }, engineData: { boundingVolume: null } };
  t.engineData.boundingVolume = { a, b, intersectsSphere: (s) => s.a < b && s.b > a };
  all.push(t);
  if (depth < 6) { const n = depth < 2 ? 4 : Math.floor(r() * 5); for (let i = 0; i < n; i++) t.children.push(tree(r, a + (b - a) * i / n, a + (b - a) * (i + 1) / n, depth + 1, t, all).root); }
  return { root: t, all };
}

class Tiles extends TilesRendererBase {
  told = [];
  constructor(made) {
    super();
    this.made = made;
    this.errorTarget = 6;
    this.errorFalloff = 2;
    this.errorFalloffDensity = 0.02;
    this.eye = { at: 0, wide: 10 };
    Object.assign(this.lruCache, { isFull: () => false, scheduleUnload() {}, markUsed() {}, markUnused() {} });
    this.region = { regions: [{ sphere: { a: 20, b: 23 }, errorTarget: 1.5, intersectsTile(v) { return v.intersectsSphere(this.sphere); }, calculateError(t, all) { return t.geometricError - this.errorTarget + all.errorTarget; }, calculateDistance: () => Infinity }] };
    this.plugins.push({ calculateTileViewError: (t, out) => { const r = this.region.regions[0], yes = r.intersectsTile(t.engineData.boundingVolume); out.inView = yes; out.error = yes ? r.calculateError(t, this) : 0; out.distance = Infinity; return yes; }, setTileVisible: (t, on) => { this.told.push(`${t.id} ${on ? 'shown' : 'hidden'}`); }, setTileActive: (t, on) => { this.told.push(`${t.id} ${on ? 'on' : 'off'}`); } });
  }
  get root() { return this.made?.root ?? null; }
  ensureChildrenArePreprocessed() {}
  prepareForTraversal() {}
  removeUnusedPendingTiles() {}
  requestTileContents(t) { t.internal.loadingState = QUEUED; this.told.push(`${t.id} asked`); }
  calculateTileViewError(t, out) { const { at, wide } = this.eye, far = Math.max(0, t.a - at, at - t.b); out.inView = t.b > at - wide && t.a < at + wide; out.distanceFromCamera = far + 1; out.error = t.geometricError * 2 / (far + 1); }
}

const flags = (made) => made.all.map((t) => [t.id, t.traversal.used, t.traversal.active, t.traversal.visible, t.traversal.used && t.traversal.inFrustum, t.internal.loadingState].join()); // what is said of a tile that is not in use does not matter

for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) test(`the same tiles as the library, tree ${seed}`, () => {
  const a = new Tiles(tree(chance(seed))), b = new Tiles(tree(chance(seed))), around = new Around(b, b.region), r = chance(seed * 77);
  a.rootLoadingState = b.rootLoadingState = LOADED;
  let seen = 0;
  for (let round = 0; round < 60; round++) {
    const at = 50 + 45 * Math.sin(round * 0.13 * (1 + seed / 9)), wide = 4 + 8 * r(), done = r();
    for (const t of [a, b]) { t.eye = { at, wide }; t.region.regions[0].sphere = { a: at + 3, b: at + 5 }; }
    a.update();
    if (round % 2) { let n = 0; while (!around.go(1e-9)) assert.ok(++n < 5000, 'it gets one step further every time'); } else assert.equal(around.go(), true);
    assert.deepEqual(b.told.sort(), a.told.sort(), `round ${round}`);
    assert.deepEqual(flags(b.made), flags(a.made), `round ${round}`);
    assert.deepEqual([...b.usedSet].map((t) => t.id).sort(), [...a.usedSet].map((t) => t.id).sort());
    seen += a.stats.visible;
    a.told = [];
    b.told = [];
    a.made.all.forEach((t, i) => { if (t.internal.loadingState !== QUEUED) return; const got = r(); const to = got < 0.4 + 0.4 * done ? LOADED : got > 0.98 ? FAILED : QUEUED; t.internal.loadingState = b.made.all[i].internal.loadingState = to; });
  }
  assert.ok(seen > 40, 'and there was something to see');
});
