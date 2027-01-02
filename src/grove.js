// The trees around a place that gets smashed. The laser scan knows where they stand (canopy.js), here they are fitted to Google's picture of the place: every one of ours takes the place of a waxy one there
// and is as high as that. Numbers in, numbers out; wreck.js plants them.
import { KINDS } from './canopy.js';
import { SEEN, fitting } from './grow.js';
import { beside, within } from './real.js';
import { rest } from './slices.js';
import { above, gain, patch, surfaces } from './yard.js';

export const REACH = 60, MOST = 96; // meters around a house, and so many trees at once
export const RIM = 3.4; // meters: so far around a crown of the scan Google's wax may still belong to it
const ROOM = 4; // and an extension reaches so far out of an outline at most
const EDGE = [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8], [0.6, 0.6], [-0.6, 0.6], [0.6, -0.6], [-0.6, -0.6]]; // the wax reaches a bit into the next cell
const SPOTS = [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]], between = (v, a, b) => Math.max(a, Math.min(b, v)), luck = (x, z, n = 0) => { const v = Math.sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453; return v - Math.floor(v); };

/** Trees of the scan, moved to where Google's picture has them, the closest to a spot of the frame first (far: how far away). The two lie a bit beside each other, all of it by the same step. trees: [{ x, z, h, r, base, kind (a number) }].
 *  raw(x, z): how high Google's picture is there, bare(x, z): the ground under it, null where nobody knows. */
export async function lined(trees, x, z, { raw, bare }) {
  const over = (u, v) => { const a = raw(u, v), b = a === null ? null : bare(u, v); return b === null ? null : a - b; };
  let best = -Infinity, dx = 0, dz = 0;
  for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
    const u = 0.7 * i, v = 0.7 * j;
    let sum = 0, n = 0;
    for (const t of trees) for (const [a, b] of SPOTS) { const h = over(t.x + u + a * t.r, t.z + v + b * t.r); if (h !== null) { sum += between(h / t.h, 0, 1.1); n++; } }
    const good = n ? sum / n - 0.006 * (u * u + v * v) : -Infinity;
    if (good > best) { best = good; dx = u; dz = v; }
    const r = rest(2);
    if (r) await r;
  }
  return trees.map((t) => ({ ...t, x: t.x + dx, z: t.z + dz, far: Math.hypot(t.x + dx - x, t.z + dz - z) })).sort((a, b) => a.far - b.far);
}

/** The ones that are really in the picture, each as Kit.tree wants it: { n, x, y, z, turn, wide, high, dye }, and h and r in meters. near: from lined(). house: see footprints. */
export async function plant(near, { raw, bare, house, reach = REACH, most = MOST }) {
  const over = (u, v) => { const a = raw(u, v), b = a === null ? null : bare(u, v); return b === null ? null : a - b; }, out = [];
  for (const t of near) {
    if (out.length >= most || t.far > reach) break;
    const r0 = rest(2);
    if (r0) await r0;
    let { x: px, z: pz } = t;
    const green = (u, v) => { const y = over(u, v); return y > 1.6 * t.h + 2 ? 0 : y; }; // so much higher than it is a wall, and not its crown
    const leaves = (x, z) => SPOTS.reduce((n, [c, d]) => n + ((green(x + 0.6 * c * t.r, z + 0.6 * d * t.r) ?? 0) > Math.max(1.2, 0.3 * t.h)), 0), slim = t.r < 2.6, far = slim ? 1.5 : leaves(px, pz) < 4 ? 3 : 0; // under how much of its crown there is one in the picture
    if (far) { // a slim one stands right under its tip, and another one that is not where the lists have it a step beside that
      let good = -Infinity, u = 0, v = 0;
      for (let b = -far; b <= far; b += far / 3) for (let a = -far; a <= far; a += far / 3) { const m = SPOTS.reduce((s, [c, d]) => s + Math.min(1.1 * t.h, green(px + a + 0.6 * c * t.r, pz + b + 0.6 * d * t.r) ?? -9), 0) / 5 - 0.5 * Math.hypot(a, b); if (m > good) { good = m; u = a; v = b; } }
      px += u;
      pz += v;
      if (!slim && (leaves(px, pz) < 3 || [...out, ...near].some((o) => o !== t && Math.hypot(o.x - px, o.z - pz) < 1.1 * Math.max(o.r, t.r)))) continue; // it is not there anymore, only the ones next to it
    }
    const y = bare(px, pz);
    if (y === null || house.is(px, pz, 0.3) || out.some((o) => Math.hypot(o.x - px, o.z - pz) < 0.8)) continue; // it is a part of a house, or stands there already
    const crown = SPOTS.map(([a, b]) => green(px + 0.7 * a * t.r, pz + 0.7 * b * t.r) ?? 0), top = Math.max(...crown), least = Math.max(1.8, 0.45 * t.h);
    if (crown.filter((y) => y > least).length < 3) continue; // it is not there anymore, or it was the edge of a wall: that is high on one side only
    const h = between(top, 0.75 * t.h, 1.35 * t.h), r = between(t.r, 0.12 * h, 0.75 * h);
    out.push({ ...fitting({ kind: KINDS[t.kind], h, r }, luck(px, pz)), x: px, y, z: pz, turn: 2 * Math.PI * luck(px, pz, 1), dye: SEEN, h, r });
  }
  return out;
}

