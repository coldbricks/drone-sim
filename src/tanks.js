// Round things: oil tanks, gas holders and silos. The lists of buildings only have a circle and sometimes a height; in Google's picture one sees whether there is a cone on top or a roof that floats on the oil.
import { MADE, SKIN, about, spin } from './kit.js';
import { yaw } from './glue.js';
import { best } from './landmarks.js';

const { concrete, sheet, steel } = MADE, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), CORNERS = 24;

/** Is an outline a circle? p: its corners in meters. Gives { x, z, r }, or null. Eight corners are a gazebo or a chapel. */
export function circle(p) {
  const n = p.length > 1 && Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) < 0.01 ? p.length - 1 : p.length;
  if (n < 10) return null;
  let a = 0, x = 0, z = 0, long = 0;
  for (let i = 0; i < n; i++) { const [u, v] = p[i], [s, t] = p[(i + 1) % n], c = u * t - s * v; a += c; x += (u + s) * c; z += (v + t) * c; long += Math.hypot(s - u, t - v); }
  if (!(Math.abs(a) > 1) || 2 * Math.PI * Math.abs(a) / long ** 2 < 0.95) return null;
  x /= 3 * a; z /= 3 * a;
  const far = Array.from({ length: n }, (_, i) => Math.hypot(p[i][0] - x, p[i][1] - z)), r = far.reduce((s, v) => s + v, 0) / n;
  return far.every((v) => Math.abs(v - r) < 0.08 * r + 0.15) ? { x, z, r } : null;
}

const ring = (r) => Array.from({ length: CORNERS }, (_, i) => { const a = 2 * Math.PI * i / CORNERS; return [r * Math.cos(a), -r * Math.sin(a)]; }); // inside is to the right of the way

/** What such a thing is, as a plan like survey() makes them. b: what the lists know, at: its circle, h: how high it is, if anybody knows. */
export function vat(b, { x, z, r }, h, seed) {
  const high = h ?? clamp(1.1 * r + 3, 5, 14.6), silo = high > 3 * r && r < 14, rise = silo ? 0.45 * r : clamp(0.09 * r, 0.3, 2), H = Math.max(2.4, high - (h ? 0.5 * rise : 0));
  return { id: b.id, name: b.name, kind: 'tank', at: [x, z], turn: 0, floors: 1, base: 0, dye: b.scan?.p ? { x: b.scan.x, z: b.scan.z, s: b.scan.s, nx: b.scan.nx, nz: b.scan.nz, p: b.scan.p } : null, seen: null, step: 0, seed, made: silo ? 'concrete' : 'metal', old: false, layers: null, firm: 1, parts: [null],
    silo, oil: !silo && r > 3.4, lid: 'cone', deck: 0, ...sized(r, H, rise) };
}
const sized = (r, H, rise) => ({ r, H, rise, poly: ring(r), size: Math.PI * r * r, tall: H + Math.max(0, rise) + 0.4 });

/** Looks at the picture for how wide and how high it is there, and at what is on top of it. high(x, z): the highest surface there, around the middle of the plan, or null. Gives { by: [x, z] so far beside its place, plan: what changes }, or null when nothing like it stands there. */
export async function gauge({ r, H, silo }, high, breathe = null) {
  const n = 24, angles = Array.from({ length: n }, (_, i) => 2 * Math.PI * i / n), around = [], M = [], far = [];
  for (const f of [r + 2.5, r + 5]) for (const a of angles) { const h = high(f * Math.cos(a), f * Math.sin(a)); if (h !== null) around.push(h); }
  await breathe?.();
  if (around.length < n) return null;
  const floor = around.sort((a, b) => a - b)[Math.floor(0.2 * around.length)], up = Math.max(1.6, 0.4 * H), inside = (a, d) => { const h = high(d * Math.cos(a), d * Math.sin(a)); return h !== null && h > floor + up; };
  for (const a of angles) { // where its wall is
    let from = 0.8 * r - 0.3, to = 0.95 * r;
    if (!inside(a, from)) continue;
    const most = 1.25 * r + 1.5;
    while (to < most && inside(a, to)) { from = to; to += 0.08 * r + 0.2; }
    if (to >= most) continue; // something else stands right beside it
    for (let k = 0; k < 6; k++) { const m = (from + to) / 2; if (inside(a, m)) from = m; else to = m; }
    M.push([Math.cos(a), Math.sin(a), 1]);
    far.push((from + to) / 2);
    await breathe?.();
  }
  if (M.length < 0.45 * n) return null;
  const fits = best(M, far), [x, z, wide] = fits && Math.hypot(fits[0], fits[1]) < 0.35 * r + 1.5 ? fits : [0, 0, r], R = clamp(wide, 0.85 * r - 0.3, 1.18 * r + 0.5), spots = (d, k) => Array.from({ length: k }, (_, i) => high(x + d * Math.cos(2 * Math.PI * (i + 0.5) / k), z + d * Math.sin(2 * Math.PI * (i + 0.5) / k))).filter((h) => h !== null).sort((a, b) => a - b), of = (l, f) => l[Math.min(l.length - 1, Math.floor(f * l.length))];
  const edge = spots(R - Math.min(0.5, 0.1 * R), 24), half = spots(0.5 * R, 12), mid = spots(0.12 * R, 6);
  await breathe?.();
  if (edge.length < 12 || half.length < 6 || !mid.length) return null;
  const rim = of(edge, 0.7) - floor, flat = of(half, 0.5) - floor, peak = of(mid, 0.6) - floor;
  if (Math.max(rim, flat) < 2) return null;
  if (!silo && flat < rim - 1 && peak < rim - 0.8) return { by: [x, z], plan: { ...sized(R, rim, 0), lid: 'float', deck: Math.max(0.9, (flat + peak) / 2) } };
  const rise = clamp(peak - rim, 0.12, 0.7 * R);
  return { by: [x, z], plan: { ...sized(R, Math.max(2, rim), rise), lid: flat - rim > 0.62 * rise && rise > 0.12 * R ? 'dome' : 'cone', deck: 0 } };
}

