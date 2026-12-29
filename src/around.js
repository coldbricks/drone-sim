// The look around for the tiles that are needed, in slices. The library (3d-tiles-renderer by NASA-AMMOS, Apache 2.0) does it in one go: 7 milliseconds, twenty times a second,
// and every time that is a picture that comes late. Here it stops when its time is up and goes on after the next picture. The rules are the library's own (traverseFunctions.js).
const LOADED = 4, FAILED = -1; // checked in test/around.test.js
const done = (state) => state === LOADED || state === FAILED;
const childrenThere = (t) => { const c = t.children; return (c.length === 0 || Boolean(c[c.length - 1].traversal)) && (!t.internal.hasUnrenderableContent || done(t.internal.loadingState)); };

export class Around {
  busy = false; // in the middle of a round
  phase = 0; // which of the last three steps comes next
  #stack = [];
  #marks = [];
  #target = { inView: false, error: Infinity, distanceFromCamera: Infinity };
  #far = { inView: false, error: 0, distance: Infinity };

  /** tiles: the TilesRenderer, regions: its LoadRegionPlugin. */
  constructor(tiles, regions) { Object.assign(this, { tiles, regions }); }

  /** Begins a round, or goes on with it. ms: how long it may take. True when the round is done. */
  go(ms = Infinity) {
    const { tiles } = this, end = performance.now() + ms, stack = this.#stack;
    if (!this.busy) {
      if (!tiles.root) { tiles.update(); return Boolean(tiles.root); } // that one loads the root
      const { stats } = tiles;
      tiles.dispatchEvent({ type: 'update-before' });
      stats.inFrustum = stats.used = stats.active = stats.visible = stats.refused = stats.tilesProcessed = 0;
      tiles.frameCount++;
      tiles.prepareForTraversal();
      this.#marks.length = 0;
      this.busy = true;
      this.#enter(tiles.root);
    }
    let first = !stack.length; // however little time there is, every call gets one step further
    for (let n = 0; stack.length;) {
      if ((++n & 31) === 0 && performance.now() > end) return false;
      const f = stack[stack.length - 1], { tile } = f, c = tile.children;
      if (f.i < c.length) { const child = c[f.i++]; if (!this.#enter(child)) this.#told(f, child); continue; }
      stack.pop();
      this.#leave(tile, f);
      if (stack.length) this.#told(stack[stack.length - 1], tile);
    }
    for (; this.phase < 3; this.phase++) { // every one of these goes over all tiles once, and gets a slice of its own when time runs short
      if (!first && ms < Infinity && performance.now() > end - 0.6 * ms) return false;
      first = false;
      if (this.phase === 0) this.#leaves(tiles.root); else if (this.phase === 1) this.#show(tiles.root); else this.#last();
    }
    this.phase = 0;
    this.busy = false;
    return true;
  }

  #used(t) { return Boolean(t.traversal) && t.traversal.lastFrameVisited === this.tiles.frameCount && t.traversal.used; }

  #told(f, child) { if (!f.used && this.#used(child)) f.used = true; if (!f.seen && child.traversal?.inFrustum) f.seen = true; }

  /** How large the error of a tile looks from here, and whether it is in the picture or in one of the regions. */
  #weigh(t) {
    const { tiles, regions: { regions } } = this, out = this.#target, volume = t.engineData.boundingVolume, far = this.#far;
    tiles.calculateTileViewError(t, out);
    if (tiles.errorFalloff > 0 && Number.isFinite(out.distanceFromCamera)) { const k = out.distanceFromCamera * tiles.errorFalloffDensity; out.error -= tiles.errorFalloff * (1 - Math.exp(-k * k)); }
    far.inView = false;
    far.error = 0;
    for (const r of regions) if (r.intersectsTile(volume, t, tiles)) { far.inView = true; const e = r.calculateError(t, tiles); if (e > far.error) far.error = e; }
    if (far.inView) { out.error = out.inView && out.error > far.error ? out.error : far.error; out.inView = true; }
    return out;
  }

  #reset(t, weigh = true) {
    const { tiles } = this;
    const x = t.traversal;
    if (!x) return;
    if (x.kids !== t.children.length) { tiles.ensureChildrenArePreprocessed(t); if (childrenThere(t)) x.kids = t.children.length; } // asked only until they are there: thousands of times a second it adds up
    if (x.lastFrameVisited === tiles.frameCount) return;
    x.wasInFrustum = x.inFrustum;
    x.wasSetActive = x.active;
    x.wasSetVisible = x.visible;
    x.usedLastFrame = x.used;
    x.lastFrameVisited = tiles.frameCount;
    x.used = x.inFrustum = x.isLeaf = x.visible = x.active = x.allChildrenReady = x.allChildrenLoaded = x.kicked = x.allUsedChildrenProcessed = false;
    x.error = x.distanceFromCamera = Infinity;
    if (weigh) { const w = this.#weigh(t); x.inFrustum = w.inView; x.error = w.error; x.distanceFromCamera = w.distanceFromCamera; }
    x.unconditionallyRefine = t.internal.hasUnrenderableContent;
    if (!x.unconditionallyRefine) {
      let p = t.parent;
      while (p && p.traversal.unconditionallyRefine) p = p.parent;
      if (p && p.geometricError <= t.geometricError) x.unconditionallyRefine = true;
    }
  }

  #markUsed(t, only = false) {
    this.#reset(t);
    if (!t.traversal) return;
    if (only) this.#marks.push(t); else t.traversal.used = true;
    if (t.traversal.unconditionallyRefine && childrenThere(t)) for (const c of t.children) this.#markUsed(c, only);
  }

