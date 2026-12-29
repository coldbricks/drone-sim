// Cuts a model along the boxes the physics knows it by (THINGS in src/house.js), so that src/goods.js can move every piece with its box. Used by tools/goods.mjs.
import { THINGS } from '../src/house.js';
import { Kit, PIECES, SKIN, spin } from '../src/kit.js';

/** How much farther a model reaches than its boxes along x, y and z: a car has mirrors. */
const OVER = { car: [1.09, 1, 1] };

/** A direction as something sees it that is turned by q. */
const into = (q, v) => (q ? spin(spin([-q[0], -q[1], -q[2], q[3]], [...v, 0]), q).slice(0, 3) : v);
/** How far a box reaches from its middle along x, y and z. */
const reach = ({ s, q }) => (q ? [0, 1, 2].map((k) => { const e = [0, 0, 0]; e[k] = 1; return into(q, e).reduce((sum, v, i) => sum + Math.abs(v) * s[i] / 2, 0); }) : s.map((v) => v / 2));

/** Which box a spot belongs to: the one it lies in, or the closest one. */
const owner = (boxes, x, y, z, whole = false) => {
  let best = 0, near = Infinity;
  boxes.forEach(({ p, s, q, round }, i) => {
    if (round && !whole) return; // a wheel is a piece of its own, nothing around it belongs to it
    const d = into(q, [x - p[0], y - p[1], z - p[2]]).map((v, k) => Math.abs(v) - s[k] / 2), out = Math.hypot(...d.map((v) => Math.max(0, v))), far = out > 0 ? out : Math.max(...d);
    if (far < near) { near = far; best = i; }
  });
  return best;
};

/** Corners at the same spot get the same number. */
const spots = (position) => { const known = new Map(); return Array.from({ length: position.length / 3 }, (_, i) => { const k = [0, 1, 2].map((c) => Math.round(position[3 * i + c] * 2e4)).join(); if (!known.has(k)) known.set(k, known.size); return known.get(k); }); };

/** Which triangles hang together: one number per triangle. */
function shells(at, index) {
  const up = Array.from({ length: Math.max(...at) + 1 }, (_, i) => i), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < index.length; t += 3) { up[top(at[index[t]])] = top(at[index[t + 1]]); up[top(at[index[t + 1]])] = top(at[index[t + 2]]); }
  return Array.from({ length: index.length / 3 }, (_, t) => top(at[index[3 * t]]));
}

/** Splits edges in half as long as long(a, b, positions) says so, on both sides of them alike. only: in which triangles. from: out of which triangle each one came. */
function finer({ position, normal, uv, index }, long, only) {
  const p = [...position], n = [...normal], w = [...uv], mids = new Map(), at = (i, k) => p[3 * i + k];
  const mid = (a, b) => { const k = a < b ? `${a},${b}` : `${b},${a}`; if (!mids.has(k)) { mids.set(k, w.length / 2); for (let c = 0; c < 3; c++) { p.push((at(a, c) + at(b, c)) / 2); n.push((n[3 * a + c] + n[3 * b + c]) / 2); } for (let c = 0; c < 2; c++) w.push((w[2 * a + c] + w[2 * b + c]) / 2); } return mids.get(k); };
  const out = [], from = [];
  for (let t = 0; t < index.length; t += 3) {
    const open = [[index[t], index[t + 1], index[t + 2], 0]];
    while (open.length) {
      const [a, b, c, deep] = open.pop(), far = only(t / 3) && deep < 16 ? [[a, b, c], [b, c, a], [c, a, b]].filter(([x, y]) => long(x, y, p)) : [];
      if (!far.length) { out.push(a, b, c); from.push(t / 3); continue; }
      const length = ([x, y]) => Math.hypot(at(x, 0) - at(y, 0), at(x, 1) - at(y, 1), at(x, 2) - at(y, 2)), [x, y, z] = far.reduce((m, e) => (length(e) > length(m) + 1e-6 ? e : m)), m = mid(x, y); // the longest one first: both sides of an edge end up with the same corners on it
      open.push([x, m, z, deep + 1], [m, y, z, deep + 1]);
    }
  }
  return { position: p, normal: n, uv: w, index: out, from };
}

