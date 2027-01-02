// Makes the pieces of the map without Google, away from the picture: gets what is needed for one from our own server, keeps the photos and lists it needs again and again, and
// gives back the same as bvh-worker.js does for one of Google's tiles.
import { measured, survey, within } from './real.js';
import { spots } from './roof.js';
import { Facades, leaves, panes } from './facade.js';
import { LAST, ROOM, SHARP, SIZE, ground, latOf, lonOf, packed, reach, tileOf, town, tree } from './plot.js';
import { whole } from './fromabove.js';
import { dry, mend } from './heights.js';
import { lane } from './lane.js';
import { summer } from './season.js';
import { NEAR, loose, treeOf } from './search-tree.js';
import { Sheet } from './shells.js';
import { GREENS, KINDS, growing } from './canopy.js';
import { decks, mistaken } from './decks.js';
import { Spans } from './spans.js';

const CELL = 16, RAD = Math.PI / 180, MARGIN = 0.0004, TALLEST = 40; // TALLEST: what is higher than that was no tree, but a piece of a tower that the laser took for one. MARGIN: how much more than its square an aerial photo shows, in degrees, see aerial() in server.py
const dice = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** Who is drawing right now. A picture that is thrown out may still be in somebody's hands, so it is closed when everyone who had begun by then is done. */
const drawing = new Set(), out = [];
let begun = 0;
function closeOld() { const first = Math.min(...drawing); while (out.length && out[0][0] < first) out.shift()[1].close(); }
async function drawn(work) { const n = ++begun; drawing.add(n); try { return await work(); } finally { drawing.delete(n); closeOld(); } }

/** Remembers the last few answers. What failed is asked for again after a while. */
function keep(many, get) {
  const all = new Map();
  return Object.assign((...key) => {
    const id = key.join(), old = all.get(id);
    if (old) { all.delete(id); all.set(id, old); return old; }
    const p = get(...key);
    all.set(id, p);
    p.catch(() => setTimeout(() => { if (all.get(id) === p) all.delete(id); }, 15000));
    if (all.size > many) { const [first] = all.keys(), gone = all.get(first); all.delete(first); gone.then((v) => { if (v?.close) { out.push([begun, v]); closeOld(); } }, () => {}); }
    return p;
  }, { forget: (id) => all.delete(id) });
}
const ask = async (what) => { const r = await fetch(`api/${what}`, { headers: { 'X-Drone-Sim': '1' } }); if (!r.ok) throw new Error(`${r.status} for ${what}`); return r; };
let here = null; // where the drone is
const far = (row, col) => () => (here ? Math.hypot(row / 100 + 0.005 - here[0], 0.75 * (col / 100 + 0.005 - here[1])) : 0), HOW = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, picture = async (what) => createImageBitmap(await (await ask(what)).blob(), HOW);

