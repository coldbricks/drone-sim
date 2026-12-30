// How high the bare ground is in a forest, where nobody can see it: the USGS has it for all of the United States, and the server hands it over a square at a time (roads.py). It counts from the sea and Google's picture
// from somewhere else, so the two get compared where both see the ground (lift()).
const SIDE = 256, STEP = 50, NORTH = 110950, east = (lat) => 111320 * Math.cos(lat * Math.PI / 180);

export class Under {
  #squares = new Map(); // "row,col" -> what the server said, null as long as it has not answered, or if it knows nothing
  #last = [NaN, NaN, null]; // the one asked for last: the next question is about the same one nearly always

  /** ask(row, col): resolves to SIDE by SIDE heights over the sea, rows from north to south. A square is a fiftieth of a degree wide, so they are some seven meters apart. */
  constructor(ask) { this.ask = ask; }

  /** Has everything fetched within so many meters of a spot. Nobody has to wait for it. */
  near(lat, lon, reach = 300) {
    const dy = reach / NORTH, dx = reach / east(lat);
    for (let r = Math.floor((lat - dy) * STEP); r <= Math.floor((lat + dy) * STEP); r++) for (let c = Math.floor((lon - dx) * STEP); c <= Math.floor((lon + dx) * STEP); c++) {
      const key = `${r},${c}`;
      if (this.#squares.has(key)) continue;
      this.#squares.set(key, null);
      this.ask(r, c).then((h) => { if (h?.length === SIDE * SIDE && h.some((v) => v !== 0)) this.#squares.set(key, h); }, () => { setTimeout(() => this.#squares.delete(key), 60000); }); // it may work later
    }
    if (this.#squares.size > 60) for (const key of [...this.#squares.keys()].slice(0, 20)) this.#squares.delete(key);
  }

  #cell(i, j) { // counted from the north and the west of the whole Earth
    const r = -Math.floor(j / SIDE) - 1, c = Math.floor(i / SIDE);
    if (r !== this.#last[0] || c !== this.#last[1] || !this.#last[2]) this.#last = [r, c, this.#squares.get(`${r},${c}`) ?? null];
    const [, , h] = this.#last;
    return h ? h[(j - (-r - 1) * SIDE) * SIDE + i - c * SIDE] : null;
  }

  /** Is that a lake or a river? The surveyors make those exactly level, and nothing else on Earth is. */
  wet(lat, lon) {
    const u = lon * STEP * SIDE - 0.5, v = -lat * STEP * SIDE - 0.5, i = Math.round(u), j = Math.round(v);
    let low = Infinity, high = -Infinity;
    for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const h = this.#cell(i + a, j + b); if (h === null) return false; low = Math.min(low, h); high = Math.max(high, h); }
    return high - low < 0.006;
  }

  /** How high the ground is at a spot, over the sea, or null. */
  at(lat, lon) {
    const u = lon * STEP * SIDE - 0.5, v = -lat * STEP * SIDE - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = this.#cell(i, j), q = this.#cell(i + 1, j), r = this.#cell(i, j + 1), s = this.#cell(i + 1, j + 1);
    return p === null || q === null || r === null || s === null ? null : (p * (1 - a) + q * a) * (1 - b) + (r * (1 - a) + s * a) * b;
  }
}

/** How much higher something lies than the ground, from many differences: roofs and trees are up there at all kinds of heights, but the ground is always just as far away. Null if there is no such height. */
export function lift(list, step = 0.25) {
  const all = list.filter(Number.isFinite);
  if (all.length < 40) return null;
  const low = Math.min(...all), bins = new Uint32Array(Math.min(4000, Math.ceil((Math.max(...all) - low) / step) + 3));
  for (const v of all) bins[Math.min(bins.length - 1, Math.floor((v - low) / step) + 1)]++;
  let best = 1, most = 0;
  for (let k = 1; k < bins.length - 1; k++) { const n = bins[k - 1] + 2 * bins[k] + bins[k + 1]; if (n > most) { most = n; best = k; } }
  const mid = low + (best - 0.5) * step, close = all.filter((v) => Math.abs(v - mid) < 1.6 * step).sort((a, b) => a - b);
  return close.length < 0.05 * all.length ? null : close[close.length >> 1];
}
