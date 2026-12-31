// A post is cut into pieces, or it could not buckle. What one sees must not show where: at its end each piece bends over to the one that goes on there (bow() in blocks.js). Here is found out which one that is.
import { MADE } from './kit.js';
import { long } from './tough.js';

const NEAR = 0.07; // so far apart may the ends of two that belong together be, in meters

/** look: sixteen numbers per piece as in blocks.js, with where it stands as long as it is whole. Gives four numbers per piece: which one goes on at its far end and at its near one (counted from 1, 0: none), along which of its axes, and how far from its end it begins to bend (0: it goes on nowhere); or null if none of them does. */
export function kin(look) {
  const n = look.length / 16, ends = new Map(), cell = (p) => p.map((v) => Math.floor(v / (2 * NEAR))), all = [];
  for (let i = 0; i < n; i++) {
    const o = 16 * i;
    if (look[o + 3] !== MADE.steel) continue;
    const l = long({ s: look.subarray(o, o + 3), q: look.subarray(o + 8, o + 12) });
    if (!l) continue;
    const h = look[o + l.k] / 2, mid = look.subarray(o + 4, o + 7);
    for (const side of [1, -1]) {
      const e = { i, l, side, at: l.way.map((v, k) => mid[k] + side * h * v) }, key = cell(e.at).join();
      all.push(e);
      if (ends.has(key)) ends.get(key).push(e); else ends.set(key, [e]);
    }
  }
  let out = null;
  for (const e of all) {
    const [x, y, z] = cell(e.at);
    let best = null, least = NEAR;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const f of ends.get(`${x + a},${y + b},${z + c}`) ?? []) {
      if (f.i === e.i) continue;
      const d = Math.hypot(f.at[0] - e.at[0], f.at[1] - e.at[1], f.at[2] - e.at[2]), t = e.side * f.side * (e.l.way[0] * f.l.way[0] + e.l.way[1] * f.l.way[1] + e.l.way[2] * f.l.way[2]); // it goes on straight ahead
      if (d < least && t < -0.94 && Math.min(e.l.thick, f.l.thick) > 0.5 * Math.max(e.l.thick, f.l.thick)) { least = d; best = f; }
    }
    if (!best) continue;
    out ??= new Float32Array(4 * n);
    out[4 * e.i + (e.side > 0 ? 0 : 1)] = best.i + 1;
    out[4 * e.i + 2] = e.l.k;
    out[4 * e.i + 3] = Math.min(0.48 * look[16 * e.i + e.l.k], 1.2 * e.l.thick + 0.12);
  }
  return out;
}

/** The same for other places: to[i]: where number i is now, or -1 if it is gone. n: how many there are now. */
export function moved(kin, to, n) {
  const out = new Float32Array(4 * n);
  for (let i = 0; i < to.length; i++) {
    if (to[i] < 0 || !kin[4 * i + 3]) continue;
    for (const k of [0, 1]) { const j = kin[4 * i + k] - 1; out[4 * to[i] + k] = j < 0 || to[j] < 0 ? 0 : to[j] + 1; }
    out[4 * to[i] + 2] = kin[4 * i + 2];
    out[4 * to[i] + 3] = kin[4 * i + 3];
  }
  return out;
}
