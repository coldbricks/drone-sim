// The roads around a place as something one can drive on: lanes with a place for every few meters, which lane leads into which, who has to wait for whom, and how high it all lies.
// roads.py says where the roads are. Everything here is in meters: x to the east, z to the south, and only numbers, so it runs in a worker and in the tests.
export const STEP = 4; // meters from one place of a lane to the next
const FINE = 2; // the same where one crosses a junction
const RAD = Math.PI / 180, SWAY = 2.6; // m/s^2: so hard one lets a curve push
const RANK = { motorway: 8, trunk: 7, primary: 6, secondary: 5, tertiary: 4, unclassified: 3, residential: 2, living_street: 1 };
const LIMIT = { motorway: 29, trunk: 24.6, primary: 17.9, secondary: 15.6, tertiary: 13.4, unclassified: 13.4, residential: 11.2, living_street: 4.5 }; // m/s where no sign is known
export const WIDE = { motorway: 3.65, trunk: 3.6, primary: 3.45, secondary: 3.4, tertiary: 3.3, unclassified: 3.1, residential: 3, living_street: 2.7 };
const DAILY = { motorway: 13000, trunk: 8500, primary: 5500, secondary: 3600, tertiary: 1900, unclassified: 450, residential: 130, living_street: 30 }; // cars per lane on a day where nobody has counted
const TURN = { left: -1, slight_left: -1, sharp_left: -1, reverse: -1, right: 1, slight_right: 1, sharp_right: 1, through: 0, none: 0, '': 0, merge_to_left: 0, merge_to_right: 0 };

/** From places on Earth to meters around one of them: east, up, north. */
export function local(lat0, lon0) {
  const A = 6378137, E = 0.00669437999014, spot = (lat, lon, h) => { const p = lat * RAD, l = lon * RAD, n = A / Math.sqrt(1 - E * Math.sin(p) ** 2); return [(n + h) * Math.cos(p) * Math.cos(l), (n + h) * Math.cos(p) * Math.sin(l), (n * (1 - E) + h) * Math.sin(p)]; };
  const o = spot(lat0, lon0, 0), sp = Math.sin(lat0 * RAD), cp = Math.cos(lat0 * RAD), sl = Math.sin(lon0 * RAD), cl = Math.cos(lon0 * RAD);
  return (lat, lon, h = 0) => { const q = spot(lat, lon, h), x = q[0] - o[0], y = q[1] - o[1], z = q[2] - o[2]; return [-sl * x + cl * y, cp * cl * x + cp * sl * y + sp * z, -sp * cl * x - sp * sl * y + cp * z]; };
}

/** Where people drive on the left, roughly: [south, west, north, east] each. */
const LEFT = [[49.8, -11, 61, 2], [-48, 110, -9, 180], [30, 129, 46, 146], [24, 122, 30, 131], [5, 68, 30, 89], [-35, 12, -15, 41], [5, 97, 20.5, 106], [-11, 95, 7, 119], [22.1, 113.8, 22.6, 114.5], [34.5, 32, 35.8, 34.7], [-12, 29, 5, 42], [17.6, -78.5, 18.6, -76]];
export const onLeft = (lat, lon) => LEFT.some(([s, w, n, e]) => lat > s && lat < n && lon > w && lon < e) && !(lat > 49.8 && lat < 51.1 && lon > 1.4); // not Calais

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const long = (p) => { let l = 0; for (let i = 1; i < p.length; i++) l += far(p[i], p[i - 1]); return l; };
/** Which way it goes from a to b: 0 is north, a quarter turn east. */
const way = (a, b) => Math.atan2(b[0] - a[0], a[1] - b[1]);

/** The same line with a place every `step` meters, from `from` to `to`, with its corners rounded a little. */
export function even(p, step, from = 0, to = long(p), soft = 0) {
  const n = Math.max(2, Math.round((to - from) / step) + 1), at = (s) => { let l = s; for (let i = 1; i < p.length; i++) { const d = far(p[i], p[i - 1]); if (l <= d || i === p.length - 1) { const t = d ? l / d : 0; return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t]; } l -= d; } return p[0]; };
  let out = [], i = 1, left = 0; // one walk along it, not one per place
  for (let k = 0; k < n; k++) { const s = from + (to - from) * k / (n - 1); while (i < p.length - 1 && s > left + far(p[i], p[i - 1])) left += far(p[i], p[i - 1]), i++; const d = far(p[i], p[i - 1]), t = d ? (s - left) / d : 0; out.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t]); }
  for (let r = 0; r < soft; r++) out = out.map((q, k) => (k && k < n - 1 ? [0.25 * out[k - 1][0] + 0.5 * q[0] + 0.25 * out[k + 1][0], 0.25 * out[k - 1][1] + 0.5 * q[1] + 0.25 * out[k + 1][1]] : q));
  return at && out;
}

/** How many lanes a road has: along it, against it, and in the middle for turning. */
export function lanesOf(w) {
  if (w.one) return { fore: Math.max(1, Math.min(8, w.lanes ?? (w.link ? 1 : w.kind === 'motorway' || w.kind === 'trunk' ? 2 : 1))), back: 0, both: 0 };
  const all = Math.max(2, Math.min(14, w.lanes ?? 2)), both = w.both ?? (w.fore || w.back ? Math.max(0, all - (w.fore ?? 1) - (w.back ?? 1)) % 2 : all % 2), half = Math.floor((all - both) / 2);
  return { fore: w.fore ?? Math.max(1, w.back ? all - both - w.back : half), back: w.back ?? Math.max(1, w.fore ? all - both - w.fore : half), both };
}

