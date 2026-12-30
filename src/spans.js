// Bridges. The road lists (roads.py) know where one is and how many lanes it has, but not how high it is and how wide. That, and where the ground is under it, is measured on Google's picture when somebody looks at it,
// and kept only as long as it stands there (measure()). Then it is built of what such a bridge is made of: piers with a beam across, girders, a deck of concrete with asphalt and lines on it, and walls along its sides (span()).
// A long one falls into sections, each on piers of its own, so one of them can come down and the next one stays. They stand in the list of the town like houses do.
import { yaw } from './glue.js';
import { MADE, SKIN, about, spin } from './kit.js';
import { WIDE, lanesOf, onLeft } from './roads.js';
import { rest } from './slices.js';
import { lift } from './under.js';

const { concrete, steel } = MADE, NORTH = 110950, east = (lat) => 111320 * Math.cos(lat * Math.PI / 180);
const LONG = 34, STEP = 2.4, SHORT = 20, SQUARES = 50; // meters: a section, from one row across the deck to the next, a road that goes along with the one before it; squares per degree, as in roads.py
const SLAB = 0.24, LINE = { solid: 1, dash: 2, yellow: 3, double: 4 }; // how thick the deck is; what is painted along the middle of a piece, see blocks.js
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), middle = (l) => { const s = [...l].sort((a, b) => a - b); return s.length % 2 ? s[s.length >> 1] : (s[(s.length >> 1) - 1] + s[s.length >> 1]) / 2; };
const chance = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }, unit = ([x, z]) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };

/** The lines on a road: how far each is to the right of its middle, and which kind it is. They lie where the traffic drives (roads.js). */
function lines(w, lat, lon) {
  const { fore, back, both } = lanesOf(w), wide = fore + back + both < 2 && !w.one ? 2.7 : WIDE[w.kind], n = fore + back + both, left = onLeft(lat, lon), way = (w.one === -1 ? -1 : 1) * (left ? -1 : 1), yellow = lon < -30 && !left, at = (k) => way * (k - n / 2) * wide;
  if (w.one) return Array.from({ length: n + 1 }, (_, k) => [at(k), k === 0 && yellow ? LINE.yellow : k === 0 || k === n ? LINE.solid : LINE.dash]);
  if (n < 2) return [];
  return Array.from({ length: n + 1 }, (_, k) => [at(k), k === 0 || k === n ? LINE.solid : k === back || k === back + both ? (yellow ? (both ? LINE.yellow : LINE.double) : both || n > 2 ? LINE.solid : LINE.dash) : LINE.dash]);
}

/** From the middle of a road to its edge, as far as its lanes tell. */
const reach = (w) => { const { fore, back, both } = lanesOf(w), n = fore + back + both; return n * (n < 2 && !w.one ? 2.7 : WIDE[w.kind]) / 2 + (w.link ? 1.5 : w.kind === 'motorway' || w.kind === 'trunk' ? 2.2 : 1.6); };

/** Bridges out of the road lists, cut into sections: { id, name, layer, lat, lon: its middle, line: [x, z] of its middle line every few meters, from there to the east and to the south, dirs: which way it goes there, half: from the middle to the edge as far as the lanes say,
 *  room: for each of these spots how far it may go to the left and to the right before the next bridge begins, above, below: how many decks lie over it and under it, ends: does the bridge begin here, does it end here, marks: the lines on it, seed: a number of its own from 0 to 1 }. */