/** Where it runs out of a tank: up to three holes in the shell, the one that gives most first. wall: numbers of its plates, P and B: where everything is and was (eight numbers each), at: the middle of its floor, level: how high it stands in there, size(i): how large a plate is, in square meters.
 *  Gives [{ a: which way it runs, y: how high above the floor, area, flow }]. */
export function holes(wall, P, B, [x, y, z], level, size) {
  const parts = Array.from({ length: 16 }, () => ({ u: 0, v: 0, y: Infinity, area: 0 }));
  for (const i of wall) {
    const o = 8 * i, up = B[o + 1] - y;
    if (up > level || !(P[o + 3] > 0.75 || Math.hypot(P[o] - B[o], P[o + 1] - B[o + 1], P[o + 2] - B[o + 2]) > 0.7)) continue;
    const a = Math.atan2(B[o + 2] - z, B[o] - x), q = parts[Math.floor((a / (2 * Math.PI) + 1) * 16) % 16];
    q.u += Math.cos(a); q.v += Math.sin(a); q.y = Math.min(q.y, up); q.area += size(i);
  }
  return parts.filter((q) => q.area).map((q) => ({ a: Math.atan2(q.v, q.u), y: q.y, area: q.area, flow: q.area * Math.sqrt(19.62 * (level - q.y)) })).sort((a, b) => b.flow - a.flow).slice(0, 3);
}

const even = (r) => r / Math.ceil(r / 2.7); // how wide the rings of a plate are: as wide as a piece may be

