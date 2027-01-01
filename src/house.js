// A house the way it is really built: studs, plates and joists nailed together, boards of wood chips on the outside, siding over them, wool between the
// studs, drywall inside, trusses with shingles on top. Every piece is one block, so it also comes apart the way a real one does.
import { Kit, MADE, SKIN, modeled } from './kit.js';

const { concrete, wood, steel, glass, brick, plaster, sheet, plastic } = MADE;
const T = 0.045, W = 0.09, BOARD = 0.02, WALLBOARD = 0.018, SIDE = 0.022; // how thick a stud is and how deep, then the layers of a wall
const lumber = { m: wood, skin: SKIN.lumber, firm: 5, lay: 0 }, osb = { m: wood, skin: SKIN.osb, nail: [5e4, 1.3e5], lay: 1 }, drywall = (tint = 0x9d9a90) => ({ m: plaster, skin: SKIN.paint, tint, nail: [3e4, 6e4], lay: 1, few: 9 });
const wool = { m: plastic, skin: SKIN.wool, tint: 0xe39ea2, full: 0.1, nail: [600, 900], lay: 2, few: 2 };
const paint = (tint, m = wood, more = {}) => ({ m, skin: SKIN.paint, tint, ...more });
/** Chance that is the same every time. */
export const dice = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** One wall. It runs from [x, z] to [x, z], seen from outside from left to right; its outside lies on that line. holes: { at, w, y, h } from its left end and its foot.
 *  out: what the outside is covered with, inside: the color in there, or null for none. Without `out` both sides are drywall. */
export function framed(k, [xa, za], [xb, zb], y, h, { holes = [], siding, inside = 0x9d9a90, roll, gap = 0.45 * k.wide, filled = k.wide < 1.4, below = 0 } = {}) { // below: how far the outside goes down over the floor under it
  const len = Math.hypot(xb - xa, zb - za), ux = (xb - xa) / len, uz = (zb - za) / len, nx = uz, nz = -ux; // [nx, nz] points in
  const at = (u, v, n) => [xa + ux * u + nx * n, y + v, za + uz * u + nz * n], along = [ux, 0, uz], deep = siding ? SIDE + BOARD : WALLBOARD, mid = deep + W / 2;
  const board = (u0, v0, u1, v1, o = {}) => k.board(at(u0, v0, mid), at(u1, v1, mid), [T, W], { up: [nx, 0, nz], dice: roll, ...lumber, ...o }); // a piece of the frame: its wide side goes through the wall
  board(0, T / 2, len, T / 2);
  board(0, h - T * 1.5, len, h - T * 1.5);
  board(0, h - T / 2, len, h - T / 2, { cut: 2.2 });
  const low = T, high = h - 2 * T, taken = [], stud = (u, a = low, b = high) => { if (b - a > 0.06 && !taken.some(([v, c, d]) => Math.abs(v - u) < T * 0.9 && c < b && d > a)) { taken.push([u, a, b]); board(u, a, u, b, { cut: 1.75 }); } };
  stud(T / 2);
  stud(len - T / 2);
  for (const g of holes) {
    const l = g.at, r = g.at + g.w, top = Math.min(high, g.y + g.h);
    stud(l - T * 0.5);
    stud(r + T * 0.5);
    if (high - top > 0.05) { const beam = Math.min(0.24, high - top); k.board(at(l, top + beam / 2, mid), at(r, top + beam / 2, mid), [W, beam], { up: [0, 1, 0], dice: roll, ...lumber }); if (high - top - beam > 0.1) stud((l + r) / 2, top + beam, high); }
    if (g.y > 0.1) { board(l, g.y - T / 2, r, g.y - T / 2); for (let u = l + g.w / 3; u < r - 0.1; u += g.w / 3) stud(u, low, g.y - T); }
  }
  const free = (u) => !holes.some((g) => u > g.at - T * 1.4 && u < g.at + g.w + T * 1.4), stops = [];
  for (let u = gap; u < len - T * 1.5; u += gap) if (free(u)) stud(u);
  for (const [u, a, b] of taken) if (b - a > h * 0.7) stops.push(u);
  stops.sort((a, b) => a - b);
  if (siding && filled) for (let i = 1; i < stops.length; i++) { // wool between the studs
    const a = stops[i - 1] + T / 2, b = stops[i] - T / 2, m = (a + b) / 2;
    if (b - a < 0.12 || holes.some((g) => m > g.at && m < g.at + g.w)) continue;
    k.one(at(m, (low + high) / 2, mid), [b - a - 0.004, high - low - 0.004, W - 0.004], { q: k.turnTo(along), ...wool });
  }
  // the layers: rows of sheets, cut out around the holes
  const layer = (n, t, rowH, long, o, half = true, low = 0) => {
    const rows = Math.max(1, Math.round((h + low) / rowH)), dy = (h + low) / rows;
    for (let r = 0; r < rows; r++) {
      const v0 = r * dy - low, v1 = v0 + dy, shift = half ? (r % 2 ? 0.5 : 0) + (roll() - 0.5) * 0.3 : 0, cuts = [0];
      for (let u = (0.5 + shift * 0.5 + 0.25) * long; u < len - 0.25; u += long) cuts.push(u);
      cuts.push(len);
      for (let i = 1; i < cuts.length; i++) {
        let parts = [[cuts[i - 1], cuts[i], v0, v1]]; // sawn out around the holes, to the centimeter
        for (const g of holes) parts = parts.flatMap((p) => { const [a, b, c, d] = p, l = g.at, r = g.at + g.w, e = g.y, f = g.y + g.h; return b <= l || a >= r || d <= e || c >= f ? [p] : [[a, l, c, d], [r, b, c, d], [Math.max(a, l), Math.min(b, r), c, e], [Math.max(a, l), Math.min(b, r), f, d]].filter(([s, x, u, v]) => x - s > 0.03 && v - u > 0.03); });
        for (const [a, b, c, d] of parts) k.one(at((a + b) / 2, (c + d) / 2, n + t / 2), [b - a, d - c, t], { q: k.turnTo(along), ...o });
      }
    }
  };
  if (siding) {
    layer(0, SIDE, (siding.row ?? 0.175) * (k.wide > 1 ? 2 * k.wide : 1), Math.min(2.3, (siding.long ?? 2.3) * k.wide), { m: siding.m ?? wood, skin: siding.skin ?? SKIN.siding, tint: siding.tint, inner: SKIN.lumber, innerTint: 0xb0a080, out: 4, nail: siding.nail ?? [5e3, 2e4], lay: 2, few: 4 }, true, below);
    layer(SIDE, BOARD, h / (k.wide > 1.4 ? 2 : 4), 1.2 * k.wide, osb, true, below);
    for (const g of k.wide < 1.8 ? holes : []) { // boards around windows and doors
      const b = 0.12, o = { q: k.turnTo(along), m: wood, skin: SKIN.paint, tint: siding.trim ?? 0xb9b7ae, nail: [1.5e4, 3e4], lay: 3, few: 4 }, n = -0.013;
      for (const u of [g.at - b / 2 + 0.03, g.at + g.w + b / 2 - 0.03]) k.one(at(u, g.y + g.h / 2, n), [b, g.h - 0.06, 0.026], o);
      for (const v of [g.y + g.h + b / 2 - 0.03, ...(g.y > 0.1 ? [g.y - b / 2 + 0.03] : [])]) k.one(at(g.at + g.w / 2, v, n), [g.w + 2 * b - 0.06, b, 0.026], o);
    }
  } else layer(0, WALLBOARD, h / 2, 1.2 * k.wide, drywall(inside));
  if (inside !== null) layer(deep + W, WALLBOARD, h / 2, 1.2 * k.wide, drywall(inside));
  for (const g of holes) if (g.pane) pane(k, at, along, g, siding ? deep + W + WALLBOARD : 2 * WALLBOARD + W, g.frame ?? 0xb9b7ae); else if (g.door) for (let r = 0, n = g.rows ?? 1, high = (g.h - 0.03) / n; r < n; r++) {
    const y = g.y + 0.015 + high * (r + 0.5), light = r % 2 && n > 1 ? 0.9 : 1, tint = [16, 8, 0].reduce((s, k) => s | Math.round(((g.door >> k) & 255) * light) << k, 0);
    k.one(at(g.at + g.w / 2, y, deep * 0.6 + 0.03), [g.w - 0.03, high - (n > 1 ? 0.014 : 0), 0.045], { q: k.turnTo(along), ...paint(tint, wood, { nail: [6e4, 6e4], tie: true }) }); // the one of a garage is made of rows that roll up
    if (n > 1 && r === n - 1 && g.lights) for (let i = 0, m = Math.round(g.w / 1.2), w = g.w / m; i < m; i++) k.one(at(g.at + (i + 0.5) * w, y, deep * 0.6 - 0.002), [w - 0.32, high - 0.2, 0.012], { q: k.turnTo(along), m: glass }); // with a few panes in the uppermost one
  }
}