export function sections(ways) {
  const all = [...new Map(ways.filter((w) => w.bridge && !w.tunnel && w.pts.length > 1).map((w) => [w.id, w])).values()].sort((a, b) => a.id - b.id); // a road that runs through several squares is in all of them
  if (!all.length) return [];
  const [lon0, lat0] = all[0].pts[0], k = east(lat0);
  const parts = all.map((w) => { const pts = w.pts.map(([lon, lat]) => [(lon - lon0) * k, -(lat - lat0) * NORTH]).filter((p, i, l) => !i || Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 0.05); return { w, pts, half: reach(w), layer: w.layer ?? 0, long: pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0) }; }).filter((p) => p.pts.length > 1);
  const ends = new Map(), mate = new Map(), key = (p) => p.map((v) => Math.round(v * 2)).join();
  /** Which way a road goes on where it ends. e: 0 at its beginning, 1 at its end. */
  const out = ([i, e]) => { const p = parts[i].pts, [a, b] = e ? [p.at(-2), p.at(-1)] : [p[1], p[0]]; return unit([b[0] - a[0], b[1] - a[1]]); };
  parts.forEach((p, i) => [0, 1].forEach((e) => { const at = key(e ? p.pts.at(-1) : p.pts[0]); ends.set(at, [...(ends.get(at) ?? []), [i, e]]); }));
  for (const l of ends.values()) { // where the number of lanes or the name changes the bridge goes on: the straightest two belong together
    const pairs = l.flatMap((a, x) => l.slice(x + 1).flatMap((b) => { const [p, q] = [out(a), out(b)], straight = -(p[0] * q[0] + p[1] * q[1]); return a[0] !== b[0] && straight > 0.93 && parts[a[0]].layer === parts[b[0]].layer ? [[straight + 0.01 * Math.min(parts[a[0]].half, parts[b[0]].half), a, b]] : []; })).sort((a, b) => b[0] - a[0]);
    for (const [, a, b] of pairs) if (!mate.has(a.join()) && !mate.has(b.join())) { mate.set(a.join(), b); mate.set(b.join(), a); }
  }
  const host = parts.map((p, i) => { if (p.long < SHORT) for (const e of [0, 1]) { const m = mate.get([i, e].join()); if (m && parts[m[0]].long >= SHORT) return [m[0], m[1], e]; } return null; }); // a short one goes along with the one before it, or after it: a cut must not depend on what lies farther away, that may be told later
  /** Everything from its beginning, a bit more at both ends: whoever goes on there sees the same corner. */
  const chain = (i) => {
    const has = [0, 1].map((e) => { const j = host.findIndex((h) => h?.[0] === i && h[1] === e); return j < 0 ? null : [j, host[j][2]]; }), dots = (j, turned) => { const l = parts[j].pts.map((at) => ({ at, half: parts[j].half })); return turned ? l.reverse() : l; }; // has: [which one goes along there, with which of its ends]
    const list = [...(has[0] ? dots(has[0][0], has[0][1] === 0).slice(0, -1) : []), ...dots(i, false), ...(has[1] ? dots(has[1][0], has[1][1] === 1).slice(1) : [])], tips = [0, 1].map((e) => (has[e] ? [has[e][0], 1 - has[e][1]] : [i, e])), on = tips.map((t) => mate.get(t.join()));
    const more = tips.map((t, e) => { const p = e ? list.at(-1).at : list[0].at, d = on[e] ? out(on[e]).map((v) => -v) : out(t); return { at: [p[0] + 4 * d[0], p[1] + 4 * d[1]], half: (e ? list.at(-1) : list[0]).half }; });
    return { list: [more[0], ...list, more[1]], ends: on.map((m) => !m), next: on.map((m) => (m ? host[m[0]]?.[0] ?? m[0] : -1)) };
  };
  const chains = parts.flatMap((p, i) => {
    if (host[i]) return [];
    const { list, ends: tips, next } = chain(i), from = [-4];
    for (let n = 1; n < list.length; n++) from.push(from[n - 1] + Math.hypot(list[n].at[0] - list[n - 1].at[0], list[n].at[1] - list[n - 1].at[1]));
    const long = from.at(-2), on = (s) => { let n = 1; while (n < from.length - 1 && from[n] < s) n++; const u = clamp((s - from[n - 1]) / (from[n] - from[n - 1] || 1), 0, 1), a = list[n - 1], b = list[n]; return { at: [0, 1].map((x) => a.at[x] + (b.at[x] - a.at[x]) * u), half: b.half }; };
    const spot = (s) => { const l = [-2.4, 0, 2.4].map((d) => on(s + d).at); return [0, 1].map((x) => (l[0][x] + 2 * l[1][x] + l[2][x]) / 4); }, way = (s) => { const a = on(s - 2).at, b = on(s + 2).at; return unit([b[0] - a[0], b[1] - a[1]]); };
    return long < 9 ? [] : [{ i, w: p.w, layer: p.layer, half: p.half, long, on, spot, way, tips, next }];
  });
  const cells = new Map(), cell = (p) => p.map((v) => Math.floor(v / 30)); // what lies next to what
  for (const c of chains) for (let s = 2; s < c.long; s += 4) { const { at, half } = c.on(s), id = cell(at).join(); cells.set(id, [...(cells.get(id) ?? []), { i: c.i, at, half, way: c.way(s), layer: c.layer }]); }
  return chains.flatMap((c) => {
    const n = Math.max(1, Math.round(c.long / LONG)), long = c.long / n, { layer } = c;
    return Array.from({ length: n }, (_, j) => {
      const m = Math.max(4, Math.round(long / STEP)), S = Array.from({ length: m + 1 }, (_, x) => (j + x / m) * long), line = S.map(c.spot), dirs = S.map(c.way), { half } = c.on((j + 0.5) * long);
      const room = line.map((p, x) => {
        const [u, v] = dirs[x], most = [half + 4.5, half + 4.5], [ci, cj] = cell(p);
        for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) for (const o of cells.get(`${ci + q},${cj + r}`) ?? []) {
          if (o.i === c.i || c.next.includes(o.i) || Math.abs(o.way[0] * u + o.way[1] * v) < 0.8) continue;
          const dx = o.at[0] - p[0], dz = o.at[1] - p[1], along = dx * u + dz * v, across = dz * u - dx * v, far = Math.abs(across), s = across > 0 ? 1 : 0;
          if (Math.abs(along) > 2.6 || (o.layer !== layer && far < half + o.half)) continue; // one above the other
          if (far < 2.4) { if (o.half > half + 0.1 || (Math.abs(o.half - half) <= 0.1 && o.i < c.i)) most[0] = most[1] = 0; continue; } // where two become one, the larger one has it
          most[s] = Math.min(most[s], far * half / (half + o.half));
        }
        return most;
      }), others = (p, more, is) => { const [ci, cj] = cell(p), all = new Set(); for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) for (const o of cells.get(`${ci + q},${cj + r}`) ?? []) { const dx = p[0] - o.at[0], dz = p[1] - o.at[1]; if (is(o.layer) && Math.abs(dx * o.way[0] + dz * o.way[1]) < 2.2 + more && Math.abs(dz * o.way[0] - dx * o.way[1]) < o.half + more) all.add(o.i); } return all.size; }, above = line.map((p) => others(p, 0, (l) => l > layer)), below = line.map((p) => others(p, half + 2, (l) => l < layer));
      let best = [0, -1]; // only where there is room for it
      for (let x = 0, at = -1; x <= m + 1; x++) { const free = x <= m && room[x][0] + room[x][1] > 2.8; if (free && at < 0) at = x; if (!free && at >= 0) { if (x - 1 - at > best[1] - best[0]) best = [at, x - 1]; at = -1; } }
      const [from, to] = best;
      if (to - from < 4) return null;
      const [mx, mz] = line[(from + to) >> 1], lat = lat0 - mz / NORTH, lon = lon0 + mx / k, cut = (l) => l.slice(from, to + 1);
      return { id: `b${c.w.id}.${j}`, name: c.w.name || c.w.ref || '', kind: c.w.kind, layer, half, lat, lon, line: cut(line).map(([x, z]) => [x - mx, z - mz]), dirs: cut(dirs), room: cut(room), above: cut(above), below: cut(below), ends: [(j === 0 && c.tips[0]) || from > 0, (j === n - 1 && c.tips[1]) || to < m], marks: lines(c.w, lat, lon), seed: chance(c.w.id % 9973) };
    }).filter(Boolean);
  });
}

