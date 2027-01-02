// A hospital is not as high all over, and neither is a school: the lists only know one height for all of it, but the laser saw every roof. This sorts what it saw into parts that are so many
// storeys high each, every one of them on top of a lower one. What is smaller than that stands on a roof as a box, see humps() in shells.js, and a pitched roof has no parts at all.

import { rows } from './real.js';

const LEAST = 42, NARROW = 4.2; // square meters, and how wide a part is at least, in meters

const median = (l) => { const s = l.toSorted((a, b) => a - b); return s[s.length >> 1]; };
const areaOf = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;

/** What is left of an outline between u0 and u1, v0 and v1. */
function cut(list, [u0, v0, u1, v1]) {
  for (const [k, at, way] of [[0, u0, 1], [0, u1, -1], [1, v0, 1], [1, v1, -1]]) {
    const out = [];
    list.forEach((a, i) => {
      const b = list[(i + 1) % list.length], da = way * (a[k] - at), db = way * (b[k] - at);
      if (da >= 0) out.push(a);
      if (da * db < 0) { const t = da / (da - db), q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; q[k] = at; out.push(q); }
    });
    list = out;
    if (list.length < 3) return [];
  }
  return list;
}

/** Outlines that lie side by side, as one each: what two of them have in common is gone. Gives loops. The ones that go around the other way are holes. */
export function joined(list) {
  const name = (q) => `${Math.round(q[0] * 500)},${Math.round(q[1] * 500)}`, dots = list.flat(), edges = new Map(), from = new Map();
  for (const p of list) p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d);
    if (l < 2e-3) return;
    const on = dots.map((q) => [((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]) / l, Math.abs((q[0] - a[0]) * d[1] - (q[1] - a[1]) * d[0]) / l, q]).filter(([t, off]) => off < 2e-3 && t > 2e-3 && t < l - 2e-3).sort((x, y) => x[0] - y[0]).map((q) => q[2]); // the corners of others on its way
    let last = a;
    for (const q of [...on, b]) { const [x, y] = [name(last), name(q)]; if (x !== y && !edges.delete(`${y} ${x}`)) edges.set(`${x} ${y}`, [last, q, x, y]); last = q; }
  });
  for (const e of edges.values()) if (from.has(e[2])) from.get(e[2]).push(e); else from.set(e[2], [e]);
  const loops = [];
  for (const first of edges.values()) {
    if (first.used) continue;
    const loop = [];
    let e = first;
    while (e && !e.used) {
      e.used = true;
      loop.push(e[0]);
      const way = Math.atan2(e[1][1] - e[0][1], e[1][0] - e[0][0]), turn = (o) => { const t = Math.atan2(o[1][1] - o[0][1], o[1][0] - o[0][0]) - way; return ((t + 3 * Math.PI) % (2 * Math.PI)); };
      e = (from.get(e[3]) ?? []).filter((o) => !o.used).sort((x, y) => turn(x) - turn(y))[0]; // where two only touch at a corner, each of them goes on by itself
    }
    const plain = loop.filter((b, i) => { const a = loop.at(i - 1), c = loop[(i + 1) % loop.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); return l < 1e-3 || Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / l > 0.01 || (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < 0; });
    if (plain.length > 2) loops.push(plain);
  }
  return loops;
}

/** Does an outline run across itself somewhere? */
export function crossed(p) {
  const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  return p.some((a, i) => { const b = p[(i + 1) % p.length]; return p.some((c, j) => { const d = p[(j + 1) % p.length]; return j > i + 1 && (j + 1) % p.length !== i && side(a, b, c) * side(a, b, d) < -1e-6 && side(c, d, a) * side(c, d, b) < -1e-6; }); });
}

