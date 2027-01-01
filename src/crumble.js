// A house that something hit while the physics had no room for it, because half the street was coming down already. Nobody waits for that: what the blow threw out, what stood on it, and where all of it comes to lie is worked out in one go here,
// with the rules of thumb of a demolition: over a hole the floors hold like an arch, but where a floor has lost a third of what carries it, or a gash runs over many of them, everything above tips toward the hole, comes down, and takes the rest along. A heap is two thirds stone and one third air, and nothing in it
// lies on its edge. It is no match for the real thing, but it falls as fast, and lies there as if it had fallen.
import { MADE, PIECES } from './kit.js';

const CELL = 2.5, HIGH = 1.5, GRID = 1, RIM = 34, HEAP = 0.62, G = 9.81; // meters: how finely it asks what still carries, how finely the heap is laid, how far around the house, and how much of a heap is not air
/** How far into the reach of a blow something of that kind is thrown out, by the numbers of MADE. */
const SOFT = [];
for (const [name, v] of Object.entries({ brick: 0.86, concrete: 0.7, wood: 0.95, steel: 0.52, plastic: 1, glass: 1.35, stone: 0.76, plaster: 1, sheet: 0.86 })) SOFT[MADE[name]] = v;
const turned = ([ax, ay, az, aw], [bx, by, bz, bw]) => [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
/** The closest spot of a blow: one point, or somewhere along a line (to). */
const heart = ({ p, to }, x, y, z) => { if (!to) return p; const a = to[0] - p[0], b = to[1] - p[1], c = to[2] - p[2], t = Math.max(0, Math.min(1, ((x - p[0]) * a + (y - p[1]) * b + (z - p[2]) * c) / (a * a + b * b + c * c || 1))); return [p[0] + t * a, p[1] + t * b, p[2] + t * c]; };
/** Every piece has a luck of its own, k: for what. The next blow finds the same pieces lying in the same places. */
const lucky = (seed) => (i, k) => { const v = Math.sin(12.9898 * i + 78.233 * k + seed) * 43758.5453; return v - Math.floor(v); };

/** Does any of these blows get to enough of a house to break something? The same numbers as below. */
export function breaks({ look, base, blows }, least = 4) {
  for (let i = 0, n = look.length / 16; i < n; i++) if (base[8 * i + 1] > -4000) for (const q of blows) {
    const [x, y, z] = [base[8 * i], base[8 * i + 1], base[8 * i + 2]], p = heart(q, x, y, z), d = Math.max(0, Math.hypot(x - p[0], y - p[1], z - p[2]) - 0.2 * Math.max(look[16 * i], look[16 * i + 2])) / q.reach;
    if (d < 1.22 * (SOFT[look[16 * i + 3]] ?? 0.8) && --least <= 0) return true;
  }
  return false;
}

/** look: sixteen numbers per piece, base: where each of them stands, eight numbers (see stood() in aside.js), blows: [{ p, reach, to: where it ends when it went along a line }], floor(x, z): how high the ground is, seed: a number for this house.
 *  Gives { pose: where all of them lie in the end, how: 0 it stays, 1 it is thrown out, 2 it falls, 3 it tips over with everything around it (tip: around what), wait: after how many seconds it begins to, down: how many are not in their place, wide: how far the heap reaches from the middle of the house }. */
export function crumble({ look, base, blows, floor, seed = 1 }) {
  const n = look.length / 16, pose = base.slice(), how = new Uint8Array(n), wait = new Float32Array(n), luck = lucky(seed), gauss = (i, k) => luck(i, k) + luck(i, k + 1) + luck(i, k + 2) - 1.5, low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  const gone = (i) => base[8 * i + 1] < -4000; // a window that broke before is not there anymore, and far below everything
  for (let o = 0; o < 8 * n; o += 8) if (!gone(o / 8)) for (let k = 0; k < 3; k++) { low[k] = Math.min(low[k], base[o + k]); high[k] = Math.max(high[k], base[o + k]); }
  const made = (i) => look[16 * i + 3], bulk = (i) => look[16 * i] * look[16 * i + 1] * look[16 * i + 2], of = new Int32Array(n), hard = new Float32Array(n).fill(2), often = new Uint8Array(n); // often: so many blows got to it
  for (let i = 0; i < n; i++) if (!gone(i)) for (let b = 0; b < blows.length; b++) { // how far a piece is from a blow: from its closest edge, more or less. A large plate counts as soon as part of it does
    const { reach } = blows[b], p = blows[b].to ? heart(blows[b], base[8 * i], base[8 * i + 1], base[8 * i + 2]) : blows[b].p, d = Math.max(0, Math.hypot(base[8 * i] - p[0], base[8 * i + 1] - p[1], base[8 * i + 2] - p[2]) - 0.2 * Math.max(look[16 * i], look[16 * i + 2])) / reach;
    if (d < hard[i]) { hard[i] = d; of[i] = b; }
    if (d < 1.25 * (SOFT[made(i)] ?? 0.8)) often[i]++;
  }
  for (let i = 0; i < n; i++) if (!gone(i) && hard[i] < (SOFT[made(i)] ?? 0.8) * Math.min(2, 1 + 0.22 * Math.max(0, often[i] - 1)) * (0.78 + 0.44 * luck(i, 0))) { how[i] = 1; wait[i] = 0.12 * hard[i]; } // the next one in the same spot gets deeper

  // what of every bit of every floor is gone, and what stood on that
  const wx = Math.floor((high[0] - low[0]) / CELL) + 1, wz = Math.floor((high[2] - low[2]) / CELL) + 1, wy = Math.floor((high[1] - low[1]) / HIGH) + 1, all = new Float32Array(wx * wz * wy), lost = new Float32Array(wx * wz * wy);
  const cell = (i) => Math.floor((base[8 * i + 2] - low[2]) / CELL) * wx + Math.floor((base[8 * i] - low[0]) / CELL), row = (i) => Math.floor((base[8 * i + 1] - low[1]) / HIGH), carries = (i) => !gone(i) && made(i) !== MADE.glass && look[16 * i + 13] >> 10 < PIECES;
  for (let i = 0; i < n; i++) if (carries(i)) { const k = row(i) * wx * wz + cell(i), v = bulk(i); all[k] += v; if (how[i]) lost[k] += v; }
  const cut = new Float32Array(wx * wz).fill(1e9), until = new Float32Array(wx * wz).fill(1e9), tall = wy > 8, limit = tall ? 0.34 : 0.22; // from which row on, and up to which, a column of it falls
  let fails = 1e9; // the lowest floor that cannot carry the rest anymore
  if (tall) {
    const share = new Float32Array(wy);
    for (let y = 0; y < wy - 3; y++) { // two rows are one floor: walls in one of them, a ceiling in the other
      let a = 0, b = 0;
      for (let k = y * wx * wz; k < Math.min(wy, y + 2) * wx * wz; k++) { a += all[k]; b += lost[k]; }
      share[y] = a > 0 ? b / a : 0;
    }
    for (let y = 0, gash = 0, from = 0, most = 0; y < wy; y++) { // one floor that is gone, or a gash over many: what is left there buckles
      if (share[y] < 0.012) { gash = most = 0; from = y + 1; continue; }
      gash += share[y];
      most = Math.max(most, share[y]);
      if (share[y] > 0.3 || (gash > 1.9 && most > 0.07)) { fails = share[y] > 0.3 ? y : from + Math.round((y - from) * 0.35); break; }
    }
  }
  for (let y = 0; y < Math.min(wy, fails); y++) {
    for (let z = 0; z < wz; z++) for (let x = 0; x < wx; x++) {
      if (cut[z * wx + x] <= y) continue;
      let a = 0, b = 0;
      for (let q = Math.max(0, z - 1); q <= Math.min(wz - 1, z + 1); q++) for (let p = Math.max(0, x - 1); p <= Math.min(wx - 1, x + 1); p++) { const k = (y * wz + q) * wx + p; a += all[k]; b += lost[k]; }
      if (a > 0 && b > limit * a) { cut[z * wx + x] = y; if (tall) until[z * wx + x] = y + 6; } // over a hole in a tall building the floors hold like an arch
    }
  }
  const first = cut.slice();
  for (let z = 0; z < wz; z++) for (let x = 0; x < wx; x++) for (const [p, q] of [[x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]]) if (p >= 0 && q >= 0 && p < wx && q < wz && first[q * wx + p] < 1e9 && luck(z * wx + x, 1) < 0.6) { const to = first[q * wx + p] + 1 + Math.floor(2 * luck(z * wx + x, 2)); if (to < cut[z * wx + x]) { cut[z * wx + x] = to; if (tall) until[z * wx + x] = to + 3; } } // whatever falls takes some of its neighbors along
  const crushes = fails < 1e9 && fails < 0.86 * wy; // so much comes down on what is under it that nothing holds
  let tip = null;
  if (fails < 1e9) { // toward the side that is gone
    let x = 0, z = 0, m = 0;
    for (let k = fails * wx * wz; k < Math.min(wy, fails + 5) * wx * wz; k++) if (lost[k]) { const c = k % (wx * wz); x += lost[k] * ((c % wx + 0.5) * CELL); z += lost[k] * ((Math.floor(c / wx) + 0.5) * CELL); m += lost[k]; }
    x = x / (m || 1) - (high[0] - low[0]) / 2;
    z = z / (m || 1) - (high[2] - low[2]) / 2;
    const l = Math.hypot(x, z), wide = Math.max(high[0] - low[0], high[2] - low[2]), a = l > 0.02 * wide ? Math.atan2(z, x) : 2 * Math.PI * luck(1, 9), dir = [Math.cos(a), Math.sin(a)], half = 0.35 * Math.min(high[0] - low[0], high[2] - low[2]);
    tip = { p: [(low[0] + high[0]) / 2 + half * dir[0], low[1] + fails * HIGH, (low[2] + high[2]) / 2 + half * dir[1]], dir, most: Math.min(0.42, 0.12 + 1.1 * l / wide) };
  }
  for (let i = 0; i < n; i++) {
    if (how[i] || gone(i)) continue;
    const y = row(i), c = cell(i);
    if (y >= fails) { how[i] = 3; wait[i] = 0.25 + 0.25 * luck(i, 3) ** 6; } // the block above comes down as one
    else if (crushes) { how[i] = 2; wait[i] = 0.25 + Math.sqrt(2 * (fails - y) * HIGH / (0.62 * G)) * 0.92 + 0.12 * luck(i, 3); } // and what is under it goes when that arrives
    else if (y >= cut[c] && y <= until[c]) { how[i] = 2; wait[i] = 0.12 + 0.05 * (y - cut[c]) + 0.25 * luck(i, 3); }
  }

  // the heap, from below
  const x0 = low[0] - RIM, z0 = low[2] - RIM, w = Math.ceil((high[0] + RIM - x0) / GRID), h = Math.ceil((high[2] + RIM - z0) / GRID), heap = new Float32Array(w * h).fill(NaN);
  const at = (x, z) => { const a = Math.max(0, Math.min(w - 1, Math.floor((x - x0) / GRID))), b = Math.max(0, Math.min(h - 1, Math.floor((z - z0) / GRID))), k = b * w + a; if (heap[k] !== heap[k]) heap[k] = floor(x0 + (a + 0.5) * GRID, z0 + (b + 0.5) * GRID); return k; };
  if (!crushes) for (let i = 0; i < n; i++) if (!how[i] && carries(i) && look[16 * i + 1] < 0.6 && look[16 * i] * look[16 * i + 2] > 1.5) { // on the floors that still hold it stays lying, and not in the cellar
    const top = base[8 * i + 1] + look[16 * i + 1] / 2, r = Math.floor(Math.min(3, Math.max(look[16 * i], look[16 * i + 2]) / 2) / GRID);
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const k = at(base[8 * i] + a * GRID, base[8 * i + 2] + b * GRID); if (top > heap[k] && top < low[1] + HIGH * Math.min(1e6, cut[cell(i)])) heap[k] = top; }
  }
  const order = Array.from({ length: n }, (_, i) => i).filter((i) => how[i]).sort((a, b) => base[8 * a + 1] - base[8 * b + 1]), tipped = new Set();
  let down = 0, wide = 0;
  const mx = (low[0] + high[0]) / 2, mz = (low[2] + high[2]) / 2, reachOut = Math.min(1, (high[1] - low[1]) / 60);
  for (let j = 0; j < order.length; j++) {
    const i = order[j], o = 8 * i, s = [look[16 * i], look[16 * i + 1], look[16 * i + 2]], style = look[16 * i + 13] >> 10, model = style >= PIECES;
    down++;
    if (made(i) === MADE.glass && !model) { pose[o + 1] = -5000; pose[o + 3] = 1; continue; } // it is only splinters now
    if (model) { // a piece of furniture stays in one piece, but not on its feet
      let i0 = i;
      while (i0 > 0 && (look[16 * i0 + 13] >> 10) % PIECES !== 0) i0--;
      if (tipped.has(i0)) continue;
      tipped.add(i0);
      let i1 = i0 + 1, top = 0, half = 0.4;
      while (i1 < n && look[16 * i1 + 13] >> 10 >= PIECES && (look[16 * i1 + 13] >> 10) % PIECES !== 0) i1++;
      for (let e = i0; e < i1; e++) { top = Math.max(top, base[8 * e + 1] - base[8 * i0 + 1] + look[16 * e + 1] / 2); half = Math.max(half, look[16 * e] / 2, look[16 * e + 2] / 2); }
      const falls = Math.max(0, base[8 * i0 + 1] - heap[at(base[8 * i0], base[8 * i0 + 2])]), far = Math.min(6, 0.3 + 0.3 * Math.sqrt(falls)), x = base[8 * i0] + far * gauss(i0, 10), z = base[8 * i0 + 2] + far * gauss(i0, 13), yaw = 2 * Math.PI * luck(i0, 16), lean = top > 1.2 ? 1.2 + 0.4 * luck(i0, 17) : 0.7 * luck(i0, 17) ** 2, dir = 2 * Math.PI * luck(i0, 18);
      const q = turned([Math.sin(lean / 2) * Math.cos(dir), 0, Math.sin(lean / 2) * Math.sin(dir), Math.cos(lean / 2)], [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]), y = heap[at(x, z)] + Math.abs(Math.sin(lean)) * half * 0.9 + 0.1;
      for (let e = i0; e < i1; e++) {
        const d = [0, 1, 2].map((k) => base[8 * e + k] - base[8 * i0 + k]), [a, b, c, w1] = q, tx = 2 * (b * d[2] - c * d[1]), ty = 2 * (c * d[0] - a * d[2]), tz = 2 * (a * d[1] - b * d[0]);
        pose.set([x + d[0] + w1 * tx + b * tz - c * ty, y + d[1] + w1 * ty + c * tx - a * tz, z + d[2] + w1 * tz + a * ty - b * tx], 8 * e);
        pose.set(turned(q, base.subarray(8 * e + 4, 8 * e + 8)), 8 * e + 4);
        how[e] = 2;
        wait[e] = wait[i];
      }
      continue;
    }
    let x = base[o], z = base[o + 2];
    const y = base[o + 1], under = heap[at(x, z)], falls = Math.max(0, y - under);
    if (how[i] === 1) {
      const { reach } = blows[of[i]], p = heart(blows[of[i]], x, y, z), far = reach * (0.15 + 1.5 * luck(i, 4) ** 2 * (1.15 - Math.min(1, hard[i]))) + Math.min(9, 0.35 * Math.sqrt(falls)), dx = x - p[0] + 0.4 * reach * gauss(i, 20), dz = z - p[2] + 0.4 * reach * gauss(i, 23), l = Math.hypot(dx, dz) || 1;
      x += dx / l * far;
      z += dz / l * far;
    } else { // the higher the house, the farther its heap runs out over the street
      const far = Math.min(7, 0.3 + 0.42 * Math.sqrt(falls)), out = crushes ? 0.32 * reachOut * luck(i, 5) : 0;
      x += far * gauss(i, 20) + out * (x - mx);
      z += far * gauss(i, 23) + out * (z - mz);
      if (how[i] === 3) { const lean = Math.sin(tip.most) * (y - tip.p[1]) * (0.35 + 0.6 * luck(i, 8)); x += tip.dir[0] * lean; z += tip.dir[1] * lean; }
    }
    const thin = s.indexOf(Math.min(...s)), [a, b] = [0, 1, 2].filter((k) => k !== thin), lies = thin === 1 ? [0, 0, 0, 1] : thin === 0 ? [0, 0, Math.SQRT1_2, Math.SQRT1_2] : [Math.SQRT1_2, 0, 0, Math.SQRT1_2]; // on its broad side
    const yaw = 2 * Math.PI * luck(i, 6), lean = Math.min(0.9, Math.abs(0.42 * gauss(i, 26)) + (s[a] > 2.5 || s[b] > 2.5 ? 0.05 : 0.12)), dir = 2 * Math.PI * luck(i, 7), q = turned([Math.sin(lean / 2) * Math.cos(dir), 0, Math.sin(lean / 2) * Math.sin(dir), Math.cos(lean / 2)], turned([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], lies));
    const k = at(x, z), r = Math.min(3, Math.max(s[a], s[b]) / 2), c = Math.cos(yaw), t = Math.sin(yaw), ends = [heap[at(x + r * c, z - r * t)], heap[at(x - r * c, z + r * t)]], bed = Math.max(heap[k], (heap[k] + Math.max(...ends)) / 2);
    pose[o] = x;
    pose[o + 1] = bed + s[thin] / 2 + 0.35 * Math.sin(lean) * r;
    pose[o + 2] = z;
    for (let e = 0; e < 4; e++) pose[o + 4 + e] = q[e];
    const area = Math.max(GRID * GRID, s[a] * s[b]), more = bulk(i) * Math.min(1, 0.35 / Math.max(0.05, s[thin]) + 0.4) / HEAP, u = Math.max(0, Math.round(r / GRID) - 1); // what it adds to the heap: hollow things get crushed
    if (!u) heap[k] += more / Math.max(area, 1); else for (let d = -u; d <= u; d++) { const e = at(x + d * GRID * c, z - d * GRID * t); heap[e] += more / Math.max(area, 2 * u + 1); }
    wide = Math.max(wide, Math.hypot(x - mx, z - mz));
  }
  return { pose, how, wait, tip, down, wide };
}

