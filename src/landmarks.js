// Buildings nobody can guess from an outline have a plan of their own. Where they stand and how high they are is what the government's laser scan saw.
import { MADE, SKIN, facing } from './kit.js';

const { concrete, wood, steel, plastic } = MADE;

/** By their number in OpenStreetMap. off: the middle, in meters east and south of the middle of the box around its outline; way: where its long axis points, east and south; half: half as long and half as wide as that; rim: how far it is from an
 *  ellipse, see swell(); roof: how high the top is over the ground, at x along the axis and z across it: [1, x, z, x2, z2, xz]; rest: how many times its pieces it costs, see bill.js. */
export const LANDMARKS = {
  w1299443978: { kind: 'egg', off: [-0.77, -3.73], way: [0.6095, -0.7928], half: [43.3, 30.52], rim: [-0.0048, 0.0118, -0.0085, 0.0302], rest: 40, roof: [34.04, -0.1365, 0.00586, -0.00421, -0.00811, -0.00075], seats: [982, 450] }, // The Egg, Albany, New York
};

/** An egg is no ellipse: so many times as far out is the rim at an angle. */
const swell = ({ rim }) => (a) => rim.reduce((s, v, k) => s + v * Math.cos(k * a), 1);

/** What follows from its measures. */
function shaped(own) {
  const [A, B] = own.half, R = swell(own), n = 48, top = Math.max(...[-1, -0.5, 0, 0.5, 1].map((x) => over(own.roof, x * A, 0)));
  return { own, poly: Array.from({ length: n }, (_, i) => { const a = -2 * Math.PI * i / n; return [A * R(a) * Math.cos(a), B * R(a) * Math.sin(a)]; }), floors: 6, H: top / 6, tall: top + 0.5, size: Math.PI * A * B }; // inside is to the right of the way
}

/** The same as survey() in real.js says of a house. ring: its outline, [x, z] in meters. */
export function landmark(b, ring) {
  const own = LANDMARKS[b.id], mid = [0, 1].map((k) => (Math.min(...ring.map((p) => p[k])) + Math.max(...ring.map((p) => p[k]))) / 2 + own.off[k]);
  return { id: b.id, name: b.name, kind: own.kind, at: mid, turn: -Math.atan2(own.way[1], own.way[0]), rise: 0, base: 0.25, dye: null, seen: null, seed: 7, made: 'concrete', old: false, layers: null, firm: 1, parts: [null], ...shaped(own) };
}

/** The numbers that fit best: M times them is y, or nearly. */
export function best(M, y) {
  const n = M[0].length, A = Array.from({ length: n }, (_, i) => [...Array.from({ length: n }, (_, j) => M.reduce((s, r) => s + r[i] * r[j], 0)), M.reduce((s, r, k) => s + r[i] * y[k], 0)]);
  for (let i = 0; i < n; i++) {
    const p = A.slice(i).reduce((m, r, k) => (Math.abs(r[i]) > Math.abs(A[m][i]) ? i + k : m), i);
    [A[i], A[p]] = [A[p], A[i]];
    if (Math.abs(A[i][i]) < 1e-9) return null;
    for (let k = 0; k < n; k++) if (k !== i) { const q = A[k][i] / A[i][i]; for (let j = i; j <= n; j++) A[k][j] -= q * A[i][j]; }
  }
  return A.map((r, i) => r[n] / r[i]);
}

/** Google's picture of it is not where the maps have it to the meter, and smooth concrete without a pattern bulges in there. What breaks has to lie right behind the picture, so the plan follows that one: where the rim is, and how high the top.
 *  high(x, z): how high the picture is at a spot in the plan's own measure, or null. Gives { by: [x, z] so far beside its place, floor, plan: what changes in the plan }, or null when there is something else. */
