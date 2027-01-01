// Has the laser scan of a square of the map read once, so the houses there get the height, the roof and the color they really have. It takes about ten
// seconds, in the background; the server keeps what comes out of it.
import { lane } from './lane.js';

const tries = new Map(); // squares that did not work out, and when

const get = async (path, as) => { const r = await fetch('api/' + path, { headers: { 'X-Drone-Sim': '1' } }); if (r.ok) return r[as](); throw Object.assign(new Error((await r.json().catch(() => ({}))).error ?? `Error ${r.status}`), { status: r.status }); };

/** Gives true when the server knows more about that square now. */
export async function readScan(row, col) {
  const key = `${row}_${col}`;
  if (performance.now() - (tries.get(key) ?? -Infinity) < 600000) return false; // not again for ten minutes, or for one when one of the two lists of buildings did not answer
  tries.set(key, performance.now());
  const where = `row=${row}&col=${col}`, [{ buildings }, points, photo] = await Promise.all([lane('maps', () => get(`square?${where}`, 'json')).catch((err) => { if (err.status === 404) tries.set(key, performance.now() - 540000); throw err; }), lane('points', () => get(`scan?${where}`, 'arrayBuffer')).catch((err) => { if (err.status === 404) return null; throw err; }), lane('photos', () => get(`aerial?${where}`, 'blob'), key).catch((err) => (err.status === 404 ? null : lane('photos', () => get(`aerial?${where}`, 'blob'), key))).catch(() => null)]); // without a photo the roofs get a usual color
  let homes = {}, trees = null, rings = {}; // no scan there: the server should know that, too
  if (points || (photo && buildings.length)) { // also where no house stands: there are trees
    const w = new Worker('scan-worker.js', { type: 'module' });
    try {
      ({ homes, trees, rings } = await new Promise((ok, no) => { w.onmessage = ({ data }) => (data.error ? no(new Error(data.error)) : ok(data)); w.onerror = (e) => no(new Error(e.message || 'it did not load')); w.postMessage({ row, col, homes: buildings.map(({ id, ring }) => ({ id, ring })), points, photo }, points ? [points] : []); }));
    } finally { w.terminate(); }
  }
  const r = await fetch('api/scan', { method: 'POST', headers: { 'X-Drone-Sim': '1' }, body: JSON.stringify({ row, col, homes, trees, rings }) });
  if (!r.ok) throw new Error(`Error ${r.status}`);
  tries.delete(key);
  return Object.keys(homes).length + Object.keys(rings ?? {}).length > 0 || Boolean(trees);
}