const sharp = keep(6, (row, col) => lane('photos', async () => whole(await (await ask(`aerial?row=${row}&col=${col}`)).blob(), HOW), `${row}_${col}`, far(row, col))), BLOCK = 4, TILE = 256; // the coarse photos come sixteen in one picture
const blocks = keep(12, async (z, x, y) => {
  const b = await picture(`open/photos?z=${z}&x=${x}&y=${y}`), n = BLOCK * TILE / CELL, small = new OffscreenCanvas(n, n).getContext('2d', { willReadFrequently: true });
  small.drawImage(b, 0, 0, n, n);
  const s = small.getImageData(0, 0, n, n).data, bare = (i, j) => i >= 0 && j >= 0 && i < n && j < n && s[4 * (j * n + i)] > 251 && s[4 * (j * n + i) + 1] > 251 && s[4 * (j * n + i) + 2] > 251;
  let some = false;
  for (let k = 0; k < n * n && !some; k++) some = bare(k % n, Math.floor(k / n));
  if (!some) return b;
  const c = new OffscreenCanvas(b.width, b.height), g = c.getContext('2d', { willReadFrequently: true }); // where there is no photo it is white: that is taken out, or the sea would be a sheet of paper
  g.drawImage(b, 0, 0); b.close();
  const pic = g.getImageData(0, 0, c.width, c.height), d = pic.data;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([u, v]) => bare(i + u, j + v))) for (let y1 = j * CELL; y1 < (j + 1) * CELL; y1++) for (let x1 = i * CELL; x1 < (i + 1) * CELL; x1++) { const k = 4 * (y1 * c.width + x1); if (d[k] > 243 && d[k + 1] > 243 && d[k + 2] > 243) d[k + 3] = 0; }
  g.putImageData(pic, 0, 0);
  return c.transferToImageBitmap();
});
/** The coarse photo of a square, and where in its picture it is. */
const soft = async (z, x, y) => ({ b: await blocks(z, Math.floor(x / BLOCK), Math.floor(y / BLOCK)), x: x % BLOCK * TILE, y: y % BLOCK * TILE });
const rough = keep(40, async (z, x, y) => { // heights as colors: 256 times red, and green, and a 256th of blue, less 32,768
  const b = await picture(`open/high?z=${z}&x=${x}&y=${y}`), c = new OffscreenCanvas(256, 256), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(b, 0, 0); b.close();
  const { data } = g.getImageData(0, 0, 256, 256), out = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) out[i] = data[4 * i] * 256 + data[4 * i + 1] + data[4 * i + 2] / 256 - 32768;
  const lat = latOf(y + 0.5, z), wrong = mend(out, 256, 156543 / 2 ** z * Math.cos(lat * RAD), { below: dry(lat, lonOf(x + 0.5, z)) });
  if (wrong > 9000) console.warn(`The public heights of ${z}/${x}/${y} are mostly broken`);
  return out;
});
const seas = keep(9, async (row, col) => (await (await ask(`open/sea?lat=${row + 0.5}&lon=${col + 0.5}`)).json()).sea);
const spans = new Spans((row, col) => lane('maps', async () => (await ask(`spans?row=${row}&col=${col}`)).json()));
/** The houses and trees of a square, without those that are a bridge and its lamps. The roads may take a while: then it goes out as it is, and is drawn once more if there was something to take out. */
async function real({ buildings, trees: seen }, row, col) {
  const trees = growing(seen, buildings), lat = row / 100 + 0.005, lon = col / 100 + 0.005, over = spans.near(lat, lon, 900).then(decks), none = () => false, sift = (f) => ({ homes: buildings.filter((b) => !mistaken(b, f)), trees: trees.filter((t) => !f(t[1], t[0])) });
  const first = await Promise.race([over, new Promise((o) => { setTimeout(o, 2500, null); })]);
  if (!first) over.then((f) => { const l = sift(f); if (l.homes.length < buildings.length || l.trees.length < trees.length) again(row, col); }).catch(() => {});
  return sift(first ?? none);
}
const again = (row, col) => { lists.forget(`${row},${col}`); self.postMessage({ again: [row, col] }); };
const lists = keep(12, async (row, col) => { const l = await lane('maps', async () => (await ask(`open/homes?row=${row}&col=${col}`)).json(), `homes ${row}_${col}`, far(row, col)); if (l.later) setTimeout(again, 12000, row, col); return real(l, row, col); }); // later: some of them are still on their way
const skyline = keep(30, async (squares) => (await ask(`open/skyline?squares=${squares}`)).json());

const plans = new Map(); // what a building looks like: that takes a few milliseconds, and it is on several pieces
function plan(b) {
  const id = `${b.id}${b.scan ? '' : '-'}`;
  if (plans.has(id)) return plans.get(id);
  const [lon, lat] = b.ring[0], flat = (ring) => ring.map(([a, c]) => [(a - lon) * 111320 * Math.cos(lat * RAD), -(c - lat) * 110950]);
  let r = null;
  try { const s = survey(b, flat(b.ring), b.parts?.map((q) => ({ ...q, ring: flat(q.ring) }))); r = s && measured(s); } catch (err) { console.warn('no plan for', b.id, err.message); }
  if (r && b.scan?.h && !r.wings && !r.holy && !(r.layers && b.parts)) { const c = Math.cos(-r.turn), s = Math.sin(-r.turn); r.seen2 = spots(b.scan).map(([x, z, h]) => { const u = x - r.at[0], v = z - r.at[1]; return [u * c + v * s, v * c - u * s, h]; }); }
  if (plans.size > 9000) plans.clear();
  plans.set(id, r);
  return r;
}

/** Between four neighbors in a square of numbers. */
const between = (a, n, u, v) => { const x = Math.max(0, Math.min(n - 1.001, u)), y = Math.max(0, Math.min(n - 1.001, v)), i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, k = j * n + i; return (a[k] * (1 - f) + a[k + 1] * f) * (1 - g) + (a[k + n] * (1 - f) + a[k + n + 1] * f) * g; };
/** The squares of a hundredth of a degree a box lies in. */
const squares = ([w, s, e, n]) => { const out = []; for (let row = Math.floor(s * 100); row <= Math.floor(n * 100 - 1e-9); row++) for (let col = Math.floor(w * 100); col <= Math.floor(e * 100 - 1e-9); col++) out.push([row, col]); return out; };