/** A list in order, for its middle and the like: of a long one every second, third, ... is enough. Under the roof of a mall there are a million cells. */
const some = (list, of = (v) => v) => { const k = Math.ceil(list.length / 6000) || 1, a = new Float32Array(Math.ceil(list.length / k)); for (let i = 0; i < a.length; i++) a[i] = of(list[i * k]); return a.sort(); };

/** Where the houses in Google's picture really stand: the lists lie a bit beside them, and do not know every extension. A house is what is inside of an outline, and next to it everything that lies on something flat: a roof is
 *  flat, and wax is not. A shed that is on no list counts, too. land: { raw, bare, x, z, half }, see wreck.js, homes: outlines, trees: from lined(). Gives { is(x, z, room), top(x, z, room): how high it is there, or null }. */
export async function footprints({ raw, bare, x: x0, z: z0, half }, homes, trees = []) {
  const n = Math.sqrt(raw.length), cell = 2 * half / n, mask = new Uint8Array(n * n), WIDE = Math.round(1.5 / cell), SMALL = Math.round(1 / cell), col = (v, m) => Math.max(WIDE, Math.min(n - 1 - WIDE, Math.floor((v - m + half) / cell)));
  const tips = new Uint8Array(n * n); // the tops of the crowns: they are flat as well
  const straight = (x, z, R) => { const at = (u, v) => raw[(n - 1 - col(v, z0)) * n + col(u, x0)]; for (let k = 0; k < 12; k++) { const a = Math.cos(k * Math.PI / 12) * R, b = Math.sin(k * Math.PI / 12) * R, [l, m, c, p, q] = [-1, -0.5, 0, 0.5, 1].map((t) => at(x + t * a, z + t * b)); if (c > 0 && Math.abs(l + q - 2 * c) < 0.3 && Math.abs(m + p - 2 * c) < 0.25 && Math.abs(l + c - 2 * m) < 0.25) return true; } return false; };
  for (const { x, z, r } of trees) {
    if (homes.some((out) => within(out, x, z) || beside(out, x, z) < ROOM) && straight(x, z, Math.max(2, 0.8 * r))) continue; // but a crown has no straight lines: the laser takes the corner of a house, a porch or its columns for a tree now and then
    const R = 0.55 * r; for (let j = col(z - R, z0); j <= col(z + R, z0); j++) for (let i = col(x - R, x0); i <= col(x + R, x0); i++) if (Math.hypot(x0 - half + (i + 0.5) * cell - x, z0 - half + (j + 0.5) * cell - z) < R) tips[(n - 1 - j) * n + i] = 1;
  }
  const lies = (o, R, floor, [h, a, b]) => { for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) { const q = o + v * n + u; if (raw[q] > floor && Math.abs(raw[q] - h - a * u - b * v) < 0.3) mask[q] = 2; } };
  const over = async (x1, z1, x2, z2, step, f) => { let k = 0; for (let j = col(z1, z0); j <= col(z2, z0); j += step) for (let i = col(x1, x0); i <= col(x2, x0); i += step) { if (k++ % 64 === 0) { const r = rest(2); if (r) await r; } f((n - 1 - j) * n + i, x0 - half + (i + 0.5) * cell, z0 - half + (j + 0.5) * cell, i, j); } };
  for (const out of homes) {
    const X = out.map((p) => p[0]), Z = out.map((p) => p[1]), inside = [], next = [], low = [];
    await over(Math.min(...X) - ROOM, Math.min(...Z) - ROOM, Math.max(...X) + ROOM, Math.max(...Z) + ROOM, 1, (o, x, z, i, j) => {
      const own = within(out, x, z);
      if (own && raw[o] > 0) inside.push(o);
      if (!own && bare[o] > 0) low.push(bare[o]);
      if (i % 2 && j % 2 && raw[o] > 0 && (own || beside(out, x, z) < ROOM)) next.push([o]);
    });
    if (inside.length < 40) continue;
    const high = some(inside, (o) => raw[o]), ridge = high[Math.floor(0.85 * high.length)] + 1.2, ground = some(low), floor = (low.length ? ground[ground.length >> 1] : high[0]) + 1.8;
    for (const [k, o] of inside.entries()) { if (k % 2048 === 2047) { const r = rest(2); if (r) await r; } if (!mask[o] && raw[o] > floor && raw[o] < ridge) mask[o] = 1; }
    for (const [k, [o]] of next.entries()) {
      if (k % 32 === 0) { const r = rest(2); if (r) await r; }
      const p = raw[o] > floor && raw[o] < ridge && !tips[o] && plane(raw, n, o, SMALL, 0.14, cell);
      if (p) lies(o, SMALL, floor, p);
    }
  }
  for (const t of trees) await over(t.x - t.r - RIM, t.z - t.r - RIM, t.x + t.r + RIM, t.z + t.r + RIM, 2, (o) => {
    const p = bare[o] > 0 && raw[o] > bare[o] + 1.8 && !tips[o] && plane(raw, n, o, WIDE, 0.16, 0.8 * cell);
    if (p) lies(o, WIDE, bare[o] + 1.5, p);
  });
  const top = (x, z, room = 0) => { let h = 0, sure = 0; for (let j = col(z - room, z0); j <= col(z + room, z0); j++) for (let i = col(x - room, x0); i <= col(x + room, x0); i++) { const o = (n - 1 - j) * n + i; if (mask[o]) h = Math.max(h, raw[o]); if (mask[o] > 1) sure = Math.max(sure, raw[o]); } return h ? (sure || h) - 5000 : null; }; // inside of an outline wax may lie on the roof
  return { mask, top, is: (x, z, room) => top(x, z, room) !== null };
}

