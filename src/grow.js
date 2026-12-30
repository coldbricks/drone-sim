// Trees. Google's look like melted wax from close by, so where something gets smashed they are replaced by ones that grow in here: a branch goes where there is light that no other branch has taken yet
// (space colonization, Runions 2007), it is as thick as what it carries needs, and at its end hang twigs with real scanned leaves on them (tools/leaves.py).
// The physics knows a tree as a few boxes: the trunk in pieces that can snap, and around it parts of the crown, each hanging on its own branches. Every corner of what one sees belongs to one of them.
export const WIDE = 2048, HIGH = 1792; // the picture of the leaves, see tools/leaves.py
const BARK = 448, CELL = 800;
const GREEN = 900, LEAF = 0.4, HARD = 1.6e7; // kg per cubic meter of living wood, kg per square meter of leaves, and what a branch holds, in newtons per square meter: a third of a real one
export const SEEN = 1; // instead of a color: the one that Google's tree has there, seen from above
export const BEECH = 0, MAPLE = 1, OAK = 2, NEEDLES = 3;

/** What there is: how high, how wide the crown (its radius), where it begins, all in meters, and which leaves. Other sizes are the closest one of these, stretched. */
export const TREES = [
  { kind: 'round', h: 4.6, r: 2, base: 1.1, leaf: BEECH, seed: 11 }, { kind: 'round', h: 8.5, r: 3.6, base: 1.9, leaf: MAPLE, seed: 5 }, { kind: 'round', h: 9, r: 4.1, base: 1.7, leaf: OAK, seed: 23 }, { kind: 'round', h: 14, r: 5.6, base: 2.8, leaf: OAK, seed: 8 },
  { kind: 'tall', h: 7, r: 1.9, base: 1.4, leaf: BEECH, seed: 3 }, { kind: 'tall', h: 12.5, r: 3.2, base: 2.4, leaf: BEECH, seed: 17 },
  { kind: 'spruce', h: 6, r: 1.6, base: 0.35, leaf: NEEDLES, seed: 2 }, { kind: 'spruce', h: 12, r: 2.7, base: 0.7, leaf: NEEDLES, seed: 9 },
  { kind: 'slim', h: 5.5, r: 0.85, base: 0.2, leaf: NEEDLES, seed: 6 }, { kind: 'round', h: 2.6, r: 1.35, base: 0.15, leaf: BEECH, seed: 31 },
];

export const LESS = [1, 4, 12]; // for farther away: out of so many twigs one is left, and that one is larger

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], soft = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const dice = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Some direction across another one. */
const beside = (d) => unit(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));

/** What one sees: triangles, and for every corner how it faces the light, how deep in the crown it is (shade), and which piece it belongs to. */
class Skin {
  at = []; to = []; uv = []; shade = []; part = []; index = [];
  #cards = 0;
  constructor(less = 1) { this.less = less; }
  corner(p, n, u, v, shade, part) { this.at.push(...p); this.to.push(...n); this.uv.push(u, v); this.shade.push(shade); this.part.push(part); return this.part.length - 1; }

  /** A branch: spots with { p, r, part, shade } one after the other. */
  tube(line) {
    if (this.less > 1 && line[0].r < (this.less > 4 ? 0.05 : 0.022)) return;
    const thick = line[0].r, n = this.less > 1 ? (thick > 0.06 && this.less < 5 ? 5 : 3) : thick > 0.09 ? 10 : thick > 0.045 ? 7 : thick > 0.02 ? 5 : 3, around = Math.max(1, Math.round(2 * Math.PI * thick / 0.3)), strip = Math.min(1, 2 * Math.PI * thick / around / 0.3) * BARK / WIDE;
    let side = null, was = null, v = 0;
    line.forEach((s, i) => {
      const d = unit(add(line[Math.min(line.length - 1, i + 1)].p, line[Math.max(0, i - 1)].p, -1)); // the frame goes along without twisting
      side = side ? unit(add(side, d, -dot(side, d))) : beside(d);
      const up = cross(d, side), ring = [];
      if (i) v += len(add(s.p, line[i - 1].p, -1)) * 0.714; // half of the picture is 70 cm of a trunk
      for (let k = 0; k <= n; k++) {
        const a = k / n * 2 * Math.PI, w = add([side[0] * Math.cos(a), side[1] * Math.cos(a), side[2] * Math.cos(a)], up, Math.sin(a)), q = k / n * around, turn = q - 2 * Math.floor(q / 2);
        ring.push(this.corner(add(s.p, w, s.r), w, 0.004 + (turn > 1 ? 2 - turn : turn) * (strip - 0.008), v, s.shade, s.part));
      }
      if (was) for (let k = 0; k < n; k++) this.index.push(was[k], was[k + 1], ring[k], was[k + 1], ring[k + 1], ring[k]);
      was = ring;
    });
  }