/** One section as it stands in the list of the town, see town.js: with a plan already, but only as wide as its lanes say. */
export function home(s) {
  const { id, lat, lon, line, dirs, half } = s, poly = outline(line, dirs, line.map(() => half), line.map(() => half));
  return { id, lat, lon, frame: -1, b: { id, kind: 'bridge', name: s.name, ring: poly.map(([x, z]) => [lon + x / east(lat), lat - z / NORTH]) }, plan: { id, name: s.name, kind: 'bridge', at: [0, 0], turn: 0, floors: 1, H: 8, rise: 0, tall: 14, base: 0, dye: null, seen: null, firm: 0.5, ...shape(poly), line, dirs, half, room: s.room, above: s.above, below: s.below, ends: s.ends, marks: s.marks, seed: s.seed } };
}

/** The outline of a ribbon: to the right of its line, and back on the left. */
const outline = (line, dirs, left, right, more = 0) => { const at = (i, o) => [line[i][0] - dirs[i][1] * o, line[i][1] + dirs[i][0] * o]; return [...line.map((_, i) => at(i, right[i] + more)), ...line.map((_, i) => at(i, -left[i] - more)).reverse()]; };
const shape = (poly) => { const X = poly.map((p) => p[0]), Z = poly.map((p) => p[1]); return { poly, parts: [[Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)]], size: Math.abs(poly.reduce((s, a, i) => { const b = poly[(i + 1) % poly.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2) }; };

/** Finds out how high the deck of a section lies in the picture, how wide it is, where its piers stand, and how high the ground is under it. high(x, z, below): the highest surface there, or the highest one under that height, low(x, z): the bare ground by the maps, counted from somewhere else, each may say null,
 *  wet(x, z): water, free([x, y, z], [x, y, z]): how far one gets from the one to the other as a part of the way, 1 if nothing is there. Gives what is new in its plan, or null when no bridge is there. All heights are counted from base, the lowest ground under it:
 *  rows: { x, z, u: which way it goes, y: the deck, l, r: how far it goes to both sides, g: the ground, wet, over, under: how many decks lie above and below } every few meters, thick: how deep the deck goes, floor: the ground all around, see ground(), open: does one see the ground under it in the picture, covered: is there another one above it, H, tall, feet. */
export async function measure({ line, dirs, half, room, ends, above = [], below = [] }, { high, low, wet = () => false, free = () => 1 }) {
  const n = line.length, spot = (i, o) => [line[i][0] - dirs[i][1] * o, line[i][1] + dirs[i][0] * o], s = [0], mids = [], pause = async () => { const r = rest(); if (r) await r; };
  for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  // the deck: cars stand on it and another bridge may cross above it, so most of it counts and not all of it
  for (let i = 0; i < n; i++) {
    const [l, r] = room[i].map((v) => Math.max(1.4, Math.min(half - 1, v))), all = [];
    for (const o of [-l, -l / 2, 0, r / 2, r]) { let h = high(...spot(i, o)); for (let k = 0; k < (above[i] ?? 0) && h !== null; k++) h = high(...spot(i, o), h - 3); if (h !== null) all.push(h); await pause(); }
    mids.push(all.length ? middle(all) : null);
  }
  const known = mids.flatMap((h, i) => (h === null ? [] : [i]));
  if (known.length < Math.max(4, 0.6 * n)) return null;
  const slope = middle(known.flatMap((a, x) => known.slice(x + 1).map((b) => (mids[b] - mids[a]) / (s[b] - s[a])))), foot = middle(known.map((i) => mids[i] - slope * s[i])), good = known.filter((i) => Math.abs(mids[i] - slope * s[i] - foot) < 0.8);
  if (good.length < 0.45 * n || Math.abs(slope) > 0.12) return null;
  const ms = good.reduce((t, i) => t + s[i], 0) / good.length, my = good.reduce((t, i) => t + mids[i], 0) / good.length, v2 = good.reduce((t, i) => t + (s[i] - ms) ** 2, 0), a = v2 > 1 ? good.reduce((t, i) => t + (s[i] - ms) * (mids[i] - my), 0) / v2 : slope, deck = s.map((x) => my + a * (x - ms));
  // how thick it is: under its top the picture may have its underside, and then what one sees below
  const thin = [];
  for (let i = 0; i < n; i++) for (const o of [-half / 2, 0, half / 2]) { const at = spot(i, o), h = high(...at, deck[i] - 0.6), more = h === null || deck[i] - h > 4.3 ? null : high(...at, h - 0.3); if (more !== null && h - more > 1.6) thin.push(deck[i] - h); await pause(); }
  const thick = thin.length > n ? clamp(thin.sort((p, q) => p - q)[Math.floor(0.8 * thin.length)] + 0.35, 1.3, 4.6) : 3;
  // the ground: the maps know its shape, and the picture how high it all is
  const apart = [], open = [];
  for (let i = 0; i < n; i += 2) {
    for (const o of [4, 7, 11, 16, 22, 29]) for (const q of [-1, 1]) { const at = spot(i, q * (half + o)), h = high(...at), g = low(...at); if (h !== null) open.push(h); if (h !== null && g !== null) apart.push(h - g); await pause(); }
    for (const o of [-half / 2, 0, half / 2]) { const at = spot(i, o), h = high(...at, deck[i] - thick), g = low(...at); if (h !== null && g !== null) apart.push(h - g, h - g); }
  }
  const off = lift(apart), level = open.length > 8 ? open.sort((p, q) => p - q)[Math.floor(0.15 * open.length)] : null, under = (x, z) => { const g = off === null ? null : low(x, z); return g === null ? level : g + off; };
  if (off === null && level === null) return null;
  const maps = line.map(([x, z], i) => Math.min(under(x, z), deck[i] - 0.6));
  let from = 0, to = n - 1; // where it is hardly over the ground anymore it is a road
  if (ends[0]) while (from < to && deck[from] - maps[from] < 1.3) from++;
  if (ends[1]) while (to > from && deck[to] - maps[to] < 1.3) to--;
  if (to - from < 4 || Math.max(...deck.slice(from, to + 1).map((y, i) => y - maps[from + i])) < 2.9) return null;
  const edge = []; // where the picture drops
  for (const q of [0, 1]) {
    const all = [];
    for (let i = 0; i < n; i++) { let last = Math.max(1, half - 3), miss = 0; for (let o = last; o <= half + 5 && miss < 2; o += 0.5) { const h = high(...spot(i, q ? o : -o), deck[i] + 3); if (h !== null && h > deck[i] - 0.9) { last = o; miss = 0; } else miss++; await pause(); } all.push(last + 0.2); }
    const usual = clamp(middle(all.slice(from, to + 1)), Math.max(1.7, half - 1.2), half + 4.5);
    let l = all.map((v, i) => clamp(middle(all.slice(Math.max(0, i - 3), i + 4)), usual - 0.8, usual + 0.8));
    for (let k = 0; k < 3; k++) l = l.map((v, i) => (l[Math.max(0, i - 1)] + 2 * v + l[Math.min(n - 1, i + 1)]) / 4); // nobody builds one with a kink in it
    edge.push(l.map((v, i) => Math.max(1.4, Math.min(v, room[i][q]))));
  }
  const rows = [];
  for (let i = from; i <= to; i++) rows.push({ x: line[i][0], z: line[i][1], u: dirs[i], y: deck[i], l: edge[0][i], r: edge[1][i], g: maps[i], wet: wet(line[i][0], line[i][1]), over: above[i] ?? 0, under: below[i] ?? 0 });
  const tips = [ends[0], ends[1]], form = shape(outline(rows.map(({ x, z }) => [x, z]), rows.map(({ u }) => u), rows.map((r) => r.l), rows.map((r) => r.r), 0.4)), [x0, z0, x1, z1] = form.parts[0], cell = 2, nx = Math.ceil((x1 - x0 + 36) / cell) + 1, nz = Math.ceil((z1 - z0 + 36) / cell) + 1, floor = { x: x0 - 18, z: z0 - 18, cell, nx, nz, y: new Float32Array(nx * nz), low: new Float32Array(nx * nz), wet: new Uint8Array(nx * nz), seen: new Uint8Array(nx * nz) };
  let mine = 0, shown = 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = floor.x + i * cell, z = floor.z + j * cell, o = j * nx + i, y = under(x, z);
    floor.y[o] = floor.low[o] = y;
    floor.wet[o] = wet(x, z) ? 1 : 0;
    const r = rows.reduce((b, q) => { const d = Math.hypot(q.x - x, q.z - z); return d < b[0] ? [d, q] : b; }, [Infinity, null])[1], along = (x - r.x) * r.u[0] + (z - r.z) * r.u[1], across = (z - r.z) * r.u[0] - (x - r.x) * r.u[1];
    if (Math.abs(along) > 3 || across < -r.l - 1 || across > r.r + 1) continue;
    let h = high(x, z, r.y - Math.min(thick, 0.6 * (r.y - y)));
    for (let k = 0; k < 4 && h !== null && h > y + 3 && !r.under; k++) h = high(x, z, h - 0.3); // what hangs under it, or a pier: only another bridge is something to fall on
    mine++;
    if (h !== null && h > y - 3.5) { floor.y[o] = h; floor.seen[o] = 1; shown++; }
    await pause();
  }
  for (const pick of [Math.min, Math.max]) { const was = floor.y.slice(); for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const o = j * nx + i; if (floor.seen[o]) floor.y[o] = pick(...[-1, 0, 1].flatMap((b) => [-1, 0, 1].map((c) => was[o + b * nx + c]))); } } // its piers stand there, too, but they are no ground
  for (const r of rows) r.g = Math.min(ground(floor, r.x, r.z)[0], r.y - 0.6);
  const base = Math.min(...rows.map((r) => r.g)), piers = [];
  for (const down of [thick + 0.3, thick + 1.6]) if (!piers.length) for (let i = 1; i < rows.length - 1; i++) { // where one bumps into something right under it
    const [p, q] = [rows[i], rows[i + 1]], hits = [-0.5, 0, 0.5].map((f) => { const at = (r) => { const o = f * (f < 0 ? r.l : r.r); return [r.x - r.u[1] * o, r.y - down, r.z + r.u[0] * o]; }; return free(at(p), at(q)); }).filter((v) => v < 1);
    if (hits.length > 1 && p.y - p.g > down + 1.5 && !(piers.at(-1) > i - 2.2)) piers.push(i + middle(hits));
    await pause();
  }
  for (const r of rows) { r.y -= base; r.g -= base; }
  for (let o = 0; o < nx * nz; o++) { floor.y[o] -= base; floor.low[o] -= base; }
  const H = Math.max(...rows.map((r) => r.y));
  return { ...form, rows, floor, base, thick, ends: tips, open: shown > 0.5 * mine, covered: above.some((v) => v > 0), H, tall: H + 1.2, feet: feet(rows, tips, piers) };
}

