// Where the walls of a large building really are. Outlines are drawn from pictures taken at a slant, or along the terrace around a tower. Whoever measured its heights, a laser from a plane or the picture itself, knows where it goes down to the ground.
import { rows } from './real.js';
import { crossed } from './tiers.js';

const areaOf = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2, part = (l, k) => l.sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(k * l.length))];

/** What the laser saw of a house (see scan-worker.js), for fitted(): { at, high, floor: what is lower is the ground beside it, step }, or null where it saw too little. from: how high over the ground it begins: a tower on a plaza stands on the deck, and the deck is no part of it. Where it saw nothing at all nobody knows anything, except beside a tower: nothing stands in the way of its roof, so that is its own shadow on the ground. */
export function laser({ x, z, s, nx, nz, u, h }, from = 0) {
  const t = atob(h), c = (k) => t.charCodeAt(k), all = [];
  for (let k = 0; k < nx * nz; k++) if (c(k) < 255) all.push(c(k) * u);
  const high = all.length < 20 ? 0 : part(all, 0.6), up = (k) => c(k) < 255 && c(k) * u > 0.45 * high;
  if (high < 3) return null;
  let roof = 0, holes = 0;
  if (high > 30) for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i; if (up(k - 1) + up(k + 1) + up(k - nx) + up(k + nx) > 2) { roof++; if (c(k) === 255) holes++; } }
  const shade = roof > 30 && holes < 0.04 * roof ? 0 : NaN; // where the roof itself has holes it only looked too seldom
  return { high, floor: from + Math.min(4, 0.25 * Math.max(4, high - from)), step: s, at: (a, b) => { const i = Math.floor((a - x) / s), j = Math.floor((b - z) / s); if (i < 0 || j < 0 || i >= nx || j >= nz) return NaN; const v = c(j * nx + i); return v < 255 ? v * u : shade; } };
}

/** Moves the sides of an outline in to where the building begins, the one that is off by most first. p: [x, z] of its corners, at(x, z): how high it is there over the foot of the house, not a number where nobody knows, floor: what is lower than that is no part of it, step: how fine at() is, in meters,
 *  least: what is off by less than that stays, most: no side goes farther in than that. Gives the same outline back where it fits. A side goes in when seven tenths of it lie on the ground up to there, or six tenths, if all in all that leaves less of the ground inside and less of the house outside. */
export function fitted(p, at, floor, how = {}) {
  const sure = moved(p, at, floor, 0.3, how), bold = moved(p, at, floor, 0.42, how);
  return String(sure) === String(bold) || missed(bold, p, at, floor, how.step) >= missed(sure, p, at, floor, how.step) ? sure : bold;
}
/** How much of what stood inside of an outline (p) another one (q) gets wrong: ground that is in it, and house that is not. */
function missed(q, p, at, floor, step = 1) {
  const X = p.map((c) => c[0]), Z = p.map((c) => c[1]), x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Z), z1 = Math.max(...Z), each = Math.max(step, Math.sqrt((x1 - x0) * (z1 - z0) / 4000)), was = rows(p), is = rows(q);
  let bad = 0;
  for (let z = z0 + each / 2; z < z1; z += each) for (let x = x0 + each / 2; x < x1; x += each) { if (!was(x, z)) continue; const h = at(x, z); if (h >= floor ? !is(x, z) : h < floor && is(x, z)) bad++; }
  return bad;
}
function moved(p, at, floor, share, { step = 1, least = 1.8, most = 18 }) {
  const way = Math.sign(areaOf(p)), stuck = new Set();
  let out = p;
  for (let k = 0; k < 14; k++) {
    let best = null;
    out.forEach((a, i) => {
      const b = out[(i + 1) % out.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), id = `${a},${b}`, off = l > 2.5 * step && l > 3 && !stuck.has(id) ? ground(a, b, l, way, at, floor, step, most, share) : 0;
      if (off >= least && off < most - step && !(best?.gain >= off * l)) best = { i, off, gain: off * l, id }; // all of it low: that is a wing of its own, or it was built later than it was measured
    });
    if (!best) break;
    const q = pushed(out, best.i, best.off, way), size = q && Math.abs(areaOf(q));
    if (q && size > 0.4 * Math.abs(areaOf(p)) && size < Math.abs(areaOf(out)) && !crossed(q)) out = q; else stuck.add(best.id);
  }
  return out;
}