/** The pieces of it. The ones it stands on come first. */
export function tank(k, { r, H, rise, lid, deck, silo, seed }) {
  const n = clamp(Math.round(2 * Math.PI * r / 2.7), 10, 58), base = 0.35, wall = silo ? 0.26 : 0.09, roll = ((seed * 9301 + 49297) % 233280) / 233280, start = 2 * Math.PI * roll, around = (a, d) => [d * Math.sin(a), d * Math.cos(a)];
  const shell = silo ? { m: concrete, skin: SKIN.formed, tint: 0xb9b4a8, dress: true, firm: 0.5 } : { m: sheet, skin: SKIN.paint, tint: 0xc9c8c1, inner: SKIN.paint, innerTint: 0x231d19, dress: true, full: 2.9, firm: 3.3 }, plate = { m: sheet, skin: SKIN.paint, tint: 0xc4c3bc, inner: SKIN.paint, innerTint: 0x231d19, full: 2.9, firm: 3.3, tie: true, out: 4, lid: true }, iron = { m: steel, skin: SKIN.paint, tint: 0x8d918f, tie: true };
  k.disc([0, 0], r - 0.47, base, base, { cut: even(r - 0.47), m: concrete, skin: SKIN.formed, tint: 0x55524c, firm: 4 });
  k.round([0, 0], [r + 0.35, 0], [r + 0.35, base], n, 0.8, 1, { m: concrete, skin: SKIN.formed, tint: 0x9a978f, firm: 4 });
  const from = k.list.length, top = silo ? H : H - 0.34; // the roof is only stitched to the rim, so that it goes and the shell stays
  k.round([0, 0], [r, base], [r, top], n, wall, Math.max(1, Math.round((top - base) / 2.44)), shell);
  if (!silo) {
    const weak = Array.from({ length: 3 }, (_, i) => 2 * Math.PI * (i + (seed * (i + 3) * 0.618) % 1) / (3)); // where it opens
    for (const b of k.list.slice(from)) { const a = Math.atan2(b.p[0], b.p[2]); if (weak.some((w) => Math.abs(((a - w) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI) < Math.PI / n)) b.firm = 0.8; }
    k.round([0, 0], [r, top], [r, H], n, wall, 1, { ...shell, firm: 0.12 });
  }
  const posts = (d, many, top) => { for (let i = 0; i < many; i++) { const [x, z] = around(start + 2 * Math.PI * i / many, d), h = top - base - 0.02, m = Math.max(1, Math.ceil(h / 4.8)); for (let j = 0; j < m; j++) k.one([x, base + h * (j + 0.5) / m, z], [0.32, h / m, 0.32], { ...iron, round: true, skin: SKIN.rust, tint: 0x6a5a4c, firm: 0.05, tie: true }); } };
  if (lid === 'float') { // it lies on the oil and goes up and down with it
    k.disc([0, 0], r - wall - 0.1, deck, 0.3, { ...plate, cut: even(r - wall - 0.1), tint: 0xaeb0ab });
    k.round([0, 0], [r + 0.55, H - 0.95], [r, H - 0.95], n, 0.08, 1, { ...iron, out: 2 }); // stiffens the open top
    if (deck > 1.2) { posts(0, 1, deck - 0.3); for (let d = 5; d < r - 2; d += 5.5) posts(d, Math.max(5, Math.round(d * 1.05)), deck - 0.3); }
  } else {
    const at = (f) => H + 0.1 + rise * (lid === 'dome' ? Math.sqrt(Math.max(0, 1 - f * f)) : 1 - f), parts = Math.max(2, Math.round(r / 5)); // f: how far from the middle, 0 to 1
    for (let i = 0; i < parts; i++) {
      const f0 = 1 - i / parts, f1 = i === parts - 1 ? Math.min(0.25, 0.7 / r) : 1 - (i + 1) / parts, long = Math.hypot(r * (f0 - f1), at(f1) - at(f0));
      k.round([0, 0], [r * f0 + (i ? 0 : 0.04), at(f0)], [r * f1, at(f1)], clamp(Math.round(2 * Math.PI * r * (f0 + f1) / 2 / 2.7), 6, 58), 0.1, Math.max(1, Math.round(long / 2.7)), plate);
    }
    k.one([0, at(0) + 0.12, 0], [1.5, 0.24, 1.5], { ...plate, round: true }); // the vent in the middle
    if (!silo && r > 5) for (let i = 0, many = 2 * Math.max(5, Math.round(0.42 * r)); i < many; i++) { // rafters: they make one large piece of the roof
      const a = start + 2 * Math.PI * (i + 0.5) / many, inner = i % 2 ? 0.45 * r : 1, line = Math.max(1, Math.ceil((r - 0.5 - inner) / 4.8)), p = (f) => { const [x, z] = around(a, f); return [x, at(f / r) - 0.24, z]; };
      for (let j = 0; j < line; j++) { const u = inner + (r - 0.5 - inner) * j / line, v = inner + (r - 0.5 - inner) * (j + 1) / line; k.board(p(u), p(v), [0.12, 0.34], { cut: 6, m: steel, skin: SKIN.rust, tint: 0x6a5a4c, full: 0.5, firm: 2, tie: true }); }
    }
    if (!silo && r > 5) { posts(0, 1, at(0) - 0.45); for (let j = 1; j < parts; j++) posts(r * j / parts, 5 * j + 1, at(j / parts) - 0.45); }
  }
  if (H < 4) return;
  // stairs around the shell
  const steps = Math.round((H - base) / 0.42), turn = 0.62 / (r + 0.5), rail = [];
  for (let i = 0; i < steps; i++) {
    const a = start + 0.8 + i * turn, y = base + (i + 1) * (H - base) / steps, q = yaw(a);
    k.one([...around(a, r + 0.47)].flatMap((v, j) => (j ? [y - 0.03, v] : [v])), [0.6, 0.05, 0.88], { ...iron, q });
    if (i % 3 === 0 || i === steps - 1) { const [x, z] = around(a, r + 0.86); k.one([x, y + 0.5, z], [0.05, 1, 0.05], { ...iron, q, tint: 0xb9a23a }); rail.push([x, y + 1.02, z]); }
  }
  for (let i = 1; i < rail.length; i++) k.strut(rail[i - 1], rail[i], 0.05, { ...iron, tint: 0xb9a23a });
  if (silo) return;
  for (const [a, wide] of [[start - 0.5, 0.42], [start - 0.5 - 1.3 / r, 0.3]]) { // the pipes it is filled through
    const q = spin(yaw(a), about(1, 0, 0, Math.PI / 2)), [x, z] = around(a, r + 1.35), [u, v] = around(a, r + 2.2), [s, t] = around(a, r + 1.2);
    k.one([x, 0.95, z], [wide, 2.6, wide], { ...iron, round: true, q, tint: 0xa9aaa4 }).one([u, 0.36, v], [wide, 0.7, wide], { ...iron, round: true, tint: 0xa9aaa4 }).one([s, 0.95 + wide / 2 + 0.22, t], [0.5, 0.1, 0.5], { ...iron, round: true, tint: 0xa3221b });
  }
}