/** How high the ground is at a spot, by what measure() found, whether there is water, whether one sees it in the picture, and how high the maps say it is: another bridge may be on top of it. [height, wet, seen, low]. */
export function ground({ x, z, cell, nx, nz, y, low, wet, seen }, u, v) {
  const a = clamp((u - x) / cell, 0, nx - 1.001), b = clamp((v - z) / cell, 0, nz - 1.001), i = Math.floor(a), j = Math.floor(b), f = a - i, g = b - j, o = j * nx + i, at = (h) => (h[o] * (1 - f) + h[o + 1] * f) * (1 - g) + (h[o + nx] * (1 - f) + h[o + nx + 1] * f) * g, near = Math.round(b) * nx + Math.round(a);
  return [at(y), wet[near] > 0, seen[near] > 0, at(low)];
}

/** Where it stands on the ground. piers: at which rows it does in the picture. Gives [{ i: at which row, wall: the end of the bridge, where the road meets the ground, or a pier, at: [x, z, r] of each column }]. */
function feet(rows, ends, piers = []) {
  const n = rows.length - 1, high = (r) => r.y - r.g, wall = [ends[0] && high(rows[0]) < 4.2, ends[1] && high(rows[n]) < 4.2], long = rows.slice(1).reduce((s, r, i) => s + Math.hypot(r.x - rows[i].x, r.z - rows[i].z), 0), out = [];
  if (wall[0]) out.push({ i: 0, wall: true, at: [] });
  const usual = wall[0] && wall[1] ? (long > 27 ? [0.5] : []) : wall[0] ? [0.7] : wall[1] ? [0.3] : [0.24, 0.76], seen = piers.map((p) => Math.round(p) / n).filter((f) => f > (wall[0] ? 0.2 : 0.04) && f < (wall[1] ? 0.8 : 0.96));
  let at = seen.length ? seen : usual;
  if (seen.length && !wall[0] && !wall[1] && Math.max(...seen) - Math.min(...seen) < 0.3) at = seen[0] < 0.5 ? [seen[0], Math.max(0.76, seen[0] + 0.45)] : [Math.min(0.24, seen[0] - 0.45), seen[0]]; // it has to stand by itself
  if (seen.length === 1 && wall[0] !== wall[1] && (wall[0] ? seen[0] < 0.5 : seen[0] > 0.5)) at = [...seen, wall[0] ? 0.86 : 0.14];
  for (const f of [...new Set(at.map((v) => Math.max(1, Math.min(n - 1, Math.round(v * n)))))].sort((a, b) => a - b)) {
    const i = f, { x, z, u, l, r, y } = rows[i], w = l + r, many = w < 8.4 ? 1 : Math.max(2, Math.round(w / 5)), thick = (many === 1 ? 0.95 : 0.55) * (y > 11 ? 1.45 : 1);
    out.push({ i, wall: false, at: Array.from({ length: many }, (_, k) => { const o = many === 1 ? (r - l) / 2 : -l + 1.3 + (w - 2.6) * k / (many - 1); return [x - u[1] * o, z + u[0] * o, thick]; }) });
  }
  if (wall[1]) out.push({ i: n, wall: true, at: [] });
  return out;
}