/** What every lane is painted for, from the left to the right: a set of -1 left, 0 straight on, 1 right. Null when nobody knows. */
export const painted = (text, n) => { const all = text?.split('|').map((t) => new Set(t.split(';').map((v) => TURN[v.trim()] ?? 0))); return all?.length === n ? all : null; };

/** How busy a road is in one direction: { cars: on a day, peak: which part of them in the busiest hour, single, semis: which part of them are trucks }. first: is it the direction more people take in the morning? */
function busy(w, n, first) {
  const [cars, single, semis, peak, main, one] = w.count ?? [];
  if (!cars) return { cars: DAILY[w.kind] * (w.link ? 0.45 : 1) * n, peak: 0.095, main: 0.55, first, single: w.kind === 'residential' ? 0.02 : 0.045, semis: { motorway: 0.08, trunk: 0.05, primary: 0.015 }[w.kind] ?? 0.004, counted: false };
  const all = one || main > 0.98;
  return { cars: all ? cars : cars / 2, peak: Math.max(0.06, Math.min(0.2, peak || 0.095)), main: all ? 0.5 : Math.max(0.5, Math.min(0.75, main || 0.55)), first, single: single / cars, semis: semis / cars, counted: true };
}

// How the cars of a day are spread over its hours, as part of the busiest one: an ordinary working day
const HOURS = [0.12, 0.08, 0.06, 0.07, 0.13, 0.32, 0.66, 0.93, 0.89, 0.68, 0.62, 0.65, 0.71, 0.72, 0.79, 0.92, 1, 1, 0.78, 0.58, 0.46, 0.37, 0.27, 0.18];
const TRUCKS = [22, 20, 20, 22, 28, 36, 45, 52, 56, 59, 61, 61, 60, 60, 58, 54, 49, 44, 38, 34, 31, 28, 26, 24], DAY = HOURS.reduce((s, v) => s + v, 0);
/** Trucks drive when the others sleep: how many times their usual part of the traffic they are at that hour. Every fourth one at 3 in the morning on a highway, every twenty-fifth in the evening rush. */
export function trucks(hour) {
  const h = hour === 'rush' ? 17 : ((hour % 24) + 24) % 24, i = Math.floor(h), at = (l) => l[i] * (1 - h + i) + l[(i + 1) % 24] * (h - i);
  return at(TRUCKS) / 1000 / (at(HOURS) / DAY);
}
/** Cars per hour of the day in one direction. hour: 0 to 24, or 'rush' for the busiest hour in both directions. */
export function flow(b, hour) {
  if (hour === 'rush') return b.cars * 2 * b.peak * b.main;
  const h = ((hour % 24) + 24) % 24, i = Math.floor(h), part = HOURS[i] * (1 - h + i) + HOURS[(i + 1) % 24] * (h - i), tide = Math.max(-1, Math.min(1, (h - 12.5) / 3)) * (b.first ? -1 : 1); // in the morning they come, in the evening they go back
  return b.cars * 2 * b.peak * part * (0.5 + (b.main - 0.5) * tide);
}