/** A window: a frame of four boards, a cross bar, and the glass. */
function pane(k, at, along, g, deep, tint) {
  const b = 0.05, n = g.pane, w = (g.w - b * (n + 1)) / n, up = g.up ?? 2, v = (g.h - b * 2 - (up - 1) * 0.035) / up, q = k.turnTo(along), trim = paint(tint, wood, { firm: 2 }), mid = deep / 2, put = (u, y, x, z, t, o) => k.one(at(g.at + u, g.y + y, o.deep ?? mid), [x, z, t], { q, ...o });
  for (const y of [b / 2, g.h - b / 2]) put(g.w / 2, y, g.w - 0.004, b, 0.11, trim);
  for (let i = 0; i <= n; i++) put(b / 2 + i * (w + b), g.h / 2, b, g.h - 2 * b, 0.1, trim);
  for (let i = 0; i < n; i++) for (let j = 0; j < up; j++) {
    const u = b + w / 2 + i * (w + b), y = b + v / 2 + j * (v + 0.035);
    if (j) put(u, y - v / 2 - 0.0175, w, 0.035, 0.05, trim);
    put(u, y, w, v, 0.012, { m: glass });
  }
}

/** A floor of joists with boards on top and drywall under it, from [x0, z0] to [x1, z1]. y: its upper side. hole: { x0, z0, x1, z1 } for the stairs. */
export function joists(k, [x0, z0], [x1, z1], y, { deep = 0.24, gap = 0.45 * k.wide, top = { skin: SKIN.floor }, hole, roll, under = 0xa8a59a, beams = [] } = {}) {
  const n = Math.round((x1 - x0) / gap), yj = y - BOARD - deep / 2, inHole = (x, z) => hole && x > hole.x0 && x < hole.x1 && z > hole.z0 && z < hole.z1;
  for (const z of [z0 + T / 2, z1 - T / 2]) k.board([x0, yj, z], [x1, yj, z], [T, deep], { dice: roll, ...lumber });
  for (let i = 0; i <= n; i++) {
    const x = Math.max(x0 + T / 2, Math.min(x1 - T / 2, x0 + (x1 - x0) * i / n)), from = z0 + T, to = z1 - T;
    if (hole && x > hole.x0 && x < hole.x1) { if (hole.z0 - from > 0.2) k.board([x, yj, from], [x, yj, hole.z0], [T, deep], { dice: roll, ...lumber }); if (to - hole.z1 > 0.2) k.board([x, yj, hole.z1], [x, yj, to], [T, deep], { dice: roll, ...lumber }); } else k.board([x, yj, from], [x, yj, to], [T, deep], { dice: roll, ...lumber });
  }
  if (hole) for (const z of [hole.z0 - T / 2, hole.z1 + T / 2]) k.board([hole.x0, yj, z], [hole.x1, yj, z], [T, deep], { dice: roll, ...lumber });
  const sheets = (yy, t, o) => {
    const nx = Math.max(1, Math.round((x1 - x0) / (1.2 * k.wide))), nz = Math.max(1, Math.round((z1 - z0) / (1.2 * k.wide))), dx = (x1 - x0) / nx, dz = (z1 - z0) / nz;
    for (let j = 0; j < nz; j++) for (let i = 0; i <= nx; i++) { // every other row starts with half a sheet
      const a = Math.max(0, i - (j % 2) / 2) * dx, b = Math.min(nx, i + 1 - (j % 2) / 2) * dx;
      if (b - a > 0.05 && !inHole(x0 + (a + b) / 2, z0 + (j + 0.5) * dz)) k.one([x0 + (a + b) / 2, yy, z0 + (j + 0.5) * dz], [b - a, t, dz], o);
    }
  };
  sheets(y - BOARD / 2, BOARD, { ...osb, ...top, out: 2, inner: SKIN.osb, nail: [6e4, 1.6e5], lay: 1 });
  if (under !== null) sheets(y - BOARD - deep - WALLBOARD / 2, WALLBOARD, drywall(under));
  for (const b of beams) k.board(b[0], b[1], [0.14, 0.24], { dice: roll, ...lumber });
}