/** The plane through a piece of a picture of heights, R cells to every side of a cell: [height in the middle, more per cell to the right, more per cell down], or null where it is not flat (off: how much it may be beside it, in meters) or steeper
 *  than that per cell. In a street near Denver a piece of 2.25 m was flat for two of three spots on a roof, and for one of a hundred on a waxy tree. */
export function plane(px, n, o, R, off, steep) {
  const h0 = px[o], m = (2 * R + 1) ** 2, uu = m * R * (R + 1) / 3;
  if (Math.abs(px[o - R * n - R] + px[o + R * n + R] - 2 * h0) > 8 * off || Math.abs(px[o - R * n + R] + px[o + R * n - R] - 2 * h0) > 8 * off) return null; // most of the wax ends here
  let sh = 0, uh = 0, vh = 0, hh = 0;
  for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) { const q = px[o + v * n + u], h = q - h0; if (!(q > 0) || h > 3 || h < -3) return null; sh += h; uh += u * h; vh += v * h; hh += h * h; }
  const a = uh / uu, b = vh / uu;
  return Math.hypot(a, b) < steep && Math.sqrt(Math.max(0, hh - sh * sh / m - a * uh - b * vh) / m) < off ? [h0 + sh / m, a, b] : null;
}

/** Trees on a deck, or on the roof of a garage: the maps only know the street down there. Around those it is flat, far over that, and nowhere as low as the street. raw: heights, n in a row, at(x, z): which of them is at a spot, or -1. ground: how high it
 *  is there by the maps. Gives how high the deck is, or null for a tree that stands on the ground like all the others. */