async function heights(z, x, y, box) {
  const row = Math.floor((box[1] + box[3]) / 2), col = Math.floor((box[0] + box[2]) / 2), four = await seas(row, col), sea = (lat, lon) => { const f = lon - col, g = lat - row; return (four[0] * (1 - f) + four[1] * f) * (1 - g) + (four[2] * (1 - f) + four[3] * f) * g; };
  const k = Math.max(0, z - 15), X = x >> k, Y = y >> k, tile = await rough(z - k, X, Y), n = 2 ** (z - k), more = new Map(); // no finer than that
  const spot = (lat, lon) => [(lon + 180) / 360 * n, (1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2 * n], at = (lat, lon) => { const [u, v] = spot(lat, lon), i = Math.floor(u), j = Math.floor(v), o = i === X && j === Y ? null : more.get(`${i},${j}`); return between(o ?? tile, 256, (u - (o ? i : X)) * 256 - 0.5, (v - (o ? j : Y)) * 256 - 0.5) + sea(lat, lon); };
  /** What lies beside it, too, for a house that reaches over there: all of its pieces have to agree on how high it stands. */
  at.reach = async (ring) => { for (const [lon, lat] of ring) { const [i, j] = spot(lat, lon).map(Math.floor), id = `${i},${j}`; if ((i === X && j === Y) || more.has(id)) continue; more.set(id, null); more.set(id, await rough(z - k, i, j).catch(() => null)); } };
  return at;
}

const PATIENCE = 700; // ms: so long a piece waits for its sharp photos. After that it goes out with the coarse one, and they are sent after it

/** The photo of a piece, into the canvas: `part` pixels of it and a little more all around. late: { waits } if the sharp ones are still on their way, or nothing if it has to wait for them. */
const photo = (...what) => drawn(() => paint(...what));
async function paint(g, z, x, y, box, part, late, about) {
  const e = ROOM.edge, all = part + 2 * e, lay = (b, x0, y0, w) => { g.drawImage(b, x0, y0, w, w, 0, 0, all, all); g.drawImage(b, x0, y0, w, w, e, e, part, part); return 1; }; // once for the rim, and then right where it belongs
  const coarse = async () => { const up = Math.max(0, z - 16), q = await soft(z - up, x >> up, y >> up), s = TILE / 2 ** up; return lay(q.b, q.x + (x & (2 ** up - 1)) * s, q.y + (y & (2 ** up - 1)) * s, s); }; // a part of a coarser one
  Object.assign(g, { imageSmoothingEnabled: true, imageSmoothingQuality: 'high', fillStyle: '#2c4450' });
  g.fillRect(0, 0, all, all); // where nobody took a photo there is the sea
  if (z >= SHARP) {
    const merc = (lat) => Math.asinh(Math.tan(lat * RAD)), [w, s, ea, n] = box, pw = (ea - w) / part, pn = (merc(n) - merc(s)) / part, X0 = w - e * pw, Y0 = merc(n) + e * pn;
    const all4 = Promise.all(squares(box).map(async ([row, col]) => ({ row, col, b: await sharp(row, col).catch(() => null) }))), got = await (late ? Promise.race([all4, new Promise((o) => { setTimeout(o, PATIENCE, null); })]) : all4);
    if (!got) { late.waits = all4; return coarse(); }
    if (got.some((q) => q.b)) {
      if (got.some((q) => !q.b)) await coarse().catch(() => {}); // under what is missing
      const fine = new OffscreenCanvas(all, all).getContext('2d', { willReadFrequently: true });
      Object.assign(fine, { imageSmoothingEnabled: true, imageSmoothingQuality: 'high' });
      for (const { row, col, b } of got) if (b) { // where the photo of that square lies in ours
        const a = (col / 100 - MARGIN - X0) / pw, c = (Y0 - merc(row / 100 + 0.01 + MARGIN)) / pn, wide = (0.01 + 2 * MARGIN) / pw, high = (merc(row / 100 + 0.01 + MARGIN) - merc(row / 100 - MARGIN)) / pn, x0 = Math.max(0, a), y0 = Math.max(0, c), x1 = Math.min(all, a + wide), y1 = Math.min(all, c + high);
        if (x1 > x0 && y1 > y0) fine.drawImage(b, (x0 - a) / wide * b.width, (y0 - c) / high * b.height, (x1 - x0) / wide * b.width, (y1 - y0) / high * b.height, x0, y0, x1 - x0, y1 - y0);
      }
      await green(fine, z, x, y, { all, edge: e, part, wide: pw * 111320 * Math.cos((s + n) / 2 * RAD), roofs: (await about)?.homes, to: ([lon, lat]) => [(lon - w) / (ea - w), (merc(n) - merc(lat)) / (merc(n) - merc(s))] }).catch(() => {}); // without the coarse one it stays brown
      g.drawImage(fine.canvas, 0, 0);
      return got.length;
    }
  }
  if (z >= SHARP) return coarse();
  const q = await soft(z + 1, 2 * x, 2 * y).catch(() => null) ?? await soft(z, x, y).then((o) => ({ ...o, one: true })), w = q.one ? TILE : 2 * TILE; // four finer ones where there are any
  return lay(q.b, q.x, q.y, w);
}

/** The sharp photos are from spring, the coarse ones from summer: see season.js. wide: how many meters a pixel is. roofs: the houses, to(corner): where that is in the piece, 0 to 1 from the west and the north. */
async function green(g, z, x, y, { all, edge, part, wide, roofs, to }) {
  const k = 2 ** Math.max(0, Math.min(3, Math.round(-Math.log2(wide)))), n = part / k, up = Math.max(0, z - 16), q = await soft(z - up, x >> up, y >> up), s = TILE / 2 ** up, c = new OffscreenCanvas(n, n).getContext('2d', { willReadFrequently: true });
  Object.assign(c, { imageSmoothingEnabled: true, imageSmoothingQuality: 'high' });
  c.drawImage(q.b, q.x + (x & (2 ** up - 1)) * s, q.y + (y & (2 ** up - 1)) * s, s, s, 0, 0, n, n);
  const coarse = c.getImageData(0, 0, n, n).data, pic = g.getImageData(0, 0, all, all);
  let held = null;
  if (roofs?.length) {
    c.globalCompositeOperation = 'copy'; c.fillStyle = '#000'; c.fillRect(0, 0, n, n); c.globalCompositeOperation = 'source-over'; c.fillStyle = '#fff';
    for (const { ring } of roofs) { c.beginPath(); for (const q of ring) { const [u, v] = to(q); c.lineTo(u * n, v * n); } c.fill(); } // one by one, or where two lie over each other there would be none
    const m = c.getImageData(0, 0, n, n).data;
    held = new Uint8Array(n * n);
    for (let o = 0; o < n * n; o++) held[o] = m[4 * o] > 90 ? 1 : 0;
  }
  if (summer(pic.data, all, edge, coarse, n, k * wide, held)) g.putImageData(pic, 0, 0);
}

/** One piece. known: what stands there, if it is made once more for its sharp photos: then only the pictures come back. */
async function piece({ z, x, y, turn, deep }, was = null) {
  const box = [lonOf(x, z), latOf(y + 1, z), lonOf(x + 1, z), latOf(y, z)], near = z >= SHARP, some = z >= 14, part = some ? ROOM.ground : SIZE - 2 * ROOM.edge, canvas = new OffscreenCanvas(SIZE, SIZE), g = canvas.getContext('2d'), roll = dice(x * 73856093 ^ y * 19349663), late = was ? null : { waits: null };
  const about = was ? was.known : near ? Promise.all(squares(box).map(([r, c]) => lists(r, c).catch(() => null))).then((l) => { const homes = new Map(l.flatMap((q) => q?.homes ?? []).map((b) => [b.id, b])); return { homes: [...homes.values()], trees: l.flatMap((q) => q?.trees ?? []) }; }) : some ? skyline(squares(box).map((q) => q.join('_')).join()).then((homes) => ({ homes, trees: [] }), () => null) : null;
  const [high, known] = await Promise.all([heights(z, x, y, box), about, photo(g, z, x, y, box, part, late, about)]), land = ground({ z, x, y, high, part }), parts = [], { side, leaf } = ROOM;
  let top = land.top, walls = null, paint = null, fronts = null;
  if (some) {
    GREENS.forEach((c, i) => leaves(g, i * leaf, side, leaf, c, roll));
    g.fillStyle = '#5c5145'; g.fillRect(4 * leaf, side, 16, leaf); g.fillStyle = '#8d8c87'; g.fillRect(4 * leaf + 16, side, 24, leaf);
  }
  const spot = (px, py) => [px / SIZE, py / SIZE], bark = spot(4 * leaf + 8, side + 28), plain = spot(4 * leaf + 28, side + 28);
  if (known?.homes.length) {
    for (const b of known.homes) { const all = reach(b, z); if (all && x >= all[0] && x <= all[2] && y >= all[1] && y <= all[3]) await high.reach(b.ring); }
    let style;
    if (z === LAST) {
      paint = new OffscreenCanvas(SIZE, SIZE);
      const f = fronts = new Facades(paint.getContext('2d'), [0, 0, SIZE, SIZE], { rows: 8, long: 32, size: SIZE, roll });
      walls = new Sheet();
      style = (r) => f.style(r);
    } else { const f = fronts = new Facades(g, [side, 0, SIZE - side, side], { rows: 9, long: 24, size: SIZE, floors: 2, roll }); style = (r) => f.style(r); }
    top = town({ z, x, y }, land, known.homes, { plan, style, walls, plain });
  }
  const rooms = known?.trees.length ? known.homes.map(({ ring }) => { const X = ring.map((q) => q[0]), Y = ring.map((q) => q[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y), ring]; }).filter(([a, b, c, d]) => c > box[0] && a < box[2] && d > box[1] && b < box[3]) : []; // no tree stands in a house
  const solid = land.sheet.ix.length; // the trees come after everything else, see onedraw.js
  if (known?.trees.length) for (const [lon, lat, h, r, low, sort] of known.trees) {
    const [i, j] = tileOf(lat, lon, z);
    if (i !== x || j !== y || h > TALLEST || (z < LAST && h < (z < 17 ? 9 : 5)) || (z < 17 && roll() < 0.35) || rooms.some(([a, b, c, d, ring]) => lon > a && lon < c && lat > b && lat < d && within(ring, lon, lat))) continue;
    const [a, , b] = land.at.local(lat, lon, land.low), y0 = land.floor(a, b), fir = KINDS[sort] === 'spruce', c = fir ? 3 : Math.floor(roll() * 3), foot = Math.min(low ?? 0.3 * h, (fir ? 0.6 : 0.42) * h); // most scans are from early spring, and without leaves a crown seems to begin higher up than it does
    tree(land.sheet, a, y0, b, { h, r: Math.max(1.2, r) * (z < 17 ? 1.25 : 1), low: foot, fir, roll, bark, few: z < LAST, round: z === LAST - 1, leaf: (u, v) => spot((c + 0.02 + 0.96 * u) * leaf, side + (0.02 + 0.96 * v) * leaf) });
    top = Math.max(top, land.low + h);
  }
  const sheets = [[land.sheet, canvas], ...(walls?.ix.length ? [[walls, paint]] : [])];
  if (was) return sheets.map(([, c]) => c.transferToImageBitmap());
  const m = land.at.matrix, t = (o) => [0, 1, 2].map((k) => turn[4 * k] * m[o] + turn[4 * k + 1] * m[o + 1] + turn[4 * k + 2] * m[o + 2]), matrix = [0, 4, 8, 12].flatMap((o) => [...t(o), o === 12 ? 1 : 0]); // the library turns everything over once more, so it is turned back first
  for (const [sheet, c] of sheets) {
    const p = packed(sheet);
    if (sheet === land.sheet) p.packed.solid = solid;
    parts.push({ matrix, ...p, panes: fronts?.glass.length && c === (paint ?? canvas) ? panes(fronts.glass, SIZE) : null, photo: c.transferToImageBitmap(), tree: deep < NEAR ? treeOf(p.position, p.index) : undefined });
  }
  return { known, waits: late.waits, copyright: near || some ? 'New York State ITS; USDA; USGS; OpenStreetMap contributors; FEMA' : 'USGS; Terrain Tiles on AWS', parts, low: land.low, top, give: parts.flatMap((p) => [p.position.buffer, p.index.buffer, p.packed.corners.buffer, p.photo, p.panes?.buffer, ...loose(p.tree)]) };
}

self.onmessage = async ({ data: { id, ...what } }) => {
  if (what.stop) return;
  if (what.first) { Sheet.first = true; return; }
  if (what.here) { here = what.here; return; }
  if (what.forget) { lists.forget(what.forget); return; } // the laser scan of that square was read: our server knows better now
  let known, waits;
  try {
    const { give, ...out } = await piece(what);
    ({ known, waits } = out);
    self.postMessage({ id, ...out, known: null, waits: Boolean(waits) }, [...new Set(give.filter(Boolean))]);
  } catch (err) { self.postMessage({ id, error: String(err?.message ?? err) }); }
  for (let k = 0; waits; k++) { // now with the sharp ones, or with those that came. The service may be having a bad minute, so what did not come is asked for again, but not forever
    const got = await waits, some = got.some((q) => q.b), more = k < 4 && got.some((q) => !q.b), photos = some ? await piece(what, { known }).catch(() => []) : [];
    self.postMessage({ better: id, photos, more }, photos);
    if (!more) return;
    await new Promise((o) => { setTimeout(o, 60000); });
    waits = Promise.all(got.map(async ({ row, col }) => ({ row, col, b: await sharp(row, col).catch(() => null) })));
  }
};