/** One plane of a roof: boards of wood chips with shingles on them. O: the left end of its lower edge as one sees it from outside, X along that edge, U up the slope, N out of it; from, to: how far up it begins and ends;
 *  left, right: from where to where it goes along X that far up. All of them also depend on how high over the slope a layer lies: where two slopes meet, the ones farther out go farther, too. */
function plane(k, O, X, U, N, from, end, first, last, off, roof) {
  const q = k.turnBy(X, U, N), rows = (up, t, cw, cl, o) => {
    const to = end(up), left = (d) => first(d, up), right = (d) => last(d, up);
    const n = Math.max(1, Math.round((to - from) / cl)), dl = (to - from) / n;
    for (let j = 0; j < n; j++) {
      const d0 = from + j * dl, d1 = d0 + dl, a = (left(d0) + left(d1)) / 2, b = (right(d0) + right(d1)) / 2, lean = [left(d1) - left(d0), right(d0) - right(d1)], cuts = [a];
      if (b - a < 0.2) continue;
      for (let x = a + (j % 2 ? 0.5 : 1) * cw; x < b - 0.3; x += cw) cuts.push(x); // every other row starts with half a sheet
      cuts.push(b);
      for (let i = 1; i < cuts.length; i++) {
        const u = (cuts[i - 1] + cuts[i]) / 2, v = (d0 + d1) / 2, slant = [i === 1 ? lean[0] : 0, i === cuts.length - 1 ? lean[1] : 0];
        k.one([0, 1, 2].map((x) => O[x] + X[x] * u + U[x] * v + N[x] * (up + t / 2)), [cuts[i] - cuts[i - 1], dl, t], { q, ...(Math.abs(slant[0]) + Math.abs(slant[1]) > 0.01 ? { slant } : {}), ...o });
      }
    }
  };
  rows(off, BOARD, 1.2 * k.wide, (first(end(off), off) - first(from, off) > 0.5 ? 0.6 : 1.2) * k.wide, { ...osb, tie: true }); // toward an edge they are cut at a slant, and low ones stick out less there
  rows(off + BOARD, 0.018, 1.1 * k.wide, 0.59 * k.wide, { m: wood, skin: SKIN.shingles, inner: SKIN.bitumen, tint: roof, innerTint: 0x17181a, out: 4, nail: [9e3, 3e4], lay: 2, few: 3 });
}
export const cap = (roof) => ({ m: wood, skin: SKIN.shingles, tint: roof, tie: true, nail: [9e3, 3e4], lay: 3, few: 4 }), fascia = { ...paint(0xb9b7ae, wood, { firm: 2 }), tie: true, lay: 0 };

const four = (over) => (Array.isArray(over) ? over : [over, over, over, over]), SKINS = SIDE + BOARD;

/** A roof of trusses over a rectangle, its ridge along x. y: the top of the walls, rise: how much higher the ridge is. hip: it goes up from all four sides. over: how far it reaches over the walls, for all or for
 *  each side (x0, z0, x1, z1); where that is 0 another roof goes on, and no wall is needed. on: at which of the two ends it runs on into another roof that far, on rafters that lie on that one. */