export function deck(raw, n, at, { x, z, r }, ground) {
  const flat = [];
  let all = 0, low = 0;
  for (const far of [r + 0.8, r + 2, r + 3.2]) for (let k = 0; k < 16; k++) {
    const a = k * Math.PI / 8 + far, o = at(x + far * Math.cos(a), z + far * Math.sin(a)), h = o < 0 ? 0 : raw[o];
    if (!(h > 0)) continue;
    all++;
    if (h < ground + 1.5) low++; else if (h > ground + 2.5) { const p = plane(raw, n, o, 3, 0.12, 0.06); if (p) flat.push(p[0]); }
  }
  if (all < 24 || low > 0.1 * all || flat.length < 6) return null;
  flat.sort((a, b) => a - b);
  const i = flat.findIndex((h, k) => flat[k + 5] < h + 0.6); // the lowest height where several of them are together
  return i < 0 ? null : flat[i + 2];
}

/** Where Google's picture has to go: under the crowns, and around them as far as the same wax goes on. cells: from Gap.rounds. house: see footprints. Gives the columns for Gap.column, each from what height on: down into the ground, or next to
 *  a house from a meter above its roof. foreign(x, z): what is closer to a tree that stays Google's stays with it. most(x, z): what is higher than that is no tree, but a wall nobody has on a list. */
export async function holes(cells, { raw, bare, house, foreign = () => false, most = () => Infinity, own = false }) { // own: this map has a ground of its own under its trees, and that stays
  const list = [], at = new Map(cells.map((c) => [`${c.i},${c.k}`, c])), queue = cells.filter((c) => c.far < 0.7), known = new Set(queue);
  for (let q = 0; q < queue.length; q++) {
    if (q % 16 === 0) { const r = rest(2); if (r) await r; }
    if (queue[q].far > 0.3 && foreign(queue[q].x, queue[q].z)) continue;
    if (queue[q].far > 0.7 && house.top(queue[q].x, queue[q].z, Math.min(RIM, queue[q].far + 0.4)) !== null) continue; // a bush that has grown together with a wall: behind it Google has none, and one would look into the house
    const { i, k, x, z, far } = queue[q], high = Math.max(...EDGE.map(([a, b]) => raw(x + a, z + b) ?? -Infinity)), y = bare(x, z), h = raw(x, z), roof = house.top(x, z, 1.05); // half a cell and the soft rim of the hole: the wall next to it stays whole
    if (high > most(x, z)) continue;
    if (roof !== null) { if (far < 0.7 && high > roof + 1.2) list.push(i, k, 255, roof + 1); } else if (y !== null && h !== null && (far < 0.7 || high > y + 0.45)) list.push(i, k, 255, own ? y + 0.35 : Math.min(y, h) - 0.6);
    if (far > 0.7 && !(roof === null && y !== null && h > y + 0.45)) continue; // the wax ends here
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = at.get(`${i + a},${k + b}`); if (c && !known.has(c)) { known.add(c); queue.push(c); } }
  }
  return list;
}

/** Which spots are closer to the crown of one of the others than to one of ours. */
export const between2 = (ours, others) => (x, z) => { const near = (l) => l.reduce((m, t) => Math.min(m, Math.hypot(t.x - x, t.z - z) - t.r), Infinity); return near(others) < near(ours); };

/** Where a hole ends and Google's trees go on, their crowns hang in the air, with nothing under them. This finds those places, meter by meter. cells: [x, z] of the corners of what is gone, closed(x, z): is there no crown, but a house, or nothing? Gives a list of
 *  { x, z: the middle of the cell that is still there, at: [x0, z0, x1, z1]: the line between the two, low: the ground there, high: how high the crowns are }. */
export function rim(cells, { raw, bare }, closed = () => false) {
  const gone = new Set(cells.map(([x, z]) => `${x},${z}`)), out = [];
  for (const [x, z] of cells) for (const [u, v, at] of [[1, 0, [x + 1, z, x + 1, z + 1]], [-1, 0, [x, z + 1, x, z]], [0, 1, [x + 1, z + 1, x, z + 1]], [0, -1, [x, z, x + 1, z]]]) {
    const a = x + u + 0.5, b = z + v + 0.5;
    if (gone.has(`${x + u},${z + v}`) || closed(a, b)) continue;
    const low = bare(a, b) ?? bare(x + 0.5, z + 0.5), high = Math.max(...[[0, 0], [0.35, 0.35], [-0.35, 0.35], [0.35, -0.35], [-0.35, -0.35]].map(([p, q]) => raw(a + p, b + q) ?? -Infinity));
    if (low !== null && high > low + 2) out.push({ x: a, z: b, at, out: [u, v], low, high });
  }
  const ends = new Map(), key = (x, z) => `${x},${z}`; // a meter of it alone would be a pole
  for (const e of out) for (const k of [key(e.at[0], e.at[1]), key(e.at[2], e.at[3])]) ends.set(k, [...(ends.get(k) ?? []), e]);
  const seen = new Set();
  return out.flatMap((e) => {
    if (seen.has(e)) return [];
    const run = [e];
    seen.add(e);
    for (const x of run) for (const k of [key(x.at[0], x.at[1]), key(x.at[2], x.at[3])]) for (const y of ends.get(k)) if (!seen.has(y)) { seen.add(y); run.push(y); }
    return run.length < 5 ? [] : run;
  });
}

