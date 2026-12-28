// What a laser saw of a house. Planes have measured the whole country like that, a point every half a meter or so (USGS 3DEP, public domain). scan-worker.js makes
// a small grid of heights out of the points for every house; this reads it, and finds out what kind of roof it is.

/** The spots of such a grid: [x, z, height over the ground] each, x and z in meters from the first corner of the outline. */
export function spots({ x, z, s, nx, nz, u, h }) {
  const t = atob(h), out = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const v = t.charCodeAt(j * nx + i); if (v < 255) out.push([x + (i + 0.5) * s, z + (j + 0.5) * s, v * u]); }
  return out;
}

/** The colors of such a grid: gives [red, green, blue] at a spot, 0 to 255, or null where there are none. In between it mixes them. */
export function paints({ x, z, s, nx, nz, p }) {
  const t = atob(p), at = (i, j) => { if (i < 0 || j < 0 || i >= nx || j >= nz) return null; const o = 3 * (j * nx + i), c = [t.charCodeAt(o), t.charCodeAt(o + 1), t.charCodeAt(o + 2)]; return c[0] + c[1] + c[2] ? c : null; };
  return (a, b) => {
    const u = (a - x) / s - 0.5, v = (b - z) / s - 0.5, i = Math.floor(u), j = Math.floor(v), sum = [0, 0, 0];
    let n = 0;
    for (const [d, e] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const c = at(i + d, j + e), w = (d ? u - i : 1 - u + i) * (e ? v - j : 1 - v + j); if (c && w > 0) { n += w; for (let k = 0; k < 3; k++) sum[k] += w * c[k]; } }
    return n > 0.2 ? sum.map((c) => c / n) : null;
  };
}

/** The height that so much of a list lies under. */
export const level = (list, part = 0.5) => { const l = list.map((p) => p[2]).sort((a, b) => a - b); return l[Math.min(l.length - 1, Math.floor(l.length * part))]; };

/** The kinds of roof: how high each is at a spot, 0 at the walls to 1 at the top. u, v: -1 to 1 across the box, a, b: half of how long and how deep it is. */
const FORMS = [
  ['flat', 0, () => 0], ['gable', 0, (u, v) => 1 - Math.abs(v)], ['gable', 1, (u) => 1 - Math.abs(u)], ['hip', 0, (u, v, a, b) => Math.min(1, (1 - Math.abs(u)) * a / Math.min(a, b), (1 - Math.abs(v)) * b / Math.min(a, b))],
  ['lean', 0, (u) => (1 + u) / 2], ['lean', 1, (u) => (1 - u) / 2], ['lean', 2, (u, v) => (1 + v) / 2], ['lean', 3, (u, v) => (1 - v) / 2],
], EXTRA = { flat: 1, gable: 1.05, hip: 1.12, lean: 1.12 }, STEEP = { flat: 0, gable: 1.2, hip: 1.2, lean: 0.8 }; // steeper than that nobody builds, so it is the edge of something else

/** How high a roof as below is over a spot of its box. */
export const over = ({ kind, way, eave, rise }, [x0, z0, x1, z1], x, z) => eave + rise * FORMS.find((f) => f[0] === kind && f[1] === way)[2]((2 * x - x0 - x1) / (x1 - x0), (2 * z - z0 - z1) / (z1 - z0), (x1 - x0) / 2, (z1 - z0) / 2);

/** What kind of roof lies over a box of a house. all: spots as above, in the measure of the box. Gives { kind, way, eave, rise, off, n }, or null when there is too little to see.
 *  kind: 'flat', 'gable' (way 0: its ridge along x, 1: along z), 'hip', or 'lean': all of it goes up toward one side (way 0: +x, 1: -x, 2: +z, 3: -z). eave: how high it is over the walls,
 *  rise: how much higher it gets, off: how far the spots are from it, n: how many there are. rough: only look at some of them. */