/** From one edge to the other: where the deck is cut into pieces along the road, for a deck that goes from -l to r, and which line is painted on each. A line lies in the middle of a narrow piece. */
export function strips(l, r, marks) {
  const own = marks.filter(([o]) => o > 0.95 - l && o < r - 0.95).sort((a, b) => a[0] - b[0]).filter(([o], i, a) => !i || o - a[i - 1][0] > 1.2), cuts = [-l], what = [];
  for (const [o, kind] of [...own, [r + 0.5, 0]]) { const a = cuts.at(-1), b = o - 0.5, n = Math.max(b - a > 0.3 ? 1 : 0, Math.round((b - a) / 1.3)); for (let i = 1; i <= n; i++) { cuts.push(a + (b - a) * i / n); what.push(0); } if (kind) { cuts[cuts.length - 1] = n ? cuts.at(-1) : a; cuts.push(o + 0.5); what.push(kind); } }
  return { cuts, what };
}

/** The strips of a whole deck: { cuts, what } of its usual width, and edge(i, o): how far to the right of the middle that lies i rows from its beginning. Only the outer strips follow the edge, so the lines stay where they are. */
function laid({ rows, marks }) {
  const l = middle(rows.map((r) => r.l)), r = middle(rows.map((q) => q.r)), { cuts, what } = strips(l, r, marks), inner = marks.length ? [Math.min(...cuts.slice(1, -1), 0), Math.max(...cuts.slice(1, -1), 0)] : [0, 0], at = (i, key) => rows[Math.floor(i)][key] + (rows[Math.ceil(i)][key] - rows[Math.floor(i)][key]) * (i - Math.floor(i));
  return { cuts, what, at, wide: l + r, edge: (i, o) => (o < inner[0] ? inner[0] - (inner[0] - o) * (at(i, 'l') + inner[0]) / (l + inner[0] || 1) : o > inner[1] ? inner[1] + (o - inner[1]) * (at(i, 'r') - inner[1]) / (r - inner[1] || 1) : o) };
}