const LEVELS = 6, _wave = (x, z, k) => { const v = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return v - Math.floor(v) - 0.5; };
/** The wall of leaves that stands there, from the ground up into the crowns: uneven, and without a gap from one meter to the next. edges: from rim(), each with a dye for both of its ends. Gives { position, leaf: [dye, how far up] each, index }. */
export function hedge(edges) {
  const corners = new Map(), position = [], leaf = [], index = [];
  for (const { at: [a, b, c, d], out, low, high } of edges) for (const [x, z] of [[a, b], [c, d]]) { const k = `${x},${z}`, o = corners.get(k) ?? { low: Infinity, high: -Infinity, u: 0, v: 0 }; corners.set(k, { low: Math.min(o.low, low), high: Math.max(o.high, high), u: o.u + out[0], v: o.v + out[1] }); }
  for (const { at: [a, b, c, d], dye } of edges) {
    const first = position.length / 3;
    for (const [x, z, color] of [[a, b, dye[0]], [c, d, dye[1]]]) {
      const o = corners.get(`${x},${z}`), l = Math.hypot(o.u, o.v) || 1;
      for (let k = 0; k < LEVELS; k++) { // a bit behind the ragged end of the picture, and its foot deep enough for a crater
        const t = k / (LEVELS - 1), loose = 0.75 * Math.sin(Math.PI * Math.min(1, 0.15 + t));
        position.push(x + 0.45 * o.u / l + loose * _wave(x, z, k), o.low - 2.5 + t * (o.high + 0.1 - o.low + 2.5), z + 0.45 * o.v / l + loose * _wave(z, x, k + 9));
        leaf.push(color, Math.max(0, (t * (o.high - o.low + 2.5) - 2.5) / (o.high - o.low)));
      }
    }
    for (let k = 0; k < LEVELS - 1; k++) { const p = first + k, q = p + LEVELS; index.push(p, q, p + 1, p + 1, q, q + 1); }
  }
  return { position: new Float32Array(position), leaf: new Float32Array(leaf), index };
}

