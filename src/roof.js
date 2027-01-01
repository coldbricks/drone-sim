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

/** A small house under a tree: the laser saw leaves far above its roof, and hardly two of them level with each other. Without this a garden shed becomes a tower. Gives how high the house probably is, or nothing if that was all roof. said: what the lists say, home: if they say it is a house. */
export function shaded(list, said = 0, home = false) {
  const all = list.filter((q) => q[2] > 2), at = (part) => level(all, part); // what is lower is the yard: many outlines are off by a meter or two
  if (all.length < 12) return null;
  const top = at(0.85), low = at(0.1), most = at(0.4);
  if ((top - at(0.25) < 4 && !(home && top > 11)) || all.filter((q) => Math.abs(q[2] - top) < 0.8).length > 0.3 * all.length) return null;
  return said > low && said < top ? said : home && most > 9.5 ? Math.max(3, Math.min(9.5, low)) : most;
}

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

const area = ([a, b, c, d]) => (c - a) * (d - b), CELL = 0.5;

/** Which roofs lie over an outline: it starts with one over everything and cuts wherever two fit much better to what the laser saw. all: spots, p: the outline, both in the measure of the walls, so that these run
 *  along x and z; inside(x, z): is that in it? room: how many roofs there may be, less: a cut has to bring it down to this share of what it was off. Gives [{ box, roof }]; such a box may reach a little over a corner the outline has there. */
export function roofs(all, p, inside, room = 8, less = 0.74) {
  const line = [0, 1].map((k) => [...new Set(p.map((a) => a[k]))].sort((a, b) => a - b)), cells = [];
  for (let z = line[1][0] + CELL / 2; z < line[1].at(-1); z += CELL) for (let x = line[0][0] + CELL / 2; x < line[0].at(-1); x += CELL) if (inside(x, z)) cells.push([x, z]);
  const trim = (box) => { // only as far as there is a house. full: how much of it that is
    let n = 0;
    const e = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, z] of cells) if (x > box[0] && x < box[2] && z > box[1] && z < box[3]) { n++; e[0] = Math.min(e[0], x); e[1] = Math.min(e[1], z); e[2] = Math.max(e[2], x); e[3] = Math.max(e[3], z); }
    if (n < 6) return null;
    const out = e.map((v, i) => { const w = v + (i < 2 ? -CELL / 2 : CELL / 2); if (Math.abs(w - box[i]) < 0.6) return box[i]; const l = line[i % 2].reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a)); return Math.abs(l - w) < 0.6 ? l : w; });
    return { box: out, n, full: Math.min(1, n * CELL * CELL / area(out)) };
  };
  const cost = (q, rough) => (roofOf(all, q.box, rough)?.cost ?? 0.45) + 0.5 * (1 - q.full), whole = trim([line[0][0], line[1][0], line[0].at(-1), line[1].at(-1)]), out = whole ? [whole] : [];
  const cut = (w) => {
    const one = cost(w, 150), { box } = w;
    if (one < 0.12) return null;
    let best = null;
    for (const k of [0, 1]) {
      const own = line[k].filter((v) => v > box[k] + 1.4 && v < box[k + 2] - 1.4), at = [...own.map((v) => [v, 0.96]), ...Array.from({ length: Math.max(0, Math.floor((box[k + 2] - box[k] - 3.4) / 0.7) + 1) }, (_, i) => [box[k] + 1.7 + 0.7 * i, 1])]; // where the outline has a corner anyway is a good place
      for (const [x, good] of at) {
        const a = trim(box.map((v, i) => (i === k + 2 ? x : v))), b = trim(box.map((v, i) => (i === k ? x : v)));
        if (!a || !b) continue;
        const r = roofOf(all, a.box, 80), s = roofOf(all, b.box, 80), ridge = r?.kind === 'lean' && s?.kind === 'lean' && r.way === 2 * k && s.way === 2 * k + 1; // cut along its ridge a plain roof only becomes two halves
        const sum = (((r?.cost ?? 0.45) + 0.5 * (1 - a.full)) * a.n + ((s?.cost ?? 0.45) + 0.5 * (1 - b.full)) * b.n) / (a.n + b.n) * good * (ridge ? 1.6 : 1);
        if (!best || sum < best.sum) best = { sum, k, x, a, b, r, s, free: good === 1 };
      }
    }
    if (!best) return null;
    const gain = (one - best.sum) * area(box);
    if (!(best.sum < less * one && gain > 2.5) && !(w.full < 0.86 && best.sum < one - 0.03)) return null;
    let { x } = best;
    if (best.free && best.r && best.s) { // now to the hand's breadth: every spot there belongs to one of the two
      const near = all.filter((q) => q[0] > box[0] && q[0] < box[2] && q[1] > box[1] && q[1] < box[3] && Math.abs(q[best.k] - x) < 1.3).map((q) => [q[best.k], ...[[best.r, best.a], [best.s, best.b]].map(([r, t]) => Math.min(1, Math.abs(q[2] - over(r, t.box, q[0], q[1]))))]), tried = [];
      for (let y = Math.max(box[best.k] + 1.4, x - 1.2); y <= Math.min(box[best.k + 2] - 1.4, x + 1.2); y += 0.1) tried.push([y, near.reduce((sum, q) => sum + (q[0] < y ? q[1] : q[2]), 0)]);
      const low = Math.min(...tried.map((t) => t[1])), same = tried.filter((t) => t[1] < low + 0.01).map((t) => t[0]);
      if (same.length) x = (same[0] + same.at(-1)) / 2;
    }
    const parts = [trim(box.map((v, i) => (i === best.k + 2 ? x : v))), trim(box.map((v, i) => (i === best.k ? x : v)))];
    return parts.every(Boolean) ? { gain, parts } : null;
  };
  while (out.length < room) {
    for (const w of out) if (w.cut === undefined) w.cut = cut(w);
    const best = out.reduce((a, w) => (w.cut && !(w.cut.gain <= a?.cut.gain) ? w : a), null);
    if (!best) break;
    out.splice(out.indexOf(best), 1, ...best.cut.parts);
  }
  return out.map(({ box }) => ({ box, roof: roofOf(all, box) }));
}