/** Boxes that cover a field of ones, side by side, the one that gains most first: [i0, j0, i1, j1], cells from and to. counts: which cells are worth something, the others only may be in there. */
function boxes(F, counts, W, D, least, narrow, most = 16) {
  const left = F.slice(), out = [], sum = new Int32Array((W + 1) * (D + 1)), up = new Int32Array(W + 1);
  while (out.length < most) {
    for (let j = 0; j < D; j++) { let row = 0; for (let i = 0; i < W; i++) { row += left[j * W + i] & counts[j * W + i]; sum[(j + 1) * (W + 1) + i + 1] = sum[j * (W + 1) + i + 1] + row; } }
    let best = null, gain = 0;
    up.fill(0);
    for (let j = 0; j < D; j++) {
      const stack = []; // where a column began to be at least so high
      for (let i = 0; i <= W; i++) {
        const h = i < W ? (up[i] = left[j * W + i] ? up[i] + 1 : 0) : 0;
        let from = i;
        while (stack.length && stack.at(-1)[1] >= h) {
          const [at, high] = stack.pop();
          from = at;
          if (high >= narrow && i - at >= narrow) { const a = j - high + 1, n = sum[(j + 1) * (W + 1) + i] - sum[a * (W + 1) + i] - sum[(j + 1) * (W + 1) + at] + sum[a * (W + 1) + at] + 1e-3 * high * (i - at); if (n > gain) { gain = n; best = [at, a, i - 1, j]; } }
        }
        if (h) stack.push([from, h]);
      }
    }
    if (!best || gain < least) break;
    out.push(best);
    for (let j = best[1]; j <= best[3]; j++) for (let i = best[0]; i <= best[2]; i++) left[j * W + i] = 0;
  }
  return out;
}

/** Pieces that lie side by side, as outlines without holes: what has one gets two halves. */
function outlines(list, sign, deep = 0) {
  const loops = joined(list), hole = deep < 4 && loops.find((l) => Math.sign(areaOf(l)) === -sign && Math.abs(areaOf(l)) > 6);
  if (!hole) return loops.filter((l) => Math.sign(areaOf(l)) === sign && Math.abs(areaOf(l)) > LEAST && !crossed(l));
  const at = hole.reduce((sum, o) => sum + o[0], 0) / hole.length;
  return [[-1e5, -1e5, at, 1e5], [at, -1e5, 1e5, 1e5]].flatMap((half) => outlines(list.map((l) => cut(l, half)).filter((l) => l.length), sign, deep + 1));
}

