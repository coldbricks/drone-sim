// Where bridges are. The laser that measured the country from the air saw a long bridge as a roof and the lamps on it as trees, so whatever only the laser knows of is held against the roads on the map first.
import { within } from './real.js';

const NORTH = 110950, BOX = 12, east = (lat) => 111320 * Math.cos(lat * Math.PI / 180);

/** list: sections of bridges, see spans.js: { lat, lon, line: its middle in meters from there, [x, z] every few meters, half: how far it goes to both sides }. Gives over(lat, lon): is there a bridge? */
export function decks(list) {
  const boxes = new Map(), wide = list.length ? east(list[0].lat) : 1;
  for (const { lat, lon, line, half } of list) for (const [u, v] of line) { const x = lon * wide + u, y = v - lat * NORTH, key = `${Math.floor(x / BOX)},${Math.floor(y / BOX)}`, box = boxes.get(key); if (box) box.push([x, y, half + 1.5]); else boxes.set(key, [[x, y, half + 1.5]]); }
  return (lat, lon) => {
    const x = lon * wide, y = -lat * NORTH, i = Math.floor(x / BOX), j = Math.floor(y / BOX);
    if (boxes.size) for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const [u, v, r] of boxes.get(`${a},${b}`) ?? []) if ((u - x) ** 2 + (v - y) ** 2 < r * r) return true;
    return false;
  };
}

/** How much of an outline lies on a bridge, 0 to 1. ring: [lon, lat] of its corners. */
export function covered(ring, over) {
  const [X, Y] = [0, 1].map((k) => ring.map((p) => p[k])), x0 = Math.min(...X), y0 = Math.min(...Y), w = Math.max(...X) - x0, h = Math.max(...Y) - y0;
  let n = 0, on = 0;
  for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { const x = x0 + (i + 0.5) / 12 * w, y = y0 + (j + 0.5) / 12 * h; if (within(ring, x, y)) { n++; if (over(y, x)) on++; } }
  return n ? on / n : 0;
}

/** Is that no house, but a bridge? Only what nobody has drawn on a map can be one. */
export const mistaken = (b, over) => b.id[0] === 'l' && covered(b.ring, over) > 0.2;