  /** A twig full of leaves: from, along, across: where its stem is, and its two sides in meters; bend: how far its tip hangs down, as a part of its length. out(p): the way out of the crown. */
  card(from, along, across, cell, part, shade, out, bend = 0.12, steps = 2) {
    if (this.less > 1) {
      if (this.#cards++ % this.less) return; // it reaches into the crown, not out of it
      const k = 0.96 * Math.sqrt(this.less), wide = (v) => v.map((x) => x * k);
      from = add(from, along, 0.85 * (1 - k)); along = wide(along); across = wide(across); steps = 1;
    }
    const n = unit(cross(across, along)), u0 = (BARK + CELL * (cell % 2) + 6) / WIDE, u1 = (BARK + CELL * (cell % 2) + CELL - 6) / WIDE, v0 = CELL * (Math.floor(cell / 2) + 0.985) / HIGH, v1 = (CELL * Math.floor(cell / 2) + 3) / HIGH, l = len(along);
    let was = null;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, mid = add(add(from, along, t), [0, -1, 0], bend * l * t * t), row = [];
      for (const s of [-0.5, 0.5]) { const p = add(mid, across, s), o = out(p), face = dot(n, o) < 0 ? -1 : 1; row.push(this.corner(p, unit(add([n[0] * face, n[1] * face, n[2] * face], o, 1.6)), s < 0 ? u0 : u1, v0 + (v1 - v0) * t, shade(p), part)); }
      if (was) this.index.push(was[0], was[1], row[0], was[1], row[1], row[0]);
      was = row;
    }
  }
}

/** How wide the crown is at a height, 0 at its beginning to 1 at the top, as a part of its largest radius. */
const PROFILE = { round: (t) => Math.sqrt(Math.max(0, 1 - ((t - 0.42) / (t < 0.42 ? 0.53 : 0.58)) ** 2)), tall: (t) => Math.sqrt(Math.max(0, 1 - ((t - 0.36) / (t < 0.36 ? 0.46 : 0.64)) ** 2)), spruce: (t) => (1 - t) ** 0.85, slim: (t) => (t < 0.18 ? 0.72 + 1.55 * t : Math.sqrt(Math.max(0, 1 - ((t - 0.18) / 0.82) ** 2.2))) };