/** Puts boxes together again that one roof covers as well as two: an outline has corners where the roof over it has none. A strip along a house gets the slope of the roof next to it. */
export function joined(all, list) {
  const out = list.map((w) => ({ ...w }));
  const both = (a, b) => { for (const k of [0, 1]) if (Math.abs(a[k] - b[k]) < 0.45 && Math.abs(a[k + 2] - b[k + 2]) < 0.45 && Math.min(Math.abs(a[3 - k] - b[1 - k]), Math.abs(b[3 - k] - a[1 - k])) < 0.05) return [0, 1, 2, 3].map((i) => (i < 2 ? Math.min : Math.max)(a[i], b[i])); return null; }; // they share a whole side
  for (let again = true; again;) {
    again = false;
    search: for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      if (!out[i].low !== !out[j].low) continue; // what strips() took apart stays that way
      const box = both(out[i].box, out[j].box), a = out[i].roof, b = out[j].roof, one = box && (a || b) ? roofOf(all, box) : null, s = area(out[i].box), t = area(out[j].box);
      if (!one || one.cost > 1.25 * ((a?.cost ?? 0.4) * s + (b?.cost ?? 0.4) * t) / (s + t) + 0.03) continue;
      out.splice(j, 1);
      out[i] = { box, roof: one, low: out[i].low };
      again = true;
      break search;
    }
  }
  for (const w of out) {
    const [x0, z0, x1, z1] = w.box, k = x1 - x0 < z1 - z0 ? 0 : 1, wide = w.box[k + 2] - w.box[k];
    if (wide > 1.9) continue;
    const mid = [(x0 + x1) / 2, (z0 + z1) / 2], next = [-1, 1].map((e) => { const at = [...mid]; at[k] += e * (wide / 2 + 0.2); const o = out.find((q) => q !== w && q.roof && area(q.box) > 2 * area(w.box) && at[0] > q.box[0] && at[0] < q.box[2] && at[1] > q.box[1] && at[1] < q.box[3]); return o && { o, e, at }; }).filter(Boolean)[0];
    if (!next || next.o.roof.kind === 'flat') continue;
    const { o, e, at } = next, near = over(o.roof, o.box, ...at), into = [...at];
    into[k] += e * 0.6;
    const slope = Math.max(0, Math.min(0.8, (over(o.roof, o.box, ...into) - near) / 0.6)), seen = all.filter(([x, z]) => x > x0 && x < x1 && z > z0 && z < z1), high = seen.length > 2 ? level(seen) : near - slope * wide / 2;
    if (slope > 0.12 && Math.abs(high - (near - slope * wide / 2)) < 1.3) w.roof = { kind: 'lean', way: k ? (e > 0 ? 2 : 3) : e > 0 ? 0 : 1, eave: near - slope * wide, rise: slope * wide, off: 0.2, cost: 0.2, n: seen.length };
  }
  return out;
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

