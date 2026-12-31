// Finds where the blocks of a building touch, and glues them together there. Blocks are boxes: p the middle, s the size, q how they are turned.
// A bond is the patch where two of them meet: up to four corners of it, as each of the two sees them, and how much each corner holds.

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const turn = (q, v) => { const t = cross(q, v).map((x) => 2 * x), u = cross(q, t); return [v[0] + q[3] * t[0] + u[0], v[1] + q[3] * t[1] + u[1], v[2] + q[3] * t[2] + u[2]]; };
const back = (q, v) => turn([-q[0], -q[1], -q[2], q[3]], v);
export const yaw = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
const FLAT = [0, 0, 0, 1];
const axes = (q) => [turn(q, [1, 0, 0]), turn(q, [0, 1, 0]), turn(q, [0, 0, 1])];

/** Where two boxes touch face to face: { n: direction from b to a, points, area }, or null when they do not. gap: how far apart they may be, deep: how far into each other. */
export function patch(a, b, gap = 0.012, deep = 0.03) {
  const A = axes(a.q ?? FLAT), B = axes(b.q ?? FLAT), ha = a.s.map((x) => x / 2), hb = b.s.map((x) => x / 2), d = [a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]];
  let best = -Infinity, L = null, own = true, k = 0;
  for (const [mine, X, h, Y, g] of [[true, A, ha, B, hb], [false, B, hb, A, ha]]) for (let i = 0; i < 3; i++) {
    const s = Math.abs(dot(d, X[i])) - h[i] - Y.reduce((r, y, j) => r + g[j] * Math.abs(dot(X[i], y)), 0);
    if (s > gap) return null;
    if (s > best + 1e-6) { best = s; L = X[i]; own = mine; k = i; }
  }
  if (best < -deep) return null;
  const n = dot(d, L) >= 0 ? L : L.map((x) => -x), [R, hr, cr, I, hi, ci] = own ? [A, ha, a.p, B, hb, b.p] : [B, hb, b.p, A, ha, a.p], up = own ? n.map((x) => -x) : n;
  const m = [0, 1, 2].reduce((r, i) => (Math.abs(dot(I[i], up)) > Math.abs(dot(I[r], up)) ? i : r), 0);
  if (Math.abs(dot(I[m], up)) < 0.985) return null; // an edge on a face does not hold
  const e1 = R[(k + 1) % 3], e2 = R[(k + 2) % 3], r = [hr[(k + 1) % 3], hr[(k + 2) % 3]], top = cr.map((x, i) => x + up[i] * hr[k]), s = Math.sign(dot(I[m], up)), mid = ci.map((x, i) => x - I[m][i] * hi[m] * s - top[i]);
  const u = I[(m + 1) % 3].map((x) => x * hi[(m + 1) % 3]), v = I[(m + 2) % 3].map((x) => x * hi[(m + 2) % 3]), at = (w) => [dot(w, e1), dot(w, e2)], [M, U, V] = [at(mid), at(u), at(v)];
  let poly = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => [M[0] + x * U[0] + y * V[0], M[1] + x * U[1] + y * V[1]]);
  for (const ax of [0, 1]) for (const g of [1, -1]) {
    const next = [];
    poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], x = r[ax] - g * p[ax], y = r[ax] - g * q[ax]; if (x >= 0) next.push(p); if ((x > 0 && y < 0) || (x < 0 && y > 0)) { const f = x / (x - y); next.push([p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1])]); } });
    poly = next;
    if (poly.length < 3) return null;
  }
  let area = 0;
  poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; area += (p[0] * q[1] - q[0] * p[1]) / 2; });
  if (Math.abs(area) < 1e-3) return null;
  if (poly.length > 4) poly = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => poly.reduce((r, p) => (x * p[0] + y * p[1] > x * r[0] + y * r[1] ? p : r)));
  return { n, area: Math.abs(area), points: poly.map(([x, y]) => top.map((c, i) => c + e1[i] * x + e2[i] * y)) };
}

/** The spot of a box that is closest to a point. */
const closest = (b, p) => { const v = back(b.q ?? FLAT, p.map((x, i) => x - b.p[i])).map((x, i) => Math.max(-b.s[i] / 2, Math.min(b.s[i] / 2, x))); return turn(b.q ?? FLAT, v).map((x, i) => x + b.p[i]); };

const FAR = 3.4; // how far away something may be that holds up what would hang in the air

/** Glues a whole building. hold(a, b): how many newtons per square meter the joint takes, [pulling, sliding], or null for none; b is null for the ground at height 0.
 *  A block with few keeps only that many of its joints, the largest ones: a nail here and there is enough for a thin board.
 *  Blocks with tie also hold on to what they do not lie flat on, up to 20 cm away. Gives back the bonds; every block gets bare: which of its six sides (+x -x +y -y +z -z) one sees, and apart: whether it only stands in there. */
