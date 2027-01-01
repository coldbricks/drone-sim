// The map without Google: tells the library which pieces there are, and has them made (open-worker.js). To everything else in the program they look the same as Google's tiles.
import { LEAD } from './card.js';
import { Fetcher } from './fetcher.js';
import { LAST, ROUGH, SHARP, latOf, lonOf, tileOf } from './plot.js';

const RAD = Math.PI / 180, FIRST = 10, WORKERS = 4; // FIRST: the coarsest ones are some 28 km wide
const OURS = /\/open\/(\d+)\/(\d+)\/(\d+)\.glb$/;

export class OpenMap extends Fetcher {
  name = 'OPEN_MAP';
  priority = -3;
  #root = null;
  #there = new Set(); // which of the coarsest ones the library knows
  #pieces = new Map(); // address -> tile
  #workers; #jobs = new Map(); #job = 0;
  #here = [NaN, NaN]; // where the workers think the drone is
  #trip = [NaN, NaN]; // for which spot everything was fetched ahead
  #soft = new Map(); // pieces that went out with a coarse photo: their sharp ones come later
  #fine = new Map(); // the fine pieces that are there now, and as which job they were made last
  #again = new Set(); // those that have to be made once more
  #redoing = null;
  free = () => true; // (lat, lon, meters): may the map change there?
  take = null; // (tile, meshes): these belong there from now on

  /** other: the usual loader, never needed here. */
  constructor(other) {
    super(null, null, other);
    this.#workers = Array.from({ length: WORKERS }, () => {
      const w = new Worker('open-worker.js', { type: 'module' });
      if (LEAD) w.postMessage({ first: true });
      w.onmessage = ({ data }) => { if (data.better) { this.#sharpen(data); return; } if (data.again) { this.anew(...data.again); return; } const f = this.#jobs.get(data.id); this.#jobs.delete(data.id); data.error ? f?.no(new Error(data.error)) : f?.ok(data); };
      return w;
    });
  }