export function trusses(k, [x0, z0], [x1, z1], y, rise, { over = 0.4, on = [], roof = 0x3c3f45, roll, ends, gap = 0.6 * k.wide, hip = false } = {}) {
  const [ox0, oz0, ox1, oz1] = four(over), oz = (e) => (e < 0 ? oz0 : oz1), ox = (e) => (e < 0 ? ox0 : ox1), in0 = ends && ox0 && !on[0] ? SKINS : 0, in1 = ends && ox1 && !on[1] ? SKINS : 0; // the first and the last truss stand behind the boards of the gable
  const half = (z1 - z0) / 2, zm = (z0 + z1) / 2, l = Math.hypot(half, rise), c = half / l, s = rise / l, n = Math.round((x1 - x0) / gap), D = 0.14, P = 0.12, up = (e) => [0, c, e * s], run = hip ? Math.min(half, (x1 - x0) / 2) : 0;
  const lie = (e, d, off) => [y + P / 2 + off * c + d * s, zm + e * (half - d * c) + e * off * s]; // on the slope: d along it from the wall, off above it
  for (let i = 0; i <= n; i++) {
    const x = Math.max(x0 + in0 + T / 2, Math.min(x1 - in1 - T / 2, x0 + (x1 - x0) * i / n)), part = hip ? Math.min(1, (x - x0) / run, (x1 - x) / run) : 1; // toward the ends of a hip roof they get lower, and flat on top
    k.board([x, y + P / 2, z0], [x, y + P / 2, z1], [T, P], { dice: roll, ...lumber });
    if (part * l < 0.5) continue;
    for (const e of [-1, 1]) {
      const a = lie(e, -oz(e), P / 2 + D * 0.42), b = lie(e, l * part - 0.03, P / 2 + D * 0.42);
      k.board([x, a[0], a[1]], [x, b[0], b[1]], [T, D], { up: up(e), dice: roll, ...lumber, tie: true });
      if (i > 0 && i < n && part > 0.55) { const m = lie(e, l * 0.5 * part, P / 2 - 0.02); k.board([x, y + P, zm + e * half * 0.28], [x, m[0], m[1]], [T, 0.09], { up: [1, 0, 0], ...lumber, tie: true }).board([x, y + P, zm + e * half * 0.28], [x, y + P / 2 + rise * part - (part < 1 ? D : 0.02), zm + e * Math.max(0.03, half * (1 - part) * 0.8)], [T, 0.09], { up: [1, 0, 0], dice: roll, ...lumber, tie: true }); }
    }
    if (part < 1) { const yy = lie(1, l * part, P / 2 + D * 0.42)[0] - D, w = half * (1 - part) - 0.05; if (w > 0.15) k.board([x, yy, zm - w], [x, yy, zm + w], [T, P], { dice: roll, ...lumber, tie: true }); }
  }
  for (const [x, e, far] of [[x0, -1, on[0] ? ox0 : 0], [x1, 1, on[1] ? ox1 : 0]]) for (let u = gap - T / 2; u < far - 0.1; u += gap) for (const f of [-1, 1]) { const a = lie(f, 0, P / 2 + D * 0.42), b = lie(f, l - 0.03, P / 2 + D * 0.42); k.board([x + e * u, a[0], a[1]], [x + e * u, b[0], b[1]], [T, D], { up: up(f), dice: roll, ...lumber, tie: true }); }
  const base = P / 2 + D * 0.92, t = 0.014, w = 0.16, skin = base + BOARD + 0.018 + 0.003 + t / 2; // over every edge lie two rows of small shingles, one on each side
  if (hip) {
    const m = Math.hypot(run, rise), ce = run / m, se = rise / m, wide = x1 - x0, end = (e, d, off) => [(e < 0 ? x0 + d * ce : x1 - d * ce) + e * off * se, y + P / 2 + off * ce + d * se];
    for (let z = z0 + gap; z < z1 - gap / 2; z += gap) { const r = 1 - Math.abs(z - zm) / half; for (const e of [-1, 1]) { const a = end(e, -ox(e), P / 2 + D * 0.42), b = end(e, m * r - 0.03, P / 2 + D * 0.42); if (m * r > 0.4) k.board([a[0], a[1], z], [b[0], b[1], z], [T, D], { up: [e * se, ce, 0], dice: roll, ...lumber, tie: true }); } }
    const more = (1 - c * ce) / se, less = (1 - c * ce) / s, edge = (o, a, b) => (h) => (o ? -o * a - h * b : 0), [e0, e1, f0, f1] = [edge(ox0, ce, se), edge(ox1, ce, se), edge(oz0, c, s), edge(oz1, c, s)], long = (d, h) => run * d / l - h * more, short = (d, h) => half * d / m - h * less, top = (h) => l + h * s / c, peak = (h) => m + h * (1 / c - ce) / se;
    plane(k, [x0, y + P / 2, z1], [1, 0, 0], [0, s, -c], [0, c, s], -oz1, top, (d, h) => Math.max(e0(h), long(d, h)), (d, h) => wide - Math.max(e1(h), long(d, h)), base, roof);
    plane(k, [x1, y + P / 2, z0], [-1, 0, 0], [0, s, c], [0, c, -s], -oz0, top, (d, h) => Math.max(e1(h), long(d, h)), (d, h) => wide - Math.max(e0(h), long(d, h)), base, roof);
    plane(k, [x1, y + P / 2, z1], [0, 0, -1], [-ce, se, 0], [se, ce, 0], -ox1, peak, (d, h) => Math.max(f1(h), short(d, h)), (d, h) => 2 * half - Math.max(f0(h), short(d, h)), base, roof);
    plane(k, [x0, y + P / 2, z0], [0, 0, 1], [ce, se, 0], [-se, ce, 0], -ox0, peak, (d, h) => Math.max(f0(h), short(d, h)), (d, h) => 2 * half - Math.max(f1(h), short(d, h)), base, roof);
    for (const e of [-1, 1]) for (const f of [-1, 1]) {
      const at = (d) => { const u = long(d, skin); return [e < 0 ? x0 + u : x1 - u, y + P / 2 + d * s + skin * c, zm + f * (half - d * c + skin * s)]; }, a = at(Math.max(-oz(f), (-ox(e) * se - skin * (c - ce)) / s)), b = at(top(skin)), way = b.map((v, i) => v - a[i]);
      for (const [N, i, to] of [[[0, c, f * s], 0, -e], [[e * se, ce, 0], 2, -f]]) { // along it, on either slope
        let U = [N[1] * way[2] - N[2] * way[1], N[2] * way[0] - N[0] * way[2], N[0] * way[1] - N[1] * way[0]];
        const n = Math.hypot(...U) * Math.sign(U[i] * to);
        U = U.map((v) => v / n);
        k.board(a.map((v, j) => v + U[j] * w / 2), b.map((v, j) => v + U[j] * w / 2), [t, w], { up: U, cut: 1.1, dice: roll, ...cap(roof) });
      }
    }
    for (const e of [-1, 1]) { const a = lie(e, -oz(e), P / 2 + D * 0.42), b = end(e, -ox(e), P / 2 + D * 0.42); if (oz(e)) k.board([x0 - ox0, a[0] - 0.02, a[1] + e * 0.015], [x1 + ox1, a[0] - 0.02, a[1] + e * 0.015], [0.025, 0.17], { dice: roll, ...fascia }); if (ox(e)) k.board([b[0] + e * 0.015, b[1] - 0.02, z0 - oz0], [b[0] + e * 0.015, b[1] - 0.02, z1 + oz1], [0.025, 0.17], { dice: roll, ...fascia }); }
    const flat = wide - 2 * run, m1 = Math.round(flat / 1.1);
    for (let i = 0; i < m1; i++) for (const e of [-1, 1]) { const p = lie(e, top(skin) - w / 2, skin); k.one([x0 + run + (i + 0.5) * flat / m1, p[0], p[1]], [flat / m1, t, w], { q: k.turnBy([1, 0, 0], [0, c, e * s], [0, -e * s, c]), ...cap(roof) }); }
    return;
  }
  const q = (e) => k.turnBy([1, 0, 0], [0, c, e * s], [0, -e * s, c]), wide = x1 - x0 + ox0 + ox1, cover = (off, t, cw, cl, o) => { // boards, and shingles over them
    const nx = Math.max(1, Math.round(wide / cw)), dx = wide / nx;
    for (const e of [-1, 1]) for (let long = l + oz(e) + off * s / c, nl = Math.max(1, Math.round(long / cl)), dl = long / nl, j = 0; j < nl; j++) for (let i = 0; i <= nx; i++) {
      const a = Math.max(0, i - (j % 2) / 2) * dx, b = Math.min(nx, i + 1 - (j % 2) / 2) * dx, p = lie(e, -oz(e) + (j + 0.5) * dl, off + t / 2);
      if (b - a > 0.05) k.one([x0 - ox0 + (a + b) / 2, p[0], p[1]], [b - a, t, dl], { q: q(e), ...o });
    }
  };
  cover(base, BOARD, 1.2 * k.wide, 1.2 * k.wide, { ...osb, tie: true });
  cover(base + BOARD, 0.018, 1.1 * k.wide, 0.59 * k.wide, { m: wood, skin: SKIN.shingles, inner: SKIN.bitumen, tint: roof, innerTint: 0x17181a, out: 2, nail: [9e3, 3e4], lay: 2, few: 3 });
  for (let i = 0, m = Math.max(1, Math.round(wide / 1.1)), d = wide / m; i < m; i++) for (const e of [-1, 1]) { const p = lie(e, l + skin * s / c - w / 2, skin); k.one([x0 - ox0 + (i + 0.5) * d, p[0], p[1]], [d, t, w], { q: q(e), ...cap(roof) }); }
  for (const e of [-1, 1]) if (oz(e)) { const a = lie(e, -oz(e), P / 2 + D * 0.42); k.board([x0 - ox0, a[0] - 0.02, a[1] + e * 0.015], [x1 + ox1, a[0] - 0.02, a[1] + e * 0.015], [0.025, 0.17], { dice: roll, ...fascia }); }
  for (const x of [...(ox0 && !on[0] ? [x0 - ox0 - 0.013] : []), ...(ox1 && !on[1] ? [x1 + ox1 + 0.013] : [])]) for (const e of [-1, 1]) { const a = lie(e, -oz(e), P / 2 + D * 0.52), b = lie(e, l, P / 2 + D * 0.52); k.board([x, ...a], [x, ...b], [0.025, 0.2], { up: up(e), cut: 3, dice: roll, ...paint(0xb9b7ae, wood, { nail: [2e4, 4e4] }), tie: true, lay: 3, few: 4 }); }
  if (ends) for (const [x, e, runs] of [[x0, -1, on[0]], [x1, 1, on[1]]]) if (ox(e) && !runs) gable(k, x, e, z0, z1, y, rise, ends, roll);
}