export function roofOf(all, [x0, z0, x1, z1], rough = 0) {
  const a = (x1 - x0) / 2, b = (z1 - z0) / 2, edge = Math.min(0.5, Math.min(a, b) * 0.3), p = [];
  for (const q of all) if (q[0] > x0 + edge && q[0] < x1 - edge && q[1] > z0 + edge && q[1] < z1 - edge) p.push(q);
  const step = rough ? Math.max(1, Math.floor(p.length / rough)) : 1, n = Math.floor(p.length / step);
  if (n < 6) return null;
  const U = new Float64Array(n), V = new Float64Array(n), h = new Float64Array(n), t = new Float64Array(n), w = new Float64Array(n);
  for (let i = 0; i < n; i++) { const q = p[i * step]; U[i] = (q[0] - x0) / a - 1; V[i] = (q[1] - z0) / b - 1; h[i] = q[2]; }
  const low = Float64Array.from(h).sort()[Math.floor(n * 0.8)], some = Math.ceil(n * 0.85); // what stands out at the top may be a tree, so it does not count at first
  let best = null;
  for (const [kind, way, f] of FORMS) {
    const most = STEEP[kind] * (kind === 'lean' ? 2 * (way < 2 ? a : b) : kind === 'hip' ? Math.min(a, b) : way ? a : b);
    let e = 0, r = 0;
    for (let i = 0; i < n; i++) { t[i] = f(U[i], V[i], a, b); w[i] = h[i] <= low ? 1 : 0; }
    for (let k = 0; k < (rough ? 4 : 8); k++) { // what lies far off, like a chimney or a tree, counts less and less
      let m = 0, st = 0, sh = 0, tt = 0, th = 0;
      for (let i = 0; i < n; i++) { const c = w[i], g = c * t[i]; m += c; st += g; sh += c * h[i]; tt += g * t[i]; th += g * h[i]; }
      const d = m * tt - st * st;
      r = kind === 'flat' || d < 1e-6 ? 0 : Math.max(0, Math.min(most, (m * th - st * sh) / d));
      e = (sh - r * st) / m;
      for (let i = 0; i < n; i++) { const off = (h[i] - e - r * t[i]) / 0.3; w[i] = 1 / (1 + off * off); }
    }
    for (let i = 0; i < n; i++) w[i] = Math.abs(h[i] - e - r * t[i]);
    w.sort();
    let off = 0;
    for (let i = 0; i < some; i++) off += w[i] / some;
    const cost = off * EXTRA[kind] + 0.01;
    if (!best || cost < best.cost) best = { kind, way, eave: e, rise: r, off, cost, n: n * step };
  }
  return best.kind !== 'flat' && best.rise < 0.45 ? { ...best, kind: 'flat', way: 0, eave: best.eave + best.rise / 2, rise: 0 } : best;
}

/** Cuts boxes where one roof ends and the next begins, as long as that fits much better to what the laser saw. boxes: where to begin, room: how many there may be. Gives [{ box, roof }]. */
export function roofs(all, boxes, room = 8) {
  const out = boxes.map((box) => ({ box, roof: roofOf(all, box) }));
  while (out.length < room) {
    let best = null;
    for (const w of out) {
      if (w.cut === undefined) w.cut = w.roof ? cutOf(all, w) : null;
      if (w.cut && !(w.cut.gain <= best?.cut.gain)) best = w;
    }
    if (!best) break;
    out.splice(out.indexOf(best), 1, ...best.cut.parts.map((box) => ({ box, roof: roofOf(all, box) })));
  }
  return out.map(({ box, roof }) => ({ box, roof }));
}

/** The best place to cut a box, or null when it is better left whole. */
function cutOf(all, { box, roof }, least = 1.8) {
  const area = (box[2] - box[0]) * (box[3] - box[1]), one = roofOf(all, box, 160);
  if (!one || roof.off < 0.14) return null;
  let best = null;
  const at = (k, x) => {
    const parts = [box.map((v, i) => (i === k + 2 ? x : v)), box.map((v, i) => (i === k ? x : v))], [a, b] = parts.map((p) => roofOf(all, p, 90));
    if (!a || !b) return;
    const ridge = a.kind === 'lean' && b.kind === 'lean' && a.way === 2 * k && b.way === 2 * k + 1, cost = (a.cost * a.n + b.cost * b.n) / (a.n + b.n) * (ridge ? 1.6 : 1); // cut along its ridge a plain roof only becomes two halves
    if (!best || cost < best.cost) best = { cost, parts, k, x, a, b };
  };
  for (const k of [0, 1]) for (let x = box[k] + least; x <= box[k + 2] - least; x += 0.6) at(k, x);
  if (!best) return null;
  const gain = (one.cost - best.cost) * area, { k, a, b } = best;
  if (best.cost > 0.74 * one.cost || gain < 2.5) return null;
  const near = all.filter((q) => q[0] > box[0] && q[0] < box[2] && q[1] > box[1] && q[1] < box[3] && Math.abs(q[k] - best.x) < 1.3).map((q) => [q[k], ...[a, b].map((r, i) => Math.min(1, Math.abs(q[2] - over(r, best.parts[i], q[0], q[1]))))]); // now to the hand's breadth: every spot there belongs to one of the two
  const tried = [];
  for (let y = Math.max(box[k] + least, best.x - 1.2); y <= Math.min(box[k + 2] - least, best.x + 1.2); y += 0.1) tried.push([y, near.reduce((s, q) => s + (q[0] < y ? q[1] : q[2]), 0)]);
  const low = Math.min(...tried.map((t) => t[1])), same = tried.filter((t) => t[1] < low + 0.01).map((t) => t[0]), x = same.length ? (same[0] + same.at(-1)) / 2 : best.x;
  return { gain, parts: [box.map((v, i) => (i === k + 2 ? x : v)), box.map((v, i) => (i === k ? x : v))] };
}