/** How far in from a side of an outline there is nothing but ground, for all of its length but this share. */
function ground(a, b, l, way, at, floor, step, most, share) {
  const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], into = [-way * u[1], way * u[0]], from = Math.min(1.5 * step, 0.25 * l), gap = Math.max(0.5 * step, (l - 2 * from) / 40), all = [];
  for (let t = from; t <= l - from + 1e-6; t += gap) {
    let low = 0;
    for (let d = 0.25 * step; d <= most; d += 0.5 * step) { const h = at(a[0] + u[0] * t + into[0] * d, a[1] + u[1] * t + into[1] * d); if (h >= floor) break; if (h < floor) low = d + 0.25 * step; }
    all.push(low);
  }
  return part(all, share);
}

/** The outline with one side farther in. */
function pushed(p, which, off, way) { return laid(p.map((a, i) => ({ ...side(a, p[(i + 1) % p.length]), off: i === which ? off : 0 })), way); }

const side = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { a, b, l, u: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }; };

/** An outline out of its sides, each of them so far in (off). The ones next to one that moved get shorter or longer, and where nothing is left of one the next but one takes over. Null: nothing is left of it. */
function laid(sides, way) {
  const lines = sides.map(({ a, b, u, off }) => { const s = [-way * u[1] * off, way * u[0] * off]; return { a: [a[0] + s[0], a[1] + s[1]], b: [b[0] + s[0], b[1] + s[1]], u }; });
  while (lines.length > 3) {
    const out = corners(lines);
    let worst = -1, short = 0.3;
    lines.forEach((q, i) => { const [s, e] = out[i], long = (e[0] - s[0]) * q.u[0] + (e[1] - s[1]) * q.u[1]; if (long < short) { short = long; worst = i; } });
    if (worst < 0) { const q = out.flatMap(([s], i) => { const e = out.at(i - 1)[1]; return Math.hypot(e[0] - s[0], e[1] - s[1]) > 0.05 ? [e, s] : [s]; }); return Math.sign(areaOf(q)) === way ? q : null; }
    lines.splice(worst, 1);
  }
  return null;
}

/** Where sides meet that were moved: for each of them where it begins and ends. Two that go the same way, one farther in than the other, are joined by a step. */
function corners(lines) {
  const n = lines.length, out = lines.map(() => [null, null]);
  lines.forEach((q, i) => {
    const r = lines[(i + 1) % n], k = q.u[0] * r.u[1] - q.u[1] * r.u[0];
    if (Math.abs(k) < 0.2) { out[i][1] = q.b; out[(i + 1) % n][0] = r.a; return; }
    const t = ((r.a[0] - q.a[0]) * r.u[1] - (r.a[1] - q.a[1]) * r.u[0]) / k, c = [q.a[0] + q.u[0] * t, q.a[1] + q.u[1] * t];
    out[i][1] = c; out[(i + 1) % n][0] = c;
  });
  return out;
}

const AHEAD = 3.2, WIDE = 0.4; // where a look at a wall begins, in meters in front of it, and how far walls may be off one line to count as one

/** Moves the walls of a large building to where the picture has them: the lists and the laser are a meter or two off. plan: see survey() in real.js. far(u, v, du, dv, y): how far ahead of a spot something stands, in the plan's own measure, y over its floor: null when nothing does, undefined when nobody can tell yet.
 *  free(u, v): does no other house stand there? breeze(): a promise when the picture wants its turn. What two parts of it have in common moves as one. Gives what is different then, null when it fits, or undefined when somebody could not tell yet. */