/** The branches of a tree with leaves: a list of { p, up: the one it grows from, r: how thick }. The first `lead` of them are the trunk. */
function branches({ kind, h, r, base }, roll) {
  const D = 0.27 * Math.sqrt(h / 9), wide = PROFILE[kind], high = h - base, nodes = [], light = [], top = kind === 'tall' ? 0.88 : h < 3 ? 0.4 : 0.8;
  let x = 0, z = 0, a = roll() * 7;
  for (let y = 0; y < Math.max(base + 0.1, top * h); y += D) { const k = y / h; nodes.push({ p: [x, y, z], up: nodes.length - 1, kids: 0 }); a += (roll() - 0.5) * 0.9; x += Math.cos(a) * D * 0.1 * (0.3 + k); z += Math.sin(a) * D * 0.1 * (0.3 + k); }
  const lead = nodes.length, many = Math.min(2600, Math.round((h < 3 ? 26 : 3.4) * 4 / 3 * Math.PI * r * r * high / 2 * Math.max(1, 6 / h)));
  while (light.length < many) { // spots of light, most of them in the outer half
    const t = roll(), w = wide(t) * r, u = roll() * 2 * Math.PI, s = Math.sqrt(0.12 + 0.88 * roll());
    if (roll() * r > w) continue;
    const lump = 1 - 0.22 * Math.max(0, Math.sin(3 * u + 9 * t + a) * Math.sin(11 * t + 2 * u)); // no crown is a perfect egg
    light.push({ p: [s * w * lump * Math.cos(u), base + t * high, s * w * lump * Math.sin(u)], near: -1, d: Infinity });
  }
  const meet = (from) => { for (const l of light) for (let i = from; i < nodes.length; i++) { const p = nodes[i].p, d = (p[0] - l.p[0]) ** 2 + (p[1] - l.p[1]) ** 2 + (p[2] - l.p[2]) ** 2; if (d < l.d) { l.d = d; l.near = i; } } };
  const from = nodes.findIndex((n) => n.p[1] >= Math.min(base, 0.4 * h) - D);
  meet(Math.max(0, from));
  for (let round = 0; round < 90 && light.length; round++) {
    const pull = new Map(), before = nodes.length;
    for (const l of light) { // around the trunk it is pulled to all sides at once, so there every side counts for itself
      if (l.d > (round < 6 ? 400 : (9 * D) ** 2)) continue;
      const n = nodes[l.near].p, d = unit(add(l.p, n, -1)), key = l.near < lead ? 5 * l.near + 1 + Math.min(3, Math.floor((Math.atan2(d[2], d[0]) / (2 * Math.PI) + 0.5 + 0.13 * l.near) % 1 * 4)) : 5 * l.near, s = pull.get(key);
      if (s) { s[0] += d[0]; s[1] += d[1]; s[2] += d[2]; } else pull.set(key, d);
    }
    for (const [key, d] of pull) {
      const i = Math.floor(key / 5), n = nodes[i];
      if (n.kids > (key % 5 ? 5 : 3) || (len(d) < 1e-6)) continue;
      const g = unit(add(add(unit(d), [(roll() - 0.5) * 0.5, (roll() - 0.5) * 0.5 + 0.12, (roll() - 0.5) * 0.5]), n.way ?? [0, 0.3, 0], 0.45)); // it likes to go on the way it came, and a little up
      if (n.last && dot(n.last, g) > (key % 5 ? 0.9 : 0.97)) { if (key % 5 === 0) n.kids = 9; continue; }
      n.kids++;
      n.last = g;
      nodes.push({ p: add(n.p, g, D), up: i, kids: 0, way: g });
    }
    if (nodes.length === before) break;
    meet(before);
    for (let k = light.length - 1; k >= 0; k--) if (light[k].d < (1.9 * D) ** 2) { light[k] = light[light.length - 1]; light.pop(); }
  }
  // as thick as all of its twigs together, the way Leonardo da Vinci already saw it
  const tip = 0.0065 * Math.sqrt(h / 9), P = 2.3, sum = new Float64Array(nodes.length);
  for (let i = nodes.length - 1; i >= 0; i--) { if (!sum[i]) sum[i] = tip ** P; nodes[i].r = sum[i] ** (1 / P); if (nodes[i].up >= 0) sum[nodes[i].up] += sum[i]; }
  const foot = 0.0125 * h + 0.018, k = (foot - tip) / Math.max(1e-6, nodes[0].r - tip);
  for (const n of nodes) n.r = tip + (n.r - tip) * Math.min(k, 1.6);
  for (let i = 0; i < lead; i++) nodes[i].r = Math.max(nodes[i].r, foot * (1 - 0.75 * nodes[i].p[1] / h)) * (1 + 0.55 * Math.exp(-nodes[i].p[1] / 0.22)); // and wider where it comes out of the ground
  return { nodes, lead, D };
}