/** The ways the walls of an outline go, as angles from 0 to a quarter turn, the one most of them go first. */
function ways(p) {
  const all = new Map();
  p.forEach((a, i) => { const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = ((Math.atan2(b[1] - a[1], b[0] - a[0]) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2), k = Math.round(t / 0.087) % 18, q = all.get(k) ?? { l: 0, s: 0 }; q.l += l; q.s += l * (t > 1.53 ? t - Math.PI / 2 : t); all.set(k, q); });
  const whole = [...all.values()].reduce((s, q) => s + q.l, 0);
  return [...all.values()].filter((q) => q.l > 0.12 * whole).sort((a, b) => b.l - a.l).slice(0, 4).map((q) => q.s / q.l);
}

/** p: an outline in its own measure, [x, z]. seen: [x, z, how high over the ground], step: how far these are apart. inside(x, z): is that in the outline? high: how high a storey is when nobody knows, said: so many the lists say, or 0.
 *  wings: when there are courtyards, the outlines all of it is made of, and they have to fit together to the millimeter.
 *  Gives { H, floors, layers: [{ poly, y0, y1, a }] }: how high a storey is here, how many there are where it is highest, and the parts, each from where the next lower one ends. null: it is about the same all over, or nobody can tell. */
export function tiers(p, seen, { step = 1, inside, high, said = 0, wings = null }) {
  const [x0, z0, x1, z1] = [Math.min, Math.min, Math.max, Math.max].map((f, i) => f(...p.map((q) => q[i % 2]))), size = Math.abs(areaOf(p));
  const g = Math.max(1.5, 1.6 * step, Math.min(4, Math.sqrt(size / 3200))), W = Math.ceil((x1 - x0) / g), D = Math.ceil((z1 - z0) / g), N = W * D, lists = new Array(N).fill(null);
  if (size < 4 * LEAST || W < 4 || D < 4 || N > 60000) return null;
  for (const [x, z, h] of seen) { const i = Math.floor((x - x0) / g), j = Math.floor((z - z0) / g); if (i >= 0 && j >= 0 && i < W && j < D) (lists[j * W + i] ??= []).push(h); }
  const on = new Uint8Array(N);
  let h = new Float32Array(N).fill(NaN), known = 0, cells = 0;
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i;
    if (!inside(x0 + (i + 0.5) * g, z0 + (j + 0.5) * g)) continue;
    on[k] = 1;
    cells++;
    const l = lists[k]?.toSorted((a, b) => a - b), n = l?.length ?? 0;
    if (!n || l[Math.floor(0.7 * n)] < 2.2 || (n > 2 && l[Math.floor(0.85 * (n - 1))] - l[Math.ceil(0.25 * (n - 1))] > 2.2)) continue; // nothing, the yard, or the leaves of a tree and the edge of a roof, where hardly two of them are level
    h[k] = l[Math.floor(0.6 * n)];
    known++;
  }
  const around = (k) => { const i = k % W, j = (k - i) / W, out = []; for (let b = Math.max(0, j - 1); b <= Math.min(D - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(W - 1, i + 1); a++) if (on[b * W + a]) out.push(b * W + a); return out; };
  const alone = new Uint8Array(N); // a roof is as high right beside it, leaves are not
  for (let k = 0; k < N; k++) if (on[k] && !Number.isNaN(h[k])) { const l = around(k).filter((o) => o !== k && !Number.isNaN(h[o])), like = l.filter((o) => Math.abs(h[o] - h[k]) < 0.75 * g).length; if (l.length > 2 && like < Math.max(2, 0.3 * l.length)) alone[k] = 1; }
  for (let k = 0; k < N; k++) if (alone[k]) { h[k] = NaN; known--; }
  if (known < 0.5 * cells) return null;
  const sure = h.map((v) => (Number.isNaN(v) ? 0 : 1)); // what somebody saw, and nobody made up
  for (let turn = 0, more = true; more && turn < 40; turn++) { // what nobody saw is like what is beside it
    more = false;
    const next = h.slice();
    for (let k = 0; k < N; k++) if (on[k] && Number.isNaN(h[k])) { const l = around(k).map((o) => h[o]).filter((v) => !Number.isNaN(v)); if (l.length) { next[k] = median(l); more = true; } }
    h = next;
  }
  const even = h.slice();
  for (let k = 0; k < N; k++) if (on[k]) even[k] = median(around(k).map((o) => h[o])); // single ones that stick out do not count, and edges stay where they are
  h = even;
  // the roofs: heights many cells share
  const bins = new Float32Array(Math.ceil(Math.max(...seen.map((q) => q[2])) / 0.5) + 4);
  for (let k = 0; k < N; k++) if (on[k] && h[k] > 0) bins[Math.round(h[k] / 0.5)] += g * g;
  const soft = bins.map((v, i) => v + 0.7 * ((bins[i - 1] ?? 0) + (bins[i + 1] ?? 0))), peaks = [];
  for (let i = 1; i < soft.length - 1; i++) if (soft[i] >= LEAST && soft[i] > soft[i - 1] && soft[i] >= soft[i + 1]) { let w = 0, s = 0; for (const o of [i - 1, i, i + 1]) { w += bins[o]; s += bins[o] * o * 0.5; } if (w) peaks.push({ h: s / w, a: w }); }
  if (peaks.length < 2) return null;
  const nearest = (v) => { let b = 0; for (let i = 1; i < peaks.length; i++) if (Math.abs(peaks[i].h - v) < Math.abs(peaks[b].h - v)) b = i; return b; }, share = () => { for (const q of peaks) { q.a = 0; } for (let k = 0; k < N; k++) if (on[k]) peaks[nearest(h[k])].a += g * g; };
  share();
  // how high a storey is, so that all of the roofs fit as well as they can
  const top = (peaks.findLast((q) => q.a > 0.12 * size) ?? peaks.at(-1)).h, told = said > 1 && (top - 0.6) / said > 2.7 && (top - 0.6) / said < 5.2, usual = told ? (top - 0.6) / said : high, give = told && said > 20 ? 0.01 : 0.16; // somebody counted the floors of a tower, and not those of the machines on its roof
  let H = usual, off = Infinity;
  for (let t = (1 - give) * usual; t <= (1 + give) * usual; t += 0.02) { const e = peaks.reduce((s, q) => s + q.a * Math.abs(Math.max(1, Math.round((q.h - 0.6) / t)) * t + 0.6 - q.h), 0) / size + 0.35 * Math.abs(t - usual); if (e < off) { off = e; H = t; } }
  const floorsOf = (v) => Math.max(1, Math.round((v - 0.6) / H)), level = new Uint8Array(N);
  for (let k = 0; k < N; k++) if (on[k]) level[k] = floorsOf(peaks[nearest(h[k])].h);
  /** Is there a wall around what is at least so many storeys high, or does it only go up bit by bit, like a pitched roof? */
  const steep = (n) => {
    let good = 0, all = 0;
    for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i;
      if (!on[k] || level[k] < n) continue;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const at = (m) => { const u = i + m * a, v = j + m * b; return u < 0 || v < 0 || u >= W || v >= D || !on[v * W + u] ? null : v * W + u; }, out = at(1);
        if (out === null || level[out] >= n) continue;
        const far = at(2) ?? out, deep = at(-1) ?? k, far2 = at(3) ?? far; // one cell may lie right over the edge
        all++;
        if (Math.max(h[k], h[deep]) - Math.min(h[out], h[far]) > 1.15 * (Math.abs(h[deep] - h[k]) * 0.5 + Math.abs(h[far2] - h[far])) + 0.42 * H) good++;
      }
    }
    return all < 3 || good > 0.55 * all;
  };
  for (;;) { // what is too small, or no step at all, goes to its neighbor, and so does what changes the least when there are too many
    const list = new Map();
    for (let k = 0; k < N; k++) if (on[k]) list.set(level[k], (list.get(level[k]) ?? 0) + g * g);
    const all = [...list].sort((a, b) => a[0] - b[0]);
    if (all.length < 2) return null;
    const small = all.filter(([, a]) => a < Math.max(LEAST, 0.02 * size)).sort((a, b) => a[1] - b[1])[0], flat = small ? null : all.slice(1).find(([n]) => !steep(n));
    if (!small && !flat && all.length <= (size > 3000 ? 7 : 5)) break;
    const step = (q, k) => q[1] * Math.min(...[all[k - 1], all[k + 1]].filter(Boolean).map((o) => Math.abs(o[0] - q[0]))), [n] = small ?? flat ?? all.map((q, k) => [q, step(q, k)]).sort((a, b) => a[1] - b[1])[0][0], i = all.findIndex((q) => q[0] === n), beside = [all[i - 1], all[i + 1]].filter(Boolean), to = flat ? (all[i - 1][1] > all[i][1] ? [n, all[i - 1][0]] : [all[i - 1][0], n]) : [n, beside.length < 2 || n - beside[0][0] <= beside[1][0] - n ? beside[0][0] : beside[1][0]];
    for (let k = 0; k < N; k++) if (on[k] && level[k] === to[0]) level[k] = to[1];
  }
  /** What is at least so many storeys high, every piece of it by itself: a wing may stand at an angle to the others. */
  const apart = (n) => {
    const done = new Uint8Array(N), out = [];
    for (let k = 0; k < N; k++) {
      if (done[k] || !on[k] || level[k] < n) continue;
      const part = new Set([k]), open = [k];
      done[k] = 1;
      while (open.length) { const o = open.pop(), i = o % W; for (const [q, ok] of [[o - 1, i > 0], [o + 1, i < W - 1], [o - W, o >= W], [o + W, o < N - W]]) if (ok && !done[q] && on[q] && level[q] >= n) { done[q] = 1; part.add(q); open.push(q); } }
      let seen2 = 0;
      for (const o of part) seen2 += sure[o];
      if (part.size * g * g > LEAST && part.size > 13 && seen2 > 0.3 * part.size) out.push(part);
    }
    return out;
  };
  const steps = [...new Set(level)].filter((n) => n).sort((a, b) => a - b), layers = [{ poly: p, y0: 0, y1: steps[0] * H, a: size }], turns = ways(p), sign = Math.sign(areaOf(p));
  const which = (x, z) => { const i = Math.floor((x - x0) / g), j = Math.floor((z - z0) / g); return i >= 0 && j >= 0 && i < W && j < D && on[j * W + i] ? j * W + i : -1; };
  for (let t = 1; t < steps.length; t++) for (const part of apart(steps[t])) {
    const y0 = steps[t - 1] * H, y1 = steps[t] * H;
    let best = null;
    for (const a of turns) { // along the walls, whichever way fits best
      const c = Math.cos(a), s = Math.sin(a), turned = (l) => l.map(([x, z]) => [x * c + z * s, z * c - x * s]), q = turned(p), all = wings ? wings.map(turned) : [q], u0 = Math.min(...q.map((o) => o[0])) - 3.5 * g, v0 = Math.min(...q.map((o) => o[1])) - 3.5 * g, w = Math.ceil((Math.max(...q.map((o) => o[0])) - u0) / g) + 4, d = Math.ceil((Math.max(...q.map((o) => o[1])) - v0) / g) + 4, F = new Uint8Array(w * d), own = new Uint8Array(w * d); // own: what is in the house at all
      for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const u = u0 + (i + 0.5) * g, v = v0 + (j + 0.5) * g, k = which(u * c - v * s, v * c + u * s); own[j * w + i] = k < 0 ? 0 : 1; F[j * w + i] = k >= 0 && part.has(k) ? 1 : 0; }
      const full = F.slice();
      for (let j = 1; j < d - 1; j++) for (let i = 1; i < w - 1; i++) { // a cell with almost only high ones around it belongs to them, and one that sticks out by itself does not
        const k = j * w + i, m = [k - 1, k + 1, k - w, k + w, k - w - 1, k - w + 1, k + w - 1, k + w + 1], high2 = m.filter((o) => F[o]).length, low2 = m.filter((o) => own[o] && !F[o]).length;
        if (own[k]) full[k] = F[k] ? (high2 < 3 && low2 > 3 ? 0 : 1) : high2 > 5 ? 1 : 0;
      }
      const grown = full.slice(); // outside of the walls there is nothing: it goes right up to them, and a little further, and is cut off there
      for (const [e, f] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let j = 2; j < d - 2; j++) for (let i = 2; i < w - 2; i++) if (full[j * w + i]) for (const far of [1, 2]) { const k = (j + far * f) * w + i + far * e; if (own[k]) break; grown[k] = 1; }
      for (let j = 1; j < d - 1; j++) for (let i = 1; i < w - 1; i++) { const k = j * w + i; if (!own[k] && !grown[k] && (grown[k - 1] || grown[k + 1]) && (grown[k - w] || grown[k + w])) grown[k] = 2; } // and around its corners
      for (let k = 0; k < grown.length; k++) grown[k] = grown[k] ? 1 : 0;
      const out = boxes(grown, own, w, d, Math.max(4, 0.35 * LEAST / (g * g)), Math.max(2, Math.round(0.7 * NARROW / g))), back = ([u, v]) => [u * c - v * s, v * c + u * s], polys = outlines(out.flatMap(([i0, j0, i1, j1]) => all.map((l) => cut(l, [u0 + i0 * g, v0 + j0 * g, u0 + (i1 + 1) * g, v0 + (j1 + 1) * g]))).filter((l) => l.length > 2), sign).map((l) => l.map(back));
      if (!polys.length) continue;
      const hold = polys.map(rows);
      let both = 0, either = 0; // how much of it that is, and of nothing else
      for (let k = 0; k < N; k++) if (on[k]) { const x = x0 + (k % W + 0.5) * g, z = z0 + (Math.floor(k / W) + 0.5) * g, has = hold.some((f) => f(x, z)), is = part.has(k); if (has && is) both++; if (has || is) either++; }
      const corners = polys.reduce((sum, l) => sum + l.length, 0), worth = both / either - 0.004 * corners; // few corners are straight walls, many are stairs
      if (worth > (best?.worth ?? -1) + 0.01) best = { worth, polys, fits: both / either };
      if (both / either > 0.97 && corners < 7) break;
    }
    if (best?.fits > 0.66) for (const l of best.polys) layers.push({ poly: l, y0, y1, a: Math.abs(areaOf(l)) });
  }
  return layers.length > 1 ? { H, floors: Math.max(...layers.map((o) => Math.round(o.y1 / H))), layers } : null;
}
