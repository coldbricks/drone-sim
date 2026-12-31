// Rain, snow and storms as NOAA's radars see them right now, in the six levels a controller knows. storms.py gets the pictures, a dot is half a mile.
// NOAA only hands out finished colors. They follow one long line through the colors, half a dBZ a step: read off by laying the picture beside one whose numbers are known (12/31/2026, 12:20 UTC).
const LINE = [[-30, 127, 99, 154], [-20, 150, 145, 83], [-10, 210, 212, 180], [0, 148, 155, 181], [5, 99, 118, 168], [10, 67, 94, 159], [15, 94, 173, 207], [20, 82, 214, 162], [25, 14, 214, 20], [30, 11, 136, 15], [35, 9, 94, 9], [40, 255, 226, 0], [45, 255, 128, 0], [50, 255, 0, 0], [55, 113, 0, 0], [60, 255, 255, 255], [65, 255, 146, 255], [70, 255, 117, 255], [75, 178, 0, 255], [80, 99, 0, 214]];
const STEPS = LINE.slice(1).flatMap(([to, ...q], i) => { const [from, ...p] = LINE[i], n = 2 * (to - from); return Array.from({ length: n }, (_, k) => [from + k / 2, ...p.map((v, j) => v + (q[j] - v) * k / n)]); });
const known = new Map();
/** How strong the echo is that has this color, in dBZ: 20 is light rain, 50 a thunderstorm. */
export function strength(r, g, b) {
  const key = r << 16 | g << 8 | b;
  let is = known.get(key);
  if (is === undefined) { let near = 1e9; for (const [z, R, G, B] of STEPS) { const d = (r - R) ** 2 + (g - G) ** 2 + (b - B) ** 2; if (d < near) { near = d; is = z; } } known.set(key, is); }
  return is;
}

/** From how many dBZ on each of the six levels begins: 1 light, 2 moderate, 3 and 4 heavy, 5 and 6 extreme. */
export const LEVELS = [18, 30, 41, 46, 50, 57];
export const level = (dbz) => { let n = 0; while (n < 6 && dbz >= LEVELS[n]) n++; return n; };
/** How much falls where the echo is that strong, 0 to 1. Snow shows up much weaker than rain does. */
export const falls = (dbz, snow = false) => (dbz < (snow ? 4 : 12) ? 0 : Math.max(0.1, Math.min(1, snow ? (dbz + 2) / 32 : (dbz - 8) / 36)));

export const SIZE = 2, DOTS = 240; // degrees and dots along a side, as in storms.py
export const NOTHING = -99;
const COLORS = [null, '#264d4d', '#264d4d', '#264d4d', '#646433', '#646433', '#646433'], SPECKS = [0, 0, 1, 2, 0, 1, 2], FINE = 4; // as on a STARS scope: blue-green, then mustard, and more specks the stronger it is

/** One picture, dot by dot: { dbz, most }, from north to south. data: r g b a of all dots. */
export function read(data) {
  const n = data.length / 4, dbz = new Float32Array(n).fill(NOTHING);
  let most = NOTHING;
  for (let i = 0; i < n; i++) if (data[4 * i + 3] > 40) { const z = strength(data[4 * i], data[4 * i + 1], data[4 * i + 2]); dbz[i] = z; if (z > most) most = z; }
  return { dbz, most };
}

export class Storms {
  version = 0; // goes up whenever a new picture is there
  trouble = null;
  #squares = new Map(); // key -> { row, col, at, dbz, most, pic }

  /** ask(row, col): one of the pictures as { data }: r g b a of DOTS times DOTS dots. */
  constructor({ ask, now = () => performance.now() }) { Object.assign(this, { ask, now }); }