export async function like({ own }, high, breathe = null) {
  const [A, B] = own.half, R = swell(own), n = 24, angles = Array.from({ length: n }, (_, i) => 2 * Math.PI * i / n), spot = (a, f) => [A * R(a) * Math.cos(a) * f, B * R(a) * Math.sin(a) * f], ring = angles.map((a) => high(...spot(a, 1.16))).filter((h) => h !== null).sort((a, b) => a - b), floor = ring[ring.length >> 1];
  if (ring.length < n / 2) return null;
  const inside = (a, f) => { const h = high(...spot(a, f)); return h !== null && h > floor + 8 && h < floor + 60; }, M = [], far = [];
  for (const a of angles) {
    await breathe?.();
    if (!inside(a, 0.72)) continue;
    let from = 0.72, to = 0.8;
    while (to < 1.36 && inside(a, to)) { from = to; to += 0.08; }
    if (to >= 1.36) continue; // another house right behind it
    for (let k = 0; k < 6; k++) { const m = (from + to) / 2; if (inside(a, m)) from = m; else to = m; }
    const [x, z] = spot(a, 1), l = Math.hypot(x / A ** 2, z / B ** 2), nx = x / A ** 2 / l, nz = z / B ** 2 / l; // which way it looks out there
    M.push([nx, nz, 1]);
    far.push(((from + to) / 2 - 1) * (x * nx + z * nz));
  }
  if (M.length < 0.6 * n) return null;
  let s = best(M, far);
  if (!s) return null;
  const near = M.map((r, k) => Math.abs(r[0] * s[0] + r[1] * s[1] + s[2] - far[k])), good = [...near].sort((a, b) => a - b)[Math.floor(0.75 * near.length)] + 0.01;
  s = best(M.filter((_, k) => near[k] <= good), far.filter((_, k) => near[k] <= good));
  if (!s || Math.hypot(s[0], s[1]) > 10 || Math.abs(s[2]) > 3) return null;
  const row = (x, z) => [1, x, z, x * x, z * z, x * z], half = own.half.map((v) => v + s[2]);
  let seen = [];
  for (const f of [0, 0.28, 0.52, 0.72, 0.88]) for (const a of f ? angles.filter((_, i) => i % 2 === 0) : [0]) { const [x, z] = spot(a, f), h = high(x + s[0], z + s[1]); if (h !== null) seen.push([x, z, h - floor]); }
  await breathe?.();
  let roof = own.roof;
  for (const least of [6, 1.5, 0.8]) {
    const some = seen.filter(([x, z, h]) => Math.abs(h - over(roof, x, z)) < (least === 6 ? 9 : least));
    if (some.length < 24) break;
    roof = best(some.map(([x, z]) => row(x, z)), some.map((p) => p[2])) ?? roof;
    seen = least === 6 ? seen : some;
  }
  if (angles.some((a) => Math.abs(over(roof, ...spot(a, 0.9)) - over(own.roof, ...spot(a, 0.9))) > 9)) roof = own.roof;
  return { by: [s[0], s[1]], floor, plan: shaped({ ...own, half, roof }) };
}

/** How high the top of it is at a spot. */
export const over = ([a, b, c, d, e, f], x, z) => a + b * x + c * z + d * x * x + e * z * z + f * x * z;

