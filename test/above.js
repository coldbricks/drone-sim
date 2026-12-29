// What one sees from straight above: the highest block over a spot, with slanted ends as they are. Gives the block, or null.
const turn = (q, [a, b, c]) => { const [x, y, z, w] = q, u = 2 * (y * c - z * b), v = 2 * (z * a - x * c), t = 2 * (x * b - y * a); return [a + w * u + y * t - z * v, b + w * v + z * u - x * t, c + w * t + x * v - y * u]; };
export function lookDown(blocks, cell = 0.5) {
  const cells = new Map(), all = blocks.map((b) => {
    const A = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => (b.q ? turn(b.q, v) : v)), l = b.slant ?? [0, 0], wide = b.s[0] + Math.max(0, l[0], -l[0], l[1], -l[1]), s = [wide, b.s[1], b.s[2]], e = [0, 2].map((i) => A.reduce((n, a, k) => n + Math.abs(a[i]) * s[k] / 2, 0));
    for (let i = Math.floor((b.p[0] - e[0]) / cell); i <= (b.p[0] + e[0]) / cell; i++) for (let j = Math.floor((b.p[2] - e[1]) / cell); j <= (b.p[2] + e[1]) / cell; j++) { const k = i * 1e4 + j, c = cells.get(k); if (c) c.push(b); else cells.set(k, [b]); }
    b.axes = A;
    return b;
  });
  return (x, z) => {
    let top = -Infinity, what = null;
    for (const b of cells.get(Math.floor(x / cell) * 1e4 + Math.floor(z / cell)) ?? []) {
      let lo = -Infinity, hi = Infinity;
      const c = b.axes.map((a) => a[0] * (x - b.p[0]) + a[2] * (z - b.p[2])), d = b.axes.map((a) => a[1]), keep = (p, g) => { if (Math.abs(g) < 1e-9) { if (p < 0) hi = -Infinity; } else if (g > 0) lo = Math.max(lo, -p / g); else hi = Math.min(hi, -p / g); }; // where p + g * t is not below zero
      for (const k of [1, 2]) { keep(b.s[k] / 2 - c[k], -d[k]); keep(b.s[k] / 2 + c[k], d[k]); }
      const [l, r] = (b.slant ?? [0, 0]).map((v) => v / b.s[1]);
      keep(b.s[0] / 2 + c[0] - l * c[1], d[0] - l * d[1]);
      keep(b.s[0] / 2 - c[0] - r * c[1], -d[0] - r * d[1]);
      if (lo <= hi && b.p[1] + hi > top) { top = b.p[1] + hi; what = b; }
    }
    return what;
  };
}