/** The whole net. squares: what the server says ({ ways, signs }), lat, lon: where its frame stands (x to the east, z to the south, in meters), half: how far it reaches around mid. */
export function net(squares, lat, lon, { half = 3000, mid = [0, 0], joined = [] } = {}) { // joined: pairs of nodes that are one junction, because no car fits between them
  const spot = local(lat, lon), flip = onLeft(lat, lon) ? -1 : 1, ways = new Map(), signs = new Map(), place = ([lo, la]) => { const [e, , n] = spot(la, lo); return [e * flip, -n]; }; // where one drives on the left the whole world is seen in a mirror
  for (const q of squares) { for (const w of q.ways) ways.set(w.id, w); for (const s of q.signs) signs.set(s.id, s); }

  // ---- pieces of road from one meeting point to the next
  const uses = new Map(), ends = new Set(), pieces = [];
  for (const w of ways.values()) { w.nodes.forEach((n) => uses.set(n, (uses.get(n) ?? 0) + 1)); ends.add(w.nodes[0]).add(w.nodes.at(-1)); }
  for (const w of ways.values()) {
    let pts = w.pts.map(place), nodes = w.nodes, turns = w.turns, back = w.turnsBack;
    if (w.one === -1) { pts = pts.reverse(); nodes = [...nodes].reverse(); }
    const n = lanesOf(w), inside = pts.map((p) => Math.abs(p[0] * flip - mid[0]) < half && Math.abs(p[1] - mid[1]) < half);
    let from = 0;
    for (let i = 1; i < pts.length; i++) {
      if (i < pts.length - 1 && uses.get(nodes[i]) < 2 && !(inside[i] && !inside[i + 1]) && !(!inside[i] && inside[i + 1])) continue;
      const own = inside.slice(from, i + 1);
      if (own.some(Boolean)) pieces.push({ w, pts: pts.slice(from, i + 1), nodes: nodes.slice(from, i + 1), ...n, one: !!w.one, turns: i === pts.length - 1 ? turns : null, turnsBack: from === 0 ? back : null, spans: [{ long: 0, bridge: w.bridge, tunnel: w.tunnel, layer: w.layer ?? 0 }] });
      from = i;
    }
  }
  for (const p of pieces) { p.a = p.nodes[0]; p.b = p.nodes.at(-1); p.long = p.spans[0].long = long(p.pts); p.w0 = p.long; }

  // ---- where only the name changes, or a bridge begins, the road goes on: one piece
  const touch = new Map(), add = (n, p) => (touch.get(n) ?? touch.set(n, new Set()).get(n)).add(p);
  for (const p of pieces) { add(p.a, p); add(p.b, p); }
  const turned = (p) => ({ ...p, pts: [...p.pts].reverse(), nodes: [...p.nodes].reverse(), a: p.b, b: p.a, fore: p.back, back: p.fore, turns: p.turnsBack, turnsBack: p.turns, spans: [...p.spans].reverse(), upside: !p.upside }), gone = new Set();
  for (const [n, set] of touch) {
    if (set.size !== 2 || signs.has(n)) continue;
    let [p, q] = [...set];
    if (p.a === p.b || q.a === q.b) continue;
    if (p.b !== n) { if (q.b === n) [p, q] = [q, p]; else if (!p.one) { const t = turned(p); swap(p, t); p = t; } else continue; }
    if (q.a !== n) { if (q.one) continue; const t = turned(q); swap(q, t); q = t; }
    if (p.b !== n || q.a !== n || p.one !== q.one || p.fore !== q.fore || p.back !== q.back || p.both !== q.both || p.w.kind !== q.w.kind || !!p.w.link !== !!q.w.link || !!p.w.round !== !!q.w.round || Math.abs((p.w.limit ?? 0) - (q.w.limit ?? 0)) > 0.5) continue;
    const one = { ...p, pts: [...p.pts, ...q.pts.slice(1)], nodes: [...p.nodes, ...q.nodes.slice(1)], b: q.b, turns: q.turns, spans: [...p.spans, ...q.spans], long: p.long + q.long, w: q.w0 > p.w0 ? q.w : p.w, w0: Math.max(p.w0, q.w0) };
    for (const x of [p, q]) { gone.add(x); touch.get(x.a)?.delete(x); touch.get(x.b)?.delete(x); }
    add(one.a, one); add(one.b, one);
  }
  function swap(p, t) { gone.add(p); for (const n of [p.a, p.b]) { touch.get(n).delete(p); touch.get(n).add(t); } }
  const links = [...new Set([...touch.values()].flatMap((s) => [...s]))].filter((p) => !gone.has(p) && p.long > 0.5);

  // ---- meeting points. Those of one big junction, where roads with a strip between their directions cross, are one
  const knots = new Map(), knot = (n, at) => knots.get(n) ?? knots.set(n, { nodes: [n], at, ends: [] }).get(n);
  for (const l of links) { knot(l.a, l.pts[0]).ends.push({ l, way: way(l.pts[0], l.pts[1]) }); knot(l.b, l.pts.at(-1)).ends.push({ l, way: way(l.pts.at(-1), l.pts.at(-2)) }); }
  const crossing = (k) => k.ends.length > 2 && k.ends.some((e, i) => k.ends.some((f, j) => j > i && Math.abs(Math.sin(e.way - f.way)) > 0.72)), up = new Map(), top = (n) => { while (up.has(n)) n = up.get(n); return n; };
  // also the crumbs a road is cut into in front of one
  const calm = (l) => l.w.kind !== 'motorway' || (l.w.link && [l.a, l.b].every((n) => knots.get(n).ends.every((e) => e.l.w.link || e.l.w.kind !== 'motorway'))); // on a motorway itself nobody ever gives way
  for (const l of links) if (l.a !== l.b && !l.w.round && calm(l) && (l.long < 15 || (l.long < 34 && crossing(knots.get(l.a)) && crossing(knots.get(l.b)))) && ![l.a, l.b].some((n) => knots.get(n).ends.some((e) => e.l.w.round))) { const a = top(l.a), b = top(l.b); if (a !== b) up.set(b, a); }
  for (const [p, q] of joined) if (knots.has(p) && knots.has(q)) { const a = top(p), b = top(q); if (a !== b) up.set(b, a); }
  const joints = new Map();
  for (const [n, k] of knots) { const t = top(n), j = joints.get(t) ?? joints.set(t, { id: joints.size, nodes: new Set(), all: [], ins: [], outs: [] }).get(t); j.nodes.add(n); j.all.push(k); k.joint = j; }
  for (const j of joints.values()) { j.at = [0, 1].map((c) => j.all.reduce((s, k) => s + k.at[c], 0) / j.all.length); j.cross = j.all.some(crossing); }

  // ---- edges: one direction of a road
  const edges = [], inner = [];
  for (const l of links) {
    const a = knots.get(l.a).joint, b = knots.get(l.b).joint, w = l.w, wide = l.fore + l.back + l.both < 2 && !l.one ? 2.7 : WIDE[w.kind];
    if (l.one) beside(l);
    for (const [n, from, to, dir] of [[l.fore, a, b, 1], [l.back, b, a, -1]]) {
      if (!n) continue;
      const pts = dir > 0 ? l.pts : [...l.pts].reverse(), h = way(pts[0], pts.at(-1)), e = { id: edges.length, key: `${w.id}:${dir > 0 ? l.a : l.b}:${dir > 0 ? l.b : l.a}`, link: l, n, from, to, dir, kind: w.kind, ramp: !!w.link, round: !!w.round, one: l.one, rank: RANK[w.kind] - (w.link ? 0.5 : 0) + (w.round ? 10 : 0), limit: w.limit ?? LIMIT[w.kind] * (w.link ? 0.62 : 1), wide, name: w.name ?? '', ref: w.ref ?? '', pts,
        busy: busy(w, n, Math.sin(h) - Math.cos(h) < 0), painted: painted(dir > 0 ? l.turns : l.turnsBack, n), shift: l.one ? 0 : (l.both * wide + n * wide) / 2, long: l.long, wayIn: way(pts[0], pts[1]), wayOut: way(pts.at(-2), pts.at(-1)), next: [], prev: [] };
      if (from === to && l.long < 60) { inner.push(e); continue; }
      edges.push(e);
      from.outs.push(e); to.ins.push(e);
    }
  }
  edges.forEach((e, i) => { e.id = i; });
  /** A ramp is drawn from the middle of the big road. It has to begin beside it instead. */
  function beside(l) {
    for (const end of [0, 1]) {
      const k = knots.get(end ? l.b : l.a);
      if (k.ends.length !== 3 || !k.ends.every((e) => e.l.one)) continue;
      const with1 = (e) => (end ? e.l.b === l.b : e.l.a === l.a), main = k.ends.find((e) => e.l !== l && with1(e)); // the one that begins, or ends, at the same spot
      if (!main || RANK[main.l.w.kind] - (main.l.w.link ? 0.5 : 0) + main.l.fore * 0.1 <= RANK[l.w.kind] - (l.w.link ? 0.5 : 0) + l.fore * 0.1 && !(main.l.fore > l.fore)) continue;
      const m = end ? [...main.l.pts].reverse() : main.l.pts, p = even(end ? [...l.pts].reverse() : l.pts, 8), need = (main.l.fore + l.fore) / 2 * WIDE[l.w.kind];
      const off = (q) => { let best = [Infinity, 0, 0, 0]; for (let i = 1, s = 0; i < m.length && s < 260; i++) { const [a, b] = [m[i - 1], m[i]], d = far(a, b) || 1, ux = (b[0] - a[0]) / d, uz = (b[1] - a[1]) / d, t = Math.max(0, Math.min(d, (q[0] - a[0]) * ux + (q[1] - a[1]) * uz)), x = q[0] - a[0] - ux * t, z = q[1] - a[1] - uz * t, r = Math.hypot(x, z); if (r < best[0]) best = [r, -uz * x + ux * z, -uz, ux]; s += d; } return best; }; // how far to the right of it
      let side = 0;
      for (const q of p) { const o = off(q); if (Math.abs(o[1]) > 3) { side = Math.sign(o[1]); break; } }
      if (!side || Math.abs(Math.sin(way(p[0], p[Math.min(4, p.length - 1)]) - way(m[0], m[1]))) > 0.7) continue;
      for (let i = 0; i < p.length; i++) { const [, d, nx, nz] = off(p[i]); if (d * side >= need || i * 8 > 250) break; p[i] = [p[i][0] + nx * (need * side - d), p[i][1] + nz * (need * side - d)]; }
      l.pts = end ? p.reverse() : p;
      l.long = long(l.pts);
    }
  }

  // ---- how much room a junction takes, and the lanes up to there
  for (const j of joints.values()) {
    const through = j.through = reach(j);
    for (const e of j.ins) e.outs = j.outs.filter((f) => f.link !== e.link && Math.abs(wrap(f.wayIn - e.wayOut)) < 2.45 && through(e, f)); // nobody turns back
    const alone = j.outs.every((f) => j.ins.filter((e) => e.outs.includes(f)).length < 2); // no two of them go the same way
    const ring = j.ins.some((e) => e.round);
    j.free = !j.cross && (alone || !ring && ( (j.outs.length === 1 && j.ins.every((e) => e.one && Math.abs(wrap(e.wayOut - j.outs[0].wayIn)) < 0.8)))); // nobody has to wait here: roads fork, or flow into each other
    const half1 = (e) => (e.one ? e.n * e.wide / 2 : (e.link.fore + e.link.back + e.link.both) * e.wide / 2);
    for (const [list, end] of [[j.ins, 'r1'], [j.outs, 'r0']]) for (const e of list) {
      const w = end === 'r1' ? e.wayOut : e.wayIn, others = [...j.ins, ...j.outs].filter((f) => f.link !== e.link && Math.abs(Math.sin((f.to === j ? f.wayOut : f.wayIn) - w)) > 0.5), at = end === 'r1' ? e.pts.at(-1) : e.pts[0];
      let room = j.free || !others.length ? Math.min(j.ins.length + j.outs.length > 2 || e.limit > 20 ? 22 : 10, 0.3 * e.long) : 0;
      if (!room) { const ux = Math.sin(w) * (end === 'r1' ? -1 : 1), uz = -Math.cos(w) * (end === 'r1' ? -1 : 1); for (const f of others) { const p = f.to === j ? f.pts.at(-1) : f.pts[0]; room = Math.max(room, (p[0] - at[0]) * -ux * -1 + (p[1] - at[1]) * uz + half1(f) / Math.max(0.6, Math.abs(Math.sin((f.to === j ? f.wayOut : f.wayIn) - w))) + (e.rank < 2.6 ? 1.5 : 3)); } room = Math.max(3, Math.min(26, room)); }
      e[end] = e.round ? Math.min(3.5, 0.2 * e.long) : Math.min(room, 0.42 * e.long);
    }
  }
  const tracks = [], track = (t) => { t.id = tracks.length; tracks.push(t); return t; };
  for (const e of edges) {
    e.r0 ??= 0; e.r1 ??= 0;
    const p = even(e.pts, STEP, e.r0, Math.max(e.r0 + 1, long(e.pts) - e.r1), 3), n = p.length;
    e.len = long(p);
    e.step = e.len / (n - 1);
    e.lanes = Array.from({ length: e.n }, (_, i) => {
      const off = e.shift + (i + 0.5 - e.n / 2) * e.wide, x = new Float32Array(n), z = new Float32Array(n);
      for (let k = 0; k < n; k++) { const a = p[Math.max(0, k - 1)], b = p[Math.min(n - 1, k + 1)], d = far(a, b) || 1; x[k] = p[k][0] - (b[1] - a[1]) / d * off; z[k] = p[k][1] + (b[0] - a[0]) / d * off; }
      return track({ edge: e, i, x, z, y: new Float32Array(n), bank: new Float32Array(n), n, len: e.len, step: e.step, limit: e.limit, next: [], prev: [], cars: [] });
    });
    e.lanes.forEach((t, i) => { t.left = e.lanes[i - 1] ?? null; t.right = e.lanes[i + 1] ?? null; t.cap = caps(t, e.limit); });
  }

  // ---- signals and stop signs
  const where = new Map(), lights = [];
  for (const l of links) { let s = 0; l.nodes.forEach((n, i) => { if (i) s += far(l.nodes.length === l.pts.length ? l.pts[i] : l.pts[Math.min(i, l.pts.length - 1)], l.pts[Math.min(i - 1, l.pts.length - 1)]); if (signs.has(n)) (where.get(n) ?? where.set(n, []).get(n)).push([l, s]); }); }
  for (const s of signs.values()) {
    const k = knots.get(s.id), spots = where.get(s.id) ?? [];
    if (k && k.joint.cross) { mark(k.joint, s, null, 0); continue; }
    for (const [l, at] of spots) {
      if (inner.some((e) => e.link === l)) { mark(knots.get(l.a).joint, s, null, 0); break; }
      for (const e of edges) {
        if (e.link !== l) continue;
        const left = e.dir > 0 ? l.long - at : at, said = s.way && (s.way === 'forward') === (e.dir > 0) !== !!l.upside;
        if (s.way && !said || left > 60 || !e.to.cross || !s.way && !l.one && left > l.long - left) continue;
        mark(e.to, s, e, left);
      }
    }
  }
  function mark(j, s, e, left) {
    if (s.kind === 'traffic_signals') { j.signals = true; if (e) e.stop = Math.max(2, Math.min(e.len, e.len + e.r1 - left)); } else if (e) { e.sign = s.kind; if (left > e.r1) e.stop = Math.max(2, e.len + e.r1 - left); } else if (s.all) j.every = true;
  }
  const lit = [...joints.values()].filter((j) => j.signals && j.ins.length > 1), done = new Set();
  for (const j of lit) { // junctions that close to each other have one brain
    if (done.has(j)) continue;
    const group = lit.filter((o) => !done.has(o) && far(o.at, j.at) < 65), all = group.flatMap((g) => g.ins), main = all.reduce((a, b) => (b.rank + 0.1 * b.n > a.rank + 0.1 * a.n ? b : a)), light = { id: lights.length, at: j.at, joints: group, phases: [[], []] };
    for (const g of group) { done.add(g); g.light = light; }
    for (const e of all) { e.phase = Math.abs(Math.sin(e.wayOut - main.wayOut)) > 0.72 ? 1 : 0; light.phases[e.phase].push(e); }
    if (light.phases[1].length) lights.push(light); else for (const g of group) g.light = null;
  }

  // ---- from lane to lane
  for (const j of joints.values()) {
    j.ways = [];
    for (const e of j.ins) {
      const turn = (f) => wrap(f.wayIn - e.wayOut), { outs } = e;
      if (!outs.length) continue;
      const on = outs.map((f) => [f, Math.abs(turn(f)) / 0.5 + 0.35 * Math.abs(f.rank - e.rank) + (f.ramp === e.ramp ? 0 : 0.4)]).filter(([f]) => Math.abs(turn(f)) < 0.9).sort((a, b) => a[1] - b[1])[0]?.[0] ?? null;
      const side = (f) => (f === on ? 0 : on ? (Math.sign(wrap(turn(f) - turn(on))) || 1) : Math.sign(turn(f)) || 1), n = e.n;
      const has = new Set(outs.map(side));
      for (const f of outs) {
        const s = side(f);
        let mine = e.painted ? e.lanes.filter((_, i) => e.painted[i].has(s)) : [];
        if (!mine.length) { // what everybody does: left from the left, right from the right
          if (j.free && j.ins.length === 1 && outs.length === 2) { const o = outs.find((g) => g !== f), split = n >= f.n + o.n; if (s === 0) mine = split ? (side(o) > 0 ? e.lanes.slice(0, f.n) : e.lanes.slice(n - f.n)) : e.lanes; else mine = s > 0 ? e.lanes.slice(n - Math.min(f.n, split ? f.n : 1)) : e.lanes.slice(0, Math.min(f.n, split ? f.n : 1)); }
          else if (s === 0) mine = n > 2 && has.has(-1) && e.to.light ? e.lanes.slice(1) : e.lanes;
          else if (s > 0) mine = has.has(0) || has.has(-1) ? e.lanes.slice(-1) : e.lanes;
          else mine = has.has(0) || has.has(1) ? e.lanes.slice(0, 1) : e.lanes;
        }
        for (const [t, to] of pairs(mine, f, s, j)) j.ways.push(cross(t, to, s, j));
      }
      if (!e.lanes.some((t) => t.next.length)) continue;
      for (const t of e.lanes) if (!t.next.length) { const best = [...e.lanes].sort((a, b) => Math.abs(a.i - t.i) - Math.abs(b.i - t.i)).find((o) => o.next.length).next[0]; j.ways.push(cross(t, best.next[0], best.turn, j)); } // no lane ends nowhere
    }
    if (!j.free) meet(j.ways);
    // who waits: by the signs, else the small road for the big one
    if (!j.light && !j.free) {
      const top1 = Math.max(...j.ins.map((e) => e.rank)), straight = (e) => e.lanes.some((t) => t.next.some((c) => c.turn === 0 && Math.abs(wrap(c.to.edge.wayIn - e.wayOut)) < 0.6)), signed = j.ins.some((e) => e.sign);
      for (const e of j.ins) e.waits = j.every || (signed ? !!e.sign : e.rank < top1 - 0.2 || (j.ins.length > 2 && !straight(e) && j.ins.some((o) => o !== e && straight(o))));
      if (j.ins.length > 1 && j.ins.every((e) => e.waits === false) && j.ins.some((e) => j.ins.some((o) => Math.abs(Math.sin(o.wayOut - e.wayOut)) > 0.6))) { j.every = true; for (const e of j.ins) e.waits = true; }
    }
  }
  /** Through a big junction: which way out can be reached from which way in, along the short pieces inside it. */
  function reach(j) {
    if (j.all.length === 1) return () => true;
    const step = new Map();
    for (const e of inner) if (e.from === j) { const [a, b] = e.dir > 0 ? [e.link.a, e.link.b] : [e.link.b, e.link.a]; (step.get(a) ?? step.set(a, []).get(a)).push(b); }
    const seen = new Map(), all = (n) => { if (!seen.has(n)) { const s = new Set([n]); for (const x of s) for (const y of step.get(x) ?? []) s.add(y); seen.set(n, s); } return seen.get(n); };
    return (e, f) => all(e.dir > 0 ? e.link.b : e.link.a).has(f.dir > 0 ? f.link.a : f.link.b);
  }
  /** Which lanes lead into which: [track, track] each. */
  function pairs(mine, f, s, j) {
    const p = mine.length, m = f.n, out = [];
    if (s > 0 && !j.free) { for (let k = 0; k < p; k++) out.push([mine[p - 1 - k], f.lanes[Math.max(0, m - 1 - k)]]); return out; }
    if (s < 0 && !j.free) { for (let k = 0; k < p; k++) out.push([mine[k], f.lanes[Math.min(m - 1, k)]]); return out; }
    const off = (t, k) => { const e = t.edge, ux = Math.sin(e.wayOut), uz = -Math.cos(e.wayOut), o = f.lanes[k]; return -(o.x[0] - t.x[t.n - 1]) * uz + (o.z[0] - t.z[t.n - 1]) * ux; }; // how far one has to go sideways
    let best = 0, low = Infinity;
    for (let d = Math.min(0, m - p); d <= Math.max(0, m - p); d++) { const sum = mine.reduce((a, t, k) => a + Math.abs(off(t, Math.max(0, Math.min(m - 1, k + d)))), 0); if (sum < low - 0.01) { low = sum; best = d; } }
    mine.forEach((t, k) => out.push([t, f.lanes[Math.max(0, Math.min(m - 1, k + best))]]));
    for (let k = 0; k < best; k++) out.push([mine[0], f.lanes[k]]); // lanes that begin here
    for (let k = p + best; k < m; k++) out.push([mine[p - 1], f.lanes[k]]);
    return out;
  }
  /** The curve from the end of one lane to the start of another. */
  function cross(t, to, turn, j) {
    const n = t.n - 1, a = [t.x[n], t.z[n]], b = [to.x[0], to.z[0]], h0 = way([t.x[Math.max(0, n - 1)], t.z[Math.max(0, n - 1)]], a), h1 = way(b, [to.x[1], to.z[1]]), d = Math.max(0.5, far(a, b)), bent = Math.min(2.9, Math.abs(wrap(h1 - h0))), k = bent < 0.02 ? d / 3 : 4 / 3 * Math.tan(bent / 4) * d / (2 * Math.sin(bent / 2)), p = [];
    const c = [a[0] + Math.sin(h0) * k, a[1] - Math.cos(h0) * k], e = [b[0] - Math.sin(h1) * k, b[1] + Math.cos(h1) * k], many = Math.max(3, Math.ceil(d * 1.2 / FINE) * 2);
    for (let i = 0; i <= many; i++) { const u = i / many, v = 1 - u; p.push([0, 1].map((q) => v * v * v * a[q] + 3 * v * v * u * c[q] + 3 * v * u * u * e[q] + u * u * u * b[q])); }
    const q = even(p, FINE), len = long(q), x = Float32Array.from(q, (v) => v[0]), z = Float32Array.from(q, (v) => v[1]), w = track({ joint: j, x, z, y: new Float32Array(q.length), bank: new Float32Array(q.length), n: q.length, len, step: len / (q.length - 1), turn, from: t, to, limit: Math.min(t.limit, to.limit) * (j.free || turn === 0 ? 1 : 0.8), next: [to], prev: [t], cars: [], conflicts: [], left: null, right: null });
    w.cap = caps(w, w.limit);
    t.next.push(w);
    to.prev.push(w);
    return w;
  }
  /** What gets in each other's way inside a junction: between which places of the one and of the other. */
  function meet(all) {
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const p = all[i], q = all[j];
      if (p.from === q.from) continue;
      let a0 = Infinity, a1 = -1, b0 = Infinity, b1 = -1;
      for (let k = 0; k < p.n; k++) for (let l = 0; l < q.n; l++) if ((p.x[k] - q.x[l]) ** 2 + (p.z[k] - q.z[l]) ** 2 < 5.8) { a0 = Math.min(a0, k); a1 = Math.max(a1, k); b0 = Math.min(b0, l); b1 = Math.max(b1, l); }
      if (a1 < 0) continue;
      const same = p.to === q.to;
      p.conflicts.push({ with: q, in: a0 * p.step, out: same ? p.len + 1 : a1 * p.step, oIn: b0 * q.step, oOut: same ? q.len + 1 : b1 * q.step });
      q.conflicts.push({ with: p, in: b0 * q.step, out: same ? q.len + 1 : b1 * q.step, oIn: a0 * p.step, oOut: same ? p.len + 1 : a1 * p.step });
    }
  }
  /** How fast one can go at every place, so that no curve throws one out, and one brakes in time for it. */
  function caps(t, limit) {
    const cap = new Float32Array(t.n);
    for (let i = 0; i < t.n; i++) { const a = Math.max(0, i - 2), b = Math.min(t.n - 1, i + 2), m = (a + b) >> 1, h = b - a < 2 ? 0 : Math.abs(wrap(way([t.x[m], t.z[m]], [t.x[b], t.z[b]]) - way([t.x[a], t.z[a]], [t.x[m], t.z[m]]))) / ((b - a) / 2 * t.step); cap[i] = Math.min(limit, Math.sqrt(SWAY / Math.max(1e-5, h))); }
    for (let i = t.n - 2; i >= 0; i--) cap[i] = Math.min(cap[i], Math.sqrt(cap[i + 1] ** 2 + 2 * 1.6 * t.step));
    return cap;
  }
  for (const e of edges) { e.next = [...new Set(e.lanes.flatMap((t) => t.next.map((c) => c.to.edge)))]; e.sinks = !e.next.length; e.stop ??= e.len; e.stop = Math.min(e.stop, e.len); }
  for (const e of edges) for (const f of e.next) f.prev.push(e);
  { // where the map ends some roads are left that only lead into each other: whoever drove in there would never come out again
    const free = new Set(edges.filter((e) => e.sinks)), todo = [...free];
    while (todo.length) for (const e of todo.pop().prev) if (!free.has(e)) { free.add(e); todo.push(e); }
    if (free.size && free.size < edges.length) for (const e of edges) { if (free.has(e)) { e.next = e.next.filter((f) => free.has(f)); e.sinks = !e.next.length; } else e.trap = true; }
  }
  for (const t of tracks) if (t.joint && t.prev.length) for (const o of [t]) o.merge = t.joint.free && t.to.prev.length > 1; // these flow into each other like a zipper
  if (joined.length < 400) { // what is left between two junctions is sometimes shorter than a car: then they are one
    const tight = new Set(edges.filter((e) => e.next.length && e.prev.length && calm(e.link) && (e.round ? e.len < 4 : e.len < 7 && ![e.link.a, e.link.b].some((n) => knots.get(n).ends.some((x) => x.l.w.round)))).map((e) => e.link)), more = [...tight].filter((l) => top(l.a) !== top(l.b)).map((l) => [l.a, l.b]);
    if (more.length) return net(squares, lat, lon, { half, mid, joined: [...joined, ...more] });
  }
  for (const e of edges) if (e.round && !e.ring) { // every ring as a whole
    const all = [], ring = [], todo = [e]; // lane by lane: { lanes, ways: what leads into them, len: only whole cars fit into a piece of it, and nobody stops in front of an exit }
    while (todo.length) { const x = todo.pop(); if (x.ring || !x.round) continue; x.ring = ring; all.push(x); todo.push(...x.next, ...x.prev); }
    for (let i = 0; i < Math.max(...all.map((x) => x.n)); i++) { const lanes = all.flatMap((x) => x.lanes[i] ?? []); ring.push({ lanes, ways: [...new Set(lanes.flatMap((t) => t.prev))].filter((t) => t.joint), len: lanes.reduce((s, t) => s + 6.8 * Math.floor((t.len + 1.5) / 6.8), 0) }); }
  }
  return { lat, lon, half, mid, flip, edges, tracks, joints: [...joints.values()], lights, long: edges.reduce((s, e) => s + e.len * e.n, 0) };
}