export function glueUp(blocks, hold, links = blocks.links ?? [], tight = false) { // tight: nothing may hang in the air: what is not held by anything gets tied to what is next to it
  const covered = blocks.map(() => new Float32Array(6)), cover = (i, n, area) => { const l = back(blocks[i].q ?? FLAT, n), k = [0, 1, 2].reduce((r, x) => (Math.abs(l[x]) > Math.abs(l[r]) ? x : r), 0); covered[i][2 * k + (l[k] < 0 ? 1 : 0)] += area; };
  const cell = 1.2, cells = new Map(), bonds = [], key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + z + 512;
  const local = (o, p) => back(o.q ?? FLAT, [p[0] - o.p[0], p[1] - o.p[1], p[2] - o.p[2]]);
  const reach = blocks.map((b) => { const A = axes(b.q ?? FLAT); return [0, 1, 2].map((i) => A.reduce((r, a, j) => r + Math.abs(a[i]) * b.s[j] / 2, 0) + (b.tie ? 0.2 : 0.02)); });
  const add = (i, j, f, h, stiff = false) => { const a = blocks[i], n = f.points.length; bonds.push({ stiff, a: i, b: j, n: back(a.q ?? FLAT, f.n), la: f.points.map((p) => local(a, p)), lb: f.points.map((p) => (j < 0 ? p : local(blocks[j], p))), pull: h[0] * f.area / n, shear: h[1] * f.area / n, area: f.area }); };
  blocks.forEach((b, i) => {
    const lo = b.p.map((x, k) => Math.floor((x - reach[i][k]) / cell)), hi = b.p.map((x, k) => Math.floor((x + reach[i][k]) / cell)), seen = new Set();
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
      const k = key(x, y, z), list = cells.get(k);
      if (!list) { cells.set(k, [i]); continue; }
      for (const j of list) if (!seen.has(j)) {
        seen.add(j);
        const o = blocks[j];
        if (Math.abs(b.p[0] - o.p[0]) > reach[i][0] + reach[j][0] || Math.abs(b.p[1] - o.p[1]) > reach[i][1] + reach[j][1] || Math.abs(b.p[2] - o.p[2]) > reach[i][2] + reach[j][2]) continue;
        const h = hold(b, o), f = patch(b, o);
        if (f) { if (b.item === o.item) { cover(i, f.n.map((x) => -x), f.area); cover(j, f.n, f.area); } if (h) add(i, j, f, h); } else if (h && (b.tie || o.tie)) {
          let p = b.p, q = closest(o, p);
          for (let k = 0; k < 12; k++) { p = closest(b, q); q = closest(o, p); }
          const d = p.map((x, k) => x - q[k]), l = Math.hypot(...d);
          if (l > 0.2) continue;
          const n = l > 1e-4 ? d.map((x) => x / l) : [0, 1, 0], m = p.map((x, k) => (x + q[k]) / 2), e = Math.abs(n[1]) < 0.9 ? cross(n, [0, 1, 0]) : [1, 0, 0], g = cross(n, e), r = 0.5 * Math.min(0.4, ...b.s, ...o.s);
          add(i, j, { n, area: 0.05, points: [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => m.map((c, k) => c + r * (x * e[k] + y * g[k]))) }, h);
        }
      }
      list.push(i);
    }
    if (b.p[1] - reach[i][1] < 0.02) {
      const g = hold(b, null);
      let f = patch(b, { p: [b.p[0], -0.5, b.p[2]], s: [40, 1, 40] });
      if (f) cover(i, [0, -1, 0], f.area);
      if (!f && b.tie) { const p = closest(b, [b.p[0], -9, b.p[2]]); f = { n: [0, 1, 0], area: 0.05, points: [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, z]) => [p[0] + 0.1 * x, p[1], p[2] + 0.1 * z]) }; }
      if (f && g) add(i, -1, f, g);
    }
  });
  if (tight) {
    const root = blocks.map((_, i) => i), top = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; }, held = new Set(), groups = new Map();
    for (const g of bonds) if (g.b >= 0) root[top(g.a)] = top(g.b);
    for (const g of bonds) if (g.b < 0) held.add(top(g.a));
    const joints = blocks.map(() => new Set());
    for (const g of bonds) { joints[g.a].add(g.b); if (g.b >= 0) joints[g.b].add(g.a); }
    blocks.forEach((b, i) => { const t = top(i); if (!b.item && !held.has(t)) groups.set(t, [...(groups.get(t) ?? []), i]); });
    const weak = blocks.flatMap((b, i) => (!b.item && !b.few && held.has(top(i)) && ((joints[i].size < 3 && b.s[0] * b.s[1] * b.s[2] > 0.4) || (b.rim && ![...joints[i]].some((j) => blocks[j]?.slab))) ? [[i]] : [])); // large ones that hang on a joint or two, and fronts that no floor holds
    for (const group of [...[...groups.values()].sort((a, b) => Math.min(...a.map((i) => blocks[i].p[1])) - Math.min(...b.map((i) => blocks[i].p[1]))), ...weak]) { // from the ground up
      const near = new Map();
      for (const i of group) {
        const b = blocks[i], lo = b.p.map((x, k) => Math.floor((x - reach[i][k] - FAR) / cell)), hi = b.p.map((x, k) => Math.floor((x + reach[i][k] + FAR) / cell)), seen = new Set(), lone = b.rim && held.has(top(i)) && joints[i].size > 2;
        for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) for (const j of cells.get(key(x, y, z)) ?? []) {
          if (seen.has(j) || j === i || joints[i].has(j) || blocks[j].item || !held.has(top(j)) || (lone && !blocks[j].slab)) continue;
          seen.add(j);
          let p = b.p, q = closest(blocks[j], p);
          for (let k = 0; k < 6; k++) { p = closest(b, q); q = closest(blocks[j], p); }
          const l = Math.hypot(...p.map((x, k) => x - q[k]));
          if (l < FAR && l < (near.get(j)?.l ?? Infinity)) near.set(j, { i, j, l, p, q });
        }
      }
      const best = [...near.values()].sort((a, b) => a.l - b.l), ties = [], most = Math.max(2, 4 - (held.has(top(group[0])) ? joints[group[0]].size : 0));
      for (const t of best) if (ties.length < most && ties.every((o) => Math.hypot(...o.p.map((x, k) => x - t.p[k])) > 0.5)) ties.push(t); // from different sides
      for (const { i, j, p, q, l } of ties) {
        const n = l > 1e-3 ? p.map((x, k) => (x - q[k]) / l) : [0, 1, 0], e = cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]), w = Math.hypot(...e), g = cross(n, e), m = p.map((x, k) => (x + q[k]) / 2), r = 0.5 * Math.min(0.6, Math.max(...blocks[i].s), Math.max(...blocks[j].s));
        add(i, j, { n, area: 0.1, points: [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => m.map((c, k) => c + r * (x * e[k] + y * g[k]) / w)) }, hold(blocks[i], blocks[j]) ?? [1e5, 1e5]);
      }
      if (ties.length) { for (const i of group) root[top(i)] = top(ties[0].j); held.add(top(ties[0].j)); }
    }
  }
  for (const [i, j] of links) { // two that hold on to each other over what lies between them
    const a = blocks[i], b = blocks[j], h = hold(a, b), d = a.p.map((x, k) => x - b.p[k]), l = Math.hypot(...d), n = d.map((x) => x / l), e = cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]), w = Math.hypot(...e), g = cross(n, e), m = a.p.map((x, k) => (x + b.p[k]) / 2);
    if (h) add(i, j, { n, area: 0.12, points: [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => m.map((c, k) => c + 0.4 * (x * e[k] + y * g[k]) / w)) }, h, true);
  }
  for (const { a, b, at, n, r, hold: most } of blocks.joints ?? []) { // the branches of a tree: four spots around the middle of the wood
    const o = blocks[a], w = unit(n), e = unit(cross(w, Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), g = cross(w, e), points = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => at.map((c, k) => c + 0.8 * r * (x * e[k] + y * g[k])));
    bonds.push({ a, b, n: back(o.q ?? FLAT, w), la: points.map((p) => local(o, p)), lb: points.map((p) => (b < 0 ? p : local(blocks[b], p))), pull: most, shear: 0.8 * most, area: Math.PI * r * r });
  }
  if (blocks.some((b) => b.few)) {
    const of = blocks.map(() => []);
    bonds.forEach((g, k) => { of[g.a].push(k); if (g.b >= 0) of[g.b].push(k); });
    const count = of.map((l) => l.length), gone = new Set();
    blocks.forEach((b, i) => { // the others can spare it as long as they keep three themselves. Its own largest ones stay in any case
      if (!b.few || count[i] <= b.few) return;
      for (const k of of[i].filter((x) => !gone.has(x)).sort((x, y) => bonds[x].area - bonds[y].area).slice(0, -b.few)) { const j = bonds[k].a === i ? bonds[k].b : bonds[k].a; if (count[i] <= b.few) break; if (j >= 0 && count[j] <= 3) continue; gone.add(k); count[i]--; if (j >= 0) count[j]--; }
    });
    for (let k = bonds.length - 1, last = k; k >= 0; k--) if (gone.has(k)) { bonds[k] = bonds[last]; bonds.length = last--; }
  }
  // what does not hang together with the largest part of it, like a sofa in a house, only stands in there
  const root = blocks.map((_, i) => i), top = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; }, size = new Map();
  for (const g of bonds) if (g.b >= 0) root[top(g.a)] = top(g.b);
  blocks.forEach((_, i) => size.set(top(i), (size.get(top(i)) ?? 0) + 1));
  const main = [...size].reduce((a, b) => (b[1] > a[1] ? b : a), [-1, 0])[0];
  blocks.forEach((b, i) => { b.apart = !b.tree && top(i) !== main && !bonds.some((g) => g.a === i && g.b < 0); });
  blocks.forEach((b, i) => { b.bare = covered[i].reduce((r, area, k) => { const [u, v] = [[1, 2], [0, 2], [0, 1]][k >> 1]; return area < (k === b.out ? 0.98 : 0.6) * b.s[u] * b.s[v] ? r | (1 << k) : r; }, 0); }); // the outside of a roof or a wall shows even where only a corner of it looks out
  return bonds;
}