/** The edges only one triangle has, one after the other: the rims of the holes in a piece. index: with the numbers from spots(). */
function rims(index) {
  const edges = new Map(), out = [];
  for (let t = 0; t < index.length; t += 3) for (let j = 0; j < 3; j++) { const a = index[t + j], b = index[t + (j + 1) % 3]; if (a !== b) edges.set(`${a},${b}`, [a, b]); }
  const next = new Map();
  for (const [a, b] of edges.values()) if (!edges.has(`${b},${a}`)) next.set(a, [...(next.get(a) ?? []), b]);
  for (const from of next.keys()) while (next.get(from).length) {
    const rim = [from];
    for (let at = next.get(from).pop(); at !== from && at !== undefined; at = next.get(at)?.pop()) rim.push(at);
    if (rim.length > 2) out.push(rim);
  }
  return out;
}

/** Cuts a model along boxes. What is a piece of its own and lies in one of them for the most part, like a cushion, stays whole.
 *  Where a piece is open it gets a lid: there one sees what it is filled with (part + PIECES). It is made to fill the same room as they do. position, normal, uv, index: plain numbers.
 *  Gives back the same, with every corner seen from the middle of its box, and `part`: which box that is. */
export function cut({ position, normal, uv, index }, boxes) {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity], from = [...low], to = [...high];
  for (let i = 0; i < position.length; i++) { const k = i % 3; low[k] = Math.min(low[k], position[i]); high[k] = Math.max(high[k], position[i]); }
  for (const b of boxes) { const r = reach(b); for (let k = 0; k < 3; k++) { from[k] = Math.min(from[k], b.p[k] - r[k]); to[k] = Math.max(to[k], b.p[k] + r[k]); } }
  (boxes.over ?? []).forEach((o, k) => { const m = (from[k] + to[k]) / 2, r = (to[k] - from[k]) / 2 * o; from[k] = m - r; to[k] = m + r; });
  const scale = low.map((v, k) => (to[k] - from[k]) / Math.max(1e-6, high[k] - v)), at = (v, k) => from[k] + (position[3 * v + k] - low[k]) * scale[k];
  const out = { position: [], normal: [], uv: [], part: [], index: [] }, known = new Map(), pieces = [], where = new Map();
  const owners = (whole) => Array.from({ length: index.length / 3 }, (_, t) => owner(boxes, ...[0, 1, 2].map((k) => (at(index[3 * t], k) + at(index[3 * t + 1], k) + at(index[3 * t + 2], k)) / 3), whole));
  let spot = spots(position), shell = shells(spot, index), own = owners(true);
  const votes = new Map(), all = new Map(), room = new Map();
  shell.forEach((s, t) => {
    const v = votes.get(s) ?? votes.set(s, boxes.map(() => 0)).get(s), r = room.get(s) ?? room.set(s, [[9, 9, 9], [-9, -9, -9]]).get(s);
    v[own[t]]++;
    for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) { const x = at(index[3 * t + j], k); r[0][k] = Math.min(r[0][k], x); r[1][k] = Math.max(r[1][k], x); }
  });
  for (const [s, v] of votes) { const b = v.indexOf(Math.max(...v)), { p, nail } = boxes[b], r = reach(boxes[b]), [lo, hi] = room.get(s), more = nail ? 0.25 : 0.08; if ([0, 1, 2].every((k) => lo[k] > p[k] - r[k] - more && hi[k] < p[k] + r[k] + more)) all.set(s, b); } // what only lies there, like a duvet, may hang over
  if (shell.some((s) => !all.has(s))) { // these break: what lies across the border between two boxes is cut finely first
    const fine = Math.max(0.1, ...to.map((v, k) => (v - from[k]) / 30)), whose = (i, p) => owner(boxes, ...[0, 1, 2].map((k) => from[k] + (p[3 * i + k] - low[k]) * scale[k])), kept = shell.map((s) => all.get(s) ?? -1);
    ({ position, normal, uv, index, from: own } = finer({ position, normal, uv, index }, (a, b, p) => { // when it runs through more than one box, also in between
      if (Math.hypot(...scale.map((s, k) => s * (p[3 * a + k] - p[3 * b + k]))) < fine) return false;
      const [u, v] = a < b ? [a, b] : [b, a], first = whose(u, p);
      return [0.25, 0.5, 0.75, 1].some((t) => owner(boxes, ...[0, 1, 2].map((k) => from[k] + (p[3 * u + k] * (1 - t) + p[3 * v + k] * t - low[k]) * scale[k])) !== first);
    }, (t) => kept[t] < 0));
    const was = own;
    spot = spots(position);
    own = owners().map((o, t) => (kept[was[t]] < 0 ? o : kept[was[t]]));
  } else own = shell.map((s) => all.get(s));
  for (let t = 0; t < index.length; t += 3) {
    const part = own[t / 3];
    for (let j = 0; j < 3; j++) {
      const v = index[t + j], key = v * 64 + part;
      let n = known.get(key);
      if (n === undefined) {
        known.set(key, n = out.part.length);
        const w = [0, 1, 2].map((k) => normal[3 * v + k] / scale[k]), l = Math.hypot(...w) || 1;
        const { p, q } = boxes[part];
        out.position.push(...into(q, [0, 1, 2].map((k) => at(v, k) - p[k])));
        out.normal.push(...into(q, w.map((x) => x / l)));
        out.uv.push(uv[2 * v], uv[2 * v + 1]);
        out.part.push(part);
      }
      out.index.push(n);
      (pieces[part] ??= []).push(spot[v]);
      where.set(spot[v], v);
    }
  }
  const meant = new Set(rims(index.map((v) => spot[v])).flatMap((rim) => rim.map((a, i) => `${a},${rim[(i + 1) % rim.length]}`))); // it was open there from the start, like a bathtub
  pieces.forEach((list, part) => {
    for (const rim of rims(list)) {
      if (boxes[part].skin !== SKIN.carpet && rim.filter((a, i) => meant.has(`${a},${rim[(i + 1) % rim.length]}`)).length > rim.length / 2) continue; // but there is foam in every cushion
      const p = rim.map((s) => into(boxes[part].q, [0, 1, 2].map((k) => at(where.get(s), k) - boxes[part].p[k]))), mid = [0, 1, 2].map((k) => p.reduce((sum, a) => sum + a[k], 0) / p.length), n = [0, 0, 0], first = out.part.length;
      p.forEach((a, i) => { const b = p[(i + 1) % p.length]; for (let k = 0; k < 3; k++) n[k] -= (a[(k + 1) % 3] - b[(k + 1) % 3]) * (a[(k + 2) % 3] + b[(k + 2) % 3]); });
      const l = Math.hypot(...n) || 1, wide = p.reduce((sum, a) => sum + Math.hypot(...a.map((v, k) => v - mid[k])), 0) / p.length;
      const skin = [0, 1, 2].map((k) => rim.reduce((sum, s) => sum + normal[3 * where.get(s) + k] / scale[k], 0)), flat = into(boxes[part].q, skin).reduce((sum, v, k) => sum + v * n[k], 0) / l / (Math.hypot(...skin) || 1) < -0.6, bulge = boxes[part].skin === SKIN.carpet;
      n.forEach((v, k) => { mid[k] += (flat || bulge ? 1 : -1) * v / l * Math.min(flat ? 0.012 : 0.05, 0.3 * wide, 0.3 * Math.min(...boxes[part].s)); }); // foam swells out, the rest is a little hollow. A patch of thin skin gets its back that way, and it never lies in the surface
      for (const a of [mid, ...p]) { out.position.push(...a); out.normal.push(...n.map((v) => v / l)); out.uv.push(0, 0); out.part.push(part + PIECES); }
      p.forEach((_, i) => out.index.push(first, first + 1 + (i + 1) % p.length, first + 1 + i));
    }
  });
  return out;
}

export const boxesOf = (what) => { const k = new Kit(); if (THINGS[what]) THINGS[what](k, () => 0.5); else k[what](); return Object.assign(k.list.filter((b) => !b.style || b.style < PIECES || what === 'car'), { over: OVER[what] }); }; // a car is not furniture