  /** Whoever wants to know what falls within so many miles says so now and then: the pictures are asked for again every three minutes. */
  near(lat, lon, miles = 40) {
    const north = miles / 60, east = north / Math.cos(lat * Math.PI / 180), now = this.now(), want = new Set();
    for (let r = Math.floor((lat - north) / SIZE); r <= Math.floor((lat + north) / SIZE); r++) for (let c = Math.floor((lon - east) / SIZE); c <= Math.floor((lon + east) / SIZE); c++) want.add(`${r},${c}`);
    for (const key of want) {
      const had = this.#squares.get(key);
      if (had && (had.busy || now < had.next)) continue;
      const [row, col] = key.split(',').map(Number), s = had ?? { row, col, dbz: null, most: NOTHING, pic: null };
      s.busy = true;
      this.#squares.set(key, s);
      this.ask(row, col).then(({ data }) => { Object.assign(s, read(data), { pic: null, at: this.now() }); this.trouble = null; this.version++; s.next = this.now() + 175_000; }, (e) => { this.trouble = String(e?.message ?? e); s.next = this.now() + 60_000; if (s.dbz && this.now() - s.at > 900_000) { s.dbz = null; s.most = NOTHING; this.version++; } }).finally(() => { s.busy = false; });
    }
    if (this.#squares.size > 24) for (const [key, s] of this.#squares) if (!want.has(key) && !s.busy) this.#squares.delete(key);
  }

  #at(lat, lon) { return this.#squares.get(`${Math.floor(lat / SIZE)},${Math.floor(lon / SIZE)}`); }
  /** How strong the echo is over a spot, in dBZ, NOTHING if there is none, or null if nobody knows. */
  at(lat, lon) {
    const s = this.#at(lat, lon);
    if (!s?.dbz) return null;
    const x = Math.min(DOTS - 1, Math.floor((lon / SIZE - s.col) * DOTS)), y = Math.min(DOTS - 1, Math.floor((s.row + 1 - lat / SIZE) * DOTS));
    return s.dbz[y * DOTS + x];
  }
  /** Is anything known about the sky there? */
  knows(lat, lon) { return Boolean(this.#at(lat, lon)?.dbz); }

  /** The strongest level within so many miles, 0 to 6. */
  most(lat, lon, miles) {
    const east = Math.cos(lat * Math.PI / 180) * 60;
    let z = NOTHING;
    for (const s of this.#squares.values()) if (s.dbz && s.most > z && s.most >= LEVELS[0]) for (let i = 0; i < s.dbz.length; i++) {
      if (s.dbz[i] <= z) continue;
      const la = (s.row + 1 - (Math.floor(i / DOTS) + 0.5) / DOTS) * SIZE, lo = (s.col + (i % DOTS + 0.5) / DOTS) * SIZE;
      if (Math.hypot((la - lat) * 60, (lo - lon) * east) < miles) z = s.dbz[i];
    }
    return level(z);
  }

  /** Paints it onto a scope. at(lon, lat): where a place is on it. */
  paint(c, at) {
    for (const s of this.#squares.values()) {
      if (!s.dbz || s.most < LEVELS[0]) continue;
      const [x0, y0] = at(s.col * SIZE, (s.row + 1) * SIZE), [x1, y1] = at((s.col + 1) * SIZE, s.row * SIZE);
      s.pic ??= this.#picture(s.dbz);
      c.imageSmoothingEnabled = false;
      c.drawImage(s.pic, x0, y0, x1 - x0, y1 - y0);
      c.imageSmoothingEnabled = true;
    }
  }
  #picture(dbz) {
    const pic = document.createElement('canvas'), c = pic.getContext('2d');
    pic.width = pic.height = DOTS * FINE;
    for (let i = 0; i < dbz.length; i++) {
      const n = level(dbz[i]);
      if (!n) continue;
      const x = i % DOTS, y = Math.floor(i / DOTS);
      c.fillStyle = COLORS[n];
      c.fillRect(x * FINE, y * FINE, FINE, FINE);
      if (SPECKS[n] === 2 || (SPECKS[n] === 1 && (x + y) % 2 === 0)) { c.fillStyle = 'rgba(226, 232, 226, .62)'; c.fillRect(x * FINE + 1, y * FINE + 1, 1, 1); if (SPECKS[n] === 2) c.fillRect(x * FINE + 3, y * FINE + 3, 1, 1); }
    }
    return pic;
  }
}