/** A roof that goes up all the way from z0 to z1, with the walls it needs on its high side and left and right. */
export function lean(k, [x0, z0], [x1, z1], y, rise, { over = 0.35, roof = 0x3c3f45, roll, ends = {}, gap = 0.6 * k.wide, held = false } = {}) { // held: up there it leans on something. over: as in trusses()
  const [ox0, low, ox1, oz1] = four(over), top = held ? 0 : oz1, run = z1 - z0, l = Math.hypot(run, rise), c = run / l, s = rise / l, D = 0.16, n = Math.max(2, Math.round((x1 - x0) / gap)), wide = x1 - x0, deep = SIDE + BOARD + W / 2, lie = (d, off) => [y + off * c + d * s, z0 + d * c - off * s];
  for (let i = 0; i <= n; i++) { const x = Math.max(x0 + T / 2, Math.min(x1 - T / 2, x0 + wide * i / n)), a = lie(-low, D / 2), b = lie(l + top, D / 2); k.board([x, a[0], a[1]], [x, b[0], b[1]], [T, D], { up: [0, c, -s], dice: roll, ...lumber, tie: true }); }
  plane(k, [x1, y, z0], [-1, 0, 0], [0, s, c], [0, c, -s], -low, (h) => l + (held || !top ? h * s / c : top), () => -ox1, () => wide + ox0, D + 0.004, roof);
  if (held) { const h = D + 0.004 + BOARD + 0.018 + 0.01, p = lie(l + h * s / c - 0.08, h); k.board([x0 - ox0, ...p], [x1 + ox1, ...p], [0.014, 0.16], { up: [0, s, c], cut: 1.1, dice: roll, ...cap(roof) }); } // its half of the ridge
  const outside = { m: wood, skin: ends.skin ?? SKIN.siding, tint: ends.tint, inner: SKIN.lumber, innerTint: 0xb0a080, out: 4, nail: [5e3, 2e4], lay: 2, few: 4, tie: true }, skins = [[Math.max(2, Math.round(rise / 0.175)), 0, SIDE, 2.2, outside], [Math.max(1, Math.round(rise / 0.3)), SIDE, BOARD, 1.2, { ...osb, tie: true }]];
  for (let x = x0 + 0.3; x < x1 - 0.1; x += 0.45) k.board([x, y, z1 - deep], [x, y + rise - 0.02, z1 - deep], [T, W], { up: [0, 0, 1], dice: roll, ...lumber, tie: true });
  for (const [rows, off, t, long, o] of skins) for (let r = 0; r < rows; r++) {
    const h = rise / rows, y0 = y + 0.004 + (r + 0.5) * h, m = Math.max(1, Math.round(wide / long)), low = run * (1 - r / rows), high = run * (1 - (r + 1) / rows), mean = (low + high) / 2, u = Math.max(1, Math.round(mean / long));
    if (!held) for (let i = 0; i < m; i++) k.one([x0 + (i + 0.5) * wide / m, y0, z1 - off - t / 2], [wide / m, h, t], o);
    for (const [x, e, far] of [[x0, -1, ox0], [x1, 1, ox1]]) for (let i = 0; far && i < u; i++) { const slant = [e < 0 && !i ? low - high : 0, e > 0 && i === u - 1 ? low - high : 0]; k.one([x - e * (off + t / 2), y0, z1 - SIDE - BOARD - mean / 2 - e * ((i + 0.5) / u - 0.5) * mean], [mean / u, h, t], { q: k.turnTo([0, 0, -e]), ...(slant[0] || slant[1] ? { slant } : {}), ...o }); }
  }
  for (const [x, e, far] of [[x0, -1, ox0], [x1, 1, ox1]]) for (let z = z0 + 0.6; far && z < z1 - 0.2; z += 0.6) { const top = rise * (z - z0) / run; if (top > 0.3) k.board([x - e * deep, y, z], [x - e * deep, y + top - 0.01, z], [T, W], { up: [1, 0, 0], dice: roll, ...lumber, tie: true }); }
}

/** The triangle of wall under the end of a roof. */
function gable(k, x, e, z0, z1, y, rise, { tint, skin = SKIN.siding, m = wood }, roll) {
  const w = z1 - z0, rows = Math.max(3, Math.round((rise - 0.1) / (k.wide > 1 ? 0.35 * k.wide : 0.175))), h = rise / rows, turn = k.turnTo([0, 0, -e]);
  for (let u = 0.6; u < w - 0.3; u += 0.6) { const top = rise * (1 - Math.abs(2 * u / w - 1)); if (top > 0.3) k.board([x - e * (SKINS + T + W / 2), y + 0.12, z0 + u], [x - e * (SKINS + T + W / 2), y + top + 0.05, z0 + u], [T, W], { up: [1, 0, 0], dice: roll, ...lumber, tie: true }); }
  const strip = (dy, count, off, t, long, o) => {
    for (let r = 0; r < count; r++) {
      const a = r * dy, b = Math.min(rise, a + dy), wl = w * (1 - a / rise), wh = w * (1 - b / rise), wide = (wl + wh) / 2, s = (wl - wh) / 2, n = Math.max(1, Math.round(wide / long));
      for (let i = 0; i < n; i++) k.one([x - e * (off + t / 2), y + 0.004 + (a + b) / 2, (z0 + z1) / 2 + -e * ((i + 0.5) / n - 0.5) * wide], [wide / n, b - a, t], { q: turn, ...(!i || i === n - 1 ? { slant: [i ? 0 : s, i === n - 1 ? s : 0] } : {}), tie: true, ...o });
    }
  };
  strip(h, rows, 0, SIDE, 2.2, { m, skin, tint, inner: SKIN.lumber, innerTint: 0xb0a080, out: 4, nail: [5e3, 2e4], lay: 2, few: 4 });
  const few = Math.max(4, Math.round(rise / 0.32)); // they are cut at a slant, too
  strip(rise / few, few, SIDE, BOARD, 1.2, osb);
}

