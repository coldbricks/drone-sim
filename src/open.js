// The map without Google: tells the library which pieces there are, and has them made (open-worker.js). To everything else in the program they look the same as Google's tiles.
import { Fetcher } from './fetcher.js';
import { LAST, ROUGH, latOf, lonOf, tileOf } from './plot.js';

const RAD = Math.PI / 180, FIRST = 10, WORKERS = 4; // FIRST: the coarsest ones are some 28 km wide
const OURS = /\/open\/(\d+)\/(\d+)\/(\d+)\.glb$/;

export class OpenMap extends Fetcher {
  name = 'OPEN_MAP';
  priority = -3;
  #root = null;
  #there = new Set(); // which of the coarsest ones the library knows
  #pieces = new Map(); // address -> tile
  #workers; #jobs = new Map(); #job = 0;
  #trip = [NaN, NaN]; // for which spot everything was fetched ahead
  #soft = new Map(); // pieces that went out with a coarse photo: their sharp ones come later

  /** other: the usual loader, never needed here. */
  constructor(other) {
    super(null, null, other);
    this.#workers = Array.from({ length: WORKERS }, () => {
      const w = new Worker('open-worker.js', { type: 'module' });
      w.onmessage = ({ data }) => { if (data.better) { this.#sharpen(data); return; } const f = this.#jobs.get(data.id); this.#jobs.delete(data.id); data.error ? f?.no(new Error(data.error)) : f?.ok(data); };
      return w;
    });
  }

  /** Somebody is there, or is going there: the map has to reach at least as far as one sees. */
  look(lat, lon) {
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

  preprocessURL(url, tile) { if (tile?.piece) this.#pieces.set(url, tile); return url; }

  fetchData(url, { signal }) {
    const tile = OURS.test(url) && this.#pieces.get(url);
    if (!tile) return null;
    this.#pieces.delete(url);
    return this.#make(tile, signal);
  }

  async #make(tile, signal) {
    const [z, x, y] = tile.piece, k = Math.max(0, z - 16), w = this.#workers[((x >> k) + 2 * (y >> k)) % WORKERS], id = ++this.#job; // what lies close together is made by the same one: it has the photo already
    const got = await new Promise((ok, no) => {
      this.#jobs.set(id, { ok, no });
      signal?.addEventListener('abort', () => { if (this.#jobs.delete(id)) no(new DOMException('not needed anymore', 'AbortError')); }, { once: true });
      w.postMessage({ id, z, x, y, turn: this.tiles._upRotationMatrix.elements, deep: 0.5 * tile.geometricError });
    });
    if (got.waits) this.#soft.set(id, { tile, got });
    if (z < LAST && !tile.children.length) for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) tile.children.push(this.#node(z + 1, 2 * x + i, 2 * y + j, got.low - 12, got.top + (z < 14 ? 60 : 25))); // only now it is known how high up they reach
    return this.token(got);
  }

  /** The sharp photos of a piece are there. It may not be put together yet, or be gone already. */
  #sharpen({ better, photos }) {
    const had = this.#soft.get(better), meshes = [];
    this.#soft.delete(better);
    if (!had || photos.length !== had.got.parts.length) { for (const p of photos) p.close(); return; }
    had.got.parts.forEach((p, i) => { p.photo = photos[i]; });
    had.tile.engineData?.scene?.traverse((m) => { if (m.isMesh) meshes.push(m); });
    if (meshes.length !== photos.length) return;
    meshes.forEach((m, i) => { const { map } = m.userData.google ?? m.material; map.image.close?.(); map.image = photos[i]; map.needsUpdate = true; });
    this.tiles.getPluginByName('ONE_DRAW')?.renew(had.tile);
  }

  getAttributions(target) { target.push({ type: 'string', value: 'Aerial photos: NYS ITS GIS, USDA NAIP, USGS; Terrain: USGS 3DEP, Terrain Tiles on AWS; Buildings: © OpenStreetMap contributors, FEMA' }); }
}
