// Churches out of what the laser saw of them: nave, aisles and transept, each with the roof it has out there, and a tower where something sticks out of those.
import { MADE, SKIN } from './kit.js';
import { joined, level, over, roofs } from './roof.js';

const { brick, concrete, stone, wood } = MADE, SLATE = { m: wood, skin: SKIN.shingles, inner: SKIN.planks, tint: 0x3a3c40 }, BEAM = { m: wood, skin: SKIN.planks, tint: 0x5d4731, firm: 1.6 };

const has = ([x0, z0, x1, z1], x, z) => x > x0 && x < x1 && z > z0 && z < z1;

/** What belongs together of some spots: none farther than gap from the next. */
function bunches(list, gap) {
  const left = [...list], out = [];
  while (left.length) {
    const some = [left.pop()];
    for (let i = 0; i < some.length; i++) for (let k = left.length - 1; k >= 0; k--) if (Math.hypot(left[k][0] - some[i][0], left[k][1] - some[i][1]) < gap) some.push(...left.splice(k, 1));
    out.push(some);
  }
  return out;
}
const across = (some) => Math.max(...[0, 1].map((k) => Math.max(...some.map((q) => q[k])) - Math.min(...some.map((q) => q[k]))));

/** What stands there: { wings: [{ box, kind, way, eave, rise }], towers: [{ box, eave, top }] }, or null when the laser saw too little of it. p: its outline, seen: spots [x, z, height], step: how far apart those are, inside(x, z): is that in the outline? boxes: the largest rectangles in it.
 *  kind: 'flat', 'gable' (way 0: its ridge along x, 1: along z) or 'lean' (goes up toward one side, see over() in roof.js). */
export function aisles(p, seen, step, inside, boxes = []) {
  const half = level(seen, 0.5) + 6, tips = bunches(seen.filter((q) => q[2] > half), 1.6 * step), most = level(tips.length && tips.every((b) => across(b) < 11) ? seen.filter((q) => q[2] <= half) : seen, 0.85), towers = [], rest = new Set(seen.filter((q) => q[2] > 1.8)); // where the laser saw little of the roof, a tower may be a large part of it all
  if (most < 3) return null;
  for (const some of bunches(seen.filter((q) => q[2] > most + 3), 1.6 * step)) {
    const [X, Z, H] = [0, 1, 2].map((k) => some.map((q) => q[k]).sort((a, b) => a - b)), box = [X[0], Z[0], X.at(-1), Z.at(-1)].map((v, i) => v + (i < 2 ? -0.4 : 0.4) * step), top = H.at(-1), long = Math.max(box[2] - box[0], box[3] - box[1]);
    if (long > 13 || (long > 9 && top - H[0] < 0.4 * long)) continue; // that is a high roof
    for (const q of some) rest.delete(q);
    if (some.length < 3 || some.length * step ** 2 < 3) continue; // a cross, a mast
    for (const k of [0, 1]) if (box[k + 2] - box[k] < 2.6) { const m = (box[k] + box[k + 2]) / 2; box[k] = m - 1.3; box[k + 2] = m + 1.3; }
    towers.push({ box, eave: Math.min(top - 0.5, Math.max(most + 1.5, H[Math.floor(0.3 * H.length)])), top });
  }
  const clear = [...rest];
  if (clear.length * step ** 2 < 0.35 * boxes.reduce((sum, [x0, z0, x1, z1]) => sum + (x1 - x0) * (z1 - z0), 0)) { // steep black slate throws nothing back but at its ridge: so that is what is known, and below it a roof as steep as they are
    const all = clear.filter((q) => q[2] > 3), wings = boxes.map((box) => {
      const [x0, z0, x1, z1] = box, w = x1 - x0, d = z1 - z0, half = Math.min(w, d) / 2, here = all.filter(([x, z]) => has(box, x, z)), top = here.length > 3 ? level(here, 0.75) : 0.8 * level(all, 0.6), eave = Math.max(3, top - 1.15 * half, 0.4 * top);
      return top > 3.6 ? { box, kind: 'gable', way: w >= d ? 0 : 1, eave, rise: top - eave } : { box, kind: 'flat', way: 0, eave: Math.max(2.6, top), rise: 0 };
    });
    return wings.length && all.length > 5 ? { wings, towers: towers.sort((a, b) => b.top - a.top).slice(0, 6) } : null;
  }
  if (clear.length < 40) return null;
  const { wings } = [[8, 0.74], [14, 0.93]].map(([room, less]) => { // a nave between its aisles takes two cuts before anything fits better, so once more with more patience
    const list = joined(clear, roofs(clear, p, inside, room, less)).map(({ box, roof }) => {
      const [x0, z0, x1, z1] = box, here = clear.filter(([x, z]) => x > x0 && x < x1 && z > z0 && z < z1);
      if (Math.min(x1 - x0, z1 - z0) < 2.4 || here.length < 4) return null;
      if (!roof || roof.eave < 2 || roof.off > 2.5 || roof.rise < 0.6) return { box, kind: 'flat', way: 0, eave: Math.max(2.4, level(here, 0.5)), rise: 0 };
      return { box, kind: roof.kind === 'hip' ? 'gable' : roof.kind, way: roof.kind === 'hip' ? (x1 - x0 >= z1 - z0 ? 0 : 1) : roof.way, eave: roof.eave, rise: roof.rise }; // the ends of a hip roof are not worth the trouble up there
    }).filter(Boolean);
    return { wings: list, off: clear.reduce((sum, [x, z, h]) => sum + Math.min(4, Math.abs(h - Math.max(0, ...list.filter((w) => has(w.box, x, z)).map((w) => over(w, w.box, x, z))))), 0) / clear.length + 0.02 * list.length };
  }).reduce((a, b) => (b.off < a.off ? b : a));
  if (!wings.length) return null;
  return { wings: wings.sort((a, b) => (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]) - (a.box[2] - a.box[0]) * (a.box[3] - a.box[1])), towers: towers.sort((a, b) => b.top - a.top).slice(0, 6) };
}