/** On its way there. from, to: eight numbers per piece, how, wait, tip: see above, t: seconds since the blow, out: where all of them are then. Gives whether anything still moves. */
export function falling({ from, to, how, wait, tip }, t, out) {
  let moves = false;
  const s0 = Math.max(0, t - 0.25), a = tip ? tip.most * Math.min(1, (s0 / 3.2) ** 2) : 0, ca = Math.cos(a), sa = Math.sin(a), sh = Math.sin(a / 2), ch = Math.cos(a / 2); // it leans over, slowly at first
  for (let i = 0; i < how.length; i++) {
    const o = 8 * i;
    if (!how[i] || (from[o] === to[o] && from[o + 1] === to[o + 1])) { for (let k = 0; k < 8; k++) out[o + k] = to[o + k]; continue; }
    if (to[o + 1] < -4000) { const gone = t > wait[i]; for (let k = 0; k < 8; k++) out[o + k] = (gone ? to : from)[o + k]; moves ||= !gone; continue; }
    const drop = from[o + 1] - to[o + 1], away = Math.hypot(to[o] - from[o], to[o + 2] - from[o + 2]), arc = how[i] === 1 ? 0.6 + 0.16 * away : 0, long = how[i] === 1 ? Math.sqrt(2 * arc / G) + Math.sqrt(2 * Math.max(0.2, drop + arc) / G) : Math.sqrt(2 * Math.max(0.05, drop) / (0.72 * G)), s = t - wait[i], u = s / long;
    if (u <= 0) { for (let k = 0; k < 8; k++) out[o + k] = from[o + k]; moves = true; continue; }
    if (u >= 1) { for (let k = 0; k < 8; k++) out[o + k] = to[o + k]; continue; }
    moves = true;
    if (how[i] === 3) { // the whole block turns around its foot while that sinks, and falls apart only when it arrives
      const { p, dir: [dx, dz] } = tip, x = from[o] - p[0], y = from[o + 1] - p[1], z = from[o + 2] - p[2], l0 = x * dx + z * dz, l1 = l0 * ca + y * sa, y1 = y * ca - l0 * sa, w = Math.max(0, (u - 0.55) / 0.45) ** 1.5, X = p[0] + x + (l1 - l0) * dx, Z = p[2] + z + (l1 - l0) * dz, Y = p[1] + y1 - 0.36 * G * s * s;
      out[o] = X + (to[o] - X) * w; out[o + 1] = Math.max(to[o + 1], Y + (to[o + 1] - Y) * w * w); out[o + 2] = Z + (to[o + 2] - Z) * w; out[o + 3] = to[o + 3];
      const q = turned([dz * sh, 0, -dx * sh, ch], [from[o + 4], from[o + 5], from[o + 6], from[o + 7]]);
      let dot = 0, l = 0;
      for (let k = 0; k < 4; k++) dot += q[k] * to[o + 4 + k];
      for (let k = 0; k < 4; k++) { out[o + 4 + k] = q[k] * (1 - w) + (dot < 0 ? -1 : 1) * to[o + 4 + k] * w; l += out[o + 4 + k] ** 2; }
      l = Math.sqrt(l) || 1;
      for (let k = 4; k < 8; k++) out[o + k] /= l;
      continue;
    }
    const side = how[i] === 1 ? 1 - (1 - u) ** 1.35 : u ** 2.2, v = Math.sqrt(2 * G * arc);
    out[o] = from[o] + (to[o] - from[o]) * side;
    out[o + 2] = from[o + 2] + (to[o + 2] - from[o + 2]) * side;
    out[o + 1] = how[i] === 1 ? Math.max(to[o + 1], from[o + 1] + v * s - G / 2 * s * s) : from[o + 1] - 0.36 * G * s * s;
    out[o + 3] = to[o + 3];
    let dot = 0, l = 0;
    for (let k = 4; k < 8; k++) dot += from[o + k] * to[o + k];
    const w = how[i] === 1 ? u : u ** 1.6;
    for (let k = 4; k < 8; k++) { out[o + k] = from[o + k] * (1 - w) + (dot < 0 ? -1 : 1) * to[o + k] * w; l += out[o + k] ** 2; }
    l = Math.sqrt(l) || 1;
    for (let k = 4; k < 8; k++) out[o + k] /= l;
  }
  return moves;
}