/** Which piece of the deck lies at a spot (from the middle of the section): a function of x and z that gives { piece: its number, y: how high the deck is there }, or null beside it. many: so many pieces belong to the deck, the first ones of all. */
export function decked(plan) {
  const { rows } = plan, { cuts, what, edge } = laid(plan), n = rows.length - 1;
  return Object.assign((x, z) => {
    for (let i = 0; i < n; i++) {
      const a = rows[i], b = rows[i + 1], s = (x - a.x) * a.u[0] + (z - a.z) * a.u[1], t = (x - b.x) * b.u[0] + (z - b.z) * b.u[1];
      if (s < 0 || t > 0 || s - t > 12) continue;
      const f = s / (s - t || 1), u = [a.u[0] + (b.u[0] - a.u[0]) * f, a.u[1] + (b.u[1] - a.u[1]) * f], o = (z - a.z - (b.z - a.z) * f) * u[0] - (x - a.x - (b.x - a.x) * f) * u[1];
      if (o < edge(i + f, cuts[0]) || o > edge(i + f, cuts.at(-1))) return null;
      let j = 0;
      while (j < what.length - 1 && edge(i + f, cuts[j + 1]) < o) j++;
      return { piece: Math.min(2 * n - 1, Math.floor(2 * (i + f))) * what.length + j, y: a.y + (b.y - a.y) * f };
    }
    return null;
  }, { many: 2 * n * what.length });
}