/** A chimney of real courses: a shaft with a hollow inside. */
export function chimney(k, [x, z], w, d, h, { roll, skin = SKIN.brick, ...more } = {}) {
  const t = 0.21, c = 0.2, rows = Math.round(h / c), m = { m: brick, skin, firm: 0.9, ...more };
  for (let r = 0; r < rows; r++) {
    const y = (r + 0.5) * h / rows, dy = h / rows, a = r % 2;
    for (const s of [-1, 1]) {
      const L = a ? w : w - 2 * t, M = a ? d - 2 * t : d, n = Math.max(1, Math.round(L / 0.45)), o = Math.max(1, Math.round(M / 0.45));
      for (let i = 0; i < n; i++) k.one([x + ((i + 0.5) / n - 0.5) * L, y, z + s * (d - t) / 2], [L / n, dy, t], m);
      for (let i = 0; i < o; i++) k.one([x + s * (w - t) / 2, y, z + ((i + 0.5) / o - 0.5) * M], [t, dy, M / o], m);
    }
  }
  k.one([x, h + 0.05, z], [w + 0.12, 0.1, d + 0.12], { m: concrete, skin: SKIN.formed, firm: 1 });
}

// ------------------------------------------------ what people have in their houses

const cloth = (tint) => ({ m: plastic, skin: SKIN.carpet, tint, full: 0.2 }), stand = (tint, m = wood) => paint(tint, m, { full: 0.35 }), loose = { nail: [250, 250] };
export const THINGS = {
  sofa: (k, roll) => { // a frame, two arms, and six cushions that lie on it loosely
    const dye = [0x465468, 0x35393e, 0x8d8371, 0x4c5746, 0x4f3527, 0xa8a092][Math.floor(roll() * 6)], c = { ...cloth(dye), dye };
    k.one([0, 0.128, -0.018], [1.68, 0.255, 0.87], c).one([0, 0.483, -0.376], [1.68, 0.455, 0.154], c);
    for (const x of [-0.92, 0.92]) k.one([x, 0.315, -0.013], [0.16, 0.63, 0.874], c);
    for (const x of [-0.56, 0, 0.56]) k.one([x, 0.352, 0.076], [0.558, 0.194, 0.75], { ...c, ...loose }).one([x, 0.66, -0.136], [0.558, 0.42, 0.324], { ...c, ...loose });
  },
  bed: (k, roll) => { // the mattress, the duvet and the pillows only lie on it
    const wood = stand(0x4a3626), white = { ...cloth(0xb5b2a8), ...loose }, dye = [0x7d8a99, 0x5b6b57, 0xa39a8a, 0x7a4f4a, 0x39434f, 0xc2bdb2][Math.floor(roll() * 6)];
    k.one([0, 0.145, 0.045], [1.62, 0.29, 1.99], wood).one([0, 0.54, -1], [1.62, 1.08, 0.08], wood).one([0, 0.405, 0.02], [1.48, 0.23, 1.94], white).one([0, 0.607, 0.273], [1.58, 0.175, 1.525], { ...cloth(dye), ...loose, dye });
    for (const x of [-0.37, 0.37]) k.one([x, 0.69, -0.78], [0.7, 0.34, 0.34], white);
  },
  table: (k) => { k.one([0, 0.7535, 0], [1.6, 0.033, 0.9], { ...stand(0x6b4a2c), skin: SKIN.floor }); for (const x of [-0.728, 0.728]) for (const z of [-0.388, 0.388]) k.one([x, 0.368, z], [0.12, 0.737, 0.12], stand(0x5a3d24)); },
  chair: (k) => {
    k.one([0, 0.475, 0.037], [0.46, 0.03, 0.43], stand(0x5a3d24)).one([0, 0.72, -0.197], [0.42, 0.46, 0.06], stand(0x5a3d24));
    for (const x of [-0.19, 0.19]) for (const z of [-0.18, 0.224]) k.one([x, 0.23, z], [0.045, 0.46, 0.06], stand(0x4c331e));
  },
  shelf: (k, roll) => { // the books stand in it loosely
    const wood = stand(0x6b4a2c), book = () => ({ ...stand([0x7a2f27, 0x2f4a63, 0x59613a, 0x8a7a55, 0x3b3f45][Math.floor(roll() * 5)]), nail: [120, 120] });
    for (const x of [-0.485, 0.485]) k.one([x, 0.9, 0], [0.03, 1.8, 0.3], wood);
    for (const y of [0.085, 0.434, 0.77, 1.102, 1.431, 1.785]) k.one([0, y, 0.01], [0.94, 0.03, 0.28], wood);
    k.one([0, 0.9, -0.14], [0.94, 1.8, 0.02], wood);
    for (const y of [0.1, 0.449, 0.785, 1.117, 1.446]) for (const x of [-0.313, 0, 0.313]) k.one([x, y + 0.115, 0.01], [0.31, 0.23, 0.2], book());
  },
  fridge: (k) => { const m = stand(0x8b9093, sheet), door = { ...m, nail: [3e3, 3e3] }; k.one([0, 0.875, -0.05], [0.76, 1.75, 0.64], m).one([0, 0.66, 0.32], [0.76, 1.12, 0.1], door).one([0, 1.48, 0.32], [0.76, 0.5, 0.1], door); },
  counter: (k) => { // cabinets, a sink, drawers and a stove
    const white = stand(0xa9a79c), front = { ...white, nail: [2e3, 2e3] }, top = { m: MADE.stone, skin: SKIN.stucco, tint: 0x4c4a48 }, steel = stand(0x8b9093, sheet);
    for (const [x, w] of [[-1.208, 0.784], [-0.304, 1.024], [0.4975, 0.579]]) k.one([x, 0.425, -0.0325], [w, 0.85, 0.555], white);
    k.one([1.1935, 0.465, -0.0325], [0.813, 0.93, 0.555], steel).one([-0.407, 0.89, 0], [2.386, 0.08, 0.62], { ...top, nail: [4e4, 6e4] }).one([-0.33, 1.05, -0.12], [0.1, 0.24, 0.24], { ...steel, nail: [4e4, 4e4] });
    for (const [x, y, w, h] of [[-1.195, 0.345, 0.75, 0.51], [-1.195, 0.755, 0.75, 0.19], [-0.565, 0.497, 0.5, 0.7], [-0.05, 0.497, 0.52, 0.7], [0.495, 0.276, 0.55, 0.26], [0.495, 0.53, 0.55, 0.23], [0.495, 0.746, 0.55, 0.19]]) k.one([x, y, 0.262], [w, h, 0.034], front);
    k.one([1.185, 0.49, 0.275], [0.78, 0.72, 0.06], { ...steel, nail: [3e3, 3e3] });
  },
  kitchen: (k) => { // and more cabinets on the wall above it
    const from = k.list.length;
    THINGS.counter(k);
    modeled(k.list.slice(from), 'counter');
    for (let i = 0; i < 4; i++) k.one([-1.2 + 0.8 * i, 1.75, -0.13], [0.79, 0.62, 0.32], { ...stand(0xa9a79c), hung: true, tie: true, nail: [6e4, 1.2e5], lay: 2, few: 4 });
  },
  bath: (k) => { const m = { m: MADE.sheet, skin: SKIN.paint, tint: 0xb9b8b2 }; k.one([0, 0.27, 0], [1.6, 0.54, 0.75], m).one([0.7, 0.6, 0], [0.19, 0.12, 0.08], { ...m, nail: [4e4, 4e4] }); },
  toilet: (k) => { // the foot, the bowl, the lid, and the tank behind it
    const m = { m: MADE.stone, skin: SKIN.paint, tint: 0xb9b8b2 };
    k.one([0, 0.105, 0], [0.34, 0.21, 0.6], m).one([0, 0.318, 0], [0.386, 0.216, 0.64], m).one([0, 0.446, 0.103], [0.38, 0.04, 0.44], { ...m, m: plastic, nail: [4e3, 4e3], full: 0.6 }).one([0, 0.605, -0.222], [0.408, 0.358, 0.21], { ...m, nail: [2e4, 4e4] });
  },
  tv: (k) => { for (const [x, w] of [[-0.48, 0.44], [0, 0.52], [0.48, 0.44]]) k.one([x, 0.21, 0], [w, 0.42, 0.4], stand(0x33302c)); k.one([0, 0.79, -0.02], [1.2, 0.74, 0.1], { ...stand(0x0c0d0f, plastic), nail: [900, 900] }); },
  dresser: (k) => { // the fronts of six drawers
    const wood = stand(0x5d452d);
    for (const x of [-0.275, 0.275]) { k.one([x, 0.456, -0.025], [0.55, 0.912, 0.47], wood); for (const y of [0.228, 0.485, 0.742]) k.one([x * 0.931, y, 0.235], [0.485, 0.238, 0.05], { ...wood, nail: [2e3, 2e3] }); }
  },
  desk: (k) => { // one sits at the side away from the front, with one's back to the wall
    const gray = stand(0x4c4f52, sheet), black = { ...stand(0x0e0f11, plastic), full: 0.3, nail: [500, 500] };
    k.one([0, 0.737, 0], [1.5, 0.03, 0.75], stand(0x8f8a7c)); for (const x of [-0.735, 0.735]) k.one([x, 0.361, 0], [0.03, 0.722, 0.74], gray); k.one([-0.521, 0.33, -0.04], [0.39, 0.62, 0.6], gray).one([0, 0.564, 0.28], [1.44, 0.316, 0.034], gray);
    k.one([0.03, 0.95, 0.17], [0.62, 0.396, 0.08], black).one([0.07, 0.766, -0.15], [0.5, 0.027, 0.2], black).one([0.545, 0.766, -0.1], [0.236, 0.027, 0.33], { ...stand(0xb9b8b2), nail: [100, 100] }).one([-0.27, 0.772, -0.197], [0.1, 0.04, 0.16], black);
    k.at([0, 0, -0.75], 0, () => { const from = k.list.length; THINGS.chair(k); modeled(k.list.slice(from), 'chair'); });
  },
  cabinet: (k) => k.one([0, 0.66, 0], [0.9, 1.32, 0.45], { ...stand(0x777b7c, sheet) }),
};
/** Puts a piece of furniture somewhere. */
const backs = {};
/** How far a piece of furniture reaches back from its middle: its back goes to the wall. */
export const BACK = (what) => backs[what] ??= (() => { const k = new Kit(); THINGS[what](k, () => 0.5); return Math.max(...k.list.map((b) => b.s[2] / 2 - b.p[2])); })();
let items = 0;
export const FURNITURE = (k, what, at, turn, roll) => { const from = k.list.length; items++; k.at(at, turn, () => THINGS[what](k, roll)); const all = k.list.slice(from); for (const b of all) b.item = items; modeled(all.filter((b) => !b.style), what); }; // item: which pieces belong together