/** One of TREES. Gives { at, to, uv, shade, part, index: see Skin; boxes: [{ p, s, mass, leafy }], the trunk first; joints: [{ a, b, at, n, r, hold }]: piece a hangs on b (-1: the ground) at a spot, on wood of radius r that goes that way, and each of its four corners holds so many newtons }. */
/** less: one of LESS. What the physics knows of it stays the same. */
export function grow(spec, less = 1) {
  const { kind, h, r, base, leaf, seed } = spec, roll = dice(seed * 7919), pine = kind === 'spruce' || kind === 'slim', skin = new Skin(pine ? Math.ceil(less / 3) : less), // a fir has few twigs, and they are large already
     high = h - base, mid = base + (kind === 'round' ? 0.45 : 0.4) * high;
  const out = (p) => unit([p[0] / r, 0.35 + (p[1] - mid) / (0.62 * high), p[2] / r]), wide = PROFILE[kind];
  const deep = (p) => { const t = Math.max(0, Math.min(1, (p[1] - base) / high)), w = Math.max(0.12, wide(t)) * r; return Math.hypot(p[0], p[2]) / w; }; // 0 at the trunk, 1 where the leaves end
  const shade = (p) => { const t = (p[1] - base) / high; return Math.min(1, (0.3 + 0.7 * soft(0.3, 1, Math.max(deep(p), 1.25 * t - 0.25))) * (0.78 + 0.22 * soft(0, 0.6, t))); };
  const stem = pine ? null : branches(spec, roll), trunkTop = (pine ? 0.84 : h < 3 ? 0.3 : kind === 'tall' ? 0.76 : 0.6) * h, pieces = h < 3 ? 1 : h < 6 ? 3 : h < 10 ? 4 : 6, thick = 0.0125 * h + 0.018;
  const radius = (y) => (pine ? Math.max(0.012, thick * (1 - 0.95 * y / h)) * (1 + 0.4 * Math.exp(-y / 0.2)) : stem.nodes[Math.min(stem.lead - 1, Math.max(0, Math.round(y / stem.D)))].r), middle = (y) => (pine ? [0, y, 0] : stem.nodes[Math.min(stem.lead - 1, Math.max(0, Math.round(y / stem.D)))].p), piece = (y) => Math.min(pieces - 1, Math.floor(y / trunkTop * pieces));
  const boxes = [], joints = [], step = trunkTop / pieces, crowns = new Map(); // crowns: key -> { part, spots, wood, from, way, r2 }
  for (let i = 0; i < pieces; i++) {
    const y0 = i * step, y1 = y0 + step, a = middle(y0), b = middle(y1), w = 1.75 * radius((y0 + y1) / 2);
    boxes.push({ p: [(a[0] + b[0]) / 2, (y0 + y1) / 2, (a[2] + b[2]) / 2], s: [w, step, w], mass: GREEN * Math.PI * radius((y0 + y1) / 2) ** 2 * step, leafy: false });
    joints.push({ a: i, b: i - 1, at: [a[0], y0, a[2]], n: [0, 1, 0], r: radius(y0 + 0.02) });
  }
  const crown = (key, p, way, thickness, i) => { let c = crowns.get(key); if (!c) crowns.set(key, c = { part: pieces + crowns.size, spots: [], wood: 0, from: [0, 0, 0], way: [0, 0, 0], r2: 0, n: 0, on: 0, leaves: 0 }); if (p) { const w = thickness ** 2; c.from = add(c.from, p, w); c.way = add(c.way, way, w); c.r2 += w; c.n++; c.on = i; } return c; };
  const twig = (from, way, size, part, c, bend) => { const roomy = c.spots, l = unit(way), n0 = unit(add(out(from), [(roll() - 0.5) * 1.3, (roll() - 0.5) * 0.9, (roll() - 0.5) * 1.3])), across = unit(cross(l, n0)); skin.card(add(from, l, -0.06 * size), [l[0] * size, l[1] * size, l[2] * size], [across[0] * size, across[1] * size, across[2] * size], leaf, part, shade, out, bend); roomy.push(add(from, l, 0.5 * size)); c.leaves += size * size * 0.6; };

  if (pine) {
    skin.tube(Array.from({ length: 13 }, (_, i) => { const y = 0.985 * h * i / 12; return { p: [0, y, 0], r: radius(y), part: Math.min(pieces - 1, piece(y)), shade: 0.35 + 0.3 * (i / 12) }; }));
    if (kind === 'spruce') {
      const gap = 0.27 * Math.sqrt(h / 9);
      let turn = roll() * 7;
      for (let y = base; y < 0.965 * h; y += gap * (0.8 + 0.4 * roll())) {
        const t = (y - base) / high, l = 0.16 + r * wide(t) * (0.82 + 0.3 * roll()), many = t > 0.8 ? 4 : 6, i = piece(y);
        turn += 2.4;
        for (let k = 0; k < many; k++) {
          const a = turn + (k + 0.35 * roll()) * 2 * Math.PI / many, lift = -0.3 + 0.85 * t ** 1.4 + 0.16 * (roll() - 0.5), d = unit([Math.cos(a), lift, Math.sin(a)]), length = l * (0.8 + 0.3 * roll()), key = t > 0.86 ? 'top' : `${i} ${Math.floor(((a / (2 * Math.PI)) % 1 + 1) % 1 * 3)}`, rb = 0.006 + 0.011 * length, c = crown(key, [0, y, 0], d, rb, i);
          c.wood += GREEN * 2.2 * rb * rb * length;
          skin.tube([0, 0.5, 0.9].map((s) => ({ p: add([0, y, 0], add(d, [0, -1, 0], 0.1 * s), length * s), r: rb * (1 - 0.8 * s), part: c.part, shade: 0.4 + 0.3 * s })));
          for (const [from, size, roll2] of length > 1.5 ? [[0.02, 0.62, 0], [0.34, 0.66, 0], [0.2, 0.5, 1], [0.45, 0.5, -1]] : [[0.02, 0.98, 0], [0.1, 0.72, 1], [0.12, 0.7, -1]]) { // fans one over the other, some of them rolled to a side
            const p = add([0, y, 0], add(d, [0, -1, 0], 0.1 * from), length * from), s = size * length, side = unit(cross(d, [0, 1, 0])), tilt = roll2 * (0.75 + 0.3 * roll()) + 0.3 * (roll() - 0.5), w = add([side[0] * Math.cos(tilt), 0, side[2] * Math.cos(tilt)], [0, 1, 0], Math.sin(tilt));
            skin.card(p, [d[0] * s, d[1] * s, d[2] * s], [w[0] * 0.86 * s, w[1] * 0.86 * s, w[2] * 0.86 * s], leaf, c.part, shade, out, 0.16, 3);
            c.spots.push(add(p, d, 0.5 * s));
            c.leaves += 0.5 * s * s;
          }
        }
      }
      const c = crown('top', [0, trunkTop, 0], [0, 1, 0], 0.02, pieces - 1);
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 4, s = 0.12 * h * 0.5; skin.card([0, h - 1.02 * s, 0], [0, s, 0], [Math.cos(a) * 0.55 * s, 0, Math.sin(a) * 0.55 * s], leaf, c.part, shade, out, 0, 1); }
    } else { // a column: everything grows upward, close to the trunk
      const size = 0.62, many = Math.round(46 * r * h);
      for (let k = 0; k < many; k++) {
        const t = (k + roll()) / many, y = base + t * high * 0.93, a = k * 2.39996, w = wide(t) * r, s = Math.min(size, 0.45 + w * 0.4), q = Math.max(0, w - 0.3 * s) * (0.45 + 0.5 * roll()), i = piece(y), d = unit([Math.cos(a) * 0.42, 0.9, Math.sin(a) * 0.42]), c = crown(t > 0.84 ? 'top' : `${i} ${Math.floor((a / (2 * Math.PI)) % 1 * 2)}`, [0, y, 0], [Math.cos(a), 0.3, Math.sin(a)], 0.012, i);
        c.wood += 0.05;
        twig([q * Math.cos(a), y, q * Math.sin(a)], d, s, c.part, c, 0.02);
      }
    }
  } else {
    const { nodes, lead, D } = stem, of = new Array(nodes.length).fill(null), kids = nodes.map(() => []);
    nodes.forEach((n, i) => { if (n.up >= 0) kids[n.up].push(i); });
    const whole = nodes.findIndex((n) => n.p[1] > trunkTop); // above that the trunk belongs to the crown
    nodes.forEach((n, i) => {
      if (i < lead && (whole < 0 || i < whole)) return;
      if (n.up >= 0 && of[n.up]) { of[i] = of[n.up]; return; }
      const from = nodes[n.up], k = piece(from.p[1]), way = unit(add(n.p, from.p, -1));
      let far = i, end = n; // where this branch is going in the end
      for (let s = 0; s < 14 && kids[far].length; s++) { far = kids[far].reduce((a, b) => (nodes[b].r > nodes[a].r ? b : a)); end = nodes[far]; }
      const a = Math.atan2(end.p[2] - from.p[2], end.p[0] - from.p[0]);
      of[i] = i < lead ? crown('top', from.p, way, n.r, pieces - 1) : crown(`${k} ${Math.floor(((a / (2 * Math.PI)) % 1 + 1) % 1 * (h < 6 ? 3 : 4))}`, from.p, way, n.r, k);
    });
    nodes.forEach((n, i) => { if (of[i]) of[i].wood += GREEN * Math.PI * n.r * n.r * D; });
    const part = (i) => (of[i] ? of[i].part : piece(nodes[i].p[1])), least = 0.0075 * Math.sqrt(h / 9);
    const line = (i, first) => { // from here along the thickest branch to its end, and everything that leaves it on the way
      const list = first ? [first] : [];
      for (;;) {
        list.push({ p: nodes[i].p, r: nodes[i].r, part: part(i), shade: i < lead ? 0.55 : Math.min(0.7, shade(nodes[i].p)) });
        const [main, ...rest] = [...kids[i]].sort((a, b) => nodes[b].r - nodes[a].r);
        for (const k of rest) if (nodes[k].r > least) line(k, { p: nodes[i].p, r: nodes[k].r * 1.1, part: part(k), shade: 0.45 });
        if (main === undefined || nodes[main].r < least) break;
        if (part(main) !== part(i)) { line(main, { p: nodes[i].p, r: nodes[i].r, part: part(main), shade: 0.5 }); break; } // it can break right here
        i = main;
      }
      if (list.length > 1) skin.tube(list);
    };
    line(0, null);
    const size = Math.min(0.72, 0.4 * Math.sqrt(h / 9) + 0.14), ends = nodes.map((n, i) => i).filter((i) => i >= lead && nodes[i].r < 2.4 * nodes.at(-1).r), area = 4 * Math.PI * ((r * r * (high / 2)) ** (2 / 3)), want = Math.round((h < 3 ? 2.6 : 3.2) * area / (0.55 * size * size));
    for (let k = 0; k < want; k++) {
      const i = ends[k < ends.length ? k : Math.floor(roll() * ends.length)], n = nodes[i], c = of[i], s = size * (0.78 + 0.45 * roll()), o = out(n.p);
      if (!c) continue;
      const way = add(add(add(n.way ?? [0, 1, 0], o, 0.55), [(roll() - 0.5) * 2, (roll() - 0.5) * 1.6, (roll() - 0.5) * 2]), [0, -0.12, 0]);
      twig(n.p, way, s, c.part, c, 0.1 + 0.14 * roll());
    }
  }

  for (const c of crowns.values()) {
    const n = Math.max(1, c.spots.length), lo = [0, 0, 0], hi = [0, 0, 0];
    for (let k = 0; k < 3; k++) { const v = c.spots.map((p) => p[k]).sort((a, b) => a - b); lo[k] = v[Math.floor(0.12 * n)] ?? 0; hi[k] = v[Math.floor(0.88 * (n - 1))] ?? 0; }
    const s = lo.map((v, k) => Math.max(0.3, 0.85 * (hi[k] - v))), p = lo.map((v, k) => (v + hi[k]) / 2);
    p[1] = Math.max(p[1], 0.35 + s[1] / 2); // it does not touch the ground as long as the tree stands
    const at = c.r2 ? c.from.map((v) => v / c.r2) : [0, trunkTop, 0], w = Math.max(0.014, Math.sqrt(c.r2));
    boxes[c.part] = { p, s, mass: Math.max(1.5, c.wood + LEAF * c.leaves), leafy: true };
    joints.push({ a: c.part, b: Math.min(c.on, pieces - 1), at, n: unit(c.way), r: w });
  }
  // What every joint carries while the tree just stands there, and how far that is off to one side. What bends a round branch pulls at one side of it: from that follows what every corner has to hold, and wood that has grown holds five times what it has to.
  for (const j of joints) {
    let m = 0, x = 0, z = 0;
    const under = (i) => { let k = i; while (k > j.a && !boxes[k].leafy) k--; return k === j.a; }; // the trunk above it, and everything on that
    boxes.forEach((b, i) => { const on = b.leafy ? joints.find((o) => o.a === i).b : i; if (boxes[j.a].leafy ? i === j.a : i !== j.a && b.leafy ? under(on) && on >= j.a : i >= j.a && !b.leafy) { m += b.mass; x += b.mass * (b.p[0] - j.at[0]); z += b.mass * (b.p[2] - j.at[2]); } });
    j.hold = Math.max(HARD * 0.245 * j.r * j.r, 5 * 9.81 * (Math.hypot(x, z) / (3.2 * j.r) + m / 4));
  }
  return { spec, at: Float32Array.from(skin.at), to: Float32Array.from(skin.to), uv: Float32Array.from(skin.uv), shade: Float32Array.from(skin.shade), part: Uint8Array.from(skin.part), index: Uint32Array.from(skin.index), boxes, joints };
}