/** Builds it. r: the plan, with what measure() found. */
export function span(k, plan) {
  const { rows, feet: on, seed, tar = 0x4a4b4d, side = null } = plan, n = rows.length - 1, iron = side ? side.strong > 0.3 || (side.strong > 0.12 && seed < 0.62) : seed < 0.62, deep = on.length > 2 || on.every((f) => f.wall) ? 1.15 : 1.35, { cuts, what, at, wide: W, edge } = laid(plan);
  const paint = iron ? { m: steel, skin: SKIN.paint, tint: side?.tint ?? [0x41594a, 0x56646b, 0x5a4236, 0x6b7466][Math.floor(seed * 1000) % 4], firm: 1.4 } : { m: concrete, skin: SKIN.formed, tint: side?.tint ?? 0x9a978f, firm: 1.6 };
  /** A spot on the deck, i rows from its beginning, o to the right of its middle. */
  const spot = (i, o) => { const a = rows[Math.floor(i)], b = rows[Math.ceil(i)], f = i - Math.floor(i); return [a.x + (b.x - a.x) * f - (a.u[1] + (b.u[1] - a.u[1]) * f) * o, a.z + (b.z - a.z) * f + (a.u[0] + (b.u[0] - a.u[0]) * f) * o]; };
  /** A piece along the road from i to j, from o0 to o1 across it at each of the two, its top so far below the asphalt. */
  const lay = (i, j, [a0, b0], [a1, b1], down, high, o) => {
    const [p, q, s, t] = [spot(i, a0), spot(j, a1), spot(i, b0), spot(j, b1)], long = Math.min(Math.hypot(q[0] - p[0], q[1] - p[1]), Math.hypot(t[0] - s[0], t[1] - s[1])), dx = (q[0] + t[0] - p[0] - s[0]) / 2, dz = (q[1] + t[1] - p[1] - s[1]) / 2, flat = Math.hypot(dx, dz), up = Math.atan2(at(j, 'y') - at(i, 'y'), flat), c = Math.cos(up), g = Math.sin(up) * (down + high / 2) / flat;
    k.one([(p[0] + q[0] + s[0] + t[0]) / 4 + dx * g, (at(i, 'y') + at(j, 'y')) / 2 - (down + high / 2) * c, (p[1] + q[1] + s[1] + t[1]) / 4 + dz * g], [long / c - 0.006, high, (b0 - a0 + b1 - a1) / 2 - 0.004], { q: spin(yaw(Math.atan2(-dz, dx)), about(0, 0, 1, up)), ...o });
  };
  for (let h = 0; h < 2 * n; h++) for (let j = 0; j < what.length; j++) { const [a, b] = [h / 2, (h + 1) / 2], side = (i) => [edge(i, cuts[j]), edge(i, cuts[j + 1])]; lay(a, b, side(a), side(b), 0, SLAB, { out: 2, skin: SKIN.road, style: what[j] === LINE.dash && h % 10 > 2 ? 0 : what[j], tint: tar, inner: SKIN.raw, innerTint: 0x9d9a92, firm: 1.5 }); } // a dash is three meters long, and then there are nine without
  const beams = Math.max(2, Math.round((W - 0.8) / 2.5));
  for (let i = 0; i < n; i++) {
    for (const h of [i, i + 0.5]) for (const f of [0, 1]) { const e = (x) => (f ? [at(x, 'r') - 0.34, at(x, 'r') - 0.02] : [0.02 - at(x, 'l'), 0.34 - at(x, 'l')]); lay(h, h + 0.5, e(h), e(h + 0.5), -0.86, 0.86, { m: concrete, skin: SKIN.formed, tint: 0xb3b0a7, firm: 1 }); }
    for (let j = 0; j < beams; j++) { const e = (x) => { const o = -rows[x].l + 0.75 + (rows[x].l + rows[x].r - 1.5) * j / (beams - 1); return [o - 0.21, o + 0.21]; }; lay(i, i + 1, e(i), e(i + 1), SLAB, deep, paint); }
  }
  for (const { i, wall, at: legs } of on) {
    const { x, z, u: [ux, uz], l, r, y } = rows[i], q = yaw(Math.atan2(-ux, -uz)), w = l + r, thick = wall ? 0.9 : legs.length > 1 ? 1.1 : 1.5, slope = Math.abs(rows[Math.min(n, i + 1)].y - rows[Math.max(0, i - 1)].y) / (Math.min(n, i + 1) - Math.max(0, i - 1)) / STEP, by = wall ? (i ? -1 : 1) * thick / 2 : 0, top = y - SLAB - deep * Math.sqrt(1 + slope * slope) - slope * thick / 2 - (wall ? slope * thick / 2 : 0) - 0.004, mid = (r - l) / 2;
    const put = (o, long, up, high, more) => k.one([x + ux * by - uz * o, up, z + uz * by + ux * o], [long - 0.004, high, thick], { q, m: concrete, skin: SKIN.formed, tint: 0xa8a59c, tie: true, ...more });
    if (wall) { // down to the ground, and a good deal into it
      const n0 = Math.max(2, Math.round(w / 2.3)), n1 = Math.max(1, Math.round(top / 1.3));
      for (let a = 0; a < n0; a++) for (let b = 0; b < n1; b++) put(mid + w * ((a + 0.5) / n0 - 0.5), w / n0, top * (b + 0.5) / n1, top / n1 - 0.002, { firm: 2 });
      continue;
    }
    const cap = Math.min(legs.length > 1 ? 1 : 1.35, 0.4 * top), n0 = Math.max(3, 2 * Math.round((w - 0.6) / 3.2) + 1); // the beam that carries the girders
    for (let a = 0; a < n0; a++) put(mid + (w - 0.6) * ((a + 0.5) / n0 - 0.5), (w - 0.6) / n0, top - cap / 2, cap, { firm: 4 });
    for (const [a, b, r1] of legs) { const m = Math.max(1, Math.round((top - cap) / 1.35)); k.drums([a, b], Array.from({ length: m + 1 }, (_, e) => [r1, (top - cap) * e / m]), { m: concrete, skin: SKIN.formed, tint: 0xa8a59c, firm: 2 }); }
  }
}