const STEEP = 1.2; // so much higher at most is the ground a meter on
/** The ground under them, where Google has none: a net over all the cells that are gone and one more around them. cells: [x, z] of their corners, a meter each. Gives { position, index, spots: [[x, z] of every corner] }. */
export async function bed(cells, { raw, bare, house = null }, under = 0) {
  const at = new Map(), spots = [], index = [], all = new Set(cells.map(([x, z]) => `${x},${z}`)), open = [...all];
  for (const k of open) { const [x, z] = k.split(',').map(Number); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) all.add(`${x + a},${z + b}`); }
  if (under) { // Google's crowns are hollow: next to the holes one looks below them
    let edge = [...all].map((k) => k.split(',').map(Number));
    for (let d = 0; d < under && edge.length; d++) {
      const next = [];
      for (const [x, z] of edge) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = `${x + a},${z + b}`;
        if (all.has(k)) continue;
        const y = bare(x + a + 0.5, z + b + 0.5), h = raw(x + a + 0.5, z + b + 0.5);
        if (y === null || h === null || h < y + 2 || house?.is(x + a + 0.5, z + b + 0.5, 0.6)) continue;
        all.add(k);
        next.push([x + a, z + b]);
      }
      edge = next;
      const r = rest(2); if (r) await r;
    }
  }
  const corner = (x, z) => { const k = `${x},${z}`; let i = at.get(k); if (i === undefined) { at.set(k, i = spots.length); spots.push([x, z]); } return i; };
  for (const k of all) { const [x, z] = k.split(',').map(Number), [a, b, c, d] = [corner(x, z), corner(x, z + 1), corner(x + 1, z), corner(x + 1, z + 1)]; index.push(a, b, c, c, b, d); }
  const high = new Float32Array(spots.length), low = (x, z) => { const y = bare(x, z), h = raw(x, z); return y !== null && h !== null && h < y + 0.45 ? h : y; }; // where Google shows the ground, ours lies right under it
  for (const [i, [x, z]] of spots.entries()) {
    let sum = 0, n = 0;
    for (const [a, b] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) { const y = low(x + a, z + b); if (y !== null) { sum += y; n++; } }
    high[i] = n ? sum / n : NaN;
    if (i % 32 === 0) { const r = rest(2); if (r) await r; }
  }
  for (let round = 0; round < 14 && high.some(Number.isNaN); round++) { // under a wall it goes on as it was next to it
    const was = high.slice();
    spots.forEach(([x, z], i) => { if (!Number.isNaN(was[i])) return; const near = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([a, b]) => was[at.get(`${x + a},${z + b}`)]).filter((v) => v !== undefined && !Number.isNaN(v)); if (near.length) high[i] = near.reduce((a, b) => a + b, 0) / near.length; });
  }
  const next = Int32Array.from(spots.flatMap(([x, z]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => at.get(`${x + a},${z + b}`) ?? -1)));
  for (let more = true, round = 0; more && round < 30; round++) { // and it climbs no wall: a porch nobody has on a list is no hill
    more = false;
    for (let i = 0; i < high.length; i++) for (let k = 4 * i; k < 4 * i + 4; k++) { const j = next[k]; if (j >= 0 && high[i] > high[j] + STEEP + 1e-3) { high[i] = high[j] + STEEP; more = true; } }
    const r = rest(2); if (r) await r;
  }
  const usual = high.find((v) => !Number.isNaN(v)) ?? 0, position = new Float32Array(3 * spots.length);
  spots.forEach(([x, z], i) => position.set([x, (Number.isNaN(high[i]) ? usual : high[i]) - 0.05, z], 3 * i));
  return { position, index, spots };
}

/** What lies there. The photo shows the crowns, so every spot gets the color of the closest ground next to them. home: a house there, with its first corner (corner) in the frame. trees: { x, z, r }. Gives { yard, cover } for the ground's material, see wreck.js, or null without a photo. */
export async function floor(spots, home, trees, reach = REACH, like = home) {
  const look = await above(home, reach + 12), [u, v] = home.corner, seen = [], k = like === home ? gain(home.b.scan, look) : like ? gain(like.b.scan, await above(like, 12)) : undefined;
  if (!look) return null;
  for (const [i, spot] of spots.entries()) {
    let [x, z] = spot;
    for (let k = 0; k < 6; k++) { // out of one crown, and maybe out of the next one
      const t = trees.reduce((a, b) => (Math.hypot(x - b.x, z - b.z) - b.r < (a ? Math.hypot(x - a.x, z - a.z) - a.r : 0.6) ? b : a), null);
      if (!t) break;
      const d = Math.hypot(x - t.x, z - t.z), a = d > 0.05 ? [(x - t.x) / d, (z - t.z) / d] : [Math.cos(i), Math.sin(i)];
      x = t.x + a[0] * (t.r + 0.9 + 0.8 * k);
      z = t.z + a[1] * (t.r + 0.9 + 0.8 * k);
    }
    seen.push(patch(look, x - u, z - v));
    if (i % 24 === 0) { const r = rest(2); if (r) await r; }
  }
  const LITTER = [0.098, 0.074, 0.045], all = surfaces(seen, k, like === home ? 0.5 : 1), yard = new Float32Array(3 * spots.length), cover = new Float32Array(2 * spots.length);
  spots.forEach(([x, z], i) => { let stem = 9, dark = 0; for (const t of trees) { const d = Math.hypot(x - t.x, z - t.z); stem = Math.min(stem, d - 0.05 * t.h); if (d < 1.15 * t.r) dark++; }
    if (!all[i]) return;
    const { rgb, grass } = all[i], old = like === home ? 0 : 0.45 * Math.min(2, dark); // in a forest lie old leaves
    yard.set(rgb.map((v, k) => v + (LITTER[k] - v) * old), 3 * i);
    cover.set([between(0.25 + 0.6 * stem, 0, 1), grass * (1 - old)], 2 * i); // around the trunk there is earth
  });
  return { yard, cover };
}