/** What lies a whole storey lower along one side of a roof, like the one over the front of a ground floor, is too narrow for roofs(), which cuts in the middle. It becomes a roof of its own that leans on the wall above or runs on as the high one does, or part of the roof next to it. */
export function strips(all, list) {
  const out = list.map((w) => ({ ...w, box: [...w.box] })), mid = (l) => l.sort((a, b) => a - b)[l.length >> 1];
  for (const w of [...out]) for (const i of [0, 1, 2, 3]) {
    const k = i % 2, e = i < 2 ? 1 : -1, b = w.box, from = b[i];
    if (!w.roof || w.roof.off > 0.5 || b[k + 2] - b[k] < 4.2 || b[3 - k] - b[1 - k] < 2.4) continue;
    const near = all.filter((q) => q[0] > b[0] && q[0] < b[2] && q[1] > b[1] && q[1] < b[3] && e * (q[k] - from) < 3.4 && q[1 - k] > b[1 - k] + 0.3 && q[1 - k] < b[3 - k] - 0.3).map((q) => [e * (q[k] - from), q[2] - over(w.roof, b, q[0], q[1]), q]);
    let best = null;
    for (let t = 0.375; t < 2.26; t += 0.05) {
      const band = near.filter((q) => q[0] < t), rest = near.filter((q) => q[0] >= t && q[0] < t + 1.1), low = band.filter((q) => q[1] < -0.9), fine = rest.filter((q) => Math.abs(q[1]) < 0.6).length;
      if (low.length < Math.max(5, 0.7 * band.length) || fine < Math.max(5, 0.7 * rest.length)) continue;
      const right = (low.length + fine) / (band.length + rest.length);
      if (!best || right > best.right + 0.002) best = { right, t, low, to: t }; else if (right > best.right - 0.002 && t - best.to < 0.06) Object.assign(best, { to: t, low }); // between two rows of spots it may be anywhere: the middle
    }
    if (!best) continue;
    const { low } = best, t = (best.t + best.to) / 2, strip = [...b], had = w.roof, high = mid(low.map((q) => q[2][2])), next = out.find((o) => o !== w && o.roof && Math.abs(o.box[(i + 2) % 4] - from) < 0.3 && Math.abs(o.box[1 - k] - b[1 - k]) < 0.5 && Math.abs(o.box[3 - k] - b[3 - k]) < 0.5);
    const goes = next && mid(low.map(([, , q]) => Math.abs(q[2] - over(next.roof, next.box, q[0], q[1])))) < 0.5;
    if (!goes && (t < 0.6 || high < 2.3)) continue; // the edge of the roof, or the ground next to it
    b[i] = strip[(i + 2) % 4] = from + e * t;
    w.roof = roofOf(all, b) ?? had;
    if (goes) { // the roof next door only goes on a bit farther
      next.box[(i + 2) % 4] = b[i];
      if (next.roof.kind === 'hip') next.roof = roofOf(all, next.box) ?? next.roof;
      continue;
    }
    const inner = low.filter((q) => q[0] > t / 2), outer = low.filter((q) => q[0] <= t / 2), slope = inner.length > 2 && outer.length > 2 ? Math.max(0.15, Math.min(0.6, (mid(inner.map((q) => q[2][2])) - mid(outer.map((q) => q[2][2]))) / (t / 2))) : 0.3, lean = { kind: 'lean', way: k ? (e > 0 ? 2 : 3) : e > 0 ? 0 : 1, eave: high - slope * t / 2, rise: slope * t, off: 0.2, cost: 0.2, n: low.length };
    const same = had.kind !== 'hip' && { ...had, eave: had.eave + mid(low.map((q) => q[1])), off: 0.2, cost: 0.2, n: low.length }, far = (r) => mid(low.map(([, , q]) => Math.abs(q[2] - over(r, strip, q[0], q[1]))));
    out.push({ box: strip, low: true, roof: same && same.eave > 1.7 && far(same) < far(lean) ? same : lean });
  }
  return out;
}