/** What to tell blocks.js for a surface that has this color in the picture, linear: it makes everything a bit darker, and reads colors in a way of its own. */
export const tinted = (c) => c.reduce((all, v) => { const to = clamp(v / 0.8, 0.002, 0.95); let x = Math.sqrt(to); for (let k = 0; k < 6; k++) x -= (0.3 * x * x + 0.7 * x ** 3 - to) / (0.6 * x + 2.1 * x * x); return all * 256 + Math.round(255 * clamp(x, 0, 1)); }, 0);

/** Which bridges there are around: the lists come a square at a time. */
export class Spans {
  #squares = new Map(); // "row,col" -> the roads there that are bridges, or a promise of them

  /** ask(row, col): resolves to the roads of that square that are bridges. */
  constructor(ask) { this.ask = ask; }

  /** The sections within so many meters of a spot. What could not be asked is missing, and is asked again next time. */
  async near(lat, lon, far = 420) {
    const dy = far / NORTH, dx = far / east(lat), all = [];
    for (let r = Math.floor((lat - dy) * SQUARES); r <= Math.floor((lat + dy) * SQUARES); r++) for (let c = Math.floor((lon - dx) * SQUARES); c <= Math.floor((lon + dx) * SQUARES); c++) {
      const key = `${r},${c}`;
      if (!this.#squares.has(key)) this.#squares.set(key, this.ask(r, c).catch(() => { this.#squares.delete(key); return []; }));
      all.push(this.#squares.get(key));
    }
    const ways = (await Promise.all(all)).flat();
    if (this.#squares.size > 40) for (const key of [...this.#squares.keys()].slice(0, 15)) this.#squares.delete(key);
    return sections(ways).filter((s) => Math.hypot((s.lat - lat) * NORTH, (s.lon - lon) * east(lat)) < far + 25);
  }
}