/** The same tree as small numbers for the graphics card: every corner within its piece, as a part of how large that is. more: shade and piece, 0 to 255 each. */
export function packed(t) {
  const n = t.part.length, position = new Float32Array(3 * n), normal = new Int8Array(4 * n), uv = new Float32Array(t.uv), more = new Uint8Array(4 * n);
  for (let k = 0; k < n; k++) {
    const { p, s } = t.boxes[t.part[k]];
    for (let q = 0; q < 3; q++) { position[3 * k + q] = (t.at[3 * k + q] - p[q]) / s[q]; normal[4 * k + q] = Math.round(127 * t.to[3 * k + q]); }
    more[4 * k] = Math.round(255 * t.shade[k]);
    more[4 * k + 1] = t.part[k];
  }
  return { position, normal, uv, more, index: n < 65536 ? Uint16Array.from(t.index) : t.index };
}

/** Which of TREES is closest to one of these measures, and how it has to be stretched: { n, wide, high }. pick: 0 to 1, which one of several that fit. */
export function fitting({ kind, h, r }, pick = 0) {
  const far = (t) => Math.abs(Math.log(h / t.h)) + 0.6 * Math.abs(Math.log(r / t.r)) + (t.kind === kind ? 0 : 1.1), all = TREES.map((t, n) => ({ n, d: far(t) })).sort((a, b) => a.d - b.d), good = all.filter((x) => x.d < all[0].d + 0.35), { n } = good[Math.min(good.length - 1, Math.floor(pick * good.length))], t = TREES[n], high = Math.max(0.5, Math.min(1.7, h / t.h));
  return { n, wide: Math.max(0.55 * high, Math.min(1.6 * high, r / t.r)), high };
}