  /** Where the drone is now: what is close to it is asked for first. */
  at(lat, lon) { if (Math.hypot(lat - this.#here[0], 0.75 * (lon - this.#here[1])) < 0.002) return; this.#here = [lat, lon]; for (const w of this.#workers) w.postMessage({ here: [lat, lon] }); }

  /** Somebody is there, or is going there: the map has to reach at least as far as one sees. */
  look(lat, lon) {
    this.at(lat, lon);
    if (!(Math.hypot(lat - this.#trip[0], 0.7 * (lon - this.#trip[1])) < 0.012)) { this.#trip = [lat, lon]; fetch(`api/open/ahead?lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}`, { headers: { 'X-Drone-Sim': '1' } }).catch(() => {}); } // our server runs ahead, see openmap.py
    const n = 2 ** FIRST, [x, y] = tileOf(lat, lon, FIRST);
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const a = (x + i + n) % n, b = y + j, id = `${a}_${b}`;
      if (b < 0 || b >= n || this.#there.has(id)) continue;
      this.#there.add(id);
      this.#root?.children.push(this.#node(FIRST, a, b, -100, 2500));
    }
  }

  #node(z, x, y, low, top) {
    return { refine: 'REPLACE', geometricError: ROUGH(z), boundingVolume: { region: [lonOf(x, z) * RAD, latOf(y + 1, z) * RAD, lonOf(x + 1, z) * RAD, latOf(y, z) * RAD, low, top] }, content: { uri: `${z}/${x}/${y}.glb` }, children: [], piece: [z, x, y] };
  }

  async loadRootTileset() {
    const url = new URL('open/root.json', location.href).href, was = this.#there;
    this.#root = { refine: 'REPLACE', geometricError: 1e7, boundingVolume: { region: [-Math.PI, -Math.PI / 2, Math.PI, Math.PI / 2, -500, 9000] }, children: [] };
    this.#there = new Set();
    for (const id of was) { const [x, y] = id.split('_').map(Number); this.#there.add(id); this.#root.children.push(this.#node(FIRST, x, y, -100, 2500)); }
    const json = { asset: { version: '1.1' }, geometricError: 1e7, root: this.#root };
    await this.tiles.preprocessTileset(json, url);
    return json;
  }

  init(tiles) {
    super.init(tiles);
    tiles.addEventListener('dispose-model', ({ tile }) => { this.#fine.delete(tile); this.#again.delete(tile); });
  }

  preprocessURL(url, tile) { if (tile?.piece) this.#pieces.set(url, tile); return url; }

  fetchData(url, { signal }) {
    const tile = OURS.test(url) && this.#pieces.get(url);
    if (!tile) return null;
    this.#pieces.delete(url);
    return this.#make(tile, signal);
  }

  async #make(tile, signal) {
    const { got, id } = await this.#ask(tile, signal), { piece: [z, x, y] } = tile;
    if (got.waits) this.#soft.set(id, { tile, got });
    if (z >= SHARP) this.#fine.set(tile, id);
    if (z < LAST && !tile.children.length) for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) tile.children.push(this.#node(z + 1, 2 * x + i, 2 * y + j, got.low - 12, got.top + (z < 14 ? 60 : 25))); // only now it is known how high up they reach
    return this.token(got);
  }

  /** Has a piece made by one of the workers. */
  async #ask(tile, signal) {
    const [z, x, y] = tile.piece, k = Math.max(0, z - 16), w = this.#workers[((x >> k) + 2 * (y >> k)) % WORKERS], id = ++this.#job; // what lies close together is made by the same one: it has the photo already
    const got = await new Promise((ok, no) => {
      this.#jobs.set(id, { ok, no });
      signal?.addEventListener('abort', () => { if (this.#jobs.delete(id)) no(new DOMException('not needed anymore', 'AbortError')); }, { once: true });
      w.postMessage({ id, z, x, y, turn: this.tiles._upRotationMatrix.elements, deep: 0.5 * tile.geometricError });
    });
    return { got, id };
  }

  /** What stands in a square of the map is known better now, because its laser scan was read: roofs, and every tree. The pieces that show it are made once more, and each one takes the place of the old one between two pictures. */
  anew(row, col) {
    for (const w of this.#workers) w.postMessage({ forget: `${row},${col}` });
    for (const t of this.#fine.keys()) { const [z, x, y] = t.piece; if (lonOf(x, z) < (col + 1) / 100 && lonOf(x + 1, z) > col / 100 && latOf(y + 1, z) < (row + 1) / 100 && latOf(y, z) > row / 100) this.#again.add(t); }
    this.#redoing ??= Promise.all([this.#redo(), this.#redo(), this.#redo()]).finally(() => { this.#redoing = null; if (this.#again.size) this.#redoing = this.#redo().finally(() => { this.#redoing = null; }); });
  }

  async #redo() {
    for (;;) {
      let tile = null;
      for (const t of this.#again) if (!tile || t.piece[0] > tile.piece[0] || (t.piece[0] === tile.piece[0] && t.traversal?.inFrustum && !tile.traversal?.inFrustum)) tile = t; // the finest first, and of those what one sees
      if (!tile) return;
      this.#again.delete(tile);
      const [z, x, y] = tile.piece, lat = latOf(y + 0.5, z), lon = lonOf(x + 0.5, z), may = () => this.#fine.has(tile) && this.free(lat, lon, 28e6 * Math.cos(lat * RAD) / 2 ** z);
      if (!may()) continue;
      const { got, id } = await this.#ask(tile).catch(() => ({})), all = got && (await this.parseAsync(this.token(got))).scene.children.slice();
      if (!all) continue;
      if (!may() || this.#again.has(tile)) { for (const p of got.parts) p.photo.close?.(); continue; }
      this.#fine.set(tile, id);
      if (got.waits) this.#soft.set(id, { tile, got });
      for (const p of all) p.traverse((m) => { m.userData.tile = tile; }); // the library does it for the first ones. What has no tile counts as something of our own: always there to be hit, and it does not move along when the middle of the world does
      this.take?.(tile, all);
    }
  }

  /** The sharp photos of a piece are there. It may not be put together yet, or be gone already. */
  #sharpen({ better, photos, more }) {
    const had = this.#soft.get(better), meshes = [];
    if (!more) this.#soft.delete(better); // otherwise there may be something even better later
    if (!had || photos.length !== had.got.parts.length || (this.#fine.has(had.tile) && this.#fine.get(had.tile) !== better)) { for (const p of photos) p.close(); return; } // or it was made once more since then
    had.got.parts.forEach((p, i) => { p.photo = photos[i]; });
    had.tile.engineData?.scene?.traverse((m) => { if (m.isMesh) meshes.push(m); });
    if (meshes.length !== photos.length) return;
    meshes.forEach((m, i) => { const { map } = m.userData.google ?? m.material; map.image.close?.(); map.image = photos[i]; map.needsUpdate = true; });
    this.tiles.getPluginByName('ONE_DRAW')?.renew(had.tile);
  }

  getAttributions(target) { target.push({ type: 'string', value: 'Aerial photos: NYS ITS GIS, USDA NAIP, USGS; Terrain: USGS 3DEP, Terrain Tiles on AWS; Buildings: © OpenStreetMap contributors, FEMA' }); }
}