const into = ([x0, z0, x1, z1], x, z) => [Math.max(x0, Math.min(x1, x)), Math.max(z0, Math.min(z1, z))], GLASS = [0x141a30, 0x2a1430, 0x142a20];

/** Puts it up. p: its outline, c: how large the pieces are, about; ground: [x, z, wide, deep] of the plates of its floor, roll: a dice; sides, within, beside: see real.js. */
export function minster(k, { wings, towers }, p, c, ground, roll, { sides, within, beside }) {
  const bricks = roll() < 0.45, t = 0.5, wall = { m: bricks ? brick : stone, skin: bricks ? SKIN.oldbrick : SKIN.ashlar, tint: bricks ? 0 : [0x8f8a7c, 0x7d776a, 0x9a8f7a][Math.floor(roll() * 3)] }, pale = { m: stone, skin: SKIN.ashlar, tint: 0x9a948a, firm: 2 }, cut = [Math.max(1.1, c), Math.max(0.75, 0.6 * c)];
  const high = (w, x, z) => over(w, w.box, ...into(w.box, x, z)) - 0.18, near = (x, z) => within(p, x, z) || beside(p, x, z) < 0.45; // the walls end under the roof
  towers = towers.map((o) => ({ ...o, box: o.box.map((v, i) => { // a tower at the edge has its walls where the outline is
    const q = [(o.box[0] + o.box[2]) / 2, (o.box[1] + o.box[3]) / 2];
    q[i % 2] = v;
    const d = beside(p, ...q), out = i < 2 ? -1 : 1;
    return within(p, ...q) ? (d < 1 && !within(p, ...q.map((a, j) => (j === i % 2 ? a + out * (d + 0.1) : a))) ? v + out * d : v) : v - out * d;
  }) })).filter(({ box: [x0, z0, x1, z1] }) => Math.min(x1 - x0, z1 - z0) > 2);
  const next = (w, x, z) => { let y = 0; for (const o of wings) if (o !== w && has(o.box, x, z)) y = Math.max(y, high(o, x, z)); return towers.some((o) => has(o.box, x, z)) ? Infinity : y; }; // how high something else stands there already
  const lines = wings.concat(towers).map((o) => o.box), parted = ([ax, az], [bx, bz], l) => { // where a wall meets the edge of another roof
    const u = [(bx - ax) / l, (bz - az) / l], s = [0, l];
    for (const b of lines) for (let i = 0; i < 4; i++) { const v = u[i % 2], q = (b[i] - (i % 2 ? az : ax)) / v; if (Math.abs(v) > 0.02 && q > 0.3 && q < l - 0.3 && has([b[0] - 0.6, b[1] - 0.6, b[2] + 0.6, b[3] + 0.6], ax + u[0] * q, az + u[1] * q)) s.push(q); }
    return s.sort((x, y) => x - y).filter((v, i, all) => !i || v - all[i - 1] > 0.02);
  };
  const raise = (a, b, y0, top, { low = 0, door = false } = {}) => { // a wall up to a roof, seen from outside from left to right. low: it stands over another roof
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], pin = [u[1], -u[0]], at = (s, deep = 0) => [a[0] + u[0] * s + pin[0] * deep, a[1] + u[1] * s + pin[1] * deep], y = (s) => top(...at(Math.max(0.03, Math.min(l - 0.03, s)), 0.3)), least = Math.min(y(0), y(l)), h = least - y0, q = k.turnTo([u[0], 0, u[1]]);
    if (h > 0.5) {
      const each = 4.4, rows = Math.max(1, Math.round(h / cut[1])), dy = h / rows, snap = (v) => Math.max(1, Math.round(v / dy)) * dy, tall = snap(Math.min(5, 0.55 * h)), some = h > 2.6 ? Math.max(0, Math.floor((l - 1.2) / each)) : 0, open = door && h > 3.4 && l > 5, wide = 2.2, rose = open && h > 8.5;
      const holes = Array.from({ length: some }, (_, j) => ({ at: l / 2 + (j + 0.5 - some / 2) * each - 0.65, w: 1.3, y: snap(0.24 * h), h: tall, pane: 1, up: 2, tint: GLASS[j % 3] })).filter((o) => !open || Math.abs(o.at + 0.65 - l / 2) > wide / 2 + 0.9);
      if (open) holes.push({ at: l / 2 - wide / 2, w: wide, y: 0, h: snap(2.8) }, ...(rose ? [{ at: l / 2 - 1.3, w: 2.6, y: snap(h - 3.9), h: snap(2.6), pane: 2, up: 2, tint: GLASS[1] }] : []));
      k.wall(at(0), at(l), y0, h, t, cut, { ...wall, holes });
      if (open) for (const e of [-1, 1]) { const [x, z] = at(l / 2 + e * wide / 4, 0.25); k.one([x, y0 + snap(2.8) / 2, z], [wide / 2 - 0.02, snap(2.8) - 0.02, 0.09], { m: wood, skin: SKIN.planks, tint: 0x4a2f1c, q, out: 4 }); }
      if (low) { // arches between nave and aisle carry it
        const posts = Math.max(1, Math.round(l / 4.5));
        k.wall(at(0), at(l), y0 - 0.6, 0.6, t, [Math.max(1.5, c), 0.6], pale);
        for (let j = 0; j <= posts; j++) { const [x, z] = at(0.3 + (l - 0.6) * j / posts, t / 2); k.fill([x - 0.3, 0.2, z - 0.3], [x + 0.3, y0 - 0.6, z + 0.3], [0.6, 2.2, 0.6], pale); }
      }
    }
    const parts = Math.max(1, Math.round(l / Math.max(1, cut[0] * 0.8))), base = Math.max(y0, least); // what is over that under a slope
    if (!low || h > 0.5) for (let j = 0; j < parts; j++) {
      const more = Math.min(y(l * j / parts), y(l * (j + 1) / parts)) - base, r = Math.max(1, Math.round(more / Math.max(1.2, cut[1]))), [x, z] = at(l * (j + 0.5) / parts, t / 2);
      if (more > 0.25) for (let e = 0; e < r; e++) k.one([x, base + more * (e + 0.5) / r, z], [l / parts, more / r, t], { ...wall, q, out: 4 });
    }
  };
  const roofAt = (x, z) => { // the roof over a spot at the edge: which wing it belongs to
    let best = null, off = 4;
    for (const w of wings) { const [a, b] = into(w.box, x, z), d = Math.hypot(a - x, b - z); if (d < off - 0.01 || (d < 0.01 && best && high(w, x, z) > high(best, x, z))) { best = w; off = Math.max(d, 0.01); } }
    return best;
  };

  for (const [x, z, a, b] of ground) k.one([x, 0.1, z], [a, 0.2, b], { m: stone, skin: SKIN.tile, firm: 1.5 });
  for (const { box: [x0, z0, x1, z1], eave, top } of towers) {
    const w = x1 - x0, d = z1 - z0, m = [(x0 + x1) / 2, (z0 + z1) / 2], bell = eave > 9 ? { y: eave - 4.4, h: Math.max(cut[1], 2.4) } : null, up = top - eave;
    for (const [x, z] of [[x0, z0], [x1 - t, z0], [x1 - t, z1 - t], [x0, z1 - t]]) k.fill([x, 0.2, z], [x + t, eave, z + t], [t, Math.max(1, 1.2 * cut[1]), t], { ...wall, dress: true, firm: 1.6 });
    for (const [a, b, l] of [[[x0 + t, z1], [x1 - t, z1], w - 2 * t], [[x1, z1 - t], [x1, z0 + t], d - 2 * t], [[x1 - t, z0], [x0 + t, z0], w - 2 * t], [[x0, z0 + t], [x0, z1 - t], d - 2 * t]]) k.wall(a, b, 0.2, eave - 0.2, t, cut, { ...wall, firm: 1.4, holes: bell && l > 2.4 ? [{ at: l / 2 - 0.6, w: 1.2, ...bell }] : [] });
    for (let y = 5; y < eave - 3; y += 5.5) k.fill([x0 + t, y, z0 + t], [x1 - t, y + 0.25, z1 - t], [Math.max(1.3, c), 0.25, Math.max(1.3, c)], { ...BEAM, tie: true });
    k.fill([x0, eave, z0], [x1, eave + 0.3, z1], [Math.max(1.3, c), 0.3, Math.max(1.3, c)], { m: concrete, skin: SKIN.panels, tint: 0x8f8a7c, tie: true });
    const r = Math.min(w, d) / 2 - 0.1;
    if (up > 2) {
      k.faceted(m, [r, eave + 0.3], [0.16, top], 4, Math.max(2, Math.round(2 * r / Math.max(1.2, 0.7 * c))), 0.2, Math.max(2, Math.round(Math.hypot(up, r) / Math.max(1.3, 0.8 * c))), { ...SLATE, firm: 1.6, shift: false });
      const mast = up - 1.3 * up / r, at = (y) => r * (1 - (y - 0.3) / (up - 0.3)) - 0.28; // the frame inside: a mast, and beams from it to every side
      if (mast > 1) k.strut([m[0], eave + 0.3, m[1]], [m[0], eave + mast, m[1]], 0.3, { ...BEAM, cut: 2 });
      for (let y = 1.4; y < mast - 0.3; y += 2.8) { const v = at(y + 0.12); if (v > 0.5) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) k.one([m[0] + a * (0.15 + v) / 2, eave + y, m[1] + b * (0.15 + v) / 2], a ? [v - 0.15, 0.22, 0.2] : [0.2, 0.22, v - 0.15], { ...BEAM, tie: true }); }
    } else for (const [a, b, e, f] of [[x0, z0, x1, z0 + 0.4], [x0, z1 - 0.4, x1, z1], [x0, z0 + 0.4, x0 + 0.4, z1 - 0.4], [x1 - 0.4, z0 + 0.4, x1, z1 - 0.4]]) { // battlements
      const along = e - a > f - b, long = along ? e - a : f - b, n = Math.max(1, Math.round(long / 1.4));
      for (let i = 0; i < n; i += 2) { const s = (i + 0.5) / n; k.one([along ? a + long * s : (a + e) / 2, eave + 0.7, along ? (b + f) / 2 : b + long * s], along ? [long / n, 0.8, 0.4] : [0.4, 0.8, long / n], wall); }
    }
  }
  // the walls outside: along the outline, as high as the roof over them
  const posts = [], outer = sides(p, t, posts).flatMap((s) => { const u = [(s.b[0] - s.a[0]) / s.l, (s.b[1] - s.a[1]) / s.l], v = parted(s.a, s.b, s.l), at = (q) => [s.a[0] + u[0] * q, s.a[1] + u[1] * q]; return v.slice(1).map((q, i) => { const m = at((q + v[i]) / 2), x = m[0] + 0.6 * u[1], z = m[1] - 0.6 * u[0]; return { a: at(v[i]), b: at(q), l: q - v[i], u, w: towers.some((o) => has(o.box, x, z)) ? null : roofAt(x, z) }; }); }).filter((s) => s.w && s.l > 0.25);
  const size = ({ box: [x0, z0, x1, z1] }) => (x1 - x0) * (z1 - z0), front = outer.filter(({ l }) => l > 5).map((s) => ({ s, good: size(s.w) * (s.w.kind === 'gable' && Math.abs(s.u[s.w.way ? 0 : 1]) > 0.9 ? 4 : 1) + s.l })).sort((a, b) => b.good - a.good)[0]?.s; // the way in is under a gable, if there is one
  for (const s of outer) raise(s.a, s.b, 0.2, (x, z) => high(s.w, x, z), { door: s === front });
  for (const [x, z, u, v] of posts) { const w = towers.some(({ box: [a, b, e, f] }) => has([a - 0.1, b - 0.1, e + 0.1, f + 0.1], x, z)) ? null : roofAt(x, z), h = w ? high(w, x, z) - 0.35 : 0, rows = Math.max(1, Math.round(h / Math.max(1, 1.2 * cut[1]))); if (h > 0.5) for (let j = 0; j < rows; j++) k.one([x, 0.2 + (j + 0.5) * h / rows, z], [t, h / rows, t], { ...wall, q: k.turnTo([u, 0, v]), dress: true, firm: 1.3 }); }

  wings.forEach((w, n) => {
    const [x0, z0, x1, z1] = w.box, from = k.list.length, W = x1 - x0, D = z1 - z0, m = [(x0 + x1) / 2, (z0 + z1) / 2], piece = [Math.max(1.4, c), Math.max(1.3, 0.8 * c)];
    for (const [a, b] of [[[x0, z1], [x1, z1]], [[x1, z1], [x1, z0]], [[x1, z0], [x0, z0]], [[x0, z0], [x0, z1]]]) { // and those inside, where a lower roof meets a higher one
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], at = (s) => [a[0] + u[0] * s, a[1] + u[1] * s], v = parted(a, b, l);
      for (let i = 1; i < v.length; i++) {
        let [s0, s1] = [v[i - 1], v[i]];
        while (s1 - s0 > 0.6 && (!within(p, ...at(s0)) || beside(p, ...at(s0)) < t)) s0 += 0.1; // up to the wall outside
        while (s1 - s0 > 0.6 && (!within(p, ...at(s1)) || beside(p, ...at(s1)) < t)) s1 -= 0.1;
        const q = at((s0 + s1) / 2), low = next(w, q[0] - 0.7 * u[1], q[1] + 0.7 * u[0]);
        if (s1 - s0 < 0.8 || !within(p, ...q) || beside(p, ...q) < 1.1 || low === Infinity) continue;
        const long = s1 - s0, under = (s) => { const [x, z] = at(s); return next(w, x - 0.7 * u[1], z + 0.7 * u[0]); }, lows = [0.08, 0.3, 0.5, 0.7, 0.92].map((e) => under(s0 + e * long)).filter((y) => y < Infinity);
        if (Math.max(...lows) - Math.min(...lows) < 0.6) { raise(at(s0), at(s1), low ? low + 0.28 : 0.2, (x, z) => high(w, x, z), { low }); continue; }
        const parts = Math.max(1, Math.round(long / Math.max(1, cut[0] * 0.8))), edge = (s) => { const [x, z] = at(s); return high(w, x + 0.3 * u[1], z - 0.3 * u[0]); }; // the lower roof is a slope, too: strips from the one to the other
        for (let j = 0; j < parts; j++) {
          const [a0, a1] = [s0 + long * (j + 0.02) / parts, s0 + long * (j + 0.98) / parts], bottom = Math.max(under(a0), under(a1)), y0 = bottom ? bottom + 0.28 : 0.2, more = Math.min(edge(a0), edge(a1)) - y0, r = Math.max(1, Math.round(more / Math.max(1.2, cut[1]))), [x, z] = at(s0 + long * (j + 0.5) / parts);
          if (more > 0.3) for (let e = 0; e < r; e++) k.one([x + u[1] * t / 2, y0 + more * (e + 0.5) / r, z - u[0] * t / 2], [long / parts, more / r, t], { ...wall, q: k.turnTo([u[0], 0, u[1]]), out: 4 });
        }
      }
    }
    if (w.kind === 'flat') { // a deck, on posts where it is wide
      k.fill([x0, w.eave - 0.18, z0], [x1, w.eave + 0.02, z1], [Math.max(2, c), 0.2, Math.max(2, c)], { m: concrete, skin: SKIN.bitumen, inner: SKIN.ceiling, out: 2, tie: true, slab: true });
      const nx = Math.max(1, Math.round(W / 6)), nz = Math.max(1, Math.round(D / 6));
      for (let i = 1; i < nx; i++) for (let j = 1; j < nz; j++) { const x = x0 + W * i / nx, z = z0 + D * j / nz; k.fill([x - 0.25, 0.2, z - 0.25], [x + 0.25, w.eave - 0.18, z + 0.25], [0.5, 2.4, 0.5], { m: concrete, skin: SKIN.formed, firm: 1.6 }); }
    } else {
      const along = w.kind === 'gable' ? w.way : w.way < 2 ? 1 : 0, long = along ? D : W, wide = along ? W : D, half = w.kind === 'gable' ? wide / 2 : wide, l = Math.hypot(half, w.rise), frames = Math.max(1, Math.round(long / 4.5)), spot = (s, v, y) => (along ? [m[0] + v, y, m[1] + s] : [m[0] + s, y, m[1] + v]); // s: along the ridge, v: across it
      const put = (e, foot) => { // one slope. e: on which side its lower edge is, foot: how far that is from the middle
        const less = 0.35, turn = along ? e * Math.PI / 2 : e > 0 ? 0 : Math.PI, at = spot(0, e * (foot + less), w.eave - less * w.rise / half);
        k.slope(at, [w.rise * (half + less) / half, half + less], long + 0.5, 0.16, piece, turn, { ...SLATE, firm: 1.6 });
        for (let i = 0; i <= frames; i++) { const s = (i / frames - 0.5) * (long - 1.2), a = spot(s, e * (foot - 0.5), w.eave + w.rise * 0.5 / half - 0.2), b = spot(s, e * (foot - half + 0.12), w.eave + w.rise * (1 - 0.12 / half) - 0.2); k.strut(a, b, 0.24, { ...BEAM, cut: 3 }); }
      };
      const rows = Math.max(0, Math.ceil(wide / 7.5) - 1), under = (v) => (w.kind === 'gable' ? w.eave + w.rise * (1 - Math.abs(v) / half) : w.eave + w.rise * (0.5 + (w.way % 2 ? -1 : 1) * v / wide)) - 0.2 - 0.13 * l / half; // rows of columns between the nave and its aisles: nothing that wide holds without
      for (let j = 1; j <= rows; j++) for (let i = 0; i <= frames; i++) {
        const v = wide * (j / (rows + 1) - 0.5), [x, , z] = spot((i / frames - 0.5) * (long - 1.2), v, 0), y = under(v);
        if (Math.abs(v) < 0.4 || next(w, x, z) || y < 2 || (beside(p, x, z) < 0.9 && within(p, x, z))) continue; // none in the middle of the nave
        const a = w.eave - 0.15 - 0.14, parts = w.kind === 'gable' && y > w.eave ? [[0.2, a], [a + 0.29, y]] : [[0.2, y]]; // the tie beam goes through
        for (const [y0, y1] of parts) if (y1 - y0 > 0.4) k.fill([x - 0.32, y0, z - 0.32], [x + 0.32, y1, z + 0.32], [0.64, 2.2, 0.64], { ...pale, tie: true });
      }
      if (w.kind === 'gable') {
        put(1, half);
        put(-1, half);
        for (let i = 0; i <= frames; i++) { const s = (i / frames - 0.5) * (long - 1.2), y = w.eave - 0.15; k.strut(spot(s, -half + 0.3, y), spot(s, half - 0.3, y), 0.26, { ...BEAM, cut: 3.4 }); if (l > 5) k.strut(spot(s, 0, y + 0.13), spot(s, 0, w.eave + w.rise - 0.3), 0.22, { ...BEAM, cut: 3 }); }
        k.strut(spot(-long / 2, 0, w.eave + w.rise + 0.1), spot(long / 2, 0, w.eave + w.rise + 0.1), 0.24, { ...SLATE, cut: Math.max(1.6, c), firm: 1.6 });
      } else put(w.way === 0 || w.way === 2 ? -1 : 1, half / 2); // its low side
      if (!n) for (let i = 0; i < long / 1.3 - 4; i++) for (const e of [-1, 1]) { const [x, , z] = spot(-long / 2 + 2.6 + i * 1.3, e * Math.min(half * 0.5, 2.4), 0); if (within(p, x, z) && beside(p, x, z) > 1.8 && !next(w, x, z)) k.at([x, 0.2, z], along ? 0 : Math.PI / 2, () => k.one([0, 0.45, 0], [2.4, 0.06, 0.42], { m: wood, skin: SKIN.floor, firm: 0.1 }).one([0, 0.68, -0.2], [2.4, 0.5, 0.05], { m: wood, skin: SKIN.floor, firm: 0.1 })); } // pews
    }
    k.list.push(...k.list.splice(from).filter((b) => near(b.p[0], b.p[2]))); // a roof ends where the house does
  });
}