/** Puts the net onto the ground. ground(x, z): how high the bare ground is, top(x, z): how high what one sees from above is, each may say null. off: how much higher the picture lies than the ground, everywhere the same. last(x, z): the best guess where both say null. */
export function drape(net, ground, top = () => null, off = 0, last = () => null) {
  const near = (t, i) => { const k = Math.min(t.n - 2, Math.floor(i)), u = i - k, x = (t.x[k] + (t.x[k + 1] - t.x[k]) * u) * net.flip, z = t.z[k] + (t.z[k + 1] - t.z[k]) * u, g = ground(x, z), h = top(x, z); return [g === null ? null : g + off, h, g === null && h === null ? last(x, z) : null]; };
  for (const e of net.edges) {
    const l = e.link, spans = [];
    let s = 0;
    for (const p of e.dir > 0 ? l.spans : [...l.spans].reverse()) { if (p.bridge || p.tunnel) spans.push([s - e.r0, s + p.long - e.r0, p]); s += p.long; }
    for (const t of e.lanes) lay(t, near, spans.map(([a, b, p]) => [a / t.step, b / t.step, p]));
  }
  for (const t of net.tracks) if (t.joint) { // between two lanes: from the one to the other, and along the ground if it is close to that
    const a = t.from, b = t.to, y0 = a.y[a.n - 1], y1 = b.y[0];
    let far = 0;
    for (let i = 0; i < t.n; i++) { const [g] = near(t, i); t.y[i] = g === null ? 0 : g - (y0 + (y1 - y0) * i / (t.n - 1)); far = Math.max(far, Math.abs(t.y[i])); }
    const along = 1 - Math.max(0, Math.min(1, (far - 0.7) / 0.8));
    for (let i = 0; i < t.n; i++) { const u = i / (t.n - 1); t.y[i] = y0 + (y1 - y0) * u + t.y[i] * along * Math.sin(Math.PI * u); t.bank[i] = a.bank[a.n - 1] * (1 - u) + b.bank[0] * u; }
  }
  for (const e of net.edges) for (const t of e.lanes) { // how far it leans to the side: from its neighbor, or from the ground
    const o = t.right ?? t.left, side = t.right ? 1 : -1;
    for (let i = 0; i < t.n; i++) t.bank[i] = o ? Math.max(-0.09, Math.min(0.09, (o.y[i] - t.y[i]) * side / e.wide)) : 0;
  }
}