export async function nudged({ poly, layers, floors, H, parts }, far, free = () => true, breeze = () => null) {
  const all = [{ poly, y0: 0, y1: Math.min(floors, ...(layers ?? []).map((q) => q.to)) * H }, ...(layers ?? [])], way = Math.sign(areaOf(poly)), has = all.map((q) => rows(q.poly)), lines = [];
  const sides = all.map((q) => q.poly.map((a, i) => side(a, q.poly[(i + 1) % q.poly.length])));
  let unknown = false;
  for (const [k, q] of all.entries()) if (!q.hall) for (const s of sides[k]) {
    if (s.l < 3) continue;
    s.line = lines.find((o) => o.u[0] * s.u[0] + o.u[1] * s.u[1] > 0.999 && [s.a, s.b].every((p) => Math.abs((p[0] - o.a[0]) * o.u[1] - (p[1] - o.a[1]) * o.u[0]) < WIDE));
    if (!s.line) lines.push(s.line = { a: s.a, u: s.u, got: [], asked: 0, off: 0 });
    if (s.line.asked > 20) continue;
    const into = [-way * s.u[1], way * s.u[0]];
    for (const y of [0.6, 0.9].map((t) => q.y0 + t * (q.y1 - q.y0))) for (const t of s.l < 7 ? [0.3, 0.7] : [0.12, 0.37, 0.63, 0.88]) {
      const u = s.a[0] + s.u[0] * s.l * t, v = s.a[1] + s.u[1] * s.l * t;
      if (!free(u - into[0] * AHEAD, v - into[1] * AHEAD) || all.some((o, i) => i && i !== k && y > o.y0 - 0.5 && y < o.y1 + 0.5 && has[i](u - into[0] * 0.8, v - into[1] * 0.8))) continue; // nobody sees that wall
      const d = far(u - into[0] * AHEAD, v - into[1] * AHEAD, into[0], into[1], y);
      if (d === undefined) { unknown = true; continue; } // whoever is asked gets it ready, so all of them are asked at once
      s.line.asked++;
      if (d !== null && d < AHEAD + 5) s.line.got.push(d - AHEAD);
    }
    const r = breeze();
    if (r) await r;
  }
  if (unknown) return undefined;
  for (const o of lines) { const m = o.got.length > 3 ? part([...o.got], 0.5) : 0, like = o.got.filter((d) => Math.abs(d - m) < 0.7); if (like.length > 3 && like.length >= 0.6 * o.asked) o.off = like.reduce((a, b) => a + b, 0) / like.length; } // where hardly two of them agree there is a tree in front of it
  if (!lines.some((o) => Math.abs(o.off) > 0.15)) return null;
  const now = all.map(({ poly: p }, k) => {
    let out = p;
    for (const s of sides[k]) s.off = 0;
    for (const s of sides[k].filter((q) => Math.abs(q.line?.off ?? 0) > 0.15).sort((a, b) => Math.abs(b.line.off) * b.l - Math.abs(a.line.off) * a.l)) {
      s.off = s.line.off;
      const q = laid(sides[k], way), size = q && Math.abs(areaOf(q) / areaOf(p));
      if (q && size > 0.6 && size < 1.6 && !crossed(q)) out = q; else s.off = 0;
    }
    return out;
  });
  const ends = (p) => [Math.min(...p.map((a) => a[0])), Math.min(...p.map((a) => a[1])), Math.max(...p.map((a) => a[0])), Math.max(...p.map((a) => a[1]))], was = ends(poly), is = ends(now[0]);
  return { poly: now[0], layers: layers?.map((q, i) => ({ ...q, poly: now[i + 1], a: Math.abs(areaOf(now[i + 1])) })) ?? null, parts: parts.map((box) => box?.map((v, i) => (Math.abs(v - was[i]) < 1e-6 ? is[i] : v)) ?? null) };
}