/** A whole house. w: along the front, d: deep. */
export function house(k, { w = 11, d = 8.2, floors = 2, rise = 2.7, siding = 0x8d979b, roof = 0x3a3c40, trim = 0xb9b7ae, front, seed = 7 } = {}) {
  const roll = dice(seed), X = w / 2, Z = d / 2, H = 2.625, base = 0.3, deck = 0.3, side = { tint: siding, trim }, win = (at, ww = 1, y = 0.75, h = 1.35, pane = 1) => ({ at, w: ww, y, h, pane, frame: trim });
  k.fill([-X - 0.05, 0, -Z - 0.05], [X + 0.05, base, Z + 0.05], [1.3, base, 1.3], { m: concrete, skin: SKIN.formed, firm: 1.5 });
  const i0 = SIDE + BOARD + W + WALLBOARD, y = (f) => base + f * (H + deck);
  for (let f = 0; f < floors; f++) {
    const y0 = y(f), inside = [0xa39f92, 0x9aa19a, 0xa3a097][f % 3];
    const rows = { front: f ? [win(1, 1.1), win(w / 2 - 0.55, 1.1), win(w - 2.1, 1.1)] : front ?? [win(0.9, 1.5, 0.6, 1.5, 2), { at: w / 2 - 0.5, w: 1, y: 0, h: 2.05, door: 0x6e2f26 }, win(w - 2.8, 1.9, 0.6, 1.5, 2)], back: f ? [win(1.2), win(w - 2.2)] : [win(1.2, 1.4, 0.95, 1.1, 2), { at: w / 2 + 0.6, w: 1.8, y: 0.05, h: 2, pane: 2, up: 1, frame: trim }], left: [win(1.4), win(d - 2.6)], right: [win(1.4), win(d - 2.6)] };
    framed(k, [-X, Z], [X, Z], y0, H, { holes: rows.front, siding: side, inside, roll, below: f ? deck : 0 });
    framed(k, [X, -Z], [-X, -Z], y0, H, { holes: rows.back, siding: side, inside, roll, below: f ? deck : 0 });
    const s = SIDE + BOARD + W + WALLBOARD;
    framed(k, [X, Z - s], [X, -Z + s], y0, H, { holes: rows.right, siding: side, inside, roll, below: f ? deck : 0 });
    framed(k, [-X, -Z + s], [-X, Z - s], y0, H, { holes: rows.left, siding: side, inside, roll, below: f ? deck : 0 });
    const low = y0 - (f ? deck : 0), long = (y0 + H - low) / 2;
    for (const x of [-X, X]) for (const z of [-Z, Z]) for (let j = 0; j < 2; j++) k.one([x + Math.sign(x) * 0.012, low + (j + 0.5) * long, z], [0.024, long, 0.12], { ...paint(trim), tie: true, nail: [2e4, 4e4], lay: 3, few: 5 }); // corner boards
    // the walls inside: one that carries the joists, and two across
    framed(k, [-X + i0, 0.35], [X - i0, 0.35], y0, H, { holes: [{ at: 1.6, w: 0.95, y: 0, h: 2.05 }, { at: w - 3.4, w: 0.95, y: 0, h: 2.05 }], inside, roll, gap: 0.55 });
    framed(k, [-0.9, Z - i0], [-0.9, 0.35 + 0.001], y0, H, { holes: [{ at: 1.2, w: 0.9, y: 0, h: 2.05 }], inside, roll, gap: 0.55 });
    framed(k, [1.6, 0.35 - 0.126], [1.6, -Z + i0], y0, H, { holes: [{ at: 1, w: 0.9, y: 0, h: 2.05 }], inside, roll, gap: 0.55 });
    if (f < floors - 1) joists(k, [-X + SKINS, -Z + SKINS], [X - SKINS, Z - SKINS], y(f + 1), { deep: deck - BOARD - WALLBOARD, roll, hole: { x0: -0.75, x1: 1.45, z0: -Z + 0.6, z1: -0.1 } });
    const put = (what, x, z, a = 0) => FURNITURE(k, what, [x, y0 + 0.001, z], a, roll), pi = Math.PI;
    if (!f) {
      put('sofa', 3.2, 0.95); put('tv', 3.2, Z - 0.55, pi); put('table', -3.2, 2.1); put('chair', -3.6, 1.3); put('chair', -2.8, 1.3); put('chair', -3.6, 2.9, pi); put('chair', -2.8, 2.9, pi);
      put('kitchen', -2.84, -Z + i0 + 0.3); put('fridge', -X + 0.65, -Z + 0.62); put('shelf', 4.4, -0.05, pi); put('toilet', 2.4, -Z + 0.6); put('dresser', 4.6, -Z + 0.5);
      for (let i = 0; i < 12; i++) k.one([0.35, 0.3 + y0 - base + 0.0 + (i + 1) * (H + deck) / 13 - 0.02, -0.35 - 0.02 - i * 0.24], [1, 0.04, 0.27], { ...lumber, skin: SKIN.floor, tie: true }); // the stairs
      for (const x of [-0.17, 0.87]) k.board([x, y0 + 0.1, -0.12], [x, y(1) - 0.32, -0.35 - 12 * 0.24], [0.04, 0.26], { dice: roll, ...lumber, tie: true });
    } else {
      put('bed', -3.4, 2.05, pi / 2); put('dresser', -1.6, Z - 0.5, pi); put('bed', 3.2, 2.4); put('shelf', X - 0.4, 1.1, -pi / 2); put('bed', -3.6, -2.2, pi / 2); put('bath', 3.9, -Z + 0.6); put('toilet', 2.2, -Z + 0.55); put('dresser', 3.6, -0.15, pi);
    }
  }
  const top = y(floors) - deck;
  trusses(k, [-X, -Z], [X, Z], top, rise, { roof, roll, ends: { tint: siding } });
  const nx = Math.round((w - 2 * i0) / 1.2), nz = Math.round((d - 2 * i0) / 1.2);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) k.one([-X + i0 + (i + 0.5) * (w - 2 * i0) / nx, top - WALLBOARD / 2, -Z + i0 + (j + 0.5) * (d - 2 * i0) / nz], [(w - 2 * i0) / nx, WALLBOARD, (d - 2 * i0) / nz], { ...drywall(0xa8a59a), tie: true });
  chimney(k, [X + 0.42, -0.9], 0.8, 1, top + rise + 1.1, { roll });
  // the porch
  const step = 1.5 * (w + 0.1) / Math.round((w + 0.1) / 1.3); // as wide as three blocks of the foundation, so that it covers each of them all or not at all
  k.fill([-step, 0, Z + 0.05], [step, base, Z + 1.7], [step / 1.5, base, 0.83], { m: concrete, skin: SKIN.formed }).fill([-0.9, 0, Z + 1.7], [0.9, 0.15, Z + 2.05], [0.9, 0.15, 0.35], { m: concrete, skin: SKIN.formed });
  for (const x of [-1.5, 1.5]) k.drums([x, Z + 1.5], [[0.09, base], [0.085, base + 1.25], [0.08, base + 2.5]], paint(trim, wood, { firm: 2 }));
  k.board([-1.65, base + 2.59, Z + 1.5], [1.65, base + 2.59, Z + 1.5], [0.14, 0.18], { ...paint(trim, wood, { firm: 3 }), dice: roll });
  for (let i = 0; i < 6; i++) k.board([-1.6 + 0.64 * i, base + 2.73, Z], [-1.6 + 0.64 * i, base + 2.73, Z + 1.75], [T, 0.1], { ...lumber, tie: true });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) k.one([-1.17 + 1.17 * i, base + 2.79, Z + 0.44 + 0.88 * j], [1.17, BOARD, 0.88], osb).one([-1.17 + 1.17 * i, base + 2.809, Z + 0.44 + 0.88 * j], [1.17, 0.018, 0.88], { m: wood, skin: SKIN.shingles, tint: roof, out: 2, nail: [9e3, 3e4], lay: 2 });
}