/** One lane. spans: where it is on a bridge or in a tunnel, as places in it. */
function lay(t, near, spans) {
  const n = t.n, y = new Float64Array(n), known = new Uint8Array(n), lift = new Float64Array(n), seen = new Uint8Array(n), more = new Float64Array(n).fill(NaN); // more: how much higher it looks than the ground is said to be
  for (let i = 0; i < n; i++) {
    const [g, h, any] = near(t, i);
    if (g !== null) { y[i] = g; known[i] = 1; } else if (h !== null) { y[i] = h; known[i] = 2; } else if (any !== null) { y[i] = any; known[i] = 3; }
    if (g !== null && h !== null) { more[i] = h - g; if (Math.abs(h - g) < 1.1) { lift[i] = h - g; seen[i] = 1; } }
  }
  for (let i = 0; i < n; i++) if (!seen[i] && Math.abs(more[i]) < 3.6) { // trees, trucks and parked cars are ragged, when one looks at every meter. What runs along smoothly is the ground itself, and what they said about it is wrong there
    let s0 = 0, s1 = 0, s2 = 0, y0 = 0, y1 = 0, y2 = 0, all = 0;
    for (let d = -12; d <= 12; d++) { const k = i + d / t.step; if (k < 0 || k > n - 1) continue; all++; const [g, h] = near(t, k); if (g === null || h === null) continue; const v = h - g; s0++; s1 += d; s2 += d * d; y0 += v; y1 += v * d; y2 += v * v; }
    if (s0 < 8 || s0 < 0.8 * all) continue;
    const b = (s0 * y1 - s1 * y0) / (s0 * s2 - s1 * s1), a = (y0 - b * s1) / s0, left = (y2 - a * y0 - b * y1) / s0; // a line through it, and what does not lie on that
    if (left < 0.03) { lift[i] = more[i]; seen[i] = 1; }
  }
  if (known.includes(0) && known.some((k) => k)) for (let i = 0; i < n; i++) if (!known[i]) { let d = 1; while (!known[i - d] && !known[i + d]) d++; y[i] = known[i - d] ? y[i - d] : y[i + d]; } // a gap: as high as what is next to it
  for (const [a, b, p] of spans) { // a bridge goes straight from the one end to the other: nothing under it counts
    const from = Math.max(0, Math.floor(a) - 1), to = Math.min(n - 1, Math.ceil(b) + 1), left = a <= 0, right = b >= n - 1;
    if (from > n - 1 || to < 0) continue;
    const y0 = y[Math.max(0, from - 1)], y1 = y[Math.min(n - 1, to + 1)], deck = [];
    for (let i = from; i <= to; i++) { const u = (i - from + 1) / (to - from + 2), h = p.tunnel ? null : near(t, i)[1]; y[i] = left && right ? y[i] : left ? y1 : right ? y0 : y0 + (y1 - y0) * u; seen[i] = 0; if (h !== null) deck.push([i, h]); }
    if (!p.tunnel && deck.length > 1) { // where one sees it, it is as high as it looks: the middle one of what is there
      const off = deck.map(([i, h]) => h - y[i]).sort((q, r) => q - r)[deck.length >> 1], span = left || right ? 30 : 2.2;
      if (Math.abs(off) < span) for (const [i, h] of deck) if (Math.abs(h - y[i] - off) < 0.8) { lift[i] = h - y[i]; seen[i] = 1; } else { lift[i] = off; seen[i] = 1; }
    }
    for (let i = from; i <= to; i++) known[i] = 1;
  }
  if (known.some((k) => k === 2)) for (let r = 0; r < 2; r++) { // without the bare ground: no road climbs a tree
    for (let i = 1; i < n; i++) y[i] = Math.min(y[i], y[i - 1] + 0.09 * t.step);
    for (let i = n - 2; i >= 0; i--) y[i] = Math.min(y[i], y[i + 1] + 0.09 * t.step);
  }
  const wide = Math.max(1, Math.round(14 / t.step));
  for (let i = 0; i < n; i++) { // a straight line through what is around it: a plain mean would bend every end of a road on a slope
    let a = 0, w = 0, s0 = 0, s1 = 0, s2 = 0, y0 = 0, y1 = 0;
    for (let k = Math.max(0, i - wide); k <= Math.min(n - 1, i + wide); k++) { const d = k - i, u = 1 - Math.abs(d) / (wide + 1); if (seen[k]) { a += lift[k] * u; w += u; } s0 += u; s1 += u * d; s2 += u * d * d; y0 += u * y[k]; y1 += u * d * y[k]; }
    const det = s0 * s2 - s1 * s1;
    t.y[i] = (det > 1e-6 ? (s2 * y0 - s1 * y1) / det : y0 / s0) + (w ? a / w : 0);
  }
  if (wide > 1) { const y2 = t.y.slice(); for (let i = 1; i < n - 1; i++) t.y[i] = (y2[i - 1] + 2 * y2[i] + y2[i + 1]) / 4; }
}