const sub = (a, b) => a.map((v, k) => v - b[k]), add = (a, b, t = 1) => a.map((v, k) => v + t * b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

/** Two theaters in a bowl of concrete that stands on a stem. The bowl is half an egg whose rim leans; a beam in the rim, its girdle, holds it together, and a shallow dome closes it. It is a bit smaller than the real one, or it would stick out of Google's picture here and there. tiles: from real.js. */
export function egg(k, { own }, { tiles }) {
  const IN = 0.5, [A, B] = own.half.map((v) => v - IN), R = swell(own), top = (x, z) => over(own.roof, x, z) - IN, N = 72, ROWS = 15, NECK = 3.2, S0 = 0.34, T = 0.32, F0 = Math.asin(S0), LOBBY = 8, list = k.list;
  const rim = (a) => top(A * R(a) * Math.cos(a), B * R(a) * Math.sin(a)), t0 = 1 - Math.cos(F0), wide = (t) => Math.sqrt(Math.max(0, 1 - (1 - t0 - (1 - t0) * t) ** 2)); // how wide the bowl is, a part of the way from the neck (0) up to the rim (1)
  const spot = (a, t) => { const s = wide(t) * R(a); return [A * s * Math.cos(a), NECK + t * (rim(a) - NECK), B * s * Math.sin(a)]; };
  const shell = { m: concrete, skin: SKIN.formed, tint: 0xe2dccd, inner: SKIN.planks, innerTint: 0x8a6248, out: 4, dress: true }, join = (a, b, hold, r = 0.4) => { const n = sub(list[a].p, list[b].p); k.joints.push({ a, b, at: add(list[b].p, n, 0.5), n: unit(n), r, hold }); };
  /** A flat piece between four corners, seen from outside: low left, low right, high left, high right. Its outside lies on them, and as it is as wide on the inside, where the circle is smaller, it is a bit narrower than that. */
  const panel = (a, b, c, d, t, o) => {
    const x = unit(add(sub(b, a), sub(d, c))), up = add(sub(c, a), sub(d, b)).map((v) => v / 2), z = unit(cross(x, up)), y = cross(z, x), m = [0, 1, 2].map((i) => (a[i] + b[i] + c[i] + d[i]) / 4), [la, lb, lc, ld] = [a, b, c, d].map((p) => dot(sub(p, m), x)), w = (lb - la + ld - lc) / 2, s = (la + lb + lc + ld) / 4;
    k.one(add(add(m, x, s), z, -t / 2), [w * (1 - t / 24), dot(up, y) - 0.03, t], { q: facing(x, y, z), slant: [lc - la, lb - ld], face: z, ...o });
    return list.length - 1;
  };
  const ring = (n, at) => Array.from({ length: n }, (_, i) => at(2 * Math.PI * i / n, 2 * Math.PI * (i + 1) / n)), round = (l, hold) => l.forEach((i, j) => join(i, l[(j + 1) % l.length], hold));
  // the stem
  let last = null;
  for (let j = 0; j < 2; j++) {
    const y0 = NECK * j / 2 - 0.02, y1 = NECK * (j + 1) / 2, foot = (a, y) => [A * S0 * R(a) * Math.cos(a), y, B * S0 * R(a) * Math.sin(a)], now = ring(N, (a, b) => panel(foot(b, y0), foot(a, y0), foot(b, y1), foot(a, y1), 0.8, { ...shell, firm: 2 }));
    round(now, 4e5);
    if (last) now.forEach((i, q) => join(i, last[q], 6e5));
    last = now;
  }
  // the bowl
  const rows = [], at = (j) => (1 - Math.cos(F0 + (Math.PI / 2 - F0) * j / ROWS) - t0) / (1 - t0);
  for (let j = 0; j < ROWS; j++) {
    const now = ring(N, (a, b) => panel(spot(b, at(j)), spot(a, at(j)), spot(b, at(j + 1)), spot(a, at(j + 1)), T, { ...shell, firm: 0.4 }));
    round(now, 6e4);
    now.forEach((i, q) => join(i, last[q], 6e4));
    rows.push(last = now);
  }
  const all = rows.flat(), near = (i, some, far = 3.4) => { let best = -1, d = far; for (const j of some) { const l = Math.hypot(...sub(list[i].p, list[j].p)); if (l < d) { d = l; best = j; } } return best; }, tie = (i, some, hold, far) => { const j = near(i, some, far); if (j >= 0) join(i, j, hold); };
  // its girdle
  const belt = ring(N, (a, b) => {
    const [p, q] = [a, b].map((v) => { const [x, , z] = spot(v, 1), n = unit([x / A ** 2, 0, z / B ** 2]); return add([x, rim(v) - 0.72, z], n, -T - 0.45); }), x = unit(sub(q, p)), z = unit(cross(x, [0, 1, 0]));
    k.one([0, 1, 2].map((i) => (p[i] + q[i]) / 2), [Math.hypot(...sub(q, p)) - 0.08, 0.8, 0.8], { q: facing(x, cross(z, x), z), m: concrete, skin: SKIN.formed, tint: 0xa7a298, dress: true, firm: 2 });
    return list.length - 1;
  });
  round(belt, 6e5);
  belt.forEach((i, q) => join(i, last[q], 2.5e5));
  // the dome on top, and the girders under it
  const slope = (x, z) => { const [, b, c, d, e, f] = own.roof; return [b + 2 * d * x + f * z, c + 2 * e * z + f * x]; }, oval = (d, n = 48) => Array.from({ length: n }, (_, i) => { const a = -2 * Math.PI * i / n; return [(A - d) * R(a) * Math.cos(a), (B - d) * R(a) * Math.sin(a)]; }), THICK = 0.24, dome = [];
  for (const [x, z, w, d] of tiles(oval(0.62), 2.6)) {
    const [gx, gz] = slope(x, z), y = unit([-gx, 1, -gz]), u = unit([1, gx, 0]), v = cross(u, y);
    k.one(add([x, top(x, z), z], y, -THICK / 2), [w * Math.hypot(1, gx), THICK, d * Math.hypot(1, gz)], { q: facing(u, y, v), m: concrete, skin: SKIN.formed, tint: 0xd4d0c6, dress: true, inner: SKIN.panels, innerTint: 0x77716a, out: 2, tie: true, slab: true, face: y, firm: 0.7 });
    dome.push(list.length - 1);
    if (Math.hypot(x / A, z / B) > 0.82) tie(list.length - 1, belt, 1.5e5, 3);
  }
  const side = (x, d) => { let z = 0; for (let i = 0; i < 4; i++) { const q = R(Math.atan2(z / B, x / A)); z = (B * q - d) * Math.sqrt(Math.max(0, 1 - (x / (A * q - d)) ** 2)); } return z; }; // where the rim is at x, d further in
  for (const x of [-35, -29, -23, -17.5, -12, 14, 19.5, 25, 30.5, 36]) {
    const reach = side(x, 1.5), n = Math.max(2, Math.round(2 * reach / 3)), l = 2 * reach / n, under = (z) => top(x, z) - THICK - 0.42;
    let before = -1;
    for (let i = 0; i < n; i++) {
      const p = [x, under(-reach + i * l), -reach + i * l], q = [x, under(-reach + (i + 1) * l), -reach + (i + 1) * l], u = unit(sub(q, p));
      k.one([0, 1, 2].map((j) => (p[j] + q[j]) / 2), [0.3, 0.6, Math.hypot(...sub(q, p)) - 0.01], { q: facing([1, 0, 0], unit(cross(u, [1, 0, 0])), u), m: steel, skin: SKIN.paint, tint: 0x3c4146 });
      const me = list.length - 1;
      if (before >= 0) join(me, before, 5e5, 0.25);
      tie(me, dome, 1.5e5, 2);
      if (!i || i === n - 1) tie(me, belt, 4e5, 4);
      before = me;
    }
  }
  // inside: how far one can go to both sides at a spot along the axis, at some height
  const inner = (x, y, d) => { // the bowl once more, d meters further in
    const z = side(x, 0), up = (top(x, z) + top(x, -z)) / 2, low = NECK - t0 / (1 - t0) * (up - NECK), h = up - low - d;
    let w = 0;
    for (let i = 0; i < 4; i++) { const q = R(Math.atan2(w / B, x / A)); w = (B * q - d) * Math.sqrt(Math.max(0, 1 - (x / (A * q - d)) ** 2 - (Math.max(0, up - y) / h) ** 2)); }
    return w;
  }, room = (x, y) => inner(x, y, y > top(x, side(x, 0)) - 4 ? T + 1 : T + 0.12); // up there the girdle is in the way
  /** A wall across, from y up to the dome. open: [half as wide, how high] a hole in its middle. */
  const wall = (x, y, t, o, open = null) => {
    const rows2 = (a, b, hole) => Array.from({ length: Math.max(1, Math.round((b - a) / 2.6)) }, (_, j, n = Math.max(1, Math.round((b - a) / 2.6))) => [a + (b - a) * j / n, a + (b - a) * (j + 1) / n, hole]), high = top(x, 0);
    for (const [y0, y2, hole] of open ? [...rows2(y, y + open[1], open[0]), ...rows2(y + open[1], high, 0)] : rows2(y, high, 0)) {
      const reach = Math.min(...[x - t / 2, x + t / 2].flatMap((v) => [room(v, y0), room(v, y2)]));
      for (const [from, to] of hole ? [[-reach, -hole], [hole, reach]] : [[-reach, reach]]) for (let i = 0, m = Math.max(1, Math.round((to - from) / 2.6)), l = (to - from) / m; i < m && l > 0.3; i++) {
        const z0 = from + i * l, z1 = z0 + l, y1 = Math.min(y2, Math.min(...[z0, z1].flatMap((z) => [x - t / 2, x + t / 2].map((v) => top(v, z)))) - THICK * 1.35);
        if (y1 - y0 < 0.3) continue;
        k.one([x, (y0 + y1) / 2, (z0 + z1) / 2], [t, y1 - y0, l], { m: concrete, ...o });
        const me = list.length - 1;
        if (y1 < y2 - 0.01 || y2 === high) tie(me, dome, 1.5e5, 3);
        if (z0 < 0.01 - reach || z1 > reach - 0.01) tie(me, all, 1.5e5, 3.6);
      }
    }
  };
  // the lobby, on columns that stand in the stem, and on the bowl
  const edge = Array.from({ length: 48 }, (_, i) => { const a = 2 * Math.PI * i / 48, up = rim(a), low = NECK - t0 / (1 - t0) * (up - NECK), s = Math.sqrt(1 - ((up - LOBBY + 0.3) / (up - low - T - 0.35)) ** 2); return [(A - T - 0.35) * R(a) * s * Math.cos(a), -(B - T - 0.35) * R(a) * s * Math.sin(a)]; }), lobby = [];
  for (const [x, z, w, d] of tiles(edge, 2.6)) { k.one([x, LOBBY - 0.15, z], [w, 0.3, d], { m: concrete, skin: SKIN.carpet, tint: 0x7a2a26, inner: SKIN.ceiling, out: 2, slab: true, tie: true }); lobby.push(list.length - 1); tie(list.length - 1, all, 1.5e5, 2.6); }
  for (const x of [-10, -5, 0, 5, 10]) for (const z of [-5.4, 0, 5.4]) if (Math.hypot(x / (A * S0 - 1.4), z / (B * S0 - 1.4)) < 1) k.fill([x - 0.4, 0, z - 0.4], [x + 0.4, LOBBY - 0.3, z + 0.4], [0.8, 2.6, 0.8], { firm: 1.6, m: concrete, skin: SKIN.formed });
  const inside = { skin: SKIN.planks, tint: 0x8a6248, inner: SKIN.planks, innerTint: 0x8a6248 }, STAGE = LOBBY + 1.1;
  wall(2, LOBBY, 0.35, { skin: SKIN.paint, tint: 0x3a3a3c, inner: SKIN.paint, innerTint: 0x3a3a3c });
  wall(-9, LOBBY, 0.3, inside, [7.2, 8.5]);
  wall(11, LOBBY, 0.3, inside, [5.4, 6.5]);
  // two stages, and the seats that go up from them as the bowl does
  for (const [x0, x1, z] of [[-8.8, 1.7, 9], [2.3, 10.8, 7.5]]) k.fill([x0, LOBBY + 0.02, -z], [x1, STAGE - 0.1, z], [2.7, 1, 2.6], { m: wood, full: 0.25, skin: SKIN.osb, skip: (x, _, v) => Math.abs(v) > room(x, STAGE) }).fill([x0, STAGE - 0.1, -z], [x1, STAGE, z], [2.7, 0.1, 1.3], { m: wood, skin: SKIN.planks, tint: 0x3d2a1c, out: 2, skip: (x, _, v) => Math.abs(v) > room(x, STAGE) });
  own.seats.forEach((many, h) => {
    const way = h ? 1 : -1, from = h ? 11.5 : -9.5, deep = 1.1, rise = h ? 0.3 : 0.42, tiers = [];
    for (let i = 0; i < (h ? 19 : 24); i++) { const x = from + way * (i + 0.5) * deep, y = LOBBY + 0.8 + i * rise, z = Math.min(room(x + way * deep / 2, y - 0.75), room(x, y - 0.75)); if (z > 3) tiers.push({ x, y, z }); }
    const sum = tiers.reduce((s, t) => s + t.z, 0);
    let left = many, wait = 0;
    tiers.forEach(({ x, y, z }, i) => {
      const n = Math.max(2, Math.round(2 * z / 2.6)), l = 2 * z / n, first = list.length;
      for (let j = 0; j < n; j++) k.one([x, y - 0.375, -z + (j + 0.5) * l], [deep, 0.75, l], { m: concrete, skin: SKIN.carpet, tint: 0x54201e, inner: SKIN.formed, out: 2 });
      tie(first, all, 1.5e5, 3.6);
      tie(first + n - 1, all, 1.5e5, 3.6);
      if (i % 4 === 1) for (let v = -Math.floor((z - 1) / 6.5) * 6.5; v < z - 0.5; v += 6.5) { // columns down to the lobby, or to the bowl
        const over2 = lobby.some((q) => Math.abs(list[q].p[0] - x) < list[q].s[0] / 2 && Math.abs(list[q].p[2] - v) < list[q].s[2] / 2), foot = over2 ? LOBBY : null;
        if (foot !== null && y - 0.75 - foot > 0.4) k.fill([x - 0.25, foot, v - 0.25], [x + 0.25, y - 0.75, v + 0.25], [0.5, 2.6, 0.5], { firm: 1.5, m: concrete, skin: SKIN.formed });
      }
      wait += many * z / sum; // the seats: as many as there really are
      const here = i === tiers.length - 1 ? left : Math.min(left, Math.round(wait)), gap = 1.3, step = Math.min(0.62, (2 * z - 2 * gap - 0.8) / Math.max(1, here));
      wait -= here;
      left -= here;
      for (let j = 0; j < here; j++) {
        const v = (j + 0.5 - here / 2) * step + (j < here / 2 ? -gap / 2 : gap / 2), o = { m: plastic, item: `seat${h}-${i}-${j}`, skin: SKIN.carpet, tint: 0x8f1d24, full: 0.35 }; // an aisle in the middle
        k.one([x + way * 0.02, y + 0.23, v], [0.46, 0.44, step - 0.06], o).one([x + way * 0.32, y + 0.52, v], [0.1, 1, step - 0.06], o);
      }
    });
  });
}

/** What is gone from Google's picture once a piece of it is not in its place anymore, see openings() in real.js: the shell opens outward, whichever way that is. */
export const facesOut = (b, lo, hi) => { if (b.face) for (let k = 0; k < 3; k++) { if (b.face[k] > 0) hi[k] += 1.8 * b.face[k]; else lo[k] += 1.8 * b.face[k]; } return b.face ? 1 : 0; };