  /** First half, on the way down. True when its children have to be looked at, too. */
  #enter(t) {
    this.#reset(t);
    const x = t.traversal, { tiles } = this, p = t.parent;
    if (!x || !x.inFrustum) return false;
    if (p && p.refine === 'ADD' && !p.internal.hasUnrenderableContent && t.geometricError > 0 && x.error * (p.geometricError / t.geometricError) <= tiles.errorTarget) return false;
    if ((x.error <= tiles.errorTarget && !x.unconditionallyRefine) || !childrenThere(t)) { x.used = true; return false; }
    this.#stack.push({ tile: t, i: 0, used: false, seen: false });
    return true;
  }

  /** And on the way back up. */
  #leave(t, { used, seen }) {
    const c = t.children, x = t.traversal;
    if (t.refine === 'REPLACE' && !seen && c.length) { // nothing of it is in the picture: it only stays in memory
      x.inFrustum = false;
      this.#marks.push(t);
      for (const k of c) this.#markUsed(k, true);
      return;
    }
    x.used = true;
    if (t.refine === 'REPLACE' && used && (this.tiles.loadSiblings || this.tiles.loadAncestors)) for (const k of c) this.#markUsed(k);
  }

  /** What is not needed anymore is let go of only here, and what is needed is marked again right after: nothing may clean up in between. */
  #last() {
    const { tiles } = this, { lruCache, usedSet, stats, root, downloadQueue, parseQueue, processNodeQueue, queuedTiles, queuedTileSet } = tiles;
    usedSet.forEach((t) => lruCache.markUnused(t));
    usedSet.clear();
    for (const t of this.#marks) tiles.markTileUsed(t);
    this.#toggle(root);
    tiles.removeUnusedPendingTiles();
    queuedTiles.sort(lruCache.unloadPriorityCallback);
    let asked = 0;
    for (; asked < queuedTiles.length && !lruCache.isFull(); asked++) tiles.requestTileContents(queuedTiles[asked]);
    stats.refused += queuedTiles.length - asked;
    queuedTiles.length = 0;
    queuedTileSet.clear();
    lruCache.scheduleUnload();
    if (!(downloadQueue.running || parseQueue.running || processNodeQueue.running) && tiles.isLoading === true) {
      tiles.cachedSinceLoadComplete.clear();
      stats.inCacheSinceLoad = 0;
      tiles.dispatchEvent({ type: 'tiles-load-end' });
      tiles.isLoading = false;
    }
    tiles.dispatchEvent({ type: 'update-after' });
  }

  #leaves(t) {
    if (!this.#used(t)) return;
    const c = t.children, x = t.traversal;
    let any = false, all = true;
    for (let i = 0; i < c.length && !any; i++) any = this.#used(c[i]);
    if (!any) x.isLeaf = true;
    else {
      let ready = true;
      for (const k of c) this.#leaves(k);
      for (const k of c) if (this.#used(k) && !((!k.traversal.unconditionallyRefine && (!k.internal.hasContent || done(k.internal.loadingState))) || k.traversal.allChildrenLoaded)) ready = false;
      x.allChildrenLoaded = ready;
    }
    for (const k of c) if (this.#used(k) && !k.traversal.allUsedChildrenProcessed) all = false;
    x.allUsedChildrenProcessed = all && childrenThere(t);
  }

  /** What was in the picture before stays there until what takes its place has loaded. */
  #again(t) {
    this.#reset(t);
    const x = t.traversal;
    if (!x?.usedLastFrame) return;
    x.used = true;
    if (x.wasSetActive) x.active = true;
    if ((!x.active || x.unconditionallyRefine) && childrenThere(t)) for (const c of t.children) this.#again(c);
  }

  #kick(t) { for (const c of t.children) if (this.#used(c)) { if (c.traversal.active) { c.traversal.kicked = true; c.traversal.active = false; } this.#kick(c); } }

  #show(t) {
    if (!this.#used(t)) return;
    const c = t.children, x = t.traversal, ready = (k) => !k.traversal.unconditionallyRefine && (!k.internal.hasContent || done(k.internal.loadingState));
    if (t.refine === 'REPLACE' && this.tiles.loadAncestors && !x.allChildrenLoaded && !x.unconditionallyRefine) x.isLeaf = true;
    if (x.isLeaf) {
      if (!x.unconditionallyRefine) { x.active = true; if (childrenThere(t) && t.internal.hasContent && !done(t.internal.loadingState)) for (const k of c) this.#again(k); }
      return;
    }
    let all = c.length > 0;
    for (const k of c) { this.#show(k); if (this.#used(k) && !(k.traversal.active && ready(k)) && !k.traversal.allChildrenReady) all = false; }
    x.allChildrenReady = all;
    if (t.refine === 'REPLACE' && !all && x.wasSetActive && ready(t)) { x.active = true; this.#kick(t); }
  }

  #toggle(t) {
    const { tiles } = this, x = t.traversal;
    if (!x || (x.lastFrameVisited !== tiles.frameCount && !x.used)) return; // neither needed now nor the last time: nothing about it changes
    this.#reset(t, false);
    const used = this.#used(t), n = t.internal;
    if (used) {
      if (n.hasUnrenderableContent) { tiles.markTileUsed(t); tiles.queueTileForDownload(t); }
      if (t.refine === 'ADD') x.active = true;
      if ((x.active || x.kicked) && n.hasContent) { tiles.markTileUsed(t); if (x.allUsedChildrenProcessed) tiles.queueTileForDownload(t); if (n.loadingState !== LOADED) x.active = false; }
      if (tiles.loadAncestors && n.hasContent) { tiles.markTileUsed(t); tiles.queueTileForDownload(t); }
      if (n.virtualChildCount > 0 && n.hasContent) tiles.markTileUsed(t);
      x.visible = n.hasRenderableContent && x.active && x.inFrustum && n.loadingState === LOADED;
      tiles.stats.used++;
      if (x.inFrustum) tiles.stats.inFrustum++;
    }
    if (!used && !x.usedLastFrame) return;
    let active = false, visible = false;
    if (used) { active = x.active; visible = tiles.displayActiveTiles ? x.active || x.visible : x.visible; }
    if (n.hasRenderableContent && n.loadingState === LOADED) {
      if (active) tiles.stats.active++;
      if (visible) tiles.stats.visible++;
      if (x.wasSetActive !== active) tiles.invokeOnePlugin((p) => p.setTileActive && p.setTileActive(t, active));
      if (x.wasSetVisible !== visible) tiles.invokeOnePlugin((p) => p.setTileVisible && p.setTileVisible(t, visible));
    } else if (!n.hasRenderableContent) {
      visible = x.active && x.inFrustum;
      if (x.wasSetVisible !== visible) tiles.invokeOnePlugin((p) => p.setEmptyTileVisible && p.setEmptyTileVisible(t, visible));
    }
    x.visible = visible;
    x.active = active;
    for (const c of t.children) this.#toggle(c);
  }
}
